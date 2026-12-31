function movable(name,x,y,z,w,h,parent){
 const mesh=finish(parent);mesh.position.set(x,y,z)
 let o=hit(name+' · 按住拖动',x,y+h*.5,z,w,h,w,()=>{mesh.rotation.y+=PI/4;renderer.shadowMap.needsUpdate=true;chime(659)},mesh)
 o.h=h
 o.home={x,y,z,rot:mesh.rotation.y}
}
// 归位：把拖乱的摆设放回它原来的地方。
function homeObject(o){
 if(!o?.home||!o.move)return
 o.move.position.set(o.home.x,o.home.y,o.home.z)
 o.move.rotation.y=o.home.rot
 o.p.set(o.home.x,o.home.y+o.h*.5,o.home.z)
 renderer.shadowMap.needsUpdate=true
 chime(523)
}
let yaw=.5,pitch=.531,dist=58,focus=V(0,3.1,0),burst=0,lights=false
function resize(){resizeOutput()}
// Use the same landmark boundaries for the map, location menu and follow camera.
function islandLocation(x,z,y,water=false,diving=false){
 const room=inside(x,z)
 if(room)return room
 if(water)return diving?7:6
 if(onCape(x,z))return x>16.94&&z> -3.62?12:11
 if(beach(x,z)>.34&&hypot(x,z)>11.56)return 6
 if(z>= -7.29)return 1
 if(y>7.7)return 9
 return x< -5.35&&z< -10.73&&z> -16.13?10:8
}
// Free aerial orbit and a walking camera in the same world.
const eyes=V(),walkStarts=[null,[-4.02,7.38,0,.013],[-2.15,-5.41,2.738,.223],[-.776,-4.402,-.733,.214],[-.847,-2.941,-1.907,.218],[-7.794,-1.296,.435,.14],[6.713,11.978,3.067,.29],[6.11,26.33,3.117,.156],[-2.07,-8.02,.021,.244],[-2.08,-20.96,3.028,.397],[-5.48,-11.03,1.014,.39],[12.02,-1.95,-.797,.077],[16.977,-1.717,-1.56,.144]]
let lift=0,walking=false,standing=H
function reset(){
 walking=place!==0;lift=0;resetMotion()
 if(!walking){
  yaw=.453;pitch=.525;dist=71.86;focus.set(2.55,.82,.24);camera.fov=max(32,Math.atan(.345/camera.aspect)*360/PI)
 }else{
  let [x,z,angle,slope]=walkStarts[place]
  eyes.set(x,0,z);standing=walkFloor(x,z)
  if(place===7)lift=-5.35
  yaw=angle;pitch=slope;camera.fov=camera.aspect<1?84:73
 }
 camera.updateProjectionMatrix()
}
function aim(){
 if(walking){
  camera.position.set(eyes.x,standing+1.56+lift+walkBob,eyes.z)
  if(camera.position.y<0){
   for(let [x,z,y,s] of reefBlocks){
    let d=hypot(eyes.x-x,eyes.z-z)/s
    if(d<1.72)camera.position.y=max(camera.position.y,y+s*1.79*(1.-smooth(.32,1.72,d))+.37)
   }
  }
  camera.lookAt(camera.position.clone().add(V(-sin(yaw)*cos(pitch),-sin(pitch),-cos(yaw)*cos(pitch))))
 }else{
  camera.position.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(dist).add(focus)
  camera.position.y=max(camera.position.y,ground(camera.position.x,camera.position.z)+.52,.51)
  camera.lookAt(focus)
 }
 camera.updateMatrixWorld();sky.position.copy(camera.position)
}
function toggleLights(){manualLight=!lights;setDayLight()}
function climate(){
 if(!autoDay)timeOfDay=dayPositions[lightSlot]
 setDayLight()
}
function syncClimateToggle(){
 const hidden=$('climate').classList.contains('collapsed'),button=$('climateToggle')
 button.title=(hidden?'显示':'隐藏')+'气候栏 ('+keyLabel(keyCode('climate'))+')'
 button.setAttribute('aria-label',hidden?'显示气候栏':'隐藏气候栏')
 button.setAttribute('aria-expanded',String(!hidden))
}
function toggleClimate(force){
 const climateBar=$('climate')
 const hidden=force===undefined?!climateBar.classList.contains('collapsed'):!!force
 climateBar.classList.toggle('collapsed',hidden)
 if(hidden&&$('options').classList.contains('shown'))closeMenu()
 rememberIsland('climateHidden',hidden)
 syncClimateToggle()
}
const overrides=new Set()
let southern=false, liveWeather=0, weatherStatus='正在查询天气'
function currentSeason(date){
 return (Math.floor(((date.getMonth()+10)%12)/3)+(southern?2:0))%4
}
function clockSlot(h){
 return h<5||h>=19?5:h<8?0:h<11?1:h<14?2:h<17?3:4
}
function weatherIndex(code){
 if(!Number.isInteger(code)||code<0||code>99)return null
 if(code>=95)return 5
 if((code>=71&&code<=77)||code===85||code===86)return 3
 if(code>=51)return 2
 if(code>=45)return 4
 return code<2?0:1
}
season=currentSeason(new Date())
weather=liveWeather
lightSlot=clockSlot(new Date().getHours());phase=slotPhase[lightSlot]
resize();reset();climate()
$('climateToggle').onclick=()=>toggleClimate()
toggleClimate(!!islandPrefs.climateHidden)
addEventListener('resize',resize)


