// Lantern glasshouse, citrus grove and a swing looking east across the cove.
const capeSeed=seed,cape=new T.Group()
seed=9174;island.add(cape)
for(let i=0;i<=113;i++){
 let a=TAU*i/114,x=11.29+11.91*cos(a),z=-5.36+9.09*sin(a)
 if(x<8.96||x<15&&z>0||z< -10&&x<11.56)continue
 let e=capeEdge(x,z),y=ground(x,z)
 if(e< -1.67||y< -1.27)continue
 let w=rand(.51,1.49),h=rand(.81,1.89)
 riverRock(x,.89+rand(-.57,.35),z,w,h,w*.93,i%4>0)
 stamp(x,z,w,w,h*.31)
}
depthTex.needsUpdate=true
for(let j=0;j<18;j++){
 let x=5.035+.474*j,z=-8.39+.96*sin(.47*x)
 flag(x,z,.468,rand(.69,1.01))
}
for(let i=0;i<23;i++){
 let z=2.46-i*.449,x=12.29-.61*cos(z*.66)
 flag(x,z,rand(.75,1.06),.434)
}
for(let i=0;i<15;i++)flag(12.87+.421*i,-1.63+sin(i*.46)*.115,.379,rand(.69,.983))
for(let i=0;i<6;i++)flag(16.56,-2.05-i*.331,1.38,.32)
const citrusTrees=[]
function orangeTree(x,z,s){
 const y=ground(x,z)-.13
 limb([[x,y,z],[x+.076,y+s,z],[x-.21,y+1.74*s,z-.116]],.117*s,.042*s,0x794d38)
 for(let j=0;j<7;j++){
  let a=j*2.4,r=j?.74*s:0,X=x+r*cos(a),Z=z+r*sin(a),Y=y+(j?1.79+rand(-.17,.65):2.61)*s
  rod([x,y+.79*s,z],[X,Y,Z],.057*s,0x805635,.027,7,17)
  let c=pick([0x538e43,0x619536,0x78a534,0x678d2e])
  lump(X,Y,Z,.72*s,.554*s,.803*s,c,5,1,.2)
  for(let i=0;i<109;i++){
   let t=rand(0,TAU),v=rand(-1.43,1.35),d=rand(.62,.92)*s
   let u=X+d*cos(t)*cos(v),h=Y+d*.75*sin(v),w=Z+d*sin(t)*cos(v)
   ell(u,h,w,s*.148,s*.062,s*.089,shade(c,rand(.78,1.39)+.28*v),5,-t,5)
   if(i%14===0){
    ell(u,h-.1*s,w,.102*s,.103*s,.105*s,i%4?0xffb22a:0xff8717,12,0,9)
    ell(u+.034,h+.015*s,w,.065*s,.018*s,.03*s,0x498530,5,t,6)
   }
  }
 }
 const tree={time:-99,busy:false}
 tree.action=hit('摘一颗柑橘',x,y+1.89*s,z,2.1*s,1.68*s,2.06*s,()=>{
  if(tree.busy)return
  if(now-tree.time<40){toast('这棵树的柑橘还没熟');return}
  tree.busy=true
  gatherFood('citrus','采摘了',x,y+s,z).then(ok=>{tree.busy=false;if(ok)tree.time=now})
 })
 citrusTrees.push(tree)
}
for(let p of [[10.15,-6.31,.92],[10.09,-1.24,1.17],[14.91,1.73,.91],[18.14,.71,.76],[13.19,-10.81,.86],[20.39,-9.38,.84],[10.93,-10.36,.78],[7.03,-10.29,.81]])orangeTree(...p)
const gx=16.56,gz=-6.53,ivory=0xfff4d4,sage=0x498278,copper=0xb17545
// Semi-transparent glass panels on a continuous arched roof, open on the garden side.
const panes=new Batch(),paneColor=C(0xcef9ff)
const arch=(a,z)=>[gx-2.24*cos(a),H+2.03+1.604*sin(a),z]
for(let i=0;i<17;i++)box(gx,H+.033,gz-2.52+i*.315,4.54,.089,.304,i%2?0xd1a978:0xdebb89)
for(let s of [-1,1]){
 let z=gz+2.625*s
 block(gx+2.24*s,gz,.084,5.26)
 box(gx+2.24*s,H+.203,gz,.144,.504,5.36,sage,16)
 for(let k=0;k<=8;k++){
  let a=PI*k/8
  rod([gx+2.24*s,H+.42,gz-2.625+k*.65625],[gx+2.24*s,H+2.041,gz-2.625+k*.65625],.033,ivory,.033,7,16)
  if(k<8)rod(arch(a,z),arch(a+PI/8,z),.059,sage,.059,7,16)
  if(s>0)rod(arch(a,z),arch(a,z-5.25),.032,ivory,.032,7,16)
 }
 for(let j=0;j<8;j++){
  let x=gx-2.24+j*.56,h=H+2.03
  let high=t=>H+2.03+1.604*sqrt(max(0,1-((t-gx)/2.24)**2))
  if(s===1&&(j===3||j===4))continue
  box(x+.28,H+.231,z,.549,.44,.112,sage,16)
  for(let u of [x,x+.56])rod([u,H+.28,z],[u,high(u),z],.037,ivory,.037,7,16)
  panes.quad([x,H+.43,z],[x+.56,H+.43,z],[x+.56,high(x+.56),z],[x,high(x),z],paneColor)
 }
 for(let y of [H+.43,H+1.44,H+2.03])box(gx+s*2.24,y,gz,.086,.063,5.35,ivory,16)
 box(gx,H+2.04,z,4.57,.121,.136,sage,16)
 box(gx,H+2.223,z,.99,.196,.129,ivory,16)
 for(let i=-1;i<2;i++)ell(gx+i*.236,H+2.235,z+.075,.063,.065,.035,i?0x70b36f:0xf8a31d,12,0,10)
 let X=gx+s*2.24
 panes.quad([X,H+.42,gz-2.625],[X,H+.42,gz+2.625],[X,H+2.06,gz+2.625],[X,H+2.06,gz-2.625],paneColor)
 block(gx+1.42*s,gz+2.625,1.64,.128)
 block(gx+s*1.588,gz,.86,4.48,H+1.05)
}
block(gx,gz-2.62,4.48,.1)
for(let k=0;k<16;k++){
 let a=k*PI/16,b=a+PI/16
 panes.quad(arch(a,gz-2.625),arch(a,gz+2.625),arch(b,gz+2.625),arch(b,gz-2.625),paneColor)
 for(let j=0;j<5;j++){
  let z=gz-2.625+j*1.3125
  rod(arch(a,z),arch(b,z),.049,ivory,.049,7,16)
 }
}
let glass=panes.end(cape,false)
glass.material=new T.MeshPhongMaterial({side:T.DoubleSide,transparent:true,opacity:.218,depthWrite:false,color:0x94eee4,shininess:68,specular:0xe5ffff})
for(let s of [-1,1]){
 const X=gx+s*1.651
 for(let j=0;j<3;j++)box(X+.277*(j-1),H+.807,gz,.268,.081,4.48,oak)
 for(let a of [-1,1])for(let b of [-1,1])box(X+.31*a,H+.45,gz+2.08*b,.105,.741,.119,sage)
 for(let j=0;j<8;j++){
   let x=X+rand(-.16,.16),z=gz-1.886+j*.54,h=rand(.24,.42),c=pick([0xde8659,0xf7e8bc,0x5a9a91,0xd3895c])
   cyl(x,H+.86,z,.152,h,c,.203,14,16)
   ring(x,H+.85+h,z,.2,.027,c,16,14)
   cyl(x,H+.85+h,z,.196,.013,0x5c4130)
   for(let k=0;k<12;k++){
    let a=k*2.4,w=rand(.131,.32),Y=H+.87+h+rand(.15,.59)
    let dx=cos(a)*w,dz=sin(a)*w
    rod([x,H+.81+h,z],[x+dx,Y,z+dz],.013,0x60964e,.004,5,5)
    ell(x+.74*dx,Y-.094,z+.74*dz,.117,.04,.051,0x84bc47,5,-a,6)
    if(k%4===0)bougainvillea(x+dx,Y,z+dz,.084,[0xffab7e,0xffdb55,0xed84b2,0xb594f0][j%4])
   }
   if(j%2===0)pendantVine(x,H+2.91,z,rand(.61,1.34),.22,1.3,true)
 }
}
bench(gx,H+.08,gz-2.07,1.65)
for(let j=0;j<4;j++){
 let z=gz-1.92+1.28*j
 let y=H+2.66+.13*cos(j*3)
 cyl(gx,y,z,.009,H+3.64-y,copper)
 ell(gx,y,z,.131,.163,.131,0xffd99e,8,0,12)
 cyl(gx,y+.106,z,.097,.08,copper,.054)
}
finish(cape)
function updateGrove(){
 for(const t of citrusTrees)t.action.name=now-t.time>=40?'摘一颗柑橘':'柑橘树 · 生长中'
}
let swingSeat=false,swingAngle=0,swingSpeed=0
const swingX=19.84,swingZ=-1.65
for(let s of [-1,1]){
 for(let a of [-1,1])rod([swingX+a*.78,H-.36,swingZ+s*1.23],[swingX,H+2.86,swingZ+s*1.23],.085,cedar,.086,9)
 for(let j=0;j<4;j++)rod([swingX,H+2.81,swingZ+s*(1.103+.063*j)],[swingX,H+2.92,swingZ+s*(1.103+.063*j)],.132,0xd8b676)
 pendantVine(swingX,H+2.83,swingZ+s*1.04,.783,.29,1,true)
}
rod([swingX,H+2.811,swingZ-1.59],[swingX,H+2.811,swingZ+1.59],.106,oak)
finish(cape)
const swingPivot=new T.Group()
swingPivot.position.set(swingX,H+2.79,swingZ);cape.add(swingPivot)
for(let i=-1;i<=1;i++)box(.18*i,-2.219,0,.172,.104,1.81,0xbb7a49)
for(let s of [-1,1])for(let a of [-1,1])rod([.217*s,-2.252,.768*a],[0,0,.768*a],.026,0xf0d697)
for(let s of [-1,1])box(-.231,-2.02,.754*s,.066,.448,.082,oak)
box(-.226,-1.85,0,.077,.143,1.74,0xc98451)
bolster(.014,-2.114,0,.419,.114,1.331,0x4db7ba)
finish(swingPivot)
hit('海风秋千 · 坐下',swingX,H+1.18,swingZ,1.05,2.37,1.93,()=>{
 if(!walking){switchPlace(12);startLook();return}
 swingSeat=true;swingSpeed=.464;eyes.set(swingX,0,swingZ);yaw=-1.83;pitch=.073;resetMotion();lift=0;standing=H
 toast('轻轻荡起 · 移动或空格离开')
})
function updateSwing(dt){
 if(!walking||route||hypot(eyes.x-swingX,eyes.z-swingZ)>.3)swingSeat=false
 if(swingSeat&&(isDown('jump')||isDown('forward')||isDown('back')||isDown('left')||isDown('right')||abs(stickX)+abs(stickZ)>.16)){
  swingSeat=false;eyes.set(swingX-.84,0,swingZ);jumpTime=0
 }
 for(let remaining=dt;remaining>0;remaining-=.04){
  let step=min(.04,remaining)
  swingSpeed+=step*(-4.14*sin(swingAngle)-.69*swingSpeed+sin(now*2.03)*(swingSeat?.345:.026))
  swingAngle+=step*swingSpeed
 }
 swingPivot.rotation.z=swingAngle
 if(swingSeat){
  camera.position.set(swingX+2.08*sin(swingAngle),H+1.46+2.08*(1-cos(swingAngle)),swingZ)
  camera.updateMatrixWorld()
 }
}
seed=capeSeed

