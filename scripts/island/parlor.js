// Furniture shared by all three room styles. Artwork and inventory stay
// in the host window. The scene only knows where the devices are.
function hostActivity(detail){
 // 背包、成就、日记、衣橱等都在外层窗口，要用鼠标：隐藏界面时也先叫回来。
 cleanUI(false)
 clearPointer();keys.clear();closeMenu()
 parent.dispatchEvent(new CustomEvent('island-activity',{detail}))
}
const parlor={playing:false,disc:null}
{
 const player=new T.Group(),x=-6.39,z=-1.52,gold=0xf5c66d
 player.position.set(x,F,z);player.rotation.y=2.25;room.add(player)
 for(let s of [-1,1])for(let k of [-1,1]){
  cyl(s*.375,0,k*.23,.035,.56,0x7b4928,.049)
  cyl(s*.375,.024,k*.23,.038,.04,brass)
 }
 box(0,.195,0,.87,.05,.556,oak)
 for(let j=0;j<15;j++){
  const a=-.327+j*.036
  box(a,.357,0,.033,.274,.325,[0xb25742,jade,0xe3c779,0xebe2c4,0x325361][j%5],12)
  box(a,.432,.164,.019,.031,.005,porcelain)
 }
 box(0,.52,0,.994,.068,.665,0xae703f)
 box(0,.636,0,.891,.171,.557,jade,12)
 for(let y of [.568,.711]){
  box(0,y,0,.93,.032,.598,0x864722)
  box(0,y+.016,0,.916,.008,.579,gold,13)
 }
 for(let i=-7;i<=7;i++)box(i*.033,.64,.281,.012,.082,.009,0x18373b,12)
 for(let s of [-1,1])rod([s*.333,.644,.272],[s*.333,.644,.314],.051,gold,.038,24,13)
 // Swept, fluted brass bell with a rolled lip.
 strand([[.336,.735,-.196],[.33,1.033,-.224],[.267,1.202,-.25],[.112,1.24,-.215]],.039,brass,13,20,10)
 function bellPoint(u,v){
  const a=u*TAU,r=(.042+.246*v**2.55)*(1+.043*cos(a*12)*v)
  return [.112-.286*v+r*(.55*cos(a)+.26*sin(a)),1.24+.148*v+r*.95*sin(a),-.215+.204*v+r*(.835*cos(a)-.162*sin(a))]
 }
 gridMesh(96,24,bellPoint,(u,v)=>shade(0xeeb353,(.24+.88*v)*(.91+.16*cos(u*TAU*12))),13)
 strand(Array.from({length:97},(_,i)=>bellPoint(i/96,1)),.012,gold,13,96)
 for(let i=0;i<12;i++)strand(Array.from({length:9},(_,j)=>bellPoint(i/12,j/8)),.004,0xe8b05e)
 cyl(.222,.734,-.138,.05,.057,bronze)
 strand([[.222,.789,-.138],[.239,.8,.071],[.181,.79,.149],[.071,.784,.146]],.013,gold)
 box(.084,.772,.144,.064,.034,.044,jade,12)
 finish(player)
 cyl(0,0,0,.246,.017,0x232326,.246,64,12)
 for(let i=0;i<9;i++)ring(0,.017,0,.106+.015*i,.0018,0x4a4642,12,56)
 cyl(0,.017,0,.091,.003,0xde6439,.091,40,12)
 cyl(.045,.02,0,.016,.002,porcelain)
 cyl(0,.02,0,.011,.014,gold)
 parlor.disc=finish(player,false);parlor.disc.position.set(-.116,.735,0)
 block(x,z,.89,.84,F+.81)
 hit('海风唱片机 · 选一首歌',x,F+.92,z,1.04,1.66,1.04,()=>hostActivity('music')).host=true
}
{
 const x=8.53,z=15.22,y=ground(x,z),red=0xc9412b
 const post=new T.Group()
 post.position.set(x,y,z);post.rotation.y=3.56;island.add(post)
 cyl(0,-.18,0,.092,1.18,cedar)
 cyl(0,.067,0,.132,.18,bronze)
 box(0,.93,0,.61,.091,.51,oak)
 box(0,1.232,0,.56,.54,.435,red,12)
 gridMesh(28,1,(u,v)=>[.312*cos(u*PI),1.5+.19*sin(u*PI),.25-.5*v],red,12)
 for(let s of [-1,1]){
  gridMesh(28,2,(u,v)=>[v*.31*cos(u*PI),1.5+.187*v*sin(u*PI),s*.247],0xd45035,12)
  box(0,1.393,.22*s,.413,.065,.014,0x452926)
  box(0,1.439,.242*s,.465,.029,.077,brass,13)
  box(0,1.184,.22*s,.248,.15,.013,porcelain,12)
  for(let k of [-1,1])rod([0,1.177,.231*s],[.12*k,1.25,.231*s],.006,red)
 }
 cyl(.311,1.29,0,.017,.48,brass)
 box(.414,1.715,0,.192,.125,.022,0xffc452,12)
 finish(post);block(x,z,.56,.48,y+1.6)
 hit('南湾邮局 · 和 Miya 去旅行',x,y+1.18,z,.76,1.24,.71,()=>hostActivity('travel')).host=true
}
function visitPlayer(){
 switchPlace(2)
 eyes.set(-4.37,0,-3.15);standing=walkFloor(eyes.x,eyes.z)
 yaw=2.24;pitch=.295;pristine=false;camera.fov=55;camera.updateProjectionMatrix();aim()
}
// Standing spot in front of the turntable, clear of its cabinet and visible
// in the visitPlayer view from the room side.
const recordDanceSpot={x:-5.6,z:-1.25}


