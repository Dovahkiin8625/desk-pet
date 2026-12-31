const H=3.25
function edge(x,z){
 const a=Math.atan2(z*1.17,x)
 return 15.4-hypot(x,z*1.17)+.56*sin(a*5+1)+.43*sin(a*9)+.32*sin(15*a)+.21*sin(19*a)+.57*noise(x*.9,z*.9)
}
// The new beach follows the south-west to east arc seen from the orbit camera.
function beach(x,z){
 let a=(x*.47+.883*z)/max(.1,hypot(x,z))
 return smooth(.036,.353,a)
}
function shoreRadius(a){
 return 15.65+4.8*max(0,.47*cos(a)+.883*sin(a))+.49*sin(a*5+.3)+.29*sin(a*8+.94)+.112*cos(a*17)
}
// A sheltered north cove. The same height field drives the mesh, foot contacts and water mask.
function pondRadius(x,z){
 const a=Math.atan2(z+13.55,x+2.14)
 return hypot((x+2.14)/3.08,(z+13.55)/2.27)+.038*sin(a*5)+.066*cos(a*3)
}
// Two straight flights share a level turn. Run is measured in the direction
// of travel so terrain, treads, the camera and the walking grid agree.
const summitY=9.52, stairBase=H+.05, rise=(summitY-stairBase)/32
const stairR=.9, trailFoot=-12.23, trailX=3.5, bendZ=-20.98, deckX=-.93
const flights=[
 {x:trailX,z:trailFoot,dx:0,dz:-1,n:22,start:0,length:trailFoot-bendZ-stairR},
 {x:trailX-stairR,z:bendZ,dx:-1,dz:0,n:10,start:22,length:trailX-stairR-deckX}
]
const turnY=stairBase+rise*flights[0].n
function deckEdge(x,z){return max(abs(x+2.84)-1.91,abs(z+21.303)-1.305)}
function stairEdge(x,z){
 return min(max(abs(x-trailX)-stairR,z-trailFoot,bendZ-stairR-z),
            max(abs(z-bendZ)-stairR,deckX-x,x-trailX))
}
function nearTrailRail(x,z,r){
 if(z>trailFoot-r||x<deckX-r)return false
 if(abs(x-deckX)<=r&&abs(z-bendZ)<=stairR-r)return false
 return abs(stairEdge(x,z))<r
}
function trailSurface(x,z,feet=false){
 if(deckEdge(x,z)<=0)return summitY
 if(stairEdge(x,z)>0)return null
 for(const f of flights){
  const run=(x-f.x)*f.dx+(z-f.z)*f.dz
  if(run>=0&&run<=f.length&&abs((x-f.x)*f.dz-(z-f.z)*f.dx)<=stairR){
   const u=run*f.n/f.length
   return stairBase+rise*(f.start+min(f.n,feet?1+floor(u):u+.5))
  }
 }
 return turnY
}
function northTrail(x,z){
 return min(stairEdge(x,z)-.19,deckEdge(x,z)-.24,
 max(abs(x-trailX)-.74,z+10.27,trailFoot-z),
 max(abs(z+10.31)-.63,x-4.03,-9.3-x),max(abs(x+2.05)-.88,z+6.57,-10.2-z),
 max(abs(x-4.36)-.7,z+4.86,-10.53-z))
}
function gardenPlot(x,z){return x< -5.95&&x> -10.2&&z< -10.87&&z> -15.95}
function yardEdge(x,z){return 12.18-hypot((x+1.95)*.974,(z+13.1)*.93)+.39*sin(x*.75+z*.51)+.18*noise(x,z)}
function capeEdge(x,z){
 return 10.47-hypot((x-11.29)*.88,(z+5.36)*1.15)+.46*sin(x*.78+.33*z)+.31*cos(z*1.36)-3.71*exp(-(((x-9.7)/2.68)**2+((z+13.41)/3.44)**2))
}
function capePath(x,z){
 return min(max(abs(z+8.39-.96*sin(.47*x))-.67,4.07-x,x-14.01),
 max(abs(x-12.29+.61*cos(z*.66))-.587,z-2.67,-8.5-z),
 max(abs(x-16.57)-2.61,abs(z+6.53)-2.95),
 max(abs(z+1.63)-.58,11.81-x,x-20.76))
}
function onCape(x,z){return x>8.78&&z<4.27&&z> -15.6}
function ground(x,z){
 let old=mainLand(x,z)
 if(x<5.24||z>6.67||z< -18.74)return old
 const e=capeEdge(x,z)
 if(e< -5.27)return old
 const shelf=-.46+1.18*e
 let height=H+.19*noise(x*.58,z*.54)+.054*noise(x*2.48,z*2.48)+.62*exp(-(((x-17.48)/3.2)**2+((z+10.51)/1.97)**2))
 height=mix(height,H,1-smooth(.11,.96,capePath(x,z)))
 const y=mix(shelf,height,smooth(-.94,1.23,e))
 const w=smooth(5.24,8.36,x)*smooth(6.67,3.36,z)*smooth(-5.27,-1.4,e)
 return mix(old,mix(max(old,y),y,smooth(-1.,.86,e)),w)
}
function mainLand(x,z){
 let e=edge(x,z),b=beach(x,z),r=hypot(x,z),a=Math.atan2(z,x)
 let cliff=smooth(-1.2,1.1,e),n=noise(x*.78,z*.78),detail=noise(x*3,z*3)
 let up=H+(n*.28+detail*.075+.24*noise(x*.35,z*.35))*smooth(5,10,r)
 let top=mix(-1.12,up,cliff)+.48*n*4*cliff*(1-cliff)
 let radius=shoreRadius(a),delta=r-radius,t=clamp((r-7.5)/(radius-7.5))
 let shoulder=H*(1.-t*t*(2.44-1.44*t))
 let sand=mix(shoulder,-.172*delta,smooth(.42,.88,t))
 sand+=(up-H)*(1.-smooth(7.3,10.2,r))*.63+(.055*n+.015*detail+.061*cos(6*a+r*1.8))*smooth(7.,12.,r)
 let y=mix(top,sand,b),fromShore=mix(-e-.62,delta,b)
 let shelf=-.28-.188*fromShore-4.31*smooth(1.08,9.21,fromShore)
 let undulation=.48*noise(.364*x,.364*z)+.22*n+.063*detail+.35*sin(.69*z+.42*x)
 let bottom=max(-7.61,shelf)+undulation*smooth(.65,6.6,fromShore)
 let old=mix(y,bottom,smooth(.27,3.99,fromShore))
 if(z> -4.87)return old
 const rim=yardEdge(x,z)
 if(rim< -7)return old
 let pond=pondRadius(x,z)
 let hill=1-smooth(.21,1.04,hypot((x+2.68)/8.7,(z+20.4)/6.52))
 let heights=H+.125*n+.034*detail+.15*noise(x*.38,z*.41)
 heights+=hill*(6.05+.31*n+.21*sin(x*.89+.57*z))
 heights=mix(heights,H,smooth(-16.6,-15.7,z)*smooth(-5.4,-6,x)*smooth(-11,-10,x))
 // Carve the bank below the stringers, with a continuous shoulder on
 // the uphill side and room for supporting timbers on the seaward side.
 if(z<-10.7){
  const foot=clamp((trailFoot-z)/flights[0].length)
  const climb=clamp((trailX-stairR-x)/flights[1].length)
  const upper=mix(turnY,summitY,climb)
  const bank=mix(H,turnY-.27,foot)+max(0,upper-turnY)*smooth(-18.8,bendZ+stairR,z)
  heights=mix(heights,bank-.13*foot,1-smooth(.22,2.05,stairEdge(x,z)))
  heights=mix(heights,summitY-.29,1-smooth(.12,1.05,deckEdge(x,z)))
 }
 heights=mix(heights,H+.024*n,(1-smooth(-.22,.93,northTrail(x,z)))*smooth(trailFoot-.18,trailFoot+.1,z))
 heights=mix(heights,H-.85+.096*n,smooth(1.10,.787,pond))
 let coastY=mix(max(-7.5,-.92+.94*rim),heights,smooth(-1.15,1.38,rim))
 let blend=smooth(-4.87,-7.41,z)
 return mix(old,old>2.91&&rim<1.56?max(old,coastY):mix(old,coastY,smooth(-6.78,-1.25,rim)),blend)
}
const breakers=[]
function pathX(z){return -4.02+9.79*smooth(3.18,14.38,z)-.36*sin(z*.92)}
function pathDist(x,z){if(x>5.1&&z<2.81)return capePath(x,z);if(z< -5)return northTrail(x,z);return min(max(abs(x+2.3)-3.88,abs(z-2.65)-2.35),max(abs(pathX(z)-x)-1.27,2-z),max(abs(z-1.72)-.7,1.2-x,x-7.5))}
const N=768,L=66,depth=new Uint8Array(N*N*4)
function stamp(x,z,w,d,y,ao=.36){
 let ix=(x/L+.5)*N,iz=(z/L+.5)*N,rx=w*N/L,rz=d*N/L
 for(let j=max(0,floor(iz-rz));j<=min(N-1,iz+rz);j++)for(let i=max(0,floor(ix-rx));i<=min(N-1,ix+rx);i++){
  let i4=(j*N+i)*4,s=1-((i-ix)/rx)**2-((j-iz)/rz)**2
  if(s>0){
   depth[i4+1]=min(depth[i4+1],255*(1-s*ao))
   if(y!==null)depth[i4]=max(depth[i4],clamp((y*sqrt(s)+2)*50,0,255))
  }
 }
}
for(let j=0;j<N;j++)for(let i=0;i<N;i++){
 let x=((i+.5)/N-.5)*L,z=((j+.5)/N-.5)*L,k=(j*N+i)*4
 depth[k]=clamp((ground(x,z)+2)*50,0,255);depth[k+1]=255;depth[k+3]=255
}
for(let i=0;i<338;i++){
 let a=rand(0,TAU),r=rand(13,17.6),x=r*cos(a),z=r*sin(a)/1.17,e=edge(x,z)
 if(onCape(x,z)&&capeEdge(x,z)>-.37||z< -6&&yardEdge(x,z)>-.3||e>1.3||beach(x,z)>.45)continue
 let sy=rand(1.2,2.24)*clamp(1.5+e*.55,.3,1.1),w=rand(.46,1.43),d=w*rand(.7,1.24),y=clamp(1.42+.56*e,-.75,1.55)
 let col=pick([0x827c73,0x938574,0x948b78,0x756e63,0x716e69,0xaaa18a])
 lump(x,y,z,w,sy,d,col,7,1,.21,a)
 if(sy+y>3.18){
   let c=pick([0x93933b,0x7e873d,0x9c9f4e])
   lump(x,y+.72*sy,z,w*.71,.22*sy,d*.67,c,1,1,.22)
   let old=seed
   for(let k=0;k<38;k++){
    let t=rand(0,TAU),r=rand(0,.94)
    let u=x+cos(t)*w*r,v=z+sin(t)*d*r
    petals(u,y+sy*(.99-r*.32),v,rand(.04,.15),shade(c,rand(.77,1.65)),5)
   }
   seed=old
 }
 stamp(x,z,w*1.19,d*1.19,(y+sy)*.4)
}
for(let i=0;i<200;i++){
 let a=rand(0,TAU),r=rand(15,20),x=r*cos(a),z=r*sin(a)/1.17
 if(onCape(x,z)&&capeEdge(x,z)>-.37||z< -6&&yardEdge(x,z)>-.3||beach(x,z)>.41)continue
 let w=rand(.15,.94),h=rand(.38,1.37)
 lump(x,-.66,z,w,h,w*.84,0x666763,7,1,.19)
 stamp(x,z,w*.79,w*.72,(h-.66)*.6)
}
let savedSeed=seed
// A handful of rock chains interrupt the surf, leaving the main beach open.
for(let [a,span,count] of [[.012,.83,6],[.465,.98,4],[1.59,.73,3],[2.27,.9,6],[2.59,.79,5],[-.73,.82,5],[-1.74,.89,4],[-2.96,.81,4]]){
 let r=(beach(cos(a),sin(a))>.35?shoreRadius(a):15.6/hypot(cos(a),1.17*sin(a)))+rand(.92,1.71)
 for(let i=0;i<count;i++){
  let A=a+i*.055,R=r+sin(i*2.8)*1.24,x=cos(A)*R,z=sin(A)*R
  let w=span*rand(.53,1.26),h=w*rand(.51,1.24)
  if(ground(x,z)>.3)continue
  let k=min(ground(x,z)-.18,-.69)
  let baseColor=pick([0x9a8870,0x96866e,0x817b73,0x867a69])
  const rockPoint=(u,v,offset=0)=>{
   let q=TAU*u,b=PI*(v-.5),rad=pow(max(cos(b),0),.68)
   let form=1.+.095*cos(5*q+2*v+A)+.07*sin(3*q+z+v)+.034*cos(9*q-v*5)+.032*sin(24*v+q*3)
   let y=(h+k)*.5+(h-k)*.59*sin(b)+w*rad*(.096*cos(q*2+x)+.107*sin(q+A))
   return [x+cos(q)*rad*(w*form+offset)+w*.137*sin(b),y,z-sin(q)*rad*(w*.876*form+offset)]
  }
  gridMesh(24,16,rockPoint,(u,v)=>shade(baseColor,.69+.53*v+.085*cos(29*v+u*12.57)),19)
  if(w>.51){
   let restore=seed
   for(let n=0;n<5;n++){
    let u=rand(),v=rand(.47,.69)
    for(let j=0;j<7;j++){
     let [X,Y,Z]=rockPoint(u+rand(-.038,.038),v+rand(-.05,.05),-.004)
     if(Y<-.04||Y>.54)continue
     let radius=rand(.009,.041)
     ell(X,Y,Z,radius,radius*.93,radius,pick([0xcebe8c,0xc7b695,0x857665]),19,0,6)
    }
   }
   seed=restore
  }
  stamp(x,z,w*1.17,w,h*.7)
  if(w>.48)breakers.push([x,z,w,h])
 }
}
for(let i=0;i<156;i++){
 let a=rand(-.18,2.45),r=rand(9.65,11.53)+.41*sin(a*13),x=r*cos(a),z=r*sin(a),y=ground(x,z),w=rand(.046,.197)
 if(pathDist(x,z)<.3)continue
 lump(x,y-.043,z,w,rand(.23,.57)*w,w*rand(.54,1.1),shade(0xb4a280,rand(.84,1.32)),7,0,.14)
}
seed=savedSeed
finish()
const depthTex=texture(depth,N);depthTex.wrapS=depthTex.wrapT=T.ClampToEdgeWrapping
U.depthTex={value:depthTex}
function buildLand(){
 let K=398
 let span=i=>{let q=i/K*2-1;return q*(27.6+43*pow(abs(q),13))}
 for(let j=0;j<=K;j++)for(let i=0;i<=K;i++){
  let x=span(i),z=span(j),y=ground(x,z),e=edge(x,z),b=beach(x,z),m=noise(x*2,z*2),p=pathDist(x,z)
  if(z< -6.1)e=max(e,yardEdge(x,z))
  if(x>6.41&&z<6.2)e=max(e,capeEdge(x,z))
  let color=C(0x889a3c).lerp(C(0xc4c555),.52+.35*noise(x*.48,z*.48)+.18*m).multiplyScalar(.93+rand(-.09,.09)+m*.07)
  let sand=max(smooth(2.41,1.81,y+.18*m)*smooth(.17,.59,b),smooth(.57,-.37,p+m*.29)*(z< -5?.38:.8))
  color.lerp(C(0xe1b979),smooth(.38,-.56,p+.37*m)*.69)
  color.lerp(C(0x978a73),smooth(.97,.22,e+.41*m))
  color.lerp(C(0xffe5b2),sand)
  color.lerp(C(0xffeabd),smooth(.17,-.43,y))
  if(z< -7)color.lerp(C(0x867f5d),smooth(1.11,.92,pondRadius(x,z)))
  let k=(clamp(floor((z/L+.5)*N),0,N-1)*N+clamp(floor((x/L+.5)*N),0,N-1))*4
  color.multiplyScalar(depth[k+1]/255)
  let v=B.vert([x,y,z],color,sand>.48||y<2.6?18:1)
  if(i&&j)B.idx.push(v-K-2,v-1,v,v,v-K-1,v-K-2)
 }
 finish(island,false)
}
// The swell arrives from the SE. Shared phase and packet envelope for floats, spray and water.
U.surge={value:.04}
const train=[
 [.39,.79,1.68,.202,0],[.83,.55,1.85,.098,2.3],[-.23,1.26,2.05,.086,3.8],
 [1.57,-.55,2.32,.044,3.3],[-1.13,1.8,2.71,.036,4.3],[2.91,1.16,3.17,.023,5.4]]
