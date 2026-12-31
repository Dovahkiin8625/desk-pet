let portrait=false,filmPause=false,orbiting=false,filmRate=1,route=null,record=null,focusPick=false,level=1,recTimer,routeSpeed=6
const album=[],frameLimit=[1490000,3400000,6900000]
let frmAvg=0,frmCount=0,autoRes=true,resScale=1
const frameName=()=>new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)
function resizeOutput(){
 if(record)return
 let w=innerWidth,h=innerHeight
 if(portrait){
   let unit=max(1,floor(min(w/9,h/16)))
   w=unit*9;h=unit*16
 }
 camera.aspect=w/h;camera.updateProjectionMatrix()
 if(portrait){
    let u=[80,120,120][level]
    renderer.setPixelRatio(1);renderer.setSize(9*u,16*u,false)
 }else{
    const s=min(devicePixelRatio,[1,1.65,2][level],sqrt(frameLimit[level]/(w*h)))*resScale
    renderer.setPixelRatio(1);renderer.setSize(2*Math.round(w*s*.5),2*Math.round(h*s*.5),false)
 }
}
function downloadImage(file,blob){
 if(!blob)return toast('无法导出，请重试')
 let a=document.createElement('a'),url=URL.createObjectURL(blob)
 a.href=url;a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function currentPose(){
 return {position:camera.position.clone(),rotation:camera.quaternion.clone(),fov:camera.fov,depth:optics.focalDepth.value,
    yaw,pitch,lift,walk:walking,eyes:eyes.clone(),standing,place,focus:focus.clone(),dist}
}
function loadView(v){
 route=null;orbiting=false;autoSwim=null;pristine=false
 ;({yaw,pitch,lift,walk:walking,standing,place,dist}=v)
 resetMotion();eyes.copy(v.eyes);focus.copy(v.focus)
 camera.fov=v.fov;camera.updateProjectionMatrix()
 optics.focalDepth.value=v.depth;redraw();studioSync();aim()
}
function cleanUI(on){
 document.body.classList.toggle('clean',on)
 clearPointer()
 if(on)canvas.focus()
 // 界面回来了，鼠标也得还回去，不然光标还在场景里飘。
 else if(lockedLook)aiming(false)
}
function setStudio(on){
 if(on&&lockedLook)aiming(false)
 if(!on)focusPick=false
 closeMenu()
 $('studio').classList.toggle('active',on)
 if(on)studioSync()
}
function enablePortrait(on){
 portrait=on
 document.body.classList.toggle('upright',portrait)
 resize();if(pristine)reset()
 studioSync()
}
function setQuality(i){
 level=i;U.quality.value=i;resScale=1
 closeBuffer.samples=min(renderer.capabilities.maxSamples,[0,2,4][i])
 closeBuffer.dispose()
 sun.shadow.mapSize.setScalar([1024,2048,4096][i])
 if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
 renderer.shadowMap.needsUpdate=true
 resize()
}
function studioSync(){
 let classes={cycle:autoDay,freeze:filmPause,spin:orbiting,tall:portrait,melody:backgroundMusic,autopixel:autoRes,clickDepth:focusPick}
 for(let k in classes)$(k).classList.toggle('on',classes[k])
 $('freeze').textContent=filmPause?'继续流动':'定格时间'
 $('spin').textContent=orbiting?'停止环绕':'环岛运镜'
 $('tall').textContent=portrait?'恢复横屏':'竖屏 9∶16'
 $('viewTotal').textContent=album.length+' / 10'+(album.length>=2?' · '+(album.length-1)*routeSpeed+' 秒':'')
 $('fly').disabled=album.length<2
 $('undoView').disabled=!album.length
 $('addView').disabled=album.length>=10
 $('movie').textContent=record?'停止录制':'录制视频'
 $('movie').classList.toggle('live',!!record)
 $('tall').disabled=!!record
 $('qualitySelect').disabled=!!record
 $('pixels').textContent=canvas.width+' × '+canvas.height
 for(let i of document.querySelectorAll('#studio input[type=range]')){
  let v=i.id==='fov'?camera.fov:i.id==='seconds'?routeSpeed:optics[i.id].value
  i.value=v;i.nextElementSibling.textContent=(+i.value).toFixed(+i.dataset.digits)
 }
 for(const el of $('filters').children)el.classList.toggle('on',+el.dataset.look===optics.toning.value)
}
function cameraCut(){
 if(record)return
 const w=canvas.width,h=canvas.height
 let n=portrait?1:min(2,3072/max(w,h))
 try{
   if(n>1)renderer.setSize(2*Math.round(w*n*.5),2*Math.round(h*n*.5),false)
   drawScene()
   const thumb=document.createElement('canvas')
   const ratio=Math.min(1,640/Math.max(canvas.width,canvas.height))
   thumb.width=Math.round(canvas.width*ratio);thumb.height=Math.round(canvas.height*ratio)
   thumb.getContext('2d').drawImage(canvas,0,0,thumb.width,thumb.height)
   parent.dispatchEvent(new CustomEvent('island-photo',{detail:thumb.toDataURL('image/jpeg',.84)}))
   canvas.toBlob(blob=>downloadImage('栖风岛-'+frameName()+'.png',blob),'image/png')
 }finally{
   if(n>1)renderer.setSize(w,h,false)
   drawScene()
 }
}
function flight(){
 if(album.length<2)return
 autoSwim=null;orbiting=false
 route={elapsed:0,points:album.slice(),curve:new T.CatmullRomCurve3(album.map(v=>v.position)),length:(album.length-1)*routeSpeed}
 cleanUI(true)
}
function movie(){
 if(record){
    if(record.state!=='inactive')record.stop()
    return
 }
 if(!window.MediaRecorder||!canvas.captureStream){toast('此浏览器不支持录制，请使用新版 Chrome 或 Edge');return}
 let stream=canvas.captureStream(30),data=[]
 if(audioOn&&mixCapture)for(let a of mixCapture.stream.getAudioTracks())stream.addTrack(a.clone())
 const type=['video/mp4;codecs=avc1.420034,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))
 try{
   const rec=makeRecorder(stream)||new MediaRecorder(stream,{...(type?{mimeType:type}:{}),videoBitsPerSecond:16000000,audioBitsPerSecond:192000})
   rec.ondataavailable=e=>{if(e.data.size)data.push(e.data)}
   rec.onstop=()=>{
      clearInterval(recTimer)
      let mime=rec.mimeType.split(';')[0],ext=mime.includes('mp4')?'mp4':'webm'
      if(data.length)downloadImage('栖风岛-'+frameName()+'.'+ext,new Blob(data,{type:mime}))
      else toast('浏览器未能编码此画幅，请改用高清或竖屏')
      stream.getTracks().forEach(t=>t.stop())
      record=null;document.body.classList.remove('filming');$('reveal').textContent='显示界面'
      cleanUI(false);resize();studioSync()
   }
   rec.onerror=()=>toast('录制中断，请减小画幅后重试')
   rec.start();record=rec
   let start=performance.now()
   document.body.classList.add('filming')
   function counter(){let s=floor((performance.now()-start)/1000);$('reveal').textContent='停止 '+floor(s/60)+'∶'+String(s%60).padStart(2,'0')}
   counter();recTimer=setInterval(counter,500)
   studioSync();cleanUI(true)
   if(album.length>=2&&$('follow').checked)flight()
 }catch{stream.getTracks().forEach(t=>t.stop());toast('浏览器编码器不可用，请调低画质后重试')}
}
function updateRoute(dt){
 if(!route)return
 const r=route
 r.elapsed+=dt
 let u=clamp(r.elapsed/r.length),steps=r.points.length-1,a=u*steps,k=min(steps-1,floor(a)),f=smooth(0,1,a-k)
 let from=r.points[k],to=r.points[k+1]
 camera.position.copy(r.curve.getPoint(u))
 camera.quaternion.copy(from.rotation).slerp(to.rotation,f)
 camera.fov=mix(from.fov,to.fov,f);camera.updateProjectionMatrix()
 optics.focalDepth.value=mix(from.depth,to.depth,f)
 walking=(from.walk||to.walk)&&camera.position.y<14
 eyes.set(camera.position.x,0,camera.position.z)
 camera.updateMatrixWorld();sky.position.copy(camera.position)
 if(u>=1){loadView(to);if(record)movie();cleanUI(false)}
}
function stopFlight(){
 if(route)loadView(route.points[0])
 if(record)movie()
 cleanUI(false)
}
function installPortraitChoices(library,presence){
 const idle=$('idleClip'),face=$('portraitFace')
 for(const item of library.list)idle.add(new Option('待机 '+item.number+' · '+item.duration.toFixed(1)+' 秒',item.key))
 const labels={neutral:'自然',happy:'开心',angry:'生气',sad:'难过',relaxed:'放松',surprised:'惊讶',
  blink:'闭眼',blinkLeft:'左眼眨眼',blinkRight:'右眼眨眼',blink_smile:'笑眼',blink_smile_L:'左笑眼',blink_smile_R:'右笑眼',
  lookLeft:'向左看',lookRight:'向右看',lookUp:'向上看',lookDown:'向下看',
  aa:'口型 A',ih:'口型 I',ou:'口型 U',ee:'口型 E',oh:'口型 O'}
 for(const mood of ['happy','angry','sad','relaxed','surprised']){
  labels['brow_'+mood]=labels[mood]+' · 眉'
  labels[mood+'_eye']=labels[mood]+' · 眼'
  labels[mood+'_mouth']=labels[mood]+' · 嘴'
 }
 for(const [id,label] of Object.entries(labels))if(presence.names.includes(id))face.add(new Option(label,id))
 for(const id of presence.names)if(!labels[id])face.add(new Option(id,id))
 idle.onchange=()=>library.select(idle.value)
 face.onchange=()=>presence.selectFace(face.value)
 $('resetActing').onclick=()=>{
  idle.value=face.value=''
  library.select('');presence.selectFace('')
 }
}
function installStudio(){
 let slider=(id,label,lo,hi,step,digits)=>'<label>'+label+'<input type="range" id="'+id+'" min="'+lo+'" max="'+hi+'" step="'+step+'" data-digits="'+digits+'"><output></output></label>'
 let pane=document.createElement('aside')
 pane.id='studio';pane.className='menu';pane.setAttribute('aria-label','摄影与画面')
 pane.innerHTML=`<header><b>摄影与画面</b><button id="shutterUI" class="cross" aria-label="关闭">×</button></header>
 <nav><button data-page="colorTab" class="on">色彩</button><button data-page="pathTab">运镜</button><button data-page="worldTab">环境</button></nav>
 <section id="colorTab">
 <div id="filters" class="looks">${['原画','夏日','暖阳','电影','樱雾','月夜'].map((s,i)=>'<button data-look="'+i+'">'+s+'</button>').join('')}</div>
 ${slider('fov','视角',22,108,1,0)+slider('exposure','曝光',-1.6,1.6,.05,2)+slider('contrast','对比',.75,1.32,.01,2)+slider('tintShift','色温',-1,1,.02,2)+slider('bloom','泛光',0,1.5,.05,2)+slider('defocus','景深',0,1.5,.05,2)+slider('focalDepth','焦距',.3,95,.1,1)}
 <div class="pair"><button id="clickDepth">点选对焦</button><button id="clearLook">还原画面</button></div></section>
 <section id="pathTab" hidden>
 <div class="line">Miya 人像</div>
 <div class="pair"><button id="lensFace">面部</button><button id="lensBust">半身</button><button id="lensFull">全身</button></div><div class="pair"><button id="tall"></button><button id="spin"></button></div>
 <div class="pair"><select id="idleClip" aria-label="工厂待机"><option value="">自动轮播</option></select><select id="portraitFace" aria-label="模型表情"><option value="">自动表情</option></select></div>
 <div class="pair"><button id="resetActing">恢复自动待机与表情</button></div>
 <div class="pair"><button id="brush">拨发</button><button id="turn">回眸</button><button id="reach">伸懒腰</button></div>
 <div class="line">镜头序列 <span id="viewTotal"></span></div>
 <div class="pair"><button id="addView">＋ 保存机位</button><button id="undoView">撤销末位</button></div>
 <div class="sets" id="views"></div>
 ${slider('seconds','每段秒数',2,20,1,0)}
 <div class="pair"><button id="fly">预览运镜</button><button id="clean">隐藏界面 H</button></div>
 <label style="justify-content:flex-start"><input id="follow" type="checkbox" style="flex:none;min-width:auto" checked>录制时自动播放镜头序列</label>
 <p>保存两个机位即可运镜，路径会直穿障碍物。点击缩略图回到机位，刷新后机位清空。按 Esc 结束预览或录制。</p></section>
 <section id="worldTab" hidden>
 <div class="pair"><button id="cycle">昼夜循环</button><button id="freeze"></button></div>
 <label class="line">时间速度<select id="rate"><option value=".25">慢放 ¼</option><option value="1" selected>正常</option><option value="3">快进 3 倍</option><option value="8">延时 8 倍</option></select></label>
 <div class="pair"><button id="plankton" class="on">夜间蓝眼泪</button></div>
 <label class="line">海浪<select id="waves"><option>随天气和风势变化</option><option>微澜</option><option>涌浪</option><option>大浪</option></select></label>
 <label class="line">画质<select id="qualitySelect"><option>流畅</option><option selected>高清</option><option>极致</option></select></label>
 <div class="pair"><button id="autopixel">动态分辨率</button><button id="melody">背景旋律</button></div>
 <p>主界面音符按钮开启声音。可在这里关闭旋律，单独保留海浪与环境音。手动选择时间会停止昼夜循环。</p></section>
 <footer><div class="pair"><button id="capture" class="strong">拍摄照片</button><button id="movie">录制视频</button></div>
 <div class="line" style="padding-bottom:0;font-size:12px">无界面取景 <span id="pixels"></span></div></footer>`
 $('hud').append(pane)
 let show=document.createElement('button');show.id='reveal';show.textContent='显示界面';show.onclick=stopFlight;document.body.append(show)
 pane.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
  for(let e of pane.querySelectorAll('nav button'))e.classList.toggle('on',e===b)
  for(let e of pane.querySelectorAll('section'))e.hidden=e.id!==b.dataset.page
  studioSync()
 })
 for(let b of $('filters').children)b.onclick=()=>{optics.toning.value=+b.dataset.look;studioSync()}
 for(let i of pane.querySelectorAll('input[type=range]'))i.oninput=()=>{
  if(i.id==='fov'){pristine=false;camera.fov=+i.value;if(miya.photo)miya.photo.fov=camera.fov;camera.updateProjectionMatrix()}
  else if(i.id==='seconds'){routeSpeed=+i.value;studioSync()}
  else optics[i.id].value=+i.value
  i.nextElementSibling.textContent=(+i.value).toFixed(+i.dataset.digits)
 }
 for(const [id,height,distance,fov] of [['lensFace',1.48,.93,27],['lensBust',1.22,1.85,31],['lensFull',.82,3.95,32]]){
  $(id).onclick=()=>{
   if(!miya.active||miya.station||miya.fitting||meal||busyView()||route)return toast('请先回到站立或待机状态')
   endTrip();keys.clear()
   miya.photo={height,distance,fov}
   miya.angle=rig.actor3d.yaw;miya.pitch=.055;miya.turnTo=null
   miya.steerUntil=performance.now()+2500
  }
 }
 for(const id of ['brush','turn','reach'])$(id).onclick=()=>{
  if(!miya.active||miya.station||miya.fitting||miya.jump||swingSeat||meal||busyView()||route||!rig.actor3d.active)return toast('请先回到站立或待机状态')
  endTrip();keys.clear()
  if(id==='reach'||!miya.photo)$(id==='reach'?'lensFull':'lensBust').click()
  if(id==='reach')miya.photo.height=.98
  rig.actor3d.react(id);setStudio(false);canvas.focus()
 }
 $('shutterUI').onclick=()=>setStudio(false)
 $('clearLook').onclick=()=>{
   for(let [k,v] of Object.entries({toning:0,exposure:0,tintShift:0,contrast:1,bloom:.57,defocus:0,focalDepth:5}))optics[k].value=v
   camera.fov=walking?(camera.aspect<1?84:73):max(32,Math.atan(.345/camera.aspect)*360/PI);camera.updateProjectionMatrix()
   focusPick=false;studioSync()
 }
 $('clickDepth').onclick=()=>{focusPick=!focusPick;studioSync();if(focusPick)toast('点击想看清的物体')}
 $('cycle').onclick=()=>{autoDay=!autoDay;manualLight=null;studioSync()}
 $('freeze').onclick=()=>{filmPause=!filmPause;studioSync()}
 $('melody').onclick=()=>{backgroundMusic=!backgroundMusic;studioSync()}
 $('autopixel').onclick=()=>{autoRes=!autoRes;resScale=1;resize();studioSync()}
 $('waves').onchange=e=>{waveMode=e.target.selectedIndex}
 $('rate').onchange=e=>filmRate=+e.target.value
 $('qualitySelect').onchange=e=>{setQuality(e.target.selectedIndex);studioSync()}
 $('tall').onclick=()=>enablePortrait(!portrait)
 $('clean').onclick=()=>cleanUI(true)
 $('spin').onclick=()=>{
   if(walking)switchPlace(0)
   orbiting=!orbiting;pristine=false;studioSync()
 }
 $('capture').onclick=cameraCut
 $('movie').onclick=movie
 $('fly').onclick=flight
 $('addView').onclick=()=>{
    if(album.length>=10)return
    let a=currentPose(),b=document.createElement('button')
    drawScene()
    let temp=document.createElement('canvas');temp.width=110;temp.height=88
    temp.getContext('2d').drawImage(canvas,0,0,temp.width,temp.height)
    b.style.backgroundImage='linear-gradient(#001b233d,#001b234d),url('+temp.toDataURL('image/jpeg',.86)+')'
    album.push(a);b.textContent=String(album.length)
    b.onclick=()=>loadView(a)
    $('views').append(b);studioSync()
 }
 $('undoView').onclick=()=>{album.pop();$('views').lastElementChild?.remove();studioSync()}
 window.addEventListener('keydown',e=>{
  if(systemIsOpen()||e.ctrlKey||e.altKey||e.metaKey||e.repeat||busyView()||meal)return
  if(keyIs(e,'photo')&&!record&&!route){cleanUI(false);setStudio(!pane.classList.contains('active'))}
  if(keyIs(e,'hideUI')&&!record){if(route)stopFlight();else cleanUI(!document.body.classList.contains('clean'))}
  if(e.code==='Escape'){stopFlight();setStudio(false);focusPick=false}
 })
 studioSync()
}
function setLensAt(x,y){
 let box=canvas.getBoundingClientRect()
 let px=clamp(floor((x-box.x)*canvas.width/box.width),0,canvas.width-1),py=clamp(floor((box.bottom-y)*canvas.height/box.height),0,canvas.height-1)
 const mat=new T.ShaderMaterial({
 uniforms:{depth:optics.depth,uvAt:{value:new T.Vector2((px+.5)/canvas.width,(py+.5)/canvas.height)},nearFar:optics.nearFar},
 vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:'uniform sampler2D depth; uniform vec2 uvAt,nearFar;void main(){float z=nearFar.x*nearFar.y/mix(nearFar.y,nearFar.x,texture2D(depth,uvAt).r);float n=clamp(z/95.,0.,1.)*255.;gl_FragColor=vec4(floor(n)/255.,fract(n),0.,1.);}'
 })
 let original=screenPass.children[0].material,buffer=new T.WebGLRenderTarget(1,1),color=new Uint8Array(4)
 screenPass.children[0].material=mat
 renderer.setRenderTarget(buffer);renderer.render(screenPass,screenCamera)
 renderer.readRenderTargetPixels(buffer,0,0,1,1,color)
 renderer.setRenderTarget(null);screenPass.children[0].material=original;buffer.dispose();mat.dispose()
 optics.focalDepth.value=max(.3,(color[0]+color[1]/255)*95/255)
 optics.defocus.value=max(.46,optics.defocus.value)
 focusPick=false;studioSync();toast('已对焦 · '+optics.focalDepth.value.toFixed(1)+' 米')
}
function adaptive(step){
 if(!autoRes||portrait||record||document.hidden||step>.5||route){
  frmAvg=frmCount=0
  return
 }
 frmAvg+=step;frmCount++
 // React to sustained slow frames quickly, recover slowly to avoid resize churn.
 if(frmAvg<1||frmCount<6)return
 const fps=frmCount/frmAvg
 if(fps>54&&frmAvg<3)return
 const s=clamp(resScale+(fps<30?-.12:fps<42?-.07:fps>54?.05:0),.69,1)
 if(s!==resScale){resScale=s;resize();$('pixels').textContent=canvas.width+' × '+canvas.height}
 frmAvg=frmCount=0
}
