// First-person play uses relative mouse motion. Esc leaves the player in place.
let velocityY=0,jumpTime=0,crouch=0,strideAngle=0,walkBob=0,lockedLook=false,grabbing=null,reticleTick=0,locking=false
function resetMotion(){velocityY=jumpTime=crouch=walkBob=0}
// 自己主动放的锁，和浏览器抢走的锁，要分开算。
let lockOut=false,lockAttempt=0,pendingLook=0,lockTimer=0
const lockHeld=()=>document.pointerLockElement===canvas
function clearLockTimer(){clearTimeout(lockTimer);lockTimer=0}
// 动作模式（不是飞行、录制、摆放、对焦）里丢了鼠标锁，界面就得回来。
function lockNeedsUI(){
 return actionMode()&&!busyView()&&!meal&&!route&&!record&&!placing&&!focusPick
}
function releaseLock(){
 if(!lockHeld())return
 lockOut=true
 document.exitPointerLock()
}
function aiming(flag){
 lockedLook=flag;grabbing=null;clearPointer()
 document.body.classList.toggle('fps',flag)
 if(!flag)releaseLock()
 if(flag)toast('鼠标环顾 · 左键互动 · 右键圆盘 · Esc 交还鼠标')
}
// 请求失败（浏览器拒锁、手势过期等）：不能再留着“界面藏了、鼠标还在”的半截状态。
function failLook(id){
 if(!id||id!==pendingLook)return
 pendingLook=0;locking=false;clearLockTimer()
 if(lockedLook)aiming(false)
 if(lockNeedsUI())cleanUI(false)
}
function lookLocked(){
 pendingLook=0;locking=false;clearLockTimer();lockOut=false
 // 圆盘自己抓的指针先留着，别急着退。
 if(wheelOpen())return
 if((!walking&&!miya.active)||!lockedLook){releaseLock();return}
 // 锁上了才真正进动作模式：界面藏起来、鼠标交给视角，两边同时发生。
 if(!actionMode())cleanUI(true)
}
function lookLost(){
 pendingLook=0;locking=false;clearLockTimer()
 // 是我们自己放的锁：动作模式还在，界面别动。
 if(lockOut){lockOut=false;return}
 // 浏览器抢走的锁（按 Esc、切程序）：鼠标和界面一起收回来。
 if(lockedLook){const wasMiya=miya.active;aiming(false);if(wasMiya)miya.escLook=performance.now()+350}
 if(lockNeedsUI()){closeMenu();cleanUI(false)}
}
function startLook(){
 // 指针锁偶尔会被浏览器拒掉（刚退出过锁、手势过期）：看真实状态，没锁上就再要一次。
 if(lockedLook&&lockHeld())return true
 if(locking||(!walking&&!miya.active)||route||busyView()||meal||miya.fitting||placing||record)return false
 closeMenu();setStudio(false);canvas.focus();aiming(true)
 const id=++lockAttempt
 pendingLook=id;locking=true;clearLockTimer()
 // 有些环境不抛错误事件也不 reject，留一个兜底计时，失败就把界面还回来。
 lockTimer=setTimeout(()=>failLook(id),1200)
 try{
  const ask=canvas.requestPointerLock?.()
  ask?.catch?.(()=>failLook(id))
 }catch{failLook(id)}
 return true
}
// 面板关掉以后，把鼠标重新收回来：动作模式里手一直该在视角上。
let resumeTimer=null
function resumeLook(){
 clearTimeout(resumeTimer)
 resumeTimer=setTimeout(()=>{
  if(!actionMode()||lockedLook||locking||record||busyView()||meal||route)return
  if(menuPanel||systemIsOpen())return
  if(!(navigator.userActivation?.isActive))return
  if(!walking&&!miya.active)return
  startLook()
 },40)
}
function firstPerson(){
 if(lockedLook){aiming(false);return}
 startLook()
}
// G 键：小岛全景和第一人称来回切。
function toggleView(){
 if(walking){switchPlace(0);return}
 switchPlace(1)
 if(matchMedia('(pointer:fine)').matches)startLook()
}
document.addEventListener('pointerlockchange',()=>{
 if(lockHeld())lookLocked()
 else lookLost()
})
document.addEventListener('pointerlockerror',()=>{
 // 圆盘的指针锁失败只影响圆盘本身；视角请求失败要同步把界面还回来。
 if(pendingLook)failLook(pendingLook)
})
function lookMove(e){
 if(!lockedLook||route||e.pointerType==='touch')return
 // 圆盘开着的时候视角不动，鼠标只用来挑格子。
 if(wheelOpen())return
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
 let cx=innerWidth/2,cy=innerHeight/2,o=centerPick()
 // 准星对着 Miya：头和身子给不同的反应，双击能叫她说话。
 if(o===miyaTarget){
  let hit=miyaHit(cx,cy,true)
  if(hit)miyaTapAt(cx,cy,hit)
  return
 }
 if(o?.move)grabbing={o,moved:false}
 else if(o)o.click()
 else if(!submerged){
  let p=cast(cx,cy).intersectPlane(new T.Plane(V(0,1,0),0),V())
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
 // Miya 一直在画面中间，老挡着提示；改成用准星的高亮说话。
 let onMiya=o===miyaTarget
 t.style.display=o&&!onMiya?'block':'none'
 t.style.left='50%';t.style.top='calc(50% + 55px)'
 if(o&&!onMiya)t.textContent=o.name
 $('crosshair').classList.toggle('interact',!!o)
}
function setupPlay(){
 addEventListener('blur',()=>{
  if(lockedLook)aiming(false)
  // 切走程序时鼠标锁会掉：动作模式也一起结束，别留一个没有鼠标的隐藏界面。
  if(lockNeedsUI())cleanUI(false)
 })
 // 切到别的程序再回来，指针锁会掉；动作模式里把它接回来，右键才照常。
 addEventListener('focus',()=>{
  if(!actionMode()||lockedLook||record||busyView()||meal||route)return
  setTimeout(()=>{if(actionMode()&&!lockedLook&&document.hasFocus())startLook()},160)
 })
}
function footInput(dt,water,y){
 if(water){
  resetMotion();lift=clamp(lift+y,ground(eyes.x,eyes.z)-1.036,.095)
  return
 }
 const duck=isDown('crouch')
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

