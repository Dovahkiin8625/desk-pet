const cedar=0x86502a,oak=0x9e6a3b,beam=0x50321f,bark=0x553621,cream=0xf5dcab
function roof(cx,y,cz,w,d,h,swap=false,small=false){
 let start=B.k.length
 let a=w/2,b=d/2,cut=min(a*.34,b*.56),rise=min(.59,h*.21)
 function pt(u,v,r,off=0){
  let x=u*(a-cut*min(1,r*1.87)),z=v*b*(1-r),height=y+h*(r*.72+r*r*.28)+rise*(pow(abs(u),5)*(.48+.54*abs(v)))*(1-.56*sin(PI*r))+off
  return swap?[cx+z,height,cz-x]:[cx+x,height,cz+z]
 }
 let col=0x686463,trim=0x393b39,cap=0x847864
 for(let side of [-1,1]){
  for(let end of [true,false]){
   let f=(p,r,o)=>end?pt(side,p,r,o):pt(p,side,r,o)
   let cnt=Math.ceil((end?d:w)/.265),rows=Math.ceil((end?cut:b)*3.25),stop=end?.535:1
   for(let i=0;i<cnt;i++){
    let p=i*2/cnt-1,q=(i+1)*2/cnt-1
    let tone=rand(.81,1.16)
    for(let j=0;j<rows;j++){
     let r=j*stop/rows,s=(j+1)*stop/rows
     let c=shade(col,tone*rand(.76,1.26))
     B.quad(f(p,r),f(q,r),f(q,s,.027),f(p,s,.027),c,0)
     B.quad(f(p,r,.004),f(q,r,.004),f(q,r+.007,.008),f(p,r+.007,.008),trim)
     B.quad(f(p,s),f(q,s),f(q,s,.027),f(p,s,.027),trim)
     let k=min(1,p+.092*2/(end?d:w))
     B.quad(f(p,r,.012),f(k,r,.05),f(k,s,.064),f(p,s,.025),0x827b70,0)
     B.quad(f(k,r,.05),f(k+.052*2/(end?d:w),r,.004),f(k+.052*2/(end?d:w),s,.02),f(k,s,.064),0x4a4844,0)
    }
    B.quad(f(p,0),f(q,0),f(q,0,-.21),f(p,0,-.21),beam)
    B.quad(f(p,0,-.06),f(q,0,-.06),f(q,.004,-.09),f(p,.004,-.09),oak)
    B.quad(f(p,0,-.21),f(q,0,-.21),f(q,.62,-h*.73-.24),f(p,.62,-h*.73-.24),bark)
    rod(f(p,0,.015),f(p,-.018,.015),.063,trim,.064,7,0)
    if(i%2===0)rod(f(p,0,-.21),f(p,.28,-.26-h*.17),.068,cedar,.073,5)
   }
  }
  const back=pt(side,0,1,-.11),l=pt(side,-1,.535),r=pt(side,1,.535)
  B.tri(l,r,back,cedar)
  for(let j=-4;j<=4;j++){
   let p=j/5
   rod(pt(side*1.013,p,.53),pt(side*1.013,Math.sign(p),1-abs(p)*.465),.047,bark)
  }
  for(let v of [-1,1]){
   for(let i=0;i<10;i++){
    let f=i=>pt(side,v,i*.1,.082)
    rod(f(i),f(i+1),.125,shade(cap,rand(.73,1.14)),.115,8,0)
    if(i>=5)rod(pt(side*1.016,v,i*.1,-.08),pt(side*1.016,v,i*.1+.1,-.08),.123,beam,.12,6)
   }
  }
  rod(pt(side,-1,.534),pt(side,1,.534),.105,beam)
  rod(pt(side,0,1),pt(side,0,1,.39),.18,trim,.145,8,0)
  lump(...pt(side,0,1,.42),.163,.12,.163,cap)
 }
 for(let i=-10;i<10;i++)rod(pt(i/10,0,1,.086),pt((i+1)/10,0,1,.086),.153,shade(cap,rand(.8,1.07)),.15,8,0)
 for(let i=start;i<B.k.length;i++)B.k[i]+=100
}
function panel(x,y,z,w,h,rot,door=false){
 let a=cos(rot),b=sin(rot)
 let put=(u,v,k,W,H,D,c,t=3)=>box(x+a*u+b*k,y+v,z-b*u+a*k,W,H,D,c,t,rot)
 put(0,h/2,0,w,h,.16,beam)
 put(0,h*.57,.09,w-.13,h*.74,.042,door?0x8e6e48:0xcdb78d,8)
 for(let i=0;i<=8;i++){
  let thick=i%4===0
  put(w*(i/8-.5),h*.51,.13,thick?.078:.025,h*.94,thick?.088:.04,thick?beam:cedar)
 }
 for(let i=0;i<=9;i++){
  let k=i===0||i===9||i===7
  put(0,h*(.18+.085*i),.142,w,k?.074:.021,.053,k?beam:oak)
 }
 for(let i=0;i<10;i++)put(w*(i/10-.45),h*.091,.1,w*.094,h*.157,.07,shade(cedar,rand(.74,1.3)))
 if(door)put(-.12,h*.44,.194,.048,.24,.053,0xeabd6e)
}
// Solid walls and open thresholds share coordinates with walk collision.
const barriers=[]
function block(x,z,w,d,top=7.5){barriers.push({x,z,w,d,top})}
function inside(x,z){
 if(x< -10.27||x>3.48||z< -6.72)return 0
 if(x< -7.04)return z>=-5.035&&z<=-.665?5:0
 if(z>(x<-.30?-.98:-.43))return 0
 return x> -1.38?(z< -3.9?3:4):2
}
function wing(x,z,w,d,y,h,frontCount,sideCount,doorIndex){
 const top=y+h
 box(x,(H+y)*.5-.09,z,w,y-H+.04,d,0x685745,7)
 if(w<2){box(x,y+h*.5,z,w,h,d,cedar);panel(x,y,z+d*.5,w,h,0,true);return}
 let n=Math.ceil(w/.234)
 for(let j=0;j<n;j++)box(x-w/2+(j+.5)*w/n,y-.033,z,w/n-.005,.09,d,shade(oak,.92+.11*cos(j*24)))
 box(x,y-.119,z,w,.079,d,beam)
 box(x,top-.072,z,w,.145,d,0x82502b)
 for(let j=0;j<=frontCount;j++){
  let u=x+(j/frontCount-.5)*w
  for(let s of [-1,1]){
   if(s===1&&x===-3.35&&(j===2||j===1))continue
   if(s===1&&x===1.59&&j===1||s===-1&&x===1.59&&j===1)continue
   let v=z+s*(d*.5+.156)
   box(u,y+h/2,v,.148,h,.148,bark)
   box(u,top-.28,v,.33,.115,.37,cedar)
   box(u,top-.15,v,.58,.12,.49,oak)
  }
  box(u,top-.125,z,.102,.142,d,beam)
 }
 for(let s of [-1,1]){
  for(let k of [top-.28,top-.03]){
   box(x,k,z+s*(d*.5+.17),w+.51,.14,.18,cedar)
   box(x+s*(w*.5+.16),k,z,.18,.14,d+.39,cedar)
  }
 }
 stamp(x,z,w*.8,d*.85,null,.81)
}
function wall(x,z,len,angle,h,mode='paper'){
 let a=cos(angle),b=sin(angle),y=floorY
 function part(u,v,w,H,c=beam,d=.135,t=3,k=0){
  box(x+a*u+b*k,y+v,z-b*u+a*k,w,H,d,c,t,angle)
 }
 if(mode!=='door')block(x,z,abs(a)*len+.14*abs(b),abs(b)*len+.14*abs(a))
 for(let s of [-1,1])part(s*len/2,h/2,.116,h,bark,.176)
 part(0,h-.235,len,.46,0xbd9766,.139)
 part(0,h-.48,len+.055,.114,beam,.19)
 part(0,h-.052,len+.08,.126,bark,.204)
 if(mode==='door'){
  if(h>2.76)part(0,2.223,len,.112,cedar,.161)
  part(0,.032,len,.066,oak,.15)
  return
 }
 if(mode==='wall'){
  part(0,h*.5,len,h-.09,0xe8cf9e,.112,16)
  part(0,.155,len,.31,cedar,.143)
  for(let j=0;j<=len/1.2;j++)part(-len*.5+j*1.2,h/2,.069,h,bark,.142)
 }else{
  let sill=mode==='glass'?.07:mode==='window'?.68:.43,H=h-.51
  part(0,sill/2,len,sill,cedar,.15)
  part(0,sill,len,.085,beam,.235)
  let n=Math.ceil(len/1.13)
  for(let i=0;i<n;i++){
   let w=len/n,u=w*(i+.5)-len/2
   if(mode==='paper')part(u,(H+sill)/2,w,H-sill,0xdabf96,.022,8)
   for(let j=0;j<(mode==='paper'?4:1);j++)part(u+w*(j/4-.5),(H+sill)/2,j?.021:.064,H-sill,beam,j?.046:.107)
  }
  let rows=mode==='paper'?8:mode==='glass'?1:2
  for(let i=1;i<=rows;i++)part(0,sill+(H-sill)*i/rows,len,.032,bark,.062)
  if(mode==='window'||mode==='glass'){
   // Curtain panels narrow at their ties and billow toward the room.
   for(let s of [-1,1]){
    let fabric=(i,j)=>{
     let u=i/18,v=j/19,width=.46-.298*exp(-((v-.66)**2)/.043)+.073*cos(v*5.)
     let t=s*(len*.5-u*width-.027),p=(angle&&x<0||!angle&&z< -4?1:-1)*(.143+.034*cos(u*23.)+.044*sin(v*PI))
     return [x+a*t+b*p,y+H-(H-sill-.042)*v+.021*sin(21*u),z-b*t+a*p]
    }
    for(let i=0;i<18;i++)for(let j=0;j<19;j++)B.quad(fabric(i,j),fabric(i+1,j),fabric(i+1,j+1),fabric(i,j+1),j===12?0xb68242:0xffecc5,23)
   }
   let pane=new T.Mesh(new T.PlaneGeometry(len,H-sill),new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:U,
    vertexShader:`varying vec2 tc;varying vec3 ray;void main(){tc=uv;ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:shared+`varying vec2 tc;varying vec3 ray;void main(){
     float f=fract(tc.x+tc.y*.43);
     float stripe=smoothstep(.18,.22,f)*(1.-smoothstep(.23,.39,f));
     float fr=pow(1.-abs(dot(normalize(ray),normalize(cross(dFdx(ray),dFdy(ray))))),3.);
     vec2 uv=tc*vec2(48.,14.);
     float track=n(vec2(floor(uv.x)*7.,5.));
     uv.y+=clock*(.18+track*.51);
     float bead=1.-smoothstep(.11,.21,length(fract(uv)-.5));
     float drops=(bead*smoothstep(.5,.96,n(floor(uv)*3.7))+.126*smoothstep(.881,.99,track))*puddle;
     gl_FragColor=vec4(.86,.956,1.,(.014+.039*stripe+.026*tc.y+.22*fr+.51*drops)*(1.-night*.51));
    }`
   }))
   pane.rotation.y=angle;pane.position.set(x,y+(sill+H)*.5,z);room.add(pane)
  }
 }
}
function deck(x,z,w,d,y){
 let count=Math.ceil(w/.29)
 for(let i=0;i<count;i++)box(x-w/2+(i+.5)*w/count,y-.084,z,w/count-.011,.15,d,shade(0xaa7240,rand(.79,1.18)))
 for(let s of [-1,1]){
  box(x,y-.23,z+s*(d/2-.08),w,.18,.18,cedar)
  box(x+s*(w/2-.08),y-.23,z,.18,.18,d,cedar)
  for(let i=0;i<=Math.ceil(w/1.32);i++){
   let u=x+(i/Math.ceil(w/1.32)-.5)*(w-.3),v=z+s*(d/2-.15)
   box(u,(y+H)/2-.22,v,.22,y-H+.23,.22,bark)
   box(u,H+.09,v,.38,.26,.41,0x877e68,7)
  }
 }
 surface(x,z,y,w,d)
}
function rail(x,z,w,y,side=false,h=.81){
 let n=Math.ceil(w/1.43)
 for(let j=0;j<=n;j++){
  let p=(j/n-.5)*w,u=x+(side?0:p),v=z+(side?p:0)
  box(u,y+h*.49,v,.125,h,.125,bark)
  box(u,y+h,v,.165,.09,.165,oak)
 }
 for(let p of [.23,.81])box(x,y+h*p,z,side?.094:w,.094,side?w:.094,cedar)
}
const floorY=H+1.31
wing(-3.35,-3.85,7.38,5.74,floorY,3.02,4,3,2)
roof(-3.35,floorY+2.92,-3.85,8.02,9.21,2.88,true)
wing(-8.59,-2.85,3.36,4.37,floorY,2.54,2,2,1)
roof(-8.59,floorY+2.49,-2.85,5.03,6.18,1.33,true)
wing(1.59,-3.575,3.78,6.29,floorY,2.72,2,3,0)
roof(1.59,floorY+2.63,-3.575,8.4,5.58,2.05,true)
deck(-3.06,-.03,8.24,2.2,floorY)
deck(2.74,-2.18,5.13,6.54,floorY)
deck(-8.65,-.25,3.85,1.63,floorY)
rail(-6.34,.92,1.49,floorY);rail(1.37,.97,7.72,floorY)
rail(5.25,-2.19,6.19,floorY,true)
rail(-9.54,.46,1.74,floorY)
for(let i=0;i<7;i++){
 let y=floorY-.184*(i+1),z=1.238+i*.339
 box(-4.02,y-.118,z,3.12,.222,.4,shade(0xb3a084,rand(.77,1.15)),7)
 box(-4.02,(H+y)*.5-.06,z,2.97,max(.05,y-H-.1),.38,0x766757,7)
 surface(-4.02,z,y,3.12,.333)
}
for(let s of [-1,1]){
 let x=-4.02+s*1.522
 rod([x,floorY+.79,1],[x,H+.81,3.32],.066,cedar)
 for(let j=0;j<=2;j++)box(x,floorY+.32-j*.61,1+j*1.15,.12,.9,.12,beam)
}
for(let i=0;i<7;i++)box(-7.82,floorY-.26-.18*i,.67+i*.35,1.76,.22,.38,0xb3a18a,7)
function bench(x,y,z,w){
 for(let i=-1;i<=1;i++)box(x,y+.53,z+i*.21,w,.1,.201,shade(oak,rand(.88,1.16)))
 for(let a of [-1,1]){
  box(x+a*w*.4,y+.25,z,.148,.5,.57,bark)
  box(x+a*w*.4,y+.74,z-.32,.106,.68,.11,beam)
 }
 box(x,y+.96,z-.35,w,.21,.085,cedar)
 stamp(x,z,w*.8,.78,null)
}
bench(1.056,H,1.58,2.65)
bench(6.84,H,1.05,2.09)
function shed(){
 const x=8.81,z=-3.64,y=ground(x,z)-.08
 box(x,y+.24,z,2.03,.62,1.55,0x80735f,7)
 wing(x,z,1.78,1.39,y+.47,1.35,1,1,0)
 roof(x,y+1.8,z,2.51,2.24,.64)
 hit('园艺小屋',x,y+1.37,z,2.5,2.62,1.94,()=>toast('园艺小屋 · 收着花种和浇水壶'))
}
shed()

const R=PI/2
function along(z,angle,h,list){
 for(let [a,b,m] of list){
  let mid=(a+b)/2
  wall(angle?z:mid,angle?mid:z,b-a,angle,h,m)
 }
}
// South entry, west kitchen and north-facing study.
along(-.43,0,2.72,[[-.30,.26],[.26,2.58,'window'],[2.58,3.48]])
along(-.98,0,3.02,[[-7.04,-5.54,'glass'],[-5.54,-2.50,'door'],[-2.5,-1.38,'glass'],[-1.38,-.3]])
along(-.30,R,2.78,[[-.98,-.43,'wall']])
along(-.665,0,2.54,[[-10.27,-8.59],[-8.59,-7.04,'door']])
along(-5.035,0,2.54,[[-10.27,-8.97,'wall'],[-8.97,-7.04,'window']])
along(-10.27,R,2.54,[[-5.035,-2.96,'wall'],[-2.96,-.665,'window']])
along(3.48,R,2.72,[[-6.72,-3.9,'wall'],[-3.9,-.43,'wall']])
along(-6.72,0,3.02,[[-7.04,-5.64],[-5.64,-2.72,'glass'],[-2.72,-1.38,'door'],[-1.38,.31,'window']])
along(-6.72,0,2.72,[[.31,2.17,'window'],[2.17,3.48,'wall']])
along(-7.04,R,3.02,[[-6.72,-3.9,'wall'],[-3.9,-2.36,'door'],[-2.36,-.665,'wall']])
along(-1.38,R,3.0,[[-6.72,-5.85,'wall'],[-5.85,-4.49,'door'],[-4.49,-3.9,'wall'],[-3.9,-2.42,'door'],[-2.42,-.98,'wall']])
along(-3.9,0,2.79,[[-1.38,-.92,'wall'],[-.92,.45,'door'],[.45,3.48,'wall']])
deck(-2.05,-7.21,2.82,.98,floorY)
for(let i=0;i<7;i++){
 let z=-7.82-.298*i,y=floorY-.182*(i+1)
 box(-2.05,y-.107,z,1.93,.209,.335,oak)
 box(-2.05,(y+H)*.5-.1,z,1.79,y-H+.1,.29,cedar)
}
for(let sign of [-1,1]){
 let x=-2.05+sign*.945
 for(let i of [0,3,6])box(x,floorY+.258-i*.184,-7.76-i*.298,.108,1.03,.108,cedar)
 rod([x,floorY+.78,-7.76],[x,H+.92,-9.62],.055,oak)
}
hit('走进客厅',-4.02,5.72,-.98,2.91,2.24,.14,()=>{switchPlace(2);startLook()})
hit('走进厨房',-7.81,5.62,-.66,1.52,2.19,.14,()=>{switchPlace(5);startLook()})
hit('木屋 · 走进庭院',-4.02,8.73,-3.58,8.23,2.23,5.4,()=>{switchPlace(1);startLook()})
finish()
