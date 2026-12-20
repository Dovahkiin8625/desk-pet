// Common curved profiles, hand-painted motifs and woven surfaces.
const brass=0xc99241,bronze=0x71512e,porcelain=0xf1e4bf,jade=0x286664
function gridMesh(uCount,vCount,point,color,type=12,flip=false){
 let start=B.k.length, nc=uCount+1, tint=typeof color==='function'?null:C(color)
 for(let j=0;j<=vCount;j++)for(let i=0;i<=uCount;i++){
  let u=i/uCount,v=j/vCount
  let index=B.vert(point(u,v),tint||C(color(u,v)),type)
  if(i&&j){
   let a=index-nc-1,b=index-nc,d=index-1
   if(flip)B.idx.push(a,d,b,b,d,index)
   else B.idx.push(a,b,d,b,index,d)
  }
 }
}
function spin(x,y,z,profile,c,t=12,n=32){
 let limit=profile.length-1
 gridMesh(n,limit,(u,v)=>{
  let [r,h]=profile[Math.round(v*limit)]
  return [x+cos(u*TAU)*r,y+h,z-sin(u*TAU)*r]
 },c,t)
}
function ring(x,y,z,r,gauge,c,t=13,n=28){
 let p=[]
 for(let i=0;i<=7;i++)p.push([r+gauge*cos(TAU*i/7),gauge*sin(TAU*i/7)])
 spin(x,y,z,p,c,t,n)
}
function ell(x,y,z,w,h,d,c,t=12,ang=0,N=18){
 let co=cos(ang),si=sin(ang)
 gridMesh(N,Math.ceil(N*.57),(u,v)=>{
  let a=u*TAU,b=v*PI-PI*.5,X=w*cos(a)*cos(b),Z=-d*sin(a)*cos(b)
  return [x+co*X+si*Z,y+h*sin(b),z+co*Z-si*X]
 },c,t)
}
function strand(points,r,c,t=13,n=12,rings=6){
 let curve=new T.CatmullRomCurve3(points.map(p=>V(...p)))
 let tube=new T.TubeGeometry(curve,n,r,rings,false),a=tube.attributes.position,p=C(c),o=B.k.length
 for(let i=0;i<a.count;i++)B.vert([a.getX(i),a.getY(i),a.getZ(i)],p,t)
 for(let i of tube.index.array)B.idx.push(o+i)
 tube.dispose()
}
function canvasMap(w,h,paint,repeat=false){
 let c=document.createElement('canvas');c.width=w;c.height=h
 let g=c.getContext('2d');paint(g,w,h)
 let map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping
 return map
}
function cloth(parent,fn,tex,nu=18,nv=20,repeatU=1,repeatV=1,roughness=.5){
 let a=[],uv=[],idx=[]
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
  let u=i/nu,v=j/nv,p=a.length/3
  a.push(...fn(u,v));uv.push(u*repeatU,(1-v)*repeatV)
  if(i&&j)idx.push(p-nu-2,p-nu-1,p-1,p-1,p-nu-1,p)
 }
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(a,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(idx);geo.computeVertexNormals()
 let mat=new T.MeshLambertMaterial({map:tex,side:T.DoubleSide})
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,U)
  s.vertexShader='varying vec3 spot;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n spot=(modelMatrix*vec4(position,1.)).xyz;')
  s.fragmentShader=shared+'varying vec3 spot;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   float grainNoise=texture2D(grain,spot.xz*.56+spot.y*.32).g;
   vec3 clothShade=vec3(.28,.21,.095)*(1.-night)+lit*vec3(.33,.128,.024);
   outgoingLight+=diffuseColor.rgb*clothShade;
   outgoingLight*=.91+grainNoise*.18;
   #include <opaque_fragment>`)
 }
 let obj=new T.Mesh(geo,mat)
 obj.castShadow=obj.receiveShadow=true
 parent.add(obj);return obj
}
function oval(g,x,y,rx,ry,angle,color){
 g.beginPath();g.ellipse(x,y,rx,ry,angle,0,TAU);g.fillStyle=color;g.fill()
}
function sprig(g,x,y,scale,angle,col='#597354',petal='#b44f37',seedColor='#eeb94b'){
 g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale)
 g.strokeStyle=col;g.lineWidth=2.5;g.beginPath();g.moveTo(0,0);g.bezierCurveTo(21,-31,-18,-66,1,-112);g.stroke()
 for(let i=0;i<7;i++){
  let side=i%2?1:-1,px=side*12+6*cos(i*.72),py=-26-11*i
  oval(g,px,py,16,5,-side*(.52+.06*i),col)
  oval(g,px,py,13,.65,-side*(.52+.06*i),'#fff5bc88')
 }
 for(let [a,b,r] of [[0,-116,1],[-21,-93,.71],[17,-108,.54]]){
  for(let j=0;j<6;j++){
   let t=j*TAU/6
   oval(g,a+9*r*cos(t),b+9*r*sin(t),10*r,5*r,t,petal)
  }
  oval(g,a,b,4*r,4*r,0,seedColor)
 }
 g.restore()
}
function weave(g,w,h){
 for(let i=0;i<h;i+=3){g.fillStyle=i%2?'#fbedcb20':'#502a1c1a';g.fillRect(0,i,w,1)}
 for(let i=0;i<w;i+=3){g.fillStyle=i%2?'#f3d48f16':'#3d180913';g.fillRect(i,0,1,h)}
}
const toile=canvasMap(512,512,(g,w,h)=>{
 g.fillStyle='#e7cd9d';g.fillRect(0,0,w,h)
 for(let i=0;i<=4;i++)for(let j=0;j<=3;j++){
  let x=i*128+(j%2?52:0),y=j*171+107
  for(let dx of [0,-512])sprig(g,x+dx,y,1.01,(i+j)%2?.38:-.32,'#627658',(i+j)%2?'#a15442':'#517b78')
 }
 weave(g,w,h)
},true)
const indigo=canvasMap(512,512,(g,w,h)=>{
 g.fillStyle='#296367';g.fillRect(0,0,w,h)
 for(let j=-1;j<=9;j++)for(let i=-1;i<=5;i++){
  let x=128*i+(j%2?64:0),y=j*64
  for(let k=0;k<5;k++){
   g.beginPath();g.arc(x,y,62-k*12,PI,TAU)
   g.lineWidth=3;g.strokeStyle=k===3?'#d5b573':'#b8ccb2';g.stroke()
  }
 }
 weave(g,w,h)
},true)
const knit=canvasMap(512,512,(g,w,h)=>{
 g.fillStyle='#bc613b';g.fillRect(0,0,w,h)
 for(let y=0;y<512;y+=64)for(let x=0;x<512;x+=64){
  g.strokeStyle='#f6cd89';g.lineWidth=2;g.beginPath()
  for(let i=0;i<4;i++){let a=i*PI/2;g.lineTo(x+32+30*cos(a),y+32+30*sin(a))}
  g.closePath();g.stroke()
  for(let j=0;j<4;j++)oval(g,x+32+12*cos(PI*j/2),y+32+12*sin(PI*j/2),9,5,PI*j/2,'#ffdf9a')
  oval(g,x+32,y+32,5,5,0,'#384f42')
 }
 weave(g,w,h)
},true)
const kelim=canvasMap(1024,768,(g,w,h)=>{
 g.fillStyle='#b16b47';g.fillRect(0,0,w,h)
 for(let i=0;i<8;i++){
  g.lineWidth=i===3?15:4;g.strokeStyle=['#572e27','#edc581','#784432','#315958','#d89a61','#ffda9c','#733a2b','#dbad77'][i]
  let k=[4,11,18,31,42,51,57,63][i]
  g.strokeRect(k,k,w-k*2,h-k*2)
 }
 for(let j=0;j<7;j++)for(let i=0;i<10;i++){
  let x=109+89*i+21*(j%2),y=118+88*j
  for(let a=0;a<8;a++){
   let t=a*PI/4
   oval(g,x+21*cos(t),y+21*sin(t),16,6,t,(j+i)%2?'#813f32':'#e3a668')
  }
  oval(g,x,y,7,7,0,'#edd495')
 }
 for(let k=0;k<512;k+=21){g.fillStyle='#ffe296';for(let i of [29,h-35])g.fillRect(27+k*1.89,i,6,6)}
 weave(g,w,h)
})
function fieldPage(left){
 return canvasMap(512,704,(g,w,h)=>{
  let a=g.createLinearGradient(0,0,w,0)
  a.addColorStop(0,left?'#f6e9bb':'#b59a66');a.addColorStop(.16,'#ffedc3');a.addColorStop(.8,'#fff6d7');a.addColorStop(1,left?'#baa077':'#f9edbc')
  g.fillStyle=a;g.fillRect(0,0,w,h)
  g.strokeStyle='#9b6f40';g.lineWidth=2;g.strokeRect(28,32,456,635)
  g.fillStyle='#593924';g.font='italic 30px Georgia';g.fillText(left?'Coastal Herbarium':'Notes from the shore',56,84)
  if(left){
   sprig(g,240,565,3.42,.23);sprig(g,234,565,2.49,-.38,'#658854','#7894b3')
   g.font='italic 23px Georgia';g.fillStyle='#724732';g.fillText('Plate VII     ·     Wild asters',97,622)
  }else{
   g.font='italic 20px Georgia'
   let lines=['Sunrise on the south bay.','The salt wind turned again','and the little white flowers','opened along the stone path.','','The last sail came home','just before the evening bell.','Kept one sprig for spring.']
   lines.forEach((s,i)=>g.fillText(s,61,134+i*32))
   sprig(g,148,601,1.82,.79,'#436c64','#cd873e')
   sprig(g,272,598,1.32,.51,'#617954','#ba6053')
  }
 })
}
const sheets=[fieldPage(true),fieldPage(false)]
function illustratedBook(x,y,z){
 box(0,.011,0,.493,.021,.36,0x6e3430)
 for(let s of [-1,1]){
  let page=(u,v)=>[s*(.004+u*.231),.057+.035*sin(u*2.87)+.006*cos(v*4+u),.336*(v-.5)]
  for(let k=0;k<6;k++){
   gridMesh(15,1,(u,v)=>{let p=page(u,v);p[1]-=.005*k+.004;return p},k%2?0xe9d5a7:0xbba67b,0)
   for(let side of [0,1])gridMesh(16,1,(u,v)=>{let p=page(u,side);p[1]-=(k+v)*.005;return p},k%2?0xd3b483:0xf8e7c5,0)
  }
  box(.232*s,.047,0,.006,.045,.335,0xe4cfa3,0)
 }
 strand([[.003,.067,.01],[.003,.061,.156],[.017,.022,.197],[.041,.014,.242]],.006,0xb3392e)
 movable('书本',x,y,z,.495,.102,room)
 let mesh=targets.at(-1).move
 for(let side of [0,1]){
  cloth(mesh,(u,v)=>{
   let t=side?u:1-u
   return [(side?1:-1)*(.004+.231*t), .061+.035*sin(t*2.87)+.006*cos(v*4+t),.336*(v-.5)]
  },sheets[side],22,6)
 }
}

