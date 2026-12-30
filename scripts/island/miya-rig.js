// One shared high-resolution texture for walking, idles and performances.
const miyaPixels={w:896,h:1440,floor:1360,scale:1.55/1278}
function localMiyaFrames(look){
 const {w,h,floor:ground}=miyaPixels
 const media=look.media,bank=gaitBank(look)
 const surface=document.createElement('canvas')
 surface.width=w;surface.height=h
 const ctx=surface.getContext('2d',{alpha:true})
 const sample=document.createElement('canvas');sample.width=sample.height=1
 const pixel=sample.getContext('2d',{willReadFrequently:true})
 const texture=new T.CanvasTexture(surface)
 texture.colorSpace=T.SRGBColorSpace
 const video={},tested=new Set()
 let playing='',stamp=0,opaque=false,handoff=null,rendered=null
 // Decoder statistics can be published in bursts. Mark a texture dirty only
 // when the browser presents a new frame, then upload once in the scene pass.
 let callback=null,dirty=true,drawnAt=null,presentedAt=0
 function stopWatching(){
  if(callback!==null)video[playing].cancelVideoFrameCallback(callback)
  callback=null
 }
 function watch(v){
  dirty=true;presentedAt=performance.now()
  if(!v?.requestVideoFrameCallback)return
  function presented(now){
   dirty=true;presentedAt=now
   callback=v.requestVideoFrameCallback(presented)
  }
  callback=v.requestVideoFrameCallback(presented)
 }
 for(const key of new Set([...look.gestures,...Object.keys(look.acts||{})])){
  if(!media[key+'.webm'])continue
  const v=video[key]=document.createElement('video')
  v.muted=true;v.playsInline=true;v.preload='none'
  v.onseeked=()=>{if(playing===key)dirty=true}
 }
 function cue(key,loop=false,replay=false){
  const v=video[key]
  if(!v)return false
  if(!v.hasAttribute('src')){v.preload='auto';v.src=media[key+'.webm']}
  v.loop=loop||key==='rest'
  if(replay&&v.readyState)v.currentTime=0
  return true
 }
 function resume(key,time){
  const v=handoff=video[key]
  if(!v)return
  cue(key)
  const seek=()=>{if(isFinite(v.duration))v.currentTime=clamp(time,0,max(0,v.duration-.04))}
  if(v.readyState)seek()
  else v.addEventListener('loadedmetadata',seek,{once:true})
 }
 function alpha(u,v){
  pixel.clearRect(0,0,1,1)
  pixel.drawImage(surface,floor(u*w),floor((1-v)*h),1,1,0,0,1,1)
  return pixel.getImageData(0,0,1,1).data[3]
 }
 function paint(state,d,phase,stand,frozen){
  const v=video[state],key=v?state:''
  if(playing!==key){
   if(!playing&&rendered)bank.prime()
   stopWatching()
   if(playing)video[playing].pause()
   playing=key;stamp=0
   if(v)cue(key,v.loop)
   watch(v)
   if(v&&key!=='rest'&&v.currentTime>0&&v!==handoff)v.currentTime=0
   handoff=null
  }
  if(v&&!opaque){
   if(frozen&&!v.paused)v.pause()
   if(!frozen&&v.paused&&!v.ended&&!v.error&&performance.now()>stamp){
    stamp=performance.now()+170;v.play().catch(()=>{})
   }
  }
  const live=v&&!opaque&&v.readyState>=2&&!v.seeking
  if(live){
   // Also support seek-by-time offline capture and browsers that throttle
   // callbacks for elements outside the DOM.
   if(!dirty&&!frozen&&callback!==null&&performance.now()-presentedAt<=125)return
   const at=frozen?v.currentTime:floor(v.currentTime*24)
   if(!dirty&&drawnAt===at)return
   dirty=false;drawnAt=at
   const act=look.acts?.[key]
   const height=act?.height||1376,width=height*v.videoWidth/v.videoHeight
   const top=Math.round(height*(act?.sole||1327/1376))
   ctx.clearRect(0,0,w,h)
   ctx.drawImage(v,(w-width)/2,ground-top,width,height)
   if(!tested.has(key)){
    tested.add(key)
    if(alpha(.089,.93)>32){opaque=true;v.pause()}
   }
   rendered=null;texture.needsUpdate=true
   if(!opaque)return
  }
  // Hold the last pose during a seek or while a new clip buffers.
  if(v&&!opaque&&!v.error&&(rendered||drawnAt!==null))return
  const item=bank.find(v?0:d,phase,stand||!!v||state!=='step')
  if(!item?.ok||item===rendered)return
  const {img,row:[,x,heel,scale]}=item
  ctx.clearRect(0,0,w,h)
  ctx.drawImage(img,w*.5-x*scale,ground-heel*scale,img.width*scale,img.height*scale)
  rendered=item;dirty=true;drawnAt=null;texture.needsUpdate=true
 }
 function dispose(){
  stopWatching()
  bank.dispose()
  for(const v of Object.values(video)){v.pause();v.removeAttribute('src');v.load()}
  texture.dispose()
 }
 const ready=Promise.all([bank.ready,new Promise(resolve=>{
  const v=video.rest
  if(!v){resolve(true);return}
  v.addEventListener('loadeddata',()=>resolve(true),{once:true})
  v.addEventListener('error',()=>resolve(false),{once:true})
  cue('rest')
 })]).then(vals=>vals.every(Boolean))
 return {texture,paint,video,alpha,ready,dispose,resume,cue,bank,
   get opaque(){return opaque},get sample(){return rendered&&[rendered.d,rendered.i,rendered.row[4]]}}
}

