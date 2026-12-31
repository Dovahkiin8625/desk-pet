import {repertoire} from '../../src/renderer/miya3d/repertoire.js'
function resident3D(base,sockets){
 const pivot=new T.Group()
 const portraitScene=new T.Scene()
 const cup=teaCup(),hipPoint=V()
 portraitScene.add(pivot,cup)
 function release(){
  pivot.quaternion.identity();cup.visible=false;previous=''
 }
 let model=null,loading=null,version=0,wanted=null,ready=null,closed=false
 let elapsed=0,budget=0,shown=false,previous='',displayed=null
 const center=V(),axis=V(0,1,0),direction=V(),style=V(0,.5,1)
 let environment,sky,key,rim,presence,library
 // The factory pass has independent lighting. Capture only its animated
 // silhouette, leaving the island's large, static shadow atlas untouched.
 const caster=new T.OrthographicCamera(-1.46,1.46,1.46,-1.46,.1,13)
 const shadowDepth=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
 const atlas=new T.WebGLRenderTarget(256,256,{depthTexture:new T.DepthTexture(256,256)})
 const target=V(),lastSun=V(),lastPos=V(),lastTurn=new T.Quaternion()
 let dirty=true
 function projectShadow(){
  optics.castStrength.value=0
  if(!shown||!base.visible||!model)return
  const light=U.sunDir.value
  optics.castStrength.value=.54*(1-.58*U.overcast.value)*(1-.42*U.night.value)*(1-.31*U.indoors.value)
  if(!dirty&&lastSun.equals(light)&&lastPos.equals(pivot.position)&&lastTurn.equals(pivot.quaternion))return
  target.copy(base.position);target.y+=.86
  caster.position.copy(target).addScaledVector(light,4)
  caster.lookAt(target);caster.updateMatrixWorld()
  optics.castVP.value.multiplyMatrices(caster.projectionMatrix,caster.matrixWorldInverse)
  const prior=renderer.getRenderTarget()
  portraitScene.overrideMaterial=shadowDepth
  try{
   renderer.setRenderTarget(atlas)
   renderer.render(portraitScene,caster)
  }finally{
   portraitScene.overrideMaterial=null
   renderer.setRenderTarget(prior)
  }
  optics.castDepth.value=atlas.depthTexture
  lastSun.copy(light);lastPos.copy(pivot.position);lastTurn.copy(pivot.quaternion)
  dirty=false
 }
 function draw(){
  if(!shown||!base.visible||!model)return
  const [,hour,skyColor,ground,sunColor,energy,ambient]=factoryLights[lightSlot]
  const yaw=Math.atan2(camera.position.x-base.position.x,camera.position.z-base.position.z)
  studioSun(direction,hour).applyAxisAngle(axis,yaw)
  style.set(+toonOn,studioLine/100,1)
  key.position.copy(direction).multiplyScalar(30)
  sky.color.setHex(skyColor);sky.groundColor.setHex(ground);sky.intensity=ambient*(toonOn?.72:.92)
  key.color.setHex(sunColor);key.intensity=energy*(toonOn?1:.81)
  rim.position.set(hour<12?3.8:-3.8,2.6,-3.2).applyAxisAngle(axis,yaw)
  portraitScene.environmentRotation.y=Math.atan2(direction.x,direction.z)
  rim.intensity=toonOn?0:1.45
  const clear=renderer.autoClear
  renderer.autoClear=false
  try{renderer.render(portraitScene,camera)}finally{renderer.autoClear=clear}
 }
 async function init(){
  const {Miya,studioEnvironment,studioMaterials}=await import(new URL('../miya3d/runtime.js',import.meta.url).href)
  const host=parent.document.getElementById('factory').contentDocument
  const instance=await Miya.create({quality:'island',look:initialLook.runtime3d,editor:{document:host,focus:group=>frameEditor(group)}})
  if(closed){instance.dispose();return}
  environment=studioEnvironment(renderer)
  portraitScene.environment=environment.texture
  portraitScene.environmentIntensity=.85*.76
  sky=new T.HemisphereLight(0xfff8f1,0xe0ddca)
  key=new T.DirectionalLight(0xffe5bb)
  rim=new T.DirectionalLight(0xcadfff)
  portraitScene.add(sky,key,rim)
  const decorate=studioMaterials({
   miyaStyle:{value:style},miyaSun:{value:direction},miyaBack:{value:rim.position},
   miyaEdge:{value:rim.color.clone().multiplyScalar(.7)},miyaKey:{value:key.color},miyaSky:{value:sky.color}
  },{castShadow:false,neutral:true})
  library=repertoire(instance,e=>{console.error(e);$('idleClip').value='';toast('待机加载失败，已恢复自动轮播')})
  presence=residentPresence(instance,library)
  installPortraitChoices(library,presence)
  instance.poseModifier=h=>{
   library.blend()
   idleGesture(h)
   stationPose(h)
   if(miya.station?.lying){
    // Set the sleep anchor before the world-space hair and fabric update.
    h.getNormalizedBoneNode('hips').getWorldPosition(hipPoint)
    pivot.position.add(miya.station.anchor).sub(hipPoint)
   }
   presence.pose()
  }
  instance.decorate=decorate
  instance.root.traverse(decorate)
  pivot.add(instance.root)
  model=instance
 }
 function frameEditor(group){
  const fit=miya.fitting
  if(!fit)return
  fit.portrait=group==='face'?{height:1.48*model.root.scale.y,distance:1.08,fov:29}:null
  miya.pitch=fit.portrait ? .055 : .2
 }
 function select(outfit,force=false){
  const id=outfit?.runtime3d?outfit.id:null
  if(!id)return Promise.resolve(false)
  if(!force&&wanted===id&&ready)return ready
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
 window.addEventListener('pagehide',()=>{closed=true;version++;atlas.dispose();shadowDepth.dispose();model?.dispose();environment?.dispose()},{once:true})
 function pose(dt,stepping,run,heading,phase){
  if(!displayed){
   shown=pivot.visible=false;previous=''
   return !!wanted
  }
  pivot.position.copy(base.position)
  // The controller moves the feet in world space. Remove the Studio
  // clip's built-in lift so the same jump isn't applied a second time.
  if(miya.flight){
   const u=miya.jump/1.6
   pivot.position.y-=max(0,.44*(1-((u-.443)/.232)**2)-.069)
  }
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
  const action=miya.jump?'jump':stepping?(run>.48?'run':'walk'):'idle'
  const st=miya.station
  const state=st?.id||action
  if(st?.lying){
   // Lower the left shoulder towards the pillow, facing the open bedside.
   pivot.rotation.set(0,-.09*st.recline,-PI*.5*st.recline,'ZYX')
  }
  else if(st)pivot.quaternion.identity()
  const changed=state!==previous
  if(!previous&&!fit&&!st)pivot.rotation.y=heading
  if(stepping&&!fit){
   const a=heading-pivot.rotation.y
   pivot.rotation.y+=Math.atan2(sin(a),cos(a))*(1-exp(-dt*19))
  }
  elapsed+=dt
  // Keep the stride in sync with world displacement. Carry fractional
  // frame time separately from the actual delta used by the simulation.
  const interval=1/(d>14?8:d>7?15:60)
  budget+=dt
  if(changed||(fit||action!=='stand')&&budget>=interval-.001){
   budget=changed?0:clamp(budget-interval,-.001,interval*.5)
   if(changed&&(st?.lying||previous==='bed'))model.vrm.springBoneManager?.reset()
   if(changed)model.play(st?'stand':action)
   const step=changed?0:min(.13,elapsed)
   const hold=!!fit||routine.active||!!presence.gesture
   if((hold||model.action!=='idle')&&library.selection)$('idleClip').value=''
   const resting=library.tick(step,hold,presence.tryGesture)
   presence.prepare(step,state,d)
   if(action==='jump'){
    const gait=stepping?{key:run>.48?'run':'walk',phase}:undefined
    model.sample(action,miya.jump,miya.jump/model.duration,step,changed,gait)
   }
   else if(stepping)model.sample(action,phase*model.duration,phase,step,changed)
   else if(resting)model.sample('idle',model.duration,1,step)
   else model.update(step)
   if(window.islandBench)window.islandBench.poses++
   dirty=true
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
  if(window.islandBench?.head){
   const q=humanoid.getNormalizedBoneNode('head').getWorldQuaternion(new T.Quaternion())
   const forward=V(0,0,1).applyQuaternion(q)
   const offset=sockets.head.clone().sub(base.position)
   window.islandBench.head.push([state,Math.asin(forward.y)*180/PI,offset.y,offset.x*sin(pivot.rotation.y)+offset.z*cos(pivot.rotation.y)])
  }
  if(cup.visible){
   cup.position.copy(sockets.handR).add(V(.052,.012,.033))
   cup.rotation.x=-.26*(st.lift||0)
  }
  return true
 }
 return {pose,select,draw,projectShadow,release,get shading(){return [style.x,style.y,key?.color.getHex()]},get runDuration(){return model?.clips.run.duration},frameEditor,get studio(){return model},react:(kind,length)=>presence?.event(kind,length),get stretch(){return presence?.stretch||0},get expression(){return presence?.state},get yaw(){return pivot.rotation.y},get enabled(){return !!wanted},get ready(){return ready},get outfit(){return displayed},get active(){return shown},get action(){return previous}}
}