function chinaCup(x,y,z){
 spin(0,0,0,[[0,.003],[.077,.003],[.11,.012],[.155,.022],[.169,.034],[.169,.04],[.15,.036],[.115,.024],[0,.024]],0xd7e6dc)
 ring(0,.041,0,.166,.003,brass)
 ring(0,.034,0,.14,.003,jade)
 spin(0,.024,0,[[.046,0],[.05,.012],[.055,.018],[.079,.033],[.093,.062],[.098,.096],[.104,.134],[.097,.134],[.092,.11],[.09,.086]],0xfff1cc)
 ring(0,.159,0,.101,.0036,brass)
 ring(0,.043,0,.056,.005,jade)
 for(let j=0;j<16;j++){
  let a=j*TAU/16
  ell(.097*cos(a),.114,.097*sin(a),.006,.015,.009,j%2?jade:0x557e86,12,-a,9)
 }
 ring(0,.14,0,.099,.004,jade)
 cyl(0,.136,0,.095,.002,0x734021,.095,36,14)
 strand([[.091,.133,0],[.144,.144,0],[.164,.118,0],[.15,.082,0],[.082,.063,0]],.011,porcelain,12,16,8)
 movable('茶杯',x,y,z,.356,.169,room)
}
function kettle(x,y,z){
 spin(x,y,z,[[.084,.003],[.119,.024],[.147,.071],[.152,.116],[.143,.158],[.124,.194],[.097,.211],[.098,.221],[.064,.237],[0,.238]],0x377469)
 ring(x,y+.018,z,.109,.008,bronze);ring(x,y+.21,z,.098,.007,brass)
 ell(x,y+.254,z,.028,.024,.028,brass,13)
 for(let j=0;j<19;j++){
  let a=j*TAU/19
  ell(x+.15*cos(a),y+.111,z+.15*sin(a),.005,.039,.006,0x659787,12,-a,8)
 }
 gridMesh(20,13,(u,v)=>{
  let r=.051-.026*v+.01*pow(v,7)
  return [x-.102-.17*v+r*cos(TAU*u)*v,y+.083+.14*v*v+r*cos(TAU*u)*(1-v),z+r*sin(TAU*u)]
 },0x497f79)
 for(let s of [-1,1])ell(x,y+.188,z+s*.111,.031,.03,.033,brass,13)
 strand([[x,y+.19,z-.119],[x,y+.355,z-.132],[x,y+.42,z-.071],[x,y+.426,z+.072],[x,y+.353,z+.134],[x,y+.19,z+.119]],.014,0x532e1a,3,26,7)
 for(let j=-8;j<=8;j++)rod([x,y+.423,j*.009+z],[x,y+.423,j*.009+z+.007],.017,0xca9351,.017,9,11)
}
function turnedLamp(x,y,z){
 spin(x,y,z,[[0,.004],[.16,.004],[.16,.023],[.14,.042],[.11,.052],[.082,.062],[.068,.094],[.099,.131],[.091,.177],[.046,.221],[.025,.27],[.023,.359]],0x997141,13)
 for(let [h,r] of [[.028,.151],[.068,.082],[.218,.051],[.263,.033]])ring(x,y+h,z,r,.008,brass)
 for(let i=0;i<56;i++){
  let p=(n,v)=>{
   let a=TAU*n/56,r=.251+(n%2)*.014-.112*v
   return [x+cos(a)*r,y+.306+.292*v,z+sin(a)*r]
  }
  B.quad(p(i,0),p(i+1,0),p(i+1,1),p(i,1),i%2?0xf8daa0:0xe0b87b,9)
 }
 ring(x,y+.306,z,.262,.009,0x96502b)
 ring(x,y+.597,z,.149,.007,brass)
 cyl(x,y+.58,z,.019,.057,bronze)
 ell(x,y+.647,z,.023,.021,.023,brass,13)
 rod([x+.157,y+.323,z],[x+.151,y+.126,z],.003,brass)
 ell(x+.151,y+.121,z,.012,.02,.012,brass,13)
 hit('台灯 · 切换灯光',x,y+.32,z,.49,.66,.49,toggleLights)
}
function bolster(x,y,z,w,h,d,color){
 const r=min(w,h,d)*.33
 const shape=new T.BoxGeometry(w,h,d,16,9,14).toNonIndexed(),a=shape.attributes.position
 let ids=new Map()
 for(let i=0;i<a.count;i++){
  let v=V().fromBufferAttribute(a,i),id=v.toArray().join(',')
  if(!ids.has(id)){
   let center=V(clamp(v.x,r-w*.5,w*.5-r),clamp(v.y,r-h*.5,h*.5-r),clamp(v.z,r-d*.5,d*.5-r))
   v.sub(center).normalize().multiplyScalar(r).add(center)
   let puff=cos(PI*v.z/d)*cos(PI*v.x/w)
   v.y+=.021*puff+.008*sin(9*v.x+z)*cos(9*v.z)
   let c=shade(color,.97+.066*cos(v.z*12.5)+.032*sin(v.y*11.))
   ids.set(id,B.vert([x+v.x,y+v.y,z+v.z],c,11))
  }
  B.idx.push(ids.get(id))
 }
 shape.dispose()
}
let kitten
function sleepingCat(){
 if(B.k.length)finish(room)
 const root=new T.Group(),paws=[],ears=[],eyesOpen=[]
 root.position.set(.148,F,-4.128)
 room.add(root)
 function piece(x=.148,y=F,z=-4.128,parent=root){
    let m=finish(parent,false)
    m.geometry.translate(-x,-y,-z)
    m.position.set(x-.148,y-F,z+4.128)
    return m
 }

 let x=-.169,y=F+.199,z=-3.968
 const ivory=0xffedc9,black=0x3b2a23,calico=0xb9662d
 ell(.148,F+.226,-4.128,.409,.206,.266,ivory,15,0,28)
 ell(.263,F+.307,-4.165,.24,.141,.215,calico,15,-.28,20)
 ell(.412,F+.246,-4.078,.116,.132,.173,black,15,-.28,16)
 const torso=piece()
 for(let side of [-1,1]){
  ell(x+side*.111,F+.085,z+.101,.081,.053,.135,ivory,15,side*.41)
  for(let j of [-1,1])ell(x+side*.166+j*.019,F+.097,z+.219,.004,.009,.006,0xdba17c)
 }
 const folded=piece()
 const head=new T.Group();root.add(head)
 for(let side of [-1,1]){
  let S=x+side*.115
  let a=[x+side*.047,y+.094,z+.042],b=[x+side*.174,y+.226,z-.013],d=[x+side*.165,y+.011,z+.069],back=[x+side*.12,y+.026,z-.108]
  let col=side===1?black:calico
  B.tri(a,b,d,col,15);B.tri(a,b,back,col,15);B.tri(back,b,d,col,15)
  B.tri([x+side*.092,y+.096,z+.057],[x+side*.163,y+.194,z+.016],[x+side*.149,y+.066,z+.064],0xdf9375,15)
  ears.push(piece(S,y+.088,z,head))
  ell(x+side*.071,y+.026,z+.154,.034,.039,.014,0x698540,15,0,14)
  ell(x+side*.071,y+.026,z+.167,.019,.035,.008,0x231d22,15,0,12)
  ell(x+side*.065,y+.042,z+.176,.008,.008,.004,0xfffbee,12,0,8)
  eyesOpen.push(piece(x+side*.071,y+.011,z+.154,head))
 }
 ell(x,y,z,.191,.154,.171,ivory,15,0,26)
 for(let s of [-1,1]){
  let c=s===1?black:calico
  ell(x+s*.098,y+.065,z-.033,.09,.096,.13,c,15,-s*.21)
  ell(x+s*.039,y-.031,z+.156,.052,.039,.027,0xfff4d2,15)
  strand([[x+s*.036,y+.021,z+.168],[x+s*.069,y+.011,z+.161],[x+s*.101,y+.023,z+.143]],.0055,black,0,9,5)
  for(let j=-1;j<=1;j++)strand([[x+s*.05,y-.036,z+.175],[x+s*.159,y-.021+j*.027,z+.184],[x+s*.228,y-.026+j*.053,z+.157]],.00145,0xffe7c4,0,6,3)
 }
 B.tri([x-.022,y-.016,z+.187],[x+.022,y-.016,z+.187],[x,y-.037,z+.193],0xb35e51)
 piece(x,y,z,head)
 for(let m of head.children)m.position.sub(V(x-.148,y-F,z+4.128))
 head.position.set(x-.148,y-F,z+4.128)
 let path=new T.CatmullRomCurve3([V(.428,F+.174,-4.169),V(.528,F+.127,-4.037),V(.333,F+.09,-3.884),V(.137,F+.092,-3.852),V(.036,F+.107,-3.899)])
 for(let i=0;i<9;i++)strand([0,.5,1].map(j=>path.getPoint((i+j)/9).toArray()),.057,[calico,0xd18f53,black,ivory][i%4],15,5)
 ell(.036,F+.107,-3.899,.059,.058,.06,ivory,15)
 const tail=piece(.428,F+.174,-4.169)
 for(let a of [-1,1])for(let b of [-1,1]){
   let col=a*b<0?ivory:a>0?calico:black
   ell(.002,-.07,0,.075,.157,.061,col,15,0,13)
   ell(-.024,-.21,0,.052,.138,.049,ivory,15,0,13)
   ell(-.054,-.314,0,.086,.048,.061,ivory,15,0,12)
   paws.push({m:finish(root,false),a,b})
 }
 let tailUp=new T.Group();root.add(tailUp)
 for(let i=0;i<10;i++){
   let at=k=>[.13*sin(k*.314)+.016*k,.051*k,.022*sin(k*.628)]
   rod(at(i),at(i+1),.049-i*.0009,[calico,calico,black,ivory][i%4],.051-i*.001,9,15)
 }
 ell(.159,.506,0,.042,.045,.043,ivory,15,0,8)
 finish(tailUp,false)
 const action=hit('摸摸小猫',.07,F+.24,-4.05,.98,.53,.84,()=>{
   kitten.wake=5
   kitten.delay=.95
   if(!catTrip.follow&&!catTrip.returning)kitten.toPorch=kitten.travel<.5&&!U.wet.value
   toast('呼噜噜……');if(audioOn)purr()
 })
 kitten={root,head,ears,eyesOpen,tail,tailUp,torso,folded,paws,action,wake:0,delay:0,travel:0,toPorch:false,dwell:0,stride:0,stand:0,heading:0}
}
