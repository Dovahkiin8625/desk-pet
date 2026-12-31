// South bay, weather and wildlife. Keep all moving objects on a single clock.
const coast=new T.Group(),gulls=[]
scene.add(coast)
let skySeed=seed
seed=16065
const chimney=V(-9.42,9.375,-3.28)
for(let k=0;k<11;k++){
 let y=7.68+k*.143
 let r=.491+.017*sin(k*.61)
 box(chimney.x,y,chimney.z,r,.141,r,0xc5ae89,7)
 for(let s of [-1,1]){
  for(let j of [-1,1]){
   box(chimney.x+j*r*.25,y,chimney.z+s*r*.5,r*.49,.126,.031,pick([0xa44f36,0xa76042,0xc07a4c]),16)
   box(chimney.x+s*r*.5,y,chimney.z+j*r*.25,.03,.126,r*.49,pick([0x9e523b,0xbc6944]),16)
  }
 }
}
box(chimney.x,9.224,chimney.z,.676,.134,.676,0x473632,7)
cyl(chimney.x,9.29,chimney.z,.217,.093,0x583927,.219,16)
cyl(chimney.x,9.378,chimney.z,.166,.012,0x342727)
finish(coast)
const smokeCount=24,smokeGeo=new T.BufferGeometry(),sparks=new T.BufferGeometry()
smokeGeo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(smokeCount*3),3))
smokeGeo.setAttribute('offset',new T.Float32BufferAttribute(Array.from({length:smokeCount},(_,i)=>i/smokeCount),1))
const smoke=new T.Points(smokeGeo,new T.ShaderMaterial({
 transparent:true,depthWrite:false,uniforms:U,
 vertexShader:`uniform float clock,surge;attribute float offset;varying float age;
 void main(){
  age=fract(offset+clock*.156);
  float f=age,drift=f*f*(3.2+surge*1.7);
  vec3 p=vec3(-9.42-drift+.39*f*sin(6.*f-clock*1.35),9.37+4.13*f+.14*sin(offset*150.)*f,-3.28+drift*.21+f*.36*cos(clock*1.7-6.*f));
  vec4 mv=viewMatrix*vec4(p,1.);
  gl_PointSize=min(290.,(.31+2.28*f)*(1.+.12*sin(offset*244.))*projectionMatrix[1][1]*viewH*.5/max(.1,-mv.z));
  gl_Position=projectionMatrix*mv;
 }`.replace('uniform float clock','uniform float viewH;uniform float clock'),
 fragmentShader:shared+`
 varying float age;
 void main(){
  vec2 uv=gl_PointCoord-.5;
  float shape=length(uv)+.145*(fb(uv*6.+age*8.+clock*.26)-.5);
  float a=(1.-smoothstep(.075,.484,shape))*(1.-smoothstep(.01,1.,age))*.35;
  gl_FragColor=vec4(mix(vec3(.91,.872,.785),vec3(.21,.244,.34),night),a);
  #include <colorspace_fragment>
 }`
}))
U.viewH={value:900}
smoke.frustumCulled=false;coast.add(smoke)
let spray=[]
for(let [x,z,w,h] of breakers){
 let r=hypot(x,z)
 for(let j=0;j<118;j++){
  let a=1.11+rand(-1.45,1.45)
  spray.push({x:x+cos(a)*w*.93,z:z+sin(a)*w*.91,w,h,angle:a,delay:rand(0,.281),speed:rand(.46,1.19),r})
 }
}
let sprayBuf=new T.Float32BufferAttribute(new Float32Array(spray.length*3),3)
sparks.setAttribute('position',sprayBuf)
const splash=new T.Points(sparks,new T.PointsMaterial({color:0xf8ffff,transparent:true,opacity:.87,size:.135,depthWrite:false}))
splash.frustumCulled=false;coast.add(splash)
function gull(){
 const body=new T.Group(),wings=[]
 ell(0,0,0,.258,.101,.09,0xfff9e6,0,0,13)
 ell(.186,.065,0,.104,.091,.087,0xfffdf2,0,0,12)
 for(let s of [-1,1]){
  ell(.225,.091,s*.072,.014,.014,.009,0x232629,0,0,7)
  B.tri([-.116,.033,0],[-.419,.035,s*.121],[-.38,.019,0],0xdddcca)
 }
 rod([.264,.055,0],[.401,.048,0],.031,0xe49926,.005,7,0)
 finish(body,false)
 for(let s of [-1,1]){
  let wing=new T.Group()
  let blade=(u,v)=>{
   let bend=.19*sin(v*PI)-.074*v*v
   let x=.115-.292*v*v+.07*sin(v*4)-u*(.26-.189*v*v)
   return [x,bend+.038*sin(PI*u),s*(.042+.787*v)]
  }
  gridMesh(4,12,blade,(u,v)=>v>.8?0x34404b:u>.83?0xfffcf0:0xe9edf0,0)
  for(let j=0;j<6;j++){
   let t=.64+.06*j,b=blade(.46,t),c=blade(1,t+.057)
   B.tri(b,c,[c[0]-.053,c[1]-.018,c[2]+s*.039],j<2?0xe2e7ef:0x3d4955)
  }
  finish(wing,false);body.add(wing);wings.push(wing)
 }
 coast.add(body);return {body,wings}
}
for(let i=0;i<9;i++){
 let g=gull()
 g.body.scale.setScalar(rand(.68,1.03))
 gulls.push(g)
}
seed=skySeed
let waveMode=0,seaCycle=0,seaLength=5,startWave=.045,targetWave=.045,roughPhase=false
function updateCoast(dt){
 U.viewH.value=canvas.height
 seaCycle+=dt
 if(seaCycle>=seaLength){
  seaCycle=0;roughPhase=!roughPhase;startWave=targetWave
  targetWave=roughPhase?.74+Math.random()*.26:.012+Math.random()*.105
  seaLength=roughPhase?8+Math.random()*8:10+Math.random()*14
 }
 let wave=mix(startWave,targetWave,smooth(0,4.85,seaCycle))
 wave=waveMode?[0,.018,.51,1][waveMode]:mix(wave,1.,weather===5?.92:weather===2?.49:weather===1?.074:0)
 U.surge.value=wave=waveMode?wave:mix(U.surge.value,wave,1-exp(-3.26*dt))
 let active=0
 // Force cannot exceed wave. Reject inactive droplets before sampling six swells.
 for(let s of spray){
  if(s.speed*wave<.115)continue
  let q=breakerPhase(s.x,s.z,now)
  let age=(q+TAU*100-.48)%TAU/1.68-s.delay
  if(age<0||age>=.32+wave*.53)continue
  let force=wave*smooth(.014,.195,seaY(s.x,s.z,now-age+.43)-U.tide.value)
  if(force<.055)continue
  let duration=.32+force*.53
  if(age>=duration)continue
  let t=age/duration,spread=.73*t*(.38+.7*s.speed)
  let h=.08+3.99*t*(1-t)*s.speed*force*(.59+s.h*.81)
  sprayBuf.setXYZ(active++,s.x+cos(s.angle)*spread,h+U.tide.value,s.z+sin(s.angle)*spread)
 }
 sparks.setDrawRange(0,active)
 if(active){
  sprayBuf.clearUpdateRanges()
  sprayBuf.addUpdateRange(0,active*3)
  sprayBuf.needsUpdate=true
 }
 splash.material.size=.033+.061*wave
 splash.material.opacity=(.58+.28*wave)*(1.-U.night.value*.56)
 gulls.forEach(({body,wings},i)=>{
  let j=i%3,t=now*(.136+.018*floor(i/3))+floor(i/3)*2.118+j*.169
  let r=18.8+1.62*j+sin(t*3.+i)
  let y=max(ground(cos(t)*r,sin(t)*r*.91)+.93,4.72+1.04*j+1.67*sin(t*2.6+j*.63)+2.18*cos(t*.82+i*.37))
  let X=cos(t)*r,Z=sin(t)*r*.91
  // Fly over the orchard and the new hill before descending along the beach.
  y=max(y,8.46*(1-smooth(4.85,9.68,hypot(X-17.16,Z+4.62))),12.54*(1-smooth(6.,13.,hypot(X+2.8,Z+19.8))))
  body.position.set(X,y,Z)
  body.rotation.order='YXZ';body.rotation.y=-t-PI/2
  body.rotation.z=.076*cos(t*2.6);body.rotation.x=.146+.108*sin(t*2.)
  let flap=.044+(.68+.2*wave)*sin(now*7.97+i*2)*smooth(-.22,.52,sin(now*1.31+i))
  wings[0].rotation.x=flap;wings[1].rotation.x=-flap
 })
}


