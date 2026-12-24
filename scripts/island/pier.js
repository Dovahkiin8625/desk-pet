// Walkable jetty, mooring ropes, a hand-lettered route board and dinghy.
const jetX=6.21,jetY=.604
const jetOffset=2.25
for(let i=-9;i<23;i++){
 let z=jetOffset+14.81+i*.255
 box(jetX,jetY-.062,z,rand(1.674,1.783),.129,.241,shade(0xaa7643,rand(.72,1.21)))
 for(let s of [-1,1])cyl(jetX+.648*s,jetY,z,.024,.009,0x534334,.024,7)
}
hit('前往南湾码头',jetX,.62,18.95,1.73,.32,7.94,()=>{switchPlace(6);startLook()})
surface(jetX,18.73,jetY,1.69,8.16)
function line(a,b,dip,r=.017,c=0xc69961){
 let prev=a
 for(let i=1;i<=16;i++){
  let t=i/16,p=b.map((v,j)=>mix(a[j],v,t))
  p[1]-=4*dip*t*(1-t)
  rod(prev,p,r,c,r,5);prev=p
 }
}
for(let s of [-1,1]){
 let x=jetX+s*.888
 box(x,jetY-.19,18.79,.126,.248,8.35,beam)
 for(let i=-1;i<5;i++){
  let z=jetOffset+14.868+i*1.389
  cyl(x,-4.68,z,.123,5.95,cedar,.099)
  cyl(x,1.268,z,.098,.008,oak)
  for(let k=0;k<4;k++)cyl(x,1.054+k*.031,z,.119,.029,k%2?0xb99662:0xdcb780)

 }
}
for(let j=0;j<3;j++){
 let x=5.779+.145*j,z=jetOffset+19.63
 for(let i=0;i<26;i++){
  let a=i*TAU/26,b=a+TAU/26
  rod([x+.167*cos(a),.642+j*.021,z+.252*sin(a)],[x+.167*cos(b),.642+j*.021,z+.252*sin(b)],.023,0xcfaa76,.023,5)
 }
}
function lettering(x,y,z,w,h,text,color=0xfdeabc,side=0){
 let c=document.createElement('canvas');c.width=768;c.height=144
 let g=c.getContext('2d')
 g.fillStyle='#fff';g.font='bold 84px KaiTi,STKaiti,serif';g.textAlign='center';g.textBaseline='middle'
 g.fillText(text,384,79,716)
 let mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,color,depthWrite:false})
 let m=new T.Mesh(new T.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.y=side;island.add(m)
}
const signX=4.32,signZ=14.63,signY=ground(signX,signZ)
cyl(signX,signY-.17,signZ,.09,2.21,bark)
for(let j=0;j<2;j++){
 let y=signY+1.681-.42*j,x=signX+(j?-.069:.081),c=j?0x92522a:0x275d59
 box(x,y,signZ,1.714,.386,.19,c)
 for(let s of [-1,1])cyl(x+s*.73,y+.12,signZ,.026,.081,0xe8bb6d)
 for(let s of [-1,1])lettering(x,y,signZ+s*.097,1.614,.31,j?'北 ↑ 栖风岛':'南 ↓ 南湾码头',0xffefc5,s<0?PI:0)
}
hit('航行指示牌',signX,signY+1.32,signZ,1.79,1.49,.23,()=>toast('南湾码头 · 东南方向是外海，北面通往木屋'))
function housePlaque(x,y,z,label){
 box(x,y,z,.72,.26,.082,bark)
 lettering(x,y,z+.044,.67,.244,label)
}
housePlaque(-4.02,F+2.54,-.85,'客 厅')
housePlaque(-7.804,F+2.238,-.556,'厨 房')
housePlaque(-.21,F+2.27,-3.808,'书 房')
housePlaque(-.85,F+2.488,-.88,'卧 室')
for(let i=0;i<343;i++){
 let a=rand(-.19,2.47),r=shoreRadius(a)-rand(.48,6.8),x=cos(a)*r,z=sin(a)*r,y=ground(x,z)
 if(y<.09||y>1.646||abs(x-jetX)<.94&&z>14)continue
 let s=rand(.015,.071)
 lump(x,y+.013,z,s,s*.46,s*.79,pick([0xd9b88b,0xe4c899,0xf4e2c7,0x9b8973]),7,0,.13)
 if(i%9===0){
  for(let j=0;j<5;j++)rod([x,y+.041,z],[x+.114*cos(j*TAU/5),y+.024,z+.114*sin(j*TAU/5)],.033,0xd77e45,.009,5)
 }
}
finish()
for(let [x,y,z] of [[5.324,1.26,20.428+jetOffset],[signX,signY+2.02,signZ]]){
 cyl(x,y,z,.146,.06,beam)
 cyl(x,y+.06,z,.091,.289,0xe4c592,.105,8,8)
 for(let i=0;i<4;i++)cyl(x+.095*cos(i*PI/2),y+.053,z+.095*sin(i*PI/2),.015,.31,bark)
 cyl(x,y+.355,z,.168,.106,0x314440,.044)
 lanterns.push(V(x,y+.17,z))
}
finish()
let keel=(s,i,r)=>{
 let t=i/22
 return [s*(.072+.702*pow(sin(PI*(t*.81+.19)),.77))*(.454+.546*r),-.158+.592*r+.163*pow(t,5)+.052*cos(2*PI*t),-1.576+t*3.244]
}
for(let s of [-1,1])for(let i=0;i<22;i++){
 for(let j=0;j<6;j++){
  let p=k=>keel(s,i+k,j/6),q=k=>keel(s,i+k,(j+1)/6)
  B.quad(p(0),p(1),q(1),q(0),[0x75492f,0x67442d,0x1c6564,0x237c74,0xffedbf,0x1c5655][j])
  rod(q(0),q(1),j===5?.048:.009,j===5?oak:bark,undefined,5)
 }
 let b0=keel(s,i,.514),b1=keel(s,i+1,.514)
 B.quad([0,b0[1],b0[2]],b0,b1,[0,b1[1],b1[2]],shade(0x995d32,i%2?.91:1.079))
 if(i%4===0)rod(keel(s,i,0),keel(s,i,1),.032,cedar)
 B.quad(keel(-1,i,0),keel(-1,i+1,0),keel(1,i+1,0),keel(1,i,0),bark)
}
for(let i of [0,22])B.quad(keel(-1,i,0),keel(1,i,0),keel(1,i,1),keel(-1,i,1),0x37645b)
for(let i of [3,9,16]){
 let a=keel(1,i,.81)
 box(0,a[1],a[2],a[0]*2,.087,.298,oak)
}
const skiff=finish(island,false)
skiff.position.set(8.12,0,18.84+jetOffset)
line([7.09,1.06,17.66+jetOffset],[7.64,.49,17.599+jetOffset],.126)
let mooring=finish()
let rocking=0
const embark=hit('登船出海',8.12,.272,21.09,1.54,1.05,3.26,()=>boardSkiff())
const oars=[]
for(let side of [-1,1]){
 rod([0,0,-.49],[0,0,1.39],.036,0xb98b53)
 box(0,0,1.31,.172,.057,.541,0xe0ad71)
 box(0,0,1.52,.176,.059,.051,0x337e77,12)
 let o=finish(skiff,false);oars.push(o)
}
function swayBoat(dt){
 let {x,z,angle:a,active,speed}=voyage,dx=sin(a),dz=cos(a)
 skiff.position.set(x,seaY(x,z)*.78+.026*sin(now*1.39),z)
 skiff.rotation.order='YXZ';skiff.rotation.y=a
 skiff.rotation.z=(seaY(x+.62*dz,z-.62*dx)-seaY(x-.62*dz,z+.62*dx))*.39+.021*cos(now*1.84)
 skiff.rotation.x=(seaY(x-dx,z-dz)-seaY(x+dx,z+dz))*.29+.012*sin(now*2.11)
 mooring.visible=!active
 embark.p.copy(skiff.position);embark.p.y+=.293
 U.hullPose.value.set(x,z,dx,dz)
 U.knot.value=active?speed:0
 for(let j=0;j<2;j++){
  let o=oars[j],s=j?1:-1
  if(!active){o.position.set(s*.37,.456,-.39);o.rotation.set(0,PI+s*.076,0)}
  else{
   o.position.set(s*.704,.459,-.48)
   let k=voyage.stroke,v=clamp(abs(speed)*.32)
   o.rotation.order='YXZ'
   o.rotation.set(.223+.239*v*sin(k),s*(1.56+.548*v*cos(k)),.316*v*sin(k))
  }
 }
}
