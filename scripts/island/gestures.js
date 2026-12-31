// Runs on the avatar clock, including during camera capture. No timers.
function idleMotion(bone){
 const hips=bone('hips'),spine=bone('spine'),head=bone('head'),chest=bone('chest')
 const oldArm=new T.Quaternion(),oldFore=new T.Quaternion()
 const point=V(),forward=V(),offset=V(),q=new T.Quaternion()
 const arm=bone('rightUpperArm'),fore=bone('rightLowerArm'),hand=bone('rightHand'),pole=V()
 const lengths={brush:3.7,turn:3.2,reach:4.6,observe:3.4}
 let name='',age=0,delay=6,clock=0,sequence=0,side=1,object=null,hitRotor=false
 function play(id){
  if(!Object.hasOwn(lengths,id)||id==='observe'&&!object)return false
  if(id!=='observe')object=null
  name=id;age=0;side=-side;hitRotor=false
  return true
 }
 function reset(){
  name='';age=0;object=null;delay=8+Math.random()*6
 }
 function findSubject(){
  // Only consider designated outdoor props in front, once per pause.
  if(U.indoors.value>.1)return null
  head.getWorldPosition(point)
  hips.getWorldQuaternion(q)
  forward.set(0,0,1).applyQuaternion(q)
  let best=3.8,choice=null
  for(const item of targets){
   if(!item.observe)continue
   offset.copy(item.p).sub(point)
   const d=offset.length()
   if(d>=best||offset.dot(forward)<.22*d)continue
   best=d;choice=item
  }
  return choice
 }
 function playNext(){
  if(sequence%2===0)object=findSubject()
  const started=play(object?'observe':['brush','turn','reach'][sequence%3])
  sequence++
  return started
 }
 function sample(dt,active,near,auto=true){
  if(!active){if(name||delay<3)reset();clock=0;return}
  clock+=dt
  if(auto&&!name&&!miya.photo&&(delay-=dt)<=0)playNext()
  const sway=.024*sin(clock*1.07)*smooth(0,1,clock)*near
  // Counter-rotate both thighs so the feet stay planted.
  hips.rotation.z+=sway
  for(const id of ['leftUpperLeg','rightUpperLeg'])bone(id).rotation.z-=sway
  spine.rotation.z-=sway*1.55
  if(!name)return
  age+=dt
  const duration=lengths[name]
  if(age>=duration){reset();return}
  const k=smooth(0,.92,min(age,duration-age))
  if(name==='turn'){
   chest.rotation.y+=side*.43*k
   spine.rotation.y+=side*.22*k
   // Lead with the head, then glance back while the shoulders stay turned.
   head.rotation.y+=side*k*(.39-1.08*smooth(.68,1.56,age))
   head.rotation.x-=.13*k
   head.rotation.z+=side*.1*k
  }else if(name==='reach'){
   stretchPose(bone,k,age)
  }else if(name==='brush'){
   head.rotation.z-=.11*k
   head.rotation.y+=.12*k
   chest.rotation.y-=.09*k
  }else if(object){
   head.getWorldPosition(point)
   offset.copy(object.p).sub(point).applyQuaternion(hips.getWorldQuaternion(q).invert())
   const pan=Math.atan2(offset.x,offset.z)
   chest.rotation.y+=pan*.33*k
   head.rotation.y+=pan*.58*k
   head.rotation.x-=clamp(Math.atan2(offset.y,hypot(offset.x,offset.z)),-.45,.35)*k
  }
 }
 function hands(){
  if(name!=='brush'&&!(name==='observe'&&object?.rotor))return
  arm.getWorldPosition(point)
  hips.getWorldQuaternion(q)
  pole.set(-.42,-1,-.36).applyQuaternion(q)
  if(name==='brush'){
   const tuck=smooth(1,2.35,age)
   head.getWorldPosition(point)
   offset.set(-.208,-.043-.034*tuck,.088-.145*tuck).applyQuaternion(head.getWorldQuaternion(q))
   point.add(offset)
  }else{
   offset.copy(object.p).sub(point)
   if(offset.length()>.69||offset.applyQuaternion(q.invert()).x>.1)return
   point.copy(object.p)
  }
  const weight=smooth(0,1.05,min(age,lengths[name]-age))
  hand.getWorldPosition(offset)
  offset.lerp(point,weight)
  offset.addScaledVector(forward.set(-.12,.015,.22).applyQuaternion(hips.getWorldQuaternion(q)),4*weight*(1-weight))
  oldArm.copy(arm.quaternion);oldFore.copy(fore.quaternion)
  solveArm(arm,fore,hand,offset,pole)
  arm.quaternion.slerp(oldArm,1-weight);fore.quaternion.slerp(oldFore,1-weight)
  hand.rotation.y+=.22*weight
  if(name==='observe'&&!hitRotor&&weight>.95&&hand.getWorldPosition(offset).distanceTo(point)<.17){
   object.rotor.kick=9;hitRotor=true
  }
 }
 return {play,playNext,sample,hands,get name(){return name},get age(){return age},get subject(){return object?.name||''}}
}
