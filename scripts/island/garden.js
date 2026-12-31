// Irregular flagstones follow the fall of the path to the inlet.
function flag(x,z,w,d){
 let y=ground(x,z)+.044,h=.115
 let path=[[1,-.72],[.76,-1],[-.75,-1],[-1,-.71],[-1,.81],[-.78,1],[.74,1],[1,.71]]
 let points=path.map(([u,v])=>{
  let xx=x+(u+rand(-.052,.052))*w*.5,zz=z+(v+rand(-.052,.052))*d*.5
  return [xx,ground(xx,zz)+rand(.023,.061),zz]
 })
 let c=shade(pick([0xcab79b,0xbba98c,0xdbc7a6,0xcdbba0]),rand(.9,1.12))
 for(let i=0;i<8;i++){
  let a=points[i],b=points[(i+1)%8]
  B.tri([x,y,z],a,b,c,7)
  B.quad(a,[a[0],a[1]-h,a[2]],[b[0],b[1]-h,b[2]],b,0x85705a,7)
 }
}
for(let j=0;j<18;j++){
 let z=.97+.68*j
 for(let x=-7+rand(-.84,0);x<9;){
  let w=rand(.59,1.34),u=x+w*.5
  if((pathDist(u,z)<rand(-.1,.22)||z<2.1&&u<0)&&!(z<3.45&&u>-5.63&&u< -2.41))flag(u,z,w-.033,.655)
  x+=w
 }
}
function stoneLamp(x,z,s=1){
 let y=ground(x,z),c=0x968666
 box(x,y+.13*s,z,.79*s,.26*s,.79*s,c,7)
 box(x,y+.31*s,z,.61*s,.15*s,.61*s,0x756a50,7)
 cyl(x,y+.35*s,z,.254*s,.79*s,c,.165*s,8,7)
 cyl(x,y+1.05*s,z,.18*s,.175*s,c,.45*s,8,7)
 box(x,y+1.24*s,z,.78*s,.115*s,.78*s,0x796a53,7)
 box(x,y+1.57*s,z,.45*s,.57*s,.45*s,0xffe1a4,8)
 for(let a of [-1,1])for(let b of [-1,1])box(x+.22*a*s,y+1.56*s,z+.22*b*s,.069*s,.58*s,.069*s,bark)
 cyl(x,y+1.84*s,z,.63*s,.25*s,0x615a46,.19*s,6,7)
 cyl(x,y+2.07*s,z,.14*s,.36*s,c,.041*s,7,7)
 stamp(x,z,1,1,null)
 lanterns.push(V(x,y+1.53*s,z))
 hit('石灯 · 点亮或熄灭',x,y+s,z,s,2.48*s,s,toggleLights).observe=true
}
stoneLamp(-1.04,5.18,.87);stoneLamp(4.15,4.73,.91)
stoneLamp(-5.96,1.99,.79);stoneLamp(6.69,-.09,.67)
const gardenRails=[]
function fence(x,z,a,count){
 gardenRails.push([x,z,cos(a),sin(a),count*1.22])
 let dx=cos(a),dz=sin(a)
 for(let j=0;j<=count;j++){
  let X=x+dx*j*1.22,Z=z+dz*j*1.22,Y=ground(X,Z)
  box(X,Y+.58,Z,.162,1.28,.162,cedar,3,-a)
  for(let k of [.78,.89,1.08])cyl(X,Y+k,Z,.126,.045,beam)
  if(j===count)break
  for(let v of [.41,.95])rod([X,Y+v,Z],[X+dx*1.22,ground(X+dx*1.22,Z+dz*1.22)+v,Z+dz*1.22],.065,oak)
  for(let i=1;i<7;i++){
   let u=X+dx*i*.174,v=Z+dz*i*.174
   box(u,ground(u,v)+.49,v,.129,rand(.77,1.09),.09,shade(oak,rand(.5,1.23)),3,-a)
  }
 }
}
fence(-9.89,3.78,.74,5);fence(3.58,8.21,-.52,4);fence(7.818,5.785,-.91,4);fence(-10.76,3.91,-1.56,5)
finish()
function petals(x,y,z,r,c,t=4){
 let a=rand(0,TAU),u=r*cos(a),v=r*sin(a),d=r*rand(.38,1.12)
 if(t===4){
  let k=B.vert([x-u,y,z-v],C(c),t)
  let p=shade(c,1.06)
  for(let [i,j,h] of [[-.51,.69,.77],[.17,.88,1.],[.96,.39,.61],[.89,-.49,-.37],[.07,-.79,-.68],[-.66,-.475,-.38]]){
   B.vert([x+i*u+j*v,y+d*h,z+i*v-j*u],p,t)
  }
  B.idx.push(k,k+1,k+6,k+1,k+2,k+6,k+6,k+2,k+5,k+2,k+4,k+5,k+2,k+3,k+4)
  return
 }
 B.quad([x-u,y,z-v],[x+v,y+d,z-u],[x+u,y,z+v],[x-v,y-d*.69,z+u],c,t)
}
const blossoms=[0xfcc2ce,0xffd5d5,0xffe2dd,0xf7adbc,0xffc9cb,0xffecdf]
function cluster(x,y,z,r){
 if(x-r<3.58&&z<-.18&&y-r*.72<7.54){x+=.805;y+=.719}
 lump(x,y,z,r*.78,r*.47,r*.79,shade(pick(blossoms),.83),4,1,.23)
 for(let i=0;i<173;i++){
  let a=rand(0,TAU),u=rand(-1,1),k=sqrt(1-u*u),w=rand(.68,1.18)*r
  let X=x+w*k*cos(a),Y=y+w*u*.61,Z=z+w*k*sin(a)
  petals(X,Y,Z,r*rand(.046,.141),shade(pick(blossoms),.96+.26*u))
  if(i%3===0)petals(X+.064,Y+.081,Z+.09,.061,0xfff5ea)
 }
}
const tx=6.45,tz=-5.13
function limb(nodes,r,r1,c,rings=9){
 const path=new T.CatmullRomCurve3(nodes.map(p=>V(...p))),steps=nodes.length*2+1
 const {normals,binormals}=path.computeFrenetFrames(steps,false)
 let centers=Array.from({length:steps+1},(_,i)=>path.getPointAt(i/steps))
 gridMesh(rings,steps,(u,v)=>{
  let i=Math.round(v*steps),a=TAU*u
  let R=mix(r,r1,v)*(1+.07*sin(5*a+v*.82)+.04*cos(a*3-v*1.1)+.069*cos(v*8))
  return centers[i].clone().addScaledVector(normals[i],R*cos(a)).addScaledVector(binormals[i],R*sin(a)).toArray()
 },c,17)
}
function branch(x,y,z,dx,dy,dz,r,n){
 let a=[x,y,z],b=[x+dx*.43+rand(-.16,.16),y+dy*.57,z+dz*.44+rand(-.16,.16)],c=[x+dx,y+dy,z+dz]
 limb([a,b,c],r,r*.64,n===2?0x644333:0x6c4834,n===2?14:8)
 if(n===0){cluster(...c,rand(.49,1.10));return}
 for(let j=0;j<(n===2?3:2);j++){
  let angle=rand(0,TAU),l=rand(.38,1.09)
  branch(...c,dx*.28+cos(angle)*l,rand(.21,1.22),dz*.28+sin(angle)*l,r*.55,n-1)
 }
}
for(let i=0;i<10;i++){
 let a=TAU*i/10
 limb([[tx+.11,H+.81,tz],[tx+.44*cos(a),H+.275,tz+.47*sin(a)],[tx+rand(.85,1.38)*cos(a),H-.15,tz+sin(a)]],.248,.05,0x664332,12)
}
limb([[tx,H-.3,tz],[tx+.035,H+.44,tz],[tx+.217,H+.97,tz-.04],[tx+.29,H+1.5,tz-.11],[tx+.44,H+2.53,tz-.207],[tx+.31,H+3.36,tz]],.508,.141,0x684530,18)
for(let j=0;j<11;j++){
 let a=TAU*j/11,r=j<8?rand(1.31,2.27):rand(.14,.93)
 branch(tx+.29,H+1.5,tz-.11,r*cos(a),j<8?rand(1.2,2.91):rand(3.28,4.26),r*sin(a),rand(.122,.258),2)
}
for(let i=0;i<48;i++){
 let a=rand(0,TAU),v=rand(.18,2.6),X=tx+cos(a)*v,Y=H+rand(5.42,7.12)-v*v*.19,Z=tz+sin(a)*v
 limb([[tx+.31,H+3.29,tz],[mix(tx+.31,X,.41)+.2*sin(i),mix(H+3.29,Y,.5),mix(tz,Z,.55)],[X,Y,Z]],.066,.019,0x644434,6)
 cluster(X,Y,Z,rand(.51,1.08))
}
stamp(tx,tz,2,2,null,.67)
hit('轻摇树梢',tx,H+4.09,tz,5.76,6.41,5.48,()=>{burst=1; chime(784)})
const cherry=finish()
const frontCherry=cherry.clone()
const frontRoot=V(-8.19,ground(-8.19,4.585),4.585)
frontCherry.scale.setScalar(.67);frontCherry.rotation.y=1.21
frontCherry.position.copy(frontRoot).sub(V(tx,H,tz).multiplyScalar(.67).applyAxisAngle(V(0,1,0),1.21))
island.add(frontCherry)
hit('轻摇门前樱树',frontRoot.x,H+3.24,frontRoot.z,3.89,4.83,3.72,()=>{burst=1;chime(784)}).observe=true
const fieldShrubs=[]
function bush(x,y,z,r){
 fieldShrubs.push([x,y,z,r])
 stamp(x,z,r*1.4,r*1.4,null,.58)
 for(let i=0;i<5;i++){
  let dx=x+rand(-.4,.4)*r,dz=z+rand(-.4,.4)*r
  lump(dx,y+r*.18,dz,r*.29,r*.28,r*.29,pick([0x566c23,0x667c32,0x72872a]),5,0,.21)
 }
}
for(let j=0;j<267;j++){
 let x=rand(-15,15),z=rand(-12,12),e=edge(x,z)
 if(onCape(x,z)||z< -7.2||e<.23||e>3.73&&rand()<.71||pathDist(x,z)<1.12||z<.98&&z>-7.2&&x>-10.74&&x<4.8||ground(x,z)<2.96)continue
 bush(x,ground(x,z),z,rand(.32,.95))
}
for(let [x,z] of [[-6.3,3.81],[-6.34,6.5],[-.204,5.84],[5,4],[8,2.83],[4.94,.38],[3.8,1.31],[-6.4,1.22],[-8,2.92],[8.2,-2.68],[8.4,-5],[6.84,-5.38],[-10.94,.38]]){
 for(let j=0;j<5;j++){
  let a=x+rand(-.92,.81),b=z+rand(-.42,.45)
  bush(a,ground(a,b),b,rand(.37,.79))
 }
}
finish()
for(let i=0;i<755;i++){
 let x=rand(-13.1,13.8),z=rand(-10,14),y=ground(x,z)
 if(y<.05||x>-10&&x<4.62&&z>-.9&&z<1.2)continue
 let s=rand(.021,.108)*(y<2.51?.36:pathDist(x,z)<0?.39:1.18)
 lump(x,y+.027,z,s*1.27,s*.68,s,shade(0xb39e79,rand(.5,1.6)),7)
}
finish(island,false)
function pot(x,y,z,s,parent=island){
 spin(0,0,0,[[0,0],[.183,0],[.201,.022],[.199,.051],[.179,.064],[.283,.386],[.304,.404],[.327,.413],[.331,.431],[.331,.49],[.328,.508],[.314,.52],[.296,.509],[.286,.441]].map(([r,h])=>[r*s,h*s]),0xb86b3f,16,32)
 cyl(0,.461*s,0,.297*s,.009*s,0x4f3827,.297*s,24,7)
 ring(0,.074*s,0,.187*s,.009*s,0xe6a35e,12,24)
 ring(0,.411*s,0,.316*s,.009*s,0xf1bd76,12,30)
 ring(0,.489*s,0,.329*s,.006*s,0xf4be7f,12,30)
 for(let i=0;i<20;i++){
  let a=TAU*i/20,dx=cos(a),dz=sin(a)
  ell(dx*.329*s,.45*s,dz*.329*s,.005*s,.018*s,.011*s,0xffda95,12,-a,6)
  let rad=.21+.041*sin(i*81)
  ell(dx*rad*s,.47*s,dz*rad*s,.025*s,.019*s,.035*s,i%3?0x704b2f:0xa8845b,7,-a,6)
 }
 let c=pick([0xff9b79,0xffd257,0xa6abff,0xffc1cf])
 for(let j=0;j<20;j++){
  let a=rand(0,TAU),w=rand(.064,.38)*s,X=w*cos(a),Z=w*sin(a),h=rand(.62,1.08)*s
  rod([0,.46*s,0],[X,h,Z],.009*s,0x586925,.005*s,6,5)
  const leafTint=pick([0x869c3d,0x6e872c,0x546a23])
  rand();rand()
  const decorSeed=seed
  for(let i=0;i<2;i++){
   let t=i?.39:.71,A=a+1.37*(i===0?1:-1)+rand(-.52,.52),l=rand(.141,.26)*s,width=l*.63,dx=cos(A),dz=sin(A)
   const leaf=(u,v)=>{
    let side=(u-.5)*width*pow(max(0,sin(pow(v,.784)*PI)),.725)
    return [X*t+l*dx*v+side*dz,mix(.46*s,h,t)+l*(.376*sin(v*PI)-.113*v)-abs(side)*.554,Z*t+l*dz*v-side*dx]
   }
   gridMesh(2,6,leaf,(u,v)=>shade(leafTint,.78+.51*v+.13*sin(PI*u)),5)
   if(j%2)strand([leaf(.5,0),leaf(.5,.3),leaf(.5,.58),leaf(.5,.91)],.0022*s,0xb1bf53,5,5,3)
  }
  if(j%2){
   for(let k=0;k<8;k++){
    let ang=k*PI/4
    gridMesh(2,5,(u,v)=>{
     let d=v*.109*s,q=(u-.5)*.069*s*pow(max(sin(PI*v),0),.56)
     return [X+d*cos(ang)-q*sin(ang),h+d*(.24-.43*sin(v*3.1)+.217*cos(ang+a))+abs(q)*.33,Z+d*sin(ang)+q*cos(ang)]
    },(u,v)=>shade(c,.82+.34*v),6)
   }
   ell(X,h+.009*s,Z,.035*s,.022*s,.034*s,0xffbf21,6,0,9)
  }else ell(X,h,Z,.022*s,.034*s,.022*s,c,6,0,7)
  seed=decorSeed
 }
 movable('花盆',x,y,z,.85*s,1.1*s,parent)
 
}
for(let a of [[-1.83,H,2.53,1],[2.97,H,2.,1.05],[-5.695,ground(-5.695,5.836),5.836,1.02],[5.79,H,.58,1.16],[-6.39,floorY,.27,.96],[4.11,floorY,-.17,.85],[7.92,H,1.48,1.07],[-6.59,H,2,.85]])pot(...a)
// Low sprays break the cliff edge and catch the afternoon light.
for(let k=0;k<163;k++){
 let angle=rand(0,TAU),r=rand(13.15,15.53),x=r*cos(angle),z=r*sin(angle)/1.17,y=ground(x,z)
 if(onCape(x,z)||z< -6.75||y<2.93||z>8&&x>1.55&&x<10.73)continue
 for(let j=0;j<34;j++){
  let a=rand(0,TAU),l=rand(.008,.68),X=x+cos(a)*l,Z=z+sin(a)*l,Y=min(y+.24,ground(X,Z)+.28)
  petals(X,Y,Z,rand(.047,.179),pick([0x889031,0x8d9e2e,0x6f8820,0xbabd32]),5)
  if(j%5===0)petals(X,Y+.085,Z,.064,0xffd052,6)
 }
}
for(let k=0;k<79;k++){
 let x=rand(-.05,5.26),z=1.04
 if(x<2.85)continue
 let len=rand(.35,1.27)
 for(let j=0;j<11;j++){
  let y=floorY-.27-len*j/11
  petals(x+rand(-.09,.09),y,z+rand(.01,.16),rand(.054,.131),pick([0x78882d,0x65912f,0xa8a535]),5)
  if(rand()<.1)petals(x,y,z+.23,.069,0xffd34d,6)
 }
}
for(let k=0;k<647;k++){
 let x=tx+rand(-4.33,3.25),z=tz+rand(-2.61,5.73)
 if(x<5.29)continue
 petals(x,ground(x,z)+.045,z,rand(.021,.07),pick(blossoms),4)
}
finish()
buildLand()

