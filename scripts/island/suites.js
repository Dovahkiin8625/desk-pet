// The new suites reuse circulation clearances, the cat path, and the contact
// surfaces for all draggable objects. Each suite is a separately batched mesh.
const styles=['海岛木屋','海盐奶油','落日波普'],decorGroups=[],decorSeed=seed
// 木屋装饰按等级解锁：主进程按成长存档给出每套风格的门槛与解锁状态。
let decorRules=[],decorSync=()=>{}
try{decorRules=await (parent.pet?.islandDecor?.()??[])}catch{}
function decorRuleOf(index){return decorRules.find(r=>Number(r.styleIndex)===index)||null}
function decorAllowed(index){const rule=decorRuleOf(index);return !rule||rule.unlocked!==false}
function decorFallback(){const i=styles.findIndex((_,i)=>decorAllowed(i));return i<0?0:i}
// 打开菜单或从背包跳转时重新取一次规则，等级刚升上来的风格不必等重开小岛。
async function refreshDecorRules(){
 try{const next=await (parent.pet?.islandDecor?.()??[]);if(Array.isArray(next))decorRules=next}catch{}
 decorSync()
}
function makeSuite(pop){
 let g=new T.Group();room.add(g);decorGroups.push(g)
 const ivory=0xfff3de,oakLight=0xe4ba87,coal=0x1f2a46,
 frame=pop?coal:oakLight,soft=pop?0x3769cc:0xa2cfc4,warm=pop?0xff682d:0xffbd6c,
 pink=pop?0xf39ec4:0xed9d87,accent=pop?0xffcd32:0x699c87,top=pop?0xf5eae0:0xfff3de
 const cub=(x,y,z,w,h,d,c,r=0)=>box(x,F+y,z,w,h,d,c,27,r)
 const puff=(x,y,z,w,h,d,c)=>bolster(x,F+y,z,w,h,d,c)
 const ball=(x,y,z,w,h,d,c,t=12)=>ell(x,F+y,z,w,h,d,c,t,0,20)
 const leg=(x,y,z,r,h,c,t=12)=>cyl(x,F+y,z,r,h,c,r,20,t)
 function mushroom(x,y,z,s=1){
  leg(x,y,z,.14*s,.038*s,frame)
  if(pop){
   leg(x,y+.032*s,z,.037*s,.42*s,coal,13)
   ball(x,y+.42*s,z,.204*s,.212*s,.204*s,ivory,9)
   ring(x,F+y+.42*s,z,.208*s,.012,coal)
  }else{
   spin(x,F+y,z,[[.17,0],[.133,.063],[.06,.21],[.061,.342],[.178,.345],[.273,.336],[.259,.408],[.18,.493],[.074,.516],[0,.52]].map(([r,h])=>[r*s,h*s]),0xffba64,12,32)
   ball(x,y+.313*s,z,.211*s,.044*s,.211*s,ivory,9)
  }
 }
 function cabinet(x,z,w,h,d,drawers){
  cub(x,h*.5,z,w*.91,h*.961,d*.91,frame)
  cub(x,h-.035,z,w,.07,d,top)
  for(let j=0;j<drawers;j++){
   const v=(h-.139)/drawers
   cub(x,.063+v*(j+.5),z+d*.467,w-.055,v-.018,.049,pop&&j===0?soft:ivory)
   cub(x,.082+v*(j+.5),z+d*.51,.167,.024,.044,frame)
  }
 }
 function artPanel(x,y,z,w,h,side=false,version=0){
  if(!side)cub(x,y,z,w,h,.058,frame)
  else cub(x,y,z,.058,h,w,frame)
  // Layer cut paper motifs in the picture frame, facing the room.
  let mask=(dx,dy,width,height,depth,c,oval=false)=>{
   let X=side?x-depth:x+dx*w,Z=side?z+dx*w:z+depth,W=width*w,D=height*h
   if(oval)ball(X,y+dy*h,Z,side?.004:W,D,side?W:.004,c,27)
   else cub(X,y+dy*h,Z,side?.009:W,D,side?W:.009,c)
  }
  mask(0,0,.922,.934,.03,ivory)
  mask(0,0,.773,.813,.036,version?accent:soft)
  mask(.134,.192,.121,.104,.043,version?pink:warm,true)
  if(pop){
   for(let j=0;j<4;j++)mask(-.272+j*.165,-.117,.086,.223-j*.04,.051,[coal,ivory,warm,accent][j])
   mask(-.193,.177,.089,.074,.051,top,true)
  }else{
   mask(-.118,-.141,.247,.162,.049,0x598987,true)
   mask(.137,-.216,.238,.134,.054,0x96b596,true)
   for(let k=0;k<4;k++)mask(0,-.253-.037*k,.759,.038,.063+k*.001,[0x609491,0xaad3bd,0x8eacaa,ivory][k])
  }
 }
 function rugModern(x,z,w,d){
  if(pop){
   for(let j=0;j<8;j++)for(let k=0;k<10;k++)cub(x+w*((k+.5)/10-.5),.021,z+d*((j+.5)/8-.5),w/10,.031,d/8,(j+k)%2?0xfaf0e4:0x93aff8)
   for(let s of [-1,1])cub(x+w*.5*s,.026,z,.052,.03,d,0x304ab3)
  }else{
   for(let j=0;j<10;j++){
    let a=j*PI/5
    ball(x+.286*w*cos(a),.024,z+.273*d*sin(a),w*.207,.023,d*.196,0xffecd5,11)
   }
   ball(x,.027,z,w*.373,.022,d*.364,0xffe6c8,11)
   for(let i=0;i<3;i++)ball(x,.039+i*.005,z,w*(.292-i*.038),.013,d*(.294-i*.035),[soft,ivory,0xf4cf9b][i],11)
  }
 }
 function bookPile(x,y,z,n){
  for(let j=0;j<n;j++)cub(x,y+.032+.064*j,z,.421,.063,.26,[warm,top,soft,accent,ivory][j%5],.119*cos(j*5))
 }
 function flowerPillow(x,y,z,size){
  for(let j=0;j<8;j++)ball(x+.117*size*cos(j*PI/4),y+.117*size*sin(j*PI/4),z,.088*size,.088*size,.073*size,ivory,11)
  ball(x,y,z+.037,.092*size,.09*size,.08*size,warm,11)
 }
 // Lounge
 rugModern(-4.12,-4.22,3.56,2.93)
 if(!pop){
  puff(-4.086,.341,-5.57,3.05,.494,.994,ivory)
  for(let j=-2;j<=2;j++)puff(-4.09+j*.573,.792,-5.888,.603,.884,.419,0xf5e6d1)
  for(let j of [-1,1]){
   puff(-4.086+j*.642,.55,-5.433,1.28,.241,.748,0xfff8eb)
   puff(-4.086+j*1.39,.552,-5.558,.312,.64,1.021,ivory)
   puff(-4.086+j*.906,.85,-5.569,.559,.536,.281,j>0?soft:pink)
  }
  flowerPillow(-4.61,.857,-5.344,1.15)
  for(let j of [-1,1]){
   let x=-4.26+j*.534
   leg(x,.038,-4.05,.197,.411,oakLight)
   for(let i=0;i<21;i++)leg(x+.195*cos(TAU*i/21),.043,-4.05+.195*sin(TAU*i/21),.022,.369,0xe4ad73)
  }
  puff(-4.26,.456,-4.049,1.946,.086,.925,top)
 }else{
  cub(-4.07,.18,-5.57,2.883,.172,.894,coal)
  for(let j=-2;j<=2;j++){
   puff(-4.083+j*.548,.461,-5.562,.567,.513,.959,soft)
   puff(-4.083+j*.548,.895,-5.862,.567,.645,.382,soft)
  }
  for(let j of [-1,1]){
   puff(-4.084+j*1.377,.561,-5.531,.302,.65,1.018,soft)
   puff(-4.084+j*1.016,.867,-5.544,.471,.504,.335,j>0?warm:accent)
   for(let k=0;k<3;k++)cub(-4.08+j*1.016+.099*(k-1),.872,-5.369,.041,.45,.011,ivory)
   cub(-4.26+j*.712,.249,-4.049,.135,.46,.801,warm)
  }
  cub(-4.26,.467,-4.049,1.92,.086,.902,warm)
  cub(-4.26,.21,-4.049,1.439,.055,.761,warm)
  bookPile(-4.47,.242,-3.941,2)
 }
 let sx=-6.068,sz=-5.087
 leg(sx,0,sz,.281,.681,pop?accent:soft)
 leg(sx,.657,sz,.328,.053,top)
 mushroom(sx,.71,sz,1.1)
 // West media console, turntable and floating display shelves.
 let cx=-6.619
 cub(cx,.379,-5.23,.542,.704,1.933,frame)
 cub(cx,.714,-5.23,.62,.081,1.986,ivory)
 for(let j=0;j<12;j++)cub(cx+.28,.398,-6.081+j*.155,.047,.568,.131,j%2&&pop?pink:soft)
 for(let j=0;j<2;j++){
  cub(cx,1.446+.51*j,-5.23,.551,.054,1.975,frame)
  for(let i=0;i<6;i++)cub(cx+.016,1.604+.51*j,-6.06+i*.082,.26,.301-.039*cos(i*2),.073,[accent,ivory,warm,soft,pink,ivory][i])
  vase(cx+.018,F+1.484+.51*j,-4.57,.39)
 }
 cub(cx,.808,-5.183,.447,.092,.682,pop?warm:oakLight)
 leg(cx,.857,-5.252,.194,.019,coal)
 leg(cx,.878,-5.252,.058,.008,pink)
 rod([cx-.153,F+.922,-4.896],[cx+.121,F+.915,-5.137],.009,0xd5d8de,.011,8,13)
 for(let j=0;j<2;j++)artPanel(-5.98-j*.464,1.687,-6.581,.407,.615,false,j)
 // Low lamps and a sculptural pendant just over the table.
 leg(-4.25,2.21,-4.05,.011,.79,frame)
 if(pop){
  for(let j=0;j<3;j++)ball(-4.25,2.196+j*.11,-4.05,.34-j*.032,.102,.34-j*.032,j===1?ivory:warm,j===1?9:12)
 }else{
  ball(-4.25,2.296,-4.05,.412,.182,.41,0xffedd5,9)
  for(let j=-4;j<=4;j++)ring(-4.25,F+2.296+j*.034,-4.05,.413*sqrt(1-(j*.187)**2),.006,oakLight)
 }
 finish(g)
 // Bedroom with upholstered arch or a ribbed headboard and striped quilt.
 rugModern(1.09,-2.104,3.68,1.944)
 puff(2.085,.224,-1.91,2.147,.321,1.533,frame)
 puff(2.085,.475,-1.91,2.151,.298,1.484,ivory)
 if(pop)for(let k=0;k<8;k++)puff(3.193,.617,-2.619+k*.202,.18,1.136,.221,warm)
 else for(let k=-2;k<=2;k++)puff(3.209,.567,-1.91+k*.326,.21,1.463-k*k*.117,.335,soft)
 for(let s of [-1,1]){
   puff(2.838,.774,-1.91+s*.331,.452,.31,.678,top)
   puff(2.662,.812,-1.91+s*.332,.291,.271,.571,pop?pink:0xfbc484)
 }
 puff(1.794,.666,-1.91,1.637,.247,1.589,pop?0xffb7cf:0xf7f1d6)
 for(let j=0;j<12;j++){
   let x=1.084+j*.129
   if(pop||j<4){
    let c=pop?(j%2?0xe24435:0xffebd9):[soft,ivory,soft,soft][j]
    cub(x,.808,-1.91,pop?.065:.134,.021,1.533,c)
    for(let dir of [-1,1])cub(x,.682,-1.91+dir*.797,pop?.065:.134,.224,.019,c)
   }else for(let k=0;k<3;k++)if(j%2===0)flowerStitch(x,F+.811,-2.39+k*.45)
 }
 function flowerStitch(x,y,z){
  for(let k=0;k<6;k++)ell(x+.047*cos(k*PI/3),y,z+.047*sin(k*PI/3),.043,.006,.026,0xf6b49d,11,-k*PI/3,7)
  ell(x,y+.007,z,.031,.009,.031,0xeb9733,11,0,8)
 }
 cabinet(.395,-1.615,.679,.553,.613,2);mushroom(.414,.553,-1.596,.91)
 cabinet(-.724,-1.546,.821,.772,.593,3)
 artPanel(2.146,1.536,-3.768,.922,1.158)
 artPanel(1.232,1.392,-3.773,.628,.782,false,1)
 artPanel(-1.295,1.374,-1.785,.542,.761,true)
 finish(g)
 // Study. A desktop cinema display, keyboard, speakers and a swivel chair.
 const deskX=1.35
 cub(deskX,.757,-6.144,1.706,.086,.809,top)
 for(let s of [-1,1]){
  cub(deskX+s*.728,.377,-6.144,.083,.753,.672,frame)
  cub(deskX+s*.669,.97,-6.244,.189,.334,.175,frame)
  for(let i=0;i<2;i++)ball(deskX+s*.669,.91+i*.138,-6.151,i?.039:.056,i?.039:.056,.011,coal)
 }
 cabinet(-.464,-6.132,1.208,.78,.716,2)
 cabinet(2.692,-6.373,1.241,1.141,.499,3)
 for(let d=0;d<2;d++){
  let h=1.158+.51*d
  cub(2.69,h+.388,-6.33,1.29,.071,.62,frame)
  for(let s of [-1,1])cub(2.69+s*.61,h+.188,-6.33,.054,.475,.548,frame)
  bookPile(2.495,h+.054,-6.226,4)
  ball(3.009,h+.19,-6.24,.132,.141,.137,d?warm:soft)
 }
 artPanel(3.329,1.613,-5.062,.723,.91,true)
 rugModern(.998,-5.203,3.802,1.624)
 leg(1.61,.087,-5.292,.049,.342,frame)
 for(let k=0;k<5;k++){
   let a=k*1.257,X=1.61+.311*cos(a),Z=-5.292+.311*sin(a)
   rod([1.61,F+.15,-5.292],[X,F+.093,Z],.024,frame,.024,7,13)
   ball(X,.072,Z,.047,.048,.047,coal)
 }
 puff(1.61,.491,-5.292,.618,.177,.571,soft)
 puff(1.61,.794,-5.063,.64,.626,.146,soft)
 finish(g)
 // Galley with terrazzo counter, coffee station and a tall pastel fridge.
 cabinet(-8.233,-4.45,1.428,.81,.763,3)
 cub(-9.677,.779,-3.296,.876,.067,1.308,top)
 for(let k=0;k<5;k++)for(let i=0;i<4;i++)cub(-8.78+.258*k,.938+.207*i,-4.927,.25,.196,.061,(k+i)%2?soft:top)
 cub(-9.571,.883,-4.403,1.09,1.735,.694,frame)
 for(let j=0;j<2;j++){
  puff(-9.574,j?1.454:.596,-4.023,1.086,j?.583:1.119,.184,pop?warm:soft)
  cub(-9.957,j?1.333:1.027,-3.913,.198,.043,.063,ivory)
 }
 for(let i=0;i<3;i++)cub(-9.503+.138*i,1.541-.082*i,-3.921,.128,.113,.014,[accent,ivory,pink][i],.094*i)
 cabinet(-9.539,-1.24,1.01,.746,.741,2)
 cub(-8.231,1.045,-4.662,.676,.427,.329,pop?accent:ivory)
 cub(-8.231,1.266,-4.546,.707,.106,.517,coal)
 cub(-8.231,.852,-4.377,.687,.052,.333,frame)
 for(let s of [-1,1]){
   leg(-8.23+s*.143,1.147,-4.364,.056,.074,coal,13)
   leg(-8.23+s*.143,.882,-4.357,.067,.113,top)
   ball(-8.23+s*.143,1.27,-4.278,.035,.035,.018,s>0?warm:accent)
 }
 finish(g)
 g.children.forEach((m,i)=>m.userData.zone=[2,4,3,5][i])
}
makeSuite(false);makeSuite(true)
seed=decorSeed