// A breaking sheet fans upwards before its lip separates into droplets.
const fanGeometry=new T.BufferGeometry()
{
 let xyz=[],st=[],sizes=[],faces=[]
 for(let [x,z,r,h] of breakers){
  for(let j=0;j<=7;j++)for(let i=0;i<=28;i++){
   let k=xyz.length/3
   xyz.push(x,0,z);st.push(i/28,j/7);sizes.push(r,h)
   if(i&&j)faces.push(k-30,k-29,k-1,k-1,k-29,k)
  }
 }
 for(let [n,list,size] of [['position',xyz,3],['uv',st,2],['dimensions',sizes,2]])fanGeometry.setAttribute(n,new T.Float32BufferAttribute(list,size))
 fanGeometry.setIndex(faces)
}
const whitewater=new T.Mesh(fanGeometry,new T.ShaderMaterial({
 transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:U,
 vertexShader:shared+waterField+`
 attribute vec2 dimensions;
 varying vec2 tex;
 varying float opacity;
 void main(){
  vec2 center=position.xz;
  float a=1.11+3.26*(uv.x-.5);
  vec2 normal=vec2(cos(a),sin(a));
  vec2 p=center+dimensions.x*normal;
  float q=phaseAt(p,clock);
  float k=clamp(mod(q-.39,6.283185)*.673,0.,1.);
  float impact=smoothstep(.024,.216,swell(p,clock-.884*k+.41));
  float life=4.*k*(1.-k);
  float tear=n(p*4.+clock*.33);
  float height=surge*impact*(.31+dimensions.y*.86)*life*(.63+tear*.589)*sin(uv.x*3.14159);
  float v=uv.y;
  float y=tide+height*v-.071+.054*sin(uv.x*38.+clock*5.);
  vec2 point=p+normal*(.08+.45*v*k-.103*sin(v*3.14));
  tex=vec2(uv.x*12.+p.x,v*3.-clock*1.3);
  opacity=clamp(height*1.36,0.,1.)*(1.-v*v);
  gl_Position=projectionMatrix*viewMatrix*vec4(point.x,y,point.y,1.);
 }`,
 fragmentShader:shared+`
 varying vec2 tex;
 varying float opacity;
 void main(){
  float mist=fb(tex*2.4);
  float foam=smoothstep(.1,.59,mist+.45*opacity);
  gl_FragColor=vec4(mix(vec3(.42,.92,1.),vec3(.99,1.,1.),mist)*tint,foam*opacity*.86);
  #include <colorspace_fragment>
 }`
}))
whitewater.frustumCulled=false;coast.add(whitewater)

