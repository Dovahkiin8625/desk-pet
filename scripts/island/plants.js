// Blender meshes are grouped once per plant and mask, then instanced.
const patches={}
function plant(name,x,y,z,s,col,flower=0xffd454,rotation=rand(0,TAU)){
 let group=(patches[name]??=[])
 group.push({x,y,z,s,col,flower,rotation})
}
const shrubs=['flowering','evergreen']
for(let [x,y,z,r] of fieldShrubs)plant(pick(shrubs),x,y-.044,z,r*1.45,pick([0x587725,0x829f26,0x7a9631]),pick([0xffe585,0xffc752,0xffebc1]))
for(let i=0;i<15400;i++){
 let x=rand(-15.7,15.6),z=rand(-13.35,12.9),y=ground(x,z),path=pathDist(x,z)
 if(onCape(x,z)&&capePath(x,z)<.42||z< -7.09&& (pondRadius(x,z)<1.13||gardenPlot(x,z)||path<.2)||x>-10.76&&x<5.43&&z>-7.48&&z<1.26||y<2.23||path<-.035||z>1&&z<3.52&&x>-8.66&&x<-6.9)continue
 let c=shade(pick([0xb6c64a,0x98ae36,0x93a52c,0x8d9d40,0xc3b745,0x96bc42]),rand(.79,1.2)),m=noise(x*.91,z*.9)
 let s=clamp(rand(.32,.84)+m*.26,.21,1.03)
 if(i%23===0&&m>.18&&path>.62)plant(pick(shrubs),x,y,z,s*1.43,shade(c,.66))
 else if(i%27===0&&m>.13)plant('Ferns_024',x,y,z,s*1.4,0x89a531)
 else if(i%13===0&&m>.28&&path>1.1)plant('Miscanthus_B_007',x,y,z,s*.8,0xf2d485)
 else plant(pick(['Grass_003','Grass_036','Grass_036','Grass_097','Blooming_Grass_007','Blooming_Grass_003']),x,y+.012,z,s,c,pick([0xffefba,0xffde5d,0xfff4d6,0xffce29]))
}
for(let [x,z] of [[-6.39,3.48],[-5.78,4.86],[3.36,2.52],[6.11,2.8],[5.47,1.64],[-4.91,1.29],[-.81,5.61],[8.27,-2.58],[-9.34,1.65],[-1.02,2.39],[6.61,-3.95],[4.62,5.63]]){
 for(let i=0;i<44;i++){
  let u=x+rand(-.59,.59),v=z+rand(-.43,.45)
  plant(pick(['Lavender_C_007','Flower_A_013','Flower_A_003','Ferns_024']),u,ground(u,v)+.026,v,rand(.56,1.16),0x719439,pick([0xfff7d5,0xa493f1,0xffbd45,0xf58996]))
 }
}
for(let [x,y,z] of [[-5.89,F,-5.93],[-6.27,F,-3.86],[.31,F,-6.27],[-9.61,F+.74,-1.23],[-.59,F+.772,-1.69],[-1.78,F,-1.58]]){
 cyl(x,y,z,.119,.269,0xb87b45,.17)
 cyl(x,y+.24,z,.18,.05,0xd3a869)
 plant('Ferns_024',x,y+.28,z,.72,0x8fa63d)
 for(let i=0;i<7;i++)plant('Flower_A_003',x+rand(-.08,.08),y+.26,z+rand(-.08,.08),rand(.68,1.22),0x799338,0xffb17b)
}
finish()
for(let [name,list] of Object.entries(patches))for(let [key,arr] of Object.entries(models[name]||{})){
 let geo=new T.BufferGeometry(),pos=[],uv=[],col=[]
 for(let j=0;j<arr.length;j+=5){
  pos.push(arr[j],arr[j+1],arr[j+2]);uv.push(arr[j+3],arr[j+4])
  let f=.61+.53*clamp(arr[j+1]*3)
  col.push(f,f,f)
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
 geo.computeVertexNormals()
 let tex=textures[key==='stem'?'flower':key]
 let mat=new T.MeshLambertMaterial({side:T.DoubleSide,alphaMap:tex,alphaTest:.165,vertexColors:true,alphaToCoverage:true})
 mat.onBeforeCompile=s=>{
  prepareLambert(s)
  s.vertexShader=shared+'varying vec3 world;\n'+s.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  world=(instanceMatrix*vec4(position,1.)).xyz;
  float sway=sin(windTime*2.3+world.z*.87+.51*world.x);
  vec2 away=world.xz-cameraPosition.xz;
  float stepAway=1.-smoothstep(.04,.7,length(away));
  mat2 turn=mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
  transformed.xz+=transpose(turn)*max(position.y,0.)*(vec2(.131,.067)*sway*(.68+gust)+.9*stepAway*normalize(away+vec2(.0001)));
  `)
  s.fragmentShader='varying vec3 world;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 c=diffuseColor.rgb;
   vec2 detail=world.xz+world.y*vec2(.74,1.07);
   float value=dot(c,vec3(.29,.57,.14));
   if(month==1.)c*=vec3(.62,1.09,1.21);
   if(month==2.)c=mix(c,value*vec3(1.66,.77,.15),.86);
   if(month==3.&&world.y<4.52)c=mix(c,vec3(.82,.89,1.),smoothstep(.01,.55,value));
   c*=.891+.178*n(detail*12.)+.053*n(detail*51.);
   if(toon>.5&&c.g>c.r&&c.g>c.b)c=meadow(c,world.xz);
   diffuseColor.rgb=c;`).replace('#include <opaque_fragment>',`
    outgoingLight=mix(outgoingLight,diffuseColor.rgb*mix(vec3(.86,.89,.735),vec3(.168,.23,.442),night),.39);
    outgoingLight+=diffuseColor.rgb*(.115-.114*night+.33*pow(max(.0,dot(normalize(world-cameraPosition),sunDir)),3.)*(1.-night));
    #include <opaque_fragment>`)
 }
 let mesh=new T.InstancedMesh(geo,mat,list.length)
 list.forEach(({x,y,z,s,col,flower,rotation},i)=>{
  let m=new T.Matrix4().makeRotationY(rotation).scale(V(s,s,s)).setPosition(x,y,z)
  mesh.setMatrixAt(i,m);mesh.setColorAt(i,C(key==='flower'?flower:col))
 })
 mesh.receiveShadow=true;mesh.castShadow=list.length<450
 island.add(mesh)
}


