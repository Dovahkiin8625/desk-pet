const produceKeys=['tomato','greens','pumpkin']
const foodLabels={fish:'鲜鱼',tomato:'番茄',greens:'卷心菜',pumpkin:'南瓜'}
const dishes=[
 ['海盐鲜鱼汤',{fish:1},0xffdca0],['番茄烩鱼',{tomato:1,fish:1},0xf07537],
 ['南瓜浓汤',{pumpkin:1},0xffad26],['田园蔬菜煲',{tomato:1,greens:1},0xd99a3b],
 ['南湾渔夫锅',{fish:2,greens:1,pumpkin:1},0xecad4f]
]
const pantryKey='qifeng.island.pantry.1'
const pantry={fish:0,tomato:0,pumpkin:0,greens:0,species:[0,0,0],recipes:dishes.map(()=>0)}
let keepFood=true
try{
 let saved=JSON.parse(localStorage.getItem(pantryKey)||'{}')
 function count(n){return Number.isSafeInteger(n)?clamp(n,0,99999):0}
 for(let k in pantry)pantry[k]=Array.isArray(pantry[k])?pantry[k].map((_,i)=>count(saved?.[k]?.[i])):count(saved?.[k])
}catch{keepFood=false}
function savePantry(){
 try{localStorage.setItem(pantryKey,JSON.stringify(pantry));keepFood=true}catch{keepFood=false}
}
let broth=new T.Group();room.add(broth)
broth.position.set(-9.657,F+1.238,-3.398);broth.visible=false
const recipeModels=[],foamBits=[]
for(let j=0;j<dishes.length;j++){
 const [,need,color]=dishes[j]
 cyl(0,0,0,.247,.009,color,.248,40,12)
 ring(0,.009,0,.24,.007,0xffe49b,12,40)
 for(let k=0;k<17;k++){
  let t=k*2.39,r=.045+sqrt(k/17)*.162,X=cos(t)*r,Z=sin(t)*r
  if(need.fish&&k%3===0){
   box(X,.026,Z,.096,.044,.061,0xffefc9,27,t)
   box(X,.05,Z,.088,.007,.054,0xffa16b,27,t)
   for(let i=-1;i<2;i++)box(X+cos(t)*i*.022,.054,Z-sin(t)*i*.022,.003,.003,.053,0xfff3cb,27,t)
  }else if(need.pumpkin&&k%2===0)box(X,.019,Z,.053,.047,.049,0xff9226,12,t)
  else if(need.tomato&&k%3)ell(X,.013,Z,.038,.03,.032,0xec4021,12,t,10)
  else ell(X,.026,Z,.041,.008,.016,need.greens?0x79b944:0x649f43,12,t,9)
  if(k%2===0)ring(X-.014,.038,Z+.016,.016,.004,0xc4df81,12,10)
 }
 const dish=finish(broth,false);dish.visible=false;recipeModels.push(dish)
}
for(let j=0;j<23;j++){
 ell(0,0,0,.01,.009,.01,0xffefc9,12,0,7)
 foamBits.push(finish(broth,false))
}
rod([0,.031,0],[.18,.47,.116],.013,0xd89851,.022,9)
ell(0,.027,0,.042,.061,.031,0xc7853c,3,.3,13)
let ladle=finish(broth,false)
hit('汤锅 · 打开食谱',-9.641,F+1.173,-3.38,.795,.514,.791,openKitchen)
function canCook(i){return Object.entries(dishes[i][1]).every(([k,n])=>pantry[k]>=n)}
function openKitchen(){
 switchPlace(5);activityStart()
 eyes.set(-8.342,0,-2.831);yaw=1.14;pitch=.327;pristine=false
 camera.fov=camera.aspect<1?74:53;camera.updateProjectionMatrix();aim()
 meal={phase:'pick',time:0,id:-1,turns:0,original:U.torch.value}
 activityBar()
}
function beginMeal(i){
 if(!meal||meal.phase!=='pick'||!canCook(i))return
 Object.assign(meal,{phase:'boil',time:0,id:i,turns:0})
 recipeModels.forEach((b,j)=>b.visible=i===j)
 broth.visible=true;potLid.visible=false;U.torch.value=1
 chime(392);activityBar()
}
function leaveKitchen(){
 if(meal)U.torch.value=meal.original
 meal=null;potLid.visible=true;broth.visible=false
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
  let progress=clamp((m.time+m.turns*.88)/6.2)
  if(hot){
   $('stewMeter').style.transform='scaleX('+progress+')'
   if(progress===1){
    for(let [k,n] of Object.entries(dishes[m.id][1]))pantry[k]-=n
    pantry.recipes[m.id]++;savePantry();memory('做了'+dishes[m.id][0])
    m.phase='served';chime(659);chime(987);activityBar()
   }
  }
 }
 let near=show?smooth(0,1,m.time):0
 let side=camera.aspect<1?0:.223
 setCam(-8.19-.603*near,F+1.921+.214*near,-2.46-.535*near,-9.57,F+1.251+(camera.aspect<1?-.139:.021),-3.355+side*(show?0:1))
}
function stir(){
 if(!meal||meal.phase!=='boil'||meal.time-(meal.lastStir||-.5)<.395||meal.turns>=3)return
 meal.lastStir=meal.time;meal.turns++;chime(440+meal.turns*55,.35)
 if($('stirPot'))$('stirPot').textContent=meal.turns<3?'搅拌加速 · '+meal.turns+'/3':'等待出锅'
}

