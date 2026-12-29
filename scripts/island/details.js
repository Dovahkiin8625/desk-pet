
// Decorative joinery and hand-sewn furnishings. Give this layer its own
// random stream so adding detail never changes the island layout.
const gardenSeed=seed
seed=70893
const detailGroup=new T.Group()
scene.add(detailGroup)
function bougainvillea(x,y,z,r,c){
 for(let i=0;i<5;i++){
  let t=i*TAU/5
  ell(x+r*.64*cos(t),y+r*.15,z+r*.64*sin(t),r*.62,r*.19,r*.43,c,6,-t,7)
 }
 ell(x,y+r*.337,z,r*.263,r*.234,r*.258,0xf6b93f,6,0,7)
}
function pendantVine(x,y,z,len,span=.18,az=0,outside=false){
 let turns=rand(.63,1.31),phase=rand(-3,3)
 let pos=t=>[x+sin(t*TAU*turns+phase)*span*.43+t*span*cos(az),y-len*t,z+sin(az)*t*span+.037*cos(7*t+.7)]
 let nodes=Array.from({length:9},(_,i)=>pos(i/8))
 strand(nodes,.006,0x58612a,0,13,4)
 for(let j=0;j<len*16;j++){
  let t=j/(len*16),[X,Y,Z]=pos(t),a=az+(j%2?0:PI)+rand(-.72,.72),r=rand(.062,.128)*(1.03-.35*t)
  let d=r*rand(.68,1.21),sx=cos(a),sz=sin(a),c=pick([0x53762d,0x617e2d,0x799435,0x899d41,0x415d27,0x98af48])
  let leaf=(u,v)=>{
   let w=(u-.5)*r*pow(sin(PI*pow(v,.719)),.75)
   return [X+sx*r*v-sz*w,Y-v*d+r*.31*sin(v*PI)-abs(w)*.75,Z+sz*r*v+sx*w]
  }
  gridMesh(2,5,leaf,c,outside?5:0)
  if(j%3===0)strand([leaf(.5,.048),leaf(.5,.33),leaf(.5,.86)],.0016,0xabc259,0,4,3)
  if(j%9===0&&outside)bougainvillea(X,Y,Z,.043,0xffe5bd)
 }
}
function pitcher(x,y,z,s,c=jade){
 const profile=[[.004,0],[.122,0],[.178,.038],[.205,.143],[.186,.225],[.102,.318],[.077,.375],[.094,.423],[.109,.442],[.086,.446],[.062,.415],[.056,.38]]
 spin(x,y,z,profile.map(([r,h])=>[r*s,h*s]),c)
 ring(x,y+.436*s,z,.105*s,.009*s,brass)
 ring(x,y+.251*s,z,.17*s,.009*s,porcelain)
 strand([[x+.098*s,y+.359*s,z],[x+.219*s,y+.38*s,z],[x+.267*s,y+.278*s,z],[x+.181*s,y+.192*s,z]],.016*s,c,12,15)
}
function vase(x,y,z,s){
 pitcher(x,y,z,s,0x748774)
 for(let j=0;j<15;j++){
  let a=TAU*j/15+rand(-.18,.18),l=rand(.132,.337)*s,dx=l*cos(a),dz=l*sin(a),dy=s*rand(.66,1.)
  strand([[x,y+.38*s,z],[x+dx*.48,y+.574*s,z+dz*.47],[x+dx,y+dy,z+dz]],s*.005,0x708734,0,5,4)
  ell(x+dx*.71,y+dy*.81,z+dz*.71,.073*s,.014*s,.029*s,0x7e9639,0,-a,8)
  bougainvillea(x+dx,y+dy,z+dz,.061*s,pick([0xffcf54,0xffeb93,0xffebd6,0xe38a52]))
 }
}
function drawer(x,y,z,w,h,d){
 box(x,y,z,w,h,d,0x764622)
 let front=z+d/2
 for(let j of [-1,1]){
  let v=y+j*h*.236
  box(x,v,front+.016,w-.08,h*.433,.049,0xab713d)
  box(x,v,front+.044,w-.14,h*.33,.015,0x915831)
  rod([x,v,front+.044],[x,v,front+.089],.029,bronze,.015,12,13)
  ell(x,v,front+.093,.039,.032,.024,brass,13)
 }
}
installRoom(3,()=>{
drawer(-3.955,F+.261,-1.617,.621,.464,.489)
drawer(-2.836,F+.374,-1.556,.746,.637,.496)
drawer(-3.095,F+.381,-6.135,1.131,.642,.603)
function putBedspread(){
 let sheet=(u,v)=>{
  const a=clamp((u-.817)/.183),edge=2*v-1,b=clamp((abs(edge)-.66)/.34),side=Math.sign(edge)
  let sx=sin(60*u+v*.84)+.64*cos(31*u+v*2.1),sy=cos(45*v+u*.5)+.59*cos(23*v)
  let x=-6.107+1.61*min(u/.817,1)+.075*sin(a*1.47)+.022*sy*(a+.12)+.058*b*a
  let z=-1.888+.758*clamp(edge/.66,-1,1)+side*(.061*sin(b*1.472)+.068*b*a)+.018*sx*(b+.16)
  let y=F+.775+.015*cos(3.1*v)+.011*sx+.009*sy-.374*pow(hypot(a,b),1.18)+.012*sin(u*14)
  return [x,y,z]
 }
 cloth(detailGroup,sheet,toile,78,84,1.84,2.24)
 for(let j=0;j<3;j++)for(let side of [0,1]){
  let pts=[]
  for(let i=0;i<=42;i++)pts.push(sheet(i/42,abs(side-j*.017)))
  strand(pts,j?.004:.01,j===1?0xb35435:cream,11,62,5)
 }
 let throwFn=(u,v)=>{
  let [x,y,z]=sheet(.517+.234*u,v)
  return [x+.019*cos(v*22+u),y+.063+.012*cos(24*u+2*v),z+Math.sign(v-.5)*(.021+.011*cos(u*18))*abs(v*2-1)]
 }
 cloth(detailGroup,throwFn,indigo,28,64,.81,3.1)
 for(let j=0;j<=27;j++){
  let [x,y,z]=throwFn(j/27,.995)
  strand([[x,y,z],[x+.006,y-.036,z+.015],[x+rand(-.015,.015),y-rand(.061,.113),z+.012]],.006,j%3===0?0xe3b35f:0xffe9b7,11,4,4)
 }
 for(let k of [-1,1]){
  let z=-1.89+k*.335
  bolster(-6.382,F+.888,z,.298,.461,.594,0xffedc9)
  cloth(detailGroup,(u,v)=>[-6.223+.023*sin(u*PI)*sin(v*PI),F+1.059-.31*v,z+.467*(u-.5)],k>0?toile:indigo,15,15,.72,.62)
 }
}
putBedspread()
},detailGroup)
installRoom(2,()=>{
function sofaThrow(u,v){
 let coords=[[2.904,1.277],[2.722,1.304],[2.663,1.187],[2.648,.908],[2.599,.674],[2.41,.66],[2.133,.664],[2.049,.622],[2.023,.427],[2.036,.252]]
 let j=min(8,floor(9*v)),r=9*v-j
 return [mix(coords[j][0],coords[j+1][0],r)+.016*cos(u*23)*(v<.5||v>.77?1:.11),F+mix(coords[j][1],coords[j+1][1],r)+.016*sin(28*u+v*4),-4.129+.564*u+.023*cos(v*11+u)]
}
cloth(detailGroup,sofaThrow,knit,27,54,.91,2.37)
for(let k=0;k<25;k++){
 let [x,y,z]=sofaThrow(k/24,1)
 strand([[x,y,z],[x-.02,y-.043,z],[x-.022,y-.112+.019*sin(k*4),z+.014]],.006,cream,11,4,4)
}
for(let j of [-1,1]){
 let z=-3.099+.906*j
 for(let y of [.454,.588])strand([[2.076,F+y,z-.398],[2.059,F+y,z],[2.076,F+y,z+.398]],.008,0x925629,11,10)
}
},detailGroup)
for(let [x,y,z,d] of [[2.277,F,-5.827,1.89],[-6.247,F,-6.377,1.318],[-9.59,F,-4.704,1.143]]){
 installRoom(x>0?2:x< -7?0:3,()=>{
 box(x,y+2.325,z+.112,d+.115,.082,.867,beam)
 box(x,y+2.38,z+.112,d+.073,.048,.801,cedar)
 for(let j=0;j<4;j++){
  box(x,y+.187+j*.54,z+.559,d,.028,.019,0xb27e43)
 }
 for(let j of [-1,1]){
  let u=x+j*(d*.47)
  box(u,y+1.14,z+.546,.094,2.256,.042,0x70472b)
  for(let v of [.169,2.19]){
   box(u,y+v,z+.556,.134,.062,.051,brass,13)
   ell(u,y+v,z+.587,.017,.017,.008,0x694d21,13,0,10)
  }
 }
 },detailGroup)
}
for(let [x,y,z] of [[2.87,F+2.412,-5.497],[-6.46,F+2.412,-6.08],[3.233,F+2.174,-4.977],[-9.88,F+2.412,-4.371],[-6.712,F+2.573,-1.481],[-2.46,F+2.473,-3.704]]){
 installRoom(x>0?2:x< -7?0:3,()=>{
 for(let j=0;j<5;j++)pendantVine(x+j*.052,y,z+.23,rand(.45,1.29),.174,rand(0,TAU))
 },detailGroup)
}
installRoom(3,()=>{
vase(-3.535,F+.78,-6.128,.637)
vase(-4.05,F+.553,-1.782,.418)

function inkSet(x,y,z){
 spin(x,y,z,[[.082,0],[.082,.13],[.091,.146],[.091,.166],[.074,.17],[.068,.123]],0x375453)
 ring(x,y+.159,z,.088,.006,brass)
 for(let j=-2;j<=2;j++){
  let h=rand(.32,.47),w=j*.059
  rod([x,y+.064,z],[x+w,y+h,z+.021*j],.011,j%2?cedar:0x88341c,.009,9)
  rod([x+w,y+h,z+.021*j],[x+w*1.16,y+h+.058,z+.024*j],.01,0xc39a64,.003,7)
 }
}
inkSet(-4.251,F+.8,-6.347)
for(let j=0;j<4;j++){
 box(-5.412,F+.817+.032*j,-5.916,.279,.032,.211,pick([0x69553c,0x835037,0xc4aa6a,0x4a6364]),3,.106*j)
}
for(let j=0;j<3;j++){
 rod([-5.326,F+.806,-5.915+j*.023],[-5.013,F+.807,-5.868+j*.023],.008,0x915437)
}
},detailGroup)
installRoom(2,()=>vase(1.97,F+.71,-4.926,.343),detailGroup)
vase(-9.31,F+.746,-1.426,.583)