// Near-ground detail. Each tuft is made of curved blades with a shaded
// root, sunlit edge and a wind weight that holds its base in place.
const closeGrass=new T.Group()
scene.add(closeGrass)
{
 let initial=seed;seed=2189
 const pos=[],uv=[],color=[],idx=[]
 for(let j=0;j<14;j++){
  let a=TAU*j/14+rand(-.31,.31),dx=cos(a),dz=sin(a),w=rand(.0049,.0128)
  let r=rand(.019,.076),l=rand(.039,.118),h=rand(.082,.218),lean=rand(-.4,.4)
  for(let k=0;k<=3;k++){
   let v=k/3,t=r+v*l*(.38+.64*v),m=h*v*(1.47-.47*v),i=pos.length/3
   for(let s of [-1,1]){
    let d=w*(1-v*v)*s
    pos.push(dx*t+dz*d,m+d*lean,dz*t-dx*d)
    uv.push(s,v)
    let b=.48+v*.77+s*.019
    color.push(b*(.83+.27*v),b,b*.81)
   }
   if(k>0)idx.push(i-2,i-1,i,i,i-1,i+1)
  }
 }
 const geometry=new T.BufferGeometry()
 for(let [id,arr,n] of [['position',pos,3],['uv',uv,2],['color',color,3]])geometry.setAttribute(id,new T.Float32BufferAttribute(arr,n))
 geometry.setIndex(idx);geometry.computeVertexNormals()
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 mat.onBeforeCompile=s=>{
  prepareLambert(s)
  s.vertexShader=shared+'varying vec3 blade;varying float tip;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    blade=(instanceMatrix*vec4(position,1.)).xyz;
    tip=uv.y;
    float wind=sin(clock*2.46+blade.x*1.3+blade.z*2.1)*.027+.011*sin(clock*4.46+blade.z*3.);
    transformed.y*=1.-smoothstep(5.,11.,length(blade-cameraPosition));
    vec2 away=blade.xz-cameraPosition.xz;
    float flatten=1.-smoothstep(.02,.65,length(away));
    mat2 turn=mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
    vec2 direction=vec2(.053,.024)*sin(windTime*2.3+blade.z*.87+.51*blade.x);
    transformed.xz+=transpose(turn)*tip*tip*(.209*flatten*normalize(away+vec2(.0001))+(direction+vec2(wind*.45,0.))*(.76+gust));
    transformed.y*=1.-.54*flatten;
  `)
  s.fragmentShader='varying vec3 blade;varying float tip;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 c=diffuseColor.rgb;
    if(month==1.)c*=vec3(.55,.9,1.17);
    if(month==2.)c*=vec3(1.33,.655,.47);
    if(month==3.)c=mix(c,vec3(.794,.862,.944),.38+tip*.59);
    if(toon>.5)c=meadow(c,blade.xz);
    diffuseColor.rgb=c;
  `).replace('#include <opaque_fragment>',`
    float rim=pow(max(0.,dot(normalize(blade-cameraPosition),sunDir)),3.);
    vec3 veil=mix(vec3(.86,.89,.724),vec3(.17,.214,.436),night);
    outgoingLight=mix(outgoingLight,diffuseColor.rgb*veil,.53);
    outgoingLight+=diffuseColor.rgb*(.081+.255*tip+.46*tip*rim)*(1.-night*.86);
    #include <opaque_fragment>
  `)
 }
 const cells=new Map()
 for(let i=0;i<98100;i++){
  let x=rand(-15,23),z=rand(-25.1,12),y=ground(x,z),d=pathDist(x,z)
  if(z< -7.1&&(pondRadius(x,z)<1.05||gardenPlot(x,z)||z< -14.83&&z> -18.5&&abs(x+2.38)<1.5)||d<-.086||y<2.14||x>-10.82&&x<5.54&&z>-7.2&&z<1.29||x>-8.6&&x<-7&&z<3.6&&z>1)continue
  let s=clamp(.87+noise(x*.73,z*.73)*.34+rand(-.21,.24)+.109*sin(x*.66+z*2.7),.42,1.37)
  let col=pick([0xadc947,0xacbf43,0x8ea925,0xa3b93c,0xbac550,0xe1d169,0x84a336,0x88a833])
  let key=floor(x/6)*10+floor(z/6)
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push({x,y,z,s,col})
  if(i%156===0&&d<1.55){
   for(let n=0;n<4;n++){
    let X=x+rand(-.095,.095),Y=y+rand(.119,.272)*s,Z=z+rand(-.095,.095)
    rod([x,y-.019,z],[X,Y,Z],.003,0x629026,.002,4,5)
    for(let k=0;k<5;k++){
     let a=TAU*k/5
     ell(X+.018*cos(a),Y+.005,Z+.018*sin(a),.018,.004,.011,i%3?0xfff4d6:0xffd065,6,-a,5)
    }
    ell(X,Y+.007,Z,.011,.01,.011,0xe79831,6,0,6)
   }
  }
 }
 for(let list of cells.values()){
  let mesh=new T.InstancedMesh(geometry,mat,list.length)
  list.forEach(({x,y,z,s,col},i)=>{
   mesh.setMatrixAt(i,new T.Matrix4().makeRotationY(rand(0,TAU)).scale(V(s,s,s)).setPosition(x,y-.019,z))
   mesh.setColorAt(i,C(col))
  })
  mesh.computeBoundingSphere()
  mesh.receiveShadow=true
  closeGrass.add(mesh)
 }
 finish(island,false)
 // A compact leafy core remains visible at long range. Folded leaves
 // and a second layer of fine branches fill in as the viewer approaches.
 for(let i=0;i<8;i++){
  let a=TAU*i/8,d=i===0?0:.289
  lump(d*cos(a),i===0?.308:.207,d*sin(a),.241,.18,.238,shade(0xe2eca8,rand(.84,1.13)),5,0,.198)
 }
 for(let j=0;j<74;j++){
  let a=TAU*j*.382,b=rand(.21,1.5),h=.477*sin(b),r=.458*cos(b)
  let x=r*cos(a),z=r*sin(a),dx=cos(a),dz=sin(a)
  let y=h+rand(.06,.136)
  B.quad([x-.1*dx,h-.083,z-.1*dz],[x+.067*dz,h,z-.067*dx],[x+.18*dx,y,z+.18*dz],[x-.067*dz,h+.018,z+.067*dx],shade(0xf2f6c6,1.024+.33*sin(2*a)),5)
 }
 let core=finish(island,false)
 island.remove(core)
 for(let p of patches.flowering){
  let {x,y,z,s,flower}=p
  for(let j=0;j<7;j++){
   let a=j*2.399+rand(-.4,.4),b=rand(.44,1.4),r=s*.659*cos(b)
   let X=x+r*cos(a),Y=y+s*.683*sin(b),Z=z+r*sin(a)
   rod([mix(x,X,.63),mix(y,Y,.69),mix(z,Z,.63)],[X,Y,Z],s*.006,0x617b2b,s*.004,4,5)
   for(let k=0;k<5;k++){
    let u=a+TAU*k/5,dx=cos(u)*s,dz=sin(u)*s
    B.quad([X,Y,Z],[X+dx*.026+dz*.015,Y+.017*s,Z+dz*.026-dx*.015],[X+dx*.045,Y+.013*s,Z+dz*.045],[X+dx*.026-dz*.015,Y+.017*s,Z+dz*.026+dx*.015],flower,6)
   }
   ell(X,Y+s*.009,Z,.013*s,.011*s,.013*s,0xf9b426,6,0,5)
  }
 }
 finish(island,false)
 
 for(let j=0;j<42;j++){
  let a=TAU*j*.382,b=rand(.28,1.42),h=.514*sin(b),r=.492*cos(b)
  let X=r*cos(a),Z=r*sin(a)
  for(let k=0;k<4;k++){
   let ax=a+(k-1.5)*.76,w=rand(.05,.094),l=rand(.127,.205)
   let D=cos(ax),E=sin(ax),rise=rand(.008,.17)
   gridMesh(2,4,(u,v)=>{
    let m=(u-.5)*w*sin(PI*pow(v,.87))
    return [X+D*v*l-E*m,h+rise*v+.044*sin(v*PI)-abs(m)*.85,Z+E*v*l+D*m]
   },(u,v)=>shade(k%2?0xe5e6b5:0xbab59e,.67+.73*v+.31*u),5)
   for(let i=0;i<15;i++)B.k[B.k.length-15+i]=i%3-1
  }
 }
 let template=finish(island,false)
 island.remove(template)
 let leaves=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
 let innerLeaves=leaves.clone()
 innerLeaves.defines={CORE:1}
 leaves.onBeforeCompile=s=>{
  prepareLambert(s)
  s.vertexShader=shared+'attribute float kind; varying float vein; varying vec3 wp;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vein=kind;
    wp=(instanceMatrix*vec4(position,1.)).xyz;
    float wind=sin(clock*1.9+wp.z*.91+wp.x*2.)*.087+.031*sin(clock*3.6+wp.z*3.);
    transformed.x+=wind*position.y*(1.+wet);
    #ifndef CORE
    transformed*=1.-.76*smoothstep(5.,10.,length(wp-cameraPosition));
    #endif
  `)
  s.fragmentShader='varying float vein; varying vec3 wp;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    if(month==1.)diffuseColor.rgb*=vec3(.62,1.09,1.21);
    if(month==2.)diffuseColor.rgb*=vec3(1.68,.75,.39);
    if(month==3.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.84,.91),.74);
    if(toon>.5)diffuseColor.rgb=meadow(diffuseColor.rgb,wp.xz);
  `).replace('#include <opaque_fragment>',`
    #ifndef CORE
    float line=1.-smoothstep(0.,.085+fwidth(vein),abs(vein));
    outgoingLight+=vec3(.047,.061,.017)*line*(1.-night*.88);
    #endif
    outgoingLight=mix(outgoingLight,diffuseColor.rgb*mix(vec3(.87,.91,.73),vec3(.13,.22,.37),night),.31);
    outgoingLight+=diffuseColor.rgb*(.162+.174*smoothstep(4.,15.,length(cameraPosition-wp)))*(1.-night*.82);
    #include <opaque_fragment>
  `)
 }
 innerLeaves.onBeforeCompile=leaves.onBeforeCompile
 let coreList=shrubs.flatMap(name=>patches[name])
 let baseLeaves=new T.InstancedMesh(core.geometry,innerLeaves,coreList.length)
 coreList.forEach(({x,y,z,s,col,rotation},i)=>{
  baseLeaves.setMatrixAt(i,new T.Matrix4().makeRotationY(rotation).scale(V(s,s,s)).setPosition(x,y+.011,z))
  baseLeaves.setColorAt(i,C(col))
 })
 baseLeaves.receiveShadow=baseLeaves.castShadow=true
 island.add(baseLeaves)
 cells.clear()
 for(let name of shrubs)for(let p of patches[name]){
  let key=floor(p.x/6)*10+floor(p.z/6)
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push(p)
 }
 for(let list of cells.values()){
  let mesh=new T.InstancedMesh(template.geometry,leaves,list.length)
  list.forEach(({x,y,z,s,col,rotation},i)=>{
   mesh.setMatrixAt(i,new T.Matrix4().makeRotationY(rotation).scale(V(s,s,s)).setPosition(x,y+.011,z))
   mesh.setColorAt(i,C(col))
  })
  mesh.computeBoundingSphere()
  mesh.receiveShadow=true
  closeGrass.add(mesh)
 }
 seed=initial
}


