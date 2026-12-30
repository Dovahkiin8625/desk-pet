// Reefs follow the same depth profile as the beach. All dimensions are metres.
const reef=new T.Group(),reefSeed=seed
scene.add(reef);seed=83414
const polyps=[0xf27661,0xee5771,0xf16a32,0xfc897c,0xa570ca,0xffab3d]
function antler(x,y,z,s,col){
 const tip=C(col).lerp(C(0xffedb1),.54)
 function fork(p,a,d,r,h,n){
  let q=[p[0]+cos(a)*d,p[1]+h,p[2]+sin(a)*d]
  let c=n?col:tip
  rod(p,q,r,c,r*(n?.721:.61),6,20)
  if(n===0){
   ell(...q,r*.69,r*.7,r*.69,c,20,0,5)
   return
  }
  for(let j of [-1,1]){
   fork(q,a+j*rand(.47,1.7),s*rand(.046,.173),r*.684,h*rand(.51,.855),n-1)
  }
 }
 for(let i=0;i<7;i++){
  let a=TAU*i/7
  fork([x,y,z],a,s*rand(.08,.352),s*rand(.041,.071),s*rand(.152,.413),3)
 }
}
function cabbage(x,y,z,s,c){
 for(let i=0;i<7;i++){
  let a=i*2.4,f=s*(.46-.029*i),h=y+i*s*.071,r=f*.54
  gridMesh(30,6,(u,v)=>{
   let t=u*TAU,d=f*v*(1+.089*sin(t*6+i)+.074*sin(t*3-i))
   return [x+cos(a)*r+cos(t)*d,h+s*(.025*sin(t*5.+i)*v+.19*v*v+.083*cos(t-a)*v),z+r*sin(a)-sin(t)*d]
  },(u,v)=>C(c).multiplyScalar(.6+.49*v).lerp(C(0xffce85),pow(v,8)*.49),20)
 }
}
function tubeCoral(x,y,z,s,c){
 for(let i=0;i<9;i++){
  let t=TAU*i/9,R=rand(.077,.132)*s,d=rand(.095,.346)*s,h=s*rand(.236,.77)
  let pos=(u,v)=>{
   let a=TAU*u,r=R*(.82+.165*sin(4*v)+.225*pow(v,9))
   return [x+cos(t)*d*v+cos(a)*r,y+h*v,z+sin(t)*d*v-sin(a)*r]
  }
  gridMesh(12,6,pos,(u,v)=>C(c).multiplyScalar(.56+v*.73).lerp(C(0xffd495),pow(v,11)*.33),20)
  let X=x+d*cos(t),Z=z+d*sin(t)
  spin(X,y+h,Z,[[R*.922,0],[R*.696,0],[R*.41,-.057*s],[0,-.078*s]],0x442952,20,12)
  ring(X,y+h,Z,R*.839,s*.015,0xffac86,22,12)
 }
}
function kelp(x,y,z,s){
 for(let j=0;j<12;j++){
  let a=rand(0,TAU),dx=cos(a),dz=sin(a),r=rand(.096,.46)*s,h=rand(.38,1.41)*s,w=rand(.046,.143)*s
  let color=pick([0x319a6a,0x64b438,0x149b81,0x41b28d,0x76b84b])
  gridMesh(2,8,(u,v)=>{
   let far=v*r+s*.084*sin(v*7)*v,off=(u-.5)*w*pow(max(0,sin(v*PI)),.498)*(1+.22*sin(v*24))
   return [x+dx*far+dz*off+.12*v*v,y+h*v-.34*abs(off),z+dz*far-dx*off]
  },(u,v)=>shade(color,(.35+.91*v)*(.83+.35*u)),21)
 }
}
function makeBommie(n){
 let g=new T.Group()
 for(let i=0;i<10;i++){
  let a=TAU*i/10,r=i?.61:0,X=r*cos(a),Z=r*sin(a)
  lump(X,i?-.053:.114,Z,rand(.51,.819),i?.49:.518,rand(.48,.79),pick([0x35736d,0x305564,0x376466,0x356474]),20,1,.265,a)
 }
 antler(-.23,.396,-.15,1.21,polyps[n%6])
 antler(.395,.244,.456,.864,polyps[(n+2)%6])
 cabbage(-.64,.194,.414,.941,[0xf28655,0xb466cb,0xf2b344][n%3])
 tubeCoral(.524,.305,-.37,.926,[0xbe64ce,0xe89c39,0xdf5484][n%3])
 for(let i=0;i<5;i++){
  let a=i*1.256
  kelp(cos(a),-.181,sin(a),rand(.53,1.17))
 }
 for(let i=0;i<17;i++){
  let a=rand(0,TAU),r=rand(.5,.981),X=cos(a)*r,Z=sin(a)*r
  ell(X,.291,Z,.123,.156,.127,pick([0xe58a4a,0xe04f69,0x72b262,0x9fb338]),20,0,8)
  if(i%3===0)ell(X,.44,Z,.071,.025,.066,0xeff79a,22,0,6)
 }
 finish(g,false);return g
}
const coralTemplates=Array.from({length:5},(_,i)=>makeBommie(i))
const reefBlocks=[]
function colony(x,z,s,k){
 let y=ground(x,z)
 if(y> -2.21)return
 let g=coralTemplates[k%5].clone()
 g.position.set(x,y-.029,z);g.rotation.y=k*2.34+.32*x
 g.scale.set(s,s*rand(.92,1.15),s)
 reefBlocks.push([x,z,y,s])
 reef.add(g)
}
for(let [x,z,s,k] of [[3.19,29.375,1.091,0],[9.36,29.83,1.315,1],[7.9,32.14,1.453,3],[1.64,31.42,1.831,4],[4.03,34.42,1.4,1],[5.6,30.21,.523,2],[10.88,26.81,.963,4],[1.02,26.2,1.19,3],[3.59,24.96,.612,2],[9.55,25.73,.804,4]])colony(x,z,s,k)
for(let j=0;j<91;j++){
 let a=j*2.4,r=rand(23.4,36.3),x=r*cos(a),z=r*sin(a)
 if(x>-.63&&x<11.6&&z>23.1)continue
 colony(x,z,rand(.57,1.73),j)
}
const grasses=[]
for(let k=0;k<3;k++){
 let g=new T.Group()
 for(let j=0;j<5;j++){
  kelp(rand(-.62,.7),-.1,rand(-.6,.63),rand(.44,1.36))
 }
 finish(g,false);grasses.push(g)
}
for(let j=0;j<273;j++){
 let a=j*2.4,r=rand(20.72,34.96),x=r*cos(a),z=r*sin(a),y=ground(x,z)
 if(y> -1.24)continue
 if(hypot(x-6.11,z-26.33)<1.85)continue
 let g=grasses[j%3].clone()
 g.position.set(x,y-.089,z);g.rotation.y=a;g.scale.setScalar(rand(.43,1.24))
 reef.add(g)
}
for(let i=0;i<12;i++){
 let x=rand(-2,12),z=rand(26.22,33.41)
 if(hypot(x-6.11,z-26.33)>1.76)kelp(x,ground(x,z)-.04,z,rand(.46,.87))
}
// 潮池：礁石边的蛤蜊、海螺和海带，捡走以后过一阵又会长出来。
const tideSpots=[]
for(const [id,x,z] of [['kelp',6.52,27.72],['clam',5.35,27.85],['conch',8.2,27.1],['clam',7.6,25.4],['conch',4.7,25.2],['kelp',4.3,26.6]]){
 let y=ground(x,z)
 lump(x,y+.03,z,.3,.055,.27,0x7f8a86,20,0,.116,x*3)
 const name=ingredientById(id).name
 const spot={id,name,time:-99,busy:false,mesh:null}
 spot.action=hit('捡起'+name,x,y+.2,z,.56,.44,.56,()=>{
  if(spot.busy)return
  if(now-spot.time<45){toast(name+'还没长出来');return}
  spot.busy=true
  gatherFood(id,'捡到了',x,y+.14,z).then(ok=>{spot.busy=false;if(ok)spot.time=now})
 })
 spot.action.marine=true
 tideSpots.push(spot)
 foodMesh(id).then(mesh=>{mesh.scale.setScalar(.36);mesh.position.set(x,y+.085,z);mesh.rotation.y=x*5.3;reef.add(mesh);spot.mesh=mesh}).catch(()=>{})
}
finish(reef,false)
for(let i=0;i<1749;i++){
 let a=i*2.41,r=rand(18,38),x=r*cos(a),z=r*sin(a),y=ground(x,z)
 if(y>-.65)continue
 let s=rand(.025,.198)
 lump(x,y+.017,z,s,.49*s,s*.71,pick([0x967f65,0x868887,0xaea37f,0x437875]),20,0,.116,a)
 if(i%15===0)for(let j=0;j<5;j++){
  let t=a+TAU*j/5
  rod([x,y+.047,z],[x+.156*cos(t),y+.025,z+.156*sin(t)],.043,0xff772e,.005,6,20)
 }
}
finish(reef,false)
seed=reefSeed


