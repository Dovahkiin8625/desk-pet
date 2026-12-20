// Player activities share the current island. Only sailing and casting own the camera.
const portX=8.12,portZ=21.09
let voyage={active:false,x:portX,z:portZ,angle:0,speed:0,stroke:0,yaw:0,tilt:0,lift:0,side:0}
let castState=null,meal=null,markIndex=0,lastMark=-2,lastWet=V(999,0,999),blockedUntil=0
const busyView=()=>!!castState||voyage.active
function splashAt(x,z,energy=1){
 wakeMarks[markIndex++%wakeMarks.length].set(x,z,now,energy)
}
function setCam(x,y,z,tx,ty,tz){
 camera.position.set(x,y,z);camera.lookAt(tx,ty,tz)
 camera.updateMatrixWorld();sky.position.copy(camera.position)
}
function dockWalk(){
 switchPlace(6)
 eyes.set(6.233,0,21.269);standing=jetY;yaw=PI;pitch=.292;pristine=false;aim()
}
function boardSkiff(){
 memory('驾驶小船')
 if(voyage.active)return
 dockWalk();activityStart()
 Object.assign(voyage,{active:true,x:portX,z:portZ,angle:0,speed:0,stroke:0,yaw:0,tilt:0,lift:0,side:0})
 camera.fov=camera.aspect<1?76:56;camera.updateProjectionMatrix()
 splashAt(portX,portZ);chime(493);activityBar()
}
function releaseBoat(){
 Object.assign(voyage,{active:false,x:portX,z:portZ,speed:0,angle:0,lift:0,side:0})
}
function boatClear(x,z,angle){
 if(hypot(x,z)>78)return false
 for(let d of [-1.38,-.68,0,.79,1.5]){
  let X=x+d*sin(angle),Z=z+d*cos(angle)
  if(abs(X-jetX)<1.65&&Z<23.21&&Z>13)return false
  if(ground(X,Z)>-.18||ground(X+.58*cos(angle),Z-.58*sin(angle))>-.05||ground(X-.58*cos(angle),Z+.58*sin(angle))>-.05)return false
  for(let [rx,rz,r] of breakers)if((X-rx)**2+(Z-rz)**2<(r+.79)**2)return false
  for(let {ship} of ships)if((X-ship.position.x)**2+(Z-ship.position.z)**2<3.61)return false
 }
 return true
}
function steerBoat(dt){
 const v=voyage
 let turn=clamp(keys.has('KeyA')-keys.has('KeyD')+v.side-stickX,-1,1)
 let gas=clamp(keys.has('KeyW')-keys.has('KeyS')+v.lift-stickZ,-1,1)
 if(keys.has('Space'))v.speed*=exp(-9*dt)
 else v.speed=mix(v.speed,gas*(gas>=0?(keys.has('ShiftLeft')||keys.has('ShiftRight')?7.73:5.41):2.17),1-exp(-(gas?1.65:1.21)*dt))
 let next=v.angle+turn*1.54*dt
 if(boatClear(v.x,v.z,next))v.angle=next
 let step=dt*v.speed,dx=sin(v.angle),dz=cos(v.angle)
 let x=v.x+step*dx,z=v.z+step*dz
 if(boatClear(x,z,v.angle)){v.x=x;v.z=z}
 else if(abs(step)>.0001){
   if(performance.now()>blockedUntil){blockedUntil=performance.now()+2600;toast(hypot(x,z)>77?'已到近海边界 · 掉头返航':'前方水浅或有障碍 · 倒船转向')}
   v.speed=0
 }
 if(abs(v.speed)>.27&&now-lastMark>.163){
  splashAt(v.x-.87*dx,v.z-.87*dz,min(1.15,abs(v.speed)/3.3))
  lastMark=now
 }
 v.stroke+=v.speed*dt*.951
 let dist=6.44,k=v.angle+v.yaw,u=v.x-sin(k)*dist,w=v.z-cos(k)*dist
 let high=max(3.47+v.tilt,ground(u,w)+1.9)
 for(let j=1;j<5;j++){
   let f=j/5
   high=max(high,(ground(mix(x,u,f),mix(z,w,f))+.49-.45*(1-f))/f)
 }
 eyes.set(v.x,0,v.z);standing=0
 let bob=.165*seaY(v.x,v.z)
 setCam(u,high+bob,w,v.x+dx*1.62,.653+bob,v.z+dz*1.62)
 let m=$('voyageText'),text=(abs(v.speed)*1.944).toFixed(1)+' 节  ·  距码头 '+Math.round(hypot(v.x-portX,v.z-portZ))+' m'
 if(m&&m.textContent!==text)m.textContent=text
}
function brightFootprints(){
 if(miya.active||!walking||route||busyView()||submerged||U.night.value<.015||standing>.31)return
 if(lastWet.distanceToSquared(eyes)>.245&&now-lastMark>.18){
  lastWet.copy(eyes);lastMark=now;splashAt(eyes.x,eyes.z,.81)
 }
}
// The lure is cast from the end of the jetty, or from the stopped boat.
const tackle=new T.Group(),floatGroup=new T.Group(),poleGroup=new T.Group()
scene.add(tackle);tackle.add(poleGroup,floatGroup)
tackle.visible=false
const rodLength=2.18
for(let j=0;j<8;j++){
 let z=j*rodLength/8
 rod([0,0,z],[0,0,z+rodLength/8],.032-.0031*j,j<2?0xbe8744:0x194851,.029-.0031*j,9,12)
 rod([0,0,z+.02],[0,0,z+.038],.034-.0031*j,j%2?0xcfa253:0xf9edbd,undefined,8,13)
}
for(let x of [-.05,.05])rod([x-.011,-.073,.48],[x+.011,-.073,.48],.088,0x2a5051,.088,16,13)
rod([-.054,-.073,.48],[.06,-.073,.48],.058,brass,.058,16,13)
finish(poleGroup,false)
ell(0,0,0,.078,.104,.078,0xfff5d1,12,0,16)
ell(0,.076,0,.076,.077,.076,0xf44928,12,0,16)
ring(0,.044,0,.081,.009,0x182e3e)
cyl(0,.121,0,.011,.123,0xffc359,.012,8,8)
ell(0,.261,0,.026,.036,.026,0xffb348,9,0,10)
finish(floatGroup,false)
let linePoints=new T.BufferAttribute(new Float32Array(3*25),3)
let nylon=new T.Line(new T.BufferGeometry().setAttribute('position',linePoints),new T.LineBasicMaterial({color:0xfff8db,transparent:true,opacity:.83}))
nylon.frustumCulled=false;tackle.add(nylon)
let hooked=[3,4,2].map(i=>{let f=fishForms[i].clone();tackle.add(f);return f})
const catchNames=['银纹鱼','桃花鲷','金鳞鱼']
function startFishing(){
 if(!voyage.active)dockWalk()
 activityStart();voyage.speed=voyage.lift=voyage.side=0
 const v=voyage,x=v.active?v.x:jetX,z=v.active?v.z:22.14
 let a=v.active?v.angle:-.19
 for(let j=0;j<16;j++){
  let q=a+j*PI/8
  let open=true
  for(let d of [2.14,3.6,5.25]){
   let X=x+d*sin(q),Z=z+d*cos(q)
   if(ground(X,Z)>-.31||abs(X-jetX)<1.17&&Z<23.3&&Z>14||breakers.some(([rx,rz,r])=>hypot(rx-X,rz-Z)<r+.38))open=false
  }
  if(open){a=q;break}
 }
 castState={phase:'cast',elapsed:0,x,z,a,wait:2.24+2.32*Math.random(),species:-1}
 tackle.visible=true;hooked.forEach(f=>f.visible=false)
 camera.fov=camera.aspect<1?64:51;camera.updateProjectionMatrix()
 activityBar()
}
function strike(){
 let c=castState
 if(!c)return
 if(['land','miss','early'].includes(c.phase)){startFishing();return}
 if(c.phase==='cast'||c.phase==='reel')return
 if(c.phase==='bite'){
   let r=Math.random()
   c.species=r<(voyage.active?.32:.09)?2:r<.58?1:0
   c.phase='reel'
   splashAt(floatGroup.position.x,floatGroup.position.z,1.18)
   chime(784)
 }else c.phase='early'
 c.elapsed=0;activityBar()
}
function fishFrame(dt){
 let c=castState;c.elapsed+=dt
 let {x,z,a,phase:mode,elapsed:s}=c,dx=sin(a),dz=cos(a),v=voyage
 const level=v.active?seaY(x,z)*.364+.25:jetY
 function next(mode){c.phase=mode;c.elapsed=0;activityBar()}
 if(mode==='cast'&&s>.76){next('wait');splashAt(x+5.25*dx,z+5.25*dz,.58)}
 if(mode==='wait'&&s>c.wait){next('bite');chime(1109,.35);chime(1397,.51);splashAt(x+5.25*dx,z+5.25*dz,.82)}
 if(mode==='bite'&&s>2.48)next('miss')
 if(mode==='reel'&&s>1.15){
  pantry.fish++;pantry.species[c.species]++
  savePantry();memory('钓到了'+catchNames[c.species]);next('land');chime(988)
 }
 let reel=mode==='land'?1:mode==='reel'?smooth(0,1,s/1.15):0
 let cast=mode==='cast'?smooth(0,1,s/.76):1
 let bend=mode==='bite'?.026*sin(s*24):0
 let rodPitch=.057+.82*(1-cast)+.748*reel+bend
 const side=camera.aspect<1?.33:.54
 setCam(x-dx*.51,level+1.47,z-dz*.51,x+dx*5,.077+reel*.87,z+dz*5)
 poleGroup.position.set(x+dx*.061-side*dz,level+.962,z+dz*.061+side*dx)
 poleGroup.rotation.order='YXZ';poleGroup.rotation.set(-rodPitch,a+.064,0)
 let origin=V(0,0,rodLength).applyQuaternion(poleGroup.quaternion).add(poleGroup.position)
 let d=mix(1.3,5.25,cast)-3.49*reel
 let u=x+d*dx,w=z+d*dz
 let y=seaY(u,w)+.046+(1-cast)*1.51+1.28*sin(cast*PI)+(level+1.527)*reel+.78*sin(reel*PI)
 if(mode==='bite')y-=.148+.126*sin(17*s)
 let end=V(u,y,w)
 floatGroup.position.copy(end);floatGroup.rotation.z=.148*sin(now*3)+bend*17
 floatGroup.visible=!reel&&mode!=='early'&&mode!=='miss'
 nylon.visible=floatGroup.visible||reel>0
 if(reel>0){
  const fish=hooked[c.species];fish.visible=true;fish.scale.setScalar(.833)
  fish.position.set(u,y-.32,w);fish.rotation.order='YXZ';fish.rotation.set(0,a+.107*sin(s*7),1.232+.104*sin(s*8))
  fish.children[1].rotation.y=.451*sin(14*s)
 }
 if(floatGroup.visible)end.y+=.223
 for(let j=0;j<=24;j++){
   let t=j/24
   linePoints.setXYZ(j,mix(origin.x,end.x,t),mix(origin.y,end.y,t)-(.031+.49*(1-cast))*(4*t*(1-t)),mix(origin.z,end.z,t))
 }
 linePoints.needsUpdate=true
 let meter=$('strikeMeter')
 if(meter)meter.style.transform='scaleX('+clamp(1-c.elapsed/2.48)+')'
}

