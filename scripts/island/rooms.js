// Furnishings retain local axes. Move the meshes, contact bounds, drop
// surfaces and interactive hit volumes together when installing a suite.
function installRoom(zone,build,parent=room){
 const start=parent.children.length,stage=targets.length,bs=barriers.length,ss=surfaces.length
 if(B.k.length)throw Error('Pending geometry before '+zone)
 build()
 if(B.k.length)finish(parent)
 if(!zone)return
 let living=zone===2
 let transform=living?new T.Matrix4().makeRotationY(PI/2).setPosition(-.98,0,-2.98):new T.Matrix4().makeScale(-1,1,1).setPosition(-3.56,0,0)
 const moves=new Set(targets.slice(stage).map(t=>t.move))
 for(let m of parent.children.slice(start)){
  if(moves.has(m))m.position.applyMatrix4(transform)
  else m.applyMatrix4(transform)
 }
 for(let t of targets.slice(stage)){
  t.p.applyMatrix4(transform)
  if(living)[t.r.x,t.r.z]=[t.r.z,t.r.x]
 }
 for(let b of [...barriers.slice(bs),...surfaces.slice(ss)]){
  let p=V(b.x,0,b.z).applyMatrix4(transform)
  b.x=p.x;b.z=p.z
  if(living)[b.w,b.d]=[b.d,b.w]
 }
}
function table(x,z,w,d,h=.81,y=floorY){
 for(let a of [-1,1])for(let b of [-1,1]){
  let u=x+a*(w*.5-.119),v=z+b*(d*.5-.13)
  box(u,y+h*.48,v,.13,h,.13,bark)
  box(u,y+.1,v,.158,.173,.158,beam)
 }
 box(x,y+h-.15,z,w-.14,.19,d-.14,cedar)
 for(let i=0;i<6;i++)box(x,y+h-.042,z-d*.5+(i+.5)*d/6,w,.083,d/6-.007,shade(oak,rand(.87,1.09)))
 surface(x,z,y+h,w,d);block(x,z,w,d,y+h)
}
const cup=chinaCup,book=illustratedBook,lamp=turnedLamp
function shelf(x,z,w,kitchen=false){
 block(x,z+.19,w,.72);box(x,floorY+1.16,z,w,2.32,.54,0x54341f)
 for(let a of [-1,1])box(x+a*w*.47,floorY+1.16,z+.28,.117,2.32,.52,cedar)
 for(let i=0;i<4;i++){
  let y=floorY+.19+.54*i
  box(x,y,z+.291,w,.081,.52,oak)
  if(kitchen||i==2){
   for(let u=x-w*.34;u<x+w*.41;u+=.375){
    let c=pick([0xb59366,0x995c35,0xc2af87,0x60817b])
    for(let j=0;j<3;j++){
     let btm=y+.042+j*.084,Z=z+.388+.009*cos(j*11+u)
     spin(u,btm,Z,[[0,0],[.078,0],[.081,.018],[.118,.046],[.149,.101],[.16,.148],[.15,.149],[.137,.105],[.106,.058],[.065,.029],[0,.027]],c,12,20)
     ring(u,btm+.145,Z,.155,.007,0xf5daa3,12,18)
     ring(u,btm+.114,Z,.151,.0045,j===1?0xd09e51:jade,12,18)
    }
   }
  }else{
   for(let u=-w*.414;u<w*.393;){
    let h=rand(.25,.486),t=rand(.051,.136)
    const X=x+u+t*.5,Y=y+.043,z0=z+.502+.022*cos(u*34)
    let cover=pick([0x72462b,0xaa693e,0x995442,0xd0ab6f,0x466461,0x485351,0x87684b])
    box(X,Y+h*.5,z0-.155,t-.013,h-.008,.294,0xe3c8a1,16)
    for(let k of [-1,1])box(X+k*(t/2-.005),Y+h*.5,z0-.153,.006,h,.309,cover,16)
    box(X,Y+h*.5,z0,t-.003,h,.019,cover,16)
    for(let H of [.052,.145,.8,.86])box(X,Y+h*H,z0+.011,t*.945,.006,.004,0xcfad6f,13)
    if(t>.081){
     box(X,Y+h*.61,z0+.012,t*.706,h*.245,.004,0x56342c,16)
     for(let k of [0,1,2])box(X,Y+h*(.551+k*.06),z0+.015,t*(k===1?.33:.494),.005,.003,0xd1ad6e,13)
     ell(X,Y+.105,z0+.011,.015,.023,.004,brass,13,0,8)
    }
    u+=t
   }
  }
 }
}
// All furniture uses the same world coordinates as the veranda and floor.
const F=floorY
function rug(x,z,w,d){
 for(let i=0;i<4;i++)box(x,F+.011+i*.003,z,w-i*.079,.008,d-i*.079,[0xa76439,0xffd696,0x914b27,0xbf8051][i])
}
const cushion=bolster
function floralRug(x,z,w,d){
 box(x,F+.023,z,w,.015,d,0x80573f,11)
 cloth(room,(u,v)=>[x+w*(u-.5),F+.032,z+d*(v-.5)],kelim,1,1)
 for(let s of [-1,1])for(let j=0;j<w*42;j++){
  let X=x-w/2+j/42
  rod([X,F+.022,z+s*d/2],[X+.022*sin(j*29),F+.019,z+s*(d/2+.059+.015*cos(j*5))],.007,0xe2c084,.005,4,11)
 }
}
const oldStyle=[],oldBegin=room.children.length
// The sofa faces the new south entry and veranda.
installRoom(2,()=>{
floralRug(1.29,-3.29,3.45,3.07)
box(2.62,F+.264,-3.099,1.01,.39,2.96,oak)
cushion(2.97,F+.68,-3.099,.298,.92,3.07,0xb97849)
for(let j=-1;j<=1;j++){
 let z=-3.1+j*.905
 cushion(2.48,F+.511,z,.832,.223,.894,0xefd59b)
 cushion(2.839,F+.899,z,.285,.702,.893,0xe0b476)
 for(let k of [-1,1])lump(2.692,F+.914,z+k*.214,.026,.031,.03,oak)
}
for(let a of [-1,1])cushion(2.59,F+.5,-3.1+a*1.436,1.11,.683,.23,0xbe8350)
cushion(2.43,F+.82,-2.075,.52,.49,.324,0x769a84)
cushion(2.45,F+.82,-4.176,.42,.456,.432,0xcd7546)
block(2.62,-3.1,1.02,3.02,F+1.14)
table(1.069,-3.28,.87,1.91,.51)
table(2.107,-5.088,.68,.622,.71)
lamp(2.107,F+.71,-5.088)
shelf(2.277,-5.827,1.89)
sleepingCat()
})
installRoom(3,()=>{
// Seaward study, opposite the bedroom on the courtyard side.
shelf(-6.247,-6.377,1.318)
table(-4.91,-6.144,1.675,.8,.80)
lamp(-5.499,F+.8,-6.135)
table(-3.096,-6.132,1.21,.72,.78)
floralRug(-4.66,-5.14,3.812,1.649)
// Bent spindle chair with turned feet, stretchers and a padded seat.
{
 const X=-5.17,Z=-5.292
 block(X,Z,.523,.488,F+.454)
 box(X,F+.399,Z,.512,.058,.453,cedar)
 bolster(X,F+.455,Z,.506,.08,.447,0x80927b)
 for(let a of [-1,1]){
  let x=X+.208*a
  for(let b of [-1,1]){
   let z=Z+b*.18
   spin(x,F,z,[[.033,.002],[.031,.045],[.022,.058],[.021,.103],[.035,.17],[.023,.213],[.031,.312],[.033,.348],[.042,.375]],oak,3,12)
   ring(x,F+.164,z,.035,.005,bronze)
  }
  rod([x,F+.162,Z-.182],[x,F+.162,Z+.182],.015,cedar)
  strand([[x,F+.392,Z+.18],[x,F+.579,Z+.197],[x,F+.83,Z+.243],[x,F+1.077,Z+.277]],.026,oak,3)
  ell(x,F+1.066,Z+.277,.036,.042,.036,cedar)
 }
 for(let i=-2;i<=2;i++)rod([X+i*.06,F+.47,Z+.19],[X+i*.077,F+.987,Z+.302],.013,oak,.017,10)
 for(let h of [.967,1.018])strand([[X-.216,F+h,Z+.265],[X,F+h+.023,Z+.299],[X+.216,F+h,Z+.265]],.033,cedar,3)
 rod([X-.209,F+.162,Z],[X+.209,F+.162,Z],.014,oak)
}
for(let i=0;i<7;i++){
 box(-5.671,F+.021+.053*i,-4.317,.416,.043,.302,shade(0xffecb5,.8+.07*i),0,i*.13)
 box(-5.671,F+.046+.053*i,-4.317,.436,.012,.322,pick([0x496352,0x7e4327,0x75432d]),0,i*.13)
}
finish(room)
floralRug(-4.617,-2.156,3.931,1.769)
table(-5.639,-1.888,2.143,1.39,.294)
box(-6.738,F+.528,-1.888,.118,.987,1.58,oak)
cushion(-5.639,F+.45,-1.888,2.156,.282,1.395,cream)
cushion(-5.31,F+.629,-1.888,1.618,.192,1.517,0xdeae6f)
for(let s of [-1,1])cushion(-6.372,F+.689,-1.888+s*.347,.454,.222,.651,0xffe6ba)
table(-3.955,-1.619,.678,.61,.553)
lamp(-3.983,F+.553,-1.497)
for(let i=0;i<12;i++)box(-6.93,F+1.11,-1.32-i*.111,.08,2.18,.041,cedar)
table(-2.836,-1.546,.826,.596,.772)
})
// Kitchen
shelf(-9.59,-4.704,1.143,true)
table(-9.672,-3.295,.831,1.296,.814)
finish(room)
const rangeStart=room.children.length
box(-9.67,F+.892,-3.376,.715,.133,.736,0x494339)
cyl(-9.657,F+.948,-3.398,.265,.278,0x525757)
const rangePot=finish(room)
cyl(-9.657,F+1.23,-3.398,.29,.063,0x363a32,.112)
cyl(-9.656,F+1.3,-3.395,.05,.064,bark)
ring(-9.654,F+1.232,-3.398,.282,.016,0xc6bba0)
ell(-9.654,F+1.326,-3.398,.065,.034,.048,bark)
const potLid=finish(room)
table(-8.233,-4.45,1.423,.756)
cyl(-8.142,F+.812,-4.493,.245,.107,oak,.318)
for(let j=0;j<10;j++)lump(-8.142+rand(-.189,.188),F+rand(.933,1.046),-4.496+rand(-.16,.161),.105,.082,.086,0xffca13,0,1)
table(-9.539,-1.24,1.01,.741,.746)
finish(room)
oldStyle.push(...room.children.slice(oldBegin).filter(m=>m!==kitten.root&&m!==rangePot&&m!==potLid))
installRoom(2,()=>{
cup(1.05,F+.51,-2.737);book(.999,F+.51,-3.628)
})
installRoom(3,()=>{
cup(-2.694,F+.78,-6.14);book(-4.451,F+.8,-5.957)
cup(-2.82,F+.772,-1.5)
})
cup(-8.661,F+.81,-4.32)
pot(-9.538,F+.746,-1.292,.743,room)
installRoom(2,()=>pot(-1.335,F,-1.021,1.183,room))
installRoom(3,()=>pot(-6.265,F,-4.471,1.027,room))
// Tea tray, teapot, floor cushions and kitchen fittings.
const teapot=kettle
installRoom(2,()=>{
teapot(1.228,F+.51,-3.151)
for(let x of [1.008,1.436])cyl(x,F+.513,-4.019,.073,.096,0xd8daba,.092,19)
})
for(let s of [-1,1]){
 rod([-9.65+s*.226,F+1.19,-3.396],[-9.65+s*.386,F+1.195,-3.396],.035,0x332c25,.031)
}
for(let i=0;i<5;i++){
 let z=-3.424-.241*i
 rod([-10.132,F+1.955,z],[-10.132,F+1.541,z],.02,beam)
 let r=.085+.039*(i%2)
 rod([-10.131,F+1.47,z],[-10.075,F+1.47,z],r,0x343c41,r+.021,16)
}
for(let i=0;i<7;i++){
 let x=-8.831+.226*i,z=-4.733,h=rand(.238,.38)
 cyl(x,F+.814,z,.081,h*.72,pick([0x84623e,0x427361,0x697b49]),.081,16)
 cyl(x,F+.812+h*.72,z,.08,h*.16,0x947b4b,.041)
 cyl(x,F+.812+h*.88,z,.046,h*.16,bark)
}
function painting(x,y,z,w,h,side=false){
 box(x,y,z,side?.06:w,h,side?w:.06,bark)
 const c=document.createElement('canvas');c.width=350;c.height=438
 const ctx=c.getContext('2d');ctx.fillStyle='#dbc797';ctx.fillRect(0,0,350,438)
 ctx.fillStyle='#c5784c';ctx.beginPath();ctx.arc(241,103,54,0,TAU);ctx.fill()
 for(let i=0;i<6;i++){
  ctx.fillStyle=['#acaa82','#969771','#788770','#637961','#476c63','#395858'][i]
  ctx.beginPath();ctx.moveTo(0,438)
  for(let j=0;j<=350;j++)ctx.lineTo(j,202+i*37+48*sin(j*.014+i)+21*cos(j*.031+i*.7)+3*sin(j*.175))
  ctx.lineTo(350,438);ctx.fill()
 }
 let tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 let m=new T.Mesh(new T.PlaneGeometry(w-.09,h-.09),new T.MeshLambertMaterial({map:tex}))
 m.material.onBeforeCompile=prepareLambert
 if(side)m.rotation.y=PI/2
 m.position.set(x+(side?.034:0),y,z+(side?0:.034))
 room.add(m)
}
finish(room)
let artBegin=room.children.length
installRoom(3,()=>{
painting(-5.934,F+1.478,-3.695,.754,.936)
painting(-6.865,F+1.542,-5.048,.724,.901,true)
painting(-2.345,F+1.313,-1.899,.542,.782,true)
for(let j=0;j<7;j++)box(-6.78+j*.311,F+1.14,-3.781,.051,2.27,.072,oak)
finish(room)
})
oldStyle.push(...room.children.slice(artBegin))
