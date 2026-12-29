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
const bladeWind={value:.9},bladeLayers=[]
let bladeLoad=1,bladeAcc=0,bladeFrames=0
function tuneGrass(step){
 bladeWind.value=.9+1.1*U.gust.value
 if(document.hidden||step<=0||step>.5)return
 bladeAcc+=step;bladeFrames++
 if(bladeAcc<.5)return
 const fps=bladeFrames/bladeAcc
 bladeAcc=bladeFrames=0
 const next=fps<26&&bladeLoad>.3?max(.3,bladeLoad*.8):fps>52&&bladeLoad<1?min(1,bladeLoad*1.1):bladeLoad
 if(next===bladeLoad)return
 bladeLoad=next
 for(let [near,n,far,f] of bladeLayers){
  near.instanceCount=max(1,floor(n*bladeLoad))
  far.instanceCount=max(1,floor(f*bladeLoad))
 }
}
{
 let initial=seed;seed=2189
 const cells=new Map()
 // 可平铺的分形噪声：R,G 给风向偏转，B 给阵风强度，A 给成片的高矮明暗。
 const flow=(()=>{
  const size=256,base=4,data=new Uint8Array(size*size*4)
  const hash=(ix,iy,s)=>{
   let h=Math.imul(ix,374761393)^Math.imul(iy,668265263)^Math.imul(s,362437)
   h=Math.imul(h^(h>>>13),1274126177)
   h^=h>>>16
   return (h>>>0)/4294967296
  }
  const perlin=(x,y,period,s)=>{
   const x0=floor(x),y0=floor(y),fx=x-x0,fy=y-y0
   const u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10)
   const grad=(ix,iy,dx,dy)=>{
    const a=hash(((ix%period)+period)%period,((iy%period)+period)%period,s)*TAU
    return cos(a)*dx+sin(a)*dy
   }
   return mix(mix(grad(x0,y0,fx,fy),grad(x0+1,y0,fx-1,fy),u),mix(grad(x0,y0+1,fx,fy-1),grad(x0+1,y0+1,fx-1,fy-1),u),v)
  }
  const fbm=(x,y,period,s,oct)=>{
   let amp=.5,f=1,sum=0,norm=0
   for(let o=0;o<oct;o++){sum+=amp*perlin(x*f,y*f,period*f,s+o*17);norm+=amp;amp*=.5;f*=2}
   return sum/norm
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const px=i/size*base,py=j/size*base,k=(j*size+i)*4
   data[k]=clamp(Math.round((.5+.9*fbm(px,py,base,11,4))*255),0,255)
   data[k+1]=clamp(Math.round((.5+.9*fbm(px,py,base,29,4))*255),0,255)
   data[k+2]=clamp(Math.round((.5+1.1*fbm(px,py,base,47,4))*255),0,255)
   data[k+3]=clamp(Math.round((.5+1.1*fbm(px,py,base,71,4))*255),0,255)
  }
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
 })()
 // 一片草叶是一条分段的带子，根部竖直、叶尖弯到倒伏角。
 const SEG=6,verts=[],index=[]
 for(let r=0;r<=SEG;r++){
  const t=r/SEG
  verts.push(-1,t,1,t)
  if(r<SEG){const a=r*2;index.push(a,a+1,a+2,a+1,a+3,a+2)}
 }
 const bladeAttr=new T.Float32BufferAttribute(verts,2),bladeIndex=new T.BufferAttribute(new Uint16Array(index),1)
 const uniforms={
  ...U,
  ...T.UniformsUtils.clone(T.UniformsLib.lights),
  ...T.UniformsUtils.clone(T.UniformsLib.fog),
  uFlow:{value:flow},
  uWindDir:{value:new T.Vector2(cos(.43),sin(.43))},
  uWind:bladeWind,
  uColRoot:{value:C('#2a5220')},
  uColTip:{value:C('#9ed232')},
  uColWeed:{value:C('#e07a2e')},
  uColStem:{value:C('#cdbb7a')},
  uColSeed:{value:C('#e2d5a4')}
 }
 const vertexShader=shared+`
 attribute vec2 aBlade;
 attribute vec4 iA;
 attribute vec4 iB;
 uniform sampler2D uFlow;
 uniform vec2 uWindDir;
 uniform float uWind;
 uniform vec4 uFade;
 uniform vec2 uScale;
 uniform float uLodWidth;
 uniform vec3 uColRoot,uColTip,uColWeed,uColStem,uColSeed;
 varying vec3 vWorld,vTangent,vNormal,vColor;
 varying float vT;
 varying float vSide;
 #include <common>
 #include <shadowmap_pars_vertex>
 #include <fog_pars_vertex>
 // 两层不同尺度、同速平移的噪声：xy 是倒伏方向，z 是阵风强度。
 vec3 flowField(vec2 p){
  vec2 uv1=p*.033-uWindDir*(windTime*.0825);
  vec2 uv2=p*.087-uWindDir*(windTime*.2175)+vec2(.37,.11);
  vec4 a=textureLod(uFlow,uv1,0.),b=textureLod(uFlow,uv2,0.);
  float ang=(a.r-.5)*3.6+(b.g-.5)*1.8;
  float g=smoothstep(.22,.78,clamp(a.b*.72+b.a*.48-.12,0.,1.));
  float ca=cos(ang),sa=sin(ang);
  return vec3(uWindDir.x*ca-uWindDir.y*sa,uWindDir.x*sa+uWindDir.y*ca,g);
 }
 void main(){
  float side=aBlade.x,t=aBlade.y,type=iA.w,rnd=iB.w;
  float rnd2=fract(rnd*7.31+.17),rnd3=fract(rnd*13.7+.53);
  vec3 root=iA.xyz;
  vec2 away=root.xz-cameraPosition.xz;
  float dist=length(away);
  float fade=1.-smoothstep(uFade.z,uFade.w,dist);
  if(uFade.y>uFade.x)fade*=smoothstep(uFade.x,uFade.y,dist);
  vWorld=vec3(0.);vTangent=vec3(0.,1.,0.);vNormal=vec3(1.,0.,0.);vColor=vec3(0.);vT=0.;vSide=0.;
  if(fade<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
  float clump=textureLod(uFlow,root.xz*.02,0.).a;
  float flatten=1.-smoothstep(.1,1.,dist);
  float h=iB.x*mix(.78,1.28,clump)*fade*uScale.y*(1.-.55*flatten);
  float w=iB.y*(1.+dist*uLodWidth)*uScale.x;
  float yaw=rnd2*6.2831853;
  vec2 facing=vec2(cos(yaw),sin(yaw));
  vec3 ff=flowField(root.xz);
  float stiff=type>2.5?.4:1.;
  float windAmt=uWind*(.12+.88*ff.z)*stiff;
  float ph=rnd*43.;
  float fl=sin(windTime*3.1+ph)*.6+sin(windTime*6.7+ph*1.3)*.4;
  vec2 lean=facing*(iB.z*.55)+ff.xy*(windAmt*(1.+.25*fl))+vec2(-facing.y,facing.x)*(fl*.07*windAmt)
           +normalize(away+vec2(.0001))*flatten*1.3;
  float len=length(lean),bend=min(len,2.5);
  vec2 bd=len>1e-4?lean/len:facing;
  vec3 up=vec3(0.,1.,0.),f3=vec3(bd.x,0.,bd.y),s3=vec3(-bd.y,0.,bd.x);
  float c1=1.-cos(bend),sn=sin(bend);
  float a=1.-t*c1,b=t*sn;
  vec3 tang=normalize(up*a+f3*b);
  vec3 norm=normalize(f3*a-up*b);
  float y=h*((1.-t)*t+.5*t*t*(1.+cos(bend)));
  float f=.5*h*t*t*sn;
  float tw=(rnd2-.5)*1.6*t,ctw=cos(tw),stw=sin(tw);
  vec3 side3=s3*ctw+norm*stw;
  norm=norm*ctw-s3*stw;
  vec3 center=root+up*y+f3*f;
  vec3 view=normalize(cameraPosition-center);
  float edge=1.-abs(dot(norm,view));
  w*=1.+edge*edge*.9;
  float prof=1.-t*t*t;
  if(type>3.5)prof=.6+1.5*smoothstep(.7,.8,t)*(1.-smoothstep(.86,1.,t));
  vec3 pos=center+side3*(side*.5*w*prof);
  vec3 col;
  if(type<.5)col=mix(uColRoot,uColTip,t);
  else if(type<1.5)col=mix(uColRoot*vec3(1.1,1.05,.7),uColTip*vec3(1.05,1.,.6),t);
  else if(type<2.5)col=mix(uColRoot,mix(uColTip,vec3(1.),.12),t);
  else if(type<3.5)col=mix(uColRoot*vec3(1.2,.9,.6),uColWeed,smoothstep(.1,.9,t));
  else col=mix(uColRoot*1.2,uColStem,smoothstep(0.,.6,t));
  if(type>3.5)col=mix(col,uColSeed,smoothstep(.7,.82,t));
  col*=.88+.24*rnd2;
  col=mix(col,col*vec3(1.25,1.05,.55),rnd3*.28);
  col*=mix(.85,1.15,clump);
  vWorld=pos;vTangent=tang;vNormal=norm;vColor=col;vT=t;vSide=side;
  vec4 worldPosition=vec4(pos,1.);
  vec4 mvPosition=viewMatrix*worldPosition;
  vec3 transformedNormal=normalize(mat3(viewMatrix)*norm);
  #include <shadowmap_vertex>
  #include <fog_vertex>
  gl_Position=projectionMatrix*mvPosition;
 }`
 const fragmentShader=shared+`
 #include <common>
 #include <packing>
 #include <fog_pars_fragment>
 #include <lights_pars_begin>
 #include <shadowmap_pars_fragment>
 #include <shadowmask_pars_fragment>
 varying vec3 vWorld,vTangent,vNormal,vColor;
 varying float vT;
 varying float vSide;
 void main(){
  vec3 tang=normalize(vTangent),norm=normalize(vNormal),view=normalize(cameraPosition-vWorld);
  if(dot(norm,view)<0.)norm=-norm;
  #if NUM_DIR_LIGHTS>0
  vec3 L=inverseTransformDirection(directionalLights[0].direction,viewMatrix),sunC=directionalLights[0].color;
  #else
  vec3 L=sunDir,sunC=sunColor;
  #endif
  #if NUM_HEMI_LIGHTS>0
  vec3 skyC=hemisphereLights[0].skyColor,gndC=hemisphereLights[0].groundColor;
  #else
  vec3 skyC=skyColor,gndC=skyColor*.5;
  #endif
  vec3 albedo=vColor;
  if(month==1.)albedo*=vec3(.55,.9,1.17);
  if(month==2.)albedo*=vec3(1.33,.655,.47);
  if(month==3.)albedo=mix(albedo,vec3(.794,.862,.944),.38+vT*.59);
  if(toon>.5)albedo=meadow(albedo,vWorld.xz);
  // Kajiya-Kay：把草叶当成一根有方向的纤维来算受光。
  float shadow=getShadowMask();
  float TL=dot(tang,L),sinTL=sqrt(max(1.-TL*TL,0.));
  float halfLam=dot(norm,L)*.5+.5;
  vec3 H=normalize(L+view);
  float TH=dot(tang,H),sinTH=sqrt(max(1.-TH*TH,0.));
  float TV=dot(tang,view),sinTV=sqrt(max(1.-TV*TV,0.));
  float ao=mix(.45,1.,smoothstep(0.,.85,vT));
  vec3 col=albedo*(mix(gndC,skyC,.5+.5*norm.y)+sunC*(.4*sinTL+.6*halfLam*halfLam)*shadow)*ao*RECIPROCAL_PI;
  col+=albedo*sunC*pow(max(dot(view,-L),0.),4.)*vT*.7*ao*shadow*RECIPROCAL_PI;
  col+=sunC*pow(sinTH,40.)*.22*vT*shadow*RECIPROCAL_PI;
  col+=skyC*pow(sinTV,5.)*.18*vT*ao*RECIPROCAL_PI;
  // 倒伏的草叶把叶面转向天空和太阳，风的痕迹就是这样被照出来的。
  col+=albedo*(skyC*1.1+sunC*.4*shadow)*clamp(1.-tang.y,0.,1.)*vT*ao*RECIPROCAL_PI;
  col*=tint;
  float band=clamp(1.5*fwidth(vSide),.08,1.);
  gl_FragColor=vec4(col,1.-smoothstep(1.-band,1.,abs(vSide)));
  #include <colorspace_fragment>
  #include <fog_fragment>
 }`
 const bladeMaterial=(fade,scale,lodWidth)=>new T.ShaderMaterial({
  uniforms:{...uniforms,uFade:{value:new T.Vector4(...fade)},uScale:{value:new T.Vector2(...scale)},uLodWidth:{value:lodWidth}},
  vertexShader,fragmentShader,side:T.DoubleSide,lights:true,fog:true,alphaToCoverage:true
 })
 const nearMat=bladeMaterial([0,0,13,20],[1,1],.03),farMat=bladeMaterial([11,18,24,32],[2.2,1.1],.02)
 // 按 R2 准随机序列铺满草地：0 主草 / 1 短宽叶 / 2 长软草 / 3 杂草 / 4 草茎。
 const BLADES=Math.round(220*38*37.1),lawn=new Map()
 let placed=0
 for(let i=0;i<BLADES;i++){
  const x=-15+((.5+i*.7548776662466927)%1)*38,z=-25.1+((.5+i*.5698402909980532)%1)*37.1
  const y=ground(x,z),d=pathDist(x,z)
  if(z<-7.1&&(pondRadius(x,z)<1.05||gardenPlot(x,z)||z<-14.83&&z>-18.5&&abs(x+2.38)<1.5)||d<-.086||y<2.14||x>-10.82&&x<5.54&&z>-7.2&&z<1.29||x>-8.6&&x<-7&&z<3.6&&z>1)continue
  const edge=smooth(0,.6,min(d+.086,max(x-5.54,-10.82-x,z-1.29,-7.2-z),max(x+7,-8.6-x,z-3.6,1-z),max(x+5.95,-10.2-x,z+10.87,-15.95-z),max(abs(x+2.38)-1.5,z+14.83,-18.5-z),z<-7.1?(pondRadius(x,z)-1.05)*2.3:9,(y-2.14)*2))
  if(rand()>edge)continue
  const tr=rand()
  let type,h,w,bend
  if(tr<.68){type=0;h=mix(.34,.58,rand());w=mix(.030,.045,rand());bend=mix(.45,.95,rand())}
  else if(tr<.84){type=1;h=mix(.20,.34,rand());w=mix(.055,.085,rand());bend=mix(.30,.70,rand())}
  else if(tr<.965){type=2;h=mix(.52,.80,rand());w=mix(.022,.032,rand());bend=mix(.70,1.30,rand())}
  else if(tr<.985){type=3;h=mix(.40,.64,rand());w=mix(.034,.050,rand());bend=mix(.20,.70,rand())}
  else{type=4;h=mix(.50,.74,rand());w=mix(.016,.022,rand());bend=mix(.25,.65,rand())}
  const key=floor(x/6)*10+floor(z/6)
  if(!lawn.has(key))lawn.set(key,{a:[],b:[]})
  const cell=lawn.get(key)
  cell.a.push(x,y,z,type);cell.b.push(h*mix(.3,1,edge),w*mix(.55,1,edge),bend,rand())
  placed++
  if(placed%250===0&&d<1.55){
   const s=rand(.8,1.25)
   for(let n=0;n<4;n++){
    let X=x+rand(-.095,.095),Y=y+rand(.119,.272)*s,Z=z+rand(-.095,.095)
    rod([x,y-.019,z],[X,Y,Z],.003,0x629026,.002,4,5)
    for(let k=0;k<5;k++){
     let a=TAU*k/5
     ell(X+.018*cos(a),Y+.005,Z+.018*sin(a),.018,.004,.011,n%3?0xfff4d6:0xffd065,6,-a,5)
    }
    ell(X,Y+.007,Z,.011,.01,.011,0xe79831,6,0,6)
   }
  }
 }
 for(let cell of lawn.values()){
  const n=cell.a.length/4,pos=new Float32Array(cell.a),data=new Float32Array(cell.b)
  const iA=new T.InstancedBufferAttribute(pos,4),iB=new T.InstancedBufferAttribute(data,4)
  let cx=0,cy=0,cz=0
  for(let k=0;k<n;k++){cx+=pos[k*4];cy+=pos[k*4+1];cz+=pos[k*4+2]}
  cx/=n;cy/=n;cz/=n
  let radius=0
  for(let k=0;k<n;k++)radius=max(radius,hypot(pos[k*4]-cx,pos[k*4+1]-cy,pos[k*4+2]-cz))
  const sphere=new T.Sphere(new T.Vector3(cx,cy,cz),radius+.6)
  const layer=(count,mat,reach)=>{
   const geo=new T.InstancedBufferGeometry()
   geo.setAttribute('aBlade',bladeAttr);geo.setIndex(bladeIndex)
   geo.setAttribute('iA',iA);geo.setAttribute('iB',iB)
   geo.instanceCount=count
   geo.boundingSphere=sphere
   const mesh=new T.Mesh(geo,mat)
   mesh.boundingSphere=sphere
   mesh.receiveShadow=true
   mesh.userData.reach=reach
   closeGrass.add(mesh)
   return geo
  }
  const farCount=max(1,floor(n/3))
  bladeLayers.push([layer(n,nearMat,10),n,layer(farCount,farMat,22),farCount])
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

