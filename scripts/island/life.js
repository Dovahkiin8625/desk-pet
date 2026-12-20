// Animated residents, near-ground accessories and the distant headland.
const life=new T.Group(),seasonal=new T.Group()
scene.add(life,seasonal)
const wingsInGarden=[],shellCrabs=[],bells=[],groundMarks=[],slopeDetails=new T.Group(),frosted=new T.Group()
seasonal.add(slopeDetails,frosted)
let pollen,lightsOnGrass,lastTrack=null,trackSide=1,nextMark=0,lampAtSea,catShade,hearth
function kittenUpdate(dt){
 const k=kitten
 k.wake=max(0,k.wake-dt);k.delay=max(0,k.delay-dt)
 let walkingNow=false
 const roaming=catTrip.follow||catTrip.returning
 if(roaming){walkCat(k,dt);walkingNow=!catTrip.paused&&k.stand>.52}
 else{
 if(U.wet.value||k.travel>=1&&k.dwell>14)k.toPorch=false
 let dir=(k.toPorch?1:0)-k.travel
 if(abs(dir)<.0001)k.dwell+=dt
 else k.dwell=0
 if(k.dwell>56&&k.travel===0&&!weather&&season!==3&&phase!==3){
   k.toPorch=true;k.delay=1.36;k.wake=4
 }
 let go=k.delay<.59&&abs(dir)>.0001
 k.stand=mix(k.stand,+go,1-exp(-6.35*dt))
 let target=go&&dir<0?PI:go?0:k.travel>.5?.57:0
 k.heading=mix(k.heading,target,1-exp(-5.96*dt))
 walkingNow=go&&k.stand>.88&&abs(k.heading-target)<.34
 if(walkingNow){
  k.travel=clamp(k.travel+Math.sign(dir)*dt*.247)
  k.stride+=dt*9.9
 }
 }
 const pos=k.travel,up=k.stand
 const wake=max(smooth(0,.96,k.wake),up,.68*smooth(.74,1,sin(now*.41+1.7))*smooth(8.,3.,camera.position.distanceTo(k.root.position)))
 if(!roaming)k.root.position.set(-5.108+.513*smooth(.06,.5,pos),F+.022+.059*exp(-(((pos-.636)*24)**2))+.023*sin(k.stride*2)*up,-3.128+pos*3.384)
 k.root.rotation.y=PI/2+k.heading-.17*sin(pos*PI)
 k.torso.position.y=up*.173
 k.torso.scale.set(1.-up*.126,1.-up*.05,1.-up*.238)
 k.folded.visible=up<.45
 k.head.position.set(-.317-.052*up,.199+.154*wake+.152*up,.16-.139*up)
 k.head.rotation.set(-.158*wake+.065*up*sin(k.stride),-1.53*up+.29*(wake-up)*sin(now*1.96),.094*wake*sin(now*1.56))
 k.eyesOpen.forEach(m=>m.scale.y=max(.001,smooth(.22,.68,wake)*(1.-smooth(.958,.996,sin(now*3.26)))))
 k.ears.forEach((m,i)=>m.rotation.z=(i?1:-1)*(.12*wake+.422*pow(max(0,sin(now*2.11+i*2)),11)*sin(now*18)))
 k.tail.rotation.x=.19*sin(now*2.69)*(.34+wake)+.082*sin(now*4.23)
 k.tail.rotation.y=.115*sin(now*3.46)*(.24+wake)
 k.tail.visible=up<.48;k.tailUp.visible=up>=.48
 k.tailUp.position.set(.273,.363,.0);k.tailUp.rotation.x=.43*sin(now*3.1);k.tailUp.rotation.z=-.63+.32*up
 for(let {a,b,m} of k.paws){
  let q=k.stride+(a*b>0?PI:0)+(a>0?.75:0)
  m.visible=up>.195;m.scale.y=up
  m.position.set(.215*a,.355*up+(walkingNow?.083*max(0,sin(q)):0),b*.106)
  m.rotation.z=walkingNow?.476*cos(q):0
 }
 k.action.p.copy(k.root.position);k.action.p.y+=.231+up*.073
 catShade.position.copy(k.root.position);catShade.position.y=roaming?walkFloor(k.root.position.x,k.root.position.z)+.048:F+(pos<.43?.041:.028)
}
function shadeSpot(w,h,parent){
 let plane=new T.Mesh(new T.PlaneGeometry(w,h).rotateX(-PI/2),new T.MeshBasicMaterial({map:glow,transparent:true,depthWrite:false,color:0x321912,opacity:.68}))
 parent.add(plane);return plane
}
function gardenFlight(x,z,i){
 const g=new T.Group(),pair=[]
 let palette=[0xffb033,0x82d4fb,0xffedca,0xff7e6b],ink=palette[i%4]
 for(let sign of [-1,1]){
  for(let [l,r,h] of [[.027,.038,.055],[-.034,.029,.041]]){
   gridMesh(11,3,(u,v)=>[l+r*v*cos(u*TAU),.008*v,sign*(h*.93+h*v*sin(u*TAU))],
     (u,v)=>v>.83?0x452c22:v>.5?ink:shade(ink,.66),25)
   for(let j=0;j<3;j++)ell(l+.018*(j-1),.008,sign*(h*1.46-.005*abs(j-1)),.004,.001,.006,0xfffce1,25,0,4)
  }
  pair.push(finish(g,false))
 }
 ell(0,.005,0,.056,.008,.008,0x3d2c21,25,0,7);finish(g,false)
 life.add(g);wingsInGarden.push({x,z,g,pair})
}
function crab(x,z,i){
 const body=new T.Group(),legs=[]
 let shellCol=[0xe35c2c,0xbe4224,0xe7844d][i%3]
 ell(0,.085,0,.148,.077,.109,shellCol,25,0,13)
 for(let side of [-1,1]){
  for(let k=0;k<3;k++){
    let a=[side*.081,.077,.069-k*.061],b=[side*(.166+.024*sin(k)),.108,.083-k*.09],d=[side*.208,.0,.116-k*.132]
    rod(a,b,.014,shellCol,.012,5,25);rod(b,d,.013,0xb33b25,.003,6,25)
  }
  legs.push(finish(body,false))
  rod([side*.11,.057,.071],[side*.176,.121,.153],.021,shellCol,.014,7,25)
  ell(side*.161,.133,.173,.058,.042,.038,shellCol,25,0,9)
  for(let j of [-1,1])ell(side*.129,.153+j*.024,.185,.043,.013,.014,0xffad75,25,0,8)
  ell(side*.071,.146,.063,.027,.036,.024,0xfbedc1,25,0,9)
  ell(side*.071,.159,.079,.018,.022,.018,0x2b2728,25,0,8)
 }
 finish(body,false)
 life.add(body)
 const ao=shadeSpot(.59,.51,life)
 shellCrabs.push({body,x,z,legs,ao})
}
function coastalGarden(){
 // Marram grass in crescent-shaped clusters breaks up the high-tide line.
 for(let i=0;i<117;i++){
  let a=rand(-.057,2.386),r=shoreRadius(a)-rand(5.98,9.27),x=r*cos(a),z=r*sin(a)
  if(pathDist(x,z)<.79||ground(x,z)<1.37||noise(x*.57,z*.57)<-.27)continue
  for(let j=0;j<26;j++){
   let u=x+rand(-.68,.68),v=z+rand(-.45,.45),y=ground(u,v)-.033
   if(pathDist(u,v)<.41||y>2.63)continue
   let scale=rand(.14,.46)
   for(let b=0;b<9;b++){
    let angle=b*2.4+j,s=sin(angle),co=cos(angle),l=rand(.41,1.)*scale,w=rand(.008,.023)
    let c=pick([0x87a953,0x98b94e,0xe4c264,0xa8b944,0x779750])
    let leaf=(k,d)=>[u+l*k*k*s*.77+w*d*co,y+l*k*(1.3-.59*k),v+l*k*k*co*.77-w*d*s]
    B.quad(leaf(0,-1),leaf(0,1),leaf(.46,.69),leaf(.46,-.69),shade(c,.78),5)
    B.tri(leaf(.46,-.69),leaf(.46,.69),leaf(1,0),c,5)
   }
   if(j%7===0){
    rod([u,y,v],[u+.092,y+scale*.96,v-.018],.005,0xb49c56,.003,4,5)
    rod([u+.092,y+scale*.96,v-.018],[u+.136,y+scale+.116,v-.024],.018,0xffe2a3,.006,6,6)
   }
  }
 }
 finish(seasonal,false)
 for(let i=0;i<108;i++){
   let a=rand(-.12,2.47),r=shoreRadius(a)-rand(.84,6.94),x=cos(a)*r,z=sin(a)*r,y=ground(x,z)
   if(abs(x-jetX)<1&&z>14||y<.125)continue
   let w=rand(.034,.099),col=pick([0xffedcb,0xf2af91,0xfaf5e6,0xe4cb9d])
   gridMesh(14,4,(u,v)=>{
     let k=(u-.5)*2.27
     return [x+w*v*sin(k),y+.021+w*(sin(PI*v)*.296+.064*cos(u*38.)-.163*v),z+w*v*cos(k)]
   },(u,v)=>shade(col,.78+.22*cos(43*u)+.13*v),12)
   if(i%8===0){
    for(let j=0;j<15;j++){
     let px=x+rand(-.31,.31),pz=z+rand(-.28,.28),b=rand(.013,.057)
     lump(px,ground(px,pz)+.013,pz,b,b*.68,b*.72,pick([0xa49278,0x907e68,0xe9d5ad,0xf1bc8a]),7,0,.16)
    }
   }
 }
 // Weathered driftwood with a fork and broken branches.
 for(let [x,z,a] of [[12,10,-.83],[-1.13,16,.18],[9.73,13.41,-.76],[-6.4,12.41,.42]]){
   let point=j=>[x+cos(a)*j,ground(x+cos(a)*j,z+sin(a)*j)+.073+.034*cos(6*j),z+sin(a)*j]
   for(let j=0;j<9;j++)rod(point(j*.149),point((j+1)*.149),.104-.008*j,0xc1a17e,.096-.008*j,9,17)
   let [u,y,v]=point(.332)
   rod([u,y,v],[u+.086,y+.243,v-.222],.061,0xb89f7e,.019,7,17)
 }
 finish(slopeDetails,false)
 for(let [cx,cz] of [[frontRoot.x,frontRoot.z],[tx,tz]]){
  for(let j=0;j<14;j++){
   let a=TAU*j/14,d=rand(.63,1.44),p=[cx,H+.29,cz]
   for(let k=1;k<=5;k++){
    let u=k/5*d,x=cx+cos(a+.14*sin(k))*u,z=cz+sin(a+.14*sin(k))*u
    let q=[x,ground(x,z)+.129*(1-k*.25),z]
    rod(p,q,.124-.02*k,0x66503c,.114-.021*k,7,17);p=q
   }
  }
 }
 finish(seasonal)
}