const names=['海岛全景','庭院','客厅','书房','卧室','厨房','南湾码头','珊瑚浅海','听泉后院','望海山顶','蔬果园','柑橘花房','海风秋千']
const fields=['season','weather','time']
const choices=[['春日','盛夏','金秋','冬雪'],['晴朗','多云','细雨','飘雪','薄雾','雷雨'],factoryLights.map(([name,h])=>name+' '+String(floor(h)).padStart(2,'0')+':'+String(Math.round(h%1*60)).padStart(2,'0'))]
const svg=body=>'<svg class="art" viewBox="0 0 28 28">'+body+'</svg>'
const repeat=(n,str)=>Array.from({length:n},(_,i)=>'<g transform="rotate('+i*360/n+' 14 14)">'+str+'</g>').join('')
let flake=repeat(6,'<path d="M14 14V3m-3 3 3 3 3-3" stroke="#599ec0" stroke-width="1.9"/>')
const disc='<circle cx="14" cy="14" r="6.45" fill="#ffca55" stroke="#eba136"/>'
let cloud='<path d="M7 21a5 5 0 0 1 0-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 .4 9Z" stroke="#799faf" fill="#cde2e8"/>'
const art=[
 [repeat(5,'<path d="M14 15C7 13 7 4 11 3Q13 2 14 5Q16 1 18 4C21 10 16 14 14 15" fill="#ffb2be" stroke="#e48698" stroke-width="1.15"/>')+'<circle cx="14" cy="14" r="3.3" fill="#ffd769" stroke="#fff5d0"/>','<path d="M5 23C3 6 10 7 24 3Q25 26 5 23L19 9" fill="#9cc96c" stroke="#48805a"/>','<path d="m14 26 1-7-11 1 2-4-4-6 8 2 4-10 4 10 8-3-3 7 1 4-9-1" fill="#ed9852" stroke="#c35d32"/>',flake],
 [disc+repeat(8,'<path stroke="#e49528" stroke-width="2" d="M14 2v2.3"/>'),disc+cloud,'<g transform="translate(0,-4)">'+cloud+'</g><path stroke="#488cbb" d="m9 20-2 4m8-4-2 4m8-4-2 4"/>',flake,'<path d="M4 9h14M8 14h16M3 19h16M12 24h11" stroke="#7e9eaa" stroke-width="2.2"/>',cloud+'<path d="M14 11L9 20H14L12 26L21 15H16L19 11Z" fill="#ffc94a" stroke="#ab7922"/>'],
 ['<path d="M6 17a8 8 0 0 1 16 0" stroke="#db8354" fill="#ffcf92"/><path d="M3 18h22M6 22h16" stroke="#64a59a"/>','<circle cx="14" cy="14" r="10.5" stroke="#638787" fill="#edf6ee"/><path d="M14 6v8l5 2" stroke="#366565" stroke-width="2.2"/><circle r="1.7" cx="14" cy="14" fill="#da9146" stroke="none"/>','<circle cx="14" cy="13" r="8" fill="#f08e57" stroke="#cf6b47"/><path d="M2 17h24M5 21h18M9 25h10" stroke="#a0766c"/>','<path d="M16 3A11 11 0 1 0 25 17Q12 19 16 3" stroke="#a67a44" fill="#f6cd77"/>']
]
art[2]=[0,1,1,1,2,3].map(i=>art[2][i])
function redraw(){
 $('pad').classList.toggle('active',walking)

 fields.forEach((f,i)=>{
  let c=[season,weather,lightSlot][i]
  $(f).title=overrides.has(f)?"手动设置":f==="weather"?weatherStatus:"跟随现实"
  $(f).innerHTML=svg(art[i][c])+choices[i][c]+'<svg class="down" viewBox="0 0 20 20"><path d="m5 8 5 5 5-5"/></svg>'
 })
 $('door').title=place===0?'走进庭院':place===1?'进入客厅':'走到庭院'
}
let open=null,menuPanel=false
function closeMenu(){
 open=null
 menuPanel=false
 document.querySelectorAll('.shown').forEach(m=>m.classList.remove('shown'))
 document.querySelectorAll('[aria-expanded=true]').forEach(b=>b.setAttribute('aria-expanded','false'))
 resumeLook()
}
function menu(anchor,which,items,index,action){
 let same=anchor===open
 closeMenu()
 if(same)return
 setStudio(false)
 open=anchor;anchor.setAttribute('aria-expanded','true')
 let m=$(which)
 if(items){
  m.replaceChildren()
  if(which==='places'&&miya.active){
   const note=document.createElement('div')
   note.className='place-note'
   note.textContent='选择地点可快速抵达，点击地图可让 Miya 步行前往。'
   m.append(note)
  }
  items.forEach((name,i)=>{
   let b=document.createElement('button')
   b.innerHTML=name;b.classList.toggle('selected',index===i)
   b.onclick=()=>{closeMenu();action(i);redraw()}
   m.append(b)
  })
 }
 m.classList.add('shown')
 if(which!=='help'){
  let r=anchor.getBoundingClientRect()
  m.style.overflow='auto'
  if(which==='options'){
   m.style.top='auto';m.style.bottom=innerHeight-r.top+14+'px';m.style.maxHeight=r.top-25+'px'
  }else{
   m.style.bottom='';m.style.maxHeight=innerHeight-r.bottom-25+'px';m.style.top=r.bottom+14+'px'
  }
  m.style.left=clamp(which==='places'?r.left:r.left+r.width*.5-m.offsetWidth*.5,12,innerWidth-m.offsetWidth-12)+'px'
  m.scrollTop=0
  m.querySelector('.selected')?.scrollIntoView({block:'nearest'})
 }
}
fields.forEach((f,i)=>$(f).onclick=()=>menu($(f),'options',[...choices[i].map((n,j)=>svg(art[i][j])+n),'跟随现实'],overrides.has(f)?[season,weather,lightSlot][i]:choices[i].length,j=>{
 if(j===choices[i].length){
   overrides.delete(f)
   if(i===2){autoDay=false;studioSync()}
   syncEnvironment()
   if(i===1)toast(weatherStatus)
   return
 }
 overrides.add(f)
 if(i===0)season=j
 if(i===1)weather=j
 if(i===2){lightSlot=j;phase=slotPhase[j];autoDay=false;studioSync()} manualLight=null
 climate();chime([523,659,784,880,1047,988][j])
}))
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menu,#climate,#decorButton,#isleButton,#systemButton,#mTo,#mAct'))closeMenu()})
addEventListener('resize',()=>{closeMenu();if(pristine)reset()})
let timer
function toast(s){
 clearTimeout(timer);$('toast').textContent=s;$('toast').style.display='block'
 timer=setTimeout(()=>$('toast').style.display='none',1900)
}
function switchPlace(n){
 leaveStation()
 if(miya.active)leaveResident()
 if(busyView()||meal)releaseActivity()
 if(!n){
  if(lockedLook)aiming(false)
  // 回全景就没有第一人称可操作了：收起动作模式，别留下没有鼠标的隐藏界面。
  if(actionMode())cleanUI(false)
 }
 orbiting=false;focusPick=false;place=n;autoSwim=null
 clearPointer();pristine=true;reset()
 if(n&&n!==7&&!placing){
  endTrip();cancelJump()
  resident.set(eyes.x,residentY(eyes.x,eyes.z),eyes.z)
  watchResident();miya.angle=walkStarts[n][2];resetMotion()
 }
 climate();redraw();studioSync();chime(659)
 canvas.animate([{opacity:.42},{opacity:1}],{duration:335})
}
$('door').onclick=()=>{switchPlace(place===1?2:1);startLook()}
let backgroundMusic=true,ctx,audioOn=false,musicTimer,surfMix
function chime(freq,dur=1.3){
 if(!audioOn)return
 let osc=ctx.createOscillator(),gain=ctx.createGain(),at=ctx.currentTime
 osc.frequency.value=freq;osc.connect(gain);gain.connect(mixBus)
 gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.046,at+.027)
 gain.gain.exponentialRampToValueAtTime(.0001,at+dur)
 osc.start();osc.stop(at+dur+.06)
}
function music(){
 if(!ctx){
  ctx=new AudioContext();audioStage()
  let surf=ctx.createBufferSource(),buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
  let data=buffer.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=rand(-1,1)
  surf.buffer=buffer;surf.loop=true
  let filter=ctx.createBiquadFilter(),gain=ctx.createGain(),lfo=ctx.createOscillator(),scale=ctx.createGain()
  filter.frequency.value=642;gain.gain.value=.098;lfo.frequency.value=.124;scale.gain.value=.039
  surfMix={filter,gain,scale}
  lfo.connect(scale).connect(gain.gain);lfo.start();surf.connect(filter).connect(gain).connect(mixBus);surf.start()
 }
 audioOn=!audioOn
 syncSystem()
 if(!audioOn){clearInterval(musicTimer);ctx.suspend();return}
 ctx.resume();chime(523)
 let i=0,notes=[392,440,523,0,659,587,0,440,392,330,294,0,330,0,0,0,262,330,392,0,494,523,587,0,523,392,330,0,294,0,0,0]
 musicTimer=setInterval(()=>{let f=notes[i++%notes.length];if(f&&backgroundMusic&&!parlor.playing&&!echoGame.active)chime(f,3.4)},845)
}
redraw()