finish(detailGroup)
oldStyle.push(...detailGroup.children)
// A freestanding enamel range below the stockpot.
const stove=-9.654
box(stove,F+.409,-3.324,.817,.774,1.156,0x344344,13)
box(stove+.418,F+.461,-3.324,.041,.417,.924,0x9b8c71,13)
box(stove+.447,F+.464,-3.324,.035,.338,.819,0x283537,13)
box(stove+.474,F+.451,-3.324,.025,.257,.677,0x182226,14)
for(let s of [-1,1])rod([stove+.45,F+.611,-3.324+s*.389],[stove+.555,F+.611,-3.324+s*.389],.019,brass)
rod([stove+.555,F+.611,-3.72],[stove+.555,F+.611,-2.927],.022,bronze,.022,14,13)
box(stove+.432,F+.763,-3.324,.088,.132,1.179,0x233335,13)
for(let j=0;j<5;j++){
 let z=-3.798+.234*j
 rod([stove+.475,F+.758,z],[stove+.501,F+.758,z],.051,bronze,.048,16,13)
 rod([stove+.501,F+.758,z],[stove+.539,F+.758,z],.04,0x26353a,.04,16,13)
 box(stove+.546,F+.778,z,.009,.032,.006,cream)
}
ring(stove,F+.963,-3.398,.266,.013,0x929f94)
rod([-10.096,F+1.962,-4.527],[-10.096,F+1.962,-3.081],.021,brass)
for(let j=0;j<5;j++){
 let z=-3.424-.241*j,r=.085+.039*(j%2)
 strand([[-10.075,F+1.851,z],[-10.078,F+1.97,z],[-10.108,F+2.006,z],[-10.137,F+1.94,z]],.01,brass)
 rod([-10.074,F+1.471,z],[-10.069,F+1.471,z],r+.023,0xc1945e,r+.023,24,13)
 rod([-10.065,F+1.471,z],[-10.057,F+1.471,z],r,0x3b4141,r*.94,24,13)
}
finish(detailGroup)
const counterBegin=detailGroup.children.length
drawer(-8.236,F+.388,-4.432,1.354,.693,.627)
for(let j=0;j<6;j++){
 let x=-8.828+j*.225
 cyl(x,F+.855,-4.74,.083,.061,0xf7e8b9,.083,22)
 box(x,F+.881,-4.655,.076,.023,.005,0x8b6437)
}
for(let j=0;j<6;j++)ring(-8.142,F+.833+j*.018,-4.493,.263+j*.0125,.011,j%2?oak:0xd0974a,3,36)
for(let j=0;j<24;j++){
 let x=cos(TAU*j/24),z=sin(TAU*j/24)
 rod([-8.142+x*.254,F+.827,-4.493+z*.254],[-8.142+x*.334,F+.935,-4.493+z*.334],.007,0xe1ac64)
}
for(let j=0;j<4;j++){
 let x=-8.27+.069*j,z=-4.407+.039*cos(6*j)
 ell(x,F+1.105,z,.061,.012,.032,0x477634,0,j*.92)
 rod([x,F+1.073,z],[x+.044,F+1.128,z-.031],.006,0x4f6326)
}
for(let i=0;i<3;i++){
 let z=-1.438+i*.172
 box(-10.11,F+1.237,z,.051,.538,.13,oak)
 cyl(-10.111,F+1.49,z,.023,.196,cedar)
}
finish(detailGroup)
// The visible edge of each kitchen counter, occasional table and writing desk.
for(let s of surfaces){
 if(s.y<=F+.227||s.w>3)continue
 for(let j of [-1,1]){
  box(s.x,s.y-.072,s.z+j*s.d*.499,s.w+.019,.021,.021,0xd19353)
  box(s.x+s.w*j*.494,s.y-.069,s.z,.023,.032,s.d,0x75411d)
  for(let k of [-1,1]){
   let x=s.x+j*(s.w*.5-.118),z=s.z+k*(s.d*.5-.128)
   box(x,F+.175,z,.161,.029,.158,0xb0773a)
   box(x,s.y-.233,z,.166,.042,.161,beam)
  }
 }
}
finish(detailGroup)