function breakerPhase(x,z,t){return .39*x+.79*z+1.68*t+.47*sin(.44*x-.17*z+.28*t)+.72*sin(.155*x+.087*z-.186*t)}
function seaY(x,z,t=now){
 let power=U.surge.value,sw=0
 const drift=.47*sin(.44*x-.17*z+.28*t)+.72*sin(.155*x+.087*z-.186*t)
 for(let [a,b,r,w,f] of train){
  let h=sin(a*x+b*z+r*t+f+drift)
  sw+=w*(h+.19*h*h-.095)
 }
 return U.tide.value+(.27+.81*power)*sw*(.87+.17*sin(x*.18-z*.14-t*.31))+.014*sin(x*3.73-z*3.81+t*3.41)
}
// Tileable foam film: the difference between the nearest two bubble shells.
{
 const size=384,tiles=17,bits=new Uint8Array(size*size*4),saved=seed
 let pts=Array.from({length:tiles*tiles},()=>[rand(.05,.95),rand(.05,.95)])
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  let u=(i+.5)*tiles/size,v=(j+.5)*tiles/size,lo=5,hi=5
  for(let y=floor(v)-1;y<=floor(v)+1;y++)for(let x=floor(u)-1;x<=floor(u)+1;x++){
    let pt=pts[(y+tiles)%tiles*tiles+(x+tiles)%tiles]
    let l=(x+pt[0]-u)**2+(y+pt[1]-v)**2
    if(l<lo){hi=lo;lo=l}else if(l<hi)hi=l
  }
  let k=(i+j*size)*4
  bits[k]=255*(1-smooth(.012,.156,sqrt(hi)-sqrt(lo)))
  bits[k+1]=255*smooth(.052,.566,lo)
  bits[k+2]=rand(12,244);bits[k+3]=255
 }
 U.foamFilm={value:texture(bits,size)};seed=saved
}
const waterField=`
 uniform float surge;
 float phaseAt(vec2 p,float t){return dot(p,vec2(.39,.79))+1.68*t+.47*sin(.44*p.x-.17*p.y+.28*t)+.72*sin(.155*p.x+.087*p.y-.186*t);}
 float swell(vec2 p,float t){
  float bend=.47*sin(.44*p.x-.17*p.y+.28*t)+.72*sin(.155*p.x+.087*p.y-.186*t),sw=0.,h;
  ${train.map(([a,b,r,w,f])=>'h=sin(dot(p,vec2('+a+','+b+'))+t*'+r+'+'+f.toFixed(2)+'+bend);sw+='+w+'*(h+.19*h*h-.095);').join('\n')}
  return sw*(.87+.17*sin(p.x*.18-p.y*.14-t*.31));
 }
`
const wakeMarks=Array.from({length:16},()=>new T.Vector4(0,0,-20,0))
Object.assign(U,{hullPose:{value:new T.Vector4(8.12,21.09,0,1)},knot:{value:0},wakeMarks:{value:wakeMarks},seaGlow:{value:1}})
const ocean=new T.Mesh(new T.PlaneGeometry(2,2,360,360).rotateX(-PI/2),new T.ShaderMaterial({
 uniforms:U,side:T.DoubleSide,vertexShader:waterField+`varying vec3 wp;uniform float clock,wet,tide;uniform sampler2D depthTex;
 void main(){
 vec2 p=position.xz*(28.+362.*pow(abs(position.xz),vec2(14.)));
 float y=.014*sin(p.x*3.73-p.y*3.81+clock*3.41);
 float floorY=texture2D(depthTex,p/66.+.5).r*5.1-2.;
 float k=smoothstep(-.14,.53,-floorY);
 y+=(.27+.81*surge)*swell(p,clock)*(.45+.55*k)*(1.-.72*smoothstep(49.,143.,length(p)));
 wp=vec3(p.x,y+tide,p.y);gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
 fragmentShader:shared+waterField+seascape+`
 varying vec3 wp;
 uniform sampler2D depthTex,mirrorTex,foamFilm;
 uniform mat4 mirrorVP;
 uniform vec4 hullPose,wakeMarks[16];
 uniform float knot,seaGlow;
 uniform float liveMirror;
 void main(){
  vec2 p=wp.xz;

  vec3 dir=normalize(wp-cameraPosition);
  float dist=length(cameraPosition-wp);
  float t=clock*.49;
  vec2 a=vec2(p.x*.9+p.y*.38,p.y*1.6-p.x*.45);
  float choppy=n(a*vec2(1.7,3.)+vec2(-t,t*.67))-.5;
  float wave=n(a*vec2(3.,6.)+choppy+vec2(t,-t*.73))-.5;
  float tiny=n(a*vec2(6.,14.)+vec2(t*.7,t*1.4)+wave);
  float rough=.44*choppy+.48*wave+.48*(tiny-.5);
  if(toon>.5){
   choppy*=.42;wave*=.42;tiny=.5+(tiny-.5)*.42;rough*=.42;
  }
  if(dive>.5){
   vec3 ray=normalize(dir+vec3(rough*.093,choppy*.122,wave*.084));
   float rim=smoothstep(.54,.76,ray.y+.17*rough);
   float gleam=pow(max(.0,dot(ray,normalize(vec3(.42,1.,-.23)))),16.);
   float filament=(1.-smoothstep(.012,.096,abs(rough+.11)))*tiny;
   vec3 water=mix(vec3(.008,.225,.32),vec3(.249,.875,1.),rim);
   water+=vec3(.66,.98,1.)*(filament*.37+.54*gleam+.34*rough);
   water*=mix(vec3(1.),vec3(.139,.27,.5),night);
   gl_FragColor=vec4(max(water,vec3(.0)),1.);
   #include <colorspace_fragment>
   return;
  }
  float hue=fb(p*.61+rough*.5);
  float swash=.16*sin(p.x*1.2+p.y*1.4-t*2.)+.1*sin(p.x*1.85+t);
  float height=texture2D(depthTex,(p+rough*.23)/66.+.5).r*5.1-2.;
  float wind=sin(dot(p,vec2(.84,2.53))+clock*1.7+choppy)+.46*sin(dot(p,vec2(2.03,-4.61))-clock*1.87);
  rough+=.076*wind;
  float rad=length(p*vec2(1.,1.12));
  height=mix(height,-1.82,smoothstep(29.,32.,max(abs(p.x),abs(p.y))));
  rad-=smoothstep(10.,23.,p.x)*(1.-smoothstep(-1.,9.,p.y))*7.;
  if(p.y< -7.)rad-=smoothstep(-7.,-22.,p.y)*12.;
  float sand=smoothstep(.06,.36,dot(normalize(p+.001),vec2(.47,.883)));
  float shallow=1.-smoothstep(15.,30.,rad+3.1*(hue-.5)+rough);
  float shelf=1.-smoothstep(14.,43.,rad+(hue-.5)*8.);
  vec3 col;
  float lag=height-wp.y+.093*rough+.18*swash+.032*wind;
  float beach=smoothstep(-1.52,.11,lag+rough*.22)*sand;
  vec3 slope=normalize(cross(dFdx(wp),dFdy(wp)));
  if(slope.y<0.)slope=-slope;
  vec3 nn=normalize(vec3(.62*slope.x+choppy*.24,1.,.62*slope.z+rough*.41));
  float glint=dot(reflect(dir,nn),sunDir);
  float glitter=pow(max(0.,glint),96.);
  float dots=smoothstep(.34,.456,rough+.08*choppy);
  float strand=smoothstep(.0,.78,sand)*(1.-smoothstep(17.,26.,rad+rough+3.*(hue-.5)));
  float shoreWater=smoothstep(-1.27,-.17,lag)*sand;
  vec2 bed=p+vec2(.13*choppy,.19*wave)+vec2(.16*wind,.13*swash);
  float closeUp=1.-smoothstep(5.,29.,dist);
  float brushStroke=texture2D(brush,p*vec2(.17,.37)+vec2(t*.015,rough*.057)).g-.6;
  if(toon>.5){
   // Broad bands over the shelf. Break the edges with the moving wave field,
   // without posterizing reflections, moonlight or the bioluminescent wake.
   float bank=shelf+.19*(hue-.5)+.07*wind;
   col=mix(vec3(.095,.40,.68),vec3(.06,.62,.76),smoothstep(.08,.72,bank));
   col=mix(col,vec3(.105,.77,.79),smoothstep(.62,.86,bank));
   col=mix(col,vec3(.34,.86,.81),smoothstep(.37,.73,shallow+.15*wind));
   col=mix(col,vec3(.66,.92,.83),max(shoreWater,strand*.55));
   col+=vec3(.05,.055,.046)*smoothstep(.46,.57,hue+.086*wind);
   vec2 strokes=p*vec2(.72,3.8)+vec2(-t,.68*t+choppy);
   float spark=n(strokes)+.11*wind+.14*(hue-.5);
   float aa=clamp(.55*fwidth(spark),.025,.16);
   dots=smoothstep(.91-aa,.91+aa,spark)*(.24+.3*max(glint,0.));
   glitter=smoothstep(.963,.994,glint)*.55;
  }else{
   vec3 deep=mix(vec3(.015,.33,.62),vec3(.009,.56,.71),shelf);
   col=mix(deep,vec3(.094,.78,.8),shallow*(.76+.24*hue));
   col=mix(col,vec3(.73,.839,.696),beach*.84);
   col=mix(col,vec3(.08,.37,.43),smoothstep(-1.03,.7,lag)*(1.-sand)*.68);
   float ref=pow(max(.0,1.-abs(dir.y)),3.);
   col+=vec3(.86,1.,1.)*(.23*(hue-.5)+rough*(.135+.3*shallow)+ref*.29);
   float caustic=abs(n(p*2.7+choppy*.66+t*.22)-.49);
   col+=vec3(.12,.16,.14)*(1.-smoothstep(.0,.135,caustic))*shallow*(.27+tiny);
   col=mix(col,vec3(.49,.89,.86)+vec3(.31*rough),strand*(1.-beach)*.89);
   col*=.92+.14*n(p*.14+clock*.014);
   col=mix(col,col*vec3(.46,.75,.79),.66*shallow*smoothstep(.61,.77,hue+.16*tiny));
   vec2 cell=fract(bed*2.1)-.5;
   float peb=n(floor(bed*2.1)*3.6);
   float bottom=1.-smoothstep(.09,.37,length(cell*vec2(.74,1.2))*(1.1+rough*.67));
   col=mix(col,vec3(.18,.46,.41),bottom*smoothstep(.56,.81,peb)*sand*shallow*.77);
   if(closeUp>.01){
    vec2 uv=bed*2.45+.12*vec2(t,-t);
    float detail=n(p*28.+wave*.1+clock*.24);
    float crease=abs(n(uv)+n(uv*.71+vec2(.4*t,.19*t))-.94);
    float pattern=(1.-smoothstep(.01,.125,crease))*(.24+.31*detail);
    col=mix(col,vec3(.12,.775,.746)+vec3(.29,.12,.096)*choppy+vec3(.11*tiny),.56*closeUp*sand*shallow*(1.-shoreWater));
    col+=vec3(.33,.37,.29)*pattern*shallow*closeUp;
    col+=vec3(.058*(detail-.5)+.037*brushStroke)*closeUp;
   }
  }
  if(closeUp>.01){
   vec2 water=p+vec2(wave,choppy)*.17;
   if(p.y>16. && p.y<25. && abs(p.x-6.)<9.){
    for(int i=0;i<7;i++){
     float k=float(i);
     float a=clock*.36+k*.092;
     vec2 pos=vec2(7.+5.3*sin(a)+sin(105.*k),22.8+1.86*cos(a)+cos(k*13.2));
     vec2 ax=normalize(vec2(5.3*cos(a),-1.86*sin(a)));
     vec2 diff=water-pos;
     vec2 uvf=vec2(dot(diff,ax),dot(diff,vec2(ax.y,-ax.x)));
     uvf.y+=.017*sin(uvf.x*12.-clock*6.);
     float shape=length(uvf*vec2(5.4,17.));
     float fin=length((uvf+vec2(.211,0.))*vec2(19.,16.));
     col=mix(col,vec3(.035,.295,.36),closeUp*.77*(1.-smoothstep(.64,1.08,min(shape,fin))));
    }
   }
  }
  if(toon<.5){
   float causticB=abs(n(p*2.21-choppy*.54+t*.3)-n(p*1.86+wave*.4-t*.25));
   col+=vec3(.33,.24,.15)*(1.-smoothstep(.0,.124,causticB))*sand*shallow*(.46+.4*wind);
   col+=vec3(brushStroke*.11+wave*.059);
  }
  // Advect the lace behind breaking crests. Thin, porous white lines at actual contact with the shore.
  vec2 drift=p+vec2(.274,.56)*clock;
  vec2 laceUV=drift+vec2(choppy,wave)*.069+vec2(n(drift*.9+t*.17),n(drift*.73-t*.09))*.31;
  float micro=n(laceUV*23.);
  float froth=fb(laceUV*4.7+vec2(.09*t,0.));
  float web=abs(n(laceUV*4.1+froth*.93)-.51);
  float lace=(1.-smoothstep(.021,.096+fwidth(web)*.54,web))*(.38+.62*micro);
  float contact=1.-smoothstep(.014,.113,abs(height-wp.y+.044+.032*rough));
  float brokenEdge=smoothstep(-.61,-.025,lag+.34*(froth-.46)+.14*choppy);
  float swirl=smoothstep(.32,.73,froth+.13*wave);
  vec2 filmUV=laceUV+vec2(.086*wave,.078*choppy)+.29*vec2(froth,-froth);
  vec3 bubbles=texture2D(foamFilm,filmUV*vec2(.26,.385)).rgb;
  float gauze=texture2D(foamFilm,filmUV*.591+vec2(.0,clock*.106)).r;
  float lacework=clamp(bubbles.r*.82+bubbles.g*.37+gauze*.36+lace*.27,0.,1.);
  float foam=contact*(.46+.38*swirl)+brokenEdge*(.32*lacework+.42*swirl);
  float wetLine=height-tide;
  float lastBreak=sin(phaseAt(p,clock)-.96+choppy*.66);
  float aerated=smoothstep(-.97,-.12,wetLine+.14*rough+.076*lastBreak);
  float residual=aerated*smoothstep(-.32,.89,lastBreak+froth-.39)*(1.-.81*smoothstep(.09,.29,wp.y-tide));
  foam+=residual*(.05+.68*lacework);

  vec2 pier=p-vec2(6.21,18.95);
  float pierShadow=(1.-smoothstep(.66,1.34,abs(pier.x+.28+wave*.24)))*(1.-smoothstep(3.8,4.39,abs(pier.y)));
  vec2 rel=p-hullPose.xy;
  vec2 boatLocal=vec2(dot(rel,vec2(hullPose.w,-hullPose.z)),dot(rel,hullPose.zw));
  float hull=length((boatLocal+rough*.08)*vec2(1.,.39));
  float swept=0.;
  float biolume=night*seaGlow;
  if((abs(knot)>.04||biolume>.003)&&dist<75.){
    for(int j=0;j<16;j++){
     vec4 mark=wakeMarks[j];
     float age=clock-mark.z;
     if(age<0.||age>3.6||mark.w<=0.)continue;
     vec2 r=p-mark.xy;
     float gap=length(r+vec2(.105*choppy,.08*wave)*age)+.214*rough+.27*(froth-.5);
     float ring=gap-.16-age*.68;
     swept=max(swept,(1.-smoothstep(.012,.66+age*.114,abs(ring)))*(1.-smoothstep(.08,3.6,age))*mark.w);
    }
  }
  float aft=-sign(knot)*boatLocal.y;
  float washLine=abs(boatLocal.x)-.51-.314*aft+.28*rough+.32*(froth-.52);
  float bowWake=smoothstep(-1.16,.27,aft)*(1.-smoothstep(.5,4.2,aft))*(1.-smoothstep(.01,.39,abs(washLine)))*min(1.,abs(knot)*.31);
  swept=max(swept,.79*bowWake);
  foam+=swept*(.076+.60*lacework+.42*swirl);
  col*=1.-.37*pierShadow-.47*(1.-smoothstep(.46,.91,hull));
  col+=.46*(1.-smoothstep(.02,.103,abs(hull-.69+wave*.068)))*tiny;
  float reflectivity=pow(clamp(1.-abs(dir.y),0.,1.),4.);
  col=mix(col,haze,reflectivity*.18);
  col+=.04*shallow*vec3(.69,.86,.85);
  float crest=wp.y-tide;
  float steep=smoothstep(.09,.37,crest+.05*choppy);
  float curl=sin(phaseAt(p,clock)-.53+.68*choppy);
  float wash=smoothstep(-1.19,-.27,lag)*smoothstep(.21,.98,curl+.36*wave);
  float roll=surge*smoothstep(.122,.292,crest+.18*slope.z+.12*(froth-.42));
  float white=roll*smoothstep(.32,.68,froth+.15*choppy+.091*wind);
  float eddy=smoothstep(-1.23,-.23,lag+rough*.23)*surge;
  float threads=fb(vec2(dot(p,vec2(-.62,.36)),dot(p,vec2(2.41,4.86))+clock*3.5));
  float spindrift=smoothstep(.54,.77,threads+.084*choppy)*surge*smoothstep(.021,.16,crest);
  float windLane=smoothstep(.32,.67,fb(drift*vec2(.18,.361)+.52*choppy)+.066*wind);
  float offshore=mix(.88,.24,smoothstep(19.,57.,length(p)));
  foam+=windLane*offshore*(white*(.51+.84*lacework+.57*swirl)+.49*spindrift);
  foam+=wash*(.43*lacework+.36*swirl)+.32*eddy*lacework;
  if(toon>.5){
   float ribbon=1.-smoothstep(.045,.089,abs(lag+.09+.074*(froth-.5)));
   foam=max(ribbon,.88*smoothstep(.23,.36,foam+.1*swirl));
   micro=.64;
  }
  col=mix(col,vec3(.035,.55,.61),.16*roll);
  col+=vec3(.012,.132,.14)*steep*(1.-beach);
  col=mix(col,vec3(.96,1.,.988),clamp(foam*(.72+.41*micro),0.,.975));
  if(wet>.1 && closeUp>.04){
    vec2 m=p*2.;
    float tick=clock*2.93+rnd(floor(m));
    float radius=fract(tick);
    float r=abs(length(fract(m)-.5)-radius*.49);
    col+=.24*wet*(1.-smoothstep(.0,.032,r))*(1.-radius)*closeUp;
  }
  col*=tint;
  col+=vec3(.42,.426,.451)*(1.-night)*overcast*clamp(foam,0.,1.);
  col+=flash*vec3(.42,.5,.59);
  col+=vec3(.01,.27,.359)*night*shallow*(.51*white+.3*wash+.36*foam)*(.32+.62*n(p*24.));
  col+=sunColor*(glitter*(.19+tiny*.78)+dots*(1.-night*.6))*(1.-wet*.88);
  float horizon=1.-smoothstep(.02,.52,abs(dir.y));
  vec3 refl=reflect(dir,normalize(vec3(nn.x*.54,1.,nn.z*.51)));
  if(horizon>.014){
    vec3 mirror=paintedSky(vec3(refl.x,abs(refl.y),refl.z),true);
    col=mix(col,mirror*(.87+.17*rough),horizon*(.54+.33*rough));
  }
  if(liveMirror>.0&&dist<99.){
    vec4 q=mirrorVP*vec4(wp.x,tide,wp.z,1.);
    vec2 uv=q.xy/q.w*.5+.5;
    uv+=vec2(wave*.011,rough*.031+.007*wind)*(.57+surge);
    vec4 shine=textureLod(mirrorTex,uv,0.);
    float alpha=shine.a*smoothstep(.0,.045,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
    vec3 sampleRGB=sqrt(max(shine.rgb,vec3(0.)));
    float fac=liveMirror*(.246+.46*horizon)*(1.-.51*steep)*alpha;
    col=mix(col,sampleRGB*(.79+.17*wave)+vec3(.024,.053,.075),fac);
  }
  float wake=dot(normalize(dir.xz),normalize(realSun.xz));
  float stripe=smoothstep(.952,.998,wake+.019*rough)*smoothstep(.08,.96,abs(realSun.z)+.3);
  float glimmer=smoothstep(.13,.46,rough+.39*wave+.096*wind);
  col+=mix(vec3(1.,.668,.326),vec3(.76,.87,1.),night)*stripe*glimmer*(.184+.79*evening+.6*night+.48*sunrise)*(.43+.57*horizon)*(1.-overcast);
  if(biolume>.002){
   // The patches glow where the shoals break and in the wake of a moving body.
   vec2 cellUV=p+vec2(choppy,wave)*.14+vec2(.076,.048)*clock;
   float bedLife=smoothstep(.15,.73,fb(cellUV*.81)+.127*sin(p.x*1.38+t));
   float rim=smoothstep(-1.35,-.136,height-tide+.12*wind);
   float tideGlow=rim*(.47*bedLife+.57*clamp(foam,0.,1.)+.33*wash+.29*swirl);
   float filament=.137+1.16*smoothstep(.305,.729,fb(cellUV*3.7)+wave*.371)+.19*lacework;
   float shine=clamp((tideGlow*.657+swept*.916+.06*white)*filament,0.,1.28);
   float points=smoothstep(.738,.962,n(cellUV*16.3)+.186*sin(4.56*clock+p.y*35.))*(.43+.57*closeUp);
   float hazeB=smoothstep(-1.88,-.26,height-tide)*bedLife;
   col*=1.-.32*biolume*rim;
   col+=biolume*(vec3(.003,.057,.269)*hazeB+vec3(.005,.25,.99)*shine+vec3(.009,.346,.41)*shine*shine+vec3(.63,1.51,2.21)*points*shine);
  }
  col=mix(col,haze,smoothstep(66.,230.-fogginess*119.,dist)*.8);
  col=mix(col,haze,fogginess*smoothstep(13.,80.,dist)*.6);
  col=mix(col,haze,smoothstep(176.,313.,dist));
  gl_FragColor=sRGBTransferEOTF(vec4(max(col,vec3(0.)),1.));
  #include <colorspace_fragment>
 }`
}))
ocean.frustumCulled=false
scene.add(ocean)
const sky=new T.Mesh(new T.SphereGeometry(414,40,18),new T.ShaderMaterial({
 uniforms:U,side:T.BackSide,depthWrite:false,
 vertexShader:`varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:shared+seascape+`
 varying vec3 pos;
 void main(){
  vec3 d=normalize(pos);d=normalize(d+vec3(0.,min(.135,max(0.,cameraPosition.y-9.)*.0038),0.));
  vec3 col=paintedSky(d,false);
  gl_FragColor=sRGBTransferEOTF(vec4(max(col,vec3(0.)),1.));
  #include <colorspace_fragment>
 }`
}))
scene.add(sky)
function sail(x,z,s){
 let tan=0xfffaff;s*=.79
 lump(0,.12,0,s*.81,s*.19,s*.29,0x815134,0,1,.01)
 cyl(0,.18,0,.018*s,1.84*s,0x533622)
 B.tri([-.04*s,2*s,0],[-.74*s,.42*s,0],[-.04*s,.38*s,.12*s],tan,10)
 B.tri([.04*s,1.71*s,0],[.04*s,.36*s,.04*s],[.58*s,.41*s,0],0xfff8e8,10)
 B.tri([0,1.97*s,0],[0,1.76*s,0],[.4*s,1.85*s,0],0xd26b40)
 let ship=finish(island,false);ship.position.set(x,0,z)
 let action=hit('扬帆',x,s,z,2.1*s,2*s,1.2*s,()=>{ship.userData.speed=3;toast('顺风启航')})
 ships.push({ship,x,z,action})
}
for(let a of [[-40,-30,1.34],[-31,-48,1.1],[-13,-47,1.36],[2,-58,1.76],[30,-20,1.15],[38,11,1.45],[17,42,1.35],[-36,21,1.4]])sail(...a)

