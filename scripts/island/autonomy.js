import {routineChoices} from './routine.js'

const activities={
 bed:['卧室休息'],sofa:['沙发小憩'],tea:['喝杯茶'],study:['去书房',6],
 garden:['去菜园',9],flowers:['看樱花',2],pond:['在池边听泉',8],
 beach:['海边散步',3],sunset:['看日落',3],pier:['看帆船',4],
 stretch:['伸个懒腰'],wave:['打招呼']
}
const routine={enabled:islandPrefs.autonomy!==false,idle:0,mood:0,active:false,task:'',remaining:0,behavior:'',elapsed:0,index:0,context:''}
function routineLabel(){
 const r=routine
 if(!r.active)return ''
 return (r.mood>10?'开心 · ':r.mood< -10?'想安静一会 · ':'')+(activities[r.task]?.[0]||'休息')
}
function setRoutineLabel(){
 const b=$('routineStatus')
 b.hidden=!routine.active
 b.textContent=routineLabel()+'　·　接管'
}
function cancelRoutine(){
 const r=routine
 r.idle=0
 if(!r.active)return
 r.active=false;r.task=r.behavior='';r.remaining=r.elapsed=0
 if(miya.mode==='routine')endTrip()
 if(miya.station?.autonomous)leaveStation()
 setRoutineLabel()
}
function startRoutine(){
 if(!miya.active||miya.fitting||record||route||meal||busyView()||placing||miya.jump||swingSeat||miya.station)return false
 endTrip();miya.photo=null
 Object.assign(routine,{active:true,index:0,task:'',remaining:0,context:'',elapsed:0})
 chooseActivity()
 return true
}
function chooseActivity(){
 const r=routine,choices=routineChoices(phase,weather,r.mood)
 const context=choices.join('/')
 if(r.context!==context){r.index=0;r.context=context}
 r.elapsed=0;r.behavior=''
 for(let i=0;i<choices.length;i++){
  const id=choices[r.index++%choices.length],station=stations[id],stop=activities[id][1]
  const dest=station?.exit||(stop!=null?stops[stop].slice(2):null)
  if(dest&&hypot(resident.x-dest[0],resident.z-dest[1])>.65){
   if(!requestWalk(...dest,stop??-1,'routine'))continue
   if(!miya.points.length)continue
  }
  r.task=id;r.remaining=0;setRoutineLabel()
  return
 }
 r.task='stretch';r.remaining=0;setRoutineLabel()
}
function routineBlocked(){
 return !miya.active||miya.fitting||busyView()||route||record||filmPause||meal||placing||swingSeat||chatShown||
  document.hidden||systemIsOpen()||wheelOpen()||open||$('studio').classList.contains('active')||
  parent.document.querySelector('#sheet:not([hidden]),#closet:not([hidden]),[id$="-modal"]:not([hidden])')
}
function dailyTick(dt){
 const r=routine
 if(!r.active&&!r.enabled)return
 if(keys.size||drag||abs(stickX)+abs(stickZ)>.12){
  if(r.active&&miya.station?.autonomous){
   const pressed=[...keys];cancelRoutine();pressed.forEach(k=>keys.add(k))
  }else cancelRoutine()
  return
 }
 if(routineBlocked()){
  r.idle=0
  return r.active
 }
 if(!r.active){
  if(miya.mode!=='stay'||miya.station||miya.jump){r.idle=0;return}
  if(!r.idle)r.idle=performance.now()
  if(performance.now()-r.idle>=60000)startRoutine()
  return
 }
 if(miya.mode==='routine'){
  if(miya.next<miya.points.length){
   if((weather===2||weather===3||weather===5||phase===3)&&!stations[r.task]&&r.task!=='study'){
    endTrip();chooseActivity()
   }
   return
  }
  endTrip()
 }
 if(r.remaining>0){
  r.elapsed+=dt;r.remaining-=dt
  if(r.remaining<=0){
   if(miya.station?.autonomous)riseFromStation()
   else chooseActivity()
  }
  return
 }
 if(miya.station)return
 if(r.elapsed>0){chooseActivity();return}
 if(stations[r.task]){
  const spot=stations[r.task]
  if(hypot(resident.x-spot.exit[0],resident.z-spot.exit[1])<1.55&&useStation(r.task,true)){
   r.remaining=r.task==='bed'?55:26
  }else{r.behavior='look';r.remaining=7}
 }else{
  r.behavior=['stretch','wave'].includes(r.task)?r.task:'look'
  r.remaining=r.behavior==='look'?14:5
 }
}
function stretchWeight(){
 if(routine.behavior==='stretch')return smooth(0,.8,min(routine.elapsed,routine.remaining))
 return rig.actor3d.stretch
}
function idleGesture(h){
 const {behavior,elapsed:t,remaining}=routine
 if(!behavior||miya.station)return
 const k=smooth(0,.8,min(t,remaining)),bone=id=>h.getNormalizedBoneNode(id).rotation
 if(behavior==='look'){
  bone('head').y+=k*.4*sin(t*.72)
  bone('head').x-=k*.12
  bone('chest').y+=k*.14*sin(t*.72)
 }else if(behavior==='wave'){
  bone('rightUpperArm').z-=k*1.5
  bone('rightLowerArm').z-=k*(1.22+.34*sin(8*t))
  bone('head').z+=k*.15
 }else{
  stretchPose(id=>h.getNormalizedBoneNode(id),k,t)
 }
}
function stretchPose(node,k,t){
  const bone=id=>node(id).rotation
  for(const side of ['left','right']){
   const sign=side==='left'?1:-1
   bone(side+'UpperArm').z+=sign*k*2.45
   bone(side+'LowerArm').z+=sign*k*.38
  }
  bone('spine').z+=k*.13*sin(t*1.7)
  bone('head').x-=k*.18
}
function installRoutine(){
 const b=document.createElement('button')
 b.id='routineStatus';b.hidden=true;b.onclick=()=>{cancelRoutine();canvas.focus()}
 $('hud').append(b)
 // A pointer press on an explicit station command must reach its handler.
 function input(e){
  routine.idle=0
  if(!routine.active||e.target.closest?.('#restBar,#routineStatus'))return
  cancelRoutine()
 }
 document.addEventListener('visibilitychange',()=>{routine.idle=0})
 for(const name of ['pointerdown','keydown','wheel']){
  window.addEventListener(name,input,true)
  parent.addEventListener(name,input,true)
 }
}