// Ctrl and Space use one continuous vertical position through the surface.
let submerged=false,autoSwim=null
const plunge=$('plunge')
plunge.onclick=()=>{
 if(submerged){autoSwim=.74;return}
 let depth=ground(eyes.x,eyes.z)
 if(depth> -1.21||standing>.14){switchPlace(7);startLook();return}
 autoSwim=max(-4.31,depth+1.24)
}
function updateLagoon(dt){
 let p=camera.position,surface=seaY(p.x,p.z)
 if(!walking||isDown('jump')||isDown('crouch'))autoSwim=null
 if(autoSwim!==null&&walking){
  let target=autoSwim-1.56
  lift+=clamp(target-lift,-dt*3,dt*3)
  if(abs(lift-target)<.02||ground(eyes.x,eyes.z)>.12)autoSwim=null
 }
 let was=submerged
 submerged=walking&&p.y<surface+(was?.046:-.044)
 U.dive.value=+submerged
 reef.visible=submerged
 coast.visible=!submerged
 plunge.hidden=!walking||place<6||place>7
 let caption=submerged?'水深 '+max(.1,surface-p.y).toFixed(1)+' m　↑ 上浮':(ground(p.x,p.z)>-1.21||standing>.14?'潜往珊瑚浅海':'↓ 下潜')
 if(plunge.textContent!==caption)plunge.textContent=caption
 if(submerged){
  for(let group of reef.children)if(group.isGroup)group.visible=group.position.distanceToSquared(p)<24*24
  drift.visible=rain.visible=storm.visible=petalsFalling.visible=false
  swim()
  for(let g of glows)g.visible=false
 }
}


