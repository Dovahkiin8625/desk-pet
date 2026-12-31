// 右键弹出的圆盘：动作游戏那套操作。
//
// 圆盘挂在 body 上，隐藏界面（动作模式）的时候照样弹得出来。
// 打开的时候视角停住，鼠标只负责挑：转到哪个格子，松开右键就执行；
// 底下还有一个「关闭」，中间那个叉不用了。
const objectIcons={
 act:'<svg viewBox="0 0 24 24"><path d="M9.2 11.4V6.2a1.4 1.4 0 0 1 2.8 0v5"/><path d="M12 10.7a1.4 1.4 0 0 1 2.8 0v.7"/><path d="M14.8 11a1.4 1.4 0 0 1 2.8 0v5a5 5 0 0 1-5 5h-1.4a4 4 0 0 1-3.2-1.6l-2.4-3.2a1.5 1.5 0 0 1 2.3-1.9l1.8 1.9"/></svg>',
 rotate:'<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.2 3.4V8h-4.6"/></svg>',
 store:'<svg viewBox="0 0 24 24"><path d="M4 13.4h16V20H4z"/><path d="M12 3.2v7.4"/><path d="m8.4 7.2 3.6 3.4 3.6-3.4"/></svg>',
 home:'<svg viewBox="0 0 24 24"><path d="M3.4 11 12 4l8.6 7"/><path d="M6.2 9.6V20h11.6V9.6"/><path d="M9.8 20v-5.2h4.4V20"/></svg>'
}
const wheelCloseIcon='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
// 动作项均分在正上方，关闭项落在正下方：最下面那个永远在同一个位置。
function wheelAngles(n){
 if(n<=1)return [0]
 const span=min(280,n*56),step=span/(n-1)
 return Array.from({length:n},(_,i)=>-span*.5+step*i)
}
function wheelMarkup(items){
 const angles=wheelAngles(items.length)
 const body=items.map((it,i)=>'<button class="wheelItem" data-wheel="'+it.key+'" style="--a:'+angles[i].toFixed(1)+'deg;--i:'+i+'" title="'+it.label+'" aria-label="'+it.label+'">'+it.icon+'<span>'+it.label+'</span></button>').join('')
 return body+'<button class="wheelItem wheelClose" data-wheel="close" style="--a:180deg;--i:'+items.length+'" title="关闭" aria-label="关闭圆盘">'+wheelCloseIcon+'<span>关闭</span></button>'
}
// 岛上的物品各有各的事：能转的能收的分开写。
function objectWheelItems(o){
 if(o.collectible)return[
  {key:'rotate',label:'旋转',icon:objectIcons.rotate,run:()=>o.click()},
  {key:'store',label:'收起',icon:objectIcons.store,run:()=>{if(storeObject(o))toast('已收回收藏')}}]
 if(o.move)return[
  {key:'rotate',label:'旋转',icon:objectIcons.rotate,run:()=>o.click()},
  {key:'home',label:'归位',icon:objectIcons.home,run:()=>homeObject(o)}]
 return[{key:'act',label:'互动',icon:objectIcons.act,run:()=>o.click()}]
}
const wheelNodes={}
let wheelState=null
function wheelNode(id){
 if(!wheelNodes[id]){
  const node=document.createElement('div')
  node.id=id;node.className='menu';node.setAttribute('aria-label','圆盘菜单')
  document.body.append(node)
  wheelNodes[id]=node
 }
 return wheelNodes[id]
}
function wheelOpen(){return !!wheelState}
// 圆盘开着的时候要占住鼠标，免得指针滑出窗口；松开右键再还回去。
function wheelGrab(){
 const s=wheelState
 if(!s||s.hadLock)return
 s.grabbed=true
 try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
}
function wheelRelease(s){
 if(!s||!s.grabbed)return
 releaseLock()
}
function runWheelItem(item){
 if(!item)return
 // 打开面板的时候先把鼠标还回去，面板才点得动。
 if(item.panel&&lockedLook)aiming(false)
 item.run&&item.run()
}
function openWheel(id,x,y,items,grab=true){
 if(!items||!items.length)return
 const node=wheelNode(id)
 node.innerHTML=wheelMarkup(items)
 const cx=clamp(x,104,innerWidth-104),cy=clamp(y,104,innerHeight-104)
 node.style.left=cx+'px';node.style.top=cy+'px'
 node.classList.add('shown')
 const hadLock=document.pointerLockElement===canvas
 // 没锁着的时候，鼠标停在按下处；圆盘被挤到边上时，这个偏移要留着，
 // 等指针锁接上以后，位移才是从圆盘中心算起。
 wheelState={id,node,items,angles:[...wheelAngles(items.length),180],index:-1,
  vx:hadLock?0:x-cx,vy:hadLock?0:y-cy,mx:0,my:0,cx,cy,hadLock,grabbed:false}
 node.querySelectorAll('[data-wheel]').forEach(button=>{
  button.onclick=()=>{
   const key=button.dataset.wheel
   const item=key==='close'?null:items.find(i=>i.key===key)
   wheelClose();canvas.focus()
   if(item)runWheelItem(item)
  }
 })
 if(grab)wheelGrab()
}
function wheelClose(){
 const s=wheelState
 if(!s)return
 wheelState=null
 s.node.classList.remove('shown')
 wheelRelease(s)
}
function wheelSelect(index){
 const s=wheelState
 if(!s||s.index===index)return
 s.index=index
 s.node.querySelectorAll('[data-wheel]').forEach((b,i)=>b.classList.toggle('chosen',i===index))
}
// 屏幕方向角：正上方是 0，往右顺时针数。
function wheelAngle(dx,dy){return Math.atan2(dx,-dy)*180/PI}
function wheelIndexAt(angle){
 const s=wheelState
 if(!s)return -1
 let best=-1,dist=1e9
 s.angles.forEach((a,i)=>{
  const d=abs(((angle-a+540)%360)-180)
  if(d<dist){dist=d;best=i}
 })
 return best
}
// 鼠标落在哪个方向，就选中哪一格；锁着指针的时候用位移累加。
function wheelAim(e){
 const s=wheelState
 if(!s)return
 if(document.pointerLockElement===canvas){
  s.mx+=e.movementX||0;s.my+=e.movementY||0
  s.vx+=e.movementX||0;s.vy+=e.movementY||0
  if(hypot(s.mx,s.my)<14){wheelSelect(-1);return}
  wheelSelect(wheelIndexAt(wheelAngle(s.vx,s.vy)))
  return
 }
 const dx=e.clientX-s.cx,dy=e.clientY-s.cy
 if(hypot(dx,dy)<20){wheelSelect(-1);return}
 wheelSelect(wheelIndexAt(wheelAngle(dx,dy)))
}
// 松开右键：选中哪一格就做哪件事，没选中就关掉。
function wheelConfirm(){
 const s=wheelState
 if(!s)return
 const item=s.index<0?null:(s.index<s.items.length?s.items[s.index]:null)
 wheelClose()
 if(item)runWheelItem(item)
 else canvas.focus()
}
function openObjectWheel(x,y,o){
 openWheel('oWheel',x,y,objectWheelItems(o))
}
