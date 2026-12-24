const stops=[
 ['庭院','庭院石径',-3.97,4.86],['客厅','落地窗前',-4.33,-2.39],['樱花树','前院花下',-6.91,4.66],
 ['沙滩','南湾白沙',2.82,16.53],['码头','看帆船',6.21,21.19],['厨房','小厨房',-8.16,-2.84],
 ['书房','窗边书桌',-.41,-4.69],['卧室','卧室门边',-.53,-2.96],['池塘','后院池边',-1.69,-10.44],
 ['菜园','向日葵旁',-7.31,-10.64],['山顶','望海平台',-2.14,-20.99],['花房','柑橘花房',16.56,-6.03],['秋千','海风秋千',18.37,-1.61]
]
const miya={active:false,mode:'auto',angle:.078,pitch:.19,radius:3.95,goal:-1,next:0,points:[],pause:9.5,greet:false,pace:0,clock:0,passSign:false}
let rig
let resident=V()
resident.set(-3.96,walkFloor(-3.96,4.89)+.051,4.89)

const roamingStops=[2,0,3,4,0,1,8,9,10,8,11,12,0,1,5,6,7,1]
let oldCamera,miyaFocus,miyaMarker,miyaTarget,fittingPending,dancePending,danceReady
let lastTap=0,lastTapX=0,lastTapY=0
function residentY(x,z){
 let h=walkFloor(x,z)
 if(h===H+.093&&abs(x-gx)<2.27&&abs(z-gz)<2.65)return h+.012
 if(z>=14.65&&abs(x-jetX)<.93)return h+.012
 if(z<=trailFoot){const tread=trailSurface(x,z,true);if(tread!==null)return tread+.018}
 if(z>1.06&&z<3.54&&abs(x+4.02)<1.57)return F-.184*clamp(1+floor((z-1.099)/.339),1,7)+.02
 if(z>.56&&z<3.01&&abs(x+7.82)<.88)return F-.15-.18*clamp(floor((z-.511)/.35),0,6)+.021
 if(z< -7.71&&z> -9.77&&abs(x+2.05)<.98)return F-.182*clamp(1+floor((-z-7.689)/.298),1,7)+.018
 return h+(h===F?.036:pathDist(x,z)<.16?.069:.033)
}
function endTrip(mode='stay'){
 rig?.cancelAct()
 dancePending=danceReady=false
 Object.assign(miya,{mode,greet:false,points:[],next:0,goal:-1,pace:0,pause:0,passSign:false,turnTo:null})
 miyaMarker.visible=false
}
function requestWalk(x,z,id=-1,mode='go'){
 dancePending=danceReady=false
 let course=walkingMap().routeTo(resident,x,z,mode==='follow'?2.3:1.19)
 if(!course.length){
  if(hypot(x-resident.x,z-resident.z)<.37){
   endTrip(mode==='go'?'stay':mode);miya.pause=3;return true
  }
  return false
 }
 const passSign=course.some(p=>abs(p.x-signX)<1.18&&p.z<signZ&&p.z>signZ-1.26)
 rig.cancelAct()
 Object.assign(miya,{next:0,points:course,goal:id,mode,greet:false,passSign,turnTo:null})
 miyaMarker.visible=mode==='go'&&miya.active
 if(miyaMarker.visible){
   let v=course.at(-1)
   miyaMarker.position.set(v.x,residentY(v.x,v.z)+.047,v.z)
 }
 return true
}
function visitStop(i,mode='go'){
 let [,,x,z]=stops[i]
 if(!requestWalk(x,z,i,mode)){if(mode==='go')toast('这段路暂时走不通');return false}
 return true
}
// The fitting view lives at the armoire: frame it first, then let Miya walk
// over before the try-on camera takes the stage.
function summonToWardrobe(){
 if(fittingPending)return
 const keepMiya=miya.active,view=keepMiya?null:currentPose()
 switchPlace(wardrobeFit.place)
 fittingPending={view,keepMiya}
 if(!requestWalk(wardrobeFit.x,wardrobeFit.z)){
  endTrip('stay')
  resident.set(wardrobeFit.x,residentY(wardrobeFit.x,wardrobeFit.z),wardrobeFit.z)
 }
 if(!miya.points.length)startFittingAtWardrobe()
}
// 点到 Miya 身上了吗？轮廓外的留白不算。
function miyaHit(x,y){
 if(!rig)return null
 if(picked(x,y)!==miyaTarget)return null
 const hit=caster.intersectObject(rig.figure,false)[0]
 if(!hit||rig.alpha(hit.uv.x,hit.uv.y)<=42)return null
 return hit
}
// 头顶那一段是头，其余是身体：跟桌面上的命中区一个意思。
function miyaZone(hit){
 return hit.uv.y>.8?'head':'body'
}
function miyaTap(zone='head'){
 endTrip()
 miya.greet=false
 const semantic=rig.look.semantics||{}
 const key=zone==='body'?(semantic.tapBody||semantic.tapHead):(semantic.tapHead||semantic.tapBody)
 if(key&&rig.perform(key,false)){chime(zone==='body'?880:1046,.3);return}
 miya.greet=zone==='body'?'shy':'wave'
 chime(784,.37)
}
// 双击弹出输入框，单击只摸一下：跟桌面上的判定一致。
function miyaTapAt(x,y,hit){
 const now=performance.now()
 if(now-lastTap<500&&hypot(x-lastTapX,y-lastTapY)<32){
  lastTap=0
  openChat()
  return
 }
 lastTap=now;lastTapX=x;lastTapY=y
 miyaTap(miyaZone(hit))
}
function openChat(){
 closeMenu();keys.clear();parent.dispatchEvent(new Event('island-chat'))
}
function moveToTap(x,y){
 const obj=picked(x,y)
 if(obj?.host)return obj.click()
 let target=miyaClickPoint(x,y)
 if(!target||!requestWalk(target.x,target.z))toast('请选择可以落脚的地面')
}
function slideWalk(dx,dz){
 const map=walkingMap(),p=resident
 if(map.clear(p.x,p.z,p.x+dx,p.z+dz)){p.x+=dx;p.z+=dz}
 else if(dx&&map.clear(p.x,p.z,p.x+dx,p.z))p.x+=dx
 else if(dz&&map.clear(p.x,p.z,p.x,p.z+dz))p.z+=dz
}
function followExplorer(dt){
 miya.timer-=dt
 if(miya.timer>0)return
 miya.timer=.41
 let atSea=voyage.active||castState||place===7||standing<.13
 if(!walking&&!atSea)return
 let x=atSea?6.26:eyes.x,z=atSea?18.21:eyes.z
 if(!atSea&&miya.meet&&hypot(eyes.x-miya.meet.x,eyes.z-miya.meet.z)<.76){
  x=miya.meet.u;z=miya.meet.v
 }else miya.meet=null
 let gap=hypot(resident.x-x,resident.z-z)
 miya.hurry=gap>5.1&&!atSea
 let stop=atSea||miya.meet?.35:miya.next<miya.points.length?1.56:2.44
 if(gap<stop){if(miya.points.length)endTrip('follow');return}
 if(miya.next<miya.points.length){
  let p=miya.points.at(-1)
  if(hypot(x-p.x,z-p.z)<.47)return
 }
 requestWalk(x,z,-1,'follow')
}
function callMiya(){
 if(miya.active)leaveResident()
 if(!walking||submerged)switchPlace(1)
 if(lockedLook)aiming(false)
 endTrip('follow');miya.timer=0;miya.meet=null
 const x=eyes.x,z=eyes.z,map=walkingMap()
 for(let a of [-.24,.22,0,.43,-.43]){
  let u=x-sin(yaw+a)*2.63,v=z-cos(yaw+a)*2.63
  if(map.clear(x,z,u,v)&&abs(walkFloor(u,v)-standing)<.5){miya.meet={x,z,u,v};break}
 }
 pitch=max(.19,pitch)
 toast('Miya 会跟着你，出海时在码头等你')
 chime(660)
}
function miyaLabel(){
 if(rig.show)return (miya.repeat?'循环 · ':'表演 · ')+rig.look.acts[rig.show].label
 const m=miya
 if(m.mode==='follow')return '跟随中'
 if(m.mode==='auto'&&m.next===m.points.length)return '自由散步'
 if(m.mode==='keys')return '自由移动'
 if(m.next<m.points.length)return m.goal>=0?'前往'+stops[m.goal][0]:'前往目的地'
 return '原地休息'
}
// Smooth grade on either side of the centre, independent of the stair mesh.
// The same effort must give the same cadence in direct and routed movement.
function residentPace(p,dx,dz,dt){
 const norm=.279/max(.001,hypot(dx,dz)),x=dx*norm,z=dz*norm
 const slope=(walkFloor(p.x+x,p.z+z)-walkFloor(p.x-x,p.z-z))/.558
 const speed=mix(1,slope>0?.62:.695,smooth(.224,.535,abs(slope)))
 miya.climb=mix(miya.climb??1,speed,1-exp(-dt*14))
 return miya.climb
}
function stepResident(dt){
 if(miya.fitting){
   watchingCamera(dt,false)
   // Leave the panel's width clear and keep the feet visible at short range.
   const extra=Math.min(324,innerWidth*.36)+18
   camera.setViewOffset(innerWidth,innerHeight,extra*.5,0,innerWidth,innerHeight)
   rig.pose(dt,0,0,0,false)
   return
 }
 // 轮盘（以及从轮盘打开的目的地面板）还开着时，Miya 停在原地等选择。
 const holding=$('mWheel')?.classList.contains('shown')||$('mPlaces')?.classList.contains('shown')
 let m=miya,p=resident,x=p.x,z=p.z,dx=0,dz=0,direct=false
 if(!holding){
  if(m.active){
   let sx=keys.has('KeyD')-keys.has('KeyA')+stickX,sz=keys.has('KeyS')-keys.has('KeyW')+stickZ
   let angle=m.angle
   dx=sx*cos(angle)+sz*sin(angle);dz=sz*cos(angle)-sx*sin(angle)
  }
  let len=hypot(dx,dz);direct=len>.07
  if(direct){
   if(m.mode!=='keys'){endTrip('keys')}
   let speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?2.46:1.24
   // Give a reversing step time to pivot instead of sliding backwards at
   // running speed. Input starts immediately, and releasing it never coasts.
   let aligned=(dx*sin(m.angle+rig.yaw)+dz*cos(m.angle+rig.yaw))/max(.001,len)
   speed*=mix(.26,1,smooth(-.86,.66,aligned))*residentPace(p,dx,dz,dt)
   let n=Math.ceil(dt*speed/.046),amount=speed*dt/(n*max(1,len))
   for(let j=0;j<n;j++)slideWalk(dx*amount,dz*amount)
  }else{
   if(m.mode==='keys')endTrip()
   if(m.mode==='auto'&&m.next===m.points.length){
     m.pause-=dt
     if(m.pause<=0){
      let i=roamingStops[m.clock++%roamingStops.length]
      if(!visitStop(i,'auto'))m.pause=1
     }
   }
   if(m.mode==='follow')followExplorer(dt)
   if(m.next<m.points.length){
    let fast=m.mode==='follow'?m.hurry:m.active&&(keys.has('ShiftLeft')||keys.has('ShiftRight'))
    let rate=fast?2.46:m.mode==='auto'?1.09:1.24
    if(inside(p.x,p.z)||p.z< -14.5)rate*=.84
    m.pace=mix(m.pace,rate,1-exp(-dt*9))
    const corner=m.points[m.next]
    let amount=dt*m.pace*residentPace(p,corner.x-p.x,corner.z-p.z,dt)
    while(amount>0&&m.next<m.points.length){
     const v=m.points[m.next],a=v.x-p.x,b=v.z-p.z,d=hypot(a,b),step=min(amount,d)
     if(d>.00001){p.x+=a*step/d;p.z+=b*step/d}
     amount-=step
     if(step>=d-.00001)m.next++
    }
    if(m.next>=m.points.length){
     const auto=m.mode==='auto',follow=m.mode==='follow',dance=dancePending
     endTrip(auto?'auto':follow?'follow':'stay')
     if(auto)m.pause=4.9+Math.random()*4
     if(!auto&&!follow&&m.active)chime(784,.37)
     if(fittingPending)startFittingAtWardrobe()
     if(dance)danceReady=true
    }
   }
  }
 }
 const d=hypot(p.x-x,p.z-z)
 if(d<.00001&&dt>0)m.climb=1
 // Average the treads under the body. Each contact still samples its own height.
 let floorY=residentY(p.x,p.z)
 if(d>.00001&&dt>0){
  const qx=.142*(p.x-x)/d,qz=.142*(p.z-z)/d
  const a=residentY(p.x+qx,p.z+qz),b=residentY(p.x-qx,p.z-qz)
  if(abs(a-b)<.409)floorY+=clamp((a+b-2*floorY)*.316,-.072,.072)
 }
 p.y=mix(p.y,floorY,1-exp(-dt*28))
 if(m.active)watchingCamera(dt,direct)
 rig.pose(dt,d,p.x-x,p.z-z,m.greet,m.climb||1)
 if(danceReady){danceReady=false;playRandomDance()}
 if(rig.action===m.greet||!rig.frames.video[m.greet])m.greet=false
 miyaTarget.p.copy(p);miyaTarget.p.y+=.79
 if(miyaMarker.visible){miyaMarker.scale.setScalar(.94+.145*sin(now*5));miyaMarker.rotation.y=now}
 let txt=miyaLabel()
 if($('mStatus').textContent!==txt)$('mStatus').textContent=txt
 $('mTo').classList.toggle('chosen',m.mode==='go')
 $('mWander').classList.toggle('chosen',m.mode==='auto')
 $('mHold').classList.toggle('chosen',m.mode==='stay'&&!rig.show)
 $('mAct').classList.toggle('chosen',!!rig.show)
 $('mFollow').hidden=m.mode!=='follow'||m.active
}

