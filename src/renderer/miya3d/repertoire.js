// One live clip and at most one queued clip in addition to the default.
// Both hosts already have a frame clock. Swap only before a sampled frame.
export function repertoire(actor,onError=console.warn){
 const list=actor.variants,base=list[0].key,original=actor.clips.idle
 const bones=Object.keys(original.tracks).map(k=>actor.vrm.humanoid.getNormalizedBoneNode(k))
  .filter(Boolean).map(node=>({node,rotation:node.quaternion.clone(),position:node.position.clone()}))
 let current=base,selected='',bag=[],ticket=0,queued=null,pending='',fade=0,elapsed=0
 async function load(key){
  if(key===base)return original
  const response=await fetch(new URL(key+'.json.gz',actor.base),{signal:actor.controller.signal})
  if(!response.ok)throw Error('待机载入失败 '+key)
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
 }
 function queue(key,manual){
  const id=++ticket
  pending=key;queued=null
  load(key).then(clip=>{
   if(ticket===id&&actor.clips)queued={key,clip,manual}
  }).catch(e=>{
   if(ticket!==id||actor.controller.signal.aborted)return
   selected=pending='';elapsed=0;onError(e)
  })
 }
 function select(key){
  if(key&&!list.some(item=>item.key===key))return
  selected=key;ticket++;pending='';queued=null;elapsed=0
  queue(key||next(),true)
 }
 function next(){
  if(!bag.length){
   bag=list.map(v=>v.key)
   for(let i=bag.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[bag[i],bag[j]]=[bag[j],bag[i]]
   }
  }
  if(bag.at(-1)===current)bag.unshift(bag.pop())
  return bag.pop()
 }
 function swap(key,clip,blend){
  if(blend)for(const b of bones){
   b.rotation.copy(b.node.quaternion);b.position.copy(b.node.position)
  }
  current=key;actor.clips.idle=clip;actor.duration=clip.duration;actor.time=0
  fade=blend ? .36 : 0;elapsed=0
 }
 function tick(dt,hold=false){
  if(actor.action!=='idle'){
   // Long factory takes restart on play(). Rotate on the next rest if
   // movement interrupted one, instead of repeating its opening forever.
   if(elapsed>2&&!selected&&!pending&&!queued)queue(next(),true)
   fade=0;elapsed=0;return
  }
  fade=Math.max(0,fade-dt)
  if(hold){
   if(current!==base){
    if(selected&&!queued&&!pending)queued={key:current,clip:actor.clips.idle,manual:true}
    swap(base,original,true)
   }
   return
  }
  elapsed+=dt
  const end=actor.time+dt>=actor.duration
  if(queued&&(queued.manual||end||elapsed===dt)){
   swap(queued.key,queued.clip,true);queued=null;pending=''
  }
  if(!selected&&!pending&&!queued&&elapsed>=Math.max(current===base?7:0,actor.duration-1))queue(next(),false)
 }
 function blend(){
  if(!fade)return
  const t=fade/.36,k=t*t*(3-2*t)
  for(const b of bones){
   b.node.quaternion.slerp(b.rotation,k)
   if(b.node===bones[0].node)b.node.position.lerp(b.position,k)
  }
 }
 return {list,select,tick,blend,get key(){return current},get selection(){return selected},get base(){return current===base}}
}