// Both props are shared by all room styles. Local +Z faces into the room.
{
 const bag=new T.Group(),x=-.46,z=-6.085,canvasGreen=0x27776b,trim=0x104f4a,hide=0xab5431,edge=0x763923,gold=0xf0b75f
 bag.position.set(x,F+.78,z);bag.rotation.y=-.19;room.add(bag)
 const seam=(pts,c=0xe4bd82,r=.003)=>strand(pts,r,c,11,16)
 for(const s of [-1,1]){
  const a=.133*s
  seam([[a,.41,-.075],[a,.404,-.166],[a*1.09,.27,-.195],[a*1.19,.081,-.159],[a,.08,-.074]],hide,.022)
  bolster(.218*s,.12,-.003,.092,.219,.168,trim)
  box(.22*s,.188,-.003,.092,.021,.153,hide,11)
 }
 // A soft canvas pack with a leather base, rolled flap, piping and brass buckles.
 bolster(0,.224,0,.461,.427,.241,canvasGreen)
 bolster(0,.047,.009,.467,.089,.257,hide)
 bolster(0,.162,.116,.337,.189,.108,trim)
 bolster(0,.172,.145,.324,.154,.067,0x3d9380)
 seam([[-.151,.22,.174],[-.08,.236,.18],[.07,.236,.18],[.151,.22,.174]],gold)
 box(.078,.215,.19,.017,.048,.009,gold,13,.13)
 function flap(u,v){
  const a=(u-.5)*.468
  const t=v*PI*.54
  return [a,.321+.193*cos(t)+.034*v*(a/.23)**2,-.056+.21*sin(t)-.018*(a/.23)**4]
 }
 gridMesh(30,20,flap,0xc57040,11)
 for(const t of [.945,1])seam(Array.from({length:21},(_,j)=>flap(j/20,t)),t===1?edge:0xffdf9d,t===1?.006:.002)
 seam([[-.074,.482,-.049],[-.052,.566,-.04],[.052,.566,-.04],[.074,.482,-.049]],edge,.015)
 for(const s of [-1,1]){
  const a=s*.145
  const strap=Array.from({length:9},(_,i)=>flap(.5+a/.468,i/8))
  seam([...strap,[a,.262,.161]],hide,.019)
  box(a,.276,.178,.043,.114,.018,hide,11)
  for(const t of [-1,1]){
   box(a+t*.026,.32,.18,.007,.056,.009,gold,13)
   box(a,.32+t*.025,.18,.056,.007,.009,gold,13)
  }
  ell(a,.251,.188,.007,.007,.004,gold,13)
 }
 // Sailboat patch and a tiny daisy charm.
 box(0,.391,.15,.097,.076,.008,porcelain,11)
 B.tri([-.031,.38,.155],[0,.422,.155],[0,.38,.155],trim,11)
 B.tri([.005,.38,.155],[.005,.417,.155],[.034,.38,.155],hide,11)
 box(0,.373,.155,.067,.008,.003,trim,11)
 for(let j=0;j<7;j++)ell(-.082+.024*cos(j*TAU/7),.155+.024*sin(j*TAU/7),.181,.014,.014,.007,porcelain,11,0,8)
 ell(-.082,.155,.187,.016,.016,.009,gold,13)
 finish(bag)
 ell(0,.003,.011,.243,.007,.134,0x623d26,11)
 block(x,z,.48,.31,F+1.28)
 hit('旅行背包 · 查看随身收藏',x,F+1.059,z,.55,.58,.407,()=>hostActivity('backpack')).host=true
}
// Where Miya stands to try outfits on, and the boom angle that keeps the
// armoire in frame behind her. The explorer exits the fitting view beside it.
const wardrobeFit={place:4,x:1.7,z:-3.213,angle:-1.25,viewX:1.48,viewZ:-2.35,viewYaw:-1.057,viewPitch:.12}
{
 const closet=new T.Group(),x=3.009,z=-3.213
 closet.position.set(x,F,z);closet.rotation.y=-PI/2;room.add(closet)
 const wood=0xd49c66,light=0xeabb87,dark=0x865431,gold=0xe2b264
 // Open oak armoire with a hanging rail, inset drawers and folded linens.
 for(const s of [-1,1]){
  for(const t of [-1,1])cyl(s*.395,0,t*.216,.039,.15,dark,.05)
  box(.464*s,1.11,0,.059,1.98,.566,wood)
  box(.464*s,1.11,.283,.04,1.936,.013,light)
 }
 box(0,1.122,-.267,.93,1.95,.036,dark)
 for(let i=0;i<9;i++)box((i-4)*.098,1.143,-.243,.095,1.91,.018,shade(0xb98253,.89+.095*cos(i*4)))
 for(const y of [.125,.592,1.792,2.09]){
  const lip=y===.125||y===2.09
  box(0,y,0,lip?1.022:.94,lip?.075:.044,lip?.607:.562,lip?wood:light)
 }
 box(0,2.15,0,1.046,.052,.618,light)
 box(0,.363,0,.913,.42,.504,dark)
 for(const y of [.262,.468]){
  box(0,y,.249,.847,.192,.069,light)
  box(0,y,.286,.799,.143,.012,wood)
  for(const s of [-1,1]){
   rod([s*.241,y,.288],[s*.241,y,.321],.021,bronze)
   ell(s*.241,y,.323,.032,.032,.023,gold,13)
  }
 }
 rod([-.44,1.704,.018],[.44,1.704,.018],.017,gold,.017,16,13)
 for(let j=0;j<6;j++){
  const a=(j-2.5)*.134
  const c=[0x497b76,0xf6e2b2,0xd48067,0xf5ecda,0x6794af,0x424f69][j]
  const h=[.694,.831,.77,.67,.844,.716][j]
  strand([[a,1.585,0],[a,1.666,0],[a,1.717,-.013],[a,1.734,.036],[a,1.68,.064]],.007,gold,13)
  strand([[a,1.513,-.19],[a,1.621,0],[a,1.513,.19]],.014,light,3)
  // Cross-sections widen from the collar to the shoulders and flare at the hem.
  function fold(u,v){
   const b=u*TAU,f=sin(b*5+j*.8+v)*.006
   const r=.063+.121*smooth(0,.13,v)+.029*v
   return [a+(.049+f)*cos(b)+.009*sin(5*v+j),1.605-h*v+.008*sin(5*b+j)*v,.03-(r+f)*sin(b)]
  }
  gridMesh(28,17,fold,(u,v)=>shade(c,.94+.11*sin(10*PI*u+j*.8+v)),11,true)
  for(const v of [.018,.95])strand(Array.from({length:29},(_,k)=>fold(k/28,v)),.005,shade(c,.78),11,28,4)
  strand([[a,1.534,.14],[a+.016,1.42,.197],[a+.015,1.16,.211],[a,1.087,.22]],.043,c,11,12,8)
  ell(a,1.09,.221,.048,.024,.047,shade(c,.86),11,0,10)
 }
 for(let s of [-1,1])for(let j=0;j<2;j++){
  bolster(s*.208,1.87+.112*j,.015,.38,.109,.418,[0x51968e,0xffeacc,0xd58065,0xfac177][j+(s>0?2:0)])
 }
 box(0,.688,.02,.78,.142,.417,0xc49364,11)
 for(let j=0;j<4;j++)box(0,.632+j*.037,.235,.788,.014,.017,light)
 box(0,.692,.249,.103,.043,.014,dark)
 finish(closet)

 block(x,z,.603,.995,F+2.17)
 hit('卧室衣橱 · 试穿与换装',x,F+1.086,z,.672,2.17,1.013,()=>hostActivity('wardrobe')).host=true
}