// A short third-person boom. Test blocking walls, tall scenery, door lintels and
// terrain along the actual viewing ray. The player can always orbit manually.
const mRay=new T.Ray(),mTmp=V()
let occluders=[]
function buildCameraLimits(){
 function boxAt(x,z,w,d,y,top){
  occluders.push(new T.Box3(V(x-w/2-.085,y,z-d/2-.085),V(x+w/2+.085,top,z+d/2+.085)))
 }
 for(let b of barriers)boxAt(b.x,b.z,b.w,b.d,H,b.top>=7?10.6:b.top+.1)
 for(let [x,z,w,d] of [[-4.02,-.98,3.06,.28],[-2.05,-6.72,1.36,.23],[-7.81,-.665,1.59,.22],[-7.04,-3.14,.25,1.52],[-1.38,-5.17,.26,1.38],[-1.38,-3.16,.26,1.52],[gx,gz+2.62,1.28,.2]]){
   boxAt(x,z,w,d,x>10?H+2:F+2.02,10)
 }
 boxAt(-3.31,-3.38,16.64,8.8,F+2.34,10.56)
 boxAt(-8.18,4.57,.98,.96,H,H+5)
 boxAt(-8.04,4.55,5.64,5.31,H+2.03,H+6.2)
 boxAt(6.65,-5.25,7.9,7.65,H+3.18,H+8.1)
 boxAt(6.46,-5.13,1.3,1.25,H,H+6)
 boxAt(8.73,-3.65,2.33,1.86,H,H+3.29)
 boxAt(signX,signZ,1.84,.23,signY,signY+2.1)
 for(let [x,z,r] of miyaPillars)if(x>8){
  boxAt(x,z,r*2,r*2,H,H+2.82)
  boxAt(x,z,r*4.88,r*4.88,H+.94,H+3.2)
 }
 boxAt(-2.001,-1.645,.89,.89,F,F+1.43)
 boxAt(2.705,-4.47,.65,.65,F,F+1.28)
 boxAt(-2.05,-7.23,2.79,1,H,F+.35)
 for(let x of [-3,-1.1])boxAt(x,-8.48,.21,2.01,H,F+.81)
 for(let x of [-5.54,-2.5])boxAt(x,2.16,.18,2.37,H,F+.79)
 boxAt(swingX,swingZ,1.34,2.74,H,H+2.91)
 for(let [x,z] of [[-5.69,-21.91],[1.37,-23.69],[6.88,-17.38],[7.69,-11.64],[6.66,-14.3]]){
   let y=ground(x,z);boxAt(x,z,.66,.66,y,y+3.5);boxAt(x,z,2.7,2.7,y+1.48,y+4.27)
 }
 for(let [x,z] of [[-1.04,5.18],[4.15,4.73],[-5.96,1.99],[6.69,-.09],[-5.37,-10.89],[1.8,-11.72],[5.07,-12.43],[-4.86,-20.1],[-9.95,-10.68]])boxAt(x,z,.43,.43,H,H+1.85)
}
function boomLength(angle,tilt,len){
 const o=mRay.origin,d=mRay.direction
 o.copy(miyaFocus)
 d.set(sin(angle)*cos(tilt),sin(tilt),cos(angle)*cos(tilt))
 for(let b of occluders){
  if(b.containsPoint(o))continue
  if(mRay.intersectBox(b,mTmp))len=min(len,o.distanceTo(mTmp)-.16)
 }
 for(let j=.52;j<len;j+=.22){
  mRay.at(j,mTmp)
  if((trailSurface(mTmp.x,mTmp.z)??ground(mTmp.x,mTmp.z))+.23>mTmp.y){len=j-.2;break}
 }
 return max(.4,len)
}
function watchingCamera(dt,held){
 const m=miya,p=resident
 eyes.copy(p);eyes.y=0;standing=p.y
 let here=islandLocation(p.x,p.z,p.y)
 if(here!==place){place=here;redraw()}
 miyaFocus.x=p.x;miyaFocus.z=p.z
 miyaFocus.y=mix(miyaFocus.y,p.y+.82,1-exp(-dt*14))
 // Lift over the grasses on the crest above the sand, then ease down on the pier.
 const shore=m.next<m.points.length&&!held&&!drag&&performance.now()>m.steerUntil
  ?(1-smooth(1.1,3.8,hypot(p.x-signX,p.z-signZ)))*smooth(.08,.86,-cos(m.angle)):0
 // Lift above the rail and look along each flight as Miya turns. Manual
 // steering takes priority, including when backing down the steps.
 const onPath=1-smooth(-.15,1.2,stairEdge(p.x,p.z))
 const guided=onPath&&!held&&!drag&&!m.fitting&&performance.now()>m.steerUntil
 if(guided&&m.next<m.points.length){
  const angle=1.38*smooth(-18.9,bendZ-.42,p.z)
  const offset=angle-m.angle
  m.angle+=clamp(Math.atan2(sin(offset),cos(offset)),-dt*1.6,dt*1.6)*onPath
  m.turnTo=null
 }
 const trailTilt=guided?onPath*max(0,.59-m.pitch):0
 m.extraPitch=mix(m.extraPitch||0,trailTilt+.221*shore,1-exp(-dt*6))
 let tilt=min(1.05,m.pitch+m.extraPitch)
 const maxLen=m.fitting?2.95:m.radius
 // Movement direction selects an animation. Only obstacles may redirect the boom.
 if(held||drag){m.turnTo=null;m.passSign=false}
 // The narrow path to the pier runs behind the board. Swing out over the
 // approach side in advance instead of retracting the boom into her head.
 if(m.passSign&&hypot(p.x-signX,p.z-signZ)<3.85){
  m.passSign=false
  if(performance.now()>m.steerUntil&&cos(m.angle)>-.94){
   const a=Math.atan2(sin(m.angle),cos(m.angle))
   let delta=(p.x<signX?-PI:PI)-a
   if(abs(delta)>PI*1.28)delta-=Math.sign(delta)*TAU
   m.turnTo=m.angle+delta
  }
 }
 if(m.turnTo!=null){
  let diff=m.turnTo-m.angle
  if(abs(diff)<.018){m.angle=m.turnTo;m.turnTo=null}
  else{
   let next=m.angle+clamp(diff,-dt*3.21,dt*3.21)
   m.angle=boomLength(next,tilt,maxLen)<1.11?m.turnTo:next
  }
 }
 let size=boomLength(m.angle,tilt,maxLen)
 if(m.turnTo==null&&!held&&!drag&&performance.now()>m.steerUntil&&size<min(maxLen*.68,2.48)){
  let best=size,angle=m.angle
  for(let i=1;i<=8;i++)for(let side of [-1,1]){
   let a=m.angle+side*i*PI/8,r=boomLength(a,tilt,maxLen)-i*.128
   if(r>best+.049){angle=a;best=r}
  }
  if(best>size+.39){
   if(size<1.36||abs(m.angle-angle)>2.26){m.angle=angle;size=boomLength(m.angle,tilt,maxLen)}
   else m.turnTo=angle
   m.steerUntil=performance.now()+600
  }
 }
 m.boom=min(size,mix(m.boom,size,1-exp(-dt*5.4)))
 let dist=max(m.boom,.58)
 const fov=clamp(2*Math.atan((m.fitting?1.12:1.32)/max(.4,dist))*180/PI,camera.aspect<1?52:43,103)
 if(abs(camera.fov-fov)>.02){camera.fov=fov;camera.updateProjectionMatrix()}
 let k=dist*cos(tilt)
 setCam(miyaFocus.x+sin(m.angle)*k,miyaFocus.y+dist*sin(tilt),miyaFocus.z+cos(m.angle)*k,miyaFocus.x,miyaFocus.y,miyaFocus.z)
}
function watchResident(fitting=false){
 if(miya.active||busyView()||meal||route)return
 if(lockedLook)aiming(false)
 closeMenu();setStudio(false);clearPointer();keys.clear()
 if(!record)cleanUI(false)
 oldCamera=currentPose();orbiting=false;swingSeat=false;autoSwim=null;pristine=false;focusPick=false
 if(!fitting&&miya.mode==='follow')endTrip()
 miya.active=true;miya.angle=abs(resident.x+4)<1.4&&resident.z>0&&resident.z<7?.078:.215;miya.pitch=.188;miya.radius=3.95;miya.boom=3.95;miya.steerUntil=0;miya.turnTo=null
 miyaFocus=resident.clone();miyaFocus.y+=.82
 walking=true;lift=0;resetMotion()
 document.body.classList.add('withMiya');parent.dispatchEvent(new Event('island-camera'))
 $('pad').classList.add('active');watchingCamera(.016,false)
 if(!miya.points.length&&!rig.show)miya.greet='wave'
 canvas.focus()
 if(!fitting){aiming(true);try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}}
}
function leaveResident(){
 if(!miya.active)return
 if(lockedLook)aiming(false)
 miya.active=false;miyaMarker.visible=false
 closeMenu();clearPointer();keys.clear()
 document.body.classList.remove('withMiya');parent.dispatchEvent(new Event('island-camera'))
 if(miya.mode==='keys')endTrip()
 cleanUI(false)
 loadView(oldCamera)
}
function panMiya(dx,dy){
 miya.turnTo=null;miya.passSign=false;miya.angle-=dx*.0055;miya.pitch=clamp(miya.pitch+dy*.004,-.09,1.05)
 miya.steerUntil=performance.now()+2800
}
function choosePerformance(key){
 endTrip()
 if(rig.frames.opaque){toast('当前浏览器无法显示透明动作，请用 Chrome 或 Edge 打开');return}
 if(!rig.perform(key,miya.repeat))toast('这套衣服暂时没有这个动作')
 const box=$('mActions')
 if(box.classList.contains('shown')){
  box.querySelectorAll('[data-act]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.act===key)))
 }else canvas.focus()
}
// Dance clips belong to the equipped outfit; the bridge asks for one after
// Miya reaches the record player.
function danceChoices(){
 return Array.from(rig.look.clips.entries()).filter(([id])=>id.startsWith('dance-')).map(([,key])=>key).filter(key=>key&&rig.look.acts[key])
}
function playRandomDance(){
 const key=pick(danceChoices())
 if(!key)return false
 choosePerformance(key)
 return true
}
function summonToPlayerDance(){
 if(!danceChoices().length)return false
 visitPlayer()
 if(!requestWalk(recordDanceSpot.x,recordDanceSpot.z)){toast('这段路暂时走不通');return false}
 if(miya.points.length)dancePending=true
 else playRandomDance()
 return true
}
function actionBoard(anchor=$('mAct')){
 const box=$('mActions'),shown=box.classList.contains('shown')
 closeMenu()
 if(shown)return
 open=anchor;open.setAttribute('aria-expanded','true')
 const miyaActs=rig.look.groups
 if(!miyaActs.length){toast('这套衣服还没有表演动作');closeMenu();return}
 const tabs=miyaActs.map(([title],i)=>'<button data-pick="'+i+'">'+title+'</button>').join('')
 box.innerHTML='<header class="mActHead"><nav aria-label="动作分类">'+tabs+'</nav><button id="mActClose" type="button" title="关闭动作面板" aria-label="关闭动作面板">×</button></header><section><div></div></section><footer><button id="mRepeat" aria-pressed="'+!!miya.repeat+'">↻　循环播放</button></footer>'
 const picks=box.querySelectorAll('[data-pick]')
 function display(i){
  miya.category=i
  picks.forEach((b,n)=>b.setAttribute('aria-pressed',n===i))
  box.querySelector('section div').innerHTML=miyaActs[i][1].map(([key,label])=>
   '<button data-act="'+key+'" aria-pressed="'+(rig.show===key)+'" '+(rig.frames.video[key]?'':'disabled')+'>'+escapeLabel(label)+'</button>').join('')
  box.querySelector('section').scrollTop=0
  box.querySelectorAll('[data-act]').forEach(el=>el.onclick=()=>choosePerformance(el.dataset.act))
 }
 picks.forEach((el,i)=>el.onclick=()=>display(i))
 display(miya.category<miyaActs.length?miya.category:0)
 $('mRepeat').onclick=()=>{
  miya.repeat=!miya.repeat;rig.loopAct(miya.repeat)
  $('mRepeat').setAttribute('aria-pressed',String(miya.repeat))
 }
 $('mActClose').onclick=()=>{closeMenu();canvas.focus()}
 box.classList.add('shown')
}
function openPlaces(anchor=$('mTo')){
 const board=$('mPlaces'),shown=board.classList.contains('shown')
 closeMenu();if(shown)return
 open=anchor;open.setAttribute('aria-expanded','true')
 board.innerHTML=stops.map(([title,label],i)=>'<button data-stop="'+i+'"><img src="'+thumbnails[[1,2,1,6,6,5,3,4,8,10,9,11,12][i]]+'" alt=""><span>'+title+'<small>'+label+'</small></span></button>').join('')
 board.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>{closeMenu();visitStop(+b.dataset.stop);canvas.focus()})
 board.classList.add('shown')
 board.scrollTop=0
 if(miya.goal>=0){
  const current=board.querySelector('[data-stop="'+miya.goal+'"]')
  current?.setAttribute('aria-current','location')
  current?.scrollIntoView({block:'nearest'})
 }
}
function doWander(){
 endTrip('auto');miya.pause=0
 parent.dispatchEvent(new Event('island-follow'));canvas.focus()
}
function doCall(){
 callMiya()
 parent.dispatchEvent(new Event('island-follow'))
}
function doStop(){
 endTrip()
 parent.dispatchEvent(new Event('island-follow'));canvas.focus()
}
// 跟拍是唯一会把镜头交给 Miya 的按钮：其余几个都不动镜头。
function doFollow(){
 if(miya.active){leaveResident();canvas.focus();return}
 watchResident()
}
const wheelIcons={
 places:'<svg viewBox="0 0 24 24"><path d="M12 21s7-6.1 7-10.6A7 7 0 1 0 5 10.4C5 14.9 12 21 12 21z"/><circle cx="12" cy="10.2" r="2.5"/></svg>',
 acts:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M9 5l12-3v15a4 3.3 0 1 1-2-2.8V7L11 9v10a4 3.3 0 1 1-2-2.8z"/></svg>',
 chat:'<svg viewBox="0 0 24 24"><path d="M21 11.6c0 4.1-4 7.4-9 7.4a10 10 0 0 1-2.6-.3L4 20.6l1.3-3.7C3.7 15.5 3 13.6 3 11.6c0-4.1 4-7.4 9-7.4s9 3.3 9 7.4z"/></svg>',
 wander:'<svg viewBox="0 0 24 24"><ellipse cx="9" cy="7.5" rx="2.5" ry="3.6"/><ellipse cx="15.5" cy="15" rx="2.5" ry="3.6"/></svg>',
 call:'<svg viewBox="0 0 24 24"><circle cx="7.5" cy="5.5" r="2.4"/><path d="M7.5 9 6 14.4h3.6L11 20"/><path d="M14.5 5.5H21m0 0-2.8-2.8M21 5.5l-2.8 2.8"/></svg>',
 follow:'<svg viewBox="0 0 24 24"><rect x="2.6" y="6.4" width="18.8" height="12.6" rx="3.4"/><circle cx="12" cy="12.7" r="3.5"/><path d="M8.6 6.4 10 4h4l1.4 2.4"/></svg>'
}
const wheelItems=[
 ['places','去哪里'],['acts','动作'],['chat','聊天'],['wander','散步'],
 ['call','跟着我'],['follow','跟拍']
]
// 右键 Miya 打开的轮盘：它留在原地，不跟着 Miya 跑。
function openWheel(x,y){
 const wheel=$('mWheel')
 wheel.style.left=clamp(x,104,innerWidth-104)+'px'
 wheel.style.top=clamp(y,104,innerHeight-104)+'px'
 const follow=wheel.querySelector('[data-wheel="follow"]')
 follow.querySelector('span').textContent=miya.active?'离开跟拍':'跟拍'
 follow.setAttribute('aria-label',miya.active?'离开跟拍':'跟拍 Miya')
 wheel.classList.add('shown')
}
function buildWheel(){
 const items=wheelItems.map(([key,label],i)=>{
  const angle=i*360/wheelItems.length
  return '<button data-wheel="'+key+'" style="--a:'+angle.toFixed(2)+'deg;--i:'+i+'" title="'+label+'" aria-label="'+label+'">'+wheelIcons[key]+'<span>'+label+'</span></button>'
 }).join('')
 $('hud').insertAdjacentHTML('beforeend','<div id="mWheel" class="menu" aria-label="Miya 菜单"><button id="mWheelHub" title="收起" aria-label="收起菜单"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'+items+'</div>')
 const wheel=$('mWheel')
 wheel.querySelector('#mWheelHub').onclick=()=>{closeMenu();canvas.focus()}
 wheel.querySelectorAll('[data-wheel]').forEach(button=>{
  button.onclick=()=>{
   const key=button.dataset.wheel
   closeMenu()
   if(key==='places')openPlaces(button)
   else if(key==='acts')actionBoard(button)
   else if(key==='chat')openChat()
   else if(key==='wander')doWander()
   else if(key==='call')doCall()
   else if(key==='follow')doFollow()
  }
 })
}
function setupMiya(){
 rig=buildResident();rig.base.position.copy(resident);resident=rig.base.position
 rig.base.addEventListener('footfall',residentFootfall)
 miyaTarget=hit('Miya · 双击聊天',resident.x,resident.y+.79,resident.z,.54,1.58,.46,()=>{})
 miyaMarker=new T.Group()
 const halo=new T.Mesh(new T.RingGeometry(.234,.266,48),new T.MeshBasicMaterial({color:0xffdb87,transparent:true,opacity:.92,side:T.DoubleSide,depthWrite:false}))
 halo.rotation.x=-PI/2;miyaMarker.add(halo)
 const diamond=new T.Mesh(new T.OctahedronGeometry(.078),new T.MeshBasicMaterial({color:0xffeda1}))
 diamond.scale.y=1.6;diamond.position.y=.237;miyaMarker.add(diamond)
 scene.add(miyaMarker);miyaMarker.visible=false
 buildCameraLimits()
 $('hud').insertAdjacentHTML('beforeend','<button id="mFollow" hidden>同行中　结束跟随 ×</button>'+
 '<div id="mDock"><div class="mReadout"><b id="mStatus"></b><span>点地或 WASD 移动　·　Shift 快跑　·　拖动环顾　·　滚轮缩放</span></div>'+
 '<div class="mRow"><button id="mTo" aria-controls="mPlaces" aria-expanded="false">'+activityIcon('sprout')+'去哪里</button><button id="mAct" title="动作 (J)" aria-controls="mActions" aria-expanded="false"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M9 5l12-3v15a4 3.3 0 1 1-2-2.8V7L11 9v10a4 3.3 0 1 1-2-2.8z"/></svg>动作</button><button id="chat" title="和 Miya 聊天" aria-label="和 Miya 聊天">聊天</button><button id="mWander">自由散步</button><button id="mCall">跟着我</button><button id="mHold">停下</button><button id="mExit" title="退出跟拍 (Esc)" aria-label="退出跟拍">×</button></div></div><div class="menu" id="mPlaces"></div><div class="menu" id="mActions" aria-label="Miya 动作"></div>')
 buildWheel()
 $('chat').onclick=openChat
 $('mAct').onclick=()=>actionBoard()
 $('mCall').onclick=doCall
 $('mFollow').onclick=()=>{endTrip();parent.dispatchEvent(new Event('island-follow'));toast('Miya 在这里等你')}
 $('mExit').onclick=()=>{leaveResident();canvas.focus()}
 $('mHold').onclick=doStop
 $('mWander').onclick=doWander
 $('mTo').onclick=()=>openPlaces()
 addEventListener('keydown',e=>{
  if(e.code==='Escape'){closeMenu();return}
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.target.matches('input,select')||busyView()||meal||route)return
  if(e.code==='KeyJ'&&miya.active){e.preventDefault();actionBoard()}
  if(e.code==='KeyM'){e.preventDefault();window.island?.toggleFollow()}
 })
}