let stickX=0,stickZ=0
const pad=$('pad')
function stick(e){
 let r=pad.getBoundingClientRect(),dx=e.clientX-r.x-r.width/2,dz=e.clientY-r.y-r.height/2
 let len=max(25,hypot(dx,dz))
 stickX=dx/len;stickZ=dz/len
 pad.firstChild.style.transform='translate('+stickX*25+'px,'+stickZ*25+'px)'
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);stick(e)}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))stick(e)}
pad.onlostpointercapture=()=>{stickX=stickZ=0;pad.firstChild.style.transform='none'}
const keys=new Set(),pointers=new Map(),caster=new T.Raycaster(),pointer=new T.Vector2(),bbox=new T.Box3()
let drag=null,pristine=true,lastPinch=0,hover=null
function clearPointer(){
 pointers.clear();drag=null;$('tip').style.display='none';canvas.style.cursor='';hover=null
}
addEventListener('keydown',e=>{
 if(systemIsOpen())return
 if(miya.station&&!route&&(e.code==='Escape'||keyIs(e,'jump')||keyIs(e,'follow'))){e.preventDefault();e.stopImmediatePropagation();riseFromStation();return}
 if(placing&&e.code==='Escape'){cancelPlacement();return}
 if(e.altKey||e.metaKey||e.target.matches('input,select')&&e.code!=='Escape')return
 if(keyIs(e,'jump')&&e.target.matches('button:focus-visible'))return
 if(e.code==='Escape'&&e.repeat)return
 if(route&&e.code!=='Escape')return
 if(busyView()||meal){
  if(e.code==='Escape'){if(open)closeMenu();else leaveActivity();return}
  if(keyIs(e,'jump')){e.preventDefault();if(!e.repeat){if(castState)strike();else if(meal)stir()}}
  if(castState||meal||!isMoveCode(e.code))return
 }
 // 动作模式：Esc 一下就把鼠标还回来，界面也一起叫回来。
 if(e.code==='Escape'&&actionMode()&&!busyView()&&!meal&&!route){
  closeMenu();aiming(false);cleanUI(false);canvas.focus();return
 }
 if(miya.active&&!busyView()){
  if(e.code==='Escape'&&lockedLook){aiming(false);return}
  if(e.code==='Escape'&&miya.escLook>performance.now())return
  if(e.code==='Escape'){if(open)closeMenu();else endTrip();canvas.focus();return}
  if(keyIs(e,'jump')&&!swingSeat&&!busyView()){e.preventDefault();if(!e.repeat&&!miya.jump&&!miya.fitting){endTrip();miya.jump=.001}return}
  if(keyIs(e,'resetView')){resetMiyaCamera();return}
  if(keyIs(e,'view')&&!e.repeat){toggleView();return}
 }
 if(swingSeat&&isMoveCode(e.code)){
  swingSeat=false;eyes.set(swingX-.88,0,swingZ);jumpTime=0
  if(keyIs(e,'jump')){e.preventDefault();return}
 }
 if(keyIs(e,'view')&&!e.repeat&&!e.ctrlKey){toggleView();return}
 if(e.code==='Escape'&&lockedLook)aiming(false)
 if(keyIs(e,'jump')&&walking&&!e.repeat&&ground(eyes.x,eyes.z)>.03)jumpTime=.12
 if(e.code==='Escape'){closeMenu();clearPointer();canvas.focus()}
 if(keyIs(e,'resetView')&&!e.ctrlKey){pristine=true;reset()}
 if(keyIs(e,'toon')&&!e.repeat&&!e.ctrlKey)toggleToon()
 if(keyIs(e,'climate')&&!e.repeat&&!e.ctrlKey)toggleClimate()
 if(isMoveCode(e.code)){
  if(miya.active&&!e.repeat&&!lockedLook&&!miya.station&&!busyView()&&!meal&&!placing&&!focusPick&&!record&&!miya.fitting&&!chatShown&&!open&&!$('studio').classList.contains('active')&&['forward','back','left','right'].some(k=>keyIs(e,k)))startLook()
  e.preventDefault()
  keys.add(e.code)
 }
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();clearPointer()})
function cast(x,y){
 let box=canvas.getBoundingClientRect();pointer.set(2*(x-box.left)/box.width-1,1-2*(y-box.top)/box.height)
 caster.setFromCamera(pointer,camera)
 return caster.ray
}
const reach=3.6
function picked(x,y,skip){
 let ray=cast(x,y),best=Infinity,selected=null
 let self=miya.active?resident:walking?{x:eyes.x,y:standing+1.1+(submerged?lift:0),z:eyes.z}:camera.position
 for(let o of targets){
 if(o===skip)continue
  if(!!o.marine!==submerged)continue
  if(walking&&o.name.startsWith('木屋'))continue
  if(place>=2&&place!==6&&o.name.startsWith('走进'))continue
  if(walking&&o.name==='前往南湾码头')continue
  if(place===0&&o.p.y>=F&&inside(o.p.x,o.p.z)&&!o.name.startsWith('走进')&&!o.name.startsWith('木屋'))continue
  bbox.min.copy(o.p).sub(o.r);bbox.max.copy(o.p).add(o.r)
  let p=ray.intersectBox(bbox,V())
  if(p){
   let dx=self.x-clamp(self.x,bbox.min.x,bbox.max.x),dy=self.y-clamp(self.y,bbox.min.y,bbox.max.y),dz=self.z-clamp(self.z,bbox.min.z,bbox.max.z)
   if(dx*dx+dy*dy+dz*dz>reach*reach)continue
   let d=p.distanceTo(camera.position)
   if(d<best&&(!walking||d<9||o.name==='扬帆')){
    if(walking&&d>1&&barriers.some(b=>{
     if(b.top<7)return false
     bbox.min.set(b.x-b.w*.5,F,b.z-b.d*.5);bbox.max.set(b.x+b.w*.5,b.top,b.z+b.d*.5)
     const q=ray.intersectBox(bbox,V())
     return q&&q.distanceTo(camera.position)<d-.14
    }))continue
    selected=o;best=d
   }
  }
 }
 return selected
}
function drop(o,x,y){
 let ray=cast(x,y)
 if(ray.direction.y>=-.001)return
 const at=h=>ray.at((h+o.h*.5-ray.origin.y)/ray.direction.y,V())
 let base=place<2||place===6?H:F,pt=at(base),level=base
 let found=false
 for(let s of surfaces){
  let a=at(s.y);if(s.y+o.h*.5>=ray.origin.y)continue
  if(abs(a.x-s.x)<=s.w*.5&&abs(a.z-s.z)<=s.d*.5&&s.y>=level){
   pt=a;level=s.y;found=true
  }
 }
 if(!found){
  if(inside(pt.x,pt.z)){level=F;pt=at(F)}else{
   for(let i=0;i<5;i++){level=ground(pt.x,pt.z);pt=at(level)}
   if(stairEdge(pt.x,pt.z)<o.r.x||pondRadius(pt.x,pt.z)<1.04)return
   if(level<.14||pt.z<.6&&pt.z>-7.05&&pt.x>-10.5&&pt.x<4.65)return
   if(pathDist(pt.x,pt.z)<.05)level+=.045
  }
 }
 if(barriers.some(b=>abs(b.x-pt.x)<b.w/2+o.r.x*.46&&abs(b.z-pt.z)<b.d/2+o.r.z*.46&&(b.top>7||b.top>level+.05)))return
 if(!Number.isFinite(pt.x+pt.z)||hypot(pt.x,pt.z)>21)return
 if(targets.some(k=>k!==o&&k!==o.replacing&&k.move&&abs(pt.x-k.p.x)<(o.r.x+k.r.x)*.8&&abs(pt.z-k.p.z)<(o.r.z+k.r.z)*.8&&abs(k.p.y-level)<k.h))return
 o.move.position.set(pt.x,level,pt.z);o.p.set(pt.x,level+o.h/2,pt.z)
 renderer.shadowMap.needsUpdate=true
 return true
}
function zoom(scale){
 if(miya.active){if(miya.photo)miya.photo.distance=clamp(miya.photo.distance*scale,.68,6)
  else miya.radius=clamp(miya.radius*scale,1.3,6)
  return}
 pristine=false
 if(walking){camera.fov=clamp(camera.fov*scale,40,98);camera.updateProjectionMatrix();return}
 dist=clamp(dist*scale,.64,place<2?max(93,78/camera.aspect):9)
}
function pinchDist(){let [a,b]=pointers.values();return hypot(a.x-b.x,a.y-b.y)}
canvas.oncontextmenu=e=>e.preventDefault()
// 点一下场景就进动作模式：鼠标锁上了才藏界面，锁不上就保持界面。
function enterAction(){
 if(actionMode())return
 if(!walking&&!miya.active){
  // 全景不能把鼠标交给视角；点画面不藏界面，免得“界面没了鼠标还在”。
  toast('按 G 控制 Miya')
  return
 }
 if(lockedLook&&lockHeld()){cleanUI(true);return}
 cleanUI(true)
 if(!startLook())cleanUI(false)
}
canvas.onwheel=e=>{
 e.preventDefault();if(busyView()||meal)return
 // 界面模式下滚轮也不操作场景，只能点 UI 或点画面进入操作模式。
 if(!miya.active&&!actionMode()&&!placing&&!focusPick&&!voyage.active)return
 zoom(exp(clamp(e.deltaY,-200,200)*.00136))
}
canvas.onpointerdown=e=>{
 if(castState||meal)return
 if(voyage.active){
  drag={x:e.clientX,y:e.clientY,boat:true};canvas.setPointerCapture(e.pointerId);return
 }
 // 输入框开着的时候，岛上点哪儿都是把它收掉。
 if(dismissChat())return
 // A scene press captures the mouse, never a destination. Keep photo
 // framing, placement and touch gestures independent of pointer lock.
 if(miya.active&&e.pointerType==='mouse'&&!lockedLook&&!placing&&!focusPick&&!route&&!record&&!miya.station&&!miya.fitting&&!$('studio').classList.contains('active')){
  if(e.button===0)startLook()
  return
 }
 // 界面模式只点 UI；全景下可以按住左键拖动视角，轻点画面才进操作模式。
 if(!miya.active&&!actionMode()&&!placing&&!focusPick&&!route){
  if(e.button!==0)return
  canvas.focus()
  if(!walking)orbiting=false
  drag={x:e.clientX,y:e.clientY,button:0,moved:false,ui:true,orbit:!walking}
  try{canvas.setPointerCapture(e.pointerId)}catch{}
  return
 }
 if(lockedLook){
  // 界面模式里左键是「进操作模式」，不是互动。
  if(!actionMode()){enterAction();return}
  lookDown(e);return
 }
 // 操作模式里鼠标锁掉了（切程序、切窗口、浏览器拒了锁）：点一下把视角收回来。
 if(actionMode()&&e.pointerType==='mouse'&&e.button===0&&(walking||miya.active)&&!busyView()&&!meal&&!route&&!record){
  if(document.pointerLockElement!==canvas&&startLook())return
 }
 let x=e.clientX,y=e.clientY
 if(route)return
 if(focusPick){setLensAt(x,y);return}
 orbiting=false;canvas.focus();canvas.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,{x,y})
 if(pointers.size>1){drag=null;lastPinch=pinchDist();return}
 drag={x,y,button:e.button,obj:!placing&&e.button===0?picked(x,y):null,moved:false}
 $('tip').style.display='none'
}
canvas.onpointermove=e=>{
 if(castState||meal)return
 if(voyage.active){
  if(drag?.boat){voyage.yaw-=(e.clientX-drag.x)*.005;voyage.tilt=clamp(voyage.tilt+(e.clientY-drag.y)*.021,-1.63,4.61);drag.x=e.clientX;drag.y=e.clientY}
  return
 }
 // 界面模式悬停不出提示、不碰场景；全景拖动转视角，摆放物品和摄影对焦除外。
 if(!miya.active&&!actionMode()&&!placing&&!focusPick){
  if(drag?.ui){
   if(!drag.moved&&hypot(e.clientX-drag.x,e.clientY-drag.y)>3)drag.moved=true
   if(drag.orbit&&drag.moved){
    let dx=e.clientX-(drag.lx??drag.x),dy=e.clientY-(drag.ly??drag.y)
    yaw-=dx*.005;pitch=clamp(pitch+dy*.004,-1.12,1.52)
    pristine=false;orbiting=false;canvas.style.cursor='grabbing'
   }
   drag.lx=e.clientX;drag.ly=e.clientY
  }
  $('tip').style.display='none'
  if(!(drag?.ui&&drag.orbit&&drag.moved))canvas.style.cursor=''
  hover=null
  return
 }
 if(lockedLook||entryLook){lookMove(e);return}
 if(miya.active&&e.pointerType==='mouse'&&!placing&&!focusPick&&!miya.station&&!drag&&!$('studio').classList.contains('active')){
  canvas.style.cursor='';$('tip').style.display='none';return
 }
 let x=e.clientX,y=e.clientY,prev=pointers.get(e.pointerId)
 if(prev)pointers.set(e.pointerId,{x,y})
 if(pointers.size>=2){let d=pinchDist();if(d>4&&lastPinch>4)zoom(lastPinch/d);lastPinch=d;return}
 if(drag&&prev){
  if(hypot(x-drag.x,y-drag.y)>3)drag.moved=true
  if(!drag.moved)return
  canvas.style.cursor='grabbing'
  if(drag.obj?.move&&drag.button===0){drop(drag.obj,x,y);return}
  pristine=false
  let dx=x-prev.x,dy=y-prev.y
  if(miya.active){panMiya(dx,dy);return}
  if(drag.button===2&&!walking){
   focus.x-=dist*.001*(dx*cos(yaw)+dy*sin(yaw));focus.z+=dist*.001*(dx*sin(yaw)-dy*cos(yaw))
  }else{
   yaw-=dx*.005;pitch=clamp(pitch+dy*.004,-1.12,1.52)
  }
 }else if(e.pointerType==='mouse'){
  if(placing){previewPlacement(x,y);return}
  hover=picked(x,y)
  let tip=$('tip')
  canvas.style.cursor=hover?(hover.move?'grab':'pointer'):'grab'
  tip.style.display=hover?'block':'none'
  if(hover){
   tip.textContent=hover.name;tip.style.left=clamp(x,98,innerWidth-98)+'px';tip.style.top=max(45,y-17)+'px'
  }
 }
}
canvas.onpointerleave=()=>{$('tip').style.display='none'}
canvas.onpointerup=e=>{
 if(busyView()||meal){drag=null;return}
 let d=drag;drag=null
 if(d?.ui){
  pointers.delete(e.pointerId)
  if(e.button===0&&!d.moved&&!actionMode()&&!placing)enterAction()
  canvas.style.cursor=actionMode()||placing?'grab':''
  return
 }
 if(lockedLook){lookUp();return}
 pointers.delete(e.pointerId)
 if(d&&!d.moved&&d.button===0){
  if(placing)confirmPlacement(e.clientX,e.clientY)
  else if(!miya.active&&!actionMode())enterAction()
  else{
   if(d.obj===miyaTarget&&miya.active)rig.actor3d.react('tap')
   else{
    // Miya's box can sit in front of a clickable prop without her pixels
    // being under the cursor; fall through to whatever is behind her.
    let obj=d.obj===miyaTarget?picked(e.clientX,e.clientY,miyaTarget):d.obj
    if(obj)obj.click()
    else if(place<2||place===6){
     let p=cast(e.clientX,e.clientY).intersectPlane(new T.Plane(V(0,1,0),0),V())
     if(p&&ground(p.x,p.z)<.01&&hypot(p.x,p.z)<100)ripple(p)
    }
   }
  }
 }else if(d?.obj?.move&&d.moved){if(d.obj.collectible)saveFurnishings();else afterRelocation(d.obj);chime(523)}
 canvas.style.cursor=actionMode()||placing?'grab':''
}
canvas.onpointercancel=clearPointer
function walkFloor(x,z){
 if(abs(x-jetX)<.926&&z>=14.66&&z<22.88)return max(jetY,ground(x,z))
 if(z<=trailFoot){const y=trailSurface(x,z);if(y!==null)return y}
 if(abs(x-gx)<2.27&&abs(z-gz)<2.644)return H+.093
 if(z< -6.68&&z>=-7.71&&abs(x+2.05)<1.408)return F
 if(z< -7.7&&z>=-9.78&&abs(x+2.05)<.96)return F-1.31*clamp((-z-7.7)/2.08)
 if(z< -8&&pondRadius(x,z)<.99)return max(H-.135,ground(x,z))
 if(inside(x,z)||x> -10.57&&x<5.3&&z>-.98&&z<(x< -7.15?.565:1.09)||x>=3.47&&x<5.29&&z>-5.45&&z<1.09)return F
 if(x> -5.59&&x< -2.47&&z>1.05&&z<3.54)return F-clamp((z-1.05)/2.49)*1.31
 if(x> -8.59&&x< -6.91&&z>.55&&z<2.96)return F-clamp((z-.55)/2.41)*1.31
 return max(0,ground(x,z))
}
function canStand(x,z){
 if(hypot(x,z)>47||z< -10.5&&pondRadius(x,z)<.955||z< -15.23&&z> -18.64&&abs(x+2.33)<1.29)return false
 if(nearTrailRail(x,z,.18))return false
 let h=walkFloor(x,z)
 if(h>standing+.65+max(0,lift))return false
 if(lift< -1.58&&h>.4)return false
 if(standing+lift<.57){
  for(let [rx,rz,r,crest] of breakers){
   if(standing+1.56+lift<crest+.26&&hypot(x-rx,z-rz)<r*1.03)return false
  }
 }
 for(let b of barriers){
  if(abs(b.x-x)<b.w/2+.139&&abs(b.z-z)<b.d/2+.139&&(b.top>=7||h+lift+.24<b.top))return false
 }
 return true
}
function locomotion(delta){
 const ctrl=isDown('crouch'),run=isDown('run')&&!ctrl
 let s=delta*(walking?(place===7?3.25:ctrl&&standing>.12?1.24:run?5.31:2.41):clamp(dist*.159,2.1,12))
 let x=isDown('right')-isDown('left'),z=isDown('back')-isDown('forward'),y=(isDown('jump')-ctrl)*delta*(walking?3.25:s/delta||0)
 if(x||y||z)pristine=false
 if(walking){x+=stickX;z+=stickZ}
 let stride=s/max(1,hypot(x,z));x*=stride;z*=stride
 let dx=x*cos(yaw)+z*sin(yaw),dz=z*cos(yaw)-x*sin(yaw)
 if(walking){
  const count=max(1,Math.ceil(hypot(dx,dz)/.082)),startX=eyes.x,startZ=eyes.z
  for(let j=0;j<count;j++){
    if(canStand(eyes.x+dx/count,eyes.z))eyes.x+=dx/count
    if(canStand(eyes.x,eyes.z+dz/count))eyes.z+=dz/count
  }
  let floorAt=walkFloor(eyes.x,eyes.z)
  standing=mix(standing,floorAt,1-exp(-21*delta))
  let water=ground(eyes.x,eyes.z)<.03&&standing<.18
  footInput(delta,water,y)
  let step=hypot(eyes.x-startX,eyes.z-startZ)
  strideAngle+=step*8.2
  walkBob=mix(walkBob,step>0&&!water&&abs(lift)<.1&&lockedLook?sin(strideAngle)*(run?.029:.014):0,1-exp(-14*delta))
  let loc=islandLocation(eyes.x,eyes.z,standing,water,water&&lift< -1.562)
  if(loc!==place){place=loc;redraw()}

  return
 }
 focus.x=clamp(focus.x+dx,-63,63);focus.z=clamp(focus.z+dz,-63,63)
 focus.y=clamp(focus.y+y,.42-sin(pitch)*dist,64)
}
function doorPosition(){
 const btn=$('door')
 if(place>=6){btn.style.display='none';return}
 let exit=place>1
 let kitchen=walking&&eyes.x< -6
 let p=V(kitchen?-7.814:-4.02,F+(exit?1.93:1.24),kitchen?-.67:-.92)
 let r=p.distanceTo(camera.position)
 p.project(camera)
 btn.style.display=p.z>0&&p.z<1&&abs(p.x)<.94&&abs(p.y)<.77&&(!walking?cos(yaw)>-.11&&dist>3:r>1.29&&r<10&&(!exit||place===2||place===5))?'flex':'none'
 let rct=canvas.getBoundingClientRect();btn.style.left=(rct.left+rct.width*(p.x+1)/2)+'px';btn.style.top=(rct.top+rct.height*(1-p.y)/2)+'px'
 btn.title=!walking?'走进庭院':exit?'走出木屋':kitchen?'进入厨房':'进入客厅'
 btn.onclick=()=>{switchPlace(!walking||exit?1:kitchen?5:2);startLook()}
}
function discTexture(){
 const c=document.createElement('canvas');c.width=c.height=128
 let ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#fff');g.addColorStop(.17,'#ffffffa0');g.addColorStop(.47,'#ffffff38');g.addColorStop(1,'#ffffff00')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
}
const glow=discTexture()
function halo(v,s,col=0xffa545){
 let sp=new T.Sprite(new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,color:col,transparent:true,depthWrite:false}))
 sp.position.copy(v);sp.scale.setScalar(s);island.add(sp);return sp
}
let glows=lanterns.map(v=>halo(v.clone().add(V(.17,0,.24)),2.72))
for(let x of [-6.2,-5.54,-2.5,-.58,1.18,2.47])glows.push(halo(V(x,5.94,x<0?-.59:-.023),3.14))
for(let j=0;j<4;j++)glows.push(halo(V(gx,H+2.66+.13*cos(j*3),gz-1.92+1.28*j),2.43))
const ripples=[]
function ripple(p){
 splashAt(p.x,p.z,1.23)
 chime(990,.56)
 for(let i=0;i<3;i++){
  let ring=new T.Mesh(new T.RingGeometry(.948,1,64),new T.MeshBasicMaterial({color:0xf7ffff,transparent:true,depthWrite:false}))
  ring.rotation.x=-PI/2;ring.position.copy(p);ring.position.y=.086;ring.userData.start=now+.18*i
  island.add(ring);ripples.push(ring)
 }
}
function particles(n,size){
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(n*3),3))
 let ps=new T.Points(geo,new T.PointsMaterial({size,transparent:true,depthWrite:false}))
 ps.frustumCulled=false;scene.add(ps);return ps
}
const drift=particles(570,.075),storm=particles(5900,.071)
drift.material.map=glow
const petalGeo=new T.BufferGeometry()
petalGeo.setAttribute('position',new T.Float32BufferAttribute([0,0,0, -.016,.015,0, -.018,.032,.006, -.009,.041,.012, 0,.034,.012,.009,.041,.012, .018,.032,.006, .016,.015,0],3))
petalGeo.setIndex([0,1,4,1,2,4,2,3,4,0,4,7,7,4,6,6,4,5])
const petalsFalling=new T.InstancedMesh(petalGeo,new T.MeshBasicMaterial({side:T.DoubleSide}),300)
petalsFalling.frustumCulled=false;scene.add(petalsFalling)
const spinner=new T.Object3D()
for(let i=0;i<300;i++)petalsFalling.setColorAt(i,C([0xffd3dc,0xffedf0,0xffa8be][i%3]))
const snowDots=document.createElement('canvas');snowDots.width=snowDots.height=32
const snowCtx=snowDots.getContext('2d'),soft=snowCtx.createRadialGradient(16,16,0,16,16,16)
soft.addColorStop(0,'#fff');soft.addColorStop(.46,'#ffffffef');soft.addColorStop(1,'#ffffff00')
snowCtx.fillStyle=soft;snowCtx.fillRect(0,0,32,32)
storm.material.map=new T.CanvasTexture(snowDots)
splash.material.map=storm.material.map
plankton.material.map=storm.material.map
let rainGeo=new T.BufferGeometry()
rainGeo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(5900*6),3))
let rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xcceaff,transparent:true,opacity:.29,depthWrite:false}))
rain.frustumCulled=false;scene.add(rain)
const motes=Array.from({length:5900},()=>[rand(),rand(),rand(),rand()])
function animateAir(dt){
 burst=max(0,burst-dt*.29)
 drift.visible=true
 let count=264+floor(max(U.flurry.value,burst)*305)
 petalsFalling.visible=season===0||season===2
 petalsFalling.material.color.set(season===2?0xef8117:0xffffff).multiplyScalar(1.-.58*U.night.value)
 petalsFalling.count=Math.ceil(count*.5)
 drift.geometry.setDrawRange(0,count)
 drift.material.size=walking?.119:season===1?.249:.316
 drift.material.color.set([0xffd6e0,0xffef94,0xff9837,0xf3fbff][season])
 drift.material.opacity=phase===3?.51:.89
 let p=drift.geometry.attributes.position
 for(let i=0;i<count;i++){
  let [a,b,c,d]=motes[i],f=(b+now*(.063+.038*c))%1
  let x=tx+(a-.5)*6-f*6.8+sin(now+d*12)*.55,z=tz+(d-.5)*5+f*5.75+.53*cos(now+c*8)
  if(i%2===0){
   x=frontRoot.x+(a-.5)*4.21+f*4.9+.61*sin(now*1.28+11*d)
   z=frontRoot.z+(d-.5)*3.19+f*1.46+.36*cos(now*.86+c*8)
   let y=H+4.9-f*4.97+c*.46
   if(season===0||season===2){
    if(i%10===0){
      x=-6.92+.61*a+f*2.88+.41*cos(now*.94+18*d)
      z=3.06+.46*c-5.39*f
      y=6.65-2.17*f*f+.19*sin(now*1.07+a*23)
      if(f>.91)y=max(y,F+.026)
    }
    spinner.position.set(x,y,z)
    spinner.rotation.set(2.2*now+i,1.7*now+d*19,1.3*now+a*21)
    spinner.scale.setScalar((1.1+1.09*c)*(walking?1:1.65)*(season===2?1.48:1));spinner.updateMatrix()
    petalsFalling.setMatrixAt(i/2,spinner.matrix)
    y=-10
   }
   p.setXYZ(i,x,y,z)
  }else p.setXYZ(i,x,inside(x,z)?-3:H+6.68-f*6.51+c*.69,z)
 }
 petalsFalling.instanceMatrix.needsUpdate=true
 p.needsUpdate=true
 let snowy=weather===3
 storm.visible=snowy;rain.visible=U.wet.value>0
 if(!rain.visible&&!snowy)return
 rain.material.opacity=(walking?.314:.204)*(1.-.36*U.night.value)
 let data=(snowy?storm:rain).geometry.attributes.position
 let num=place<2||place===6?5900:1940
 if(place===1)num=2650
 if(!snowy)num=floor(num*.61)
 ;(snowy?storm:rain).geometry.setDrawRange(0,num*(snowy?1:2))
 storm.material.size=walking?.095:.352
 storm.material.opacity=.865-.19*U.night.value
 for(let i=0;i<num;i++){
  let [a,b,c,d]=motes[i],f=(c+now*(snowy?.12:.9)*(.8+.52*d))%1
  let x=(a-.5)*(walking?32:51)-f*(weather===5?6:2.8)+sin(now+a*181)*.45+(walking?eyes.x:0),z=(b-.5)*(walking?32:48)+(walking?eyes.z:0),y=16*(1-f)
  if(x>-11&&x<4.3&&z>-7.56&&z<.83&&y<7.83||abs(x-gx)<2.27&&abs(z-gz)<2.68&&y<6.64)y=-7
  if(snowy)data.setXYZ(i,x,y,z)
  else{data.setXYZ(i*2,x,y,z);data.setXYZ(i*2+1,x-(weather===5?.184:.068),y-.341,z)}
 }
 data.needsUpdate=true
}
function syncEnvironment(){
 const date=new Date()
 const before=[season,weather,lightSlot]
 if(!overrides.has('season'))season=currentSeason(date)
 if(!overrides.has('weather'))weather=liveWeather
 if(!overrides.has('time')&&!autoDay){lightSlot=clockSlot(date.getHours());phase=slotPhase[lightSlot]}
 if(before[0]!==season||before[1]!==weather||before[2]!==lightSlot)climate()
 redraw()
}
async function refreshWeather(){
 const local=await parent.pet.islandEnvironment().catch(()=>null)
 southern=!!local?.south
 const next=weatherIndex(local?.code)
 if(next!==null)liveWeather=next
 weatherStatus=next===null?'天气暂不可用，沿用当前场景':'实时天气 · '+local.name
 syncEnvironment()
}
prepareLife();seasonProps();installStudio();setupPlay();setupThemes();setupGames();setupMiya();setupStations();installRoutine();setupSystem();redraw()
const updateMap=setupMiniMap()
let last=performance.now()/1000
function render(){
 U.see.value=0
 let stamp=performance.now()/1000,step=stamp-last
 let moveDt=min(.075,step);last=stamp
 let delta=filmPause?0:moveDt*filmRate
 now+=delta;U.clock.value=now
 sampleFps(stamp)
 const trace=window.islandBench
 const t0=trace&&performance.now()
 adaptive(step);tuneGrass(step)
 if(route)updateRoute(moveDt)
 else if(castState)fishFrame(moveDt)
 else if(voyage.active)steerBoat(moveDt)
 else if(meal)stewFrame(moveDt)
 else if(!miya.active){
   if(orbiting)yaw+=moveDt*.123
   locomotion(moveDt);aim()
 }
 stepResident(filmPause?0:miya.active?moveDt:delta)
 const t1=trace&&performance.now()
 updateSwing(delta);updateGrove();updateFood(delta);updateReticle();tickWorld(delta);brightFootprints();updateShortcuts();updateYard(delta);updateMap();
 if(parlor.playing)parlor.disc.rotation.y-=delta*3.49;
 doorPosition();animateAir(delta);updateCoast(delta);swayBoat(delta)
 for(let i=ripples.length-1;i>=0;i--){
  let r=ripples[i],v=now-r.userData.start
  r.visible=v>0;r.position.y=seaY(r.position.x,r.position.z)+.031;r.scale.setScalar(.1+v*1.62);r.material.opacity=clamp(1-v*.61)
  if(v>1.7){island.remove(r);r.geometry.dispose();r.material.dispose();ripples.splice(i,1)}
 }
 for(let sp of glows){sp.visible=lights;sp.material.opacity=(.367+.034*sin(now*5+sp.position.z))*U.lit.value}
 for(let {ship,x,z,action} of ships){
  ship.position.y=sin(now*1.56+x)*.076+seaY(ship.position.x,z)*.48;ship.rotation.z=sin(now*1.61+z)*.051
  ship.userData.speed=(ship.userData.speed||0)*exp(-delta*.29);ship.position.x+=ship.userData.speed*delta
  action.p.x=ship.position.x
 }
 updateLagoon(delta);ecology(delta);tidepoolMotion(delta)
 if(audioOn&&surfMix)ambient(delta)
 const t2=trace&&performance.now()
 drawScene()
 if(trace)trace.frames.push([stamp*1000,t1-t0,t2-t1,performance.now()-t2,canvas.width,rig.actor3d.action,resident.y,resident.z,camera.position.y])
 record?.capture?.()
 requestAnimationFrame(render)
}
while(!await rig.actor3d.ready){
 await new Promise(resolve=>{
  parent.dispatchEvent(new CustomEvent('island-retry',{detail:resolve}))
 })
 void rig.actor3d.select(rig.look)
}
watchResident()

render();$('wait').style.opacity='0'


void refreshWeather()
setInterval(syncEnvironment,60000)
setInterval(refreshWeather,15*60000)