function buildResident(look=initialLook){
 let frames=localMiyaFrames(look)
 const {w:pw,h:ph,floor:floorPixel,scale}=miyaPixels
 const h=ph*scale,w=pw*scale,baseUV=1-floorPixel/ph
 const profile=new T.PlaneGeometry(w,h).translate(0,h*(.5-baseUV),0)
 const cloth=new T.MeshBasicMaterial({map:frames.texture,transparent:true,alphaTest:.055,depthWrite:true,side:T.DoubleSide})
 cloth.forceSinglePass=true
 // Bias only the character toward the next finer mip. This preserves hair
 // and knit detail at follow distance while the projected shadow stays soft.
 cloth.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
   'diffuseColor *= texture2D(map, vMapUv, -0.48);')
 }
 const figure=new T.Mesh(profile,cloth)
 const base=new T.Group()
 base.add(figure);scene.add(base)
 const sockets={head:V(),handR:V(),handL:V(),footR:V(),footL:V()}
 const actor3d=resident3D(base,sockets)
 void actor3d.select(look)
 figure.visible=!actor3d.enabled
 const contacts=gaitContacts()
 let version=0
 async function wear(next,confirm){
  const revision=++version
  if(next===look)return true
  if(!validGait(next)||!next.media['portrait.webp']||
     !next.gestures)return false
  const clips=localMiyaFrames(next)
  if(!await clips.ready||version!==revision){clips.dispose();return false}
  if(confirm){
   try { if(!await confirm()||revision!==version){clips.dispose();return false} }
   catch(e){clips.dispose();throw e}
  }
  if(show&&(!clips.video[show]||!next.acts?.[show]))cancelAct()
  if(action==='step'&&!next.runtime3d)clips.bank.warm(direction,Math.round(foot*32)%32)
  if(action!=='step'&&!clips.video[action]){action='rest';elapsed=0}
  if(!next.runtime3d&&frames.video[action])clips.resume(action,frames.video[action].currentTime)
  if(show&&!next.runtime3d)clips.cue(show,repeatShow)
  const oldFrames=frames,oldLook=look
  frames=clips;look=next
  void actor3d.select(look)
  cloth.map=castShadow.material.map=frames.texture
  oldFrames.dispose()
  oldLook.release()
  return true
 }
 const pad=shadeSpot(.93,.46,base),soles=[shadeSpot(.28,.22,base),shadeSpot(.28,.22,base)]
 const castShadow=new T.Mesh(new T.PlaneGeometry(w,h,4,14),new T.MeshBasicMaterial({map:frames.texture,color:0x100d20,transparent:true,depthWrite:false,side:T.DoubleSide}))
 castShadow.material.forceSinglePass=true;castShadow.frustumCulled=false;castShadow.renderOrder=-1
 castShadow.visible=!actor3d.enabled
 base.add(castShadow)
 let action='rest',elapsed=0,foot=.25,direction=0,sign=1,run=0,grade=0
 let angle=0,stride=1.16,stand=false,settleFrom=0,settleTo=0,lastHeading=0
 let show='',repeatShow=false
 function perform(key,loop=false){
  if(!look.acts?.[key]||(!actor3d.enabled&&!frames.cue(key,loop,true)))return false
  show=key;repeatShow=loop
  action=key;elapsed=0;angle=direction=0
  return true
 }
 function cancelAct(){
  if(!show)return
  const v=frames.video[show]
  if(v)v.loop=false
  if(action===show){action='rest';elapsed=0}
  show=''
 }
 function loopAct(on){
  repeatShow=on
  if(show&&frames.video[show])frames.video[show].loop=on
 }
 let idleIndex=0,waitForGesture=7
 const dayActions=['look','weight','listen'],nightActions=['yawn','listen','weight']
 const deltaAngle=a=>Math.atan2(sin(a),cos(a)),segment=PI/4
 const dir=V(),incline=V(),up=V(0,1,0),color=C(),previous=V(90,0,0),lastSun=V()
 function steer(to,dt,rate){
  let delta=deltaAngle(to-angle)
  if(abs(delta)>PI-.017)delta=abs(delta)*sign
  angle=deltaAngle(angle+clamp(delta,-rate*dt,rate*dt))
  if(abs(sin(angle))>.09)sign=sin(angle)>0?1:-1
  // A small deadband prevents chatter when a moving camera straddles a sector.
  if(abs(deltaAngle(angle-direction*segment))>segment*.584)
   direction=(Math.round(angle/segment)+8)%8
 }
 function pose(dt,distance,dx,dz,arriving,pace=1){
  const p=base.position
  const theta=Math.atan2(camera.position.x-p.x,camera.position.z-p.z)
  const moving=distance>.00001&&dt>.000001
  let landed=-1
  if(moving){
   cancelAct()
   const heading=Math.atan2(dx,dz),aim=deltaAngle(heading-theta)
   const start=action!=='step',prior=direction
   if(start){
    foot=.24;run=grade=0;sign=aim<0?-1:1
   }else if(elapsed>.14){
    foot=foot>.5?.75:.25
   }
   action='step';elapsed=0;stand=false
   lastHeading=heading
   steer(aim,dt,18.6)
   let u=dx/distance*.26,v=dz/distance*.26
   const slope=abs(walkFloor(p.x+u,p.z+v)-walkFloor(p.x-u,p.z-v))/.52
   grade=mix(grade,smooth(.162,.594,slope),1-exp(-dt*13))
   run=mix(run,smooth(1.54,2.42,distance/(dt*pace)),1-exp(-dt*10))
   // A full stride is two heel strikes. Phase follows actual displacement,
   // including collision slides, partial joystick input and stair pacing.
   stride=mix(look.strides?.[direction]||1.10,1.47,run)*(1-grade*.36)
   const next=foot+distance/stride
   if(next>=1)landed=0
   else if(foot<.5&&next>=.5)landed=1
   foot=next%1
   // Anticipate a change of sector while the old one is still visible.
   const target=(Math.round(aim/segment)+8)%8
   if(!actor3d.outfit&&target!==direction){
    frames.bank.warm(target,Math.round(foot*32)%32)
   }else if(!actor3d.outfit&&prior===direction&&!start){
    const gap=deltaAngle(aim-direction*segment)
    if(abs(gap)>.306)frames.bank.warm((direction+(gap<0?7:1))%8,Math.round(foot*32)%32)
   }
  }else if(dt>0){
   if(action==='step'&&!elapsed){
    settleFrom=foot
    settleTo=.25+.5*Math.round((foot-.25)*2)
   }
   elapsed+=dt
   if(action==='step'){
    foot=mix(settleFrom,settleTo,smooth(0,.142,elapsed))
    stand=elapsed>.147
    if(elapsed>.245)steer(0,dt,12.5)
    if((stand&&!direction)||arriving){action='rest';elapsed=0;angle=direction=0;waitForGesture=5.9}
   }
   if(show&&actor3d.enabled){
    if(!repeatShow&&elapsed>=3.2){cancelAct();waitForGesture=8}
   }else if(show){
    const v=frames.video[show]
    const failed=frames.opaque||!v||v.error||v.readyState<2&&elapsed>8
    if(failed||(!repeatShow&&v.ended&&elapsed>.14)){
     if(failed)toast('无法播放这个动作，请用 Chrome 或 Edge 重试')
     cancelAct();waitForGesture=8
    }
   }else if(action!=='step'){
    if(arriving&&action!==arriving&&frames.video[arriving]){
     action=arriving;elapsed=0
    }else if(action!=='rest'&&(elapsed>5.45||frames.video[action]?.ended&&elapsed>.45)){
     action='rest';elapsed=0;waitForGesture=9+Math.random()*7
    }else if(action==='rest'&&elapsed>waitForGesture){
     const choices=(U.night.value>.55?nightActions:dayActions).filter(k=>frames.video[k])
     action=choices[idleIndex++%choices.length]||'rest';elapsed=0
    }
   }
  }
  const stepping=action==='step'&&!stand
  const heading=moving?lastHeading:theta+angle,ca=cos(heading),sa=sin(heading)
  const socket=(v,x,y,z)=>v.set(p.x+ca*x+sa*z,p.y+y,p.z-sa*x+ca*z)
  const reach=stepping?1:0,beat=foot*TAU-.235
  const bob=-.016*cos(2*beat)*reach
  socket(sockets.head,-.015*sin(beat)*reach,1.42+bob,.011+.036*run*reach)
  socket(sockets.handR,-.193,.759+bob+.042*abs(cos(beat))*reach,-.15*cos(beat)*reach)
  socket(sockets.handL,.193,.759+bob+.042*abs(cos(beat))*reach,.15*cos(beat)*reach)
  contacts.update(p,heading,foot,stride,stepping,landed,grade)
  sockets.footR.copy(contacts.feet[0]);sockets.footL.copy(contacts.feet[1])
  if(landed>=0){
   const point=contacts.feet[landed]
   base.dispatchEvent({type:'footfall',foot:landed?'left':'right',point:point.clone(),heading,run})
  }
  const fit=miya.fitting
  const use3d=actor3d.pose(dt,!fit&&look.acts[show||action]?.id,stepping,run,heading,foot,elapsed)
  figure.visible=castShadow.visible=!use3d
  if(use3d){
   if(!frames.suspended){
    for(const video of Object.values(frames.video))video.pause()
    frames.suspended=true
   }
   pad.position.y=.009;pad.material.opacity=.39
   for(const sole of soles)sole.visible=false
   return
  }
  frames.suspended=false
  if(fit){
   fit.phase=(fit.phase+dt*1.06)%1
   fit.frames.paint('step',fit.dir,fit.phase,!fit.moving,false)
   cloth.map=castShadow.material.map=fit.frames.texture
  }else{
   cloth.map=castShadow.material.map=frames.texture
   frames.paint(action,direction,foot,stand,dt===0)
  }

  const d=camera.position.distanceTo(p),ny=clamp((camera.position.y-p.y-.75)/max(.1,d),-.99,1)
  figure.rotation.order='YXZ';figure.rotation.set(-.67*smooth(.43,1,ny),theta,0)
  cloth.opacity=smooth(.19,.64,hypot(p.x-camera.position.x,p.z-camera.position.z)+max(0,camera.position.y-p.y-1.71))
  let indoor=inside(p.x,p.z)||abs(p.x-gx)<2.3&&abs(p.z-gz)<2.65
  let night=U.night.value,evening=U.evening.value,cloud=U.overcast.value
  let warmth=indoor?U.lit.value:0
  color.setRGB(.974-.63*night,.91-.112*evening-.49*night,.847-.224*evening-.19*night)
  color.multiplyScalar(1-.17*cloud+.23*U.flash.value)
  if(indoor)color.multiplyScalar(.857)
  color.r+=warmth*.423;color.g+=warmth*.14
  cloth.color.lerp(color,1-exp(-dt*8))
  const rise=(a,b)=>clamp((walkFloor(p.x+a,p.z+b)-walkFloor(p.x-a,p.z-b))/.38,-1.1,1.1)
  let gx0=rise(.19,0),gz0=rise(0,.19)
  incline.set(-gx0,1,-gz0).normalize()
  pad.quaternion.setFromUnitVectors(up,incline)
  pad.position.set(0,.009,0);pad.material.opacity=.43
  for(let i=0;i<2;i++){
   const sole=soles[i],weight=contacts.weights[i]
   sole.visible=weight>.06
   if(sole.visible){
    const footPoint=contacts.feet[i]
    const x=footPoint.x-p.x,z=footPoint.z-p.z,y=clamp(residentY(footPoint.x,footPoint.z)-p.y,-.22,.22)
    sole.position.set(x,y+.012,z)
    sole.quaternion.setFromUnitVectors(up,grade>.43?up:incline)
    sole.material.opacity=.57*weight
   }
  }
  dir.copy(U.sunDir.value)
  // The shadow's width is perpendicular to the sun, never to the view. Bend the
  // projection over sand and flagstones, but don't stretch it across a ledge.
  if(previous.distanceToSquared(p)>.000018||lastSun.distanceToSquared(dir)>.00001){
   const a=Math.atan2(dir.x,dir.z),ratio=clamp(1/max(.1,dir.y),.45,1.77)
   const {position,uv}=castShadow.geometry.attributes
   for(let i=0;i<position.count;i++){
    const u=(uv.getX(i)-.5)*w,v=(uv.getY(i)-baseUV)*h
    const x=u*cos(a)-v*dir.x*ratio,z=-u*sin(a)-v*dir.z*ratio
    let slope=x*gx0+z*gz0
    let dy=clamp(residentY(p.x+x,p.z+z)-p.y,slope-.135,slope+.135)
    position.setXYZ(i,x,dy+.014,z)
   }
   position.needsUpdate=true
   previous.copy(p);lastSun.copy(dir)
  }
  castShadow.material.opacity=(indoor?.079:.262)*(1-.6*cloud)*(1-.66*night)*(1-.79*smooth(.51,.91,abs(gx0)+abs(gz0)))
 }
 return {base,figure,pose,sockets,actor3d,wear,perform,cancelAct,loopAct,get show(){return show},get frames(){return frames},get look(){return look},get action(){return action},get direction(){return direction},
  get yaw(){return angle},get clip(){return action==='step'},get face(){return direction},get phase(){return foot},get speedBlend(){return run},get incline(){return grade},
  alpha(u,v){return frames.alpha(u,v)}}
}