function setupThemes(){
 const choices=['胡桃木 · 编织花毯 · 茶席','浅橡木 · 云朵沙发 · 花朵地毯','钴蓝 · 橘红边柜 · 棋盘格']
 const pane=document.createElement('aside');pane.id='decor';pane.className='menu';pane.setAttribute('aria-label','室内风格')
 // 未解锁的风格仍列出来，但禁用并标明所需等级。
 pane.innerHTML='<header>室内风格 <button aria-label="关闭" id="decorClose">×</button></header>'+styles.map((n,i)=>{
  const locked=!decorAllowed(i),need=decorRuleOf(i)?.unlockLevel??0
  return '<button data-suite="'+i+'"'+(locked?' class="locked" disabled aria-disabled="true" title="达到 Lv.'+need+' 后解锁"':'')+'><i></i><span>'+n+'<small>'+(locked?'Lv.'+need+' 解锁':choices[i])+'</small></span></button>'
 }).join('')+'<button id="loungeView">去客厅看全貌</button>'
 $('hud').append(pane)
 const decorButton=document.createElement('button')
 decorButton.className='round';decorButton.id='decorButton';decorButton.title='室内风格'
 decorButton.setAttribute('aria-label','室内风格')
 decorButton.innerHTML='<svg viewBox="0 0 24 24"><path d="M5 11V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M5 19v2m14-2v2M7 15h10v-2a2.5 2.5 0 0 1 5 0v3a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-3a2.5 2.5 0 0 1 5 0Z"/></svg>'
 decorButton.onclick=()=>{
  if(pane.classList.contains('shown')){closeMenu();return}
  if(lockedLook)aiming(false)
  setStudio(false);pane.classList.add('shown')
  $('decorButton').setAttribute('aria-expanded','true')
  void refreshDecorRules()
 }
 decorButton.style.display='none'
 $('hud').append(decorButton)
 const scope=document.createElement('select')
 scope.setAttribute('aria-label','布置范围')
 scope.innerHTML='<option value="">全屋</option>'+[2,3,4,5].map(z=>'<option value="'+z+'">'+names[z]+'</option>').join('')
 pane.querySelector('header').after(scope)
 function currentDecor(){
  const saved=islandPrefs.decor??decorFallback()
  return decorAllowed(saved)?saved:decorFallback()
 }
 scope.onchange=()=>{
   decorate(currentDecor())
   if(scope.value&&!miya.active)switchPlace(+scope.value)
 }
 function decorate(i){
  if(!decorAllowed(i))i=decorFallback()
  const values=[2,3,4,5].map(z=>{const v=islandPrefs['room'+z]??i;return decorAllowed(v)?v:i})
  U.roomSchemes.value.set(...values)
  updateWallPhotos(values)
  oldStyle.forEach(m=>{
    if(!m.userData.zone){
      const p=new T.Box3().setFromObject(m).getCenter(new T.Vector3())
      m.userData.zone=p.x< -7.04?5:p.x< -1.38?2:p.z< -3.9?3:4
    }
    m.visible=values[m.userData.zone-2]===0
  })
  decorGroups.forEach((g,j)=>g.children.forEach(m=>m.visible=values[m.userData.zone-2]===j+1))
  U.scheme.value=i;renderer.shadowMap.needsUpdate=true
  for(let b of pane.querySelectorAll('[data-suite]')){
   const selected=scope.value?values[+scope.value-2]:values.every(v=>v===values[0])?values[0]:-1
   b.setAttribute('aria-pressed',+b.dataset.suite===selected)
   b.classList.toggle('selected',+b.dataset.suite===selected)
  }
 }
 function syncDecorButtons(){
   for(const b of pane.querySelectorAll('[data-suite]')){
     const i=+b.dataset.suite,locked=!decorAllowed(i),need=decorRuleOf(i)?.unlockLevel??0
     b.classList.toggle('locked',locked)
     b.disabled=locked
     if(locked)b.setAttribute('aria-disabled','true');else b.removeAttribute('aria-disabled')
     const small=b.querySelector('small')
     if(small)small.textContent=locked?'Lv.'+need+' 解锁':choices[i]
     b.title=locked?'达到 Lv.'+need+' 后解锁':''
   }
 }
 decorSync=()=>{syncDecorButtons();decorate(currentDecor())}
 for(let b of pane.querySelectorAll('[data-suite]'))b.onclick=()=>{
   const suite=+b.dataset.suite
   // 菜单里锁定按钮已禁用，这里再防一次旧 DOM 或外部触发。
   if(!decorAllowed(suite)){toast('达到 Lv.'+(decorRuleOf(suite)?.unlockLevel??0)+' 后解锁这套风格');return}
   if(scope.value)rememberIsland('room'+scope.value,suite)
   else{
     for(const z of [2,3,4,5])delete islandPrefs['room'+z]
     rememberIsland('decor',suite)
   }
   decorate(currentDecor());chime(587)
   canvas.animate([{opacity:.61},{opacity:1}],{duration:225})
 }
 $('loungeView').onclick=()=>{
  switchPlace(2);pristine=false;eyes.set(-3.04,0,-1.378);yaw=.335;pitch=.248;aim()
 }
 $('decorClose').onclick=closeMenu
 syncDecorButtons()
 decorate(currentDecor())
}

