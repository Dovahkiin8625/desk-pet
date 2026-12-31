// North garden. Stay on a separate random stream so the flowers offshore remain stable.
const yardSeed=seed,pondY=3.044,rotors=[],koi=[],crops=[],gardenLights=[],yard=new T.Group()
seed=47019;island.add(yard)
function pinwheel(x,z,h,size,angle,colors){
 let y=ground(x,z)+h
 cyl(x,y-h-.09,z,.024,h+.09,0xdfae63,.017)
 for(let j=0;j<3;j++)cyl(x,y-.21+.045*j,z,.026,.019,0xf2ead5)
 finish(yard)
 let hub=new T.Group();yard.add(hub);hub.position.set(x,y,z);hub.rotation.y=angle
 for(let i=0;i<4;i++){
  let a=i*PI/2
  const pos=(u,v,w)=>[size*(cos(a)*u-sin(a)*v),size*(sin(a)*u+cos(a)*v),size*w]
  gridMesh(5,8,(u,v)=>pos(v*(.985-.36*u),v*(u*.73-.13),.16+.31*sin(PI*u)*v-.11*v), (u,v)=>shade(colors[i],.81+.33*sin(3.14*u)),16)
  gridMesh(5,7,(u,v)=>pos((.62-.16*u)*v,.583*v-.55*u*v,.19+.22*v*sin(3.14*u)-.132*v),shade(colors[i],.68),16)
 }
 ell(0,0,size*.23,.047,.047,.039,brass,13,0,10)
 let m=finish(hub,false)
 let rotor={m,s:rand(1.2,2.36),kick:0};rotors.push(rotor)
 const prop=hit('拨动小风车',x,y,z,size*2,size*2,.32,()=>{rotor.kick=12;chime(988)})
 prop.observe=true;prop.rotor=rotor
}
for(let [x,z,h,s,a] of [[-6.04,4.48,1.09,.295,1.03],[-6.52,4.25,.86,.217,.97],[-2.01,4.28,.96,.27,-.69],[.49,3.61,1.18,.309,.3],[3.97,7.48,1.03,.30,.4],[-8.63,2.68,1.2,.31,1.07]]){
 pinwheel(x,z,h,s,a,x<0?[0xf77d61,0xffe094,0x4abfc3,0xfff4d0]:[0xffafb6,0x64cec2,0xffc446,0x91a2ea])
}
function riverRock(x,y,z,r,h,d,green=true){
 let a=rand(-.61,.61)
 lump(x,y,z,r,h,d,pick([0x7a7871,0x7f8078,0x928e79,0x676866,0x646667]),7,1,.134,a)
 if(green){
  lump(x,y+h*.79,z,r*.719,h*.306,d*.719,pick([0x869834,0x72873e,0x789548,0x99af47]),1,1,.14,a)
  for(let j=0;j<11;j++)petals(x+rand(-.4,.4)*r,y+h*1.037,z+rand(-.38,.38)*d,r*rand(.057,.16),0xa2ba55,5)
 }
}
for(let i=0;i<138;i++){
 let a=TAU*i/138,z=-13+12.68*sin(a),x=-1.95+12.52*cos(a)
 if(x>6.8&&z> -12.6||z>-6.94||z>-9.2&&abs(x)<9.89)continue
 let h=ground(x,z),r=rand(.46,1.28)
 if(h<-.88||yardEdge(x,z)>1.38)continue
 riverRock(x,max(.04,h*.47),z,r,max(.74,h*.497+rand(.095,.5)),r*.88,h>1)
}
for(let j=0;j<69;j++){
 let a=TAU*j/69,r=1+.061*cos(a*3+PI)-.034*sin(a*5)
 let x=-2.14+3.11*r*cos(a),z=-13.55+2.33*r*sin(a)
 if(z< -15&&abs(x+2.24)<1.22)continue
 let size=rand(.135,.43)
 riverRock(x,3.06,z,size,size*rand(.46,.98),size*.78,j%4===0)
 if(j%3===0){
  for(let i=0;i<13;i++){
   let l=rand(.25,.71),a=rand(0,TAU)
   rod([x,2.94,z],[x+l*cos(a)*.32,3.06+l,z+l*sin(a)*.32],.016,0x85ad44,.002,4,5)
  }
  if(j%2===0)for(let i=0;i<3;i++){
   let X=x+rand(-.13,.13),Y=3.68+rand(-.046,.22),Z=z+rand(-.1,.1)
   rod([x,3.01,z],[X,Y,Z],.009,0x739349)
   ell(X,Y,Z,.026,.112,.026,0x93472b,0,0,7)
  }
 }
}
for(let i=0;i<124;i++){
 let x=rand(-9.5,4.3),z=rand(-22.3,-15.5),y=ground(x,z)
 if(northTrail(x,z)<.55||gardenPlot(x,z)||y<3.61||abs(x+2.29)<1.13&&z> -18.3||z< -19.5&&abs(x+2.08)<2.14)continue
 let w=rand(.31,1.14)
 riverRock(x,y-.23,z,w,w*rand(.72,1.18),w*.83)
}
// A two-step spring, two falling curtains, the splash pools and foam share the same positions.
for(let s of [-1,1])for(let j=0;j<6;j++){
 let z=-15.38-j*.531,x=-2.35+s*(1.19+rand(-.14,.17))
 riverRock(x,ground(x,z)-.43,z,.65,rand(.81,1.52),.83)
}
riverRock(-2.37,5.68,-16.48,1.26,.89,.84,false)
riverRock(-2.74,7.89,-17.96,1.19,.84,.58,false)
for(let j=0;j<220;j++){
 let a=rand(0,TAU),r=sqrt(rand())*.92,x=-2.14+3*r*cos(a),z=-13.55+2.1*r*sin(a)
 let s=rand(.027,.173)
 ell(x,ground(x,z)+.033,z,s,.53*s,s*.78,pick([0xdab883,0x868170,0x91a17a,0x93c799,0xb1a079]),7,a,6)
}
finish(yard)
// Travel time runs along a parabola, so the same foam flecks accelerate
// down the fall. Offsets let thin streams peel away from the main jet.
function cascade(head,foot,width,offset,order=4){
 const mat=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
  uniforms:{...U,lip:{value:V(...head)},foot:{value:V(...foot)},width:{value:width},offset:{value:offset}},
  vertexShader:shared+`
   uniform vec3 lip,foot;
   uniform float width,offset;
   varying vec2 uvFlow;varying float travel;
   void main(){
    float t=1.-uv.y,u=uv.x-.5;
    float time=t*sqrt((lip.y-foot.y)/5.)-clock;
    travel=t;uvFlow=vec2(uv.x,time);
    float fold=n(vec2(uv.x*7.+offset,time*2.7));
    float spurt=n(vec2(offset,time*3.))-.5;
    vec3 p=mix(lip,foot,vec3(t,t*t,t));
    p.x+=width*(u*(1.-.18*sin(t*3.14)+.28*t*t)+.075*(fold-.5)*t);
    p.x+=width*spurt*.091*t;
    p.y+=.047*sin(uv.x*15.+offset)*(1.-t);
    p.z+=.12*sin(t*3.14)+(.13*fold+.17*spurt*t)*min(width,1.);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
  fragmentShader:shared+`
   uniform float width,offset;
   uniform vec3 lip,foot;
   varying vec2 uvFlow;varying float travel;
   void main(){
    float u=uvFlow.x,t=uvFlow.y;
    float fall=travel;
    // Long-lived channels, moving lace and very fine droplets.
    float w=max(.35,width);
    float shear=n(vec2(u*w*4.+offset,t*2.2))-.5;
    vec2 v=vec2(u*w+.088*shear+offset,t);
    float body=fb(v*vec2(6.,2.7));
    float lace=fb(v*vec2(22.,9.)+body*.63);
    float fine=n(v*vec2(79.,14.)+lace*.8);
    float breakup=smoothstep(.25,1.,fall);
    float edges=abs(u-.5)*2.+.32*(body-.5)+.14*(lace-.5);
    float mask=1.-smoothstep(.70,1.,edges);
    float channel=n(vec2(u*6.*w+offset,clock*.39+fall*.45));
    float froth=smoothstep(.47,.84,body*.26+lace*.44+fine*.30+.12*channel
                    +.025*breakup+.067*smoothstep(.85,1.,fall));
    float sparkle=smoothstep(.71,.91,fine+.15*lace)*smoothstep(.45,.7,body);
    float alpha=mask*mix(.34,.98,froth+.15*channel);
    alpha*=smoothstep(.03,.15+breakup*.26,body+.22*(1.-breakup));
    if(alpha<.025)discard;
    vec3 c=mix(vec3(.018,.22,.25),vec3(.21,.64,.66),body*.7+.3*channel);
    c=mix(c,vec3(.77,.95,.99),froth)+.38*sparkle;
    if(toon>.5){
     float stream=smoothstep(.48,.56,.58*body+.42*channel);
     float white=smoothstep(.48,.61,froth+.18*breakup);
     c=mix(vec3(.044,.39,.56),vec3(.21,.76,.78),stream);
     c=mix(c,vec3(.84,1.,.99),white);
     alpha=mix(alpha,mask*(.64+.32*white),.8);
    }
    gl_FragColor=vec4(c*tint,alpha);
    #include <colorspace_fragment>
   }`})
 const mesh=new T.Mesh(new T.PlaneGeometry(1,1,width>.5?38:10,44),mat)
 mesh.frustumCulled=false;mesh.renderOrder=order;yard.add(mesh)
}
function pool(x,y,z,w,d,center,ledge=false){
 const mat=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
  uniforms:{...U,center:{value:V(...center)},ledge:{value:+ledge}},
  vertexShader:shared+`
   varying vec3 p;
   varying vec2 q;
   void main(){
    q=uv;p=position;
    p.y+=.009*sin(6.*p.x+clock*2.)+.007*cos(8.*p.z-clock*1.71);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
  fragmentShader:shared+`
   uniform vec3 center;uniform float ledge;
   varying vec3 p;varying vec2 q;
   void main(){
    vec2 at=(p.xz-center.xz)*vec2(.78,1.+ledge);
    float d=length(at);
    float swash=fb(p.xz*vec2(3.,6.)+vec2(.24,-.33)*clock);
    float fleck=fb(p.xz*17.+vec2(0.,-clock*3.)+swash);
    float wave=d+.14*(swash-.5);
    float ripple=sin(19.*wave-clock*5.);
    float fr=pow(1.-abs(normalize(cameraPosition-p).y),3.);
    float churn=1.-smoothstep(.36,1.32,wave+.48*(fleck-.5));
    float foam=churn*smoothstep(.26,.57,fleck+.35*churn+.18*ripple);
    float glint=smoothstep(.82,.99,ripple)*smoothstep(.45,.73,swash+.21*fleck);
    vec3 c=mix(vec3(.018,.25,.24),vec3(.125,.655,.57),swash+.04*ripple);
    if(toon>.5){
     c=mix(vec3(.028,.34,.41),vec3(.103,.54,.53),smoothstep(.43,.55,swash));
     foam=smoothstep(.34,.55,foam);
    }
    c=mix(c,skyColor*.93,fr);
    c+=glint*(.13+.63*exp(-d))+.27*smoothstep(.68,.79,swash+.094*ripple);
    c=mix(c,vec3(.89,1.,.99),foam);
    float edge=ledge>.5?1.-smoothstep(.35,.51,length(q-.5)+.08*(fleck-.5)):1.;
    gl_FragColor=vec4(c*tint,edge*(.46+.12*toon+.26*fr+.5*foam+.16*glint));
    #include <colorspace_fragment>
   }`})
 const mesh=new T.Mesh(new T.PlaneGeometry(w,d,48,32).rotateX(-PI/2).translate(x,y,z),mat)
 mesh.renderOrder=3;yard.add(mesh)
}
pool(-2.14,pondY,-13.55,7.36,5.38,[-2.14,pondY,-14.8])
pool(-2.46,6.50,-16.43,2.02,1.02,[-2.55,6.5,-16.44],true)
cascade([-2.67,8.75,-17.96],[-2.53,6.39,-16.4],1.24,3)
cascade([-2.39,8.73,-17.91],[-2.11,6.41,-16.29],.34,17,5)
cascade([-2.36,6.53,-16.30],[-2.04,2.96,-14.83],1.31,26)
cascade([-2.08,6.52,-16.22],[-1.79,2.94,-14.66],.145,21,5)
cascade([-2.77,6.54,-16.29],[-2.74,2.97,-14.62],.49,12,5)
cascade([-1.82,6.51,-16.32],[-1.47,2.96,-14.75],.24,7,5)
cascade([-2.19,6.53,-16.24],[-1.98,2.96,-14.56],.37,39,5)
// A rock sill, with dark wet stone behind the translucent water.
{
 const saved=seed
 for(const [x,y,z,r,h,d] of [[-2.59,6.14,-16.47,1.06,.36,.55],[-3.12,6.46,-16.2,.43,.29,.45],
 [-1.66,6.36,-16.27,.46,.26,.45],[-2.35,4.36,-16.12,.91,1.88,.58],[-2.46,7.21,-17.65,.78,1.33,.55],[-2.46,6.82,-17.04,.84,.56,.45],
 [-3.11,3.12,-14.69,.41,.32,.34],[-1.38,3.08,-14.4,.33,.22,.28]]){
   lump(x,y,z,r,h,d,0x47565a,7,2,.10,.06)
 }
 finish(yard);seed=saved
}
const brookMist=particles(690,.085)
brookMist.material.map=discTexture()
brookMist.renderOrder=6
const spindrift=particles(72,.94)
spindrift.material.map=brookMist.material.map
spindrift.renderOrder=7
for(let j=0;j<14;j++){
 let gold=j%3===1?0xff9f22:0xff601d
 ell(0,0,0,.217,.07,.082,j%2?0xfdf5de:gold,12,0,12)
 for(let i=-1;i<2;i++)ell(.104*i,.05+.02*(1-abs(i)),.018*sin(j+i),.057,.012,.045,i===-1&&j%4===1?0x342d2c:j%2?gold:0xfff5e3,12,0,8)
 for(let s of [-1,1]){
  B.tri([-.15,0,0],[-.36,.01,.088*s],[-.25,.011,0],gold)
  ell(.04,0,.081*s,.066,.008,.041,0xffdcc0,0,s*.56,6)
  ell(.141,.032,.048*s,.012,.012,.012,0x422e1e,0,0,6)
 }
 let fish=finish(yard,false);fish.scale.setScalar(rand(.62,1.17));koi.push(fish)
}
for(let i=0;i<31;i++){
 let a=rand(0,TAU),r=rand(.56,.78)
 let x=-2.11+3*r*cos(a),z=-13.55+2.19*r*sin(a)
 if(z< -14&&abs(x+2)<1.31)continue
 let w=rand(.087,.249),c=pick([0x708f31,0x7baf43,0x8db437])
 gridMesh(21,3,(u,v)=>[x+v*w*cos(u*5.92+a),pondY+.024+.023*v*v+.008*cos(u*37),z-w*v*sin(u*5.92+a)],(u,v)=>shade(c,.67+.55*v),5)
 if(i%4===0){
  for(let j=0;j<13;j++){
   let t=j*2.4,d=j*.007
   ell(x+d*cos(t),pondY+.136-d*.69,z+d*sin(t),.061,.078-d*.52,.032,j<5?0xff98ad:0xffd9db,6,-t,8)
  }
  ell(x,pondY+.188,z,.038,.029,.038,0xffcc3c,6,0,8)
 }
}
let feedUntil=-1,feedX=0,feedZ=0
hit('池塘 · 喂锦鲤',-2.14,pondY,-13.55,5.47,.18,3.96,()=>{
 feedUntil=now+9;feedX=clamp(camera.position.x+2.14,-1.41,1.41);feedZ=clamp(camera.position.z+13.55,-1,1)
 chime(784);toast('锦鲤游过来了')
})
finish(yard,false)