// Soft seed plumes over the blade layer. Feathered fine filaments with a fixed base,
// in small spatial batches so that only the nearby tufts are rendered.
{
 const saved=seed;seed=4083
 const atlas=document.createElement('canvas');atlas.width=256;atlas.height=256
 const c=atlas.getContext('2d')
 c.lineCap='round'
 for(let i=0;i<268;i++){
   let x=rand(19,238),y=rand(176,234),dx=(x-128)*.23+rand(-27,27),h=rand(42,158)*(1-abs(x-128)*.002)
   c.strokeStyle='rgba(255,255,255,'+rand(.23,.83)+')'
   c.lineWidth=rand(1.13,3.01)
   c.beginPath();c.moveTo(x,254);c.quadraticCurveTo(x+.29*dx,y-.86*h,x+dx,y-h);c.stroke()
 }
 for(let i=0;i<9;i++){
   let x=rand(35,223),y=rand(38,121),dx=rand(-21,21)
   c.strokeStyle='#ffffffad';c.lineWidth=1;c.beginPath();c.moveTo(x,252);c.quadraticCurveTo(x,103,x+dx,y);c.stroke()
   for(let j=0;j<22;j++){
    let a=j*1.55,m=rand(.32,1),p=y+j*.61
    c.strokeStyle='#ffffffb5';c.lineWidth=1.28
    c.beginPath();c.moveTo(x+dx,p);c.lineTo(x+dx+sin(a)*m*5,p-6*m);c.stroke()
   }
 }
 const fluffyMap=new T.CanvasTexture(atlas)
 const geom=new T.PlaneGeometry(1,1,1,4).translate(0,.5,0)
 const mat=new T.ShaderMaterial({
  uniforms:{...U,feather:{value:fluffyMap}},side:T.DoubleSide,transparent:true,depthWrite:false,
  vertexShader:shared+`
   varying vec2 tex; varying vec3 world,tone;
   void main(){
    tex=uv;world=(instanceMatrix*vec4(position,1.)).xyz;
    float ease=sin(windTime*2.3+world.z*.87+.51*world.x);
    world.x+=uv.y*uv.y*ease*(.025+.046*gust);
    world.z+=uv.y*.018*sin(windTime+world.x*1.8);
    vec2 v=world.xz-cameraPosition.xz;
    float flatten=1.-smoothstep(.06,.68,length(v));
    world.xz+=normalize(v+vec2(.0001))*flatten*.14*uv.y;
    world.y-=.14*flatten*uv.y;
    tone=instanceColor;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
  fragmentShader:shared+`
   varying vec2 tex;varying vec3 world,tone;uniform sampler2D feather;
   void main(){
    vec3 viewDir=world-cameraPosition;
    float edge=texture2D(feather,tex).a;
    float alpha=(1.-smoothstep(3.8,9.2,length(viewDir)))*edge*.88*smoothstep(0.,.43,tex.y);
    if(alpha<.012)discard;
    vec3 c=tone;
    if(month==1.)c*=vec3(.66,1.02,1.12);
    if(month==2.)c*=vec3(1.38,.781,.53);
    if(month==3.)c=vec3(.79,.87,.966);
    float rim=pow(max(0.,dot(normalize(viewDir),sunDir)),3.);
    c=mix(c,c*vec3(1.53,1.31,1.68)+vec3(.152,.102,.048),smoothstep(.19,.856,tex.y));
    c*=.65+.36*tex.y+.21*rim;
    gl_FragColor=vec4(c*tint,alpha);
    #include <colorspace_fragment>
   }`
 })
 const fluff=new Map()
 for(let i=0;i<26300;i++){
   let x=rand(-13,22),z=rand(-23.4,11.86),y=ground(x,z),d=pathDist(x,z)
   if(y<2.44||d<.023||inside(x,z)||x>-10.8&&x<5.39&&z> -7.26&&z<1.23||gardenPlot(x,z)||pondRadius(x,z)<1.06||z< -14.76&&abs(x+2.42)<1.49)continue
   let scale=clamp(.88+.48*noise(x*.76,z*.76)+rand(-.19,.31),.56,1.48)
   let key=floor(x/5)*16+floor(z/5)
   if(!fluff.has(key))fluff.set(key,[])
   fluff.get(key).push([x,y,z,scale])
 }
 for(let list of fluff.values()){
   let mesh=new T.InstancedMesh(geom,mat,list.length)
   list.forEach(([x,y,z,s],i)=>{
    mesh.setMatrixAt(i,new T.Matrix4().makeRotationY(rand(0,PI)).scale(V(.498*s,.332*s,1)).setPosition(x,y-.046,z))
    mesh.setColorAt(i,C(pick([0xb4c95e,0x91ad43,0xb5c957,0xa9bd52])))
   })
   mesh.computeBoundingSphere();closeGrass.add(mesh)
 }
 seed=saved
}