// Swimming animals face local +X. Bodies and fins are independently articulated.
const lagoonSeed=seed
seed=60219
const swimmers=[],medusae=[],turtles=[]
function tropicalFish(species){
 let group=new T.Group()
 const palettes=[[0xf67a0a,0xfff8dc,0x2a2636],[0x1357ea,0xffdf27,0x0b1c48],[0xffce18,0xffeda8,0x212136],[0x58cfd7,0xeffeff,0x1679a5],[0xfe7196,0xffed9c,0xb03f84]]
 let [scale,accent,ink]=palettes[species],h=[.173,.208,.272,.112,.167][species]
 function stripe(u,v){
  let y=cos(TAU*v)
  let c=C(scale)
  if(species===0){
   let k=min(abs(u-.22),abs(u-.49-.069*sin(3*y)),abs(u-.756-.037*y))
   c=C(k<.061?accent:k<.083?ink:scale)
  }else if(species===1){
   let v=abs(y-.324)
   if(v<.2||u<.74&&v<.45&&abs(u-.44)>.114)c=C(ink)
   if(u<.29&&abs(y)<1.-u*3.)c=C(accent)
  }else if(species===2){
   if(abs(u-.82-.036*y)<.054||abs(u-.34)<.047||u<.2)c=C(ink)
   else if(u>.46&&u<.772)c=C(accent)
  }else if(species===3){
   if(abs(y)<.28)c=C(ink)
   if(abs(y+.32)<.12)c=C(accent)
  }else if(u<.22||y>.74)c=C(accent)
  return c.multiplyScalar(1.-.159*y+.084*sin(28*u+2*y))
 }
 let body=(u,v)=>{
  let s=pow(max(0,sin(u*PI)),.688)*(.78+.43*u)+.13*(1-u)+.03
  return [(u-.448)*.793,h*cos(TAU*v)*s,.115*sin(TAU*v)*s]
 }
 gridMesh(36,16,body,stripe,20,true)
 for(let s of [-1,1]){
  let eye=body(.82,s>0?.21:.79)
  ell(...eye,.039,.039,.016,0xffdf8a,20,0,10)
  ell(eye[0]+.004,eye[1],eye[2]+s*.011,.03,.031,.011,0x132540,20,0,10)
  ell(eye[0]+.013,eye[1]+.011,eye[2]+s*.019,.009,.011,.006,0xffffff,22,0,6)
  gridMesh(8,3,(u,v)=>[.059-v*(.081+u*.119),-.012+v*(.111*u-.128),s*(.103+v*.086)],species===1?accent:scale,20)
 }
 gridMesh(15,4,(u,v)=>[-.245+.449*u-.071*v,h*(.65+.32*sin(u*PI)+v*.524*sin(PI*u)),0],(u,v)=>v>.81?ink:scale,20)
 gridMesh(8,3,(u,v)=>[-.227+.229*u-.069*v,-h*(.571+.31*u+.35*v),.0],scale,20)
 finish(group,false)
 let tail=new T.Group()
 gridMesh(8,10,(u,v)=>[-u*(.121+.11*abs(2*v-1)),(v-.5)*(.064+.241*u),.014*sin(u*PI)],(u,v)=>u>.84?ink:species===0?scale:accent,20)
 finish(tail,false)
 tail.position.x=-.341;group.add(tail)
 return group
}
const fishForms=[0,1,2,3,4].map(tropicalFish)
function shoal(cx,cy,cz,kind,count,size,radius,depth,speed){
 for(let i=0;i<count;i++){
  let m=fishForms[kind].clone()
  m.scale.setScalar(size*rand(.7,1.1))
  reef.add(m)
  swimmers.push({m,x:cx+rand(-.41,.41),y:cy+rand(-.53,.53),z:cz+rand(-.62,.62),r:radius*rand(.86,1.14),b:depth,phase:rand(0,TAU),rate:speed*rand(.89,1.16)})
 }
}
shoal(5.79,-4.43,30.49,0,7,.575,2.64,1.587,.502)
shoal(6.89,-3.53,32.03,1,6,.676,3.34,1.81,-.411)
shoal(4.08,-3.01,32.95,2,8,.48,3.67,1.61,.362)
shoal(6.18,-2.02,36.625,3,26,.358,6.48,2.36,-.428)
shoal(10.22,-4.825,32.06,4,9,.4,2.693,1.26,.48)
for(let j=0;j<17;j++){
 let a=TAU*j/17,r=beach(cos(a),sin(a))>.6?27.3:24.1
 shoal(cos(a)*r,-2.74+.31*sin(j),sin(a)*r,j%5,6,.55,2.139,1.8,j%2?-.55:.5)
}
function seaTurtle(){
 const body=new T.Group(),shell=0x736538,green=0x5f9962
 ell(0,-.055,0,.582,.185,.443,0xf0cf89,20,0,25)
 ell(0,.023,0,.577,.235,.431,shell,20,0,28)
 // Honey-coloured rims separate domed, tiled scutes.
 const carapace=(u,v)=>[.592*u,.024+.251*sqrt(max(0,1.-u*u-v*v)),.439*v]
 gridMesh(46,6,(u,v)=>[.59*cos(u*TAU)*(1+.015*sin(v*PI)),.026-.057*v,.446*sin(u*TAU)*(1+.015*sin(v*PI))],0xd5ad51,20)
 for(let j=0;j<3;j++){
  let n=[5,10,16][j],r=[0,.393,.744][j],R=[.36,.714,.986][j]
  for(let k=0;k<n;k++){
   let c=pick([0x967234,0xb98d45,0x98813c,0x8a8e51,0x97753d])
   gridMesh(6,5,(u,v)=>{
    let a=TAU*(k+.04+u*.92+j*.23)/n
    let p=carapace(cos(a)*mix(r,R,v),sin(a)*mix(r,R,v))
    p[1]+=.017*sin(u*PI)*sin(v*PI);return p
   },(u,v)=>C(c).multiplyScalar(.86+.28*sin(PI*u)+.083*cos(v*19)),20)
  }
 }
 ell(.519,-.028,0,.233,.129,.132,green,20,0,14)
 ell(.727,.023,0,.225,.163,.167,0x87a954,20,0,20)
 ell(.771,-.052,0,.175,.108,.159,0xe3d698,20,0,18)
 for(let s of [-1,1]){
  ell(.819,.053,s*.133,.049,.052,.025,0xd3aa47,20,0,13)
  ell(.831,.053,s*.146,.037,.041,.022,0x142431,20,0,13)
  ell(.844,.068,s*.164,.01,.01,.004,0xffffff,22,0,6)
  for(let j=0;j<7;j++){
   let a=TAU*j/7
   ell(.693+.074*cos(a),.047+.05*sin(a),s*.151,.024,.019,.006,0x426c41,20,0,6)
  }
  ell(-.439,-.073,s*.312,.246,.049,.119,green,20,-s*.63,12)
 }
 finish(body,false)
 for(let s of [-1,1]){
  let fin=new T.Group()
  gridMesh(13,12,(u,v)=>{
   let w=sin(u*PI)**.58
   return [.109-.36*u*u+.203*w*cos(TAU*v),-.132*u+.044*w*sin(TAU*v),s*(.027+.672*u)]
  },(u,v)=>sin(TAU*v)<0?0xdec993:(sin(27*u+v*14)>.48?0x406841:0x78a856),20)
  finish(fin,false);fin.position.set(.23,-.059,s*.298);body.add(fin)
 }
 return body
}
const turtleForm=seaTurtle()
for(let i=0;i<4;i++){
 const t=turtleForm.clone()
 reef.add(t);t.scale.setScalar(i===0?.96:1.05)
 let action=hit('绿海龟 · 打个招呼',0,-3,30,1.32,.52,1.49,()=>{t.userData.lift=1;chime(526)})
 action.marine=true;turtles.push({t,action})
}
function jelly(x,y,z,size,i){
 let group=new T.Group()
 let color=[0xd7a9ff,0xff9caf,0x75edff][i%3]
 gridMesh(28,11,(u,v)=>{
  let a=u*TAU,b=v*1.74,r=.298*sin(b)
  return [r*cos(a),.309*cos(b)+.021*cos(a*9)*v*v,r*sin(a)]
 },(u,v)=>C(color).lerp(C(0xfbfaff),v*v*.62+.19*cos(u*TAU*8)),22)
 let bell=finish(group,false)
 bell.material=new T.MeshBasicMaterial({color,opacity:.46,transparent:true,depthWrite:false,side:T.DoubleSide})
 ring(0,-.045,0,.288,.009,color,22)
 for(let j=0;j<9;j++){
  let a=TAU*j/9,r=rand(.076,.214),h=rand(.43,.95)
  let v=Array.from({length:10},(_,k)=>[r*cos(a)+.043*sin(k+j),-.043-k*h/10,r*sin(a)+.036*cos(k+j)])
  strand(v,.006,color,22,14,4)
  ell(r*cos(a)*.62,.064,r*sin(a)*.62,.044,.112,.042,color,22,a,8)
 }
 finish(group,false)
 group.position.set(x,y,z);reef.add(group)
 medusae.push({group,x,y,z,size,i})
}
for(let i=0;i<23;i++){
 let a=i*2.4
 jelly(i<4?2.316+i*.592:cos(a)*25.28,-1.36-rand(.17,1.82),i<4?32.9-i*.58:sin(a)*25.28,rand(.55,1.29),i)
}
const marineSpecks=new T.BufferGeometry(),spores=new T.Float32BufferAttribute(new Float32Array(1100*3),3)
marineSpecks.setAttribute('position',spores)
const plankton=new T.Points(marineSpecks,new T.PointsMaterial({size:.043,transparent:true,opacity:.52,depthWrite:false,color:0xb5fffe,blending:T.AdditiveBlending}))
reef.add(plankton);plankton.frustumCulled=false
seed=lagoonSeed
function swim(){
 let time=now
 for(const s of tideSpots){
  const ready=now-s.time>=45
  s.action.name=ready?'捡起'+s.name:s.name+' · 还没长出来'
  if(s.mesh)s.mesh.visible=ready
 }
 swimmers.forEach(({m,x,y,z,r,b,phase,rate})=>{
  let a=time*rate+phase,X=x+r*cos(a),Z=z+b*sin(a),floorY=ground(X,Z)
  m.visible=floorY< -1.24&&hypot(X-camera.position.x,Z-camera.position.z)<21.
  let awayX=X-camera.position.x,awayZ=Z-camera.position.z
  let d=max(.18,hypot(awayX,awayZ)),evade=1.07*smooth(1.86,.41,d)*smooth(1.71,.64,abs(y-camera.position.y))
  X+=evade*awayX/d;Z+=evade*awayZ/d
  m.position.set(X,min(-.257,max(y+.237*sin(a*2+phase),ground(X,Z)+.87)),Z)
  m.rotation.y=Math.atan2(-b*cos(a)*rate,-r*sin(a)*rate)+.061*sin(10*time+phase)
  m.rotation.z=.114*cos(a*2+phase)
  m.children[1].rotation.y=.684*sin(10*time+phase)
 })
 turtles.forEach(({t,action},i)=>{
  let a=time*.29+i*2.094,X=[6.61,-21,23,-4][i]+[2.38,3,2.21,4.88][i]*cos(a),Z=[31.616,8,-6,-24][i]+2.16*sin(a)
  t.userData.lift=(t.userData.lift||0)*.975
  t.position.set(X,max(-2.606+.315*cos(a*2)+t.userData.lift,ground(X,Z)+.58),Z)
  t.rotation.y=Math.atan2(-2.68*cos(a),-2.79*sin(a))
  t.rotation.z=.08*cos(a*2)+.058
  let stroke=.629*sin(time*2.49+i)-.109
  t.children[1].rotation.x=stroke;t.children[2].rotation.x=-stroke
  action.p.copy(t.position)
 })
 medusae.forEach(({group,x,y,z,size,i})=>{
  let f=sin(i+time*2.09)
  group.position.set(x+.196*cos(i+time*.57),y+.172*f,z+.28*sin(time*.71+i))
  group.scale.set(size,size,size);group.rotation.z=.16*sin(.88*time+i)
  group.children[0].scale.set(1.+.037*f,1.-.147*f,1.+.037*f)
 })
 let p=camera.position
 for(let j=0;j<spores.count;j++){
  let a=motes[j]
  let wrap=(x,c)=>x-18*floor((x-c+9)/18)
  spores.setXYZ(j,wrap(a[0]*18+.18*sin(time+j),p.x),-8+((a[1]*8+time*(.063+.117*a[3]))%8),wrap(a[2]*18+.093*cos(time+j),p.z))
 }
 spores.needsUpdate=true
}

