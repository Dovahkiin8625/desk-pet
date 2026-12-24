// First-person play uses relative mouse motion. Esc leaves the player in place.
let velocityY=0,jumpTime=0,crouch=0,strideAngle=0,walkBob=0,lockedLook=false,grabbing=null,reticleTick=0
function resetMotion(){velocityY=jumpTime=crouch=walkBob=0}
function aiming(flag){
 lockedLook=flag;grabbing=null;clearPointer()
 document.body.classList.toggle('fps',flag)
 $('fpsMode').classList.toggle('on',flag)
 if(!flag&&document.pointerLockElement===canvas)document.exitPointerLock()
 if(flag)toast('鼠标环顾 · 左键互动 · Esc 释放鼠标')
}
function startLook(){
 if(lockedLook||(!walking&&!miya.active)||route||busyView()||meal||miya.fitting||placing||record)return false
 closeMenu();setStudio(false);canvas.focus();aiming(true)
 try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
 return true
}
function firstPerson(){
 if(lockedLook){aiming(false);return}
 startLook()
}
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement===canvas){if((!walking&&!miya.active)||!lockedLook)document.exitPointerLock()}
 else if(lockedLook){const wasMiya=miya.active;aiming(false);if(wasMiya)miya.escLook=performance.now()+350}
})
function lookMove(e){
 if(!lockedLook||route||e.pointerType==='touch')return
 if(abs(e.movementX)>600||abs(e.movementY)>600)return
 if(miya.active){panMiya(e.movementX, e.movementY);pristine=false}
 else{
  if(!walking)return
  yaw-=e.movementX*.00255;pitch=clamp(pitch+e.movementY*.00255,-1.475,1.475);pristine=false
 }
 if(grabbing)grabbing.moved=true
}
function centerPick(){return picked(innerWidth/2,innerHeight/2)}
function lookDown(e){
 if(e.button!==0)return
 let o=centerPick()
 if(o?.move)grabbing={o,moved:false}
 else if(o)o.click()
 else if(!submerged){
  let p=cast(innerWidth/2,innerHeight/2).intersectPlane(new T.Plane(V(0,1,0),0),V())
  if(p&&ground(p.x,p.z)<.01&&hypot(p.x,p.z)<100)ripple(p)
 }
}
function lookUp(){
 if(grabbing){if(!grabbing.moved)grabbing.o.click();else afterRelocation(grabbing.o);grabbing=null;renderer.shadowMap.needsUpdate=true}
}
function updateReticle(){
 if(!lockedLook)return
 if((!walking&&!miya.active)||route||busyView()||meal){aiming(false);return}
 if(grabbing?.moved)drop(grabbing.o,innerWidth/2,innerHeight/2)
 let stamp=performance.now();if(stamp<reticleTick)return
 reticleTick=stamp+66
 let o=grabbing?.o||centerPick(),t=$('tip')
 if(miya.active&&o===miyaTarget)o=null
 t.style.display=o?'block':'none'
 t.style.left='50%';t.style.top='calc(50% + 55px)'
 if(o)t.textContent=o.name
 $('crosshair').classList.toggle('interact',!!o&&!miya.active)
}
function setupPlay(){
 tool('fpsMode','鼠标环顾 (G)','<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1"/><path d="M2 12h5m10 0h5M12 2v5m0 10v5"/>',firstPerson)
 $('tools').prepend($('fpsMode'))
 $('fpsMode').hidden=true
 addEventListener('blur',()=>{if(lockedLook)aiming(false)})
}
function footInput(dt,water,y){
 if(water){
  resetMotion();lift=clamp(lift+y,ground(eyes.x,eyes.z)-1.036,.095)
  return
 }
 const duck=keys.has('ControlLeft')||keys.has('ControlRight')
 let was=crouch
 crouch=mix(crouch,duck?.596:0,1-exp(-16*dt))
 let altitude=max(0,lift+was)
 if(jumpTime>0&&altitude<.02&&!duck&&velocityY<=0){
  velocityY=4.84;jumpTime=0
  if(audioOn)footSound(inside(eyes.x,eyes.z)!==0,standing<2.1)
 }
 jumpTime=max(0,jumpTime-dt)
 let top=inside(eyes.x,eyes.z)?.425:1.06
 if(altitude>0||velocityY>0){
  altitude+=velocityY*dt-8.3*dt*dt;velocityY-=16.6*dt
  if(altitude>top){altitude=top;velocityY=min(velocityY,0)}
  if(altitude<=0){if(velocityY< -2.6&&audioOn)footSound(inside(eyes.x,eyes.z)!==0,standing<2.1);velocityY=0;altitude=0}
 }
 lift=altitude-crouch
}

