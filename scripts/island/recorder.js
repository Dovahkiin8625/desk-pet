// The system recorder sometimes closes short MP4s before the H.264 hardware
// queue has drained. Use WebCodecs and flush both queues before building the movie.
// One AVC chunk and (when enabled) one AAC chunk. Time units are microseconds.
function islandMP4(tracks){
 let join=(...pieces)=>{
   let flat=pieces.map(p=>typeof p==='string'?new TextEncoder().encode(p):p)
   let bytes=new Uint8Array(flat.reduce((n,p)=>n+p.length,0)),i=0
   for(let p of flat){bytes.set(p,i);i+=p.length}
   return bytes
 }
 const u16=(...items)=>new Uint8Array(items.flatMap(i=>[i>>8,i]))
 const u32=(...items)=>new Uint8Array(items.flatMap(i=>[i>>>24,i>>>16,i>>>8,i]))
 const zeros=n=>new Uint8Array(n)
 const box=(name,...fields)=>{
   let v=join(...fields)
   return join(u32(v.length+8),name,v)
 }
 const full=(name,flags,...fields)=>box(name,u32(flags),...fields)
 const ftyp=box('ftyp','isom',u32(512),'isomiso2avc1mp41')
 const matrix=u32(65536,0,0,0,65536,0,0,0,1073741824)
 let offset=ftyp.length+8,media=[],trackBoxes=[],duration=0
 const ref=box('dinf',full('dref',0,u32(1),full('url ',1)))
 tracks.forEach((t,i)=>{
  const {samples,w,h,description}=t,video=!!w,scale=video?90000:t.rate
  if(!samples.length||!description)throw Error('没有可用的编码帧')
  let sync=[],runs=[],sizes=[],dt=0
  const offsetBox=full('stco',0,u32(1,offset))
  let count=0,time=0
  samples.forEach(({time:ts,bytes,key},j)=>{
   if(key)sync.push(j+1)
   media.push(bytes);offset+=bytes.length;sizes.push(bytes.length)
   const next=samples[j+1]
   const delta=video?max(1,Math.round((next?next.time:ts+33333)*.09)-Math.round(ts*.09)):1024
   if(time!==delta&&count){runs.push(count,time);count=0}
   time=delta;count++;dt+=time
  })
  if(count)runs.push(count,time)
  let ms=Math.round(1000*dt/scale);duration=max(duration,ms)
  const tkhd=full('tkhd',7,u32(0,0,i+1,0,ms,0,0),u16(0,0,video?0:256,0),matrix,u32(w*65536,h*65536))
  const mdhd=full('mdhd',0,u32(0,0,scale,dt),u16(0x55c4,0))
  const hdlr=full('hdlr',0,u32(0),video?'vide':'soun',zeros(12),video?'VideoHandler':'SoundHandler',[0])
  let entry
  if(video){
    entry=box('avc1',zeros(6),u16(1),zeros(16),u16(w,h),u32(0x480000,0x480000,0),u16(1),zeros(32),u16(24,0xffff),box('avcC',description))
  }else{
    let params=join([0x40,0x15,0,0,0],u32(192000,192000),[5,description.length],description)
    let es=join([0,2,0,4,params.length],params,[6,1,2])
    entry=box('mp4a',zeros(6),u16(1),zeros(8),u16(2,16,0,0),u32(scale*65536),full('esds',0,[3,es.length],es))
  }
  const pack=values=>{
    let a=zeros(values.length*4),v=new DataView(a.buffer)
    for(let j=0;j<values.length;j++)v.setUint32(j*4,values[j],false)
    return a
  }
  const stbl=box('stbl',full('stsd',0,u32(1),entry),full('stts',0,u32(runs.length/2),pack(runs)),
    video?full('stss',0,u32(sync.length),pack(sync)):zeros(0),
    full('stsc',0,u32(1,1,samples.length,1)),full('stsz',0,u32(0,sizes.length),pack(sizes)),offsetBox)
  const minf=box('minf',video?full('vmhd',1,zeros(8)):full('smhd',0,zeros(4)),ref,stbl)
  trackBoxes.push(box('trak',tkhd,box('mdia',mdhd,hdlr,minf)))
 })
 const mvhd=full('mvhd',0,u32(0,0,1000,duration,65536),u16(256,0),zeros(8),matrix,zeros(24),u32(tracks.length+1))
 return new Blob([ftyp,u32(offset-ftyp.length),'mdat',...media,box('moov',mvhd,...trackBoxes)],{type:'video/mp4'})
}
function makeRecorder(stream){
 let w=canvas.width,h=canvas.height,source=stream.getAudioTracks()[0]
 let rate=source?.getSettings().sampleRate||48000
 if(!window.VideoEncoder||w*h>8340000||source&&(!window.AudioEncoder||!window.MediaStreamTrackProcessor))return null
 let video={w,h,samples:[]},sound={w:0,h:0,rate,samples:[]},v,a,pump,reader,t0,lastFrame=-1,failed
 function output(track){
   return (chunk,metadata)=>{
     if(metadata?.decoderConfig?.description)track.description=new Uint8Array(metadata.decoderConfig.description)
     let bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes)
     track.samples.push({bytes,key:chunk.type==='key',time:chunk.timestamp})
   }
 }
 const err=e=>{failed=e;console.warn(e)}
 const rec={
   state:'inactive',mimeType:'video/mp4',
   start(){
     v=new VideoEncoder({output:output(video),error:err})
     v.configure({codec:w*h<=2097152?'avc1.42002a':'avc1.420034',width:w,height:h,framerate:30,hardwareAcceleration:'prefer-software',latencyMode:'realtime',bitrate:16000000,avc:{format:'avc'}})
     if(source){
       reader=new MediaStreamTrackProcessor({track:source}).readable.getReader()
       a=new AudioEncoder({output:output(sound),error:err})
       a.configure({codec:'mp4a.40.2',sampleRate:rate,numberOfChannels:2,bitrate:192000})
       pump=(async()=>{
         while(true){
           let {value,done}=await reader.read();if(done)break
           try{if(a.state==='configured')a.encode(value)}finally{value.close()}
         }
       })().catch(err)
     }
     this.state='recording';t0=performance.now()
   },
   capture(){
     if(this.state!=='recording')return
     if(failed){this.stop();return}
     const n=Math.round((performance.now()-t0)*.03)
     if(n<=lastFrame||v.encodeQueueSize>max(18,floor(181000000/(w*h))))return
     let frame=new VideoFrame(canvas,{timestamp:Math.round(n*1000000/30),duration:33333,alpha:'discard'})
     try{v.encode(frame,{keyFrame:lastFrame<0||floor(n/60)>floor(lastFrame/60)})}catch(e){err(e)}finally{frame.close()}
     lastFrame=n
   },
   async stop(){
     this.state='inactive'
     try{
       if(reader){await reader.cancel();await pump}
       if(v.state==='configured')await v.flush()
       if(a?.state==='configured')await a.flush()
       if(failed)throw failed
       let file=islandMP4(a&&sound.samples.length?[video,sound]:[video])
       this.ondataavailable({data:file})
     }catch(e){err(e);this.onerror(e)}
     finally{
       if(v?.state!=='closed')v.close()
       if(a&&a.state!=='closed')a.close()
       this.onstop()
     }
   }
 }
 return rec
}