oldStyle.push(...detailGroup.children.slice(counterBegin))
// Entry and courtyard
function copperFastener(x,y,z){
 rod([x,y,z],[x,y,z+.02],.036,bronze,.036,12,13)
 ell(x,y,z+.022,.023,.022,.013,brass,13,0,10)
}
for(let [x,z,y] of [[-5.542,3.296,H],[-2.498,3.296,H],[-5.542,1.037,F],[-2.498,1.037,F],[-.219,.768,F],[2.806,.949,F],[4.038,.96,F],[5.23,.96,F]]){
 box(x,y+.153,z,.15,.056,.151,bronze,13)
 box(x,y+.746,z,.157,.076,.156,bronze,13)
 box(x,y+.811,z,.173,.045,.173,brass,13)
 box(x,y+.884,z,.139,.107,.139,cedar)
 box(x,y+.952,z,.179,.037,.179,bronze,13)
 cyl(x,y+.965,z,.115,.064,brass,.041,4,13)
 ell(x,y+1.036,z,.034,.043,.034,brass,13,0,10)
 copperFastener(x,y+.744,z+.076)
}
for(let [start,count,w,z,y] of [[-7.012,5,1.476,-.818,7.33],[-.302,2,1.89,-.277,7.036],[-10.25,2,1.66,-.489,6.87]]){
 for(let j=0;j<=count;j++){
  let x=start+w*j
  if(start===-7.012&&j===2||start===-.302&&j===1)continue
  box(x,y-.029,z+.099,.556,.087,.271,oak)
  box(x,y-.181,z+.084,.296,.084,.261,beam)
  copperFastener(x,y-.189,z+.219)
  for(let s of [-1,1])rod([x,y-.333,z+.074],[x+.249*s,y-.085,z+.122],.056,cedar,.049,6)
  for(let h of [.12,.19,.27])box(x,F+h,z,.188,.034,.182,bronze,13)
 }
}
for(let [x,y,z] of [[-5.637,7.31,.055],[-2.396,7.31,.055],[-8.741,6.871,-.05]]){
 rod([x,y+.273,z],[x,y-.16,z],.014,bark)
 cyl(x,y-.205,z,.118,.063,bronze,.112,14,13)
 spin(x,y-.673,z,[[.078,0],[.136,.037],[.181,.097],[.207,.212],[.197,.334],[.163,.416],[.11,.477]],0xffba60,8,26)
 for(let j=0;j<=11;j++){
  let h=.039+j*.038,r=.207*sqrt(1-((h-.247)/.272)**2)
  ring(x,y-.675+h,z,r,.0058,0xb9733d,3,20)
 }
 cyl(x,y-.709,z,.108,.065,bronze,.104,14,13)
 cyl(x,y-.773,z,.02,.079,brass)
 for(let j=0;j<7;j++)rod([x,y-.774,z],[x+.034*cos(j),y-.911,z+.034*sin(j)],.009,0xb54d27)
 lanterns.push(V(x,y-.427,z))
}
for(let [x,y,z,span] of [[-6.91,7.342,.076,.86],[-2.405,7.339,.052,.71],[3.079,7.054,.403,.61],[-10.291,6.938,-.024,1.02],[-6.92,F+.792,.909,.76],[3.23,F+.82,1.031,1.23],[-8.49,H+1.099,5.07,1.01],[5.741,H+1.09,6.94,.927]]){
 let nodes=[]
 for(let j=0;j<=8;j++){
  let u=x+span*j/8,v=y-.118*sin(PI*j/8)
  nodes.push([u,v,z])
  if(j%2===0)pendantVine(u,v,z,rand(.376,1.037),.263,rand(-.4,2.3),true)
 }
 strand(nodes,.011,0x5c6225,5)
}
for(let i=0;i<7;i++){
 let y=F-.184*(i+1),z=1.238+i*.339
 box(-4.02,y-.044,z+.196,3.113,.051,.027,0xc9b08d,7)
 for(let j=0;j<15;j++){
  let x=-4.02+pick([-1,1])*rand(1.225,1.481)
  ell(x,y-.003,z+.131,rand(.014,.058),rand(.008,.018),.043,pick([0x848832,0x77913c,0x949d48]),1,rand(-.5,.5),7)
 }
}
for(let i=0;i<211;i++){
 let x=rand(-5.15,5.9),z=rand(1.57,7.6)
 if(pathDist(x,z)>.05||x> -5.61&&x< -2.46&&z<3.51)continue
 let y=ground(x,z)+.062,a=rand(0,6.28)
 for(let j=0;j<4;j++){
  let s=rand(.047,.142)
  let dx=cos(a+j*1.78),dz=sin(a+j*1.78)
  B.tri([x-.016*dz,y-.022,z+.016*dx],[x+.016*dz,y-.022,z-.016*dx],[x+dx*s*.71,y+s*.57,z+dz*s*.71],pick([0x75892f,0xb1b63b,0x859434]),2)
 }
 if(i%4===0)bougainvillea(x,y+.068,z,.027,0xffda59)
}
for(let [x,z,s] of [[-1.04,5.18,.87],[4.15,4.73,.91],[-5.96,1.99,.79],[6.69,-.09,.67]]){
 let y=ground(x,z)
 for(let j of [-1,1])for(let k of [-1,0,1]){
  box(x+.114*s*k,y+1.566*s,z+.232*s*j,.022*s,.513*s,.021*s,bronze)
  box(x+.232*s*j,y+1.566*s,z+.114*s*k,.022*s,.513*s,.021*s,bronze)
 }
 for(let h of [1.406,1.701])box(x,y+h*s,z,.512*s,.024*s,.509*s,bronze)
 for(let d of [.418,1.01])ring(x,y+s*d,z,(d<.5?.254:.193)*s,.027*s,0x706450,7,14)
 for(let j=0;j<28;j++){
  let a=rand(0,TAU),r=rand(.17,.47)*s
  ell(x+r*cos(a),y+2.127*s-r*.57,z+r*sin(a),s*.056,s*rand(.022,.045),s*.054,pick([0x66722b,0x839035,0x676d2f]),1,0,7)
 }
}
finish(detailGroup)
// Two timber flower boxes below the veranda.
for(let [x,z] of [[-1.633,1.115],[3.934,1.586]]){
 let y=ground(x,z)
 for(let j=0;j<3;j++)box(x,y+.069+.106*j,z,1.185,.102,.426,shade(0x9e6339,.92+.14*j))
 box(x,y+.347,z,1.216,.066,.471,oak)
 for(let s of [-1,1]){
  box(x+s*.496,y+.184,z+.218,.052,.351,.037,bronze)
  copperFastener(x+s*.496,y+.264,z+.245)
 }
 for(let j=0;j<27;j++){
  let X=x+rand(-.511,.52),Y=y+rand(.454,.718),Z=z+rand(-.159,.175)
  rod([X,y+.37,Z],[X,Y,Z],.009,0x64782a,.005,4,5)
  ell(X+.046,Y-.091,Z,.105,.021,.045,pick([0x74912d,0x628437]),5,j,8)
  bougainvillea(X,Y,Z,rand(.048,.087),pick([0xf3b650,0xe37251,0xffeace,0xffad68]))
 }
}
finish(detailGroup)
// Marine hardware and fishing gear
function rope(a,b,dip,width=.024){
 for(let j=0;j<3;j++){
  let path=[]
  for(let i=0;i<=84;i++){
   let t=i/84,f=TAU*(j/3+9*t)
   path.push([mix(a[0],b[0],t)+cos(f)*width*.54,mix(a[1],b[1],t)-4*dip*t*(1-t)+sin(f)*width*.54,mix(a[2],b[2],t)])
  }
  strand(path,width*.52,[0xd8a362,0xb78049,0xf3ca83][j],11,100,5)
 }
}
for(let i=-1;i<5;i++)for(let s of [-1,1]){
 let x=jetX+s*.888,z=jetOffset+14.868+i*1.389
 for(let k=1;k<=4;k++)ring(x,1.278,z,.021*k,.003,0x79472a,3,14)
 ring(x,1.201,z,.103,.013,bronze)
 ring(x,.923,z,.111,.013,bronze)
 if(i>=0&&(s<0||i<3))rope([x,1.114,z-1.389],[x,1.114,z],.214,.028)
}
for(let j=0;j<15;j++){
 let a=j*TAU/15,b=(j+1)*TAU/15
 let points=[]
 for(let k=0;k<=6;k++){
  let t=mix(a,b,k/6)
  points.push([5.38+.293*cos(t),.924+.293*sin(t),16.013+jetOffset])
 }
 strand(points,.075,j%3?0xd44c2e:0xffefca,11,8,10)
}
strand([[5.407,1.193,16.011+jetOffset],[5.345,1.236,16.193+jetOffset],[5.244,1.095,16.267+jetOffset],[5.363,1.145,16.011+jetOffset]],.016,0xd6b87d)
function creel(x,y,z,r){
 spin(x,y,z,[[.04,0],[r*.821,0],[r,.229],[r*.964,.31],[r*.826,.351],[r*.518,.366],[r*.382,.321],[r*.245,.286]],0x865d34,3,22)
 for(let k=0;k<=14;k++)ring(x,y+.016+.022*k,z,r*(.818+.179*sin(k/16*PI*.72)),.01,k%2?0xb18448:0xca9555,3,22)
 for(let k=0;k<21;k++){
  let a=k*TAU/21
  rod([x+.844*r*cos(a),y,z+.844*r*sin(a)],[x+r*cos(a),y+.309,z+r*sin(a)],.008,0xd6ab67)
 }
 ring(x,y+.359,z,r*.528,.018,0xe2b26f)
 strand([[x-.22,y+.252,z],[x-.18,y+.503,z],[x+.12,y+.504,z],[x+.225,y+.271,z]],.017,0xa07545)
}
creel(5.657,jetY,17.653+jetOffset,.242)
for(let j=0;j<3;j++){
 let x=5.762+.108*j,z=17.32+jetOffset-.075*j
 ell(x,jetY+.116,z,.119,.113,.118,[0x478c8a,0xde6135,0xefe1b6][j],12)
 ring(x,jetY+.119,z,.12,.015,0xe6cb98)
 cyl(x,jetY+.204,z,.036,.065,bronze)
}
for(let s of [-1,1])for(let y of [signY+1.263,signY+1.675]){
 for(let x of [signX-.701,signX+.718])rod([x,y,signZ+s*.096],[x,y,signZ+s*.108],.024,brass,.022,12,13)
 box(signX,y-.166,signZ+s*.096,1.518,.011,.008,0xcf9e56,13)
}
for(let j=0;j<125;j++){
 let ang=rand(-.18,2.42),d=shoreRadius(ang)-rand(.44,5.77),x=cos(ang)*d,z=sin(ang)*d,y=ground(x,z)
 if(y<.037||y>1.193||abs(x-jetX)<.98)continue
 let a=rand(0,TAU),s=rand(.05,.137),c=pick([0xffd7aa,0xc87c59,0xffebe3,0xfdbb90])
 gridMesh(26,5,(u,v)=>{
  let t=a+(u-.5)*1.76,r=v*s
  return [x+r*cos(t),y+.015+s*v*(.21+.041*cos(u*50)+.12*sin(PI*v)),z+r*sin(t)]
 },(u,v)=>shade(c,.91+.25*sin(50*u)),12)
}
finish(detailGroup)
for(let j=0;j<3;j++){
 let x=-.35+.128*j,z=-.557
 ell(x,.264,z,.089,.119,.092,[0xe7c974,0xbd5833,0x669d9a][j],12)
 ring(x,.28,z,.089,.009,cream)
}
creel(.011,.178,.213,.211)
for(let s of [-1,1]){
 for(let j=0;j<18;j++){
  let p=keel(s,j+1,.93)
  ell(...p,.015,.015,.015,brass,13,0,7)
 }
}
finish(skiff,false)
seed=gardenSeed


