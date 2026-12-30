// The rig owns one avatar. Its temporary look never changes the equipped
// outfit id. If a pack is unavailable the existing video rig stays usable.
function resident3D(base,sockets){
 const pivot=new T.Group()
 const portraitScene=new T.Scene()
 portraitScene.add(pivot)
 let model=null,loading=null,version=0,wanted=null,ready=null,closed=false
 let elapsed=0,shown=false,previous='',displayed=null
 const center=V(),axis=V(0,1,0)
 let environment,sky,key,rim,gesture='',beat=0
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
 function animate(humanoid){
  if(!gesture)return
  const t=beat%3.2,w=smooth(0,.42,t)*(1-smooth(2.57,3.2,t))
  const dance=gesture.startsWith('dance-'),wave=/greet|playful|thank|heart|wave/.test(gesture)
  const quiet=/sleep|shy|listen|tilt|yawn/.test(gesture)
  const turn=sin(t*(dance?6:2.4))
  const bone=name=>humanoid.getNormalizedBoneNode(name).rotation
  bone('head').z+=w*(quiet?.22:.11*turn)
  bone('head').x+=w*(quiet?.08:.12*sin(t*5))
  bone('head').y+=w*.15*turn
  bone('spine').z+=w*(dance?.17:.05)*turn
  bone('chest').y+=w*(dance?.32:.11)*turn
  if(wave||dance){
   bone('rightUpperArm').z-=w*(1.32+.18*sin(t*6))
   bone('rightLowerArm').z-=w*(1.18+.38*sin(t*9))
   if(dance)bone('leftUpperArm').z+=w*(1.2-.48*turn)
  }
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
  instance.poseModifier=animate
  instance.decorate=decorate
  instance.root.traverse(decorate)
  pivot.add(instance.root)
  model=instance
 }
 function select(outfit){
  const id=outfit?.runtime3d?outfit.id:null
  if(wanted===id&&ready)return ready
  const ticket=++version
  wanted=id
  if(!id){displayed=null;previous='';shown=pivot.visible=false}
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
    if(ticket===version){wanted=displayed=null;shown=pivot.visible=false;console.warn('3D 服装未加载，沿用原版',id,error)}
    return false
   }
  })()
  return ready
 }
 window.addEventListener('pagehide',()=>{closed=true;version++;model?.dispose();environment?.dispose()},{once:true})
 function pose(dt,act,stepping,run,heading,phase,time){
  if(!displayed){
   shown=pivot.visible=false;previous=''
   return !!wanted
  }
  pivot.position.copy(base.position)
  gesture=act||'';beat=time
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
  const action=stepping?(run>.48?'run':'walk'):fit?'stand':'idle'
  const changed=action!==previous
  if(!previous&&!fit)pivot.rotation.y=heading
  // Face the viewer only at the start. Orbiting afterwards must still show the back.
  if(!fit&&(stepping||gesture&&time<.55)){
   const a=(stepping?heading:Math.atan2(camera.position.x-base.position.x,camera.position.z-base.position.z))-pivot.rotation.y
   pivot.rotation.y+=Math.atan2(sin(a),cos(a))*(1-exp(-dt*(stepping?19:9)))
  }
  elapsed+=dt
  const rate=d>14?8:d>7?15:stepping?30:24
  if(changed||action!=='stand'&&elapsed>=1/rate-.001){
   if(changed)model.play(action)
   const step=changed?0:min(.13,elapsed)
   if(stepping)model.sample(action,phase*model.duration,phase,step,changed)
   else model.update(step)
   previous=action;elapsed=0
  }
  const humanoid=model.vrm.humanoid
  for(const [socket,joint] of [['head','head'],['handL','leftHand'],['handR','rightHand']])
   humanoid.getNormalizedBoneNode(joint).getWorldPosition(sockets[socket])
  return true
 }
 return {pose,select,draw,get enabled(){return !!wanted},get ready(){return ready},get outfit(){return displayed},get active(){return shown},get action(){return previous}}
}