function navigationLight(){
 const x=43,z=104
 for(let i=0;i<21;i++){
   let a=i*2.4,w=rand(1.1,4.2),r=rand(.0,6.6)
   lump(x+cos(a)*r,-.47,z+sin(a)*r,w,(2.8-r*.211)*rand(.72,1.39),w*.85,0x546c72,19,1,.139)
 }
 cyl(x,1.41,z,1.8,.62,0x544942,1.7)
 for(let j=0;j<5;j++)cyl(x,2+j*1.73,z,1.56-j*.106,1.737,j%2===0?0xffefd4:0xc84236,1.46-j*.106,16,16)
 cyl(x,10.64,z,1.27,.345,0x283840,1.46,16,13)
 cyl(x,10.98,z,.88,1.37,0xffdf91,.88,12,8)
 for(let j=0;j<8;j++)cyl(x+.88*cos(j*PI/4),10.98,z+.88*sin(j*PI/4),.064,1.4,0x2f3e4a)
 cyl(x,12.34,z,1.25,1.04,0x8b372e,.218,12,13);cyl(x,13.3,z,.064,1.12,0x29363c)
 for(let i=0;i<3;i++)box(x,3.67+i*2.48,z-1.45+i*.156,.39,.761,.138,0x2c3843)
 finish(life,false)
 lampAtSea=halo(V(x,11.64,z-1.01),10,0xffeba7)
}
function prepareLife(){
 let old=seed;seed=14663
 catShade=shadeSpot(1.35,1.95,room)
 navigationLight();coastalGarden()
 for(let [x,z] of [[-6.,5.1],[1.,5.8],[2.,7.1],[5.,4.7],[4.,7.55],[-1.31,6.61],[-6.763,6.86],[7.95,2.41],[-8.4,3.8]])gardenFlight(x,z,wingsInGarden.length)
 for(let [x,z] of [[3.74,15.87],[8.48,16.66],[-4,14.4],[14.2,10.24],[1,17.87]])crab(x,z,shellCrabs.length)
 // Bronze wind chimes and a strip of paper hung from the veranda.
 for(let [x,y,z] of [[-2.265,6.96,.782],[-6.8,6.898,.888],[3.962,6.773,.844]]){
   rod([0,.21,0],[0,-.11,0],.004,0x936735)
   spin(0,-.182,0,[[.127,0],[.115,.033],[.105,.11],[.079,.143],[.026,.165]],0x467571,13,18)
   ring(0,-.174,0,.123,.009,0xe8ac5a)
   rod([0,-.142,0],[0,-.377,0],.004,0xc0905f)
   ell(0,-.228,0,.023,.043,.023,0xeba257,13)
   box(0,-.516,0,.077,.305,.004,0xc9f0db,16)
   for(let j=0;j<3;j++)ell(0,-.444-j*.068,.004,.017,.016,.004,0x508e8b,16,0,6)
   const mesh=finish(life,false);mesh.position.set(x,y,z)
   let bell={mesh,push:0};bells.push(bell)
   hit('轻拨风铃',x,y-.36,z,.286,.73,.294,()=>{bell.push=1;chime(1318,2.5);chime(1976,1.6)})
 }
 // Snow only gathers beneath the eaves in winter.
 for(let [x,z,y,w] of [[-3.35,.225,7.39,8.04],[-8.59,-.336,6.951,3.96],[1.59,.668,7.02,4.51]]){
   for(let j=0;j<52;j++){
    let a=rand(-.46,.46)
    if(abs(a)<.17&&j%4)continue
    let u=x+w*a,v=y+.16*a*a
    rod([u,v+.146,z],[u+.009,v-rand(.038,.292),z],rand(.01,.043),0xcbe8fd,.002,6,12)
   }
 }
 finish(frosted,false)
 // A shallow flame bed behind the stove door.
 for(let j=0;j<11;j++)ell(.017,.031,.05*j-.25,.026,.067+.019*cos(j),.062,j%2?0xff852f:0xffb539,26,0,8)
 hearth=finish(room,false);hearth.position.set(stove+.491,F+.388,-3.324)
 hit('炉火 · 点燃或熄灭',stove+.453,F+.52,-3.324,.26,.59,1.01,()=>{U.torch.value=1-U.torch.value;chime(293)})
 pollen=particles(314,.024);pollen.material.map=glow;pollen.material.color.setHex(0xffedb7);pollen.material.blending=T.AdditiveBlending
 lightsOnGrass=particles(86,.195);lightsOnGrass.material.map=glow;lightsOnGrass.material.color.setHex(0xfffa66);lightsOnGrass.material.blending=T.AdditiveBlending
 let trail=canvasMap(96,177,(g,w,h)=>{
   g.fillStyle='#54382ba3'
   for(let j=0;j<5;j++){g.beginPath();g.ellipse(18+15*j,28-7*sin(j*.8),8-j*.64,11-j*.63,0,0,TAU);g.fill()}
   g.beginPath();g.ellipse(48,72,37,36,.11,0,TAU);g.ellipse(42,126,27,37,.11,0,TAU);g.fill()
 })
 for(let i=0;i<26;i++){
   let m=new T.Mesh(new T.PlaneGeometry(.144,.295).rotateX(-PI/2),new T.MeshBasicMaterial({map:trail,transparent:true,opacity:.45,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
   m.visible=false;seasonal.add(m);groundMarks.push(m)
 }
 seed=old
}
function footsteps(){
 let x=eyes.x,z=eyes.z
 if(miya.active||!walking||submerged||lift>.29||lift<-.29){
    lastTrack=null;return
 }
 if(!lastTrack){lastTrack=[x,z];return}
 let dx=x-lastTrack[0],dz=z-lastTrack[1],step=hypot(dx,dz)
 if(step<.55)return
 lastTrack=[x,z]
 if(step>2.1)return
 const sand=ground(x,z)<2.31&&ground(x,z)>-.113,wood=standing>4.18||abs(x-jetX)<.932&&z>14.7&&z<22.87
 if(audioOn)footSound(wood,sand)
 if(wood||!sand&&season!==3)return
 trackSide*=-1
 const px=x-dz*.104*trackSide/step,pz=z+dx*.104*trackSide/step
 printOnGround(px,pz,standing,Math.atan2(dx,dz),trackSide,sand,1)
}
function residentFootfall({foot,point,heading,run}){
 const {x,y,z}=point,side=foot==='right'?1:-1
 const dist=ground(x,z),sand=dist<2.31&&dist>-.113
 const dock=abs(x-jetX)<.932&&z>14.7&&z<22.87
 const wood=dock||y>4.42&&z<1.13&&z> -7.76
 if(miya.active&&!submerged&&audioOn)footSound(wood,sand,side)
 if(wood||!sand&&season!==3||abs(y-dist)>.37)return
 printOnGround(x,z,y,heading,side,sand,.73)
 if(dist<.31&&U.night.value>.015&&now-lastMark>.158){
  lastMark=now;splashAt(x,z,.47+.23*run)
 }
}
function printOnGround(px,pz,height,heading,side,sand,size){
 const y=ground(px,pz)
 if(y<.056||abs(height-y)>.37||(!sand&&pathDist(px,pz)<.36))return
 const m=groundMarks[nextMark++%groundMarks.length]
 m.position.set(px,y+.024,pz)
 let normal=V(ground(px-.07,pz)-ground(px+.07,pz),.14,ground(px,pz-.07)-ground(px,pz+.07)).normalize()
 m.quaternion.setFromUnitVectors(V(0,1,0),normal)
 m.rotateY(heading+PI)
 m.scale.set(side*size,1,size);m.visible=true;m.userData.born=now
 m.material.color.setHex(season===3?0x808dcb:0xe4ccb7)
}
function ecology(dt){
 optics.surfaceTime.value=submerged?0:optics.surfaceTime.value+dt
 life.visible=seasonal.visible=!submerged
 if(!submerged){
  kittenUpdate(dt)
  slopeDetails.visible=!walking||place===6||place===1
  frosted.visible=season===3
  for(let {mesh} of bells)mesh.rotation.x=.09*cos(now*1.3)
  bells.forEach((b,i)=>{
    b.push=max(.0,b.push-dt*.55)
    b.mesh.rotation.z=sin(now*3.7+i)*(.08+.107*U.gust.value+.737*b.push)
    b.mesh.rotation.y=.325*sin(now*2.34+i)
  })
  hearth.visible=U.torch.value>0;hearth.scale.y=1+.152*cos(now*19.5)+.087*sin(now*13.49)
  lampAtSea.visible=U.lit.value>.07
  lampAtSea.material.opacity=U.lit.value*(.28+1.19*pow(.5+.5*sin(now*1.26),11))
  wingsInGarden.forEach(({g,x,z,pair},i)=>{
    g.visible=season<3&&weather<2&&phase!==3&&(season!==2||i<3)
    if(!g.visible)return
    let a=now*.91+11*i
    let px=x+.75*sin(a),pz=z+.65*cos(1.28*a)
    g.position.set(px,ground(px,pz)+.79+.24*sin(1.81*a)+.165*cos(4.581*a),pz)
    g.rotation.y=-a;g.rotation.z=.17*cos(4.4*a)
    pair[0].rotation.x=.25+1.02*sin(now*25.49+i);pair[1].rotation.x=-pair[0].rotation.x
  })
  shellCrabs.forEach(({x,z,body,legs,ao},i)=>{
   body.visible=ao.visible=season!==3&&weather!==5&&camera.position.distanceToSquared(body.position)<32**2
   let a=now*.42+i*19.1,run=smooth(-.94,.94,sin(a)),px=x+(run-.5)*1.49,pz=z+.185*cos(a*1.7),y=ground(px,pz)
   body.position.set(px,y+.016,pz);body.rotation.y=PI+.11*sin(a*3.3)
   legs[0].rotation.z=.159*sin(now*27.)*cos(a);legs[1].rotation.z=-legs[0].rotation.z
   ao.position.set(px,y+.025,pz)
  })
 }
 footsteps()
 for(let m of groundMarks)if(m.visible){
   m.material.opacity=.51*(1.-smooth(2,weather>=2?8:24,now-m.userData.born))
   if(m.position.y<seaY(m.position.x,m.position.z)||m.material.opacity<=0)m.visible=false
 }
 pollen.visible=!submerged&&walking&&place>=2&&place<6
 lightsOnGrass.visible=!submerged&&season<3&&weather<=1&&U.night.value>.091
 if(pollen.visible){
   let p=pollen.geometry.attributes.position
   for(let i=0;i<314;i++){
    let [a,b,c]=motes[i]
    p.setXYZ(i,-10.05+13.46*a+.138*sin(now*.81+i),4.61+(2.337*b+now*.053)%2.32,-6.56+5.661*c+.219*cos(now*.42+i))
   }
   p.needsUpdate=true;pollen.material.opacity=.563-.33*U.night.value
 }
 if(lightsOnGrass.visible){
   let p=lightsOnGrass.geometry.attributes.position
   for(let i=0;i<86;i++){
    let [a,b,c,d]=motes[i]
    let x=a*19-10+.429*sin(now*.81+i),z=2+6*c+.591*cos(now*.53+i)
    p.setXYZ(i,x,cos(now*1.8+53*d)>.12?ground(x,z)+.17+b*1.41+.182*sin(now*1.38+i):-4,z)
   }
   p.needsUpdate=true;lightsOnGrass.material.opacity=U.night.value
 }
}