// Thin flowering shoots between the living-room windows and old cherry.
{
 let oldSeed=seed
 seed=1988
 function florets(X,Y,Z,s){
  let tilt=rand(.21,1.494),radius=s*rand(.83,1.18),a=rand(0,TAU)
  let color=pick(blossoms)
  const point=(x,z,h)=>[X+(cos(a)*x-sin(a)*z)*radius,Y+radius*((sin(a)*x+cos(a)*z)*sin(tilt)+cos(tilt)*h),Z+radius*((sin(a)*x+cos(a)*z)*cos(tilt)-sin(tilt)*h)]
  for(let i=0;i<5;i++){
   let b=i*TAU/5,dx=cos(b),dz=sin(b)
   const at=(f,w,h)=>point(dx*f-dz*w,dz*f+dx*w,h)
   let k=B.vert(at(.0,0,0),C(0xf692a3),4)
   for(let [x,z,y] of [[.54,-.39,.24],[.96,-.31,.32],[.89,0,.26],[.96,.31,.32],[.54,.39,.24]])B.vert(at(x,z,y),C(color),4)
   B.idx.push(k,k+1,k+3,k+3,k+1,k+2,k,k+3,k+5,k+3,k+4,k+5)
  }
  ell(...point(0,0,.098),.195*s,.147*s,.19*s,0xf9c949,4,0,5)
 }
 function shoot(start,end,r){
  const mid=[mix(start[0],end[0],.58),mix(start[1],end[1],.53)+rand(-.21,.27),mix(start[2],end[2],.49)]
  limb([start,mid,end],r,r*.16,0x795338,7)
  const curve=new T.CatmullRomCurve3([start,mid,end].map(v=>V(...v)))
  for(let j=0;j<10;j++){
   let a=curve.getPoint(.23+.083*j).toArray()
   let b=[a[0]+rand(-.25,.186),a[1]+rand(-.39,.14),a[2]+rand(-.46,.48)]
   rod(a,b,.009,0x6d452b,.003,6,17)
   for(let i=0;i<7;i++){
    let h=i/7
    const x=b[0]+.142*sin(i*1.87)*h,y=b[1]+.138*sin(i*17.134)*h,z=b[2]+.184*cos(i*1.87)*h
    rod(b,[x,y,z],.003,0x8e5529,.002,3,17)
    florets(x,y,z,rand(.038,.084))
    if(i%2)petals(x,y,z,.069,pick([0xf3b1ac,0xfabbc0,0xffd8cd]))
   }
  }
 }
 limb([[6.74,4.75,-5.24],[6.095,5.67,-5.1],[5.43,6.085,-4.56],[4.916,6.687,-4.644]],.187,.047,0x674032)
 for(let pos of [[4.103,6.325,-3.39],[4.64,6.15,-5.54],[4.119,6.81,-4.58],[4.76,6.69,-2.92],[5.47,6.92,-5.34]])shoot([4.916,6.687,-4.644],pos,.037)
 shoot([5.43,6.085,-4.56],[4.205,5.878,-4.012],.029)
 shoot([6.095,5.67,-5.1],[5.039,5.713,-6.055],.023)
 finish(detailGroup)
 seed=oldSeed
}


