import {repertoire} from '../../src/renderer/miya3d/repertoire.js'
function resident3D(base,sockets){
 const pivot=new T.Group()
 const portraitScene=new T.Scene()
 const sleepRotation=new T.Quaternion(-.5,-.5,-.5,.5)
 const cup=teaCup(),hipPoint=V()
 portraitScene.add(pivot,cup)
 function release(){
  pivot.quaternion.identity();cup.visible=false;previous=''
 }
 let model=null,loading=null,version=0,wanted=null,ready=null,closed=false
 let elapsed=0,shown=false,previous='',displayed=null
 const center=V(),axis=V(0,1,0)
 let environment,sky,key,rim,presence,library
 // Keep the island's depth, camera and final weather pass. Only the resident
 // uses the factory light rig, so the island never gets extra light sources.
 function draw(){
  if(!shown||!base.visible||!model)return
  const yaw=Math.atan2(camera.position.x-base.position.x,camera.position.z-base.position.z)
  const night=U.night.value
  key.position.set(.707,.579,.406).applyAxisAngle(axis,yaw)
  rim.position.set(-3.8,2.6,-3.2).applyAxisAngle(axis,yaw)
  portraitScene.environmentRotation.y=yaw+1.05
  sky.intensity=1.152-.22*night
  key.intensity=2.15-.62*night
  rim.intensity=2.1-.28*night
  const clear=renderer.autoClear
  renderer.autoClear=false
  try{renderer.render(portraitScene,camera)}finally{renderer.autoClear=clear}
 }
 async function init(){
  const {Miya,studioEnvironment,studioMaterials}=await import(new URL('../miya3d/runtime.js',import.meta.url).href)
  const instance=await Miya.create({quality:'island'})
  if(closed){instance.dispose();return}
  environment=studioEnvironment(renderer)
  portraitScene.environment=environment.texture
  portraitScene.environmentIntensity=.85*.76
  sky=new T.HemisphereLight(0xfff8f1,0xe0ddca)
  key=new T.DirectionalLight(0xffe5bb)
  rim=new T.DirectionalLight(0xcadfff)
  portraitScene.add(sky,key,rim)
  const decorate=studioMaterials({
   miyaStyle:{value:V(0,.5,1)},miyaSun:{value:key.position},miyaBack:{value:rim.position},
   miyaEdge:{value:rim.color.clone().multiplyScalar(.7)},miyaKey:{value:key.color},miyaSky:{value:sky.color}
  },{castShadow:false,neutral:true})
  library=repertoire(instance,e=>{console.error(e);$('idleClip').value='';toast('待机加载失败，已恢复自动轮播')})
  presence=residentPresence(instance,library)
  installPortraitChoices(library,presence)
  instance.poseModifier=h=>{
   library.blend()
   idleGesture(h)
   stationPose(h)
   presence.pose()
  }
  instance.decorate=decorate
  instance.root.traverse(decorate)
  pivot.add(instance.root)
  model=instance
 }
 function select(outfit){
  const id=outfit?.runtime3d?outfit.id:null
  if(!id)return Promise.resolve(false)
  if(wanted===id&&ready)return ready
  const ticket=++version
  wanted=id
  ready=(async()=>{
   if(!id)return false
   try{
    if(!model)await (loading??=init().finally(()=>{loading=null}))
    if(closed||ticket!==version)return false
    await model.prepareAppearance(outfit.runtime3d)
    if(closed||ticket!==version)return false
    await model.loadAppearance(outfit.runtime3d)
    if(closed||ticket!==version)return false
    previous='';displayed=id
    return true
   }catch(error){
    if(ticket===version){wanted=null;console.error('3D 形象加载失败',id,error)}
    return false
   }
  })()
  return ready
 }
 window.addEventListener('pagehide',()=>{closed=true;version++;model?.dispose();environment?.dispose()},{once:true})
 function pose(dt,stepping,run,heading,phase){
  if(!displayed){
   shown=pivot.visible=false;previous=''
   return !!wanted
  }
  pivot.position.copy(base.position)
  if(miya.jump){miya.jump+=dt;if(miya.jump>=1.6)miya.jump=0}
  const d=camera.position.distanceTo(base.position)
  center.copy(base.position);center.y+=.83;center.project(camera)
  pivot.visible=shown=d>.43&&abs(center.x)<1+2/d&&abs(center.y)<1+5/d&&center.z<1&&center.z> -1
  if(!shown){previous='';return true}
  const fit=miya.fitting
  if(fit){
   pivot.rotation.y=miya.angle+(fit.angle??fit.dir*45)*PI/180
   stepping=fit.moving
   fit.phase=(fit.phase+dt/1.5)%1
   phase=fit.phase
  }
  const action=miya.jump?'jump':stepping?(run>.48?'run':'walk'):fit?'stand':'idle'
  const st=miya.station
  const state=st?.id||action
  if(st?.lying)pivot.quaternion.identity().slerp(sleepRotation,st.recline)
  else if(st)pivot.quaternion.identity()
  const changed=state!==previous
  if(!previous&&!fit&&!st)pivot.rotation.y=heading
  if(stepping&&!fit){
   const a=heading-pivot.rotation.y
   pivot.rotation.y+=Math.atan2(sin(a),cos(a))*(1-exp(-dt*19))
  }
  elapsed+=dt
  const rate=d>14?8:d>7?15:stepping?30:24
  if(changed||action!=='stand'&&elapsed>=1/rate-.001){
   if(changed)model.play(st?'stand':action)
   const step=changed?0:min(.13,elapsed)
   library.tick(step,routine.active||!!presence.gesture)
   presence.prepare(step,state,d)
   if(action==='jump')model.sample(action,miya.jump,miya.jump/1.6,step,changed)
   else if(stepping)model.sample(action,phase*model.duration,phase,step,changed)
   else model.update(step)
   previous=state;elapsed=0
  }
  const humanoid=model.vrm.humanoid
  if(st){
   humanoid.getNormalizedBoneNode('hips').getWorldPosition(hipPoint)
   pivot.position.add(st.anchor).sub(hipPoint)
  }
  cup.visible=st?.id==='tea'&&st.sit===1
  for(const [socket,joint] of [['head','head'],['handL','leftHand'],['handR','rightHand']])
   humanoid.getNormalizedBoneNode(joint).getWorldPosition(sockets[socket])
  if(cup.visible){
   cup.position.copy(sockets.handR).add(V(.052,.012,.033))
   cup.rotation.x=-.26*(st.lift||0)
  }
  return true
 }
 return {pose,select,draw,release,react:(kind,length)=>presence?.event(kind,length),get stretch(){return presence?.stretch||0},get expression(){return presence?.state},get yaw(){return pivot.rotation.y},get enabled(){return !!wanted},get ready(){return ready},get outfit(){return displayed},get active(){return shown},get action(){return previous}}
}