// Raised beds with a climbing-vine frame and individual harvest cycles.
const cropIds=['tomato','cabbage','pumpkin']
for(let j=0;j<3;j++){
 let X=-9.54+j*1.45,Z=-13.21
 for(let k=0;k<3;k++){
  for(let s of [-1,1]){
   box(X+s*.506,H+.06+k*.103,Z,.068,.098,3.81,shade(0xb58451,1-.06*k))
   box(X,H+.06+k*.103,Z+s*1.874,1.031,.097,.074,shade(0xc39762,1-.06*k))
  }
 }
 for(let a of [-1,1])for(let b of [-1,1])box(X+a*.51,H+.149,Z+b*1.88,.107,.513,.107,beam)
 box(X,H+.113,Z,.957,.312,3.681,0x66412a,7)
 for(let i=0;i<107;i++){
  lump(X+rand(-.46,.46),H+.264,Z+rand(-1.72,1.72),.06,.032,.066,pick([0x643924,0x82502c,0x764226]),7)
 }
 if(j===0){
  for(let s of [-1,1])for(let d of [-1,1])rod([X+s*.442,H+.25,Z+d*1.67],[X+s*.048,H+2.01,Z+d*1.67],.037,0xa69b52)
  for(let k=0;k<4;k++)rod([X,H+.71+.37*k,Z-1.811],[X,H+.71+.37*k,Z+1.811],.023,0xb58444)
 }
 for(let i=0;i<5;i++){
  let x=X+rand(-.156,.156),z=Z-1.396+i*.683,y=H+.275,h=j===0?rand(1.24,1.66):j===1?.26:.21
  rod([x,y,z],[x,y+h,z],.021,0x4a7b22,.012,6,5)
  for(let k=0;k<15;k++){
   let a=k*2.4+z,b=k*h/14,d=rand(.112,.346),c=pick([0x5a982e,0x7baa31,0x89b739,0x649537])
   gridMesh(4,6,(u,v)=>{
    let r=v*d,t=(u-.5)*d*sin(PI*v)*(.77+.12*sin(44*v))
    return [x+cos(a)*r+sin(a)*t,y+b+.16*sin(v*PI)-abs(t)*.35-.09*v,z+sin(a)*r-cos(a)*t]
   },(u,v)=>shade(c,.71+.42*v),5)
  }
  if(j===0)bougainvillea(x,y+h,z,.066,0xffdc3b)
 }
 finish(yard)
 for(let i=0;i<5;i++){
  let z=Z-1.396+i*.683
  if(j===0)for(let k=0;k<13;k++){
   let x=X+sin(2.4*k)*.128,y=H+.65+.075*k,v=z+cos(2.4*k)*.13
   ell(x,y,v,.083,.079,.083,k>10?0xffb731:k%2?0xf8431f:0xda2b18,12,0,9)
   ell(x,y+.075,v,.052,.018,.046,0x598627,5,0,6)
  }
  else if(j===2){
   for(let k=0;k<10;k++){
    let a=k*TAU/10
    ell(X+.122*cos(a),H+.444,z+.122*sin(a),.144,.183,.081,k%2?0xff9720:0xe9790b,0,-a,9)
   }
   cyl(X,H+.576,z,.037,.14,0x677537,.026)
  }
 }
 let group=finish(yard),id=cropIds[j],name=ingredientById(id).name,crop={group,time:-99,busy:false,name}
 group.geometry.translate(-X,-H-.28,-Z);group.position.set(X,H+.28,Z)
 if(j===1)for(let i=0;i<5;i++){
  let z=Z-1.396+i*.683
  propMesh('cabbage-head').then(head=>{
   head.scale.setScalar(.62);head.position.set(0,.14,z-Z);head.rotation.y=i*1.7
   head.castShadow=true;group.add(head);renderer.shadowMap.needsUpdate=true
  })
 }
 crops.push(crop)
 let action=hit('采摘'+name,X,H+.657,Z,1.11,j?.84:2.16,3.78,()=>{
  if(crop.busy)return
  if(now-crop.time<32){toast(name+'正在生长');return}
  crop.busy=true
  gatherFood(id,'采摘了',X,H+.75,Z).then(ok=>{crop.busy=false;if(ok)crop.time=now})
 })
 crop.action=action
}
fence(-10.66,-15.87,PI/2,4);fence(-10.66,-15.87,0,4)
for(let j=0;j<16;j++){
 let x=-10.33+j*.273,z=-15.57+rand(-.22,.23),y=ground(x,z),h=rand(.82,1.55)
 rod([x,y,z],[x,y+h,z],.018,0x609030,.013,6,5)
 for(let k=0;k<11;k++){
  let a=k*TAU/11
  ell(x+.089*cos(a),y+h+.094*sin(a),z,.055,.071,.031,k%3?0xffdd32:0xffbe19,6,0,6)
 }
 ell(x,y+h,z+.024,.087,.087,.052,0x824323,0,0,9)
}
for(let i=0;i<27;i++){
 let x=-9.98+i*.54,z=-10.32+rand(-.08,.08)
 flag(x,z,.495,rand(.54,.94))
}
for(let i=0;i<11;i++)flag(4.368+.11*sin(i),-5.66-i*.419,1.053,.408)
for(let i=0;i<4;i++)flag(trailX,-10.82-i*.405,1.29,.396)
// Cedar treads with projecting nosings, inset iron pins and twin stringers.
function buildTrail(){
 const posts=new Map()
 function rail(points){
  let last
  for(const [x,y,z,lamp] of points){
   const key=x.toFixed(2)+','+z.toFixed(2)
   if(!posts.has(key)){
    posts.set(key,true)
    const base=min(ground(x,z)-.16,y-.24)
    cyl(x,base,z,.069,y+.86-base,cedar,.065,10)
    cyl(x,y+.04,z,.078,.09,bronze)
    for(let i=0;i<3;i++)cyl(x,y+.661+i*.032,z,.076,.027,0xe1c086)
    cyl(x,y+.84,z,.082,.046,bronze)
    if(lamp){
     cyl(x,y+.887,z,.089,.161,0xffdfa1,.089,8,8)
     for(let k of [-1,1])for(let j of [-1,1])cyl(x+.062*k,y+.88,z+.062*j,.011,.18,cedar)
     cyl(x,y+1.05,z,.143,.094,beam,.031,8)
     gardenLights.push(V(x,y+.97,z));lanterns.push(V(x,y+.97,z))
    }else cyl(x,y+.885,z,.082,.049,brass,.023,10,13)
   }
   if(last){
    const [a,h,b]=last
    for(const r of [.36,.714]){
     const sag=r>.5?.079:.109
     strand([[a,h+r,b],[(a+x)/2,(h+y)/2+r-sag,(b+z)/2],[x,y+r,z]],r>.5?.028:.019,0xe4be7e,11,10)
    }
   }
   last=[x,y,z]
  }
 }
 for(const f of flights){
  const run=f.length/f.n,angle=f.dx?PI/2:0
  function point(d,side,dy=0){
   return [f.x+f.dx*d-f.dz*side,stairBase+rise*(f.start+d/run)+dy,f.z+f.dz*d+f.dx*side]
  }
  function plank(d,dy,w,h,l,c){
   const [x,y,z]=point(d,0,dy)
   box(x,y,z,w,h,l,c,3,angle)
  }
  for(let i=0;i<f.n;i++){
   const d=run*(i+.5)
   plank(d,-.11,1.73,.307,run+.002,shade(0x885534,.93+.05*cos(i*2.1)))
   plank(d-.018,rise*.5-.033,1.8,.066,run+.028,shade(0xc48a56,.94+.075*cos(i*4.3)))
   plank(d-run*.5-.031,rise*.5-.042,1.806,.03,.014,0xe1b578)
   for(const side of [-.646,.646])cyl(...point(d,side,rise*.5),.019,.006,bronze,.018,8,13)
  }
  for(const side of [-.824,.824]){
   rod(point(0,side,-.13),point(f.length,side,-.13),.104,beam,.104,8)
   const segments=f.dx?2:5
   rail(Array.from({length:segments+1},(_,j)=>{
    const d=mix(f.dx?-.076:.077,f.length+(f.dx?-.076:.076),j/segments)
    return [...point(d,side,.06),j===0&&!f.dx||j===segments&&(!f.dx&&side>0||f.dx&&side<0)]
   }))
  }
 }
 for(let i=0;i<9;i++)box(trailX,turnY-.092,bendZ+.8-.2*i,1.8,.184,.194,shade(0xba8455,.96+.08*sin(i*4)))
 for(let x of [trailX-.75,trailX+.75])box(x,turnY-.243,bendZ,.125,.12,1.8,beam)
 rail([[trailX+.824,turnY,bendZ+.824],[trailX+.824,turnY,bendZ-.824,true],[trailX-.824,turnY,bendZ-.824]])
}
buildTrail()
for(let i=0;i<18;i++)box(-4.64+i*.212,9.425,-21.303,.207,.19,2.61,shade(0xb88759,rand(.72,1.1)))
for(let i=0;i<4;i++)cyl(-4.66+i*1.211,8.27,-22.51,.071,2.128,cedar)
for(let h of [9.84,10.324])box(-2.84,h,-22.51,3.84,.075,.081,cedar)
for(let x of [-4.63,-1.09])for(let z of [-20.12,-22.46])cyl(x,8.17,z,.103,1.31,bark)
bench(-3.51,9.515,-21.91,1.69)
for(let [x,z] of [[-5.37,-10.89],[1.8,-11.72],[5.07,-12.43],[-4.86,-20.1],[-9.95,-10.68]]){
 let y=ground(x,z)
 cyl(x,y,z,.067,.695,cedar)
 cyl(x,y+.66,z,.14,.07,bark)
 cyl(x,y+.73,z,.117,.212,0xffdfa1,.117,8,8)
 cyl(x,y+.95,z,.167,.123,beam,.011,8)
 gardenLights.push(V(x,y+.83,z));lanterns.push(V(x,y+.83,z))
}
finish(yard)
function copse(x,z,s){
 let y=ground(x,z)-.17,c=pick([0x589451,0x779f36,0x5f8739,0x6d9e54])
 limb([[x,y,z],[x+.12*s,y+1.28*s,z],[x-.16*s,y+2.91*s,z]],s*.163,.072*s,0x714c31)
 for(let j=0;j<8;j++){
  let a=j*2.4,r=(j===0?0:rand(.44,1.2))*s
  let X=x+r*cos(a),Z=z+r*sin(a),Y=y+3.88*s-.96*r+rand(-.37,.31)
  rod([x+.05,y+1.34*s,z],[X,Y,Z],.084*s,0x6d472d,.034*s,7,17)
  let w=rand(.76,1.23)*s,co=shade(c,rand(.68,1.33))
  lump(X,Y,Z,w*.86,w*.586,w*.87,co,5,1,.116,a)
  for(let k=0;k<294;k++){
   let b=rand(0,TAU),t=rand(-.74,1.4),l=rand(.78,1.16)*w
   petals(X+l*cos(b)*cos(t),Y+.65*l*sin(t),Z+l*sin(b)*cos(t),rand(.069,.194)*s,shade(co,1.14+.294*t),5)
  }
 }
}
for(let a of [[-10.41,-8.18,.76],[-10.74,-16.28,.86],[-7.12,-18.69,1.07],[-5.69,-21.91,.72],[1.37,-23.69,.7],[6.88,-17.38,.89],[7.69,-11.64,.91],[6.66,-14.3,.71],[-7.86,-23.54,.73]])copse(...a)
for(let i=0;i<465;i++){
 let x=rand(-12.8,9.6),z=rand(-25.35,-7.53),y=ground(x,z)
 if(capePath(x,z)<.58||northTrail(x,z)<.39||gardenPlot(x,z)||pondRadius(x,z)<1.19||y<2.67||z< -19.37&&abs(x+2.7)<2.61||abs(x+2.4)<1.24&&z> -18)continue
 let s=rand(.08,.382)
 for(let k=0;k<12;k++){
   let a=k*2.4,r=s*rand(.56,1.39)
   ell(x+.62*r*cos(a),y+r*.47,z+.62*r*sin(a),r*.63,r*.32,.19*r,pick([0x77a632,0x9cba44,0x59863d]),5,-a,6)
   if(k<3&&i%3===0)bougainvillea(x+.23*cos(a),y+r,z+.23*sin(a),.055,pick([0xffe480,0xffeff4,0xc4abeb,0xf79eb4]))
 }
}
finish(yard)
seed=yardSeed
function updateYard(dt){
 for(let rot of rotors){
  rot.kick*=exp(-dt*1.49);rot.m.rotation.z-=dt*(rot.s*(.58+U.gust.value*2.4)+rot.kick)
 }
 for(let [j,c] of crops.entries()){
  let t=now-c.time
  c.group.visible=t>=8;c.group.scale.y=smooth(8,32,t)
  c.action.name=t>=32?'采摘'+c.name:c.name+' · 生长中'
  if(t>=0&&t<32+dt&&(t<dt*2||t>=32||Math.floor(t/4)!==Math.floor((t-dt)/4)))renderer.shadowMap.needsUpdate=true
 }
 let feed=smooth(0.,2.,feedUntil-now)*smooth(9.,6.,feedUntil-now)
 koi.forEach((m,i)=>{
  let a=i*2.399+now*(.29+.018*i),r=.64+i*.104
  let x=cos(a)*r,z=.728*sin(a)*r
  m.position.set(-2.14+mix(x,feedX+x*.417,feed),pondY-.171-.055*cos(4*a)+feed*.051,-13.55+mix(z,feedZ+z*.361,feed))
  m.rotation.y=Math.atan2(-.728*cos(a),-sin(a))+.161*cos(now*5.3+i)
 })
 brookMist.visible=!submerged&&camera.position.distanceToSquared(V(-2,5,-15))<56*56
 spindrift.visible=brookMist.visible
 if(brookMist.visible){
  for(const ps of [brookMist,spindrift]){
   const a=ps.geometry.attributes.position,fog=ps===spindrift
   for(let i=0;i<a.count;i++){
    const upper=i%3===0,b=i*43.39,life=(i*.38196+now*(fog?.69:1.62+.45*sin(i*33)))%1
    const r=life*(.55+.43*cos(i*17))*(upper?.58:1)
    const dy=fog?life*.84:life*(1-life)*(1.63+1.36*cos(i*12))
    a.setXYZ(i,(upper?-2.53:-2.13)+(upper?.36:.61)*sin(i*7.81)+r*cos(b),
      (upper?6.46:3.04)+dy*(upper?.64:1),(upper?-16.29:-14.72)+r*sin(b)+.18*life)
   }
   a.needsUpdate=true
   ps.material.opacity=(fog?.096:.83)*(1-.68*U.night.value)
  }
 }
}