// A fine translucent plume anchored to the moving cup or stockpot.
const plumes=[]
function steam(parent,x,y,z,size){
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{clock:U.clock,night:U.night,offset:{value:plumes.length*5.072}},
  vertexShader:`
  varying vec2 q;
  varying float opacity;
  void main(){
   q=uv;
   vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);
   opacity=1.-smoothstep(2.7,6.,-eye.z);
   eye.xy+=position.xy;
   gl_Position=projectionMatrix*eye;
  }`,
  fragmentShader:`
  uniform float clock,night,offset;
  varying vec2 q;
  varying float opacity;
  void main(){
   float v=q.y;
   float t=offset+clock*1.58;
   float d=q.x-.5+.109*v*sin(t*.72-9.*v)+.054*sin(4.*v-t);
   float p=d+.124*v*sin(11.*v-t*.8);
   float s=.029+.115*v;
   float f=.71*exp(-d*d/(s*s))+.6*exp(-p*p/(s*s*.32));
   float alpha=f*smoothstep(.0,.115,v)*(1.-smoothstep(.03,1.,v))*(.7+.27*cos(21.*v-t*2.2));
   gl_FragColor=vec4(1.,.93,.79,opacity*alpha*(.253-.103*night));
   #include <colorspace_fragment>
  }`
 })
 let m=new T.Mesh(new T.PlaneGeometry(.279*size,.393*size).translate(0,.1965*size,0),mat)
 m.position.set(x,y,z);parent.add(m);plumes.push(m)
}
for(let o of targets)if(o.move&&o.name.startsWith('茶杯'))steam(o.move,0,.141,0,1)
steam(room,-9.49,F+1.263,-3.351,1.63)
steam(room,-9.544,F+1.267,-3.615,1.32)
function updateDetails(){
 for(let m of plumes)m.visible=walking||dist<12
 closeGrass.visible=walking||camera.position.y<14
 if(closeGrass.visible)for(let mesh of closeGrass.children){
  let b=mesh.boundingSphere
  mesh.visible=camera.position.distanceToSquared(b.center)<(11+b.radius+(mesh.userData.reach||0))**2
 }
}

