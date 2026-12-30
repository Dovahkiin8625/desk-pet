// 海风小厨房：挑两到三样食材下锅，做好的菜收进背包。
let broth=new T.Group();room.add(broth)
broth.position.set(-9.657,F+1.238,-3.398);broth.visible=false
cyl(0,0,0,.247,.009,0xffdca0,.248,40,12)
ring(0,.009,0,.24,.007,0xffe49b,12,40)
for(let k=0;k<17;k++){
 let t=k*2.39,r=.045+sqrt(k/17)*.162,X=cos(t)*r,Z=sin(t)*r
 if(k%3===0)box(X,.026,Z,.096,.044,.061,0xffefc9,27,t)
 else if(k%3===1)ell(X,.019,Z,.041,.03,.035,k%2?0xff9226:0xec4021,12,t,10)
 else ell(X,.026,Z,.041,.008,.016,0x79b944,12,t,9)
 if(k%2===0)ring(X-.014,.038,Z+.016,.016,.004,0xc4df81,12,10)
}
finish(broth,false)
const foamBits=[]
for(let j=0;j<23;j++){
 ell(0,0,0,.01,.009,.01,0xffefc9,12,0,7)
 foamBits.push(finish(broth,false))
}
rod([0,.031,0],[.18,.47,.116],.013,0xd89851,.022,9)
ell(0,.027,0,.042,.061,.031,0xc7853c,3,.3,13)
let ladle=finish(broth,false)
// 灶台前面那一小段空位：挑好的食材摆在这儿，出锅的菜也端到这儿。
const counter=new T.Group();room.add(counter)
const counterY=F+.814,slotX=[-9.92,-9.67,-9.42],slotZ=-2.82,faceYaw=1.33
let pantry=null,pantryParts=new Map(),counterTicket=0,dishMesh=null
const counterItems=[]
const partKey=p=>p.uid||p.id
const partLabel=p=>ingredientById(p.id).name+(p.size?'（'+sizeById(p.size).name+'）':'')
const partSize=p=>p.size?{s:.17,m:.2,l:.23}[p.size]:.2
function clearCounter(){counterTicket++;counter.clear();counterItems.length=0;dishMesh=null}
function placeOnCounter(id,slot,size){
  const ticket=counterTicket
  return foodMesh(id).then(mesh=>{
    if(ticket!==counterTicket)return
    mesh.scale.setScalar(size);mesh.position.set(slotX[slot],counterY,slotZ);mesh.rotation.y=faceYaw+slot*.25
    counter.add(mesh);counterItems.push({mesh,slot,size})
  }).catch(()=>{})
}
function showParts(parts){
  clearCounter()
  parts.forEach((p,i)=>placeOnCounter(p.id,i,partSize(p)))
}
hit('汤锅 · 做饭',-9.641,F+1.173,-3.38,.795,.514,.791,openKitchen)
function openKitchen(){
  switchPlace(5);activityStart()
  eyes.set(-8.342,0,-2.831);yaw=1.14;pitch=.327;pristine=false
  camera.fov=camera.aspect<1?74:53;camera.updateProjectionMatrix();aim()
  meal={phase:'pick',time:0,turns:0,parts:[],original:U.torch.value}
  refreshPantry();activityBar()
}
async function refreshPantry(){
  try{pantry=(await parent.pet.growthView())?.food||null}catch{pantry=null}
  if(meal&&meal.phase==='pick')activityBar()
}
function togglePart(part){
  const m=meal
  if(!m||m.phase!=='pick'||!part)return
  const i=m.parts.findIndex(p=>partKey(p)===partKey(part))
  if(i>=0)m.parts.splice(i,1)
  else if(m.parts.length<POT_MAX)m.parts.push(part)
  else{toast('一锅最多放三样');return}
  chime(523,.5)
  showParts(m.parts);activityBar()
}
function beginMeal(){
  const m=meal
  if(!m||m.phase!=='pick'||m.parts.length<POT_MIN)return
  Object.assign(m,{phase:'boil',time:0,turns:0,saving:false})
  broth.visible=true;potLid.visible=false;U.torch.value=1
  chime(392);activityBar()
}
function leaveStove(){
  potLid.visible=true;broth.visible=false
  if(meal)U.torch.value=meal.original
}
function leaveKitchen(){
  leaveStove();meal=null;clearCounter()
}
function backToPicking(m,message){
  toast(message)
  Object.assign(m,{phase:'pick',time:0,turns:0,parts:[],saving:false})
  leaveStove();clearCounter();refreshPantry()
}
function revealDish(m,res){
  const dish=res.dish
  leaveStove();clearCounter()
  const ticket=counterTicket
  Object.assign(m,{phase:'served',dish,shown:0})
  foodMesh(dish.model).then(mesh=>{
    if(ticket!==counterTicket)return
    mesh.scale.setScalar(.001);mesh.position.set(slotX[1],counterY,slotZ);mesh.rotation.y=faceYaw
    counter.add(mesh);dishMesh=mesh
  }).catch(()=>{})
  memory('做了'+dish.name)
  if(res.firstTime)toast('学会了新菜：'+dish.name)
  chime(659);chime(987);refreshPantry();activityBar()
}
function stir(){
  const m=meal
  if(!m||m.phase!=='boil'||m.saving||m.time-(m.lastStir||-.5)<.395||m.turns>=3)return
  m.lastStir=m.time;m.turns++;chime(440+m.turns*55,.35);activityBar()
}
function stewFrame(dt){
 const m=meal,show=m.phase!=='pick'
 m.time+=dt
 if(show){
  let hot=m.phase==='boil'
  ladle.visible=hot
  ladle.position.set(.109*cos(m.time*2.61+m.turns),.017+.015*sin(m.time*7),.109*sin(m.time*2.61+m.turns))
  ladle.rotation.y=-2.61*m.time
  foamBits.forEach((b,j)=>{
   let u=(m.time*(hot?1.51:.61)+j*.762)%1
   b.position.set(.216*sin(1.83*j)*cos(j),.012+u*.081,.195*cos(1.83*j))
   b.scale.setScalar((hot?1.46:.72)*sin(u*PI))
  })
  if(hot){
   let progress=clamp((m.time+m.turns*.88)/6.2),meter=$('stewMeter')
   if(meter)meter.style.transform='scaleX('+progress+')'
   const drop=smooth(0,.9,m.time)
   for(const {mesh,slot,size} of counterItems){
    mesh.position.set(mix(slotX[slot],-9.657,drop),counterY+sin(drop*PI)*.3+drop*(F+1.3-counterY),mix(slotZ,-3.398,drop))
    mesh.scale.setScalar(size*(1-.9*drop))
   }
   if(progress===1&&!m.saving){
    m.saving=true
    parent.pet.growthFoodCook(m.parts).then(res=>{
     if(meal!==m)return
     if(res?.ok)revealDish(m,res)
     else backToPicking(m,res?.reason==='full'?'背包里的菜已经放不下了':res?.reason==='missing'?'食材不够了':'这一锅没做成')
    }).catch(()=>{if(meal===m)backToPicking(m,'这一锅没做成')})
   }
  }else if(dishMesh){
   m.shown+=dt
   const u=min(1,m.shown/.45)
   dishMesh.scale.setScalar(.34*u*(1+.25*sin(u*PI)))
  }
 }
 let near=show?smooth(0,1,m.time):0
 let side=camera.aspect<1?0:.223
 setCam(-8.19-.603*near,F+1.921+.214*near,-2.46-.535*near,-9.57,F+1.251+(camera.aspect<1?-.139:.021),-3.355+side*(show?0:1))
}
// 选菜的那张卡片：食材柜、已选的这一锅、招牌菜提示。
function kitchenCard(act){
  const close=act('quitPlay','×')
  if(!pantry)return '<div class="recipeCard"><header>海风小厨房'+close+'</header><p class="pantryNote">正在打开食材柜…</p></div>'
  const m=meal,picked=new Map(m.parts.map(p=>[partKey(p),p]))
  pantryParts=new Map()
  const chip=(part,label)=>{
    pantryParts.set(partKey(part),part)
    return '<button class="chip'+(picked.has(partKey(part))?' on':'')+'" data-part="'+partKey(part)+'"><img src="/assets/food/icons/'+part.id+'.webp" alt="">'+label+'</button>'
  }
  const sizeRank={l:0,m:1,s:2}
  const fish=[...pantry.fish].sort((a,b)=>INGREDIENTS.findIndex(i=>i.id===a.id)-INGREDIENTS.findIndex(i=>i.id===b.id)||sizeRank[a.size]-sizeRank[b.size])
  const chips=INGREDIENTS.filter(i=>i.kind!=='fish'&&pantry.stock[i.id]>0).map(i=>chip({id:i.id},i.name+' ×'+pantry.stock[i.id])).join('')+
    fish.map(f=>chip(f,ingredientById(f.id).name+'·'+sizeById(f.size).name)).join('')
  const book=recipeBook(pantry).map(r=>r.cooked
    ?'<div class="hint"><b>'+r.name+'</b><small>'+r.parts.join(' + ')+'</small></div>'
    :'<div class="hint"><b>？？？</b><small>'+r.parts[0]+' + ？</small></div>').join('')
  return '<div class="recipeCard"><header>海风小厨房'+close+'</header>'+
    '<div class="potLine">锅里 '+m.parts.length+' / '+POT_MAX+(m.parts.length?'：'+m.parts.map(partLabel).join(' + '):'')+'</div>'+
    (chips?'<div class="chips">'+chips+'</div>':'<p class="pantryNote">背包里还没有食材，先去采一些吧。</p>')+
    '<h5>招牌菜</h5><div class="hints">'+book+'</div>'+
    '<div class="playBtns">'+act('goVeg','去菜园')+act('goFish','去海钓')+act('goReef','去赶海')+act('lightFire','下锅',true)+'</div></div>'
}
