import*as Fe from"../island/three.module.min.js";var $r=`
 if(miyaStyle.x<.5){
  vec3 L=keyDir,V=viewDir,N=normal;
  vec3 H=normalize(L+V);
  float edgeLight=pow(1.-min(1.,facing),1.8)*smoothstep(-.15,.72,dot(N,normalize(mat3(viewMatrix)*miyaBack)));
  #ifdef MIYA_HAIR
   vec3 worldUp=mat3(viewMatrix)*vec3(0.,1.,0.);
   vec3 strand=worldUp-N*dot(worldUp,N);
   vec3 dPdx=dFdx(-vViewPosition),dPdy=dFdy(-vViewPosition);
   vec3 grad=cross(dPdy,N)*dFdx(miyaRest.y)+cross(N,dPdx)*dFdy(miyaRest.y);
   if(dot(grad,grad)>1.e-17)strand=normalize(grad)*sign(dot(grad,worldUp));
   strand=normalize(strand+.0001*V);
   // Offset neighbouring locks in bind space. Filter the narrow lobe at distance.
   float phase=dot(miyaRest.xz,vec2(347.,211.))+19.*miyaRest.y;
   float locks=sin(phase)*(1.-smoothstep(1.,3.,fwidth(phase)));
   float tilt=dot(strand,H)+.035*locks;
   float width2=.009+min(.06,.16*fwidth(tilt)*fwidth(tilt));
   float glint=sqrt(.009/width2)*exp(-pow(abs(tilt-.17),2.)/width2);
   float facingLight=smoothstep(-.15,.86,diffuse);
   gl_FragColor.rgb*=vec3(.83,.80,.84)*(.85+.15*facingLight);
   gl_FragColor.rgb+=miyaStyle.z*miyaKey*glint*(.052+.21*facingLight)*(.32+.68*facing);
   float second=exp(-32.*pow(abs(tilt+.24),2.));
   gl_FragColor.rgb+=miyaStyle.z*vec3(.048,.061,.082)*second*facingLight*facing;
   gl_FragColor.rgb*=1.+.038*locks;
   gl_FragColor.rgb+=miyaEdge*edgeLight*.91;
  #else
   float skinWeight=smoothstep(.04,.25,diffuseColor.r-diffuseColor.b)*smoothstep(.18,.55,diffuseColor.r);
   float falloff=1.-smoothstep(.0,.56,abs(diffuse+.12));
   vec3 scatter=vec3(.145,.044,.023)*falloff;
   float broad=pow(max(0.,dot(N,H)),20.);
   float satin=pow(max(0.,dot(N,H)),86.);
   float spec=(.092*broad+.14*satin)*smoothstep(-.05,.42,diffuse);
   #ifdef MIYA_FACE
    spec*=.36;
    #ifdef MIYA_SKIN_POS
     vec2 cheek=(vec2(abs(makeupPos.x),makeupPos.y)-vec2(.043,1.48))/vec2(.028,.018);
     float front=smoothstep(.016,.046,makeupPos.z);
     scatter+=front*exp(-dot(cheek,cheek))*vec3(.048,-.035,-.022);
     vec2 nose=(makeupPos.xy-vec2(0.,1.477))/vec2(.011,.022);
     spec+=front*exp(-dot(nose,nose))*.085*broad;
    #endif
   #elif defined(MIYA_SKIN_POS)
    // A broad warm response at elbows and knees survives the skin tint.
    float knee=1.-smoothstep(.012,.073,abs(makeupPos.y-.47));
    float elbow=1.-smoothstep(.006,.057,abs(abs(makeupPos.x)-.34));
    scatter+=vec3(.036,-.024,-.014)*(knee+elbow);
   #endif
   vec3 skinLight=gl_FragColor.rgb*mix(vec3(.83,.82,.89),vec3(1.,.986,.98),smoothstep(-.42,.85,diffuse));
   skinLight+=miyaStyle.z*(scatter*diffuseColor.rgb+spec*miyaKey);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,skinLight,skinWeight);
   gl_FragColor.rgb+=miyaEdge*edgeLight*mix(.38,.78,skinWeight);
  #endif
 }`;function Xa(t){let e=new Fe.Scene,o=new Fe.SphereGeometry(40,48,24),r=[],i=o.attributes.position;for(let a=0;a<i.count;a++){let c=Fe.MathUtils.clamp(i.getY(a)/40*.5+.5,0,1),d=.02+.17*c*c;r.push(d*.94,d*.97,d*1.04)}o.setAttribute("color",new Fe.Float32BufferAttribute(r,3)),e.add(new Fe.Mesh(o,new Fe.MeshBasicMaterial({vertexColors:!0,side:Fe.BackSide})));let n=(a,c,d,u,f,h,g)=>{let p=new Fe.Mesh(new Fe.PlaneGeometry(a,c),new Fe.MeshBasicMaterial({color:new Fe.Color(g).multiplyScalar(d),side:Fe.DoubleSide}));p.position.set(u,f,h),p.lookAt(0,0,0),e.add(p)};n(6,4,12,0,7.7,9.2,16774118),n(5,7,3,-10,4,-2.5,14477055),n(9,1.4,16,0,7,-10.5,15660031),n(24,24,.1,0,-4,0,14210252);let s=new Fe.PMREMGenerator(t),l=s.fromScene(e,.02,.1,100);return s.dispose(),e.traverse(a=>{a.geometry?.dispose(),a.material?.dispose()}),l}function qa(t,{castShadow:e=!0,neutral:o=!1}={}){let r=new WeakSet;return function(n){if(!n.isSkinnedMesh||(n.castShadow=e&&!n.geometry.attributes.innerEdge,n.receiveShadow=!0,r.has(n.material)))return;r.add(n.material);let s=n.material,l=s.onBeforeCompile.bind(s),a=s.customProgramCacheKey(),c=!!n.geometry.attributes.cosmeticRest,d=!!n.geometry.attributes.tintRest&&s.name!=="tripo_mat_01a2bc52";s.customProgramCacheKey=()=>a+"studio"+d+c+o,s.onBeforeCompile=(u,f)=>{if(l(u,f),Object.assign(u.uniforms,t),o&&(u.fragmentShader=`
     #ifndef TONE_MAPPING
      #include <tonemapping_pars_fragment>
     #endif
    `+u.fragmentShader.replace("#include <tonemapping_fragment>",`
     #ifdef TONE_MAPPING
      #include <tonemapping_fragment>
     #else
      gl_FragColor.rgb=NeutralToneMapping(max(gl_FragColor.rgb,vec3(0.)));
     #endif
    `)),s.isMeshStandardMaterial){u.fragmentShader=`uniform vec3 miyaStyle,miyaSun,miyaEdge,miyaKey,miyaSky,miyaBack;
`+u.fragmentShader.replace("#include <opaque_fragment>",`
     vec3 viewDir=normalize(vViewPosition);
     #include <opaque_fragment>
     ${Jr.replace("postCorrection();","")}
    `);return}let h=u.fragmentShader.lastIndexOf("postCorrection();");u.fragmentShader=(c?`#define MIYA_SKIN_POS
`:"")+(d?`#define MIYA_HAIR
`:"")+(s.name==="tripo_mat_01a2bc52"?`#define MIYA_FACE
`:"")+`uniform vec3 miyaStyle,miyaSun,miyaEdge,miyaKey,miyaSky,miyaBack;
`+u.fragmentShader.slice(0,h)+Jr.replace("postCorrection();",$r+`
postCorrection();`)+u.fragmentShader.slice(h+17)},s.needsUpdate=!0}}var Jr=`
 vec3 keyDir=normalize(mat3(viewMatrix)*miyaSun);
 float facing=abs(dot(normal,viewDir));
 float diffuse=dot(normal,keyDir);
 float miyaRim=pow(1.-min(1.,facing),2.)*(.2+.8*max(0.,-diffuse));
 if(miyaStyle.x>.5){
  float softness=max(.012,fwidth(diffuse)*.65);
  float lit=smoothstep(.12-softness,.12+softness,diffuse);
  float high=smoothstep(.70-softness,.70+softness,diffuse);
  vec3 shade=mix(vec3(.57,.44,.57),vec3(.98,.96,.98),lit)+high*.11;
  #ifdef MIYA_FACE
   shade=mix(shade,vec3(.99,.96,.98),.53*smoothstep(.35,.85,facing));
  #endif
  vec3 lightColor=mix(miyaSky,miyaKey,.42+.28*lit);
  gl_FragColor.rgb=diffuseColor.rgb*shade*lightColor*miyaStyle.z;
 }
 gl_FragColor.rgb+=miyaEdge*miyaRim*(miyaStyle.x>.5?.42:.085);
 postCorrection();
 if(miyaStyle.x>.5){
  vec3 rgb=gl_FragColor.rgb;
  float gray=dot(rgb,vec3(.299,.587,.114));
  rgb=mix(vec3(gray),rgb,1.18);
  float ink=1.-smoothstep(.035+.14*miyaStyle.y,.11+.2*miyaStyle.y,facing);
  gl_FragColor.rgb=mix(rgb,vec3(.115,.069,.145),ink*miyaStyle.y);
 }
`;import{AnimationClip as Za,Bone as Ka,Box3 as $a,BufferAttribute as Si,BufferGeometry as Ja,ClampToEdgeWrapping as el,Color as $t,ColorManagement as tn,DirectionalLight as tl,DoubleSide as ol,FileLoader as un,FrontSide as il,Group as Li,ImageBitmapLoader as rl,InstancedMesh as nl,InterleavedBuffer as sl,InterleavedBufferAttribute as al,Interpolant as ll,InterpolateDiscrete as cl,InterpolateLinear as fn,Line as dl,LineBasicMaterial as ul,LineLoop as fl,LineSegments as hl,LinearFilter as ki,LinearMipmapLinearFilter as hn,LinearMipmapNearestFilter as pl,LinearSRGBColorSpace as Et,Loader as ml,LoaderUtils as Eo,Material as Ri,MathUtils as gl,Matrix4 as Qo,Mesh as yl,MeshBasicMaterial as Co,MeshPhysicalMaterial as xt,MeshStandardMaterial as pn,MirroredRepeatWrapping as bl,NearestFilter as mn,NearestMipmapLinearFilter as xl,NearestMipmapNearestFilter as vl,NumberKeyframeTrack as on,Object3D as gn,OrthographicCamera as Ml,PerspectiveCamera as wl,PointLight as Tl,Points as _l,PointsMaterial as Al,PropertyBinding as Sl,Quaternion as yn,QuaternionKeyframeTrack as rn,RepeatWrapping as Ii,Skeleton as Ll,SkinnedMesh as Rl,Sphere as Pl,SpotLight as Cl,Texture as nn,TextureLoader as El,TriangleFanDrawMode as kl,TriangleStripDrawMode as Il,Vector2 as bn,Vector3 as lo,VectorKeyframeTrack as sn,SRGBColorSpace as ko,InstancedBufferAttribute as Vl}from"../island/three.module.min.js";import{BufferAttribute as Bd,BufferGeometry as Dd,Float32BufferAttribute as Fd,InstancedBufferAttribute as zd,InterleavedBuffer as Hd,InterleavedBufferAttribute as Wd,TriangleFanDrawMode as en,TriangleStripDrawMode as Ya,TrianglesDrawMode as Qa,Vector3 as jd}from"../island/three.module.min.js";function Ai(t,e){if(e===Qa)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),t;if(e===en||e===Ya){let o=t.getIndex();if(o===null){let s=[],l=t.getAttribute("position");if(l!==void 0){for(let a=0;a<l.count;a++)s.push(a);t.setIndex(s),o=t.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),t}let r=o.count-2,i=[];if(e===en)for(let s=1;s<=r;s++)i.push(o.getX(0)),i.push(o.getX(s)),i.push(o.getX(s+1));else for(let s=0;s<r;s++)s%2===0?(i.push(o.getX(s)),i.push(o.getX(s+1)),i.push(o.getX(s+2))):(i.push(o.getX(s+2)),i.push(o.getX(s+1)),i.push(o.getX(s)));i.length/3!==r&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.");let n=t.clone();return n.setIndex(i),n.clearGroups(),n}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",e),t}var Zo=class extends ml{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(o){return new Oi(o)}),this.register(function(o){return new Bi(o)}),this.register(function(o){return new qi(o)}),this.register(function(o){return new Yi(o)}),this.register(function(o){return new Qi(o)}),this.register(function(o){return new Fi(o)}),this.register(function(o){return new zi(o)}),this.register(function(o){return new Hi(o)}),this.register(function(o){return new Wi(o)}),this.register(function(o){return new Ni(o)}),this.register(function(o){return new ji(o)}),this.register(function(o){return new Di(o)}),this.register(function(o){return new Xi(o)}),this.register(function(o){return new Gi(o)}),this.register(function(o){return new Vi(o)}),this.register(function(o){return new Zi(o)}),this.register(function(o){return new Ki(o)})}load(e,o,r,i){let n=this,s;if(this.resourcePath!=="")s=this.resourcePath;else if(this.path!==""){let c=Eo.extractUrlBase(e);s=Eo.resolveURL(c,this.path)}else s=Eo.extractUrlBase(e);this.manager.itemStart(e);let l=function(c){i?i(c):console.error(c),n.manager.itemError(e),n.manager.itemEnd(e)},a=new un(this.manager);a.setPath(this.path),a.setResponseType("arraybuffer"),a.setRequestHeader(this.requestHeader),a.setWithCredentials(this.withCredentials),a.load(e,function(c){try{n.parse(c,s,function(d){o(d),n.manager.itemEnd(e)},l)}catch(d){l(d)}},r,l)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,o,r,i){let n,s={},l={},a=new TextDecoder;if(typeof e=="string")n=JSON.parse(e);else if(e instanceof ArrayBuffer)if(a.decode(new Uint8Array(e,0,4))===xn){try{s[Ae.KHR_BINARY_GLTF]=new $i(e)}catch(u){i&&i(u);return}n=JSON.parse(s[Ae.KHR_BINARY_GLTF].content)}else n=JSON.parse(a.decode(e));else n=e;if(n.asset===void 0||n.asset.version[0]<2){i&&i(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}let c=new nr(n,{path:o||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});c.fileLoader.setRequestHeader(this.requestHeader);for(let d=0;d<this.pluginCallbacks.length;d++){let u=this.pluginCallbacks[d](c);u.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),l[u.name]=u,s[u.name]=!0}if(n.extensionsUsed)for(let d=0;d<n.extensionsUsed.length;++d){let u=n.extensionsUsed[d],f=n.extensionsRequired||[];switch(u){case Ae.KHR_MATERIALS_UNLIT:s[u]=new Ui;break;case Ae.KHR_DRACO_MESH_COMPRESSION:s[u]=new Ji(n,this.dracoLoader);break;case Ae.KHR_TEXTURE_TRANSFORM:s[u]=new er;break;case Ae.KHR_MESH_QUANTIZATION:s[u]=new tr;break;default:f.indexOf(u)>=0&&l[u]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+u+'".')}}c.setExtensions(s),c.setPlugins(l),c.parse(r,i)}parseAsync(e,o){let r=this;return new Promise(function(i,n){r.parse(e,o,i,n)})}};function Ul(){let t={};return{get:function(e){return t[e]},add:function(e,o){t[e]=o},remove:function(e){delete t[e]},removeAll:function(){t={}}}}var Ae={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"},Vi=class{constructor(e){this.parser=e,this.name=Ae.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,o=this.parser.json.nodes||[];for(let r=0,i=o.length;r<i;r++){let n=o[r];n.extensions&&n.extensions[this.name]&&n.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,n.extensions[this.name].light)}}_loadLight(e){let o=this.parser,r="light:"+e,i=o.cache.get(r);if(i)return i;let n=o.json,a=((n.extensions&&n.extensions[this.name]||{}).lights||[])[e],c,d=new $t(16777215);a.color!==void 0&&d.setRGB(a.color[0],a.color[1],a.color[2],Et);let u=a.range!==void 0?a.range:0;switch(a.type){case"directional":c=new tl(d),c.target.position.set(0,0,-1),c.add(c.target);break;case"point":c=new Tl(d),c.distance=u;break;case"spot":c=new Cl(d),c.distance=u,a.spot=a.spot||{},a.spot.innerConeAngle=a.spot.innerConeAngle!==void 0?a.spot.innerConeAngle:0,a.spot.outerConeAngle=a.spot.outerConeAngle!==void 0?a.spot.outerConeAngle:Math.PI/4,c.angle=a.spot.outerConeAngle,c.penumbra=1-a.spot.innerConeAngle/a.spot.outerConeAngle,c.target.position.set(0,0,-1),c.add(c.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+a.type)}return c.position.set(0,0,0),c.decay=2,Ct(c,a),a.intensity!==void 0&&(c.intensity=a.intensity),c.name=o.createUniqueName(a.name||"light_"+e),i=Promise.resolve(c),o.cache.add(r,i),i}getDependency(e,o){if(e==="light")return this._loadLight(o)}createNodeAttachment(e){let o=this,r=this.parser,n=r.json.nodes[e],l=(n.extensions&&n.extensions[this.name]||{}).light;return l===void 0?null:this._loadLight(l).then(function(a){return r._getNodeRef(o.cache,l,a)})}},Ui=class{constructor(){this.name=Ae.KHR_MATERIALS_UNLIT}getMaterialType(){return Co}extendParams(e,o,r){let i=[];e.color=new $t(1,1,1),e.opacity=1;let n=o.pbrMetallicRoughness;if(n){if(Array.isArray(n.baseColorFactor)){let s=n.baseColorFactor;e.color.setRGB(s[0],s[1],s[2],Et),e.opacity=s[3]}n.baseColorTexture!==void 0&&i.push(r.assignTexture(e,"map",n.baseColorTexture,ko))}return Promise.all(i)}},Ni=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,o){let i=this.parser.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=i.extensions[this.name].emissiveStrength;return n!==void 0&&(o.emissiveIntensity=n),Promise.resolve()}},Oi=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];if(s.clearcoatFactor!==void 0&&(o.clearcoat=s.clearcoatFactor),s.clearcoatTexture!==void 0&&n.push(r.assignTexture(o,"clearcoatMap",s.clearcoatTexture)),s.clearcoatRoughnessFactor!==void 0&&(o.clearcoatRoughness=s.clearcoatRoughnessFactor),s.clearcoatRoughnessTexture!==void 0&&n.push(r.assignTexture(o,"clearcoatRoughnessMap",s.clearcoatRoughnessTexture)),s.clearcoatNormalTexture!==void 0&&(n.push(r.assignTexture(o,"clearcoatNormalMap",s.clearcoatNormalTexture)),s.clearcoatNormalTexture.scale!==void 0)){let l=s.clearcoatNormalTexture.scale;o.clearcoatNormalScale=new bn(l,l)}return Promise.all(n)}},Bi=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_DISPERSION}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let i=this.parser.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=i.extensions[this.name];return o.dispersion=n.dispersion!==void 0?n.dispersion:0,Promise.resolve()}},Di=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return s.iridescenceFactor!==void 0&&(o.iridescence=s.iridescenceFactor),s.iridescenceTexture!==void 0&&n.push(r.assignTexture(o,"iridescenceMap",s.iridescenceTexture)),s.iridescenceIor!==void 0&&(o.iridescenceIOR=s.iridescenceIor),o.iridescenceThicknessRange===void 0&&(o.iridescenceThicknessRange=[100,400]),s.iridescenceThicknessMinimum!==void 0&&(o.iridescenceThicknessRange[0]=s.iridescenceThicknessMinimum),s.iridescenceThicknessMaximum!==void 0&&(o.iridescenceThicknessRange[1]=s.iridescenceThicknessMaximum),s.iridescenceThicknessTexture!==void 0&&n.push(r.assignTexture(o,"iridescenceThicknessMap",s.iridescenceThicknessTexture)),Promise.all(n)}},Fi=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_SHEEN}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[];o.sheenColor=new $t(0,0,0),o.sheenRoughness=0,o.sheen=1;let s=i.extensions[this.name];if(s.sheenColorFactor!==void 0){let l=s.sheenColorFactor;o.sheenColor.setRGB(l[0],l[1],l[2],Et)}return s.sheenRoughnessFactor!==void 0&&(o.sheenRoughness=s.sheenRoughnessFactor),s.sheenColorTexture!==void 0&&n.push(r.assignTexture(o,"sheenColorMap",s.sheenColorTexture,ko)),s.sheenRoughnessTexture!==void 0&&n.push(r.assignTexture(o,"sheenRoughnessMap",s.sheenRoughnessTexture)),Promise.all(n)}},zi=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return s.transmissionFactor!==void 0&&(o.transmission=s.transmissionFactor),s.transmissionTexture!==void 0&&n.push(r.assignTexture(o,"transmissionMap",s.transmissionTexture)),Promise.all(n)}},Hi=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_VOLUME}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];o.thickness=s.thicknessFactor!==void 0?s.thicknessFactor:0,s.thicknessTexture!==void 0&&n.push(r.assignTexture(o,"thicknessMap",s.thicknessTexture)),o.attenuationDistance=s.attenuationDistance||1/0;let l=s.attenuationColor||[1,1,1];return o.attenuationColor=new $t().setRGB(l[0],l[1],l[2],Et),Promise.all(n)}},Wi=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_IOR}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let i=this.parser.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=i.extensions[this.name];return o.ior=n.ior!==void 0?n.ior:1.5,Promise.resolve()}},ji=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_SPECULAR}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];o.specularIntensity=s.specularFactor!==void 0?s.specularFactor:1,s.specularTexture!==void 0&&n.push(r.assignTexture(o,"specularIntensityMap",s.specularTexture));let l=s.specularColorFactor||[1,1,1];return o.specularColor=new $t().setRGB(l[0],l[1],l[2],Et),s.specularColorTexture!==void 0&&n.push(r.assignTexture(o,"specularColorMap",s.specularColorTexture,ko)),Promise.all(n)}},Gi=class{constructor(e){this.parser=e,this.name=Ae.EXT_MATERIALS_BUMP}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return o.bumpScale=s.bumpFactor!==void 0?s.bumpFactor:1,s.bumpTexture!==void 0&&n.push(r.assignTexture(o,"bumpMap",s.bumpTexture)),Promise.all(n)}},Xi=class{constructor(e){this.parser=e,this.name=Ae.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:xt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return s.anisotropyStrength!==void 0&&(o.anisotropy=s.anisotropyStrength),s.anisotropyRotation!==void 0&&(o.anisotropyRotation=s.anisotropyRotation),s.anisotropyTexture!==void 0&&n.push(r.assignTexture(o,"anisotropyMap",s.anisotropyTexture)),Promise.all(n)}},qi=class{constructor(e){this.parser=e,this.name=Ae.KHR_TEXTURE_BASISU}loadTexture(e){let o=this.parser,r=o.json,i=r.textures[e];if(!i.extensions||!i.extensions[this.name])return null;let n=i.extensions[this.name],s=o.options.ktx2Loader;if(!s){if(r.extensionsRequired&&r.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return o.loadTextureImage(e,n.source,s)}},Yi=class{constructor(e){this.parser=e,this.name=Ae.EXT_TEXTURE_WEBP,this.isSupported=null}loadTexture(e){let o=this.name,r=this.parser,i=r.json,n=i.textures[e];if(!n.extensions||!n.extensions[o])return null;let s=n.extensions[o],l=i.images[s.source],a=r.textureLoader;if(l.uri){let c=r.options.manager.getHandler(l.uri);c!==null&&(a=c)}return this.detectSupport().then(function(c){if(c)return r.loadTextureImage(e,s.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(o)>=0)throw new Error("THREE.GLTFLoader: WebP required by asset but unsupported.");return r.loadTexture(e)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(e){let o=new Image;o.src="data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",o.onload=o.onerror=function(){e(o.height===1)}})),this.isSupported}},Qi=class{constructor(e){this.parser=e,this.name=Ae.EXT_TEXTURE_AVIF,this.isSupported=null}loadTexture(e){let o=this.name,r=this.parser,i=r.json,n=i.textures[e];if(!n.extensions||!n.extensions[o])return null;let s=n.extensions[o],l=i.images[s.source],a=r.textureLoader;if(l.uri){let c=r.options.manager.getHandler(l.uri);c!==null&&(a=c)}return this.detectSupport().then(function(c){if(c)return r.loadTextureImage(e,s.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(o)>=0)throw new Error("THREE.GLTFLoader: AVIF required by asset but unsupported.");return r.loadTexture(e)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(e){let o=new Image;o.src="data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAABcAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=",o.onload=o.onerror=function(){e(o.height===1)}})),this.isSupported}},Zi=class{constructor(e){this.name=Ae.EXT_MESHOPT_COMPRESSION,this.parser=e}loadBufferView(e){let o=this.parser.json,r=o.bufferViews[e];if(r.extensions&&r.extensions[this.name]){let i=r.extensions[this.name],n=this.parser.getDependency("buffer",i.buffer),s=this.parser.options.meshoptDecoder;if(!s||!s.supported){if(o.extensionsRequired&&o.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return n.then(function(l){let a=i.byteOffset||0,c=i.byteLength||0,d=i.count,u=i.byteStride,f=new Uint8Array(l,a,c);return s.decodeGltfBufferAsync?s.decodeGltfBufferAsync(d,u,f,i.mode,i.filter).then(function(h){return h.buffer}):s.ready.then(function(){let h=new ArrayBuffer(d*u);return s.decodeGltfBuffer(new Uint8Array(h),d,u,f,i.mode,i.filter),h})})}else return null}},Ki=class{constructor(e){this.name=Ae.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let o=this.parser.json,r=o.nodes[e];if(!r.extensions||!r.extensions[this.name]||r.mesh===void 0)return null;let i=o.meshes[r.mesh];for(let c of i.primitives)if(c.mode!==ct.TRIANGLES&&c.mode!==ct.TRIANGLE_STRIP&&c.mode!==ct.TRIANGLE_FAN&&c.mode!==void 0)return null;let s=r.extensions[this.name].attributes,l=[],a={};for(let c in s)l.push(this.parser.getDependency("accessor",s[c]).then(d=>(a[c]=d,a[c])));return l.length<1?null:(l.push(this.parser.createNodeMesh(e)),Promise.all(l).then(c=>{let d=c.pop(),u=d.isGroup?d.children:[d],f=c[0].count,h=[];for(let g of u){let p=new Qo,m=new lo,b=new yn,M=new lo(1,1,1),v=new nl(g.geometry,g.material,f);for(let x=0;x<f;x++)a.TRANSLATION&&m.fromBufferAttribute(a.TRANSLATION,x),a.ROTATION&&b.fromBufferAttribute(a.ROTATION,x),a.SCALE&&M.fromBufferAttribute(a.SCALE,x),v.setMatrixAt(x,p.compose(m,b,M));for(let x in a)if(x==="_COLOR_0"){let y=a[x];v.instanceColor=new Vl(y.array,y.itemSize,y.normalized)}else x!=="TRANSLATION"&&x!=="ROTATION"&&x!=="SCALE"&&g.geometry.setAttribute(x,a[x]);gn.prototype.copy.call(v,g),this.parser.assignFinalMaterial(v),h.push(v)}return d.isGroup?(d.clear(),d.add(...h),d):h[0]}))}},xn="glTF",Po=12,an={JSON:1313821514,BIN:5130562},$i=class{constructor(e){this.name=Ae.KHR_BINARY_GLTF,this.content=null,this.body=null;let o=new DataView(e,0,Po),r=new TextDecoder;if(this.header={magic:r.decode(new Uint8Array(e.slice(0,4))),version:o.getUint32(4,!0),length:o.getUint32(8,!0)},this.header.magic!==xn)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");let i=this.header.length-Po,n=new DataView(e,Po),s=0;for(;s<i;){let l=n.getUint32(s,!0);s+=4;let a=n.getUint32(s,!0);if(s+=4,a===an.JSON){let c=new Uint8Array(e,Po+s,l);this.content=r.decode(c)}else if(a===an.BIN){let c=Po+s;this.body=e.slice(c,c+l)}s+=l}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}},Ji=class{constructor(e,o){if(!o)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=Ae.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=o,this.dracoLoader.preload()}decodePrimitive(e,o){let r=this.json,i=this.dracoLoader,n=e.extensions[this.name].bufferView,s=e.extensions[this.name].attributes,l={},a={},c={};for(let d in s){let u=ir[d]||d.toLowerCase();l[u]=s[d]}for(let d in e.attributes){let u=ir[d]||d.toLowerCase();if(s[d]!==void 0){let f=r.accessors[e.attributes[d]],h=co[f.componentType];c[u]=h.name,a[u]=f.normalized===!0}}return o.getDependency("bufferView",n).then(function(d){return new Promise(function(u,f){i.decodeDracoFile(d,function(h){for(let g in h.attributes){let p=h.attributes[g],m=a[g];m!==void 0&&(p.normalized=m)}u(h)},l,c,Et,f)})})}},er=class{constructor(){this.name=Ae.KHR_TEXTURE_TRANSFORM}extendTexture(e,o){return(o.texCoord===void 0||o.texCoord===e.channel)&&o.offset===void 0&&o.rotation===void 0&&o.scale===void 0||(e=e.clone(),o.texCoord!==void 0&&(e.channel=o.texCoord),o.offset!==void 0&&e.offset.fromArray(o.offset),o.rotation!==void 0&&(e.rotation=o.rotation),o.scale!==void 0&&e.repeat.fromArray(o.scale),e.needsUpdate=!0),e}},tr=class{constructor(){this.name=Ae.KHR_MESH_QUANTIZATION}},Ko=class extends ll{constructor(e,o,r,i){super(e,o,r,i)}copySampleValue_(e){let o=this.resultBuffer,r=this.sampleValues,i=this.valueSize,n=e*i*3+i;for(let s=0;s!==i;s++)o[s]=r[n+s];return o}interpolate_(e,o,r,i){let n=this.resultBuffer,s=this.sampleValues,l=this.valueSize,a=l*2,c=l*3,d=i-o,u=(r-o)/d,f=u*u,h=f*u,g=e*c,p=g-c,m=-2*h+3*f,b=h-f,M=1-m,v=b-f+u;for(let x=0;x!==l;x++){let y=s[p+x+l],w=s[p+x+a]*d,R=s[g+x+l],P=s[g+x]*d;n[x]=M*y+v*w+m*R+b*P}return n}},Nl=new yn,or=class extends Ko{interpolate_(e,o,r,i){let n=super.interpolate_(e,o,r,i);return Nl.fromArray(n).normalize().toArray(n),n}},ct={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},co={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},ln={9728:mn,9729:ki,9984:vl,9985:pl,9986:xl,9987:hn},cn={33071:el,33648:bl,10497:Ii},Pi={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},ir={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},Bt={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},Ol={CUBICSPLINE:void 0,LINEAR:fn,STEP:cl},Ci={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function Bl(t){return t.DefaultMaterial===void 0&&(t.DefaultMaterial=new pn({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:il})),t.DefaultMaterial}function Kt(t,e,o){for(let r in o.extensions)t[r]===void 0&&(e.userData.gltfExtensions=e.userData.gltfExtensions||{},e.userData.gltfExtensions[r]=o.extensions[r])}function Ct(t,e){e.extras!==void 0&&(typeof e.extras=="object"?Object.assign(t.userData,e.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+e.extras))}function Dl(t,e,o){let r=!1,i=!1,n=!1;for(let c=0,d=e.length;c<d;c++){let u=e[c];if(u.POSITION!==void 0&&(r=!0),u.NORMAL!==void 0&&(i=!0),u.COLOR_0!==void 0&&(n=!0),r&&i&&n)break}if(!r&&!i&&!n)return Promise.resolve(t);let s=[],l=[],a=[];for(let c=0,d=e.length;c<d;c++){let u=e[c];if(r){let f=u.POSITION!==void 0?o.getDependency("accessor",u.POSITION):t.attributes.position;s.push(f)}if(i){let f=u.NORMAL!==void 0?o.getDependency("accessor",u.NORMAL):t.attributes.normal;l.push(f)}if(n){let f=u.COLOR_0!==void 0?o.getDependency("accessor",u.COLOR_0):t.attributes.color;a.push(f)}}return Promise.all([Promise.all(s),Promise.all(l),Promise.all(a)]).then(function(c){let d=c[0],u=c[1],f=c[2];return r&&(t.morphAttributes.position=d),i&&(t.morphAttributes.normal=u),n&&(t.morphAttributes.color=f),t.morphTargetsRelative=!0,t})}function Fl(t,e){if(t.updateMorphTargets(),e.weights!==void 0)for(let o=0,r=e.weights.length;o<r;o++)t.morphTargetInfluences[o]=e.weights[o];if(e.extras&&Array.isArray(e.extras.targetNames)){let o=e.extras.targetNames;if(t.morphTargetInfluences.length===o.length){t.morphTargetDictionary={};for(let r=0,i=o.length;r<i;r++)t.morphTargetDictionary[o[r]]=r}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function zl(t){let e,o=t.extensions&&t.extensions[Ae.KHR_DRACO_MESH_COMPRESSION];if(o?e="draco:"+o.bufferView+":"+o.indices+":"+Ei(o.attributes):e=t.indices+":"+Ei(t.attributes)+":"+t.mode,t.targets!==void 0)for(let r=0,i=t.targets.length;r<i;r++)e+=":"+Ei(t.targets[r]);return e}function Ei(t){let e="",o=Object.keys(t).sort();for(let r=0,i=o.length;r<i;r++)e+=o[r]+":"+t[o[r]]+";";return e}function rr(t){switch(t){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function Hl(t){return t.search(/\.jpe?g($|\?)/i)>0||t.search(/^data\:image\/jpeg/)===0?"image/jpeg":t.search(/\.webp($|\?)/i)>0||t.search(/^data\:image\/webp/)===0?"image/webp":t.search(/\.ktx2($|\?)/i)>0||t.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}var Wl=new Qo,nr=class{constructor(e={},o={}){this.json=e,this.extensions={},this.plugins={},this.options=o,this.cache=new Ul,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let r=!1,i=-1,n=!1,s=-1;if(typeof navigator<"u"){let l=navigator.userAgent;r=/^((?!chrome|android).)*safari/i.test(l)===!0;let a=l.match(/Version\/(\d+)/);i=r&&a?parseInt(a[1],10):-1,n=l.indexOf("Firefox")>-1,s=n?l.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||r&&i<17||n&&s<98?this.textureLoader=new El(this.options.manager):this.textureLoader=new rl(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new un(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,o){let r=this,i=this.json,n=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(s){return s._markDefs&&s._markDefs()}),Promise.all(this._invokeAll(function(s){return s.beforeRoot&&s.beforeRoot()})).then(function(){return Promise.all([r.getDependencies("scene"),r.getDependencies("animation"),r.getDependencies("camera")])}).then(function(s){let l={scene:s[0][i.scene||0],scenes:s[0],animations:s[1],cameras:s[2],asset:i.asset,parser:r,userData:{}};return Kt(n,l,i),Ct(l,i),Promise.all(r._invokeAll(function(a){return a.afterRoot&&a.afterRoot(l)})).then(function(){for(let a of l.scenes)a.updateMatrixWorld();e(l)})}).catch(o)}_markDefs(){let e=this.json.nodes||[],o=this.json.skins||[],r=this.json.meshes||[];for(let i=0,n=o.length;i<n;i++){let s=o[i].joints;for(let l=0,a=s.length;l<a;l++)e[s[l]].isBone=!0}for(let i=0,n=e.length;i<n;i++){let s=e[i];s.mesh!==void 0&&(this._addNodeRef(this.meshCache,s.mesh),s.skin!==void 0&&(r[s.mesh].isSkinnedMesh=!0)),s.camera!==void 0&&this._addNodeRef(this.cameraCache,s.camera)}}_addNodeRef(e,o){o!==void 0&&(e.refs[o]===void 0&&(e.refs[o]=e.uses[o]=0),e.refs[o]++)}_getNodeRef(e,o,r){if(e.refs[o]<=1)return r;let i=r.clone(),n=(s,l)=>{let a=this.associations.get(s);a!=null&&this.associations.set(l,a);for(let[c,d]of s.children.entries())n(d,l.children[c])};return n(r,i),i.name+="_instance_"+e.uses[o]++,i}_invokeOne(e){let o=Object.values(this.plugins);o.push(this);for(let r=0;r<o.length;r++){let i=e(o[r]);if(i)return i}return null}_invokeAll(e){let o=Object.values(this.plugins);o.unshift(this);let r=[];for(let i=0;i<o.length;i++){let n=e(o[i]);n&&r.push(n)}return r}getDependency(e,o){let r=e+":"+o,i=this.cache.get(r);if(!i){switch(e){case"scene":i=this.loadScene(o);break;case"node":i=this._invokeOne(function(n){return n.loadNode&&n.loadNode(o)});break;case"mesh":i=this._invokeOne(function(n){return n.loadMesh&&n.loadMesh(o)});break;case"accessor":i=this.loadAccessor(o);break;case"bufferView":i=this._invokeOne(function(n){return n.loadBufferView&&n.loadBufferView(o)});break;case"buffer":i=this.loadBuffer(o);break;case"material":i=this._invokeOne(function(n){return n.loadMaterial&&n.loadMaterial(o)});break;case"texture":i=this._invokeOne(function(n){return n.loadTexture&&n.loadTexture(o)});break;case"skin":i=this.loadSkin(o);break;case"animation":i=this._invokeOne(function(n){return n.loadAnimation&&n.loadAnimation(o)});break;case"camera":i=this.loadCamera(o);break;default:if(i=this._invokeOne(function(n){return n!=this&&n.getDependency&&n.getDependency(e,o)}),!i)throw new Error("Unknown type: "+e);break}this.cache.add(r,i)}return i}getDependencies(e){let o=this.cache.get(e);if(!o){let r=this,i=this.json[e+(e==="mesh"?"es":"s")]||[];o=Promise.all(i.map(function(n,s){return r.getDependency(e,s)})),this.cache.add(e,o)}return o}loadBuffer(e){let o=this.json.buffers[e],r=this.fileLoader;if(o.type&&o.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+o.type+" buffer type is not supported.");if(o.uri===void 0&&e===0)return Promise.resolve(this.extensions[Ae.KHR_BINARY_GLTF].body);let i=this.options;return new Promise(function(n,s){r.load(Eo.resolveURL(o.uri,i.path),n,void 0,function(){s(new Error('THREE.GLTFLoader: Failed to load buffer "'+o.uri+'".'))})})}loadBufferView(e){let o=this.json.bufferViews[e];return this.getDependency("buffer",o.buffer).then(function(r){let i=o.byteLength||0,n=o.byteOffset||0;return r.slice(n,n+i)})}loadAccessor(e){let o=this,r=this.json,i=this.json.accessors[e];if(i.bufferView===void 0&&i.sparse===void 0){let s=Pi[i.type],l=co[i.componentType],a=i.normalized===!0,c=new l(i.count*s);return Promise.resolve(new Si(c,s,a))}let n=[];return i.bufferView!==void 0?n.push(this.getDependency("bufferView",i.bufferView)):n.push(null),i.sparse!==void 0&&(n.push(this.getDependency("bufferView",i.sparse.indices.bufferView)),n.push(this.getDependency("bufferView",i.sparse.values.bufferView))),Promise.all(n).then(function(s){let l=s[0],a=Pi[i.type],c=co[i.componentType],d=c.BYTES_PER_ELEMENT,u=d*a,f=i.byteOffset||0,h=i.bufferView!==void 0?r.bufferViews[i.bufferView].byteStride:void 0,g=i.normalized===!0,p,m;if(h&&h!==u){let b=Math.floor(f/h),M="InterleavedBuffer:"+i.bufferView+":"+i.componentType+":"+b+":"+i.count,v=o.cache.get(M);v||(p=new c(l,b*h,i.count*h/d),v=new sl(p,h/d),o.cache.add(M,v)),m=new al(v,a,f%h/d,g)}else l===null?p=new c(i.count*a):p=new c(l,f,i.count*a),m=new Si(p,a,g);if(i.sparse!==void 0){let b=Pi.SCALAR,M=co[i.sparse.indices.componentType],v=i.sparse.indices.byteOffset||0,x=i.sparse.values.byteOffset||0,y=new M(s[1],v,i.sparse.count*b),w=new c(s[2],x,i.sparse.count*a);l!==null&&(m=new Si(m.array.slice(),m.itemSize,m.normalized)),m.normalized=!1;for(let R=0,P=y.length;R<P;R++){let C=y[R];if(m.setX(C,w[R*a]),a>=2&&m.setY(C,w[R*a+1]),a>=3&&m.setZ(C,w[R*a+2]),a>=4&&m.setW(C,w[R*a+3]),a>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}m.normalized=g}return m})}loadTexture(e){let o=this.json,r=this.options,n=o.textures[e].source,s=o.images[n],l=this.textureLoader;if(s.uri){let a=r.manager.getHandler(s.uri);a!==null&&(l=a)}return this.loadTextureImage(e,n,l)}loadTextureImage(e,o,r){let i=this,n=this.json,s=n.textures[e],l=n.images[o],a=(l.uri||l.bufferView)+":"+s.sampler;if(this.textureCache[a])return this.textureCache[a];let c=this.loadImageSource(o,r).then(function(d){d.flipY=!1,d.name=s.name||l.name||"",d.name===""&&typeof l.uri=="string"&&l.uri.startsWith("data:image/")===!1&&(d.name=l.uri);let f=(n.samplers||{})[s.sampler]||{};return d.magFilter=ln[f.magFilter]||ki,d.minFilter=ln[f.minFilter]||hn,d.wrapS=cn[f.wrapS]||Ii,d.wrapT=cn[f.wrapT]||Ii,d.generateMipmaps=!d.isCompressedTexture&&d.minFilter!==mn&&d.minFilter!==ki,i.associations.set(d,{textures:e}),d}).catch(function(){return null});return this.textureCache[a]=c,c}loadImageSource(e,o){let r=this,i=this.json,n=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(u=>u.clone());let s=i.images[e],l=self.URL||self.webkitURL,a=s.uri||"",c=!1;if(s.bufferView!==void 0)a=r.getDependency("bufferView",s.bufferView).then(function(u){c=!0;let f=new Blob([u],{type:s.mimeType});return a=l.createObjectURL(f),a});else if(s.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+e+" is missing URI and bufferView");let d=Promise.resolve(a).then(function(u){return new Promise(function(f,h){let g=f;o.isImageBitmapLoader===!0&&(g=function(p){let m=new nn(p);m.needsUpdate=!0,f(m)}),o.load(Eo.resolveURL(u,n.path),g,void 0,h)})}).then(function(u){return c===!0&&l.revokeObjectURL(a),Ct(u,s),u.userData.mimeType=s.mimeType||Hl(s.uri),u}).catch(function(u){throw console.error("THREE.GLTFLoader: Couldn't load texture",a),u});return this.sourceCache[e]=d,d}assignTexture(e,o,r,i){let n=this;return this.getDependency("texture",r.index).then(function(s){if(!s)return null;if(r.texCoord!==void 0&&r.texCoord>0&&(s=s.clone(),s.channel=r.texCoord),n.extensions[Ae.KHR_TEXTURE_TRANSFORM]){let l=r.extensions!==void 0?r.extensions[Ae.KHR_TEXTURE_TRANSFORM]:void 0;if(l){let a=n.associations.get(s);s=n.extensions[Ae.KHR_TEXTURE_TRANSFORM].extendTexture(s,l),n.associations.set(s,a)}}return i!==void 0&&(s.colorSpace=i),e[o]=s,s})}assignFinalMaterial(e){let o=e.geometry,r=e.material,i=o.attributes.tangent===void 0,n=o.attributes.color!==void 0,s=o.attributes.normal===void 0;if(e.isPoints){let l="PointsMaterial:"+r.uuid,a=this.cache.get(l);a||(a=new Al,Ri.prototype.copy.call(a,r),a.color.copy(r.color),a.map=r.map,a.sizeAttenuation=!1,this.cache.add(l,a)),r=a}else if(e.isLine){let l="LineBasicMaterial:"+r.uuid,a=this.cache.get(l);a||(a=new ul,Ri.prototype.copy.call(a,r),a.color.copy(r.color),a.map=r.map,this.cache.add(l,a)),r=a}if(i||n||s){let l="ClonedMaterial:"+r.uuid+":";i&&(l+="derivative-tangents:"),n&&(l+="vertex-colors:"),s&&(l+="flat-shading:");let a=this.cache.get(l);a||(a=r.clone(),n&&(a.vertexColors=!0),s&&(a.flatShading=!0),i&&(a.normalScale&&(a.normalScale.y*=-1),a.clearcoatNormalScale&&(a.clearcoatNormalScale.y*=-1)),this.cache.add(l,a),this.associations.set(a,this.associations.get(r))),r=a}e.material=r}getMaterialType(){return pn}loadMaterial(e){let o=this,r=this.json,i=this.extensions,n=r.materials[e],s,l={},a=n.extensions||{},c=[];if(a[Ae.KHR_MATERIALS_UNLIT]){let u=i[Ae.KHR_MATERIALS_UNLIT];s=u.getMaterialType(),c.push(u.extendParams(l,n,o))}else{let u=n.pbrMetallicRoughness||{};if(l.color=new $t(1,1,1),l.opacity=1,Array.isArray(u.baseColorFactor)){let f=u.baseColorFactor;l.color.setRGB(f[0],f[1],f[2],Et),l.opacity=f[3]}u.baseColorTexture!==void 0&&c.push(o.assignTexture(l,"map",u.baseColorTexture,ko)),l.metalness=u.metallicFactor!==void 0?u.metallicFactor:1,l.roughness=u.roughnessFactor!==void 0?u.roughnessFactor:1,u.metallicRoughnessTexture!==void 0&&(c.push(o.assignTexture(l,"metalnessMap",u.metallicRoughnessTexture)),c.push(o.assignTexture(l,"roughnessMap",u.metallicRoughnessTexture))),s=this._invokeOne(function(f){return f.getMaterialType&&f.getMaterialType(e)}),c.push(Promise.all(this._invokeAll(function(f){return f.extendMaterialParams&&f.extendMaterialParams(e,l)})))}n.doubleSided===!0&&(l.side=ol);let d=n.alphaMode||Ci.OPAQUE;if(d===Ci.BLEND?(l.transparent=!0,l.depthWrite=!1):(l.transparent=!1,d===Ci.MASK&&(l.alphaTest=n.alphaCutoff!==void 0?n.alphaCutoff:.5)),n.normalTexture!==void 0&&s!==Co&&(c.push(o.assignTexture(l,"normalMap",n.normalTexture)),l.normalScale=new bn(1,1),n.normalTexture.scale!==void 0)){let u=n.normalTexture.scale;l.normalScale.set(u,u)}if(n.occlusionTexture!==void 0&&s!==Co&&(c.push(o.assignTexture(l,"aoMap",n.occlusionTexture)),n.occlusionTexture.strength!==void 0&&(l.aoMapIntensity=n.occlusionTexture.strength)),n.emissiveFactor!==void 0&&s!==Co){let u=n.emissiveFactor;l.emissive=new $t().setRGB(u[0],u[1],u[2],Et)}return n.emissiveTexture!==void 0&&s!==Co&&c.push(o.assignTexture(l,"emissiveMap",n.emissiveTexture,ko)),Promise.all(c).then(function(){let u=new s(l);return n.name&&(u.name=n.name),Ct(u,n),o.associations.set(u,{materials:e}),n.extensions&&Kt(i,u,n),u})}createUniqueName(e){let o=Sl.sanitizeNodeName(e||"");return o in this.nodeNamesUsed?o+"_"+ ++this.nodeNamesUsed[o]:(this.nodeNamesUsed[o]=0,o)}loadGeometries(e){let o=this,r=this.extensions,i=this.primitiveCache;function n(l){return r[Ae.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(l,o).then(function(a){return dn(a,l,o)})}let s=[];for(let l=0,a=e.length;l<a;l++){let c=e[l],d=zl(c),u=i[d];if(u)s.push(u.promise);else{let f;c.extensions&&c.extensions[Ae.KHR_DRACO_MESH_COMPRESSION]?f=n(c):f=dn(new Ja,c,o),i[d]={primitive:c,promise:f},s.push(f)}}return Promise.all(s)}loadMesh(e){let o=this,r=this.json,i=this.extensions,n=r.meshes[e],s=n.primitives,l=[];for(let a=0,c=s.length;a<c;a++){let d=s[a].material===void 0?Bl(this.cache):this.getDependency("material",s[a].material);l.push(d)}return l.push(o.loadGeometries(s)),Promise.all(l).then(function(a){let c=a.slice(0,a.length-1),d=a[a.length-1],u=[];for(let h=0,g=d.length;h<g;h++){let p=d[h],m=s[h],b,M=c[h];if(m.mode===ct.TRIANGLES||m.mode===ct.TRIANGLE_STRIP||m.mode===ct.TRIANGLE_FAN||m.mode===void 0)b=n.isSkinnedMesh===!0?new Rl(p,M):new yl(p,M),b.isSkinnedMesh===!0&&b.normalizeSkinWeights(),m.mode===ct.TRIANGLE_STRIP?b.geometry=Ai(b.geometry,Il):m.mode===ct.TRIANGLE_FAN&&(b.geometry=Ai(b.geometry,kl));else if(m.mode===ct.LINES)b=new hl(p,M);else if(m.mode===ct.LINE_STRIP)b=new dl(p,M);else if(m.mode===ct.LINE_LOOP)b=new fl(p,M);else if(m.mode===ct.POINTS)b=new _l(p,M);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+m.mode);Object.keys(b.geometry.morphAttributes).length>0&&Fl(b,n),b.name=o.createUniqueName(n.name||"mesh_"+e),Ct(b,n),m.extensions&&Kt(i,b,m),o.assignFinalMaterial(b),u.push(b)}for(let h=0,g=u.length;h<g;h++)o.associations.set(u[h],{meshes:e,primitives:h});if(u.length===1)return n.extensions&&Kt(i,u[0],n),u[0];let f=new Li;n.extensions&&Kt(i,f,n),o.associations.set(f,{meshes:e});for(let h=0,g=u.length;h<g;h++)f.add(u[h]);return f})}loadCamera(e){let o,r=this.json.cameras[e],i=r[r.type];if(!i){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return r.type==="perspective"?o=new wl(gl.radToDeg(i.yfov),i.aspectRatio||1,i.znear||1,i.zfar||2e6):r.type==="orthographic"&&(o=new Ml(-i.xmag,i.xmag,i.ymag,-i.ymag,i.znear,i.zfar)),r.name&&(o.name=this.createUniqueName(r.name)),Ct(o,r),Promise.resolve(o)}loadSkin(e){let o=this.json.skins[e],r=[];for(let i=0,n=o.joints.length;i<n;i++)r.push(this._loadNodeShallow(o.joints[i]));return o.inverseBindMatrices!==void 0?r.push(this.getDependency("accessor",o.inverseBindMatrices)):r.push(null),Promise.all(r).then(function(i){let n=i.pop(),s=i,l=[],a=[];for(let c=0,d=s.length;c<d;c++){let u=s[c];if(u){l.push(u);let f=new Qo;n!==null&&f.fromArray(n.array,c*16),a.push(f)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',o.joints[c])}return new Ll(l,a)})}loadAnimation(e){let o=this.json,r=this,i=o.animations[e],n=i.name?i.name:"animation_"+e,s=[],l=[],a=[],c=[],d=[];for(let u=0,f=i.channels.length;u<f;u++){let h=i.channels[u],g=i.samplers[h.sampler],p=h.target,m=p.node,b=i.parameters!==void 0?i.parameters[g.input]:g.input,M=i.parameters!==void 0?i.parameters[g.output]:g.output;p.node!==void 0&&(s.push(this.getDependency("node",m)),l.push(this.getDependency("accessor",b)),a.push(this.getDependency("accessor",M)),c.push(g),d.push(p))}return Promise.all([Promise.all(s),Promise.all(l),Promise.all(a),Promise.all(c),Promise.all(d)]).then(function(u){let f=u[0],h=u[1],g=u[2],p=u[3],m=u[4],b=[];for(let M=0,v=f.length;M<v;M++){let x=f[M],y=h[M],w=g[M],R=p[M],P=m[M];if(x===void 0)continue;x.updateMatrix&&x.updateMatrix();let C=r._createAnimationTracks(x,y,w,R,P);if(C)for(let N=0;N<C.length;N++)b.push(C[N])}return new Za(n,void 0,b)})}createNodeMesh(e){let o=this.json,r=this,i=o.nodes[e];return i.mesh===void 0?null:r.getDependency("mesh",i.mesh).then(function(n){let s=r._getNodeRef(r.meshCache,i.mesh,n);return i.weights!==void 0&&s.traverse(function(l){if(l.isMesh)for(let a=0,c=i.weights.length;a<c;a++)l.morphTargetInfluences[a]=i.weights[a]}),s})}loadNode(e){let o=this.json,r=this,i=o.nodes[e],n=r._loadNodeShallow(e),s=[],l=i.children||[];for(let c=0,d=l.length;c<d;c++)s.push(r.getDependency("node",l[c]));let a=i.skin===void 0?Promise.resolve(null):r.getDependency("skin",i.skin);return Promise.all([n,Promise.all(s),a]).then(function(c){let d=c[0],u=c[1],f=c[2];f!==null&&d.traverse(function(h){h.isSkinnedMesh&&h.bind(f,Wl)});for(let h=0,g=u.length;h<g;h++)d.add(u[h]);return d})}_loadNodeShallow(e){let o=this.json,r=this.extensions,i=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let n=o.nodes[e],s=n.name?i.createUniqueName(n.name):"",l=[],a=i._invokeOne(function(c){return c.createNodeMesh&&c.createNodeMesh(e)});return a&&l.push(a),n.camera!==void 0&&l.push(i.getDependency("camera",n.camera).then(function(c){return i._getNodeRef(i.cameraCache,n.camera,c)})),i._invokeAll(function(c){return c.createNodeAttachment&&c.createNodeAttachment(e)}).forEach(function(c){l.push(c)}),this.nodeCache[e]=Promise.all(l).then(function(c){let d;if(n.isBone===!0?d=new Ka:c.length>1?d=new Li:c.length===1?d=c[0]:d=new gn,d!==c[0])for(let u=0,f=c.length;u<f;u++)d.add(c[u]);if(n.name&&(d.userData.name=n.name,d.name=s),Ct(d,n),n.extensions&&Kt(r,d,n),n.matrix!==void 0){let u=new Qo;u.fromArray(n.matrix),d.applyMatrix4(u)}else n.translation!==void 0&&d.position.fromArray(n.translation),n.rotation!==void 0&&d.quaternion.fromArray(n.rotation),n.scale!==void 0&&d.scale.fromArray(n.scale);return i.associations.has(d)||i.associations.set(d,{}),i.associations.get(d).nodes=e,d}),this.nodeCache[e]}loadScene(e){let o=this.extensions,r=this.json.scenes[e],i=this,n=new Li;r.name&&(n.name=i.createUniqueName(r.name)),Ct(n,r),r.extensions&&Kt(o,n,r);let s=r.nodes||[],l=[];for(let a=0,c=s.length;a<c;a++)l.push(i.getDependency("node",s[a]));return Promise.all(l).then(function(a){for(let d=0,u=a.length;d<u;d++)n.add(a[d]);let c=d=>{let u=new Map;for(let[f,h]of i.associations)(f instanceof Ri||f instanceof nn)&&u.set(f,h);return d.traverse(f=>{let h=i.associations.get(f);h!=null&&u.set(f,h)}),u};return i.associations=c(n),n})}_createAnimationTracks(e,o,r,i,n){let s=[],l=e.name?e.name:e.uuid,a=[];Bt[n.path]===Bt.weights?e.traverse(function(f){f.morphTargetInfluences&&a.push(f.name?f.name:f.uuid)}):a.push(l);let c;switch(Bt[n.path]){case Bt.weights:c=on;break;case Bt.rotation:c=rn;break;case Bt.position:case Bt.scale:c=sn;break;default:r.itemSize===1?c=on:c=sn;break}let d=i.interpolation!==void 0?Ol[i.interpolation]:fn,u=this._getArrayFromAccessor(r);for(let f=0,h=a.length;f<h;f++){let g=new c(a[f]+"."+Bt[n.path],o.array,u,d);i.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(g),s.push(g)}return s}_getArrayFromAccessor(e){let o=e.array;if(e.normalized){let r=rr(o.constructor),i=new Float32Array(o.length);for(let n=0,s=o.length;n<s;n++)i[n]=o[n]*r;o=i}return o}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(r){let i=this instanceof rn?or:Ko;return new i(this.times,this.values,this.getValueSize()/3,r)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function jl(t,e,o){let r=e.attributes,i=new $a;if(r.POSITION!==void 0){let l=o.json.accessors[r.POSITION],a=l.min,c=l.max;if(a!==void 0&&c!==void 0){if(i.set(new lo(a[0],a[1],a[2]),new lo(c[0],c[1],c[2])),l.normalized){let d=rr(co[l.componentType]);i.min.multiplyScalar(d),i.max.multiplyScalar(d)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;let n=e.targets;if(n!==void 0){let l=new lo,a=new lo;for(let c=0,d=n.length;c<d;c++){let u=n[c];if(u.POSITION!==void 0){let f=o.json.accessors[u.POSITION],h=f.min,g=f.max;if(h!==void 0&&g!==void 0){if(a.setX(Math.max(Math.abs(h[0]),Math.abs(g[0]))),a.setY(Math.max(Math.abs(h[1]),Math.abs(g[1]))),a.setZ(Math.max(Math.abs(h[2]),Math.abs(g[2]))),f.normalized){let p=rr(co[f.componentType]);a.multiplyScalar(p)}l.max(a)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}i.expandByVector(l)}t.boundingBox=i;let s=new Pl;i.getCenter(s.center),s.radius=i.min.distanceTo(i.max)/2,t.boundingSphere=s}function dn(t,e,o){let r=e.attributes,i=[];function n(s,l){return o.getDependency("accessor",s).then(function(a){t.setAttribute(l,a)})}for(let s in r){let l=ir[s]||s.toLowerCase();l in t.attributes||i.push(n(r[s],l))}if(e.indices!==void 0&&!t.index){let s=o.getDependency("accessor",e.indices).then(function(l){t.setIndex(l)});i.push(s)}return tn.workingColorSpace!==Et&&"COLOR_0"in r&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${tn.workingColorSpace}" not supported.`),Ct(t,e),jl(t,e,o),Promise.all(i).then(function(){return e.targets!==void 0?Dl(t,e.targets,o):t})}import*as os from"../island/three.module.min.js";import*as Ft from"../island/three.module.min.js";import*as Ar from"../island/three.module.min.js";import*as is from"../island/three.module.min.js";import*as pt from"../island/three.module.min.js";import*as Vt from"../island/three.module.min.js";import*as ci from"../island/three.module.min.js";import*as mt from"../island/three.module.min.js";import*as Be from"../island/three.module.min.js";import*as Do from"../island/three.module.min.js";import*as zt from"../island/three.module.min.js";import*as Ge from"../island/three.module.min.js";import*as Sr from"../island/three.module.min.js";import*as ze from"../island/three.module.min.js";import*as br from"../island/three.module.min.js";import*as rs from"../island/three.module.min.js";import*as di from"../island/three.module.min.js";import*as xs from"../island/three.module.min.js";import*as vs from"../island/three.module.min.js";import*as Pe from"../island/three.module.min.js";import*as Ms from"../island/three.module.min.js";import*as _s from"../island/three.module.min.js";import*as st from"../island/three.module.min.js";import*as Tt from"../island/three.module.min.js";import*as Rr from"../island/three.module.min.js";import*as Fo from"../island/three.module.min.js";import*as kt from"../island/three.module.min.js";import*as Wt from"../island/three.module.min.js";import*as zo from"../island/three.module.min.js";import*as bo from"../island/three.module.min.js";import*as Cr from"../island/three.module.min.js";import*as It from"../island/three.module.min.js";import*as Ht from"../island/three.module.min.js";import*as oo from"../island/three.module.min.js";import*as jt from"../island/three.module.min.js";import*as io from"../island/three.module.min.js";import*as ui from"../island/three.module.min.js";import*as et from"../island/three.module.min.js";import*as Ss from"../island/three.module.min.js";import*as Ls from"../island/three.module.min.js";import*as ut from"../island/three.module.min.js";import*as Is from"../island/three.module.min.js";import*as xo from"../island/three.module.min.js";import*as Vs from"../island/three.module.min.js";import*as Us from"../island/three.module.min.js";import*as fi from"../island/three.module.min.js";import*as Gt from"../island/three.module.min.js";import{BufferAttribute as kr}from"../island/three.module.min.js";var $o=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Re=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),vn=class extends os.Object3D{constructor(t){super(),this.weight=0,this.isBinary=!1,this.overrideBlink="none",this.overrideLookAt="none",this.overrideMouth="none",this._binds=[],this.name=`VRMExpression_${t}`,this.expressionName=t,this.type="VRMExpression",this.visible=!1}get binds(){return this._binds}get overrideBlinkAmount(){return this.overrideBlink==="block"?0<this.outputWeight?1:0:this.overrideBlink==="blend"?this.outputWeight:0}get overrideLookAtAmount(){return this.overrideLookAt==="block"?0<this.outputWeight?1:0:this.overrideLookAt==="blend"?this.outputWeight:0}get overrideMouthAmount(){return this.overrideMouth==="block"?0<this.outputWeight?1:0:this.overrideMouth==="blend"?this.outputWeight:0}get outputWeight(){return this.isBinary?this.weight>.5?1:0:this.weight}addBind(t){this._binds.push(t)}deleteBind(t){let e=this._binds.indexOf(t);e>=0&&this._binds.splice(e,1)}applyWeight(t){var e;let o=this.outputWeight;o*=(e=t?.multiplier)!=null?e:1,this.isBinary&&o<1&&(o=0),this._binds.forEach(r=>r.applyWeight(o))}clearAppliedWeight(){this._binds.forEach(t=>t.clearAppliedWeight())}};function ns(t,e,o){var r,i;let n=t.parser.json,s=(r=n.nodes)==null?void 0:r[e];if(s==null)return console.warn(`extractPrimitivesInternal: Attempt to use nodes[${e}] of glTF but the node doesn't exist`),null;let l=s.mesh;if(l==null)return null;let a=(i=n.meshes)==null?void 0:i[l];if(a==null)return console.warn(`extractPrimitivesInternal: Attempt to use meshes[${l}] of glTF but the mesh doesn't exist`),null;let c=a.primitives.length,d=[];return o.traverse(u=>{d.length<c&&u.isMesh&&d.push(u)}),d}function Mn(t,e){return Re(this,null,function*(){let o=yield t.parser.getDependency("node",e);return ns(t,e,o)})}function wn(t){return Re(this,null,function*(){let e=yield t.parser.getDependencies("node"),o=new Map;return e.forEach((r,i)=>{let n=ns(t,i,r);n!=null&&o.set(i,n)}),o})}var xr={Aa:"aa",Ih:"ih",Ou:"ou",Ee:"ee",Oh:"oh",Blink:"blink",Happy:"happy",Angry:"angry",Sad:"sad",Relaxed:"relaxed",LookUp:"lookUp",Surprised:"surprised",LookDown:"lookDown",LookLeft:"lookLeft",LookRight:"lookRight",BlinkLeft:"blinkLeft",BlinkRight:"blinkRight",Neutral:"neutral"};function ss(t){return Math.max(Math.min(t,1),0)}var Tn=class as{constructor(){this.blinkExpressionNames=["blink","blinkLeft","blinkRight"],this.lookAtExpressionNames=["lookLeft","lookRight","lookUp","lookDown"],this.mouthExpressionNames=["aa","ee","ih","oh","ou"],this._expressions=[],this._expressionMap={}}get expressions(){return this._expressions.concat()}get expressionMap(){return Object.assign({},this._expressionMap)}get presetExpressionMap(){let e={},o=new Set(Object.values(xr));return Object.entries(this._expressionMap).forEach(([r,i])=>{o.has(r)&&(e[r]=i)}),e}get customExpressionMap(){let e={},o=new Set(Object.values(xr));return Object.entries(this._expressionMap).forEach(([r,i])=>{o.has(r)||(e[r]=i)}),e}copy(e){return this._expressions.concat().forEach(o=>{this.unregisterExpression(o)}),e._expressions.forEach(o=>{this.registerExpression(o)}),this.blinkExpressionNames=e.blinkExpressionNames.concat(),this.lookAtExpressionNames=e.lookAtExpressionNames.concat(),this.mouthExpressionNames=e.mouthExpressionNames.concat(),this}clone(){return new as().copy(this)}getExpression(e){var o;return(o=this._expressionMap[e])!=null?o:null}registerExpression(e){this._expressions.push(e),this._expressionMap[e.expressionName]=e}unregisterExpression(e){let o=this._expressions.indexOf(e);o===-1&&console.warn("VRMExpressionManager: The specified expressions is not registered"),this._expressions.splice(o,1),delete this._expressionMap[e.expressionName]}getValue(e){var o;let r=this.getExpression(e);return(o=r?.weight)!=null?o:null}setValue(e,o){let r=this.getExpression(e);r&&(r.weight=ss(o))}resetValues(){this._expressions.forEach(e=>{e.weight=0})}getExpressionTrackName(e){let o=this.getExpression(e);return o?`${o.name}.weight`:null}update(){let e=this._calculateWeightMultipliers();this._expressions.forEach(o=>{o.clearAppliedWeight()}),this._expressions.forEach(o=>{let r=1,i=o.expressionName;this.blinkExpressionNames.indexOf(i)!==-1&&(r*=e.blink),this.lookAtExpressionNames.indexOf(i)!==-1&&(r*=e.lookAt),this.mouthExpressionNames.indexOf(i)!==-1&&(r*=e.mouth),o.applyWeight({multiplier:r})})}_calculateWeightMultipliers(){let e=1,o=1,r=1;return this._expressions.forEach(i=>{e-=i.overrideBlinkAmount,o-=i.overrideLookAtAmount,r-=i.overrideMouthAmount}),e=Math.max(0,e),o=Math.max(0,o),r=Math.max(0,r),{blink:e,lookAt:o,mouth:r}}},Io={Color:"color",EmissionColor:"emissionColor",ShadeColor:"shadeColor",MatcapColor:"matcapColor",RimColor:"rimColor",OutlineColor:"outlineColor"},Gl={_Color:Io.Color,_EmissionColor:Io.EmissionColor,_ShadeColor:Io.ShadeColor,_RimColor:Io.RimColor,_OutlineColor:Io.OutlineColor},Xl=new Ar.Color,ls=class cs{constructor({material:e,type:o,targetValue:r,targetAlpha:i}){this.material=e,this.type=o,this.targetValue=r,this.targetAlpha=i??1;let n=this._initColorBindState(),s=this._initAlphaBindState();this._state={color:n,alpha:s}}applyWeight(e){let{color:o,alpha:r}=this._state;if(o!=null){let{propertyName:i,deltaValue:n}=o,s=this.material[i];s?.add(Xl.copy(n).multiplyScalar(e))}if(r!=null){let{propertyName:i,deltaValue:n}=r;this.material[i]!=null&&(this.material[i]+=n*e)}}clearAppliedWeight(){let{color:e,alpha:o}=this._state;if(e!=null){let{propertyName:r,initialValue:i}=e,n=this.material[r];n?.copy(i)}if(o!=null){let{propertyName:r,initialValue:i}=o;this.material[r]!=null&&(this.material[r]=i)}}_initColorBindState(){var e,o,r;let{material:i,type:n,targetValue:s}=this,l=this._getPropertyNameMap(),a=(o=(e=l?.[n])==null?void 0:e[0])!=null?o:null;if(a==null)return console.warn(`Tried to add a material color bind to the material ${(r=i.name)!=null?r:"(no name)"}, the type ${n} but the material or the type is not supported.`),null;let c=i[a].clone(),d=new Ar.Color(s.r-c.r,s.g-c.g,s.b-c.b);return{propertyName:a,initialValue:c,deltaValue:d}}_initAlphaBindState(){var e,o,r;let{material:i,type:n,targetAlpha:s}=this,l=this._getPropertyNameMap(),a=(o=(e=l?.[n])==null?void 0:e[1])!=null?o:null;if(a==null&&s!==1)return console.warn(`Tried to add a material alpha bind to the material ${(r=i.name)!=null?r:"(no name)"}, the type ${n} but the material or the type does not support alpha.`),null;if(a==null)return null;let c=i[a],d=s-c;return{propertyName:a,initialValue:c,deltaValue:d}}_getPropertyNameMap(){var e,o;return(o=(e=Object.entries(cs._propertyNameMapMap).find(([r])=>this.material[r]===!0))==null?void 0:e[1])!=null?o:null}};ls._propertyNameMapMap={isMeshStandardMaterial:{color:["color","opacity"],emissionColor:["emissive",null]},isMeshBasicMaterial:{color:["color","opacity"]},isMToonMaterial:{color:["color","opacity"],emissionColor:["emissive",null],outlineColor:["outlineColorFactor",null],matcapColor:["matcapFactor",null],rimColor:["parametricRimColorFactor",null],shadeColor:["shadeColorFactor",null]}};var _n=ls,ni=class{constructor({primitives:t,index:e,weight:o}){this.primitives=t,this.index=e,this.weight=o}applyWeight(t){this.primitives.forEach(e=>{var o;((o=e.morphTargetInfluences)==null?void 0:o[this.index])!=null&&(e.morphTargetInfluences[this.index]+=this.weight*t)})}clearAppliedWeight(){this.primitives.forEach(t=>{var e;((e=t.morphTargetInfluences)==null?void 0:e[this.index])!=null&&(t.morphTargetInfluences[this.index]=0)})}},An=new is.Vector2,ds=class us{constructor({material:e,scale:o,offset:r}){var i,n;this.material=e,this.scale=o,this.offset=r;let s=(i=Object.entries(us._propertyNamesMap).find(([l])=>e[l]===!0))==null?void 0:i[1];s==null?(console.warn(`Tried to add a texture transform bind to the material ${(n=e.name)!=null?n:"(no name)"} but the material is not supported.`),this._properties=[]):(this._properties=[],s.forEach(l=>{var a;let c=(a=e[l])==null?void 0:a.clone();if(!c)return null;e[l]=c;let d=c.offset.clone(),u=c.repeat.clone(),f=r.clone().sub(d),h=o.clone().sub(u);this._properties.push({name:l,initialOffset:d,deltaOffset:f,initialScale:u,deltaScale:h})}))}applyWeight(e){this._properties.forEach(o=>{let r=this.material[o.name];r!==void 0&&(r.offset.add(An.copy(o.deltaOffset).multiplyScalar(e)),r.repeat.add(An.copy(o.deltaScale).multiplyScalar(e)))})}clearAppliedWeight(){this._properties.forEach(e=>{let o=this.material[e.name];o!==void 0&&(o.offset.copy(e.initialOffset),o.repeat.copy(e.initialScale))})}};ds._propertyNamesMap={isMeshStandardMaterial:["map","emissiveMap","bumpMap","normalMap","displacementMap","roughnessMap","metalnessMap","alphaMap"],isMeshBasicMaterial:["map","specularMap","alphaMap"],isMToonMaterial:["map","normalMap","emissiveMap","shadeMultiplyTexture","rimMultiplyTexture","outlineWidthMultiplyTexture","uvAnimationMaskTexture"]};var Sn=ds,ql=new Set(["1.0","1.0-beta"]),fs=class hs{get name(){return"VRMExpressionLoaderPlugin"}constructor(e){this.parser=e}afterRoot(e){return Re(this,null,function*(){e.userData.vrmExpressionManager=yield this._import(e)})}_import(e){return Re(this,null,function*(){let o=yield this._v1Import(e);return o||(yield this._v0Import(e))||null})}_v1Import(e){return Re(this,null,function*(){var o,r;let i=this.parser.json;if(((o=i.extensionsUsed)==null?void 0:o.indexOf("VRMC_vrm"))===-1)return null;let n=(r=i.extensions)==null?void 0:r.VRMC_vrm;if(!n)return null;let s=n.specVersion;if(!ql.has(s))return console.warn(`VRMExpressionLoaderPlugin: Unknown VRMC_vrm specVersion "${s}"`),null;let l=n.expressions;if(!l)return null;let a=new Set(Object.values(xr)),c=new Map;l.preset!=null&&Object.entries(l.preset).forEach(([u,f])=>{if(f!=null){if(!a.has(u)){console.warn(`VRMExpressionLoaderPlugin: Unknown preset name "${u}" detected. Ignoring the expression`);return}c.set(u,f)}}),l.custom!=null&&Object.entries(l.custom).forEach(([u,f])=>{if(a.has(u)){console.warn(`VRMExpressionLoaderPlugin: Custom expression cannot have preset name "${u}". Ignoring the expression`);return}c.set(u,f)});let d=new Tn;return yield Promise.all(Array.from(c.entries()).map(u=>Re(this,[u],function*([f,h]){var g,p,m,b,M,v,x;let y=new vn(f);if(e.scene.add(y),y.isBinary=(g=h.isBinary)!=null?g:!1,y.overrideBlink=(p=h.overrideBlink)!=null?p:"none",y.overrideLookAt=(m=h.overrideLookAt)!=null?m:"none",y.overrideMouth=(b=h.overrideMouth)!=null?b:"none",(M=h.morphTargetBinds)==null||M.forEach(w=>Re(this,null,function*(){var R;if(w.node===void 0||w.index===void 0)return;let P=yield Mn(e,w.node),C=w.index;if(!P.every(N=>Array.isArray(N.morphTargetInfluences)&&C<N.morphTargetInfluences.length)){console.warn(`VRMExpressionLoaderPlugin: ${h.name} attempts to index morph #${C} but not found.`);return}y.addBind(new ni({primitives:P,index:C,weight:(R=w.weight)!=null?R:1}))})),h.materialColorBinds||h.textureTransformBinds){let w=[];e.scene.traverse(R=>{let P=R.material;P&&(Array.isArray(P)?w.push(...P):w.push(P))}),(v=h.materialColorBinds)==null||v.forEach(R=>Re(this,null,function*(){w.filter(P=>{var C;let N=(C=this.parser.associations.get(P))==null?void 0:C.materials;return R.material===N}).forEach(P=>{y.addBind(new _n({material:P,type:R.type,targetValue:new Ft.Color().fromArray(R.targetValue),targetAlpha:R.targetValue[3]}))})})),(x=h.textureTransformBinds)==null||x.forEach(R=>Re(this,null,function*(){w.filter(P=>{var C;let N=(C=this.parser.associations.get(P))==null?void 0:C.materials;return R.material===N}).forEach(P=>{var C,N;y.addBind(new Sn({material:P,offset:new Ft.Vector2().fromArray((C=R.offset)!=null?C:[0,0]),scale:new Ft.Vector2().fromArray((N=R.scale)!=null?N:[1,1])}))})}))}d.registerExpression(y)}))),d})}_v0Import(e){return Re(this,null,function*(){var o;let r=this.parser.json,i=(o=r.extensions)==null?void 0:o.VRM;if(!i)return null;let n=i.blendShapeMaster;if(!n)return null;let s=new Tn,l=n.blendShapeGroups;if(!l)return s;let a=new Set;return yield Promise.all(l.map(c=>Re(this,null,function*(){var d;let u=c.presetName,f=u!=null&&hs.v0v1PresetNameMap[u]||null,h=f??c.name;if(h==null){console.warn("VRMExpressionLoaderPlugin: One of custom expressions has no name. Ignoring the expression");return}if(a.has(h)){console.warn(`VRMExpressionLoaderPlugin: An expression preset ${u} has duplicated entries. Ignoring the expression`);return}a.add(h);let g=new vn(h);e.scene.add(g),g.isBinary=(d=c.isBinary)!=null?d:!1,c.binds&&c.binds.forEach(m=>Re(this,null,function*(){var b;if(m.mesh===void 0||m.index===void 0)return;let M=[];if((b=r.nodes)==null||b.forEach((x,y)=>{x.mesh===m.mesh&&M.push(y)}),M.length===0){console.warn(`VRMExpressionLoaderPlugin: ${c.name} attempts to bind a morph target to the mesh #${m.mesh} but the mesh is not found or not used in the scene. Ignoring the bind.`);return}let v=m.index;yield Promise.all(M.map(x=>Re(this,null,function*(){var y;let w=yield Mn(e,x);if(!w.every(R=>Array.isArray(R.morphTargetInfluences)&&v<R.morphTargetInfluences.length)){console.warn(`VRMExpressionLoaderPlugin: ${c.name} attempts to index ${v}th morph but not found.`);return}g.addBind(new ni({primitives:w,index:v,weight:.01*((y=m.weight)!=null?y:100)}))})))}));let p=c.materialValues;p&&p.length!==0&&p.forEach(m=>{if(m.materialName===void 0||m.propertyName===void 0||m.targetValue===void 0)return;let b=[];e.scene.traverse(v=>{if(v.material){let x=v.material;Array.isArray(x)?b.push(...x.filter(y=>(y.name===m.materialName||y.name===m.materialName+" (Outline)")&&b.indexOf(y)===-1)):x.name===m.materialName&&b.indexOf(x)===-1&&b.push(x)}});let M=m.propertyName;b.forEach(v=>{if(M==="_MainTex_ST"){let y=new Ft.Vector2(m.targetValue[0],m.targetValue[1]),w=new Ft.Vector2(m.targetValue[2],m.targetValue[3]);w.y=1-w.y-y.y,g.addBind(new Sn({material:v,scale:y,offset:w}));return}let x=Gl[M];if(x){g.addBind(new _n({material:v,type:x,targetValue:new Ft.Color().fromArray(m.targetValue),targetAlpha:m.targetValue[3]}));return}console.warn(M+" is not supported")})}),s.registerExpression(g)}))),s})}};fs.v0v1PresetNameMap={a:"aa",e:"ee",i:"ih",o:"oh",u:"ou",blink:"blink",joy:"happy",angry:"angry",sorrow:"sad",fun:"relaxed",lookup:"lookUp",lookdown:"lookDown",lookleft:"lookLeft",lookright:"lookRight",blink_l:"blinkLeft",blink_r:"blinkRight",neutral:"neutral"};var Yl=fs;var Lr=class go{constructor(e,o){this._firstPersonOnlyLayer=go.DEFAULT_FIRSTPERSON_ONLY_LAYER,this._thirdPersonOnlyLayer=go.DEFAULT_THIRDPERSON_ONLY_LAYER,this._initializedLayers=!1,this.humanoid=e,this.meshAnnotations=o}copy(e){if(this.humanoid!==e.humanoid)throw new Error("VRMFirstPerson: humanoid must be same in order to copy");return this.meshAnnotations=e.meshAnnotations.map(o=>({meshes:o.meshes.concat(),type:o.type})),this}clone(){return new go(this.humanoid,this.meshAnnotations).copy(this)}get firstPersonOnlyLayer(){return this._firstPersonOnlyLayer}get thirdPersonOnlyLayer(){return this._thirdPersonOnlyLayer}setup({firstPersonOnlyLayer:e=go.DEFAULT_FIRSTPERSON_ONLY_LAYER,thirdPersonOnlyLayer:o=go.DEFAULT_THIRDPERSON_ONLY_LAYER}={}){this._initializedLayers||(this._firstPersonOnlyLayer=e,this._thirdPersonOnlyLayer=o,this.meshAnnotations.forEach(r=>{r.meshes.forEach(i=>{r.type==="firstPersonOnly"?(i.layers.set(this._firstPersonOnlyLayer),i.traverse(n=>n.layers.set(this._firstPersonOnlyLayer))):r.type==="thirdPersonOnly"?(i.layers.set(this._thirdPersonOnlyLayer),i.traverse(n=>n.layers.set(this._thirdPersonOnlyLayer))):r.type==="auto"&&this._createHeadlessModel(i)})}),this._initializedLayers=!0)}_excludeTriangles(e,o,r,i){let n=0;if(o!=null&&o.length>0)for(let s=0;s<e.length;s+=3){let l=e[s],a=e[s+1],c=e[s+2],d=o[l],u=r[l];if(d[0]>0&&i.includes(u[0])||d[1]>0&&i.includes(u[1])||d[2]>0&&i.includes(u[2])||d[3]>0&&i.includes(u[3]))continue;let f=o[a],h=r[a];if(f[0]>0&&i.includes(h[0])||f[1]>0&&i.includes(h[1])||f[2]>0&&i.includes(h[2])||f[3]>0&&i.includes(h[3]))continue;let g=o[c],p=r[c];g[0]>0&&i.includes(p[0])||g[1]>0&&i.includes(p[1])||g[2]>0&&i.includes(p[2])||g[3]>0&&i.includes(p[3])||(e[n++]=l,e[n++]=a,e[n++]=c)}return n}_createErasedMesh(e,o){let r=new pt.SkinnedMesh(e.geometry.clone(),e.material);r.name=`${e.name}(erase)`,r.frustumCulled=e.frustumCulled,r.layers.set(this._firstPersonOnlyLayer);let i=r.geometry,n=i.getAttribute("skinIndex"),s=n instanceof pt.GLBufferAttribute?[]:n.array,l=[];for(let p=0;p<s.length;p+=4)l.push([s[p],s[p+1],s[p+2],s[p+3]]);let a=i.getAttribute("skinWeight"),c=a instanceof pt.GLBufferAttribute?[]:a.array,d=[];for(let p=0;p<c.length;p+=4)d.push([c[p],c[p+1],c[p+2],c[p+3]]);let u=i.getIndex();if(!u)throw new Error("The geometry doesn't have an index buffer");let f=Array.from(u.array),h=this._excludeTriangles(f,d,l,o),g=[];for(let p=0;p<h;p++)g[p]=f[p];return i.setIndex(g),e.onBeforeRender&&(r.onBeforeRender=e.onBeforeRender),r.bind(new pt.Skeleton(e.skeleton.bones,e.skeleton.boneInverses),new pt.Matrix4),r}_createHeadlessModelForSkinnedMesh(e,o){let r=[];if(o.skeleton.bones.forEach((n,s)=>{this._isEraseTarget(n)&&r.push(s)}),!r.length){o.layers.enable(this._thirdPersonOnlyLayer),o.layers.enable(this._firstPersonOnlyLayer);return}o.layers.set(this._thirdPersonOnlyLayer);let i=this._createErasedMesh(o,r);e.add(i)}_createHeadlessModel(e){if(e.type==="Group")if(e.layers.set(this._thirdPersonOnlyLayer),this._isEraseTarget(e))e.traverse(o=>o.layers.set(this._thirdPersonOnlyLayer));else{let o=new pt.Group;o.name=`_headless_${e.name}`,o.layers.set(this._firstPersonOnlyLayer),e.parent.add(o),e.children.filter(r=>r.type==="SkinnedMesh").forEach(r=>{let i=r;this._createHeadlessModelForSkinnedMesh(o,i)})}else if(e.type==="SkinnedMesh"){let o=e;this._createHeadlessModelForSkinnedMesh(e.parent,o)}else this._isEraseTarget(e)&&(e.layers.set(this._thirdPersonOnlyLayer),e.traverse(o=>o.layers.set(this._thirdPersonOnlyLayer)))}_isEraseTarget(e){return e===this.humanoid.getRawBoneNode("head")?!0:e.parent?this._isEraseTarget(e.parent):!1}};Lr.DEFAULT_FIRSTPERSON_ONLY_LAYER=9;Lr.DEFAULT_THIRDPERSON_ONLY_LAYER=10;var Ln=Lr,Ql=new Set(["1.0","1.0-beta"]),Zl=class{get name(){return"VRMFirstPersonLoaderPlugin"}constructor(t){this.parser=t}afterRoot(t){return Re(this,null,function*(){let e=t.userData.vrmHumanoid;if(e!==null){if(e===void 0)throw new Error("VRMFirstPersonLoaderPlugin: vrmHumanoid is undefined. VRMHumanoidLoaderPlugin have to be used first");t.userData.vrmFirstPerson=yield this._import(t,e)}})}_import(t,e){return Re(this,null,function*(){if(e==null)return null;let o=yield this._v1Import(t,e);return o||(yield this._v0Import(t,e))||null})}_v1Import(t,e){return Re(this,null,function*(){var o,r;let i=this.parser.json;if(((o=i.extensionsUsed)==null?void 0:o.indexOf("VRMC_vrm"))===-1)return null;let n=(r=i.extensions)==null?void 0:r.VRMC_vrm;if(!n)return null;let s=n.specVersion;if(!Ql.has(s))return console.warn(`VRMFirstPersonLoaderPlugin: Unknown VRMC_vrm specVersion "${s}"`),null;let l=n.firstPerson,a=[],c=yield wn(t);return Array.from(c.entries()).forEach(([d,u])=>{var f,h;let g=(f=l?.meshAnnotations)==null?void 0:f.find(p=>p.node===d);a.push({meshes:u,type:(h=g?.type)!=null?h:"auto"})}),new Ln(e,a)})}_v0Import(t,e){return Re(this,null,function*(){var o;let r=this.parser.json,i=(o=r.extensions)==null?void 0:o.VRM;if(!i)return null;let n=i.firstPerson;if(!n)return null;let s=[],l=yield wn(t);return Array.from(l.entries()).forEach(([a,c])=>{let d=r.nodes[a],u=n.meshAnnotations?n.meshAnnotations.find(f=>f.mesh===d.mesh):void 0;s.push({meshes:c,type:this._convertV0FlagToV1Type(u?.firstPersonFlag)})}),new Ln(e,s)})}_convertV0FlagToV1Type(t){return t==="FirstPersonOnly"?"firstPersonOnly":t==="ThirdPersonOnly"?"thirdPersonOnly":t==="Both"?"both":"auto"}};var Rn=new Vt.Vector3,Pn=new Vt.Vector3,Kl=new Vt.Quaternion,Cn=class extends Vt.Group{constructor(t){super(),this.vrmHumanoid=t,this._boneAxesMap=new Map,Object.values(t.humanBones).forEach(e=>{let o=new Vt.AxesHelper(1);o.matrixAutoUpdate=!1,o.material.depthTest=!1,o.material.depthWrite=!1,this.add(o),this._boneAxesMap.set(e,o)})}dispose(){Array.from(this._boneAxesMap.values()).forEach(t=>{t.geometry.dispose(),t.material.dispose()})}updateMatrixWorld(t){Array.from(this._boneAxesMap.entries()).forEach(([e,o])=>{e.node.updateWorldMatrix(!0,!1),e.node.matrixWorld.decompose(Rn,Kl,Pn);let r=Rn.set(.1,.1,.1).divide(Pn);o.matrix.copy(e.node.matrixWorld).scale(r)}),super.updateMatrixWorld(t)}},sr=["hips","spine","chest","upperChest","neck","head","leftEye","rightEye","jaw","leftUpperLeg","leftLowerLeg","leftFoot","leftToes","rightUpperLeg","rightLowerLeg","rightFoot","rightToes","leftShoulder","leftUpperArm","leftLowerArm","leftHand","rightShoulder","rightUpperArm","rightLowerArm","rightHand","leftThumbMetacarpal","leftThumbProximal","leftThumbDistal","leftIndexProximal","leftIndexIntermediate","leftIndexDistal","leftMiddleProximal","leftMiddleIntermediate","leftMiddleDistal","leftRingProximal","leftRingIntermediate","leftRingDistal","leftLittleProximal","leftLittleIntermediate","leftLittleDistal","rightThumbMetacarpal","rightThumbProximal","rightThumbDistal","rightIndexProximal","rightIndexIntermediate","rightIndexDistal","rightMiddleProximal","rightMiddleIntermediate","rightMiddleDistal","rightRingProximal","rightRingIntermediate","rightRingDistal","rightLittleProximal","rightLittleIntermediate","rightLittleDistal"];var $l={hips:null,spine:"hips",chest:"spine",upperChest:"chest",neck:"upperChest",head:"neck",leftEye:"head",rightEye:"head",jaw:"head",leftUpperLeg:"hips",leftLowerLeg:"leftUpperLeg",leftFoot:"leftLowerLeg",leftToes:"leftFoot",rightUpperLeg:"hips",rightLowerLeg:"rightUpperLeg",rightFoot:"rightLowerLeg",rightToes:"rightFoot",leftShoulder:"upperChest",leftUpperArm:"leftShoulder",leftLowerArm:"leftUpperArm",leftHand:"leftLowerArm",rightShoulder:"upperChest",rightUpperArm:"rightShoulder",rightLowerArm:"rightUpperArm",rightHand:"rightLowerArm",leftThumbMetacarpal:"leftHand",leftThumbProximal:"leftThumbMetacarpal",leftThumbDistal:"leftThumbProximal",leftIndexProximal:"leftHand",leftIndexIntermediate:"leftIndexProximal",leftIndexDistal:"leftIndexIntermediate",leftMiddleProximal:"leftHand",leftMiddleIntermediate:"leftMiddleProximal",leftMiddleDistal:"leftMiddleIntermediate",leftRingProximal:"leftHand",leftRingIntermediate:"leftRingProximal",leftRingDistal:"leftRingIntermediate",leftLittleProximal:"leftHand",leftLittleIntermediate:"leftLittleProximal",leftLittleDistal:"leftLittleIntermediate",rightThumbMetacarpal:"rightHand",rightThumbProximal:"rightThumbMetacarpal",rightThumbDistal:"rightThumbProximal",rightIndexProximal:"rightHand",rightIndexIntermediate:"rightIndexProximal",rightIndexDistal:"rightIndexIntermediate",rightMiddleProximal:"rightHand",rightMiddleIntermediate:"rightMiddleProximal",rightMiddleDistal:"rightMiddleIntermediate",rightRingProximal:"rightHand",rightRingIntermediate:"rightRingProximal",rightRingDistal:"rightRingIntermediate",rightLittleProximal:"rightHand",rightLittleIntermediate:"rightLittleProximal",rightLittleDistal:"rightLittleIntermediate"};function ps(t){return t.invert?t.invert():t.inverse(),t}var Jt=new ci.Vector3,eo=new ci.Quaternion,vr=class{constructor(t){this.humanBones=t,this.restPose=this.getAbsolutePose()}getAbsolutePose(){let t={};return Object.keys(this.humanBones).forEach(e=>{let o=e,r=this.getBoneNode(o);r&&(Jt.copy(r.position),eo.copy(r.quaternion),t[o]={position:Jt.toArray(),rotation:eo.toArray()})}),t}getPose(){let t={};return Object.keys(this.humanBones).forEach(e=>{let o=e,r=this.getBoneNode(o);if(!r)return;Jt.set(0,0,0),eo.identity();let i=this.restPose[o];i!=null&&i.position&&Jt.fromArray(i.position).negate(),i!=null&&i.rotation&&ps(eo.fromArray(i.rotation)),Jt.add(r.position),eo.premultiply(r.quaternion),t[o]={position:Jt.toArray(),rotation:eo.toArray()}}),t}setPose(t){Object.entries(t).forEach(([e,o])=>{let r=e,i=this.getBoneNode(r);if(!i)return;let n=this.restPose[r];n&&(o!=null&&o.position&&(i.position.fromArray(o.position),n.position&&i.position.add(Jt.fromArray(n.position))),o!=null&&o.rotation&&(i.quaternion.fromArray(o.rotation),n.rotation&&i.quaternion.multiply(eo.fromArray(n.rotation))))})}resetPose(){Object.entries(this.restPose).forEach(([t,e])=>{let o=this.getBoneNode(t);o&&(e!=null&&e.position&&o.position.fromArray(e.position),e!=null&&e.rotation&&o.quaternion.fromArray(e.rotation))})}getBone(t){var e;return(e=this.humanBones[t])!=null?e:void 0}getBoneNode(t){var e,o;return(o=(e=this.humanBones[t])==null?void 0:e.node)!=null?o:null}},ar=new mt.Vector3,Jl=new mt.Quaternion,e0=new mt.Vector3,En=class ms extends vr{static _setupTransforms(e){let o=new mt.Object3D;o.name="VRMHumanoidRig";let r={},i={},n={},s={};sr.forEach(a=>{var c;let d=e.getBoneNode(a);if(d){let u=new mt.Vector3,f=new mt.Quaternion;d.updateWorldMatrix(!0,!1),d.matrixWorld.decompose(u,f,ar),r[a]=u,i[a]=f,n[a]=d.quaternion.clone();let h=new mt.Quaternion;(c=d.parent)==null||c.matrixWorld.decompose(ar,h,ar),s[a]=h}});let l={};return sr.forEach(a=>{var c;let d=e.getBoneNode(a);if(d){let u=r[a],f=a,h;for(;h==null&&(f=$l[f],f!=null);)h=r[f];let g=new mt.Object3D;g.name="Normalized_"+d.name,(f?(c=l[f])==null?void 0:c.node:o).add(g),g.position.copy(u),h&&g.position.sub(h),l[a]={node:g}}}),{rigBones:l,root:o,parentWorldRotations:s,boneRotations:n}}constructor(e){let{rigBones:o,root:r,parentWorldRotations:i,boneRotations:n}=ms._setupTransforms(e);super(o),this.original=e,this.root=r,this._parentWorldRotations=i,this._boneRotations=n}update(){sr.forEach(e=>{let o=this.original.getBoneNode(e);if(o!=null){let r=this.getBoneNode(e),i=this._parentWorldRotations[e],n=Jl.copy(i).invert(),s=this._boneRotations[e];if(o.quaternion.copy(r.quaternion).multiply(i).premultiply(n).multiply(s),e==="hips"){let l=r.getWorldPosition(e0);o.parent.updateWorldMatrix(!0,!1);let a=o.parent.matrixWorld,c=l.applyMatrix4(a.invert());o.position.copy(c)}}})}},kn=class gs{get restPose(){return console.warn("VRMHumanoid: restPose is deprecated. Use either rawRestPose or normalizedRestPose instead."),this.rawRestPose}get rawRestPose(){return this._rawHumanBones.restPose}get normalizedRestPose(){return this._normalizedHumanBones.restPose}get humanBones(){return this._rawHumanBones.humanBones}get rawHumanBones(){return this._rawHumanBones.humanBones}get normalizedHumanBones(){return this._normalizedHumanBones.humanBones}get normalizedHumanBonesRoot(){return this._normalizedHumanBones.root}constructor(e,o){var r;this.autoUpdateHumanBones=(r=o?.autoUpdateHumanBones)!=null?r:!0,this._rawHumanBones=new vr(e),this._normalizedHumanBones=new En(this._rawHumanBones)}copy(e){return this.autoUpdateHumanBones=e.autoUpdateHumanBones,this._rawHumanBones=new vr(e.humanBones),this._normalizedHumanBones=new En(this._rawHumanBones),this}clone(){return new gs(this.humanBones,{autoUpdateHumanBones:this.autoUpdateHumanBones}).copy(this)}getAbsolutePose(){return console.warn("VRMHumanoid: getAbsolutePose() is deprecated. Use either getRawAbsolutePose() or getNormalizedAbsolutePose() instead."),this.getRawAbsolutePose()}getRawAbsolutePose(){return this._rawHumanBones.getAbsolutePose()}getNormalizedAbsolutePose(){return this._normalizedHumanBones.getAbsolutePose()}getPose(){return console.warn("VRMHumanoid: getPose() is deprecated. Use either getRawPose() or getNormalizedPose() instead."),this.getRawPose()}getRawPose(){return this._rawHumanBones.getPose()}getNormalizedPose(){return this._normalizedHumanBones.getPose()}setPose(e){return console.warn("VRMHumanoid: setPose() is deprecated. Use either setRawPose() or setNormalizedPose() instead."),this.setRawPose(e)}setRawPose(e){return this._rawHumanBones.setPose(e)}setNormalizedPose(e){return this._normalizedHumanBones.setPose(e)}resetPose(){return console.warn("VRMHumanoid: resetPose() is deprecated. Use either resetRawPose() or resetNormalizedPose() instead."),this.resetRawPose()}resetRawPose(){return this._rawHumanBones.resetPose()}resetNormalizedPose(){return this._normalizedHumanBones.resetPose()}getBone(e){return console.warn("VRMHumanoid: getBone() is deprecated. Use either getRawBone() or getNormalizedBone() instead."),this.getRawBone(e)}getRawBone(e){return this._rawHumanBones.getBone(e)}getNormalizedBone(e){return this._normalizedHumanBones.getBone(e)}getBoneNode(e){return console.warn("VRMHumanoid: getBoneNode() is deprecated. Use either getRawBoneNode() or getNormalizedBoneNode() instead."),this.getRawBoneNode(e)}getRawBoneNode(e){return this._rawHumanBones.getBoneNode(e)}getNormalizedBoneNode(e){return this._normalizedHumanBones.getBoneNode(e)}update(){this.autoUpdateHumanBones&&this._normalizedHumanBones.update()}},t0={Hips:"hips",Spine:"spine",Head:"head",LeftUpperLeg:"leftUpperLeg",LeftLowerLeg:"leftLowerLeg",LeftFoot:"leftFoot",RightUpperLeg:"rightUpperLeg",RightLowerLeg:"rightLowerLeg",RightFoot:"rightFoot",LeftUpperArm:"leftUpperArm",LeftLowerArm:"leftLowerArm",LeftHand:"leftHand",RightUpperArm:"rightUpperArm",RightLowerArm:"rightLowerArm",RightHand:"rightHand"},o0=new Set(["1.0","1.0-beta"]),In={leftThumbProximal:"leftThumbMetacarpal",leftThumbIntermediate:"leftThumbProximal",rightThumbProximal:"rightThumbMetacarpal",rightThumbIntermediate:"rightThumbProximal"},i0=class{get name(){return"VRMHumanoidLoaderPlugin"}constructor(t,e){this.parser=t,this.helperRoot=e?.helperRoot,this.autoUpdateHumanBones=e?.autoUpdateHumanBones}afterRoot(t){return Re(this,null,function*(){t.userData.vrmHumanoid=yield this._import(t)})}_import(t){return Re(this,null,function*(){let e=yield this._v1Import(t);return e||(yield this._v0Import(t))||null})}_v1Import(t){return Re(this,null,function*(){var e,o;let r=this.parser.json;if(((e=r.extensionsUsed)==null?void 0:e.indexOf("VRMC_vrm"))===-1)return null;let i=(o=r.extensions)==null?void 0:o.VRMC_vrm;if(!i)return null;let n=i.specVersion;if(!o0.has(n))return console.warn(`VRMHumanoidLoaderPlugin: Unknown VRMC_vrm specVersion "${n}"`),null;let s=i.humanoid;if(!s)return null;let l=s.humanBones.leftThumbIntermediate!=null||s.humanBones.rightThumbIntermediate!=null,a={};s.humanBones!=null&&(yield Promise.all(Object.entries(s.humanBones).map(d=>Re(this,[d],function*([u,f]){let h=u,g=f.node;if(l){let m=In[h];m!=null&&(h=m)}let p=yield this.parser.getDependency("node",g);if(p==null){console.warn(`A glTF node bound to the humanoid bone ${h} (index = ${g}) does not exist`);return}a[h]={node:p}}))));let c=new kn(this._ensureRequiredBonesExist(a),{autoUpdateHumanBones:this.autoUpdateHumanBones});if(t.scene.add(c.normalizedHumanBonesRoot),this.helperRoot){let d=new Cn(c);this.helperRoot.add(d),d.renderOrder=this.helperRoot.renderOrder}return c})}_v0Import(t){return Re(this,null,function*(){var e;let o=(e=this.parser.json.extensions)==null?void 0:e.VRM;if(!o)return null;let r=o.humanoid;if(!r)return null;let i={};r.humanBones!=null&&(yield Promise.all(r.humanBones.map(s=>Re(this,null,function*(){let l=s.bone,a=s.node;if(l==null||a==null)return;if(a<0){console.warn(`A glTF node index for the humanoid bone ${l} is negative (${a}), ignoring this bone.`);return}let c=yield this.parser.getDependency("node",a);if(c==null){console.warn(`A glTF node bound to the humanoid bone ${l} (index = ${a}) does not exist`);return}let d=In[l],u=d??l;if(i[u]!=null){console.warn(`Multiple bone entries for ${u} detected (index = ${a}), ignoring duplicated entries.`);return}i[u]={node:c}}))));let n=new kn(this._ensureRequiredBonesExist(i),{autoUpdateHumanBones:this.autoUpdateHumanBones});if(t.scene.add(n.normalizedHumanBonesRoot),this.helperRoot){let s=new Cn(n);this.helperRoot.add(s),s.renderOrder=this.helperRoot.renderOrder}return n})}_ensureRequiredBonesExist(t){let e=Object.values(t0).filter(o=>t[o]==null);if(e.length>0)throw new Error(`VRMHumanoidLoaderPlugin: These humanoid bones are required but not exist: ${e.join(", ")}`);return t}},Vn=class extends Do.BufferGeometry{constructor(){super(),this._currentTheta=0,this._currentRadius=0,this.theta=0,this.radius=0,this._currentTheta=0,this._currentRadius=0,this._attrPos=new Do.BufferAttribute(new Float32Array(195),3),this.setAttribute("position",this._attrPos),this._attrIndex=new Do.BufferAttribute(new Uint16Array(189),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1;this._currentTheta!==this.theta&&(this._currentTheta=this.theta,t=!0),this._currentRadius!==this.radius&&(this._currentRadius=this.radius,t=!0),t&&this._buildPosition()}_buildPosition(){this._attrPos.setXYZ(0,0,0,0);for(let t=0;t<64;t++){let e=t/63*this._currentTheta;this._attrPos.setXYZ(t+1,this._currentRadius*Math.sin(e),0,this._currentRadius*Math.cos(e))}this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<63;t++)this._attrIndex.setXYZ(t*3,0,t+1,t+2);this._attrIndex.needsUpdate=!0}},r0=class extends zt.BufferGeometry{constructor(){super(),this.radius=0,this._currentRadius=0,this.tail=new zt.Vector3,this._currentTail=new zt.Vector3,this._attrPos=new zt.BufferAttribute(new Float32Array(294),3),this.setAttribute("position",this._attrPos),this._attrIndex=new zt.BufferAttribute(new Uint16Array(194),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1;this._currentRadius!==this.radius&&(this._currentRadius=this.radius,t=!0),this._currentTail.equals(this.tail)||(this._currentTail.copy(this.tail),t=!0),t&&this._buildPosition()}_buildPosition(){for(let t=0;t<32;t++){let e=t/16*Math.PI;this._attrPos.setXYZ(t,Math.cos(e),Math.sin(e),0),this._attrPos.setXYZ(32+t,0,Math.cos(e),Math.sin(e)),this._attrPos.setXYZ(64+t,Math.sin(e),0,Math.cos(e))}this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.setXYZ(96,0,0,0),this._attrPos.setXYZ(97,this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(64+t*2,32+t,32+e),this._attrIndex.setXY(128+t*2,64+t,64+e)}this._attrIndex.setXY(192,96,97),this._attrIndex.needsUpdate=!0}},Jo=new Be.Quaternion,Un=new Be.Quaternion,Vo=new Be.Vector3,Nn=new Be.Vector3,On=Math.sqrt(2)/2,n0=new Be.Quaternion(0,0,-On,On),s0=new Be.Vector3(0,1,0),a0=class extends Be.Group{constructor(t){super(),this.matrixAutoUpdate=!1,this.vrmLookAt=t;{let e=new Vn;e.radius=.5;let o=new Be.MeshBasicMaterial({color:65280,transparent:!0,opacity:.5,side:Be.DoubleSide,depthTest:!1,depthWrite:!1});this._meshPitch=new Be.Mesh(e,o),this.add(this._meshPitch)}{let e=new Vn;e.radius=.5;let o=new Be.MeshBasicMaterial({color:16711680,transparent:!0,opacity:.5,side:Be.DoubleSide,depthTest:!1,depthWrite:!1});this._meshYaw=new Be.Mesh(e,o),this.add(this._meshYaw)}{let e=new r0;e.radius=.1;let o=new Be.LineBasicMaterial({color:16777215,depthTest:!1,depthWrite:!1});this._lineTarget=new Be.LineSegments(e,o),this._lineTarget.frustumCulled=!1,this.add(this._lineTarget)}}dispose(){this._meshYaw.geometry.dispose(),this._meshYaw.material.dispose(),this._meshPitch.geometry.dispose(),this._meshPitch.material.dispose(),this._lineTarget.geometry.dispose(),this._lineTarget.material.dispose()}updateMatrixWorld(t){let e=Be.MathUtils.DEG2RAD*this.vrmLookAt.yaw;this._meshYaw.geometry.theta=e,this._meshYaw.geometry.update();let o=Be.MathUtils.DEG2RAD*this.vrmLookAt.pitch;this._meshPitch.geometry.theta=o,this._meshPitch.geometry.update(),this.vrmLookAt.getLookAtWorldPosition(Vo),this.vrmLookAt.getLookAtWorldQuaternion(Jo),Jo.multiply(this.vrmLookAt.getFaceFrontQuaternion(Un)),this._meshYaw.position.copy(Vo),this._meshYaw.quaternion.copy(Jo),this._meshPitch.position.copy(Vo),this._meshPitch.quaternion.copy(Jo),this._meshPitch.quaternion.multiply(Un.setFromAxisAngle(s0,e)),this._meshPitch.quaternion.multiply(n0);let{target:r,autoUpdate:i}=this.vrmLookAt;r!=null&&i&&(r.getWorldPosition(Nn).sub(Vo),this._lineTarget.geometry.tail.copy(Nn),this._lineTarget.geometry.update(),this._lineTarget.position.copy(Vo)),super.updateMatrixWorld(t)}},l0=new Sr.Vector3,c0=new Sr.Vector3;function Mr(t,e){return t.matrixWorld.decompose(l0,e,c0),e}function oi(t){return[Math.atan2(-t.z,t.x),Math.atan2(t.y,Math.sqrt(t.x*t.x+t.z*t.z))]}function Bn(t){let e=Math.round(t/2/Math.PI);return t-2*Math.PI*e}var Dn=new Ge.Vector3(0,0,1),d0=new Ge.Vector3,u0=new Ge.Vector3,f0=new Ge.Vector3,h0=new Ge.Quaternion,lr=new Ge.Quaternion,Fn=new Ge.Quaternion,p0=new Ge.Quaternion,cr=new Ge.Euler,ys=class bs{constructor(e,o){this.offsetFromHeadBone=new Ge.Vector3,this.autoUpdate=!0,this.faceFront=new Ge.Vector3(0,0,1),this.humanoid=e,this.applier=o,this._yaw=0,this._pitch=0,this._needsUpdate=!0,this._restHeadWorldQuaternion=this.getLookAtWorldQuaternion(new Ge.Quaternion)}get yaw(){return this._yaw}set yaw(e){this._yaw=e,this._needsUpdate=!0}get pitch(){return this._pitch}set pitch(e){this._pitch=e,this._needsUpdate=!0}get euler(){return console.warn("VRMLookAt: euler is deprecated. use getEuler() instead."),this.getEuler(new Ge.Euler)}getEuler(e){return e.set(Ge.MathUtils.DEG2RAD*this._pitch,Ge.MathUtils.DEG2RAD*this._yaw,0,"YXZ")}copy(e){if(this.humanoid!==e.humanoid)throw new Error("VRMLookAt: humanoid must be same in order to copy");return this.offsetFromHeadBone.copy(e.offsetFromHeadBone),this.applier=e.applier,this.autoUpdate=e.autoUpdate,this.target=e.target,this.faceFront.copy(e.faceFront),this}clone(){return new bs(this.humanoid,this.applier).copy(this)}reset(){this._yaw=0,this._pitch=0,this._needsUpdate=!0}getLookAtWorldPosition(e){let o=this.humanoid.getRawBoneNode("head");return e.copy(this.offsetFromHeadBone).applyMatrix4(o.matrixWorld)}getLookAtWorldQuaternion(e){let o=this.humanoid.getRawBoneNode("head");return Mr(o,e)}getFaceFrontQuaternion(e){if(this.faceFront.distanceToSquared(Dn)<.01)return e.copy(this._restHeadWorldQuaternion).invert();let[o,r]=oi(this.faceFront);return cr.set(0,.5*Math.PI+o,r,"YZX"),e.setFromEuler(cr).premultiply(p0.copy(this._restHeadWorldQuaternion).invert())}getLookAtWorldDirection(e){return this.getLookAtWorldQuaternion(lr),this.getFaceFrontQuaternion(Fn),e.copy(Dn).applyQuaternion(lr).applyQuaternion(Fn).applyEuler(this.getEuler(cr))}lookAt(e){let o=h0.copy(this._restHeadWorldQuaternion).multiply(ps(this.getLookAtWorldQuaternion(lr))),r=this.getLookAtWorldPosition(u0),i=f0.copy(e).sub(r).applyQuaternion(o).normalize(),[n,s]=oi(this.faceFront),[l,a]=oi(i),c=Bn(l-n),d=Bn(s-a);this._yaw=Ge.MathUtils.RAD2DEG*c,this._pitch=Ge.MathUtils.RAD2DEG*d,this._needsUpdate=!0}update(e){this.target!=null&&this.autoUpdate&&this.lookAt(this.target.getWorldPosition(d0)),this._needsUpdate&&(this._needsUpdate=!1,this.applier.applyYawPitch(this._yaw,this._pitch))}};ys.EULER_ORDER="YXZ";var m0=ys,g0=new ze.Vector3(0,0,1),vt=new ze.Quaternion,uo=new ze.Quaternion,dt=new ze.Euler(0,0,0,"YXZ"),ii=class{constructor(t,e,o,r,i){this.humanoid=t,this.rangeMapHorizontalInner=e,this.rangeMapHorizontalOuter=o,this.rangeMapVerticalDown=r,this.rangeMapVerticalUp=i,this.faceFront=new ze.Vector3(0,0,1),this._restQuatLeftEye=new ze.Quaternion,this._restQuatRightEye=new ze.Quaternion,this._restLeftEyeParentWorldQuat=new ze.Quaternion,this._restRightEyeParentWorldQuat=new ze.Quaternion;let n=this.humanoid.getRawBoneNode("leftEye"),s=this.humanoid.getRawBoneNode("rightEye");n&&(this._restQuatLeftEye.copy(n.quaternion),Mr(n.parent,this._restLeftEyeParentWorldQuat)),s&&(this._restQuatRightEye.copy(s.quaternion),Mr(s.parent,this._restRightEyeParentWorldQuat))}applyYawPitch(t,e){let o=this.humanoid.getRawBoneNode("leftEye"),r=this.humanoid.getRawBoneNode("rightEye"),i=this.humanoid.getNormalizedBoneNode("leftEye"),n=this.humanoid.getNormalizedBoneNode("rightEye");o&&(e<0?dt.x=-ze.MathUtils.DEG2RAD*this.rangeMapVerticalDown.map(-e):dt.x=ze.MathUtils.DEG2RAD*this.rangeMapVerticalUp.map(e),t<0?dt.y=-ze.MathUtils.DEG2RAD*this.rangeMapHorizontalInner.map(-t):dt.y=ze.MathUtils.DEG2RAD*this.rangeMapHorizontalOuter.map(t),vt.setFromEuler(dt),this._getWorldFaceFrontQuat(uo),i.quaternion.copy(uo).multiply(vt).multiply(uo.invert()),vt.copy(this._restLeftEyeParentWorldQuat),o.quaternion.copy(i.quaternion).multiply(vt).premultiply(vt.invert()).multiply(this._restQuatLeftEye)),r&&(e<0?dt.x=-ze.MathUtils.DEG2RAD*this.rangeMapVerticalDown.map(-e):dt.x=ze.MathUtils.DEG2RAD*this.rangeMapVerticalUp.map(e),t<0?dt.y=-ze.MathUtils.DEG2RAD*this.rangeMapHorizontalOuter.map(-t):dt.y=ze.MathUtils.DEG2RAD*this.rangeMapHorizontalInner.map(t),vt.setFromEuler(dt),this._getWorldFaceFrontQuat(uo),n.quaternion.copy(uo).multiply(vt).multiply(uo.invert()),vt.copy(this._restRightEyeParentWorldQuat),r.quaternion.copy(n.quaternion).multiply(vt).premultiply(vt.invert()).multiply(this._restQuatRightEye))}lookAt(t){console.warn("VRMLookAtBoneApplier: lookAt() is deprecated. use apply() instead.");let e=ze.MathUtils.RAD2DEG*t.y,o=ze.MathUtils.RAD2DEG*t.x;this.applyYawPitch(e,o)}_getWorldFaceFrontQuat(t){if(this.faceFront.distanceToSquared(g0)<.01)return t.identity();let[e,o]=oi(this.faceFront);return dt.set(0,.5*Math.PI+e,o,"YZX"),t.setFromEuler(dt)}};ii.type="bone";var wr=class{constructor(t,e,o,r,i){this.expressions=t,this.rangeMapHorizontalInner=e,this.rangeMapHorizontalOuter=o,this.rangeMapVerticalDown=r,this.rangeMapVerticalUp=i}applyYawPitch(t,e){e<0?(this.expressions.setValue("lookDown",0),this.expressions.setValue("lookUp",this.rangeMapVerticalUp.map(-e))):(this.expressions.setValue("lookUp",0),this.expressions.setValue("lookDown",this.rangeMapVerticalDown.map(e))),t<0?(this.expressions.setValue("lookLeft",0),this.expressions.setValue("lookRight",this.rangeMapHorizontalOuter.map(-t))):(this.expressions.setValue("lookRight",0),this.expressions.setValue("lookLeft",this.rangeMapHorizontalOuter.map(t)))}lookAt(t){console.warn("VRMLookAtBoneApplier: lookAt() is deprecated. use apply() instead.");let e=br.MathUtils.RAD2DEG*t.y,o=br.MathUtils.RAD2DEG*t.x;this.applyYawPitch(e,o)}};wr.type="expression";var zn=class{constructor(t,e){this.inputMaxValue=t,this.outputScale=e}map(t){return this.outputScale*ss(t/this.inputMaxValue)}},y0=new Set(["1.0","1.0-beta"]),ei=.01,b0=class{get name(){return"VRMLookAtLoaderPlugin"}constructor(t,e){this.parser=t,this.helperRoot=e?.helperRoot}afterRoot(t){return Re(this,null,function*(){let e=t.userData.vrmHumanoid;if(e===null)return;if(e===void 0)throw new Error("VRMLookAtLoaderPlugin: vrmHumanoid is undefined. VRMHumanoidLoaderPlugin have to be used first");let o=t.userData.vrmExpressionManager;if(o!==null){if(o===void 0)throw new Error("VRMLookAtLoaderPlugin: vrmExpressionManager is undefined. VRMExpressionLoaderPlugin have to be used first");t.userData.vrmLookAt=yield this._import(t,e,o)}})}_import(t,e,o){return Re(this,null,function*(){if(e==null||o==null)return null;let r=yield this._v1Import(t,e,o);return r||(yield this._v0Import(t,e,o))||null})}_v1Import(t,e,o){return Re(this,null,function*(){var r,i,n;let s=this.parser.json;if(((r=s.extensionsUsed)==null?void 0:r.indexOf("VRMC_vrm"))===-1)return null;let l=(i=s.extensions)==null?void 0:i.VRMC_vrm;if(!l)return null;let a=l.specVersion;if(!y0.has(a))return console.warn(`VRMLookAtLoaderPlugin: Unknown VRMC_vrm specVersion "${a}"`),null;let c=l.lookAt;if(!c)return null;let d=c.type==="expression"?1:10,u=this._v1ImportRangeMap(c.rangeMapHorizontalInner,d),f=this._v1ImportRangeMap(c.rangeMapHorizontalOuter,d),h=this._v1ImportRangeMap(c.rangeMapVerticalDown,d),g=this._v1ImportRangeMap(c.rangeMapVerticalUp,d),p;c.type==="expression"?p=new wr(o,u,f,h,g):p=new ii(e,u,f,h,g);let m=this._importLookAt(e,p);return m.offsetFromHeadBone.fromArray((n=c.offsetFromHeadBone)!=null?n:[0,.06,0]),m})}_v1ImportRangeMap(t,e){var o,r;let i=(o=t?.inputMaxValue)!=null?o:90,n=(r=t?.outputScale)!=null?r:e;return i<ei&&(console.warn("VRMLookAtLoaderPlugin: inputMaxValue of a range map is too small. Consider reviewing the range map!"),i=ei),new zn(i,n)}_v0Import(t,e,o){return Re(this,null,function*(){var r,i,n,s;let l=(r=this.parser.json.extensions)==null?void 0:r.VRM;if(!l)return null;let a=l.firstPerson;if(!a)return null;let c=a.lookAtTypeName==="BlendShape"?1:10,d=this._v0ImportDegreeMap(a.lookAtHorizontalInner,c),u=this._v0ImportDegreeMap(a.lookAtHorizontalOuter,c),f=this._v0ImportDegreeMap(a.lookAtVerticalDown,c),h=this._v0ImportDegreeMap(a.lookAtVerticalUp,c),g;a.lookAtTypeName==="BlendShape"?g=new wr(o,d,u,f,h):g=new ii(e,d,u,f,h);let p=this._importLookAt(e,g);return a.firstPersonBoneOffset?p.offsetFromHeadBone.set((i=a.firstPersonBoneOffset.x)!=null?i:0,(n=a.firstPersonBoneOffset.y)!=null?n:.06,-((s=a.firstPersonBoneOffset.z)!=null?s:0)):p.offsetFromHeadBone.set(0,.06,0),p.faceFront.set(0,0,-1),g instanceof ii&&g.faceFront.set(0,0,-1),p})}_v0ImportDegreeMap(t,e){var o,r;let i=t?.curve;JSON.stringify(i)!=="[0,0,0,1,1,1,1,0]"&&console.warn("Curves of LookAtDegreeMap defined in VRM 0.0 are not supported");let n=(o=t?.xRange)!=null?o:90,s=(r=t?.yRange)!=null?r:e;return n<ei&&(console.warn("VRMLookAtLoaderPlugin: xRange of a degree map is too small. Consider reviewing the degree map!"),n=ei),new zn(n,s)}_importLookAt(t,e){let o=new m0(t,e);if(this.helperRoot){let r=new a0(o);this.helperRoot.add(r),r.renderOrder=this.helperRoot.renderOrder}return o}};function x0(t,e){return typeof t!="string"||t===""?"":(/^https?:\/\//i.test(e)&&/^\//.test(t)&&(e=e.replace(/(^https?:\/\/[^/]+).*/i,"$1")),/^(https?:)?\/\//i.test(t)||/^data:.*,.*$/i.test(t)||/^blob:.*$/i.test(t)?t:e+t)}var v0=new Set(["1.0","1.0-beta"]),M0=class{get name(){return"VRMMetaLoaderPlugin"}constructor(t,e){var o,r,i;this.parser=t,this.needThumbnailImage=(o=e?.needThumbnailImage)!=null?o:!1,this.acceptLicenseUrls=(r=e?.acceptLicenseUrls)!=null?r:["https://vrm.dev/licenses/1.0/"],this.acceptV0Meta=(i=e?.acceptV0Meta)!=null?i:!0}afterRoot(t){return Re(this,null,function*(){t.userData.vrmMeta=yield this._import(t)})}_import(t){return Re(this,null,function*(){let e=yield this._v1Import(t);if(e!=null)return e;let o=yield this._v0Import(t);return o??null})}_v1Import(t){return Re(this,null,function*(){var e,o,r;let i=this.parser.json;if(((e=i.extensionsUsed)==null?void 0:e.indexOf("VRMC_vrm"))===-1)return null;let n=(o=i.extensions)==null?void 0:o.VRMC_vrm;if(n==null)return null;let s=n.specVersion;if(!v0.has(s))return console.warn(`VRMMetaLoaderPlugin: Unknown VRMC_vrm specVersion "${s}"`),null;let l=n.meta;if(!l)return null;let a=l.licenseUrl;if(!new Set(this.acceptLicenseUrls).has(a))throw new Error(`VRMMetaLoaderPlugin: The license url "${a}" is not accepted`);let c;return this.needThumbnailImage&&l.thumbnailImage!=null&&(c=(r=yield this._extractGLTFImage(l.thumbnailImage))!=null?r:void 0),{metaVersion:"1",name:l.name,version:l.version,authors:l.authors,copyrightInformation:l.copyrightInformation,contactInformation:l.contactInformation,references:l.references,thirdPartyLicenses:l.thirdPartyLicenses,thumbnailImage:c,licenseUrl:l.licenseUrl,avatarPermission:l.avatarPermission,allowExcessivelyViolentUsage:l.allowExcessivelyViolentUsage,allowExcessivelySexualUsage:l.allowExcessivelySexualUsage,commercialUsage:l.commercialUsage,allowPoliticalOrReligiousUsage:l.allowPoliticalOrReligiousUsage,allowAntisocialOrHateUsage:l.allowAntisocialOrHateUsage,creditNotation:l.creditNotation,allowRedistribution:l.allowRedistribution,modification:l.modification,otherLicenseUrl:l.otherLicenseUrl}})}_v0Import(t){return Re(this,null,function*(){var e;let o=(e=this.parser.json.extensions)==null?void 0:e.VRM;if(!o)return null;let r=o.meta;if(!r)return null;if(!this.acceptV0Meta)throw new Error("VRMMetaLoaderPlugin: Attempted to load VRM0.0 meta but acceptV0Meta is false");let i;return this.needThumbnailImage&&r.texture!=null&&r.texture!==-1&&(i=yield this.parser.getDependency("texture",r.texture)),{metaVersion:"0",allowedUserName:r.allowedUserName,author:r.author,commercialUssageName:r.commercialUssageName,contactInformation:r.contactInformation,licenseName:r.licenseName,otherLicenseUrl:r.otherLicenseUrl,otherPermissionUrl:r.otherPermissionUrl,reference:r.reference,sexualUssageName:r.sexualUssageName,texture:i??void 0,title:r.title,version:r.version,violentUssageName:r.violentUssageName}})}_extractGLTFImage(t){return Re(this,null,function*(){var e;let o=(e=this.parser.json.images)==null?void 0:e[t];if(o==null)return console.warn(`VRMMetaLoaderPlugin: Attempt to use images[${t}] of glTF as a thumbnail but the image doesn't exist`),null;let r=o.uri;if(o.bufferView!=null){let i=yield this.parser.getDependency("bufferView",o.bufferView),n=new Blob([i],{type:o.mimeType});r=URL.createObjectURL(n)}return r==null?(console.warn(`VRMMetaLoaderPlugin: Attempt to use images[${t}] of glTF as a thumbnail but the image couldn't load properly`),null):yield new rs.ImageLoader().loadAsync(x0(r,this.parser.options.path)).catch(i=>(console.error(i),console.warn("VRMMetaLoaderPlugin: Failed to load a thumbnail image"),null))})}},w0=class{constructor(t){this.scene=t.scene,this.meta=t.meta,this.humanoid=t.humanoid,this.expressionManager=t.expressionManager,this.firstPerson=t.firstPerson,this.lookAt=t.lookAt}update(t){this.humanoid.update(),this.lookAt&&this.lookAt.update(t),this.expressionManager&&this.expressionManager.update()}};var T0=class extends w0{constructor(t){super(t),this.materials=t.materials,this.springBoneManager=t.springBoneManager,this.nodeConstraintManager=t.nodeConstraintManager}update(t){super.update(t),this.nodeConstraintManager&&this.nodeConstraintManager.update(),this.springBoneManager&&this.springBoneManager.update(t),this.materials&&this.materials.forEach(e=>{e.update&&e.update(t)})}},_0=Object.defineProperty,Hn=Object.getOwnPropertySymbols,A0=Object.prototype.hasOwnProperty,S0=Object.prototype.propertyIsEnumerable,Wn=(t,e,o)=>e in t?_0(t,e,{enumerable:!0,configurable:!0,writable:!0,value:o}):t[e]=o,jn=(t,e)=>{for(var o in e||(e={}))A0.call(e,o)&&Wn(t,o,e[o]);if(Hn)for(var o of Hn(e))S0.call(e,o)&&Wn(t,o,e[o]);return t},to=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),L0={"":3e3,srgb:3001};function R0(t,e){parseInt(vs.REVISION,10)>=152?t.colorSpace=e:t.encoding=L0[e]}var P0=class{get pending(){return Promise.all(this._pendings)}constructor(t,e){this._parser=t,this._materialParams=e,this._pendings=[]}assignPrimitive(t,e){e!=null&&(this._materialParams[t]=e)}assignColor(t,e,o){if(e!=null){let r=new xs.Color().fromArray(e);o&&r.convertSRGBToLinear(),this._materialParams[t]=r}}assignTexture(t,e,o){return to(this,null,function*(){let r=to(this,null,function*(){if(e!=null){let i=yield this._parser.assignTexture(this._materialParams,t,e);if(i==null){console.warn("GLTFMToonMaterialParamsAssignHelper: Failed to load texture. The rendering result may be wrong");return}o&&R0(i,"srgb")}});return this._pendings.push(r),r})}assignTextureByIndex(t,e,o){return to(this,null,function*(){return this.assignTexture(t,e!=null?{index:e}:void 0,o)})}},C0=`// #define PHONG

varying vec3 vViewPosition;

#ifndef FLAT_SHADED
  varying vec3 vNormal;
#endif

#include <common>

// #include <uv_pars_vertex>
#ifdef MTOON_USE_UV
  varying vec2 vUv;

  // COMPAT: pre-r151 uses a common uvTransform
  #if THREE_VRM_THREE_REVISION < 151
    uniform mat3 uvTransform;
  #endif
#endif

// #include <uv2_pars_vertex>
// COMAPT: pre-r151 uses uv2 for lightMap and aoMap
#if THREE_VRM_THREE_REVISION < 151
  #if defined( USE_LIGHTMAP ) || defined( USE_AOMAP )
    attribute vec2 uv2;
    varying vec2 vUv2;
    uniform mat3 uv2Transform;
  #endif
#endif

// #include <displacementmap_pars_vertex>
// #include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>

#ifdef USE_OUTLINEWIDTHMULTIPLYTEXTURE
  uniform sampler2D outlineWidthMultiplyTexture;
  uniform mat3 outlineWidthMultiplyTextureUvTransform;
#endif

uniform float outlineWidthFactor;

void main() {

  // #include <uv_vertex>
  #ifdef MTOON_USE_UV
    // COMPAT: pre-r151 uses a common uvTransform
    #if THREE_VRM_THREE_REVISION >= 151
      vUv = uv;
    #else
      vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
    #endif
  #endif

  // #include <uv2_vertex>
  // COMAPT: pre-r151 uses uv2 for lightMap and aoMap
  #if THREE_VRM_THREE_REVISION < 151
    #if defined( USE_LIGHTMAP ) || defined( USE_AOMAP )
      vUv2 = ( uv2Transform * vec3( uv2, 1 ) ).xy;
    #endif
  #endif

  #include <color_vertex>

  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>

  // we need this to compute the outline properly
  objectNormal = normalize( objectNormal );

  #include <defaultnormal_vertex>

  #ifndef FLAT_SHADED // Normal computed with derivatives when FLAT_SHADED
    vNormal = normalize( transformedNormal );
  #endif

  #include <begin_vertex>

  #include <morphtarget_vertex>
  #include <skinning_vertex>
  // #include <displacementmap_vertex>
  #include <project_vertex>
  #include <logdepthbuf_vertex>
  #include <clipping_planes_vertex>

  vViewPosition = - mvPosition.xyz;

  #ifdef OUTLINE
    float worldNormalLength = length( transformedNormal );
    vec3 outlineOffset = outlineWidthFactor * worldNormalLength * objectNormal;

    #ifdef USE_OUTLINEWIDTHMULTIPLYTEXTURE
      vec2 outlineWidthMultiplyTextureUv = ( outlineWidthMultiplyTextureUvTransform * vec3( vUv, 1 ) ).xy;
      float outlineTex = texture2D( outlineWidthMultiplyTexture, outlineWidthMultiplyTextureUv ).g;
      outlineOffset *= outlineTex;
    #endif

    #ifdef OUTLINE_WIDTH_SCREEN
      outlineOffset *= vViewPosition.z / projectionMatrix[ 1 ].y;
    #endif

    gl_Position = projectionMatrix * modelViewMatrix * vec4( outlineOffset + transformed, 1.0 );

    gl_Position.z += 1E-6 * gl_Position.w; // anti-artifact magic
  #endif

  #include <worldpos_vertex>
  // #include <envmap_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>

}`,E0=`// #define PHONG

uniform vec3 litFactor;

uniform float opacity;

uniform vec3 shadeColorFactor;
#ifdef USE_SHADEMULTIPLYTEXTURE
  uniform sampler2D shadeMultiplyTexture;
  uniform mat3 shadeMultiplyTextureUvTransform;
#endif

uniform float shadingShiftFactor;
uniform float shadingToonyFactor;

#ifdef USE_SHADINGSHIFTTEXTURE
  uniform sampler2D shadingShiftTexture;
  uniform mat3 shadingShiftTextureUvTransform;
  uniform float shadingShiftTextureScale;
#endif

uniform float giEqualizationFactor;

uniform vec3 parametricRimColorFactor;
#ifdef USE_RIMMULTIPLYTEXTURE
  uniform sampler2D rimMultiplyTexture;
  uniform mat3 rimMultiplyTextureUvTransform;
#endif
uniform float rimLightingMixFactor;
uniform float parametricRimFresnelPowerFactor;
uniform float parametricRimLiftFactor;

#ifdef USE_MATCAPTEXTURE
  uniform vec3 matcapFactor;
  uniform sampler2D matcapTexture;
  uniform mat3 matcapTextureUvTransform;
#endif

uniform vec3 emissive;
uniform float emissiveIntensity;

uniform vec3 outlineColorFactor;
uniform float outlineLightingMixFactor;

#ifdef USE_UVANIMATIONMASKTEXTURE
  uniform sampler2D uvAnimationMaskTexture;
  uniform mat3 uvAnimationMaskTextureUvTransform;
#endif

uniform float uvAnimationScrollXOffset;
uniform float uvAnimationScrollYOffset;
uniform float uvAnimationRotationPhase;

#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>

// #include <uv_pars_fragment>
#if ( defined( MTOON_USE_UV ) && !defined( MTOON_UVS_VERTEX_ONLY ) )
  varying vec2 vUv;
#endif

// #include <uv2_pars_fragment>
// COMAPT: pre-r151 uses uv2 for lightMap and aoMap
#if THREE_VRM_THREE_REVISION < 151
  #if defined( USE_LIGHTMAP ) || defined( USE_AOMAP )
    varying vec2 vUv2;
  #endif
#endif

#include <map_pars_fragment>

#ifdef USE_MAP
  uniform mat3 mapUvTransform;
#endif

// #include <alphamap_pars_fragment>

#include <alphatest_pars_fragment>

#include <aomap_pars_fragment>
// #include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>

#ifdef USE_EMISSIVEMAP
  uniform mat3 emissiveMapUvTransform;
#endif

// #include <envmap_common_pars_fragment>
// #include <envmap_pars_fragment>
// #include <cube_uv_reflection_fragment>
#include <fog_pars_fragment>

// #include <bsdfs>
// COMPAT: pre-r151 doesn't have BRDF_Lambert in <common>
#if THREE_VRM_THREE_REVISION < 151
  vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
    return RECIPROCAL_PI * diffuseColor;
  }
#endif

#include <lights_pars_begin>

#include <normal_pars_fragment>

// #include <lights_phong_pars_fragment>
varying vec3 vViewPosition;

struct MToonMaterial {
  vec3 diffuseColor;
  vec3 shadeColor;
  float shadingShift;
};

float linearstep( float a, float b, float t ) {
  return clamp( ( t - a ) / ( b - a ), 0.0, 1.0 );
}

/**
 * Convert NdotL into toon shading factor using shadingShift and shadingToony
 */
float getShading(
  const in float dotNL,
  const in float shadow,
  const in float shadingShift
) {
  float shading = dotNL;
  shading = shading + shadingShift;
  shading = linearstep( -1.0 + shadingToonyFactor, 1.0 - shadingToonyFactor, shading );
  shading *= shadow;
  return shading;
}

/**
 * Mix diffuseColor and shadeColor using shading factor and light color
 */
vec3 getDiffuse(
  const in MToonMaterial material,
  const in float shading,
  in vec3 lightColor
) {
  #ifdef DEBUG_LITSHADERATE
    return vec3( BRDF_Lambert( shading * lightColor ) );
  #endif

  vec3 col = lightColor * BRDF_Lambert( mix( material.shadeColor, material.diffuseColor, shading ) );

  // The "comment out if you want to PBR absolutely" line
  #ifdef V0_COMPAT_SHADE
    col = min( col, material.diffuseColor );
  #endif

  return col;
}

// COMPAT: pre-r156 uses a struct GeometricContext
#if THREE_VRM_THREE_REVISION >= 157
  void RE_Direct_MToon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in MToonMaterial material, const in float shadow, inout ReflectedLight reflectedLight ) {
    float dotNL = clamp( dot( geometryNormal, directLight.direction ), -1.0, 1.0 );
    vec3 irradiance = directLight.color;

    // directSpecular will be used for rim lighting, not an actual specular
    reflectedLight.directSpecular += irradiance;

    irradiance *= dotNL;

    float shading = getShading( dotNL, shadow, material.shadingShift );

    // toon shaded diffuse
    reflectedLight.directDiffuse += getDiffuse( material, shading, directLight.color );
  }

  void RE_IndirectDiffuse_MToon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in MToonMaterial material, inout ReflectedLight reflectedLight ) {
    // indirect diffuse will use diffuseColor, no shadeColor involved
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );

    // directSpecular will be used for rim lighting, not an actual specular
    reflectedLight.directSpecular += irradiance;
  }
#else
  void RE_Direct_MToon( const in IncidentLight directLight, const in GeometricContext geometry, const in MToonMaterial material, const in float shadow, inout ReflectedLight reflectedLight ) {
    float dotNL = clamp( dot( geometry.normal, directLight.direction ), -1.0, 1.0 );
    vec3 irradiance = directLight.color;

    // directSpecular will be used for rim lighting, not an actual specular
    reflectedLight.directSpecular += irradiance;

    irradiance *= dotNL;

    float shading = getShading( dotNL, shadow, material.shadingShift );

    // toon shaded diffuse
    reflectedLight.directDiffuse += getDiffuse( material, shading, directLight.color );
  }

  void RE_IndirectDiffuse_MToon( const in vec3 irradiance, const in GeometricContext geometry, const in MToonMaterial material, inout ReflectedLight reflectedLight ) {
    // indirect diffuse will use diffuseColor, no shadeColor involved
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );

    // directSpecular will be used for rim lighting, not an actual specular
    reflectedLight.directSpecular += irradiance;
  }
#endif

#define RE_Direct RE_Direct_MToon
#define RE_IndirectDiffuse RE_IndirectDiffuse_MToon
#define Material_LightProbeLOD( material ) (0)

#include <shadowmap_pars_fragment>
// #include <bumpmap_pars_fragment>

// #include <normalmap_pars_fragment>
#ifdef USE_NORMALMAP

  uniform sampler2D normalMap;
  uniform mat3 normalMapUvTransform;
  uniform vec2 normalScale;

#endif

// COMPAT: pre-r151
// USE_NORMALMAP_OBJECTSPACE used to be OBJECTSPACE_NORMALMAP in pre-r151
#if defined( USE_NORMALMAP_OBJECTSPACE ) || defined( OBJECTSPACE_NORMALMAP )

  uniform mat3 normalMatrix;

#endif

// COMPAT: pre-r151
// USE_NORMALMAP_TANGENTSPACE used to be TANGENTSPACE_NORMALMAP in pre-r151
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( TANGENTSPACE_NORMALMAP ) )

  // Per-Pixel Tangent Space Normal Mapping
  // http://hacksoflife.blogspot.ch/2009/11/per-pixel-tangent-space-normal-mapping.html

  // three-vrm specific change: it requires \`uv\` as an input in order to support uv scrolls

  // Temporary compat against shader change @ Three.js r126, r151
  #if THREE_VRM_THREE_REVISION >= 151

    mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {

      vec3 q0 = dFdx( eye_pos.xyz );
      vec3 q1 = dFdy( eye_pos.xyz );
      vec2 st0 = dFdx( uv.st );
      vec2 st1 = dFdy( uv.st );

      vec3 N = surf_norm;

      vec3 q1perp = cross( q1, N );
      vec3 q0perp = cross( N, q0 );

      vec3 T = q1perp * st0.x + q0perp * st1.x;
      vec3 B = q1perp * st0.y + q0perp * st1.y;

      float det = max( dot( T, T ), dot( B, B ) );
      float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );

      return mat3( T * scale, B * scale, N );

    }

  #else

    vec3 perturbNormal2Arb( vec2 uv, vec3 eye_pos, vec3 surf_norm, vec3 mapN, float faceDirection ) {

      vec3 q0 = vec3( dFdx( eye_pos.x ), dFdx( eye_pos.y ), dFdx( eye_pos.z ) );
      vec3 q1 = vec3( dFdy( eye_pos.x ), dFdy( eye_pos.y ), dFdy( eye_pos.z ) );
      vec2 st0 = dFdx( uv.st );
      vec2 st1 = dFdy( uv.st );

      vec3 N = normalize( surf_norm );

      vec3 q1perp = cross( q1, N );
      vec3 q0perp = cross( N, q0 );

      vec3 T = q1perp * st0.x + q0perp * st1.x;
      vec3 B = q1perp * st0.y + q0perp * st1.y;

      // three-vrm specific change: Workaround for the issue that happens when delta of uv = 0.0
      // TODO: Is this still required? Or shall I make a PR about it?
      if ( length( T ) == 0.0 || length( B ) == 0.0 ) {
        return surf_norm;
      }

      float det = max( dot( T, T ), dot( B, B ) );
      float scale = ( det == 0.0 ) ? 0.0 : faceDirection * inversesqrt( det );

      return normalize( T * ( mapN.x * scale ) + B * ( mapN.y * scale ) + N * mapN.z );

    }

  #endif

#endif

// #include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>

// == post correction ==========================================================
void postCorrection() {
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  #include <premultiplied_alpha_fragment>
  #include <dithering_fragment>
}

// == main procedure ===========================================================
void main() {
  #include <clipping_planes_fragment>

  vec2 uv = vec2(0.5, 0.5);

  #if ( defined( MTOON_USE_UV ) && !defined( MTOON_UVS_VERTEX_ONLY ) )
    uv = vUv;

    float uvAnimMask = 1.0;
    #ifdef USE_UVANIMATIONMASKTEXTURE
      vec2 uvAnimationMaskTextureUv = ( uvAnimationMaskTextureUvTransform * vec3( uv, 1 ) ).xy;
      uvAnimMask = texture2D( uvAnimationMaskTexture, uvAnimationMaskTextureUv ).b;
    #endif

    float uvRotCos = cos( uvAnimationRotationPhase * uvAnimMask );
    float uvRotSin = sin( uvAnimationRotationPhase * uvAnimMask );
    uv = mat2( uvRotCos, -uvRotSin, uvRotSin, uvRotCos ) * ( uv - 0.5 ) + 0.5;
    uv = uv + vec2( uvAnimationScrollXOffset, uvAnimationScrollYOffset ) * uvAnimMask;
  #endif

  #ifdef DEBUG_UV
    gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
    #if ( defined( MTOON_USE_UV ) && !defined( MTOON_UVS_VERTEX_ONLY ) )
      gl_FragColor = vec4( uv, 0.0, 1.0 );
    #endif
    return;
  #endif

  vec4 diffuseColor = vec4( litFactor, opacity );
  ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
  vec3 totalEmissiveRadiance = emissive * emissiveIntensity;

  #include <logdepthbuf_fragment>

  // #include <map_fragment>
  #ifdef USE_MAP
    vec2 mapUv = ( mapUvTransform * vec3( uv, 1 ) ).xy;
    vec4 sampledDiffuseColor = texture2D( map, mapUv );
    #ifdef DECODE_VIDEO_TEXTURE
      sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
    #endif
    diffuseColor *= sampledDiffuseColor;
  #endif

  // #include <color_fragment>
  #if ( defined( USE_COLOR ) && !defined( IGNORE_VERTEX_COLOR ) )
    diffuseColor.rgb *= vColor;
  #endif

  // #include <alphamap_fragment>

  #include <alphatest_fragment>

  // #include <specularmap_fragment>

  // #include <normal_fragment_begin>
  float faceDirection = gl_FrontFacing ? 1.0 : -1.0;

  #ifdef FLAT_SHADED

    vec3 fdx = dFdx( vViewPosition );
    vec3 fdy = dFdy( vViewPosition );
    vec3 normal = normalize( cross( fdx, fdy ) );

  #else

    vec3 normal = normalize( vNormal );

    #ifdef DOUBLE_SIDED

      normal *= faceDirection;

    #endif

  #endif

  #ifdef USE_NORMALMAP

    vec2 normalMapUv = ( normalMapUvTransform * vec3( uv, 1 ) ).xy;

  #endif

  #ifdef USE_NORMALMAP_TANGENTSPACE

    #ifdef USE_TANGENT

      mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );

    #else

      mat3 tbn = getTangentFrame( - vViewPosition, normal, normalMapUv );

    #endif

    #if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )

      tbn[0] *= faceDirection;
      tbn[1] *= faceDirection;

    #endif

  #endif

  #ifdef USE_CLEARCOAT_NORMALMAP

    #ifdef USE_TANGENT

      mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );

    #else

      mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );

    #endif

    #if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )

      tbn2[0] *= faceDirection;
      tbn2[1] *= faceDirection;

    #endif

  #endif

  // non perturbed normal for clearcoat among others

  vec3 nonPerturbedNormal = normal;

  #ifdef OUTLINE
    normal *= -1.0;
  #endif

  // #include <normal_fragment_maps>

  // COMPAT: pre-r151
  // USE_NORMALMAP_OBJECTSPACE used to be OBJECTSPACE_NORMALMAP in pre-r151
  #if defined( USE_NORMALMAP_OBJECTSPACE ) || defined( OBJECTSPACE_NORMALMAP )

    normal = texture2D( normalMap, normalMapUv ).xyz * 2.0 - 1.0; // overrides both flatShading and attribute normals

    #ifdef FLIP_SIDED

      normal = - normal;

    #endif

    #ifdef DOUBLE_SIDED

      normal = normal * faceDirection;

    #endif

    normal = normalize( normalMatrix * normal );

  // COMPAT: pre-r151
  // USE_NORMALMAP_TANGENTSPACE used to be TANGENTSPACE_NORMALMAP in pre-r151
  #elif defined( USE_NORMALMAP_TANGENTSPACE ) || defined( TANGENTSPACE_NORMALMAP )

    vec3 mapN = texture2D( normalMap, normalMapUv ).xyz * 2.0 - 1.0;
    mapN.xy *= normalScale;

    // COMPAT: pre-r151
    #if THREE_VRM_THREE_REVISION >= 151 || defined( USE_TANGENT )

      normal = normalize( tbn * mapN );

    #else

      normal = perturbNormal2Arb( uv, -vViewPosition, normal, mapN, faceDirection );

    #endif

  #endif

  // #include <emissivemap_fragment>
  #ifdef USE_EMISSIVEMAP
    vec2 emissiveMapUv = ( emissiveMapUvTransform * vec3( uv, 1 ) ).xy;
    totalEmissiveRadiance *= texture2D( emissiveMap, emissiveMapUv ).rgb;
  #endif

  #ifdef DEBUG_NORMAL
    gl_FragColor = vec4( 0.5 + 0.5 * normal, 1.0 );
    return;
  #endif

  // -- MToon: lighting --------------------------------------------------------
  // accumulation
  // #include <lights_phong_fragment>
  MToonMaterial material;

  material.diffuseColor = diffuseColor.rgb;

  material.shadeColor = shadeColorFactor;
  #ifdef USE_SHADEMULTIPLYTEXTURE
    vec2 shadeMultiplyTextureUv = ( shadeMultiplyTextureUvTransform * vec3( uv, 1 ) ).xy;
    material.shadeColor *= texture2D( shadeMultiplyTexture, shadeMultiplyTextureUv ).rgb;
  #endif

  #if ( defined( USE_COLOR ) && !defined( IGNORE_VERTEX_COLOR ) )
    material.shadeColor.rgb *= vColor;
  #endif

  material.shadingShift = shadingShiftFactor;
  #ifdef USE_SHADINGSHIFTTEXTURE
    vec2 shadingShiftTextureUv = ( shadingShiftTextureUvTransform * vec3( uv, 1 ) ).xy;
    material.shadingShift += texture2D( shadingShiftTexture, shadingShiftTextureUv ).r * shadingShiftTextureScale;
  #endif

  // #include <lights_fragment_begin>

  // MToon Specific changes:
  // Since we want to take shadows into account of shading instead of irradiance,
  // we had to modify the codes that multiplies the results of shadowmap into color of direct lights.

  // COMPAT: pre-r156 uses a struct GeometricContext
  #if THREE_VRM_THREE_REVISION >= 157
    vec3 geometryPosition = - vViewPosition;
    vec3 geometryNormal = normal;
    vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );

    vec3 geometryClearcoatNormal;

    #ifdef USE_CLEARCOAT

      geometryClearcoatNormal = clearcoatNormal;

    #endif
  #else
    GeometricContext geometry;

    geometry.position = - vViewPosition;
    geometry.normal = normal;
    geometry.viewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );

    #ifdef USE_CLEARCOAT

      geometry.clearcoatNormal = clearcoatNormal;

    #endif
  #endif

  IncidentLight directLight;

  // since these variables will be used in unrolled loop, we have to define in prior
  float shadow;

  #if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )

    PointLight pointLight;
    #if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
    PointLightShadow pointLightShadow;
    #endif

    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {

      pointLight = pointLights[ i ];

      // COMPAT: pre-r156 uses a struct GeometricContext
      #if THREE_VRM_THREE_REVISION >= 157
        getPointLightInfo( pointLight, geometryPosition, directLight );
      #else
        getPointLightInfo( pointLight, geometry, directLight );
      #endif

      shadow = 1.0;
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
      pointLightShadow = pointLightShadows[ i ];
      // COMPAT: pre-r166
      // r166 introduced shadowIntensity
      #if THREE_VRM_THREE_REVISION >= 166
        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
      #else
        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
      #endif
      #endif

      // COMPAT: pre-r156 uses a struct GeometricContext
      #if THREE_VRM_THREE_REVISION >= 157
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, shadow, reflectedLight );
      #else
        RE_Direct( directLight, geometry, material, shadow, reflectedLight );
      #endif

    }
    #pragma unroll_loop_end

  #endif

  #if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )

    SpotLight spotLight;
    // COMPAT: pre-r144 uses NUM_SPOT_LIGHT_SHADOWS, r144+ uses NUM_SPOT_LIGHT_COORDS
    #if THREE_VRM_THREE_REVISION >= 144
      #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_COORDS > 0
      SpotLightShadow spotLightShadow;
      #endif
    #elif defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
    SpotLightShadow spotLightShadow;
    #endif

    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {

      spotLight = spotLights[ i ];

      // COMPAT: pre-r156 uses a struct GeometricContext
      #if THREE_VRM_THREE_REVISION >= 157
        getSpotLightInfo( spotLight, geometryPosition, directLight );
      #else
        getSpotLightInfo( spotLight, geometry, directLight );
      #endif

      shadow = 1.0;
      // COMPAT: pre-r144 uses NUM_SPOT_LIGHT_SHADOWS and vSpotShadowCoord, r144+ uses NUM_SPOT_LIGHT_COORDS and vSpotLightCoord
      // COMPAT: pre-r166 does not have shadowIntensity, r166+ has shadowIntensity
      #if THREE_VRM_THREE_REVISION >= 166
        #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_COORDS )
        spotLightShadow = spotLightShadows[ i ];
        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
        #endif
      #elif THREE_VRM_THREE_REVISION >= 144
        #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_COORDS )
        spotLightShadow = spotLightShadows[ i ];
        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
        #endif
      #elif defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
      spotLightShadow = spotLightShadows[ i ];
      shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotShadowCoord[ i ] ) : 1.0;
      #endif

      // COMPAT: pre-r156 uses a struct GeometricContext
      #if THREE_VRM_THREE_REVISION >= 157
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, shadow, reflectedLight );
      #else
        RE_Direct( directLight, geometry, material, shadow, reflectedLight );
      #endif

    }
    #pragma unroll_loop_end

  #endif

  #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )

    DirectionalLight directionalLight;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow directionalLightShadow;
    #endif

    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {

      directionalLight = directionalLights[ i ];

      // COMPAT: pre-r156 uses a struct GeometricContext
      #if THREE_VRM_THREE_REVISION >= 157
        getDirectionalLightInfo( directionalLight, directLight );
      #else
        getDirectionalLightInfo( directionalLight, geometry, directLight );
      #endif

      shadow = 1.0;
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
      directionalLightShadow = directionalLightShadows[ i ];
      // COMPAT: pre-r166
      // r166 introduced shadowIntensity
      #if THREE_VRM_THREE_REVISION >= 166
        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
      #else
        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
      #endif
      #endif

      // COMPAT: pre-r156 uses a struct GeometricContext
      #if THREE_VRM_THREE_REVISION >= 157
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, shadow, reflectedLight );
      #else
        RE_Direct( directLight, geometry, material, shadow, reflectedLight );
      #endif

    }
    #pragma unroll_loop_end

  #endif

  // #if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )

  //   RectAreaLight rectAreaLight;

  //   #pragma unroll_loop_start
  //   for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {

  //     rectAreaLight = rectAreaLights[ i ];
  //     RE_Direct_RectArea( rectAreaLight, geometry, material, reflectedLight );

  //   }
  //   #pragma unroll_loop_end

  // #endif

  #if defined( RE_IndirectDiffuse )

    vec3 iblIrradiance = vec3( 0.0 );

    vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );

    // COMPAT: pre-r156 uses a struct GeometricContext
    // COMPAT: pre-r156 doesn't have a define USE_LIGHT_PROBES
    #if THREE_VRM_THREE_REVISION >= 157
      #if defined( USE_LIGHT_PROBES )
        irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
      #endif
    #else
      irradiance += getLightProbeIrradiance( lightProbe, geometry.normal );
    #endif

    #if ( NUM_HEMI_LIGHTS > 0 )

      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {

        // COMPAT: pre-r156 uses a struct GeometricContext
        #if THREE_VRM_THREE_REVISION >= 157
          irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
        #else
          irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometry.normal );
        #endif

      }
      #pragma unroll_loop_end

    #endif

  #endif

  // #if defined( RE_IndirectSpecular )

  //   vec3 radiance = vec3( 0.0 );
  //   vec3 clearcoatRadiance = vec3( 0.0 );

  // #endif

  #include <lights_fragment_maps>
  #include <lights_fragment_end>

  // modulation
  #include <aomap_fragment>

  vec3 col = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;

  #ifdef DEBUG_LITSHADERATE
    gl_FragColor = vec4( col, diffuseColor.a );
    postCorrection();
    return;
  #endif

  // -- MToon: rim lighting -----------------------------------------
  vec3 viewDir = normalize( vViewPosition );

  #ifndef PHYSICALLY_CORRECT_LIGHTS
    reflectedLight.directSpecular /= PI;
  #endif
  vec3 rimMix = mix( vec3( 1.0 ), reflectedLight.directSpecular, rimLightingMixFactor );

  vec3 rim = parametricRimColorFactor * pow( saturate( 1.0 - dot( viewDir, normal ) + parametricRimLiftFactor ), parametricRimFresnelPowerFactor );

  #ifdef USE_MATCAPTEXTURE
    {
      vec3 x = normalize( vec3( viewDir.z, 0.0, -viewDir.x ) );
      vec3 y = cross( viewDir, x ); // guaranteed to be normalized
      vec2 sphereUv = 0.5 + 0.5 * vec2( dot( x, normal ), -dot( y, normal ) );
      sphereUv = ( matcapTextureUvTransform * vec3( sphereUv, 1 ) ).xy;
      vec3 matcap = texture2D( matcapTexture, sphereUv ).rgb;
      rim += matcapFactor * matcap;
    }
  #endif

  #ifdef USE_RIMMULTIPLYTEXTURE
    vec2 rimMultiplyTextureUv = ( rimMultiplyTextureUvTransform * vec3( uv, 1 ) ).xy;
    rim *= texture2D( rimMultiplyTexture, rimMultiplyTextureUv ).rgb;
  #endif

  col += rimMix * rim;

  // -- MToon: Emission --------------------------------------------------------
  col += totalEmissiveRadiance;

  // #include <envmap_fragment>

  // -- Almost done! -----------------------------------------------------------
  #if defined( OUTLINE )
    col = outlineColorFactor.rgb * mix( vec3( 1.0 ), col, outlineLightingMixFactor );
  #endif

  #ifdef OPAQUE
    diffuseColor.a = 1.0;
  #endif

  gl_FragColor = vec4( col, diffuseColor.a );
  postCorrection();
}
`,k0={None:"none",Normal:"normal",LitShadeRate:"litShadeRate",UV:"uv"},Gn={None:"none",WorldCoordinates:"worldCoordinates",ScreenCoordinates:"screenCoordinates"},I0={3e3:"",3001:"srgb"};function dr(t){return parseInt(Ms.REVISION,10)>=152?t.colorSpace:I0[t.encoding]}var V0=class extends Pe.ShaderMaterial{constructor(t={}){var e;super({vertexShader:C0,fragmentShader:E0}),this.uvAnimationScrollXSpeedFactor=0,this.uvAnimationScrollYSpeedFactor=0,this.uvAnimationRotationSpeedFactor=0,this.fog=!0,this.normalMapType=Pe.TangentSpaceNormalMap,this._ignoreVertexColor=!0,this._v0CompatShade=!1,this._debugMode=k0.None,this._outlineWidthMode=Gn.None,this._isOutline=!1,t.transparentWithZWrite&&(t.depthWrite=!0),delete t.transparentWithZWrite,t.fog=!0,t.lights=!0,t.clipping=!0,this.uniforms=Pe.UniformsUtils.merge([Pe.UniformsLib.common,Pe.UniformsLib.normalmap,Pe.UniformsLib.emissivemap,Pe.UniformsLib.fog,Pe.UniformsLib.lights,{litFactor:{value:new Pe.Color(1,1,1)},mapUvTransform:{value:new Pe.Matrix3},colorAlpha:{value:1},normalMapUvTransform:{value:new Pe.Matrix3},shadeColorFactor:{value:new Pe.Color(0,0,0)},shadeMultiplyTexture:{value:null},shadeMultiplyTextureUvTransform:{value:new Pe.Matrix3},shadingShiftFactor:{value:0},shadingShiftTexture:{value:null},shadingShiftTextureUvTransform:{value:new Pe.Matrix3},shadingShiftTextureScale:{value:1},shadingToonyFactor:{value:.9},giEqualizationFactor:{value:.9},matcapFactor:{value:new Pe.Color(1,1,1)},matcapTexture:{value:null},matcapTextureUvTransform:{value:new Pe.Matrix3},parametricRimColorFactor:{value:new Pe.Color(0,0,0)},rimMultiplyTexture:{value:null},rimMultiplyTextureUvTransform:{value:new Pe.Matrix3},rimLightingMixFactor:{value:1},parametricRimFresnelPowerFactor:{value:5},parametricRimLiftFactor:{value:0},emissive:{value:new Pe.Color(0,0,0)},emissiveIntensity:{value:1},emissiveMapUvTransform:{value:new Pe.Matrix3},outlineWidthMultiplyTexture:{value:null},outlineWidthMultiplyTextureUvTransform:{value:new Pe.Matrix3},outlineWidthFactor:{value:0},outlineColorFactor:{value:new Pe.Color(0,0,0)},outlineLightingMixFactor:{value:1},uvAnimationMaskTexture:{value:null},uvAnimationMaskTextureUvTransform:{value:new Pe.Matrix3},uvAnimationScrollXOffset:{value:0},uvAnimationScrollYOffset:{value:0},uvAnimationRotationPhase:{value:0}},(e=t.uniforms)!=null?e:{}]),this.setValues(t),this._uploadUniformsWorkaround(),this.customProgramCacheKey=()=>[...Object.entries(this._generateDefines()).map(([o,r])=>`${o}:${r}`),this.matcapTexture?`matcapTextureColorSpace:${dr(this.matcapTexture)}`:"",this.shadeMultiplyTexture?`shadeMultiplyTextureColorSpace:${dr(this.shadeMultiplyTexture)}`:"",this.rimMultiplyTexture?`rimMultiplyTextureColorSpace:${dr(this.rimMultiplyTexture)}`:""].join(","),this.onBeforeCompile=o=>{let r=parseInt(Pe.REVISION,10),i=Object.entries(jn(jn({},this._generateDefines()),this.defines)).filter(([n,s])=>!!s).map(([n,s])=>`#define ${n} ${s}`).join(`
`)+`
`;o.vertexShader=i+o.vertexShader,o.fragmentShader=i+o.fragmentShader,r<154&&(o.fragmentShader=o.fragmentShader.replace("#include <colorspace_fragment>","#include <encodings_fragment>"))}}get color(){return this.uniforms.litFactor.value}set color(t){this.uniforms.litFactor.value=t}get map(){return this.uniforms.map.value}set map(t){this.uniforms.map.value=t}get normalMap(){return this.uniforms.normalMap.value}set normalMap(t){this.uniforms.normalMap.value=t}get normalScale(){return this.uniforms.normalScale.value}set normalScale(t){this.uniforms.normalScale.value=t}get emissive(){return this.uniforms.emissive.value}set emissive(t){this.uniforms.emissive.value=t}get emissiveIntensity(){return this.uniforms.emissiveIntensity.value}set emissiveIntensity(t){this.uniforms.emissiveIntensity.value=t}get emissiveMap(){return this.uniforms.emissiveMap.value}set emissiveMap(t){this.uniforms.emissiveMap.value=t}get shadeColorFactor(){return this.uniforms.shadeColorFactor.value}set shadeColorFactor(t){this.uniforms.shadeColorFactor.value=t}get shadeMultiplyTexture(){return this.uniforms.shadeMultiplyTexture.value}set shadeMultiplyTexture(t){this.uniforms.shadeMultiplyTexture.value=t}get shadingShiftFactor(){return this.uniforms.shadingShiftFactor.value}set shadingShiftFactor(t){this.uniforms.shadingShiftFactor.value=t}get shadingShiftTexture(){return this.uniforms.shadingShiftTexture.value}set shadingShiftTexture(t){this.uniforms.shadingShiftTexture.value=t}get shadingShiftTextureScale(){return this.uniforms.shadingShiftTextureScale.value}set shadingShiftTextureScale(t){this.uniforms.shadingShiftTextureScale.value=t}get shadingToonyFactor(){return this.uniforms.shadingToonyFactor.value}set shadingToonyFactor(t){this.uniforms.shadingToonyFactor.value=t}get giEqualizationFactor(){return this.uniforms.giEqualizationFactor.value}set giEqualizationFactor(t){this.uniforms.giEqualizationFactor.value=t}get matcapFactor(){return this.uniforms.matcapFactor.value}set matcapFactor(t){this.uniforms.matcapFactor.value=t}get matcapTexture(){return this.uniforms.matcapTexture.value}set matcapTexture(t){this.uniforms.matcapTexture.value=t}get parametricRimColorFactor(){return this.uniforms.parametricRimColorFactor.value}set parametricRimColorFactor(t){this.uniforms.parametricRimColorFactor.value=t}get rimMultiplyTexture(){return this.uniforms.rimMultiplyTexture.value}set rimMultiplyTexture(t){this.uniforms.rimMultiplyTexture.value=t}get rimLightingMixFactor(){return this.uniforms.rimLightingMixFactor.value}set rimLightingMixFactor(t){this.uniforms.rimLightingMixFactor.value=t}get parametricRimFresnelPowerFactor(){return this.uniforms.parametricRimFresnelPowerFactor.value}set parametricRimFresnelPowerFactor(t){this.uniforms.parametricRimFresnelPowerFactor.value=t}get parametricRimLiftFactor(){return this.uniforms.parametricRimLiftFactor.value}set parametricRimLiftFactor(t){this.uniforms.parametricRimLiftFactor.value=t}get outlineWidthMultiplyTexture(){return this.uniforms.outlineWidthMultiplyTexture.value}set outlineWidthMultiplyTexture(t){this.uniforms.outlineWidthMultiplyTexture.value=t}get outlineWidthFactor(){return this.uniforms.outlineWidthFactor.value}set outlineWidthFactor(t){this.uniforms.outlineWidthFactor.value=t}get outlineColorFactor(){return this.uniforms.outlineColorFactor.value}set outlineColorFactor(t){this.uniforms.outlineColorFactor.value=t}get outlineLightingMixFactor(){return this.uniforms.outlineLightingMixFactor.value}set outlineLightingMixFactor(t){this.uniforms.outlineLightingMixFactor.value=t}get uvAnimationMaskTexture(){return this.uniforms.uvAnimationMaskTexture.value}set uvAnimationMaskTexture(t){this.uniforms.uvAnimationMaskTexture.value=t}get uvAnimationScrollXOffset(){return this.uniforms.uvAnimationScrollXOffset.value}set uvAnimationScrollXOffset(t){this.uniforms.uvAnimationScrollXOffset.value=t}get uvAnimationScrollYOffset(){return this.uniforms.uvAnimationScrollYOffset.value}set uvAnimationScrollYOffset(t){this.uniforms.uvAnimationScrollYOffset.value=t}get uvAnimationRotationPhase(){return this.uniforms.uvAnimationRotationPhase.value}set uvAnimationRotationPhase(t){this.uniforms.uvAnimationRotationPhase.value=t}get ignoreVertexColor(){return this._ignoreVertexColor}set ignoreVertexColor(t){this._ignoreVertexColor=t,this.needsUpdate=!0}get v0CompatShade(){return this._v0CompatShade}set v0CompatShade(t){this._v0CompatShade=t,this.needsUpdate=!0}get debugMode(){return this._debugMode}set debugMode(t){this._debugMode=t,this.needsUpdate=!0}get outlineWidthMode(){return this._outlineWidthMode}set outlineWidthMode(t){this._outlineWidthMode=t,this.needsUpdate=!0}get isOutline(){return this._isOutline}set isOutline(t){this._isOutline=t,this.needsUpdate=!0}get isMToonMaterial(){return!0}update(t){this._uploadUniformsWorkaround(),this._updateUVAnimation(t)}copy(t){return super.copy(t),this.map=t.map,this.normalMap=t.normalMap,this.emissiveMap=t.emissiveMap,this.shadeMultiplyTexture=t.shadeMultiplyTexture,this.shadingShiftTexture=t.shadingShiftTexture,this.matcapTexture=t.matcapTexture,this.rimMultiplyTexture=t.rimMultiplyTexture,this.outlineWidthMultiplyTexture=t.outlineWidthMultiplyTexture,this.uvAnimationMaskTexture=t.uvAnimationMaskTexture,this.normalMapType=t.normalMapType,this.uvAnimationScrollXSpeedFactor=t.uvAnimationScrollXSpeedFactor,this.uvAnimationScrollYSpeedFactor=t.uvAnimationScrollYSpeedFactor,this.uvAnimationRotationSpeedFactor=t.uvAnimationRotationSpeedFactor,this.ignoreVertexColor=t.ignoreVertexColor,this.v0CompatShade=t.v0CompatShade,this.debugMode=t.debugMode,this.outlineWidthMode=t.outlineWidthMode,this.isOutline=t.isOutline,this.needsUpdate=!0,this}_updateUVAnimation(t){this.uniforms.uvAnimationScrollXOffset.value+=t*this.uvAnimationScrollXSpeedFactor,this.uniforms.uvAnimationScrollYOffset.value+=t*this.uvAnimationScrollYSpeedFactor,this.uniforms.uvAnimationRotationPhase.value+=t*this.uvAnimationRotationSpeedFactor,this.uniforms.alphaTest.value=this.alphaTest,this.uniformsNeedUpdate=!0}_uploadUniformsWorkaround(){this.uniforms.opacity.value=this.opacity,this._updateTextureMatrix(this.uniforms.map,this.uniforms.mapUvTransform),this._updateTextureMatrix(this.uniforms.normalMap,this.uniforms.normalMapUvTransform),this._updateTextureMatrix(this.uniforms.emissiveMap,this.uniforms.emissiveMapUvTransform),this._updateTextureMatrix(this.uniforms.shadeMultiplyTexture,this.uniforms.shadeMultiplyTextureUvTransform),this._updateTextureMatrix(this.uniforms.shadingShiftTexture,this.uniforms.shadingShiftTextureUvTransform),this._updateTextureMatrix(this.uniforms.matcapTexture,this.uniforms.matcapTextureUvTransform),this._updateTextureMatrix(this.uniforms.rimMultiplyTexture,this.uniforms.rimMultiplyTextureUvTransform),this._updateTextureMatrix(this.uniforms.outlineWidthMultiplyTexture,this.uniforms.outlineWidthMultiplyTextureUvTransform),this._updateTextureMatrix(this.uniforms.uvAnimationMaskTexture,this.uniforms.uvAnimationMaskTextureUvTransform),this.uniformsNeedUpdate=!0}_generateDefines(){let t=parseInt(Pe.REVISION,10),e=this.outlineWidthMultiplyTexture!==null,o=this.map!==null||this.normalMap!==null||this.emissiveMap!==null||this.shadeMultiplyTexture!==null||this.shadingShiftTexture!==null||this.rimMultiplyTexture!==null||this.uvAnimationMaskTexture!==null;return{THREE_VRM_THREE_REVISION:t,OUTLINE:this._isOutline,MTOON_USE_UV:e||o,MTOON_UVS_VERTEX_ONLY:e&&!o,V0_COMPAT_SHADE:this._v0CompatShade,USE_SHADEMULTIPLYTEXTURE:this.shadeMultiplyTexture!==null,USE_SHADINGSHIFTTEXTURE:this.shadingShiftTexture!==null,USE_MATCAPTEXTURE:this.matcapTexture!==null,USE_RIMMULTIPLYTEXTURE:this.rimMultiplyTexture!==null,USE_OUTLINEWIDTHMULTIPLYTEXTURE:this._isOutline&&this.outlineWidthMultiplyTexture!==null,USE_UVANIMATIONMASKTEXTURE:this.uvAnimationMaskTexture!==null,IGNORE_VERTEX_COLOR:this._ignoreVertexColor===!0,DEBUG_NORMAL:this._debugMode==="normal",DEBUG_LITSHADERATE:this._debugMode==="litShadeRate",DEBUG_UV:this._debugMode==="uv",OUTLINE_WIDTH_SCREEN:this._isOutline&&this._outlineWidthMode===Gn.ScreenCoordinates}}_updateTextureMatrix(t,e){t.value&&(t.value.matrixAutoUpdate&&t.value.updateMatrix(),e.value.copy(t.value.matrix))}},U0=new Set(["1.0","1.0-beta"]),ws=class ri{get name(){return ri.EXTENSION_NAME}constructor(e,o={}){var r,i,n,s;this.parser=e,this.materialType=(r=o.materialType)!=null?r:V0,this.renderOrderOffset=(i=o.renderOrderOffset)!=null?i:0,this.v0CompatShade=(n=o.v0CompatShade)!=null?n:!1,this.debugMode=(s=o.debugMode)!=null?s:"none",this._mToonMaterialSet=new Set}beforeRoot(){return to(this,null,function*(){this._removeUnlitExtensionIfMToonExists()})}afterRoot(e){return to(this,null,function*(){e.userData.vrmMToonMaterials=Array.from(this._mToonMaterialSet)})}getMaterialType(e){return this._getMToonExtension(e)?this.materialType:null}extendMaterialParams(e,o){let r=this._getMToonExtension(e);return r?this._extendMaterialParams(r,o):null}loadMesh(e){return to(this,null,function*(){var o;let r=this.parser,i=(o=r.json.meshes)==null?void 0:o[e];if(i==null)throw new Error(`MToonMaterialLoaderPlugin: Attempt to use meshes[${e}] of glTF but the mesh doesn't exist`);let n=i.primitives,s=yield r.loadMesh(e);if(n.length===1){let l=s,a=n[0].material;a!=null&&this._setupPrimitive(l,a)}else{let l=s;for(let a=0;a<n.length;a++){let c=l.children[a],d=n[a].material;d!=null&&this._setupPrimitive(c,d)}}return s})}_removeUnlitExtensionIfMToonExists(){let e=this.parser.json.materials;e?.map((o,r)=>{var i;this._getMToonExtension(r)&&(i=o.extensions)!=null&&i.KHR_materials_unlit&&delete o.extensions.KHR_materials_unlit})}_getMToonExtension(e){var o,r;let i=(o=this.parser.json.materials)==null?void 0:o[e];if(i==null){console.warn(`MToonMaterialLoaderPlugin: Attempt to use materials[${e}] of glTF but the material doesn't exist`);return}let n=(r=i.extensions)==null?void 0:r[ri.EXTENSION_NAME];if(n==null)return;let s=n.specVersion;if(!U0.has(s)){console.warn(`MToonMaterialLoaderPlugin: Unknown ${ri.EXTENSION_NAME} specVersion "${s}"`);return}return n}_extendMaterialParams(e,o){return to(this,null,function*(){var r;delete o.metalness,delete o.roughness;let i=new P0(this.parser,o);i.assignPrimitive("transparentWithZWrite",e.transparentWithZWrite),i.assignColor("shadeColorFactor",e.shadeColorFactor),i.assignTexture("shadeMultiplyTexture",e.shadeMultiplyTexture,!0),i.assignPrimitive("shadingShiftFactor",e.shadingShiftFactor),i.assignTexture("shadingShiftTexture",e.shadingShiftTexture,!0),i.assignPrimitive("shadingShiftTextureScale",(r=e.shadingShiftTexture)==null?void 0:r.scale),i.assignPrimitive("shadingToonyFactor",e.shadingToonyFactor),i.assignPrimitive("giEqualizationFactor",e.giEqualizationFactor),i.assignColor("matcapFactor",e.matcapFactor),i.assignTexture("matcapTexture",e.matcapTexture,!0),i.assignColor("parametricRimColorFactor",e.parametricRimColorFactor),i.assignTexture("rimMultiplyTexture",e.rimMultiplyTexture,!0),i.assignPrimitive("rimLightingMixFactor",e.rimLightingMixFactor),i.assignPrimitive("parametricRimFresnelPowerFactor",e.parametricRimFresnelPowerFactor),i.assignPrimitive("parametricRimLiftFactor",e.parametricRimLiftFactor),i.assignPrimitive("outlineWidthMode",e.outlineWidthMode),i.assignPrimitive("outlineWidthFactor",e.outlineWidthFactor),i.assignTexture("outlineWidthMultiplyTexture",e.outlineWidthMultiplyTexture,!1),i.assignColor("outlineColorFactor",e.outlineColorFactor),i.assignPrimitive("outlineLightingMixFactor",e.outlineLightingMixFactor),i.assignTexture("uvAnimationMaskTexture",e.uvAnimationMaskTexture,!1),i.assignPrimitive("uvAnimationScrollXSpeedFactor",e.uvAnimationScrollXSpeedFactor),i.assignPrimitive("uvAnimationScrollYSpeedFactor",e.uvAnimationScrollYSpeedFactor),i.assignPrimitive("uvAnimationRotationSpeedFactor",e.uvAnimationRotationSpeedFactor),i.assignPrimitive("v0CompatShade",this.v0CompatShade),i.assignPrimitive("debugMode",this.debugMode),yield i.pending})}_setupPrimitive(e,o){let r=this._getMToonExtension(o);if(r){let i=this._parseRenderOrder(r);e.renderOrder=i+this.renderOrderOffset,this._generateOutline(e),this._addToMaterialSet(e);return}}_shouldGenerateOutline(e){return typeof e.outlineWidthMode=="string"&&e.outlineWidthMode!=="none"&&typeof e.outlineWidthFactor=="number"&&e.outlineWidthFactor>0}_generateOutline(e){let o=e.material;if(!(o instanceof di.Material)||!this._shouldGenerateOutline(o))return;e.material=[o];let r=o.clone();r.name+=" (Outline)",r.isOutline=!0,r.side=di.BackSide,e.material.push(r);let i=e.geometry,n=i.index?i.index.count:i.attributes.position.count/3;i.addGroup(0,n,0),i.addGroup(0,n,1)}_addToMaterialSet(e){let o=e.material,r=new Set;Array.isArray(o)?o.forEach(i=>r.add(i)):r.add(o);for(let i of r)this._mToonMaterialSet.add(i)}_parseRenderOrder(e){var o;return(e.transparentWithZWrite?0:19)+((o=e.renderQueueOffsetNumber)!=null?o:0)}};ws.EXTENSION_NAME="VRMC_materials_mtoon";var N0=ws,O0=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Ts=class Tr{get name(){return Tr.EXTENSION_NAME}constructor(e){this.parser=e}extendMaterialParams(e,o){return O0(this,null,function*(){let r=this._getHDREmissiveMultiplierExtension(e);if(r==null)return;console.warn("VRMMaterialsHDREmissiveMultiplierLoaderPlugin: `VRMC_materials_hdr_emissiveMultiplier` is archived. Use `KHR_materials_emissive_strength` instead.");let i=r.emissiveMultiplier;o.emissiveIntensity=i})}_getHDREmissiveMultiplierExtension(e){var o,r;let i=(o=this.parser.json.materials)==null?void 0:o[e];if(i==null){console.warn(`VRMMaterialsHDREmissiveMultiplierLoaderPlugin: Attempt to use materials[${e}] of glTF but the material doesn't exist`);return}let n=(r=i.extensions)==null?void 0:r[Tr.EXTENSION_NAME];if(n!=null)return n}};Ts.EXTENSION_NAME="VRMC_materials_hdr_emissiveMultiplier";var B0=Ts,D0=Object.defineProperty,F0=Object.defineProperties,z0=Object.getOwnPropertyDescriptors,Xn=Object.getOwnPropertySymbols,H0=Object.prototype.hasOwnProperty,W0=Object.prototype.propertyIsEnumerable,qn=(t,e,o)=>e in t?D0(t,e,{enumerable:!0,configurable:!0,writable:!0,value:o}):t[e]=o,Mt=(t,e)=>{for(var o in e||(e={}))H0.call(e,o)&&qn(t,o,e[o]);if(Xn)for(var o of Xn(e))W0.call(e,o)&&qn(t,o,e[o]);return t},Yn=(t,e)=>F0(t,z0(e)),j0=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())});function fo(t){return Math.pow(t,2.2)}var G0=class{get name(){return"VRMMaterialsV0CompatPlugin"}constructor(t){var e;this.parser=t,this._renderQueueMapTransparent=new Map,this._renderQueueMapTransparentZWrite=new Map;let o=this.parser.json;o.extensionsUsed=(e=o.extensionsUsed)!=null?e:[],o.extensionsUsed.indexOf("KHR_texture_transform")===-1&&o.extensionsUsed.push("KHR_texture_transform")}beforeRoot(){return j0(this,null,function*(){var t;let e=this.parser.json,o=(t=e.extensions)==null?void 0:t.VRM,r=o?.materialProperties;r&&(this._populateRenderQueueMap(r),r.forEach((i,n)=>{var s,l;let a=(s=e.materials)==null?void 0:s[n];if(a==null){console.warn(`VRMMaterialsV0CompatPlugin: Attempt to use materials[${n}] of glTF but the material doesn't exist`);return}if(i.shader==="VRM/MToon"){let c=this._parseV0MToonProperties(i,a);e.materials[n]=c}else if((l=i.shader)!=null&&l.startsWith("VRM/Unlit")){let c=this._parseV0UnlitProperties(i,a);e.materials[n]=c}else i.shader==="VRM_USE_GLTFSHADER"||console.warn(`VRMMaterialsV0CompatPlugin: Unknown shader: ${i.shader}`)}))})}_parseV0MToonProperties(t,e){var o,r,i,n,s,l,a,c,d,u,f,h,g,p,m,b,M,v,x,y,w,R,P,C,N,S,B,_,L,k,T,E,V,D,H,G,q,J,ie,z,F,Y,j,K,U,W,oe,I,Q,A,O,X,$,ee,te;let re=(r=(o=t.keywordMap)==null?void 0:o._ALPHABLEND_ON)!=null?r:!1,le=((i=t.floatProperties)==null?void 0:i._ZWrite)===1&&re,ge=this._v0ParseRenderQueue(t),Me=(s=(n=t.keywordMap)==null?void 0:n._ALPHATEST_ON)!=null?s:!1,ne=re?"BLEND":Me?"MASK":"OPAQUE",se=Me?(a=(l=t.floatProperties)==null?void 0:l._Cutoff)!=null?a:.5:void 0,be=((d=(c=t.floatProperties)==null?void 0:c._CullMode)!=null?d:2)===0,ue=this._portTextureTransform(t),Ie=((f=(u=t.vectorProperties)==null?void 0:u._Color)!=null?f:[1,1,1,1]).map((ht,Zt)=>Zt===3?ht:fo(ht)),ke=(h=t.textureProperties)==null?void 0:h._MainTex,me=ke!=null?{index:ke,extensions:Mt({},ue)}:void 0,ye=(p=(g=t.floatProperties)==null?void 0:g._BumpScale)!=null?p:1,Se=(m=t.textureProperties)==null?void 0:m._BumpMap,_e=Se!=null?{index:Se,scale:ye,extensions:Mt({},ue)}:void 0,Le=((M=(b=t.vectorProperties)==null?void 0:b._EmissionColor)!=null?M:[0,0,0,1]).map(fo),ot=(v=t.textureProperties)==null?void 0:v._EmissionMap,fe=ot!=null?{index:ot,extensions:Mt({},ue)}:void 0,Ut=((y=(x=t.vectorProperties)==null?void 0:x._ShadeColor)!=null?y:[.97,.81,.86,1]).map(fo),lt=(w=t.textureProperties)==null?void 0:w._ShadeTexture,it=lt!=null?{index:lt,extensions:Mt({},ue)}:void 0,Je=(P=(R=t.floatProperties)==null?void 0:R._ShadeShift)!=null?P:0,Nt=(N=(C=t.floatProperties)==null?void 0:C._ShadeToony)!=null?N:.9;Nt=_s.MathUtils.lerp(Nt,1,.5+.5*Je),Je=-Je-(1-Nt);let _o=(B=(S=t.floatProperties)==null?void 0:S._IndirectLightIntensity)!=null?B:.1,qo=_o?1-_o:void 0,Ao=(_=t.textureProperties)==null?void 0:_._SphereAdd,So=Ao!=null?[1,1,1]:void 0,Ti=Ao!=null?{index:Ao}:void 0,Lo=(k=(L=t.floatProperties)==null?void 0:L._RimLightingMix)!=null?k:0,ao=(T=t.textureProperties)==null?void 0:T._RimTexture,Yo=ao!=null?{index:ao,extensions:Mt({},ue)}:void 0,Ro=((V=(E=t.vectorProperties)==null?void 0:E._RimColor)!=null?V:[0,0,0,1]).map(fo),_i=(H=(D=t.floatProperties)==null?void 0:D._RimFresnelPower)!=null?H:1,we=(q=(G=t.floatProperties)==null?void 0:G._RimLift)!=null?q:0,ce=["none","worldCoordinates","screenCoordinates"][(ie=(J=t.floatProperties)==null?void 0:J._OutlineWidthMode)!=null?ie:0],Ce=(F=(z=t.floatProperties)==null?void 0:z._OutlineWidth)!=null?F:0;Ce=.01*Ce;let We=(Y=t.textureProperties)==null?void 0:Y._OutlineWidthTexture,he=We!=null?{index:We,extensions:Mt({},ue)}:void 0,de=((K=(j=t.vectorProperties)==null?void 0:j._OutlineColor)!=null?K:[0,0,0]).map(fo),ae=((W=(U=t.floatProperties)==null?void 0:U._OutlineColorMode)!=null?W:0)===1?(I=(oe=t.floatProperties)==null?void 0:oe._OutlineLightingMix)!=null?I:1:0,Te=(Q=t.textureProperties)==null?void 0:Q._UvAnimMaskTexture,xe=Te!=null?{index:Te,extensions:Mt({},ue)}:void 0,Ve=(O=(A=t.floatProperties)==null?void 0:A._UvAnimScrollX)!=null?O:0,Xe=($=(X=t.floatProperties)==null?void 0:X._UvAnimScrollY)!=null?$:0;Xe!=null&&(Xe=-Xe);let Ot=(te=(ee=t.floatProperties)==null?void 0:ee._UvAnimRotation)!=null?te:0,Qt={specVersion:"1.0",transparentWithZWrite:le,renderQueueOffsetNumber:ge,shadeColorFactor:Ut,shadeMultiplyTexture:it,shadingShiftFactor:Je,shadingToonyFactor:Nt,giEqualizationFactor:qo,matcapFactor:So,matcapTexture:Ti,rimLightingMixFactor:Lo,rimMultiplyTexture:Yo,parametricRimColorFactor:Ro,parametricRimFresnelPowerFactor:_i,parametricRimLiftFactor:we,outlineWidthMode:ce,outlineWidthFactor:Ce,outlineWidthMultiplyTexture:he,outlineColorFactor:de,outlineLightingMixFactor:ae,uvAnimationMaskTexture:xe,uvAnimationScrollXSpeedFactor:Ve,uvAnimationScrollYSpeedFactor:Xe,uvAnimationRotationSpeedFactor:Ot};return Yn(Mt({},e),{pbrMetallicRoughness:{baseColorFactor:Ie,baseColorTexture:me},normalTexture:_e,emissiveTexture:fe,emissiveFactor:Le,alphaMode:ne,alphaCutoff:se,doubleSided:be,extensions:{VRMC_materials_mtoon:Qt}})}_parseV0UnlitProperties(t,e){var o,r,i,n,s;let l=t.shader==="VRM/UnlitTransparentZWrite",a=t.shader==="VRM/UnlitTransparent"||l,c=this._v0ParseRenderQueue(t),d=t.shader==="VRM/UnlitCutout",u=a?"BLEND":d?"MASK":"OPAQUE",f=d?(r=(o=t.floatProperties)==null?void 0:o._Cutoff)!=null?r:.5:void 0,h=this._portTextureTransform(t),g=((n=(i=t.vectorProperties)==null?void 0:i._Color)!=null?n:[1,1,1,1]).map(fo),p=(s=t.textureProperties)==null?void 0:s._MainTex,m=p!=null?{index:p,extensions:Mt({},h)}:void 0,b={specVersion:"1.0",transparentWithZWrite:l,renderQueueOffsetNumber:c,shadeColorFactor:g,shadeMultiplyTexture:m};return Yn(Mt({},e),{pbrMetallicRoughness:{baseColorFactor:g,baseColorTexture:m},alphaMode:u,alphaCutoff:f,extensions:{VRMC_materials_mtoon:b}})}_portTextureTransform(t){var e,o,r,i,n;let s=(e=t.vectorProperties)==null?void 0:e._MainTex;if(s==null)return{};let l=[(o=s?.[0])!=null?o:0,(r=s?.[1])!=null?r:0],a=[(i=s?.[2])!=null?i:1,(n=s?.[3])!=null?n:1];return l[1]=1-a[1]-l[1],{KHR_texture_transform:{offset:l,scale:a}}}_v0ParseRenderQueue(t){var e,o;let r=t.shader==="VRM/UnlitTransparentZWrite",i=((e=t.keywordMap)==null?void 0:e._ALPHABLEND_ON)!=null||t.shader==="VRM/UnlitTransparent"||r,n=((o=t.floatProperties)==null?void 0:o._ZWrite)===1||r,s=0;if(i){let l=t.renderQueue;l!=null&&(n?s=this._renderQueueMapTransparentZWrite.get(l):s=this._renderQueueMapTransparent.get(l))}return s}_populateRenderQueueMap(t){let e=new Set,o=new Set;t.forEach(r=>{var i,n;let s=r.shader==="VRM/UnlitTransparentZWrite",l=((i=r.keywordMap)==null?void 0:i._ALPHABLEND_ON)!=null||r.shader==="VRM/UnlitTransparent"||s,a=((n=r.floatProperties)==null?void 0:n._ZWrite)===1||s;if(l){let c=r.renderQueue;c!=null&&(a?o.add(c):e.add(c))}}),e.size>10&&console.warn(`VRMMaterialsV0CompatPlugin: This VRM uses ${e.size} render queues for Transparent materials while VRM 1.0 only supports up to 10 render queues. The model might not be rendered correctly.`),o.size>10&&console.warn(`VRMMaterialsV0CompatPlugin: This VRM uses ${o.size} render queues for TransparentZWrite materials while VRM 1.0 only supports up to 10 render queues. The model might not be rendered correctly.`),Array.from(e).sort().forEach((r,i)=>{let n=Math.min(Math.max(i-e.size+1,-9),0);this._renderQueueMapTransparent.set(r,n)}),Array.from(o).sort().forEach((r,i)=>{let n=Math.min(Math.max(i,0),9);this._renderQueueMapTransparentZWrite.set(r,n)})}},Qn=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Dt=new st.Vector3,ur=class extends st.Group{constructor(t){super(),this._attrPosition=new st.BufferAttribute(new Float32Array([0,0,0,0,0,0]),3),this._attrPosition.setUsage(st.DynamicDrawUsage);let e=new st.BufferGeometry;e.setAttribute("position",this._attrPosition);let o=new st.LineBasicMaterial({color:16711935,depthTest:!1,depthWrite:!1});this._line=new st.Line(e,o),this.add(this._line),this.constraint=t}updateMatrixWorld(t){Dt.setFromMatrixPosition(this.constraint.destination.matrixWorld),this._attrPosition.setXYZ(0,Dt.x,Dt.y,Dt.z),this.constraint.source&&Dt.setFromMatrixPosition(this.constraint.source.matrixWorld),this._attrPosition.setXYZ(1,Dt.x,Dt.y,Dt.z),this._attrPosition.needsUpdate=!0,super.updateMatrixWorld(t)}};function Zn(t,e){return e.set(t.elements[12],t.elements[13],t.elements[14])}var X0=new Rr.Vector3,q0=new Rr.Vector3;function Y0(t,e){return t.decompose(X0,e,q0),e}function si(t){return t.invert?t.invert():t.inverse(),t}var Pr=class{constructor(t,e){this.destination=t,this.source=e,this.weight=1}},Q0=new Tt.Vector3,Z0=new Tt.Vector3,K0=new Tt.Vector3,$0=new Tt.Quaternion,J0=new Tt.Quaternion,ec=new Tt.Quaternion,tc=class extends Pr{get aimAxis(){return this._aimAxis}set aimAxis(t){this._aimAxis=t,this._v3AimAxis.set(t==="PositiveX"?1:t==="NegativeX"?-1:0,t==="PositiveY"?1:t==="NegativeY"?-1:0,t==="PositiveZ"?1:t==="NegativeZ"?-1:0)}get dependencies(){let t=new Set([this.source]);return this.destination.parent&&t.add(this.destination.parent),t}constructor(t,e){super(t,e),this._aimAxis="PositiveX",this._v3AimAxis=new Tt.Vector3(1,0,0),this._dstRestQuat=new Tt.Quaternion}setInitState(){this._dstRestQuat.copy(this.destination.quaternion)}update(){this.destination.updateWorldMatrix(!0,!1),this.source.updateWorldMatrix(!0,!1);let t=$0.identity(),e=J0.identity();this.destination.parent&&(Y0(this.destination.parent.matrixWorld,t),si(e.copy(t)));let o=Q0.copy(this._v3AimAxis).applyQuaternion(this._dstRestQuat).applyQuaternion(t),r=Zn(this.source.matrixWorld,Z0).sub(Zn(this.destination.matrixWorld,K0)).normalize(),i=ec.setFromUnitVectors(o,r).premultiply(e).multiply(t).multiply(this._dstRestQuat);this.destination.quaternion.copy(this._dstRestQuat).slerp(i,this.weight)}};function oc(t,e){let o=[t],r=t.parent;for(;r!==null;)o.unshift(r),r=r.parent;o.forEach(i=>{e(i)})}var ic=class{constructor(){this._constraints=new Set,this._objectConstraintsMap=new Map}get constraints(){return this._constraints}addConstraint(t){this._constraints.add(t);let e=this._objectConstraintsMap.get(t.destination);e==null&&(e=new Set,this._objectConstraintsMap.set(t.destination,e)),e.add(t)}deleteConstraint(t){this._constraints.delete(t),this._objectConstraintsMap.get(t.destination).delete(t)}setInitState(){let t=new Set,e=new Set;for(let o of this._constraints)this._processConstraint(o,t,e,r=>r.setInitState())}update(){let t=new Set,e=new Set;for(let o of this._constraints)this._processConstraint(o,t,e,r=>r.update())}_processConstraint(t,e,o,r){if(o.has(t))return;if(e.has(t))throw new Error("VRMNodeConstraintManager: Circular dependency detected while updating constraints");e.add(t);let i=t.dependencies;for(let n of i)oc(n,s=>{let l=this._objectConstraintsMap.get(s);if(l)for(let a of l)this._processConstraint(a,e,o,r)});r(t),o.add(t)}},rc=new Fo.Quaternion,nc=new Fo.Quaternion,sc=class extends Pr{get dependencies(){return new Set([this.source])}constructor(t,e){super(t,e),this._dstRestQuat=new Fo.Quaternion,this._invSrcRestQuat=new Fo.Quaternion}setInitState(){this._dstRestQuat.copy(this.destination.quaternion),si(this._invSrcRestQuat.copy(this.source.quaternion))}update(){let t=rc.copy(this._invSrcRestQuat).multiply(this.source.quaternion),e=nc.copy(this._dstRestQuat).multiply(t);this.destination.quaternion.copy(this._dstRestQuat).slerp(e,this.weight)}},ac=new kt.Vector3,lc=new kt.Quaternion,cc=new kt.Quaternion,dc=class extends Pr{get rollAxis(){return this._rollAxis}set rollAxis(t){this._rollAxis=t,this._v3RollAxis.set(t==="X"?1:0,t==="Y"?1:0,t==="Z"?1:0)}get dependencies(){return new Set([this.source])}constructor(t,e){super(t,e),this._rollAxis="X",this._v3RollAxis=new kt.Vector3(1,0,0),this._dstRestQuat=new kt.Quaternion,this._invDstRestQuat=new kt.Quaternion,this._invSrcRestQuatMulDstRestQuat=new kt.Quaternion}setInitState(){this._dstRestQuat.copy(this.destination.quaternion),si(this._invDstRestQuat.copy(this._dstRestQuat)),si(this._invSrcRestQuatMulDstRestQuat.copy(this.source.quaternion)).multiply(this._dstRestQuat)}update(){let t=lc.copy(this._invDstRestQuat).multiply(this.source.quaternion).multiply(this._invSrcRestQuatMulDstRestQuat),e=ac.copy(this._v3RollAxis).applyQuaternion(t),o=cc.setFromUnitVectors(e,this._v3RollAxis).premultiply(this._dstRestQuat).multiply(t);this.destination.quaternion.copy(this._dstRestQuat).slerp(o,this.weight)}},uc=new Set(["1.0","1.0-beta"]),As=class Bo{get name(){return Bo.EXTENSION_NAME}constructor(e,o){this.parser=e,this.helperRoot=o?.helperRoot}afterRoot(e){return Qn(this,null,function*(){e.userData.vrmNodeConstraintManager=yield this._import(e)})}_import(e){return Qn(this,null,function*(){var o;let r=this.parser.json;if(((o=r.extensionsUsed)==null?void 0:o.indexOf(Bo.EXTENSION_NAME))===-1)return null;let i=new ic,n=yield this.parser.getDependencies("node");return n.forEach((s,l)=>{var a;let c=r.nodes[l],d=(a=c?.extensions)==null?void 0:a[Bo.EXTENSION_NAME];if(d==null)return;let u=d.specVersion;if(!uc.has(u)){console.warn(`VRMNodeConstraintLoaderPlugin: Unknown ${Bo.EXTENSION_NAME} specVersion "${u}"`);return}let f=d.constraint;if(f.roll!=null){let h=this._importRollConstraint(s,n,f.roll);i.addConstraint(h)}else if(f.aim!=null){let h=this._importAimConstraint(s,n,f.aim);i.addConstraint(h)}else if(f.rotation!=null){let h=this._importRotationConstraint(s,n,f.rotation);i.addConstraint(h)}}),e.scene.updateMatrixWorld(),i.setInitState(),i})}_importRollConstraint(e,o,r){let{source:i,rollAxis:n,weight:s}=r,l=o[i],a=new dc(e,l);if(n!=null&&(a.rollAxis=n),s!=null&&(a.weight=s),this.helperRoot){let c=new ur(a);this.helperRoot.add(c)}return a}_importAimConstraint(e,o,r){let{source:i,aimAxis:n,weight:s}=r,l=o[i],a=new tc(e,l);if(n!=null&&(a.aimAxis=n),s!=null&&(a.weight=s),this.helperRoot){let c=new ur(a);this.helperRoot.add(c)}return a}_importRotationConstraint(e,o,r){let{source:i,weight:n}=r,s=o[i],l=new sc(e,s);if(n!=null&&(l.weight=n),this.helperRoot){let a=new ur(l);this.helperRoot.add(a)}return l}};As.EXTENSION_NAME="VRMC_node_constraint";var fc=As,ti=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Er=class{},fr=new zo.Vector3,ho=new zo.Vector3,Rs=class extends Er{get type(){return"capsule"}constructor(t){var e,o,r,i;super(),this.offset=(e=t?.offset)!=null?e:new zo.Vector3(0,0,0),this.tail=(o=t?.tail)!=null?o:new zo.Vector3(0,0,0),this.radius=(r=t?.radius)!=null?r:0,this.inside=(i=t?.inside)!=null?i:!1}calculateCollision(t,e,o,r){fr.setFromMatrixPosition(t),ho.subVectors(this.tail,this.offset).applyMatrix4(t),ho.sub(fr);let i=ho.lengthSq();r.copy(e).sub(fr);let n=ho.dot(r);n<=0||(i<=n||ho.multiplyScalar(n/i),r.sub(ho));let s=r.length(),l=this.inside?this.radius-o-s:s-o-this.radius;return l<0&&(r.multiplyScalar(1/s),this.inside&&r.negate()),l}},hr=new bo.Vector3,Kn=new bo.Matrix3,Ps=class extends Er{get type(){return"plane"}constructor(t){var e,o;super(),this.offset=(e=t?.offset)!=null?e:new bo.Vector3(0,0,0),this.normal=(o=t?.normal)!=null?o:new bo.Vector3(0,0,1)}calculateCollision(t,e,o,r){r.setFromMatrixPosition(t),r.negate().add(e),Kn.getNormalMatrix(t),hr.copy(this.normal).applyNormalMatrix(Kn).normalize();let i=r.dot(hr)-o;return r.copy(hr),i}},hc=new Cr.Vector3,Cs=class extends Er{get type(){return"sphere"}constructor(t){var e,o,r;super(),this.offset=(e=t?.offset)!=null?e:new Cr.Vector3(0,0,0),this.radius=(o=t?.radius)!=null?o:0,this.inside=(r=t?.inside)!=null?r:!1}calculateCollision(t,e,o,r){r.subVectors(e,hc.setFromMatrixPosition(t));let i=r.length(),n=this.inside?this.radius-o-i:i-o-this.radius;return n<0&&(r.multiplyScalar(1/i),this.inside&&r.negate()),n}},wt=new It.Vector3,pc=class extends It.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentRadius=0,this._currentOffset=new It.Vector3,this._currentTail=new It.Vector3,this._shape=t,this._attrPos=new It.BufferAttribute(new Float32Array(396),3),this.setAttribute("position",this._attrPos),this._attrIndex=new It.BufferAttribute(new Uint16Array(264),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1,e=this._shape.radius/this.worldScale;this._currentRadius!==e&&(this._currentRadius=e,t=!0),this._currentOffset.equals(this._shape.offset)||(this._currentOffset.copy(this._shape.offset),t=!0);let o=wt.copy(this._shape.tail).divideScalar(this.worldScale);this._currentTail.distanceToSquared(o)>1e-10&&(this._currentTail.copy(o),t=!0),t&&this._buildPosition()}_buildPosition(){wt.copy(this._currentTail).sub(this._currentOffset);let t=wt.length()/this._currentRadius;for(let r=0;r<=16;r++){let i=r/16*Math.PI;this._attrPos.setXYZ(r,-Math.sin(i),-Math.cos(i),0),this._attrPos.setXYZ(17+r,t+Math.sin(i),Math.cos(i),0),this._attrPos.setXYZ(34+r,-Math.sin(i),0,-Math.cos(i)),this._attrPos.setXYZ(51+r,t+Math.sin(i),0,Math.cos(i))}for(let r=0;r<32;r++){let i=r/16*Math.PI;this._attrPos.setXYZ(68+r,0,Math.sin(i),Math.cos(i)),this._attrPos.setXYZ(100+r,t,Math.sin(i),Math.cos(i))}let e=Math.atan2(wt.y,Math.sqrt(wt.x*wt.x+wt.z*wt.z)),o=-Math.atan2(wt.z,wt.x);this.rotateZ(e),this.rotateY(o),this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentOffset.x,this._currentOffset.y,this._currentOffset.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<34;t++){let e=(t+1)%34;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(68+t*2,34+t,34+e)}for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(136+t*2,68+t,68+e),this._attrIndex.setXY(200+t*2,100+t,100+e)}this._attrIndex.needsUpdate=!0}},mc=class extends Ht.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentOffset=new Ht.Vector3,this._currentNormal=new Ht.Vector3,this._shape=t,this._attrPos=new Ht.BufferAttribute(new Float32Array(18),3),this.setAttribute("position",this._attrPos),this._attrIndex=new Ht.BufferAttribute(new Uint16Array(10),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1;this._currentOffset.equals(this._shape.offset)||(this._currentOffset.copy(this._shape.offset),t=!0),this._currentNormal.equals(this._shape.normal)||(this._currentNormal.copy(this._shape.normal),t=!0),t&&this._buildPosition()}_buildPosition(){this._attrPos.setXYZ(0,-.5,-.5,0),this._attrPos.setXYZ(1,.5,-.5,0),this._attrPos.setXYZ(2,.5,.5,0),this._attrPos.setXYZ(3,-.5,.5,0),this._attrPos.setXYZ(4,0,0,0),this._attrPos.setXYZ(5,0,0,.25),this.translate(this._currentOffset.x,this._currentOffset.y,this._currentOffset.z),this.lookAt(this._currentNormal),this._attrPos.needsUpdate=!0}_buildIndex(){this._attrIndex.setXY(0,0,1),this._attrIndex.setXY(2,1,2),this._attrIndex.setXY(4,2,3),this._attrIndex.setXY(6,3,0),this._attrIndex.setXY(8,4,5),this._attrIndex.needsUpdate=!0}},gc=class extends oo.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentRadius=0,this._currentOffset=new oo.Vector3,this._shape=t,this._attrPos=new oo.BufferAttribute(new Float32Array(288),3),this.setAttribute("position",this._attrPos),this._attrIndex=new oo.BufferAttribute(new Uint16Array(192),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1,e=this._shape.radius/this.worldScale;this._currentRadius!==e&&(this._currentRadius=e,t=!0),this._currentOffset.equals(this._shape.offset)||(this._currentOffset.copy(this._shape.offset),t=!0),t&&this._buildPosition()}_buildPosition(){for(let t=0;t<32;t++){let e=t/16*Math.PI;this._attrPos.setXYZ(t,Math.cos(e),Math.sin(e),0),this._attrPos.setXYZ(32+t,0,Math.cos(e),Math.sin(e)),this._attrPos.setXYZ(64+t,Math.sin(e),0,Math.cos(e))}this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentOffset.x,this._currentOffset.y,this._currentOffset.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(64+t*2,32+t,32+e),this._attrIndex.setXY(128+t*2,64+t,64+e)}this._attrIndex.needsUpdate=!0}},yc=new Wt.Vector3,pr=class extends Wt.Group{constructor(t){if(super(),this.matrixAutoUpdate=!1,this.collider=t,this.collider.shape instanceof Cs)this._geometry=new gc(this.collider.shape);else if(this.collider.shape instanceof Rs)this._geometry=new pc(this.collider.shape);else if(this.collider.shape instanceof Ps)this._geometry=new mc(this.collider.shape);else throw new Error("VRMSpringBoneColliderHelper: Unknown collider shape type detected");let e=new Wt.LineBasicMaterial({color:16711935,depthTest:!1,depthWrite:!1});this._line=new Wt.LineSegments(this._geometry,e),this.add(this._line)}dispose(){this._geometry.dispose()}updateMatrixWorld(t){this.collider.updateWorldMatrix(!0,!1),this.matrix.copy(this.collider.matrixWorld);let e=this.matrix.elements;this._geometry.worldScale=yc.set(e[0],e[1],e[2]).length(),this._geometry.update(),super.updateMatrixWorld(t)}},bc=class extends io.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentRadius=0,this._currentTail=new io.Vector3,this._springBone=t,this._attrPos=new io.BufferAttribute(new Float32Array(294),3),this.setAttribute("position",this._attrPos),this._attrIndex=new io.BufferAttribute(new Uint16Array(194),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1,e=this._springBone.settings.hitRadius/this.worldScale;this._currentRadius!==e&&(this._currentRadius=e,t=!0),this._currentTail.equals(this._springBone.initialLocalChildPosition)||(this._currentTail.copy(this._springBone.initialLocalChildPosition),t=!0),t&&this._buildPosition()}_buildPosition(){for(let t=0;t<32;t++){let e=t/16*Math.PI;this._attrPos.setXYZ(t,Math.cos(e),Math.sin(e),0),this._attrPos.setXYZ(32+t,0,Math.cos(e),Math.sin(e)),this._attrPos.setXYZ(64+t,Math.sin(e),0,Math.cos(e))}this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.setXYZ(96,0,0,0),this._attrPos.setXYZ(97,this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(64+t*2,32+t,32+e),this._attrIndex.setXY(128+t*2,64+t,64+e)}this._attrIndex.setXY(192,96,97),this._attrIndex.needsUpdate=!0}},xc=new jt.Vector3,vc=class extends jt.Group{constructor(t){super(),this.matrixAutoUpdate=!1,this.springBone=t,this._geometry=new bc(this.springBone);let e=new jt.LineBasicMaterial({color:16776960,depthTest:!1,depthWrite:!1});this._line=new jt.LineSegments(this._geometry,e),this.add(this._line)}dispose(){this._geometry.dispose()}updateMatrixWorld(t){this.springBone.bone.updateWorldMatrix(!0,!1),this.matrix.copy(this.springBone.bone.matrixWorld);let e=this.matrix.elements;this._geometry.worldScale=xc.set(e[0],e[1],e[2]).length(),this._geometry.update(),super.updateMatrixWorld(t)}},mr=class extends ui.Object3D{constructor(t){super(),this.colliderMatrix=new ui.Matrix4,this.shape=t}updateWorldMatrix(t,e){super.updateWorldMatrix(t,e),Mc(this.colliderMatrix,this.matrixWorld,this.shape.offset)}};function Mc(t,e,o){let r=e.elements;t.copy(e),o&&(t.elements[12]=r[0]*o.x+r[4]*o.y+r[8]*o.z+r[12],t.elements[13]=r[1]*o.x+r[5]*o.y+r[9]*o.z+r[13],t.elements[14]=r[2]*o.x+r[6]*o.y+r[10]*o.z+r[14])}var wc=new Ls.Matrix4;function Tc(t){return t.invert?t.invert():t.getInverse(wc.copy(t)),t}var _c=class{constructor(t){this._inverseCache=new Ss.Matrix4,this._shouldUpdateInverse=!0,this.matrix=t;let e={set:(o,r,i)=>(this._shouldUpdateInverse=!0,o[r]=i,!0)};this._originalElements=t.elements,t.elements=new Proxy(t.elements,e)}get inverse(){return this._shouldUpdateInverse&&(Tc(this._inverseCache.copy(this.matrix)),this._shouldUpdateInverse=!1),this._inverseCache}revert(){this.matrix.elements=this._originalElements}},gr=new et.Matrix4,po=new et.Vector3,Uo=new et.Vector3,No=new et.Vector3,Oo=new et.Vector3,Ac=new et.Matrix4,Sc=class{constructor(t,e,o={},r=[]){this._currentTail=new et.Vector3,this._prevTail=new et.Vector3,this._boneAxis=new et.Vector3,this._worldSpaceBoneLength=0,this._center=null,this._initialLocalMatrix=new et.Matrix4,this._initialLocalRotation=new et.Quaternion,this._initialLocalChildPosition=new et.Vector3;var i,n,s,l,a,c;this.bone=t,this.bone.matrixAutoUpdate=!1,this.child=e,this.settings={hitRadius:(i=o.hitRadius)!=null?i:0,stiffness:(n=o.stiffness)!=null?n:1,gravityPower:(s=o.gravityPower)!=null?s:0,gravityDir:(a=(l=o.gravityDir)==null?void 0:l.clone())!=null?a:new et.Vector3(0,-1,0),dragForce:(c=o.dragForce)!=null?c:.4},this.colliderGroups=r}get dependencies(){let t=new Set,e=this.bone.parent;e&&t.add(e);for(let o=0;o<this.colliderGroups.length;o++)for(let r=0;r<this.colliderGroups[o].colliders.length;r++)t.add(this.colliderGroups[o].colliders[r]);return t}get center(){return this._center}set center(t){var e;(e=this._center)!=null&&e.userData.inverseCacheProxy&&(this._center.userData.inverseCacheProxy.revert(),delete this._center.userData.inverseCacheProxy),this._center=t,this._center&&(this._center.userData.inverseCacheProxy||(this._center.userData.inverseCacheProxy=new _c(this._center.matrixWorld)))}get initialLocalChildPosition(){return this._initialLocalChildPosition}get _parentMatrixWorld(){return this.bone.parent?this.bone.parent.matrixWorld:gr}setInitState(){this._initialLocalMatrix.copy(this.bone.matrix),this._initialLocalRotation.copy(this.bone.quaternion),this.child?this._initialLocalChildPosition.copy(this.child.position):this._initialLocalChildPosition.copy(this.bone.position).normalize().multiplyScalar(.07);let t=this._getMatrixWorldToCenter();this.bone.localToWorld(this._currentTail.copy(this._initialLocalChildPosition)).applyMatrix4(t),this._prevTail.copy(this._currentTail),this._boneAxis.copy(this._initialLocalChildPosition).normalize()}reset(){this.bone.quaternion.copy(this._initialLocalRotation),this.bone.updateMatrix(),this.bone.matrixWorld.multiplyMatrices(this._parentMatrixWorld,this.bone.matrix);let t=this._getMatrixWorldToCenter();this.bone.localToWorld(this._currentTail.copy(this._initialLocalChildPosition)).applyMatrix4(t),this._prevTail.copy(this._currentTail)}update(t){if(t<=0)return;this._calcWorldSpaceBoneLength();let e=Uo.copy(this._boneAxis).transformDirection(this._initialLocalMatrix).transformDirection(this._parentMatrixWorld);Oo.copy(this._currentTail).add(po.subVectors(this._currentTail,this._prevTail).multiplyScalar(1-this.settings.dragForce)).applyMatrix4(this._getMatrixCenterToWorld()).addScaledVector(e,this.settings.stiffness*t).addScaledVector(this.settings.gravityDir,this.settings.gravityPower*t),No.setFromMatrixPosition(this.bone.matrixWorld),Oo.sub(No).normalize().multiplyScalar(this._worldSpaceBoneLength).add(No),this._collision(Oo),this._prevTail.copy(this._currentTail),this._currentTail.copy(Oo).applyMatrix4(this._getMatrixWorldToCenter());let o=Ac.multiplyMatrices(this._parentMatrixWorld,this._initialLocalMatrix).invert();this.bone.quaternion.setFromUnitVectors(this._boneAxis,po.copy(Oo).applyMatrix4(o).normalize()).premultiply(this._initialLocalRotation),this.bone.updateMatrix(),this.bone.matrixWorld.multiplyMatrices(this._parentMatrixWorld,this.bone.matrix)}_collision(t){for(let e=0;e<this.colliderGroups.length;e++)for(let o=0;o<this.colliderGroups[e].colliders.length;o++){let r=this.colliderGroups[e].colliders[o],i=r.shape.calculateCollision(r.colliderMatrix,t,this.settings.hitRadius,po);if(i<0){t.addScaledVector(po,-i),t.sub(No);let n=t.length();t.multiplyScalar(this._worldSpaceBoneLength/n).add(No)}}}_calcWorldSpaceBoneLength(){po.setFromMatrixPosition(this.bone.matrixWorld),this.child?Uo.setFromMatrixPosition(this.child.matrixWorld):(Uo.copy(this._initialLocalChildPosition),Uo.applyMatrix4(this.bone.matrixWorld)),this._worldSpaceBoneLength=po.sub(Uo).length()}_getMatrixCenterToWorld(){return this._center?this._center.matrixWorld:gr}_getMatrixWorldToCenter(){return this._center?this._center.userData.inverseCacheProxy.inverse:gr}};function Lc(t,e){let o=[],r=t;for(;r!==null;)o.unshift(r),r=r.parent;o.forEach(i=>{e(i)})}function _r(t,e){t.children.forEach(o=>{e(o)||_r(o,e)})}function Rc(t){var e;let o=new Map;for(let r of t){let i=r;do{let n=((e=o.get(i))!=null?e:0)+1;if(n===t.size)return i;o.set(i,n),i=i.parent}while(i!==null)}return null}var $n=class{constructor(){this._joints=new Set,this._sortedJoints=[],this._hasWarnedCircularDependency=!1,this._ancestors=[],this._objectSpringBonesMap=new Map,this._isSortedJointsDirty=!1,this._relevantChildrenUpdated=this._relevantChildrenUpdated.bind(this)}get joints(){return this._joints}get springBones(){return console.warn("VRMSpringBoneManager: springBones is deprecated. use joints instead."),this._joints}get colliderGroups(){let t=new Set;return this._joints.forEach(e=>{e.colliderGroups.forEach(o=>{t.add(o)})}),Array.from(t)}get colliders(){let t=new Set;return this.colliderGroups.forEach(e=>{e.colliders.forEach(o=>{t.add(o)})}),Array.from(t)}addJoint(t){this._joints.add(t);let e=this._objectSpringBonesMap.get(t.bone);e==null&&(e=new Set,this._objectSpringBonesMap.set(t.bone,e)),e.add(t),this._isSortedJointsDirty=!0}addSpringBone(t){console.warn("VRMSpringBoneManager: addSpringBone() is deprecated. use addJoint() instead."),this.addJoint(t)}deleteJoint(t){this._joints.delete(t),this._objectSpringBonesMap.get(t.bone).delete(t),this._isSortedJointsDirty=!0}deleteSpringBone(t){console.warn("VRMSpringBoneManager: deleteSpringBone() is deprecated. use deleteJoint() instead."),this.deleteJoint(t)}setInitState(){this._sortJoints();for(let t=0;t<this._sortedJoints.length;t++){let e=this._sortedJoints[t];e.bone.updateMatrix(),e.bone.updateWorldMatrix(!1,!1),e.setInitState()}}reset(){this._sortJoints();for(let t=0;t<this._sortedJoints.length;t++){let e=this._sortedJoints[t];e.bone.updateMatrix(),e.bone.updateWorldMatrix(!1,!1),e.reset()}}update(t){this._sortJoints();for(let e=0;e<this._ancestors.length;e++)this._ancestors[e].updateWorldMatrix(e===0,!1);for(let e=0;e<this._sortedJoints.length;e++){let o=this._sortedJoints[e];o.bone.updateMatrix(),o.bone.updateWorldMatrix(!1,!1),o.update(t),_r(o.bone,this._relevantChildrenUpdated)}}_sortJoints(){if(!this._isSortedJointsDirty)return;let t=[],e=new Set,o=new Set,r=new Set;for(let n of this._joints)this._insertJointSort(n,e,o,t,r);this._sortedJoints=t;let i=Rc(r);this._ancestors=[],i&&(this._ancestors.push(i),_r(i,n=>{var s,l;return((l=(s=this._objectSpringBonesMap.get(n))==null?void 0:s.size)!=null?l:0)>0?!0:(this._ancestors.push(n),!1)})),this._isSortedJointsDirty=!1}_insertJointSort(t,e,o,r,i){if(o.has(t))return;if(e.has(t)){this._hasWarnedCircularDependency||(console.warn("VRMSpringBoneManager: Circular dependency detected"),this._hasWarnedCircularDependency=!0);return}e.add(t);let n=t.dependencies;for(let s of n){let l=!1,a=null;Lc(s,c=>{let d=this._objectSpringBonesMap.get(c);if(d)for(let u of d)l=!0,this._insertJointSort(u,e,o,r,i);else l||(a=c)}),a&&i.add(a)}r.push(t),o.add(t)}_relevantChildrenUpdated(t){var e,o;return((o=(e=this._objectSpringBonesMap.get(t))==null?void 0:e.size)!=null?o:0)>0?!0:(t.updateWorldMatrix(!1,!1),!1)}},Jn="VRMC_springBone_extended_collider",Pc=new Set(["1.0","1.0-beta"]),Cc=new Set(["1.0"]),Es=class yo{get name(){return yo.EXTENSION_NAME}constructor(e,o){var r;this.parser=e,this.jointHelperRoot=o?.jointHelperRoot,this.colliderHelperRoot=o?.colliderHelperRoot,this.useExtendedColliders=(r=o?.useExtendedColliders)!=null?r:!0}afterRoot(e){return ti(this,null,function*(){e.userData.vrmSpringBoneManager=yield this._import(e)})}_import(e){return ti(this,null,function*(){let o=yield this._v1Import(e);if(o!=null)return o;let r=yield this._v0Import(e);return r??null})}_v1Import(e){return ti(this,null,function*(){var o,r,i,n,s;let l=e.parser.json;if(((o=l.extensionsUsed)==null?void 0:o.indexOf(yo.EXTENSION_NAME))===-1)return null;let a=new $n,c=yield e.parser.getDependencies("node"),d=(r=l.extensions)==null?void 0:r[yo.EXTENSION_NAME];if(!d)return null;let u=d.specVersion;if(!Pc.has(u))return console.warn(`VRMSpringBoneLoaderPlugin: Unknown ${yo.EXTENSION_NAME} specVersion "${u}"`),null;let f=(i=d.colliders)==null?void 0:i.map((g,p)=>{var m,b,M,v,x,y,w,R,P,C,N,S,B,_,L;let k=c[g.node];if(k==null)return console.warn(`VRMSpringBoneLoaderPlugin: The collider #${p} attempted to reference a node #${g.node} but not found. Skipping the collider`),null;let T=g.shape,E=(m=g.extensions)==null?void 0:m[Jn];if(this.useExtendedColliders&&E!=null){let V=E.specVersion;if(!Cc.has(V))console.warn(`VRMSpringBoneLoaderPlugin: Unknown ${Jn} specVersion "${V}". Fallbacking to the ${yo.EXTENSION_NAME} definition`);else{let D=E.shape;if(D.sphere)return this._importSphereCollider(k,{offset:new ut.Vector3().fromArray((b=D.sphere.offset)!=null?b:[0,0,0]),radius:(M=D.sphere.radius)!=null?M:0,inside:(v=D.sphere.inside)!=null?v:!1});if(D.capsule)return this._importCapsuleCollider(k,{offset:new ut.Vector3().fromArray((x=D.capsule.offset)!=null?x:[0,0,0]),radius:(y=D.capsule.radius)!=null?y:0,tail:new ut.Vector3().fromArray((w=D.capsule.tail)!=null?w:[0,0,0]),inside:(R=D.capsule.inside)!=null?R:!1});if(D.plane)return this._importPlaneCollider(k,{offset:new ut.Vector3().fromArray((P=D.plane.offset)!=null?P:[0,0,0]),normal:new ut.Vector3().fromArray((C=D.plane.normal)!=null?C:[0,0,1])})}}if(T.sphere)return this._importSphereCollider(k,{offset:new ut.Vector3().fromArray((N=T.sphere.offset)!=null?N:[0,0,0]),radius:(S=T.sphere.radius)!=null?S:0,inside:!1});if(T.capsule)return this._importCapsuleCollider(k,{offset:new ut.Vector3().fromArray((B=T.capsule.offset)!=null?B:[0,0,0]),radius:(_=T.capsule.radius)!=null?_:0,tail:new ut.Vector3().fromArray((L=T.capsule.tail)!=null?L:[0,0,0]),inside:!1});console.warn(`VRMSpringBoneLoaderPlugin: The collider #${p} has no valid shape. Skipping the collider`)}),h=(n=d.colliderGroups)==null?void 0:n.map((g,p)=>{var m;return{colliders:((m=g.colliders)!=null?m:[]).map(b=>{let M=f?.[b];return M??(console.warn(`VRMSpringBoneLoaderPlugin: The collider group #${p} attempted to reference a collider #${b} but not found. Skipping the collider`),null)}).filter(b=>b!=null),name:g.name}});return(s=d.springs)==null||s.forEach((g,p)=>{var m;let b=g.joints,M=(m=g.colliderGroups)==null?void 0:m.map(y=>{let w=h?.[y];return w??(console.warn(`VRMSpringBoneLoaderPlugin: The spring #${p} attempted to reference a collider group #${y} but not found. Skipping the collider group`),null)}).filter(y=>y!=null),v=g.center!=null?c[g.center]:void 0,x;b.forEach(y=>{if(x){let w=x.node,R=c[w],P=y.node,C=c[P],N={hitRadius:x.hitRadius,dragForce:x.dragForce,gravityPower:x.gravityPower,stiffness:x.stiffness,gravityDir:x.gravityDir!=null?new ut.Vector3().fromArray(x.gravityDir):void 0},S=this._importJoint(R,C,N,M);v&&(S.center=v),a.addJoint(S)}x=y})}),a.setInitState(),a})}_v0Import(e){return ti(this,null,function*(){var o,r,i;let n=e.parser.json;if(((o=n.extensionsUsed)==null?void 0:o.indexOf("VRM"))===-1)return null;let s=(r=n.extensions)==null?void 0:r.VRM,l=s?.secondaryAnimation;if(!l)return null;let a=l?.boneGroups;if(!a)return null;let c=new $n,d=yield e.parser.getDependencies("node"),u=(i=l.colliderGroups)==null?void 0:i.map((f,h)=>{var g;let p=d[f.node];return p==null?(console.warn(`VRMSpringBoneLoaderPlugin: The collider group #${h} attempted to reference a node #${f.node} but not found. Skipping the collider group`),null):{colliders:((g=f.colliders)!=null?g:[]).map((m,b)=>{var M,v,x;let y=new ut.Vector3(0,0,0);return m.offset&&y.set((M=m.offset.x)!=null?M:0,(v=m.offset.y)!=null?v:0,m.offset.z?-m.offset.z:0),this._importSphereCollider(p,{offset:y,radius:(x=m.radius)!=null?x:0,inside:!1})})}});return a?.forEach((f,h)=>{let g=f.bones;g&&g.forEach(p=>{var m,b,M,v;let x=d[p];if(x==null){console.warn(`VRMSpringBoneLoaderPlugin: The spring bone group #${h} attempted to reference a node #${p} but not found. Skipping the node`);return}let y=new ut.Vector3;f.gravityDir?y.set((m=f.gravityDir.x)!=null?m:0,(b=f.gravityDir.y)!=null?b:0,(M=f.gravityDir.z)!=null?M:0):y.set(0,-1,0);let w=f.center!=null?d[f.center]:void 0,R={hitRadius:f.hitRadius,dragForce:f.dragForce,gravityPower:f.gravityPower,stiffness:f.stiffiness,gravityDir:y},P=(v=f.colliderGroups)==null?void 0:v.map(C=>{let N=u?.[C];return N??(console.warn(`VRMSpringBoneLoaderPlugin: The spring #${h} attempted to reference a collider group #${C} but not found. Skipping the collider group`),null)}).filter(C=>C!=null);x.traverse(C=>{var N;let S=(N=C.children[0])!=null?N:null,B=this._importJoint(C,S,R,P);w&&(B.center=w),c.addJoint(B)})})}),e.scene.updateMatrixWorld(),c.setInitState(),c})}_importJoint(e,o,r,i){let n=new Sc(e,o,r,i);if(this.jointHelperRoot){let s=new vc(n);this.jointHelperRoot.add(s),s.renderOrder=this.jointHelperRoot.renderOrder}return n}_importSphereCollider(e,o){let r=new Cs(o),i=new mr(r);if(e.add(i),this.colliderHelperRoot){let n=new pr(i);this.colliderHelperRoot.add(n),n.renderOrder=this.colliderHelperRoot.renderOrder}return i}_importCapsuleCollider(e,o){let r=new Rs(o),i=new mr(r);if(e.add(i),this.colliderHelperRoot){let n=new pr(i);this.colliderHelperRoot.add(n),n.renderOrder=this.colliderHelperRoot.renderOrder}return i}_importPlaneCollider(e,o){let r=new Ps(o),i=new mr(r);if(e.add(i),this.colliderHelperRoot){let n=new pr(i);this.colliderHelperRoot.add(n),n.renderOrder=this.colliderHelperRoot.renderOrder}return i}};Es.EXTENSION_NAME="VRMC_springBone";var Ec=Es,ks=class{get name(){return"VRMLoaderPlugin"}constructor(t,e){var o,r,i,n,s,l,a,c,d,u;this.parser=t;let f=e?.helperRoot,h=e?.autoUpdateHumanBones;this.expressionPlugin=(o=e?.expressionPlugin)!=null?o:new Yl(t),this.firstPersonPlugin=(r=e?.firstPersonPlugin)!=null?r:new Zl(t),this.humanoidPlugin=(i=e?.humanoidPlugin)!=null?i:new i0(t,{helperRoot:f,autoUpdateHumanBones:h}),this.lookAtPlugin=(n=e?.lookAtPlugin)!=null?n:new b0(t,{helperRoot:f}),this.metaPlugin=(s=e?.metaPlugin)!=null?s:new M0(t),this.mtoonMaterialPlugin=(l=e?.mtoonMaterialPlugin)!=null?l:new N0(t),this.materialsHDREmissiveMultiplierPlugin=(a=e?.materialsHDREmissiveMultiplierPlugin)!=null?a:new B0(t),this.materialsV0CompatPlugin=(c=e?.materialsV0CompatPlugin)!=null?c:new G0(t),this.springBonePlugin=(d=e?.springBonePlugin)!=null?d:new Ec(t,{colliderHelperRoot:f,jointHelperRoot:f}),this.nodeConstraintPlugin=(u=e?.nodeConstraintPlugin)!=null?u:new fc(t,{helperRoot:f})}beforeRoot(){return $o(this,null,function*(){yield this.materialsV0CompatPlugin.beforeRoot(),yield this.mtoonMaterialPlugin.beforeRoot()})}loadMesh(t){return $o(this,null,function*(){return yield this.mtoonMaterialPlugin.loadMesh(t)})}getMaterialType(t){let e=this.mtoonMaterialPlugin.getMaterialType(t);return e??null}extendMaterialParams(t,e){return $o(this,null,function*(){yield this.materialsHDREmissiveMultiplierPlugin.extendMaterialParams(t,e),yield this.mtoonMaterialPlugin.extendMaterialParams(t,e)})}afterRoot(t){return $o(this,null,function*(){yield this.metaPlugin.afterRoot(t),yield this.humanoidPlugin.afterRoot(t),yield this.expressionPlugin.afterRoot(t),yield this.lookAtPlugin.afterRoot(t),yield this.firstPersonPlugin.afterRoot(t),yield this.springBonePlugin.afterRoot(t),yield this.nodeConstraintPlugin.afterRoot(t),yield this.mtoonMaterialPlugin.afterRoot(t);let e=t.userData.vrmMeta,o=t.userData.vrmHumanoid;if(e&&o){let r=new T0({scene:t.scene,expressionManager:t.userData.vrmExpressionManager,firstPerson:t.userData.vrmFirstPerson,humanoid:o,lookAt:t.userData.vrmLookAt,meta:e,materials:t.userData.vrmMToonMaterials,springBoneManager:t.userData.vrmSpringBoneManager,nodeConstraintManager:t.userData.vrmNodeConstraintManager});t.userData.vrm=r}})}};function kc(t){let e=new Set;return t.traverse(o=>{if(!o.isMesh)return;let r=o;e.add(r)}),e}function es(t,e,o){if(e.size===1){let n=e.values().next().value;if(n.weight===1)return t[n.index]}let r=new Float32Array(t[0].count*3),i=0;if(o)i=1;else for(let n of e)i+=n.weight;for(let n of e){let s=t[n.index],l=n.weight/i;for(let a=0;a<s.count;a++)r[a*3+0]+=s.getX(a)*l,r[a*3+1]+=s.getY(a)*l,r[a*3+2]+=s.getZ(a)*l}return new Is.BufferAttribute(r,3)}function Ic(t){var e;let o=kc(t.scene),r=new Map,i=(e=t.expressionManager)==null?void 0:e.expressionMap;if(i!=null)for(let[n,s]of Object.entries(i)){let l=new Set;for(let a of s.binds)if(a instanceof ni){if(a.weight!==0)for(let c of a.primitives){let d=r.get(c);d==null&&(d=new Map,r.set(c,d));let u=d.get(n);u==null&&(u=new Set,d.set(n,u)),u.add(a)}l.add(a)}for(let a of l)s.deleteBind(a)}for(let n of o){let s=r.get(n);if(s==null)continue;let l=n.geometry.morphAttributes;n.geometry.morphAttributes={};let a=n.geometry.clone();n.geometry=a;let c=a.morphTargetsRelative,d=l.position!=null,u=l.normal!=null,f={},h={},g=[];if(d||u){d&&(f.position=[]),u&&(f.normal=[]);let p=0;for(let[m,b]of s)d&&(f.position[p]=es(l.position,b,c)),u&&(f.normal[p]=es(l.normal,b,c)),i?.[m].addBind(new ni({index:p,weight:1,primitives:[n]})),h[m]=p,g.push(0),p++}a.morphAttributes=f,n.morphTargetDictionary=h,n.morphTargetInfluences=g}}function ai(t,e,o){if(t.getComponent)return t.getComponent(e,o);{let r=t.array[e*t.itemSize+o];return t.normalized&&(r=Vs.MathUtils.denormalize(r,t.array)),r}}function Ns(t,e,o,r){t.setComponent?t.setComponent(e,o,r):(t.normalized&&(r=Us.MathUtils.normalize(r,t.array)),t.array[e*t.itemSize+o]=r)}function Vc(t){var e;let o=Uc(t),r=new Set;for(let u of o)r.has(u.geometry)&&(u.geometry=zc(u.geometry)),r.add(u.geometry);let i=new Map;for(let u of r){let f=u.getAttribute("skinIndex"),h=(e=i.get(f))!=null?e:new Map;i.set(f,h);let g=u.getAttribute("skinWeight"),p=Nc(f,g);h.set(g,p)}let n=new Map;for(let u of o){let f=Oc(u,i);n.set(u,f)}let s=[];for(let[u,f]of n){let h=!1;for(let g of s)if(Bc(f,g.boneInverseMap)){h=!0,g.meshes.add(u);for(let[p,m]of f)g.boneInverseMap.set(p,m);break}h||s.push({boneInverseMap:f,meshes:new Set([u])})}let l=new Map,a=new yr,c=new yr,d=new yr;for(let u of s){let{boneInverseMap:f,meshes:h}=u,g=Array.from(f.keys()),p=Array.from(f.values()),m=new xo.Skeleton(g,p),b=c.getOrCreate(m);for(let M of h){let v=M.geometry.getAttribute("skinIndex"),x=a.getOrCreate(v),y=M.skeleton.bones,w=y.map(C=>d.getOrCreate(C)).join(","),R=`${x};${b};${w}`,P=l.get(R);P==null&&(P=v.clone(),Dc(P,y,g),l.set(R,P)),M.geometry.setAttribute("skinIndex",P)}for(let M of h)M.bind(m,new xo.Matrix4)}}function Uc(t){let e=new Set;return t.traverse(o=>{if(!o.isSkinnedMesh)return;let r=o;e.add(r)}),e}function Nc(t,e){let o=new Set;for(let r=0;r<t.count;r++)for(let i=0;i<t.itemSize;i++){let n=ai(t,r,i);ai(e,r,i)!==0&&o.add(n)}return o}function Oc(t,e){let o=new Map,r=t.skeleton,i=t.geometry,n=i.getAttribute("skinIndex"),s=i.getAttribute("skinWeight"),l=e.get(n),a=l?.get(s);if(!a)throw new Error("Unreachable. attributeUsedIndexSetMap does not know the skin index attribute or the skin weight attribute.");for(let c of a)o.set(r.bones[c],r.boneInverses[c]);return o}function Bc(t,e){for(let[o,r]of t.entries()){let i=e.get(o);if(i!=null&&!Fc(r,i))return!1}return!0}function Dc(t,e,o){let r=new Map;for(let n of e)r.set(n,r.size);let i=new Map;for(let[n,s]of o.entries()){let l=r.get(s);i.set(l,n)}for(let n=0;n<t.count;n++)for(let s=0;s<t.itemSize;s++){let l=ai(t,n,s),a=i.get(l);Ns(t,n,s,a)}t.needsUpdate=!0}function Fc(t,e,o){if(o=o||1e-4,t.elements.length!=e.elements.length)return!1;for(let r=0,i=t.elements.length;r<i;r++)if(Math.abs(t.elements[r]-e.elements[r])>o)return!1;return!0}var yr=class{constructor(){this._objectIndexMap=new Map,this._index=0}get(t){return this._objectIndexMap.get(t)}getOrCreate(t){let e=this._objectIndexMap.get(t);return e==null&&(e=this._index,this._objectIndexMap.set(t,e),this._index++),e}};function zc(t){var e,o,r,i;let n=new xo.BufferGeometry;n.name=t.name,n.setIndex(t.index);for(let[s,l]of Object.entries(t.attributes))n.setAttribute(s,l);for(let[s,l]of Object.entries(t.morphAttributes)){let a=s;n.morphAttributes[a]=l.concat()}n.morphTargetsRelative=t.morphTargetsRelative,n.groups=[];for(let s of t.groups)n.addGroup(s.start,s.count,s.materialIndex);return n.boundingSphere=(o=(e=t.boundingSphere)==null?void 0:e.clone())!=null?o:null,n.boundingBox=(i=(r=t.boundingBox)==null?void 0:r.clone())!=null?i:null,n.drawRange.start=t.drawRange.start,n.drawRange.count=t.drawRange.count,n.userData=t.userData,n}function ts(t){if(Object.values(t).forEach(e=>{e!=null&&e.isTexture&&e.dispose()}),t.isShaderMaterial){let e=t.uniforms;e&&Object.values(e).forEach(o=>{let r=o.value;r!=null&&r.isTexture&&r.dispose()})}t.dispose()}function Hc(t){let e=t.geometry;e&&e.dispose();let o=t.skeleton;o&&o.dispose();let r=t.material;r&&(Array.isArray(r)?r.forEach(i=>ts(i)):r&&ts(r))}function Wc(t){t.traverse(Hc)}function jc(t,e){var o,r;console.warn("VRMUtils.removeUnnecessaryJoints: removeUnnecessaryJoints is deprecated. Use combineSkeletons instead. combineSkeletons contributes more to the performance improvement. This function will be removed in the next major version.");let i=(o=e?.experimentalSameBoneCounts)!=null?o:!1,n=[];t.traverse(a=>{a.type==="SkinnedMesh"&&n.push(a)});let s=new Map,l=0;for(let a of n){let c=a.geometry.getAttribute("skinIndex");if(s.has(c))continue;let d=new Map,u=new Map;for(let f=0;f<c.count;f++)for(let h=0;h<c.itemSize;h++){let g=ai(c,f,h),p=d.get(g);p==null&&(p=d.size,d.set(g,p),u.set(p,g)),Ns(c,f,h,p)}c.needsUpdate=!0,s.set(c,u),l=Math.max(l,d.size)}for(let a of n){let c=a.geometry.getAttribute("skinIndex"),d=s.get(c),u=[],f=[],h=i?l:d.size;for(let p=0;p<h;p++){let m=(r=d.get(p))!=null?r:0;u.push(a.skeleton.bones[m]),f.push(a.skeleton.boneInverses[m])}let g=new fi.Skeleton(u,f);a.bind(g,new fi.Matrix4)}}function Gc(t,e){let o=t.position.count,r=new Array(o),i=0,n=e.array;for(let s=0;s<n.length;s++){let l=n[s];r[l]||(r[l]=!0,i++)}return{isVertexUsed:r,vertexCount:o,verticesUsed:i}}function Xc(t){let e=[],o=[],r=0;for(let i=0;i<t.length;i++)if(t[i]){let n=r++;e[i]=n,o[n]=i}return{originalIndexNewIndexMap:e,newIndexOriginalIndexMap:o}}function qc(t,e){var o,r,i,n;e.name=t.name,e.morphTargetsRelative=t.morphTargetsRelative,t.groups.forEach(s=>{e.addGroup(s.start,s.count,s.materialIndex)}),e.boundingBox=(r=(o=t.boundingBox)==null?void 0:o.clone())!=null?r:null,e.boundingSphere=(n=(i=t.boundingSphere)==null?void 0:i.clone())!=null?n:null,e.setDrawRange(t.drawRange.start,t.drawRange.count),e.userData=t.userData}function Yc(t,e,o){let r=e.array,i=new r.constructor(r.length);for(let n=0;n<r.length;n++){let s=r[n];i[n]=o[s]}t.setIndex(new kr(i,e.itemSize,e.normalized))}function li(t,e,o){let r=t.constructor,i=new r(e.length*o),n=!0;for(let s=0;s<e.length;s++){let l=e[s]*o,a=s*o;for(let c=0;c<o;c++){let d=t[l+c];i[a+c]=d,n=n&&d===0}}return[i,n]}function Qc(t){var e;let o=new Map,r=[];for(let[i,n]of Object.entries(t))if(n.isInterleavedBufferAttribute){let s=n,l=s.data,a=(e=o.get(l))!=null?e:[];o.set(l,a),a.push([i,s])}else{let s=n;r.push([i,s])}return[o,r]}function Zc(t,e,o){let[r,i]=Qc(e);for(let[n,s]of r){let l=n.array,{stride:a}=n,[c,d]=li(l,o,a),u=new Gt.InterleavedBuffer(c,a);u.setUsage(n.usage);for(let[f,h]of s){let{itemSize:g,offset:p,normalized:m}=h,b=new Gt.InterleavedBufferAttribute(u,g,p,m);t.setAttribute(f,b)}}for(let[n,s]of i){let l=s.array,{itemSize:a,normalized:c}=s,[d,u]=li(l,o,a);t.setAttribute(n,new kr(d,a,c))}}function Kc(t){var e;let o=new Map,r=[];for(let[i,n]of Object.entries(t)){let s=i;for(let l=0;l<n.length;l++){let a=n[l];if(a.isInterleavedBufferAttribute){let c=a,d=c.data,u=(e=o.get(d))!=null?e:[];o.set(d,u),u.push([s,l,c])}else{let c=a;r.push([s,l,c])}}}return[o,r]}function $c(t,e,o){var r,i;let n=!0,[s,l]=Kc(e),a={};for(let[c,d]of s){let u=c.array,{stride:f}=c,[h,g]=li(u,o,f);n=n&&g;let p=new Gt.InterleavedBuffer(h,f);p.setUsage(c.usage);for(let[m,b,M]of d){let{itemSize:v,offset:x,normalized:y}=M,w=new Gt.InterleavedBufferAttribute(p,v,x,y);(r=a[m])!=null||(a[m]=[]),a[m][b]=w}}for(let[c,d,u]of l){let f=u,h=f.array,{itemSize:g,normalized:p}=f,[m,b]=li(h,o,g);n=n&&b,(i=a[c])!=null||(a[c]=[]),a[c][d]=new kr(m,g,p)}t.morphAttributes=n?{}:a}function Jc(t){let e=new Map;t.traverse(o=>{if(!o.isMesh)return;let r=o,i=r.geometry,n=i.index;if(n==null)return;let s=e.get(i);if(s!=null){r.geometry=s;return}let{isVertexUsed:l,vertexCount:a,verticesUsed:c}=Gc(i.attributes,n);if(c===a)return;let{originalIndexNewIndexMap:d,newIndexOriginalIndexMap:u}=Xc(l),f=new Gt.BufferGeometry;qc(i,f),e.set(i,f),Yc(f,n,d),Zc(f,i.attributes,u),$c(f,i.morphAttributes,u),r.geometry=f}),Array.from(e.keys()).forEach(o=>{o.dispose()})}function ed(t){var e;((e=t.meta)==null?void 0:e.metaVersion)==="0"&&(t.scene.rotation.y=Math.PI)}var mo=class{constructor(){}};mo.combineMorphs=Ic,mo.combineSkeletons=Vc,mo.deepDispose=Wc,mo.removeUnnecessaryJoints=jc,mo.removeUnnecessaryVertices=Jc,mo.rotateVRM0=ed;var td={wool:[.16,.078,.13],twill:[.07,.048,.085],cotton:[.09,.036,.075],jersey:[.085,.032,.075],satin:[.19,.018,.14],mesh:[.055,.022,.056],leather:[.012,.033,.095]};function od(t){if(!t)return"";let e=t==="elbow",o=t==="hip";return`{
  vec3 mm=fibreRest*1000.;
  float side=abs(mm.x);
  float t=${e?"coord.y":"mm.y"};
  float mask=${e?"1.-smoothstep(26.,94.,abs(t-328.))":o?"smoothstep(790.,840.,t)*(1.-smoothstep(887.,935.,t))*smoothstep(22.,70.,side)":"smoothstep(1020.,1095.,t)*(1.-smoothstep(1155.,1215.,t))*smoothstep(36.,116.,side)"};
  float phase=${e?"t+14.*arc.y+6.*arc.x":"t+.23*side+.12*mm.z+.055*mm.x"};
  float wave=sin(phase*.235+1.3*sin(phase*.047+mm.z*.025))+.36*sin(phase*.39-mm.x*.042);
  vec3 grad=(dFdx(wave)*ex+dFdy(wave)*ey)*sign(det)/max(abs(det),1e-10);
  float area=length(cross(dFdx(fibreRest),dFdy(fibreRest)));
  float ratio=length(cross(tx,ty))/max(area,1.e-12);
  float compression=1.-smoothstep(.72,1.035,ratio);
  float amplitude=mask*(1.-alloyMask)*(1.-smoothstep(.002,.006,fibrePixel))
                 *(${e?".09+.93":o?".065+.49":".14+.63"}*compression);
  slope+=grad*.001*amplitude;
  roughnessFactor+=.045*compression*mask*(1.-alloyMask);
 }`}function Ke(t,e="cotton",o="0.",r=""){let i={satin:.32,jersey:.065,wool:.024,mesh:.042,twill:.036,cotton:.026,leather:0}[e],[n,s,l]=td[e],a=`varying vec3 fibreRest;
`;e!=="jersey"&&!t.vertexShader.includes("tailorRest")&&(t.vertexShader=`attribute vec3 tailorRest;
`+t.vertexShader),t.vertexShader=a+t.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 fibreRest=`+(e==="jersey"?"cosmeticRest":"tailorRest")+";"),t.fragmentShader=a+t.fragmentShader,t.fragmentShader=`
 float fibreHash(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float fibreNoise(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 a=vec3(1.,0.,0.),b=a.yxz,c=a.yzx;
  return mix(mix(mix(fibreHash(i),fibreHash(i+a),f.x),mix(fibreHash(i+b),fibreHash(i+a+b),f.x),f.y),
             mix(mix(fibreHash(i+c),fibreHash(i+a+c),f.x),mix(fibreHash(i+b+c),fibreHash(i+a+b+c),f.x),f.y),f.z)-.5;
 }
 float threadLine(float d,float width){
  float aa=clamp(fwidth(d)*.52,.08,2.);
  return 1.-smoothstep(max(0.,width-aa),width+aa,abs(d));
 }
 float stitches(float distanceMM,float along){
  float dash=.68+.32*cos(along*1.85)*(1.-smoothstep(.65,1.8,fwidth(along)));
  return threadLine(distanceMM,.44)*dash;
 }
 `+t.fragmentShader.replace("#include <color_fragment>",`
  #include <color_fragment>
  float relief=0.;`).replace("#include <roughnessmap_fragment>",`
  #include <roughnessmap_fragment>
  float alloyMask=clamp(${o},0.,1.);
  float fibrePixel=max(length(dFdx(fibreRest)),length(dFdy(fibreRest)));
  float napDetail=fibreNoise(fibreRest*vec3(610.,920.,670.))*(1.-smoothstep(.00052,.0026,fibrePixel));
  float fibreSlub=fibreNoise(fibreRest*vec3(95.,260.,94.));
  float textureVariation=napDetail+.52*fibreSlub;
  relief+=${s}*textureVariation;
  ${e==="leather"||e==="satin"?`
  float finishCloud=fibreNoise(fibreRest*vec3(38.,62.,38.));
  roughnessFactor+=${e==="leather"?".145":".082"}*finishCloud*(1.-alloyMask);
  `:""}
  roughnessFactor=mix(clamp(roughnessFactor+${l}*textureVariation-.085*clamp(relief,0.,1.),.24,.96),.27,alloyMask);
  diffuseColor.rgb*=1.+(.092*napDetail+.056*fibreSlub)*(1.-alloyMask);
 `).replace("#include <metalnessmap_fragment>",`
  #include <metalnessmap_fragment>
  metalnessFactor=mix(metalnessFactor,.81,alloyMask);
 `).replace("#include <normal_fragment_maps>",`
  #include <normal_fragment_maps>
  vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
  vec3 ex=cross(ty,normal),ey=cross(normal,tx);
  float det=dot(tx,ex);
  vec3 slope=(dFdx(relief)*ex+dFdy(relief)*ey)*.001*sign(det)/max(abs(det),1e-10);
  ${od(r)}
  normal=normalize(normal-slope/(1.+2.3*length(slope)));`).replace("#include <opaque_fragment>",`
  {
  // A soft grazing highlight from the fibre nap and a shoulder for white cloth.
  float nap=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  float halo=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),1.7);
  vec3 fibreTint=sqrt(max(vec3(0.),diffuseColor.rgb))*(1.-alloyMask);
  vec3 grazing=vec3(.34);
  #if NUM_DIR_LIGHTS > 0
   vec3 lightAxis=directionalLights[0].direction;
   vec3 halfAxis=normalize(lightAxis+normalize(vViewPosition));
   vec3 along=ex*dFdx(fibreRest.y)+ey*dFdy(fibreRest.y);
   float axis=dot(along,halfAxis)*inversesqrt(max(1.e-22,dot(along,along)));
   float band=exp(-axis*axis*36.)*pow(max(0.,dot(normal,halfAxis)),6.);
   vec3 incident=min(vec3(1.2),directionalLights[0].color*.54)*max(0.,dot(normal,lightAxis));
   grazing+=incident;
   outgoingLight+=fibreTint*incident*band*${i.toFixed(3)};
  #endif
  outgoingLight+=fibreTint*grazing*(${n}*(.58*halo+.42*nap));
  outgoingLight*=1.-.06*clamp(-relief,0.,1.);
  vec3 excess=max(vec3(0.),outgoingLight-.86);
  outgoingLight-=excess*excess/(excess+.64);
  }
  #include <opaque_fragment>`)}function Os(t,e){Object.assign(t.uniforms,e),Ke(t,"jersey"),t.fragmentShader=`uniform int innerFabric,laceStyle; uniform sampler2D printMap,laceMap; uniform vec4 liningTone; uniform bool hasPrint;
`+t.fragmentShader.replace("#include <roughnessmap_fragment>",`
  // Millimetres in bind space. Fade yarn detail before the pixel footprint
  // spans a period. Keep the lining opaque, including under the net jacket.
  vec2 loom=vec2(atan(makeupPos.x,makeupPos.z+.023)*(832./6.2831853),1000.*makeupPos.y);
  float yarnPixel=max(length(dFdx(loom)),length(dFdy(loom)));
  float fineThread=1.-smoothstep(.32,.99,yarnPixel);
  float needle=sin(loom.x*3.6249146)*cos(loom.y*4.32)*fineThread;
  float edgeGold=threadLine(seam-3.6,.64);
  float textileRough=.84;
  if(innerFabric==1 || laceStyle>0){

   vec2 uvLace=vec2(abs(loom.x),loom.y)/104.+vec2(.37,.24);
   if(laceStyle==1 || laceStyle==2)uvLace+=upper?vec2(-.11,.46):vec2(-.10,.36);
   if(laceStyle==3)uvLace*=1.25;
   float flower=texture2D(laceMap,uvLace).a;
   float u=abs(loom.x),h=loom.y;
   float xx=abs(makeupPos.x)*1000.;
   float facePanel=smoothstep(0.,52.,makeupPos.z*1000.);
   // Offset diagonal threads, integrated into their average at distance.
   vec2 meshPhase=vec2(loom.x+.78*h,loom.x-.78*h)*1.09;
   float meshLine=min(abs(sin(meshPhase.x)),abs(sin(meshPhase.y)));
   float meshLace=mix(.25,1.-smoothstep(.07,.33,meshLine),1.-smoothstep(.45,1.85,yarnPixel));
   float scallopPhase=u*(6.2831853/26.);
   float wave=.5+.5*cos(scallopPhase);
   float freeEdge=border.y;
   float keep=1.;
   float satinBand=0.;
   float cord=0.;
   if(laceStyle==1){
    if(upper){
     freeEdge=border.z;
     keep=smoothstep(10.,25.,border.x)*(1.-smoothstep(1270.,1298.,h))*facePanel;
     satinBand=max(1.-smoothstep(7.,9.,border.x),smoothstep(1285.,1306.,h));
     cord=threadLine(xx-68.-.002*(h-1245.)*(h-1245.),1.32)*facePanel;
     cord+=threadLine(border.w-3.,1.8);
    }else{
     keep=1.-smoothstep(29.,47.,xx);
     satinBand=1.-keep;
    }
   }else if(laceStyle==2){
    float crossing=abs(h-(upper?1240.:935.))-.72*u;
    float straps=threadLine(crossing,3.85);
    satinBand=max(straps,1.-smoothstep(7.,8.,upper?border.x:border.y));
    if(upper){
     float plunge=xx*1.32+1204.-h;
     if(plunge<0. && facePanel>.8 && straps<.45 && border.y>=0.)discard;
     cord=threadLine(plunge,2.)*facePanel;
     keep=smoothstep(98.,114.,xx)*facePanel;
     if(border.y< -40.){
      satinBand=1.;
      freeEdge=seam;
      keep=0.;
     }
    }else keep=0.;
   }else if(laceStyle==3){
    float stay=xx-(upper?72.:88.)+.13*(h-(upper?1240.:975.));
    cord=(threadLine(stay,2.3)+threadLine(abs(stay)-4.,.72))*facePanel;
    satinBand=1.-smoothstep(5.,7.,border.x);
   }else keep=0.;
   float picot=freeEdge-keep*(1.+5.6*wave+.68*sin(8.*scallopPhase));
   if(keep>.01 && picot<0.)discard;
   cord+=threadLine(picot-1.1,1.05)+threadLine(picot-4.2,.56);
   cord+=threadLine(seam-1.55,1.24)*(1.-keep);
   if(!upper)cord+=threadLine(border.x-2.,1.8);
   float ribbon=clamp(max(satinBand,cord),0.,1.);
   float edging=threadLine(picot-8.-3.*wave,1.)*keep;
   float floss=max(flower,edging);
   vec3 threadDye=tone.a>.5?fabric:vec3(.009,.006,.012);
   vec3 lining=vec3(.78,.47,.395)*mix(vec3(1.),liningTone.rgb/vec3(.93,.62,.55),liningTone.a);
   float shade=upper?.46:.38;
   if(laceStyle==3)shade*=.72;
   vec3 tulle=mix(threadDye,lining,shade*(1.-.76*meshLace));
   vec3 yarn=threadDye*(.68+.22*needle+.21*floss);
   diffuseColor.rgb=mix(tulle,yarn,smoothstep(.04,.94,floss));
   diffuseColor.rgb=mix(diffuseColor.rgb,threadDye*(.64+.13*needle),ribbon);
   relief=.13*meshLace+.36*floss+.44*ribbon+.075*needle;
   textileRough=mix(.88-.17*floss,.49,ribbon);
  }
  if(innerFabric==2){
   textileRough=.31;
   relief+=.021*needle+.13*edgeGold;
   diffuseColor.rgb=mix(diffuseColor.rgb*.9,vec3(.92,.67,.38),.7*edgeGold);
  }else if(innerFabric==3){
   float pebble=fibreNoise(fibreRest*560.)*fineThread;
   textileRough=.395+.17*pebble;
   relief+=.21*pebble+.24*edgeStitch-.28*line;
   diffuseColor.rgb=mix(diffuseColor.rgb*(.68+.15*pebble),trim,.35*edgeStitch);
  }else if(innerFabric==4){
   textileRough=.94;
   diffuseColor.rgb*=.54+.19*fibreNoise(fibreRest*118.);
  }else if(innerFabric==5){
   float ribs=cos(loom.x*1.5707963+.26*sin(loom.y*.34))*(1.-smoothstep(1.,3.,yarnPixel));
   relief+=.34*ribs+.063*needle;
   diffuseColor.rgb*=.94+.22*ribs+.06*needle;
   textileRough=.79;
  }else if(innerFabric==0){
   relief+=.085*needle;
   diffuseColor.rgb*=1.+.076*needle;
  }
  // Paired lockstitch along the elastic, filtered at wide framing.
  float alongBand=loom.x*1.94;
  float twist=.35*sin(alongBand);
  float locks=threadLine(seam-2.6-twist,.48)+threadLine(seam-4.5+twist,.44);
  locks*=fineThread*smoothstep(-.83,-.1,cos(alongBand));
  diffuseColor.rgb=mix(diffuseColor.rgb,trim,.23*locks);
  relief+=.22*locks-.13*threadLine(seam-5.6,.64);
  if(hasPrint){
   // Five large repeats, with a main motif centered on narrow front panels.
   vec2 tileUV=vec2(loom.x,loom.y-(upper?1240.:909.))/166.4+vec2(.519,.70);
   vec2 dx=dFdx(tileUV),dy=dFdy(tileUV);
   dx.x-=5.*round(dx.x/5.);
   dy.x-=5.*round(dy.x/5.);
   float ink=textureGrad(printMap,tileUV,dx,dy).a*smoothstep(2.,5.,seam);
   diffuseColor.rgb=mix(diffuseColor.rgb,trim,.85*ink);
   relief+=.09*ink;
  }
  #include <roughnessmap_fragment>
  roughnessFactor=textileRough;`).replace("#include <opaque_fragment>",`
  vec3 clothView=normalize(vViewPosition);
  float edgeSheen=1.-clamp(dot(normal,clothView),0.,1.);
  vec3 threadTint=sqrt(max(diffuseColor.rgb,vec3(.0)));
  #if NUM_DIR_LIGHTS > 0
   vec3 toKey=directionalLights[0].direction;
   vec3 softKey=directionalLights[0].color*.38*smoothstep(-.25,.83,dot(normal,toKey));
   if(innerFabric==2){
    vec3 warpDir=ex*dFdx(loom.y)+ey*dFdy(loom.y);
    warpDir*=inversesqrt(max(dot(warpDir,warpDir),1.e-20));
    vec3 halfway=normalize(toKey+clothView);
    float silk=dot(warpDir,halfway);
    outgoingLight+=softKey*threadTint*.78*exp(-silk*silk*32.)*pow(max(0.,dot(normal,halfway)),4.);
   }
   if(innerFabric==4)outgoingLight+=threadTint*(.25+softKey)*.92*pow(edgeSheen,1.48);
  #endif
  #include <opaque_fragment>`)}import*as hi from"../island/three.module.min.js";var Ho=[["\u7D20\u8272","M4 19L19 4L20 5L5 20Z"],["\u661F\u661F","M12 1L15 8L23 9L17 14L19 22L12 18L5 22L7 14L1 9L9 8Z"],["\u7231\u5FC3","M12 22C-9 8 7 -3 12 7C17 -3 33 8 12 22Z"],["\u6708\u7259","M18 3A10 10 0 1 0 21 17A9 9 0 0 1 18 3Z"],["\u661F\u8292","M10 2Q11 12 19 13Q11 14 10 23Q9 14 1 13Q9 12 10 2M19 1L20 5L24 6L20 7L19 11L18 7L14 6L18 5Z"],["\u6CE2\u70B9","M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0"],["\u8774\u8776\u7ED3","M11 10Q0 0 2 12Q1 20 10 14L5 21L9 20L12 14L15 20L19 21L14 14Q23 20 22 12Q24 0 13 10Z"],["\u5C0F\u82B1","M9 7C8 0 16 0 15 7C22 2 25 11 18 12C25 16 18 23 15 17C16 24 8 24 9 17C4 23 -1 16 6 12C-1 11 2 2 9 7Z M14 12a2 2 0 1 1-4 0a2 2 0 1 1 4 0"],["\u8774\u8776","M12 11C0 -6 -2 10 6 13C-2 20 10 24 12 15C14 24 26 20 18 13C26 10 24 -6 12 11Z"],["\u83F1\u683C","M12 0L22 12L12 24L2 12Z M12 5L6 12L12 19L18 12Z"],["\u6A31\u6843","M6 14Q7 8 13 2Q14 9 18 15L16 15Q13 10 12 6Q9 9 8 14Z M13 3Q21 1 22 8Q16 8 13 3M11 16a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0M22 18a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0"],["\u732B\u722A","M7 14Q12 5 17 14Q24 23 12 20Q0 23 7 14M6 10a2 3 0 1 1-4 0a2 3 0 1 1 4 0M11 6a2 3 0 1 1-4 0a2 3 0 1 1 4 0M17 6a2 3 0 1 1-4 0a2 3 0 1 1 4 0M22 10a2 3 0 1 1-4 0a2 3 0 1 1 4 0"]],Ir=new Map;function Bs(t){if(!t)return null;if(Ir.has(t))return Ir.get(t);let e=document.createElement("canvas");e.width=e.height=640;let o=e.getContext("2d");o.fillStyle="white";let r=Ho.map(([,l])=>new Path2D(l));function i(l,a,c,d=0,u=t,f=1){for(let h of[-160,0,160])for(let g of[-160,0,160]){let p=l+h,m=a+g;p<-c||m<-c||p>160+c||m>160+c||(o.setTransform(4,0,0,4,p*4,m*4),o.rotate(d),o.scale(c/24,c/24),o.translate(-12,-12),o.globalAlpha=f,o.fill(r[u],"evenodd"))}}let n=[[12,18,24,-.32],[62,8,15,.17],[110,22,19,.4],[145,46,13,-.24],[39,57,17,.29],[83,48,25,-.18],[118,81,16,-.41],[5,88,22,.27],[61,99,15,-.23],[32,128,21,-.12],[91,139,23,.38],[139,124,18,-.32]];if(t===5||t===9)for(let l=0;l<8;l++)for(let a=0;a<4;a++){let c=40*a+20*(l%2),d=l*20;t===5?(i(c,d,[26,14,20,9][(l+a)%4]),i(c+19,d+4,7,0,5,.73)):(i(c,d,l%2?21:31),l%2===0&&i(c,d,11,0,9,.65),i(c+20,d,8,0,4,.8))}else if(t===11)for(let l=0;l<2;l++)for(let a=0;a<8;a++){let c=a*Math.PI/4;i(39+l*80+20*Math.sin(c)+7*(-1)**a,20*a+l*9,14+4*Math.cos(c),-.65*Math.cos(c)+.16*(-1)**a)}else n.forEach(([l,a,c,d],u)=>{let f=u%2?1:-1;i(l,a,c,d),t===1||t===4||t===3?(i(l+16,a+11,11,-d,t===1?4:1,.9),i(l+21,a-6,6,d,5,.8),i(l-14,a+15,8,d,t===4?5:1,.72),u%3===0&&i(l+5,a-18,9,.2,4)):t===2?(i(l-16*f,a+12,u%3?10:13,-d,u%3?2:4,.76),i(l+14,a-10,7,0,4)):t===7||t===8?(i(l+14*f,a+12,12,-d,7,.85),i(l+18*f,a-3,8,.3,7,.66),u%2&&i(l-11,a-12,8,0,5)):t===6?(i(l+18,a+6,8,-d,2,.85),i(l+12,a+14,5,0,5)):t===10&&(i(l-16,a+9,10,d,7,.87),i(l+14,a-8,8,0,5,.73))});let s=new hi.CanvasTexture(e);return s.wrapS=s.wrapT=hi.RepeatWrapping,s.anisotropy=4,Ir.set(t,s),s}import*as pi from"../island/three.module.min.js";function vo(){let t=document.createElement("canvas");t.width=t.height=1024;let e=t.getContext("2d");e.lineJoin=e.lineCap="round",e.scale(1024/104,1024/104);function o(l,a,c=1,d=0){let u=new Path2D(l);d&&(e.fillStyle="rgba(255,255,255,"+d+")",e.fill(u)),e.lineWidth=a,e.strokeStyle="rgba(255,255,255,"+c+")",e.stroke(u)}function r(l,a,c,d,u){e.save(),e.translate(l,a),e.rotate(c),e.scale(d,d),u(),e.restore()}function i(){o("M0 0Q-10 -12 2 -23Q11 -6 0 0Z",1.05,.98,.46),o("M0 0Q-1 -10 2 -23",.65);for(let l=1;l<14;l++){let a=-l*1.26,c=4.3*Math.sin(l*.21),d=l*l*.008;o(`M${d-c} ${a-3}l${c} 3l${c} -3`,.55,.86)}}function n(){for(let l=0;l<6;l++)r(0,0,l*1.047,1+.12*Math.sin(l*5),()=>{o("M0 -2C-2 -6 -14 -12 -8 -18Q-6 -23 -2 -20Q3 -25 6 -19C14 -17 6 -8 0 -2Z",1.28,1,.31),o("M-6 -16Q-6 -20 -2 -17Q2 -21 5 -17L6 -14",.82,.95);for(let a=-4;a<=4;a++)o(`M0 -3Q${a*.72} -7 ${a*1.4} ${-16+Math.abs(a)*.78}`,.54,.84)});o("M4 0a4 4 0 1 1-8 0a4 4 0 1 1 8 0",1.5,1,.91);for(let l=0;l<9;l++)r(0,0,l*.698,1,()=>o("M0 -5v-1",1.35))}for(let l of[-104,0,104])for(let a of[-104,0,104])r(l,a,0,1,()=>{o("M0 60C30 65 57 46 42 20C32 2 9 13 19 26C24 32 33 24 27 21M42 20C59 53 74 -3 104 5M0 5C9 7 14 17 14 32C14 75 72 51 64 89L61 104M61 0L60 12C59 47 75 56 104 60",1.42),o("M0 63Q40 69 47 34Q49 11 33 7M65 88C83 64 106 92 89 95C80 97 79 87 85 88",.83);for(let c=0;c<10;c++)o(`M${c*3+1} ${65-c*c*.085}l.3 .1`,1.29);r(40,46,.47,.92,i),r(17,57,-.95,.9,i),r(63,74,-.46,.87,i),r(67,79,1.05,1.05,i),r(60,24,-2.88,.81,i),r(26,85,2.06,1.2,i),r(19,78,-1.72,.94,i),r(88,20,-2.11,.75,i),r(28,78,.37,1.06,n),r(80,32,-.42,.84,n),r(27,39,.21,.42,n)});let s=new pi.CanvasTexture(t);return s.wrapS=s.wrapT=pi.RepeatWrapping,s.anisotropy=4,s}import*as je from"../island/three.module.min.js";function Ds(t,{patch:e,discarded:o,repairs:r}){let i=[];if(t.scene.traverse(s=>{if(!s.isSkinnedMesh)return;let l=[15593,8293].indexOf(s.geometry.attributes.position.count);if(l===-1)return;let a=new Set(o[l]),c=s.geometry.index.array,d=[];for(let u=0;u<c.length;u+=3)a.has(u/3)||d.push(c[u],c[u+1],c[u+2]);d.push(...r[l]),s.geometry.setIndex(d),i[l]=s.geometry.attributes}),!i[0]||!i[1])throw Error("Unexpected avatar topology");let n=i[0].position.count;for(let[s,l,a,c,d,u,f]of e){let{position:h,normal:g}=i[+(s>=n)],p=s>=n?s-n:s;h.setXYZ(p,l/1e6,a/1e6,c/1e6),g.setXYZ(p,d/1e4,u/1e4,f/1e4)}}function Fs(t,e,o,r,i,n,s){let l=t[0].geometry.attributes.position.count,a=t.map(u=>u.geometry.attributes),c={value:vo()},d=e.map(({style:u,p:f,bind:h,edges:g,indices:p,outer:m,rings:b,turn:M,uv:v,duplicates:x})=>{let y=new je.BufferGeometry,w=T=>T.concat(x.map(E=>T[E])),R=new je.Float32BufferAttribute(w(f).flat(),3);y.setAttribute("uv",new je.Float32BufferAttribute(v.flat(),2)),h=w(h);for(let T=0;T<R.array.length;T++)R.array[T]/=1e6;y.setAttribute("cosmeticRest",R);let P=R.clone();y.setAttribute("position",P),y.setAttribute("innerEdge",new je.Float32BufferAttribute(w(g).flat(),4)),y.setIndex(p);let C=new je.BufferGeometry;C.setAttribute("position",P),C.setIndex(p.map(T=>T<f.length?T:x[T-f.length])),r(h,t,y);let N=u<3,S=new je.MeshStandardMaterial({roughness:u===1||u===5?.82:.64,side:je.DoubleSide}),B={innerFabric:{value:0},laceStyle:{value:0},printMap:{value:null},hasPrint:{value:!1}};S.customProgramCacheKey=()=>"inner"+u,S.onBeforeCompile=T=>{Object.assign(T.uniforms,{tone:N?o.top:o.bottom,laceMap:c,liningTone:o.skin});let E=`varying vec4 border; varying vec3 makeupPos;
`;T.vertexShader=E+`attribute vec4 innerEdge; attribute vec3 cosmeticRest;
`+T.vertexShader.replace("#include <begin_vertex>",`
    #include <begin_vertex>
    border=innerEdge*.1;
    makeupPos=cosmeticRest;
   `),T.fragmentShader=E+`uniform vec4 tone;
`+T.fragmentShader.replace("#include <color_fragment>",`
    #include <color_fragment>
    bool upper=${N};
    float seam=min(border.x,max(border.y,min(border.z,border.w)));
    seam=max(0.,seam);
    vec2 p=vec2(abs(makeupPos.x),makeupPos.y);
    vec3 fabric=tone.a>.5?tone.rgb:vec3(.126,.091,.163);
    vec3 trim=dot(fabric,vec3(.3,.6,.1))>.55?vec3(.24,.1,.19):vec3(.97,.81,.73);
    float elastic=${[0,7,7,10,24,6,9,16,23,5,6,4][u+3]}.;
    float hem=${N?"border.x":"border.y"};
    float width=max(.55,fwidth(seam));
    float tape=1.-smoothstep(3.-width,3.+width,seam);
    float line=1.-smoothstep(.0,width,abs(hem-elastic));
    float inset=1.-smoothstep(elastic-width,elastic+width,hem);

    float stitch=1.-smoothstep(.0,width,abs(seam-1.6));
    float dart=${u===2?"abs(p.x-.066-.014*cos(17.*p.y)) * 1000.":"100."};
    float piping=1.-smoothstep(.6,2.5,dart);
    float along=1000.*(makeupPos.x+.67*makeupPos.z);
    float edgeStitch=stitches(seam-2.35,along);
    float binding=threadLine(seam-.82,.73);
    float pipingShade=exp(-abs(seam-3.8)*.72);
    float trimThread=cos(along*2.45)*(1.-smoothstep(.6,2.55,fwidth(along)));
    float bandRib=trimThread*inset;
    float joining=threadLine(hem-elastic-2.,.6);
    relief+=.09*bandRib+.17*joining-.16*pipingShade;
    relief+=.48*binding+.28*edgeStitch+.34*inset-.25*line+.24*piping;
    vec3 textileColor=fabric;
    textileColor*=1.+.066*bandRib+.055*joining-.13*pipingShade-.18*max(tape,inset)-.23*line-.16*piping;
    ${u===-3?"diffuseColor.rgb*=fabric*(1.-.1*exp(-seam*.7));relief=.08*binding;":"diffuseColor.rgb*=mix(textileColor,trim,.12*stitch+.11*line+.085*piping+.21*edgeStitch);"}
   `),Os(T,B)};let _=new je.SkinnedMesh(y,S);if(_.renderOrder=9,Object.assign(S,{stencilWrite:!0,stencilFunc:je.EqualStencilFunc,stencilRef:0}),_.name="Inner "+u,_.frustumCulled=!1,_.visible=!1,_.bind(t[0].skeleton,t[0].bindMatrix),_.normalizeSkinWeights(),!N||u<=-2)for(let T=0;T<P.count;T++){let[E,V,D,H,G]=h[T],q=H===1?E:G===1?V:H+G===0?D:-1;q<0||P.copyAt(T,a[+(q>=l)].cosmeticRest,q>=l?q-l:q)}i(_),P.copyArray(R.array);let L=n(_,!1);t[0].parent.add(_);function k(T){let E=new je.Vector3,V=new je.Vector3;y.attributes.normal||y.setAttribute("normal",new je.BufferAttribute(new Float32Array(P.count*3),3));let D=y.attributes.normal;if(L(T),N){let H=Math.max(0,T.chest);for(let G=0;G<f.length;G++){if(G>=b&&(G<m||M[G-m]>=b))continue;let q=R.getX(G),J=R.getZ(G),ie=R.getY(G);if(J<.052)continue;let z=Math.exp(-((q/.052)**2)-((ie-1.236)/.056)**2),F=.0018*Math.exp(-(((ie-1.154)/.028)**2)-(q/.058)**2);P.setZ(G,P.getZ(G)+F-H*.008*z*je.MathUtils.smoothstep(ie,1.181,1.223))}C.setAttribute("normal",D),C.computeVertexNormals()}for(let H=0;H<f.length;H++){if(H<b||H>=m&&M[H-m]<b)continue;let G=h[H];P.setXYZ(H,R.getX(H),R.getY(H),R.getZ(H)),E.set(0,0,0);for(let q=0;q<3;q++){let J=q<2?G[q+3]:1-G[3]-G[4];if(!J)continue;let ie=G[q],z=a[+(ie>=l)],F=ie>=l?ie-l:ie;E.addScaledVector(V.fromBufferAttribute(z.normal,F),J);for(let Y=0;Y<3;Y++)P.array[H*3+Y]+=J*(z.position.array[F*3+Y]-z.cosmeticRest.array[F*3+Y])}if(E.normalize(),u===4&&R.getZ(H)>.055){let q=Math.exp(-((R.getX(H)/.029)**2)-((R.getY(H)-1.054)/.025)**2);E.lerp(V.set(R.getX(H)*3,-.04,1),q).normalize(),P.setZ(H,P.getZ(H)+.005*q)}D.setXYZ(H,E.x,E.y,E.z)}x.forEach((H,G)=>{P.copyAt(f.length+G,P,H),D.copyAt(f.length+G,D,H)}),P.needsUpdate=D.needsUpdate=!0}return{mesh:_,style:u,upper:N,fit:k,finish:B}});return{meshes:d.map(u=>u.mesh),fit(u){for(let f of d)f.fit(u)},show(u){for(let{mesh:f,style:h,upper:g,finish:p}of d){let m=g?u.topShape:u.bottomShape,b=g?[-1,0,1,2,-2,-3,-2,0,2]:[6,3,4,5,7,8,8,7,4];f.visible=h===b[m],f.visible&&(p.innerFabric.value=g?u.topFabric:u.bottomFabric,p.laceStyle.value=Math.max(0,m-5),p.printMap.value=Bs(g?u.topPrint:u.bottomPrint),p.hasPrint.value=!!p.printMap.value,p.hasPrint.value&&s.add(p.printMap.value))}}}}import*as pe from"../island/three.module.min.js";var zs=["pixie","pony","twins","braid","hime","buns","wolf","plaits","lob"],Hs=["\u539F\u751F\u957F\u53D1","\u5FAE\u5377\u77ED\u53D1","\u4FA7\u5206\u76D8\u53D1","\u7CBE\u7075\u77ED\u53D1","\u6D41\u5149\u9AD8\u9A6C\u5C3E","\u87BA\u65CB\u53CC\u5C3E","\u4FA7\u7F16\u957F\u8FAB","\u9F50\u5218\u6D77\u59EC\u53D1","\u53CC\u4E38\u5B50",null,"\u5C42\u6B21\u72FC\u5C3E","\u53CC\u9EBB\u82B1\u8FAB","\u4E0D\u5BF9\u79F0\u957F\u6CE2\u6CE2"];function mi(t,e=Float32Array){let o=atob(t),r=new Uint8Array(o.length);for(let i=0;i<o.length;i++)r[i]=o.charCodeAt(i);return new e(r.buffer)}async function Ws(t,e=import.meta.url){let o;t.scene.traverse(_=>{_.material?.name==="tripo_mat_01a2bc52.001"&&(o=_)});let r=o.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("head")),i=o.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("neck")),{skinIndex:n,skinWeight:s}=o.geometry.attributes,l=await fetch(new URL("fringe.json",e)).then(_=>_.json()),a=await Promise.all(["bob","bun",...zs].map(async _=>{let L=await fetch(new URL(_+".json",e)).then(j=>j.json()),k=zs.includes(_);k&&(L.position=mi(L.position),L.index=new pe.BufferAttribute(mi(L.index,Uint16Array),1));let T=new pe.BufferGeometry,E=new pe.Float32BufferAttribute(L.position,3);if(T.setAttribute("position",E),k||T.scale(1e-5,1e-5,1e-5),_==="bob"){T.scale(.88,.79,.78),T.translate(0,.315,-.008);for(let j=0;j<E.count;j++){let K=E.getZ(j),U=E.getX(j);E.setZ(j,K-.024*pe.MathUtils.smoothstep(K,.018,.065)*(1-pe.MathUtils.smoothstep(Math.abs(U),.04,.069)))}}T.setIndex(L.index),_==="bun"&&rd(T),k?T.setAttribute("normal",new pe.BufferAttribute(mi(L.normal),3)):T.computeVertexNormals();let V=[],D=[],H=[],G=T.attributes.normal;for(let j=0;j<E.count;j++){let K=E.getY(j),U=E.getX(j),W=E.getZ(j);if(k){let te=.91*(1-pe.MathUtils.smoothstep(K,1.285,1.485));V.push(r,i>=0?i:r,0,0),D.push(1-te,te,0,0);continue}let oe=.48*(1-pe.MathUtils.smoothstep(K,1.405,1.512)),I=new Map([[r,1-oe]]);for(let te=0;te<4;te++){let re=L.near[j*4+te];for(let le=0;le<4;le++){let ge=n.getComponent(re,le);I.set(ge,(I.get(ge)||0)+oe*.25*s.getComponent(re,le))}}let Q=[...I].sort((te,re)=>re[1]-te[1]).slice(0,4),A=Q.reduce((te,re)=>te+re[1],0);for(let te=0;te<4;te++)V.push(Q[te]?.[0]??r),D.push((Q[te]?.[1]||0)/A);let O=(U*G.getX(j)+(W+.015)*G.getZ(j))/.1,X=Math.exp(-Math.pow((K-1.575+.007*Math.sin(U*77))/.016,2)),$=Math.exp(-Math.pow((K-1.673+.008*Math.sin(U*70))/.01,2)),ee=Math.sin((K-.45*W)*1230+Math.cos(U*90))*.044;H.push(pe.MathUtils.clamp(.36+.3*O+.29*X+.25*$+.14*G.getY(j)+ee,0,1),.5)}T.setAttribute("skinIndex",new pe.Uint16BufferAttribute(V,4)),T.setAttribute("skinWeight",new pe.Float32BufferAttribute(D,4)),T.setAttribute("uv",new pe.Float32BufferAttribute(k?mi(L.uv):H,2));let q=document.createElement("canvas");q.width=256,q.height=2;let J=q.getContext("2d"),ie=J.createLinearGradient(0,0,256,0);for(let[j,K]of[[0,"#8e535c"],[.35,"#cd8a88"],[.65,"#f6bfb2"],[1,"#fff0e5"]])ie.addColorStop(j,K);J.fillStyle=ie,J.fillRect(0,0,256,2);let z=new pe.CanvasTexture(q);z.colorSpace=pe.SRGBColorSpace;let F=o.material.clone();if(F.map=z,F.shadeMultiplyTexture=z,F.side=pe.DoubleSide,F.transparent=!1,F.depthWrite=!0,_==="bun"&&nd(F),_==="lob"){let j=F.onBeforeCompile.bind(F),K=F.customProgramCacheKey();F.customProgramCacheKey=()=>K+"lobLining",F.onBeforeCompile=(U,W)=>{j(U,W);let oe="material.diffuseColor = diffuseColor.rgb;";U.fragmentShader=U.fragmentShader.replace(oe,`
     float lining=(1.-smoothstep(.12,.36,(diffuseColor.r-diffuseColor.g)/max(.01,diffuseColor.r)))
                  *(1.-smoothstep(.4,.7,diffuseColor.r));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.185,.19)*(.58+diffuseColor.r),lining);
     ${oe}`)}}let Y=new pe.SkinnedMesh(T,F);if(Y.position.copy(o.position),Y.quaternion.copy(o.quaternion),Y.scale.copy(o.scale),Y.bind(o.skeleton,o.bindMatrix),Y.frustumCulled=!1,Y.name=_,Y.visible=!1,o.parent.add(Y),k){z.flipY=!0;let j=async()=>{Y.userData.loadMap=null;try{let K=await fetch(new URL(_+"-map.json",e)).then(W=>W.json()),U=new Image;U.src=K,await U.decode(),z.dispose(),z.image=U,z.needsUpdate=!0}catch(K){Y.userData.loadMap=j,console.error(_,K)}};return Y.userData.loadMap=j,["braid","lob","buns","twins"].includes(_)?[Y,sd(o,r,_)]:[Y]}return[Y,id(o,r,_,l)]})),c;t.scene.traverse(_=>{_.material?.name==="tripo_mat_01a2bc4f"&&(c=_)});let d;t.scene.traverse(_=>{_.material?.name==="tripo_mat_01a2bc52"&&(d=_)});let u=[132,155,131,103,57,6,2037,2073,2108,2124,2150,2175,2187,2208,2242,2300,2552,2735,3067,3074,3081,3034,3071,3035,3056,3068,2737,2553,2302,2243,2209,2188,2176,2151,2135,2149,2125,2109,2074,2038,9,58,106],f=new pe.BufferGeometry,h=[],g=[],p=[],m=[],b=[],M=d.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("head")),v=new pe.Vector3(0,1.444,-.014),x=new pe.Vector3;for(let _=0;_<=5;_++)for(let L=0;L<u.length;L++){let k=_/5,T=u.length,E=_*T+L,V=_*T+(L+1)%T;x.fromBufferAttribute(d.geometry.attributes.position,u[L]).lerp(v,k),x.y-=.004*Math.sin(Math.PI*k),h.push(...x.toArray()),b.push(.317,.409),p.push(M,0,0,0),m.push(1,0,0,0),_<5&&g.push(E,E+T,V),_<4&&g.push(V,E+T,V+T)}f.setAttribute("position",new pe.Float32BufferAttribute(h,3)),f.setAttribute("uv",new pe.Float32BufferAttribute(b,2)),f.setAttribute("skinIndex",new pe.Uint16BufferAttribute(p,4)),f.setAttribute("skinWeight",new pe.Float32BufferAttribute(m,4)),f.setIndex(g),f.computeVertexNormals();let y=new pe.SkinnedMesh(f,d.material.clone());y.material.side=pe.DoubleSide,y.material.name=d.material.name,y.frustumCulled=!1,y.bind(d.skeleton,d.bindMatrix),d.parent.add(y);let w=new pe.SphereGeometry(1,36,24);w.scale(.034,.056,.036),w.translate(0,1.453,-.027);let R=[],P=[],C=_=>c.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(_)),N=C("neck"),S=C("head");for(let _=0;_<w.attributes.position.count;_++){let L=pe.MathUtils.smoothstep(w.attributes.position.getY(_),1.416,1.479);R.push(N,S,0,0),P.push(1-L,L,0,0),w.attributes.uv.setXY(_,.19897,.94409)}w.setAttribute("skinIndex",new pe.Uint16BufferAttribute(R,4)),w.setAttribute("skinWeight",new pe.Float32BufferAttribute(P,4));let B=new pe.SkinnedMesh(w,c.material.clone());return B.bind(c.skeleton,c.bindMatrix),B.frustumCulled=!1,c.parent.add(B),a.splice(8,0,null),[[o],...a]}function id(t,e,o,r){let i=t.geometry.clone(),{position:n,skinIndex:s,skinWeight:l}=i.attributes,a=o==="bob",c=pe.MathUtils.smoothstep,d=a?null:new Set(r);for(let f=0;f<n.count;f++){let h=n.getX(f),g=n.getY(f),p=n.getZ(f),m=1-c(g,1.21,1.52),b=c(p,-.055,.05);if(a){let x=Math.max(0,1.514-g),y=c(x,.09,.315);g+=.65*x*(1-Math.exp(-x/.083))-.023*b*y,h*=1-.29*m;let w=c(x,.036,.21)*b;h+=Math.sign(h)*w*Math.max(0,.078-Math.abs(h)),p*=1-m*(.41+.31*b),p-=.014*b*y}else{let x=c(p,0,.066),y=1-c(g,1.433,1.514),w=c(g,1.57,1.64),R=1-x*(1-y);if(d.has(f))h*=1.09,g+=.32*Math.max(0,1.488-g);else{let C=1-c(g,1.51,1.605),N=x*(1-y)*C;h+=.023*N,g+=.012*x*(1-y),h*=1-.55*R,p=(p+.012)*(1-.69*R)-.012+.006*x,g+=Math.max(0,1.515-g)*.94,g-=w*.016}}n.setXYZ(f,h,g,p);let M=m*(a?.2:.32),v=0;for(let x=1;x<4;x++)l.getComponent(f,x)>l.getComponent(f,v)&&(v=x);s.setXYZW(f,e,s.getComponent(f,v),0,0),l.setXYZW(f,1-M,M,0,0)}let u=new pe.SkinnedMesh(i,t.material.clone());return u.bind(t.skeleton,t.bindMatrix),u.frustumCulled=!1,u.name=o,u.visible=!1,t.parent.add(u),u}function rd(t){let e=t.attributes.position,o=t.index.array,r=Array.from({length:e.count},()=>new Set);for(let s=0;s<o.length;s+=3)for(let l=0;l<3;l++){let a=o[s+l],c=o[s+(l+1)%3];r[a].add(c),r[c].add(a)}let i=new pe.Vector3,n=new pe.Vector3;for(let s of[.45,.38,.33]){let l=e.clone();r.forEach((a,c)=>{if(a.size){i.set(0,0,0);for(let d of a)i.add(n.fromBufferAttribute(l,d));n.fromBufferAttribute(l,c).lerp(i.divideScalar(a.size),s),e.setXYZ(c,n.x,n.y,n.z)}})}}function nd(t){let e=t.onBeforeCompile.bind(t),o=t.customProgramCacheKey();t.customProgramCacheKey=()=>o+"knotFibres",t.onBeforeCompile=(r,i)=>{e(r,i);let n=`varying vec3 fibrePos;
`;r.vertexShader=n+r.vertexShader.replace("void main() {","void main() { fibrePos=position;"),r.fragmentShader=n+r.fragmentShader.replace("material.diffuseColor = diffuseColor.rgb;",`
   vec3 p=fibrePos-vec3(0.,1.54,-.026);
   float twist=atan(p.x,p.z);
   float knot=atan(p.x,p.z+.045);
   float flow=720.*(p.y-.32*p.z+.023*sin(abs(twist)*1.62+.3));
   float w=smoothstep(.074,.11,p.y);
   float rear=smoothstep(.025,.09,-p.z);
   float temple=smoothstep(.015,.048,p.z)*(1.-smoothstep(-.065,-.016,p.y));
   float slope=mix(flow,1320.*(p.x-.008*sin(p.y*23.)),temple);
   slope=mix(slope,atan(p.x,.13-p.y)*135.,rear);
   slope=mix(slope,knot*57.+p.y*94.,w);
   float fibre=slope+.65*sin(slope*.32)+.23*sin(2.1*slope);
   float fine=1.-smoothstep(.6,3.,fwidth(fibre));
   float shine=pow(max(0.,cos(fibre*.19)),6.);
   float stripe=.052*cos(fibre)+.033*sin(2.11*fibre)+.042*shine;
   float edge=pow(max(0.,sin(fibre*.37)),10.);
   diffuseColor.rgb*=1.+fine*stripe;
   diffuseColor.rgb+=fine*edge*vec3(.039,.034,.032);
   material.diffuseColor = diffuseColor.rgb;`)}}function sd(t,e,o){let r=new pe.BufferGeometry,i=[],n=[],s=[],l=[],a=[],c=36,d=128,u=pe.MathUtils.smoothstep;for(let b=0;b<=c;b++)for(let M=0;M<=d;M++){let v=M/d,x=b/c,y=(v-.5)*2*Math.PI,w=Math.abs(y),R=Math.exp(-(((w-1.72)/.25)**2)),P=1.561-.024*u(w,.23,.92)-.044*u(w,.79,1.48)+.026*R-.052*u(w,1.72,2.25)+8e-4*Math.sin(17*y)+4e-4*Math.sin(39*y),C=x*Math.acos((P-1.523)/.104),N=Math.sin(C),S=u(x,.94,1),B=o==="twins"?.009*u(1-x,0,.22):o==="lob"?.006*u(1-x,.06,.33)*u(x,.22,.48):0,_=(.08+B-.008*S)*N*Math.sin(y),L=-.015+(.095+B-.009*S)*N*Math.cos(y);i.push(_,1.523+.104*Math.cos(C),L),n.push(v+.067*Math.sin(2.5*x)*Math.sin(y)+(o==="braid"?.085*x:0),1-x),s.push(e,0,0,0),l.push(1,0,0,0);let k=b*(d+1)+M;M<d&&b<c&&a.push(k,k+d+1,k+1,k+1,k+d+1,k+d+2)}r.setAttribute("position",new pe.Float32BufferAttribute(i,3)),r.setAttribute("uv",new pe.Float32BufferAttribute(n,2)),r.setAttribute("skinIndex",new pe.Uint16BufferAttribute(s,4)),r.setAttribute("skinWeight",new pe.Float32BufferAttribute(l,4)),r.setIndex(a),r.computeVertexNormals();let f=document.createElement("canvas");f.width=1024,f.height=128;let h=f.getContext("2d");for(let b=0;b<f.width;b++){let M=b*2*Math.PI/f.width,v=8*Math.cos(47*M+Math.sin(15*M))+4*Math.cos(181*M)+5*Math.cos(93*M);h.fillStyle="rgb("+(201+v)+","+(133+v)+","+(135+v)+")",h.fillRect(b,0,1,f.height)}let g=t.material.clone(),p=new pe.CanvasTexture(f);p.colorSpace=pe.SRGBColorSpace,g.map=p,g.shadeMultiplyTexture=p,g.side=pe.DoubleSide,g.transparent=!1,g.depthWrite=!0;let m=new pe.SkinnedMesh(r,g);return m.name=o,m.visible=!1,m.frustumCulled=!1,m.bind(t.skeleton,t.bindMatrix),t.parent.add(m),m}import*as $e from"../island/three.module.min.js";var tt=()=>new $e.Vector3,ro=$e.MathUtils.smoothstep,js={original:[1.515,.31,.43],pony:[1.6,.3,1],twins:[1.565,.27,.95],plaits:[1.5,.245,.73],braid:[1.51,.17,.71],lob:[1.51,.21,.76],bob:[1.51,.145,.57],hime:[1.52,.155,.65],wolf:[1.51,.115,.56],pixie:[1.51,.105,.38],bun:[1.51,.13,.39],buns:[1.51,.145,.42]};function Gs(t,e,o){let[r,i,n]=e,s=t.geometry.attributes.position,l=new Float32Array(s.count*4);for(let u=0;u<s.count;u++){let f=s.getX(u),h=s.getY(u),g=s.getZ(u),p=t.name==="pony"?ro(-g,.133,.205):t.name==="twins"?ro(Math.abs(f),.094,.142):0,m=$e.MathUtils.clamp(($e.MathUtils.lerp(Math.min(r,1.514),r,p)-h)/i,0,1),b=ro(Math.abs(f),.015,.106),M=ro(g,.008,.065)*(1-b);l.set([m,ro(f,-.115,.115),n*(1-.85*M),ro(-g,.029,.094)*(1-ro(h,1.33,1.46))],u*4)}t.geometry.setAttribute("strand",new $e.BufferAttribute(l,4));let a=t.material,c=a.onBeforeCompile.bind(a),d=a.customProgramCacheKey();a.customProgramCacheKey=()=>d+"guideHair",a.onBeforeCompile=(u,f)=>{c(u,f),Object.assign(u.uniforms,o),u.vertexShader=ad+u.vertexShader.replace("#include <skinning_vertex>",`#include <skinning_vertex>
`+ld)},a.needsUpdate=!0}var ad=`
attribute vec4 strand;
uniform vec3 guideMotion[9];
uniform vec3 hairShoulders[2];
uniform float hairScale, braidClearance;
uniform mat4 hairToChest;
vec3 strandOffset(int n,float d){
 vec3 a=guideMotion[n],b=guideMotion[n+1],c=guideMotion[n+2];
 return mix(mix(a*d,mix(a,b,d-1.),step(1.,d)),mix(b,c,d-2.),step(2.,d));
}
`,ld=`
if(strand.x>0. && (hairScale>0. || braidClearance>0.)){
 float d=3.*strand.x;
 vec3 mid=strandOffset(3,d);
 vec3 delta=mix(mid,strand.y<.5?strandOffset(0,d):strandOffset(6,d),abs(2.*strand.y-1.));
 delta*=hairScale*strand.z*smoothstep(0.,.38,strand.x);
 // Limit inward travel of the back locks and slide tips over the shoulders.
 vec3 local=transformed+delta;
 vec3 back=(hairToChest*vec4(local,1.)).xyz;
 float backLimit=-.114+.018*smoothstep(.09,.17,abs(back.x));
 float initial=(hairToChest*vec4(transformed,1.)).z;
 // Braids hang behind the shoulders. Move their full cross-section out
 // first, then apply a soft contact limit to preserve the woven volume.
 float drape=braidClearance*(1.-smoothstep(1.29,1.445,position.y));
 float push=max(0.,back.z-max(backLimit,initial))*strand.w;
 if(drape>0.){
  float excess=back.z-backLimit-.062*drape;
  push=max(push,drape*(.062+.5*(excess+sqrt(excess*excess+.0004))));
 }
 local-=transpose(mat3(hairToChest))[2]*push;
 for(int k=0;k<2;k++){
  vec3 diff=local-hairShoulders[k];
  float r=max(.0001,length(diff));
  local+=diff/r*max(0.,.061-r)*smoothstep(.18,.68,strand.x);
 }
 transformed=local;
}`;function Xs(t,e){let o=t.humanoid.getRawBoneNode("head"),r=t.humanoid.getRawBoneNode("upperChest"),i=["rightUpperArm","leftUpperArm"].map(L=>t.humanoid.getRawBoneNode(L)),n=e[0][0],s=n.skeleton,l=s.boneInverses[s.bones.indexOf(o)],a=Array.from({length:9},tt),c={braidClearance:{value:0},hairToChest:{value:new $e.Matrix4},guideMotion:{value:a},hairScale:{value:0},hairShoulders:{value:[tt(),tt()]}};for(let L of e)if(L){let k=js[L[0]===n?"original":L[0].name];Gs(L[0],k,c),L[1]&&["bun","bob"].includes(L[0].name)&&Gs(L[1],k,c)}let d=t.springBoneManager,u=Array.from(d?.joints||[],L=>({j:L,stiff:L.settings.stiffness,drag:L.settings.dragForce})),f=[-1,0,1].map(L=>({side:L,root:tt(),previous:tt(),down:tt(),lastDown:tt(),nodes:Array.from({length:4},tt),old:Array.from({length:4},tt)})),h=new $e.Matrix3,g=new $e.Matrix4,p=new $e.Matrix4,m=new $e.Matrix3,b=tt(),M=tt(),v=tt(),x=tt(),y=tt(),w=tt(),R=tt(),P,C,N=-1,S=0,B=!0;function _(L,k,T,E){let V=e[k][0],D=k?V.name:"original",[H,G]=js[D],q=B||P!==L||C!==k||!N&&T>0;if(B=!1,P=L,C=k,T!==N){for(let{j:Y,stiff:j,drag:K}of u)Y.settings.stiffness=j*$e.MathUtils.clamp(.66/Math.max(.08,T),.72,5),Y.settings.dragForce=$e.MathUtils.clamp(K+.49*(.66-T),.25,.96);N=T}if((q||!T)&&d?.reset(),c.hairScale.value=T/.66,c.braidClearance.value=D==="plaits"?1:0,!T&&D!=="plaits"||(o.updateWorldMatrix(!0,!1),V.updateWorldMatrix(!0,!1),r.updateWorldMatrix(!0,!1),c.hairToChest.value.copy(r.matrixWorld).invert().multiply(V.matrixWorld),g.multiplyMatrices(o.matrixWorld,l),p.copy(V.matrixWorld).invert(),m.setFromMatrix4(p),i.forEach((Y,j)=>Y.getWorldPosition(c.hairShoulders.value[j]).applyMatrix4(p)),!E&&!q))return;let J=Math.max(1,Math.ceil(E*120)),ie=E/J,z=t.scene.scale.x,F=Math.exp(-ie*(D==="pony"?6:8));w.set(0,-4,L==="run"?-5.5:L==="walk"?-1.65:0).add(R).multiplyScalar(z);for(let[Y,j]of f.entries()){let{side:K,nodes:U,old:W,previous:oe,down:I,lastDown:Q}=j,A=D==="pony"?-.177:K?-.031:-.126;j.root.set(K*.104,H,A).applyMatrix4(g),I.set(0,-G/3,K?-.005:-.012).applyMatrix3(h.setFromMatrix4(g)),(q||j.root.distanceToSquared(oe)>.09)&&(oe.copy(j.root),Q.copy(I),U.forEach((O,X)=>{O.copy(oe).addScaledVector(I,X),W[X].copy(O)}));for(let O=1;O<=J;O++){b.lerpVectors(oe,j.root,O/J),M.lerpVectors(Q,I,O/J),U[0].copy(b);for(let X=1;X<=3;X++){let $=U[X];y.subVectors($,W[X]).multiplyScalar(F*(O===1&&S?ie/S:1)),v.copy(b).addScaledVector(M,X).sub($),x.copy($).add(y).addScaledVector(v,ie*ie*(300-54*X)).addScaledVector(w,ie*ie),W[X].copy($),$.subVectors(x,U[X-1]).setLength(M.length()).add(U[X-1])}}for(let O=1;O<=3;O++){let X=a[Y*3+O-1];X.subVectors(U[O],j.root).addScaledVector(I,-O).applyMatrix3(m),X.y*=.63,X.clampLength(0,G*O*.125)}oe.copy(j.root),Q.copy(I)}S=ie}return{update:_,breeze:R,reset(){B=!0}}}import*as He from"../island/three.module.min.js";function qs(t){let e=t.humanoid.getNormalizedBoneNode("upperChest"),o={value:new He.Matrix4},r={value:new He.Matrix4},i={value:new He.Vector3},n=new Map,s={value:new He.Vector2},l=["left","right"].map(h=>["UpperArm","LowerArm"].map(g=>t.humanoid.getRawBoneNode(h+g))),a=new He.Vector3,c=new He.Vector3;function d(h){l.forEach(([g,p],m)=>{g.getWorldPosition(a).applyMatrix4(r.value),p.getWorldPosition(c).applyMatrix4(r.value).sub(a);let b=-c.y;a.addScaledVector(c,He.MathUtils.clamp(a.y/Math.max(.12,b),.22,.55));let M=1-He.MathUtils.smoothstep(Math.abs(a.z+.022),.055,.145),v=(m?-1:1)*a.x,x=.162+(m?.0065:0)+h,y=He.MathUtils.smoothstep(x-v,0,.048);s.value.setComponent(m,y*M*He.MathUtils.smoothstep(b,.055,.182))})}function u(h){if(!h.isSkinnedMesh)return;let{skinIndex:g,skinWeight:p,position:m}=h.geometry.attributes,b=h.skeleton.bones,M=b.map(C=>/^Back[CLR]/.test(C.name)),v=new Float32Array(m.count),x=!1,y=!1;for(let C=0;C<m.count;C++){for(let N=0;N<4;N++){let S=g.getComponent(C,N),B=p.getComponent(C,N);M[S]&&(v[C]+=B),B>.5&&b[S].name==="upperChest"&&(y=!0)}v[C]>.5&&(x=!0)}if(!x&&!y)return;x&&h.geometry.setAttribute("backWeight",new He.BufferAttribute(v,1));let w=h.material,R=w.onBeforeCompile.bind(w),P=w.customProgramCacheKey();w.customProgramCacheKey=()=>P+(x?"backDrape":"chestMotion"),w.onBeforeCompile=(C,N)=>{R(C,N),Object.assign(C.uniforms,{chestFrame:o,chestInverse:r,bodyLag:i,armGap:s});let S=`uniform mat4 chestFrame, chestInverse; uniform vec3 bodyLag; uniform vec2 armGap;
`+(x?`attribute float backWeight;
`:"");C.vertexShader=S+C.vertexShader.replace("#include <skinning_vertex>",`#include <skinning_vertex>
`+(x?cd:dd))},w.needsUpdate=!0}t.scene.traverse(u);function f(h,g,p){let m=Math.ceil(g*120),b=g/m,M=[],v=[],x=[];for(let P=0;P<m;P++)p(P/m),M.push(e.localToWorld(new He.Vector3(0,0,.1))),v.push(e.getWorldQuaternion(new He.Quaternion).invert());let y=new He.Vector3,w=new He.Vector3,R=new He.Vector3;for(let P=0;P<4*m;P++){let C=P%m;R.copy(M[(C+1)%m]).add(M[(C+m-1)%m]).addScaledVector(M[C],-2).multiplyScalar(1/(b*b)).applyQuaternion(v[C]).clampLength(0,32),w.addScaledVector(R,-b).addScaledVector(y,-760*b).multiplyScalar(Math.exp(-23*b)),y.addScaledVector(w,b);let N=h==="run"?.85:.52;x[C]=y.clone().multiplyScalar(N).multiply(new He.Vector3(.48,1,.62)).clampLength(0,.019)}n.set(h,x)}return{bindMotion:u,prepare(h,g,p){(h==="walk"||h==="run")&&!n.has(h)&&f(h,g,p)},update(h,g,p=0){e.updateWorldMatrix(!0,!1),o.value.copy(e.matrixWorld),r.value.copy(o.value).invert(),d(p);let m=n.get(h);if(i.value.set(0,0,0),!m)return;let b=g*m.length,M=Math.floor(b)%m.length;i.value.copy(m[M]).lerp(m[(M+1)%m.length],b%1)}}}var cd=`
if(backWeight>0.0){
 vec3 local=(chestInverse*modelMatrix*vec4(transformed,1.)).xyz;
 float fall=1.-smoothstep(1.29,1.46,position.y);
 float blend=smoothstep(.01,.72,backWeight)*(1.-smoothstep(1.385,1.461,position.y));
 float surface=-.104+.021*smoothstep(.108,.18,local.y)
               +.012*smoothstep(.07,.145,abs(local.x));
 float layer=clamp(-position.z-.052,0.,.12);
 surface-=layer*.17;
 float held=mix(local.z,surface-.015-.36*layer,.46*fall);
 float excess=held-surface;
 float correction=.5*(excess+sqrt(excess*excess+.00032));
 vec3 delta=vec3(0.,0.,held-local.z-correction-.004*fall);
 delta.x=-.25*fall*(local.x-position.x);
 delta.y=-.58*fall*(local.y-(position.y-1.25));
 transformed+=transpose(mat3(modelMatrix))*mat3(chestFrame)/dot(modelMatrix[0].xyz,modelMatrix[0].xyz)*delta*blend;
}`,dd=`
{
 // Keep the shoulder cap and elbow fixed. Share a small correction
 // between the upper arm and the side seam only while the arm is low.
 float lateral=abs(position.x);
 if(position.y>1.14 && lateral>.066 && lateral<.34){
  float side=sign(position.x);
  float contact=side>0.?armGap.x:armGap.y;
  float arm=smoothstep(.115,.183,lateral)*(1.-smoothstep(.214,.34,lateral))
           *smoothstep(1.27,1.302,position.y);
  float rib=smoothstep(.066,.116,lateral)*(1.-smoothstep(.12,.15,lateral))
           *smoothstep(1.14,1.225,position.y)*(1.-smoothstep(1.25,1.3,position.y))
           *(1.-smoothstep(.012,.06,position.z));
  vec3 delta=vec3(side*(.006*arm-.008*rib)*contact,0.,0.);
  transformed+=transpose(mat3(modelMatrix))*mat3(chestFrame)*delta/dot(modelMatrix[0].xyz,modelMatrix[0].xyz);
 }
 float front=smoothstep(.035,.125,position.z);
 float area=smoothstep(1.121,1.211,position.y)*(1.-smoothstep(1.255,1.342,position.y));
 float weight=front*area*(1.-smoothstep(.118,.165,abs(position.x)));
 vec3 shift=bodyLag;
 shift.y-=.0035;
 shift.z-=.16*shift.y;
 transformed+=transpose(mat3(modelMatrix))*mat3(chestFrame)/dot(modelMatrix[0].xyz,modelMatrix[0].xyz)*shift*weight;
}`;var Vr={hips:[[.023973,-759e-6,-597e-6,.999712],[.019126,-.002636,-716e-6,.999813],[.012876,-.007208,-881e-6,.999891],[.006682,-.012603,-76e-5,.999898],[-784e-6,-.019196,179e-6,.999815],[-47e-5,-.019341,761e-6,.999813],[.001639,-.019405,.001588,.999809],[.008542,-.019493,.003244,.999768],[.012065,-.01953,.003722,.99973],[.01483,-.019339,.003966,.999695],[.016702,-.019013,.00394,.999672],[.019452,-.017568,.003479,.99965],[.020454,-.016274,.003142,.999653],[.021422,-.014836,.002925,.999656],[.022874,-.011204,.00258,.999672],[.023517,-.008551,.002398,.999684],[.024253,-.004879,.002364,.999691],[.025653,.004027,.002383,.99966],[.026189,.009756,.002419,.999606],[.026481,.016116,.002511,.999516],[.026527,.021966,.002762,.999403],[.026112,.031717,.00303,.999151],[.025703,.03537,.003026,.999039],[.025004,.038228,.003215,.998951],[.024004,.03936,.003029,.998932],[.023199,.039168,.002948,.998959],[.021926,.03861,.002774,.99901],[.017392,.036339,.001773,.999187],[.014744,.034696,752e-6,.999289],[.01225,.032911,-555e-6,.999383],[.009955,.030868,-.002163,.999472],[.006634,.025974,-.005519,.999625],[.006171,.022579,-.007022,.999701],[.006589,.019444,-.007361,.999762],[.00857,.013086,-.007642,.999848],[.011448,.005791,-.007069,.999893],[.015151,-.001811,-.005391,.999869],[.023489,-.01635,446e-6,.99959],[.027447,-.022122,.003814,.999371],[.030662,-.026566,.006462,.999156],[.032187,-.03131,.008133,.998958],[.031087,-.031917,.007882,.998976],[.028935,-.031615,.007227,.999055],[.025988,-.030486,.006345,.999177],[.018732,-.024929,.004392,.999504],[.014888,-.021211,.003636,.999658],[.011341,-.017443,.003133,.999779],[.005954,-.010908,.002565,.999919],[.004776,-.008433,.002135,.999951],[.004237,-.006344,.001646,.99997],[.003365,-.003285,986e-6,.999988],[.002987,-.002232,775e-6,.999993],[.002728,-.001442,622e-6,.999995],[.00247,-65e-5,473e-6,.999997]],spine:[[.058572,-439e-6,-541e-6,.998283],[.046735,-.001837,-928e-6,.998905],[.031459,-.005256,-.001441,.99949],[.016316,-.009325,-.001282,.999823],[-.001911,-.014273,255e-6,.999896],[-.001153,-.014379,55e-5,.999896],[.003981,-.014452,655e-6,.999887],[.02079,-.014727,349e-6,.999675],[.029367,-.014895,-33e-6,.999458],[.036102,-.014865,-383e-6,.999237],[.040667,-.014678,-698e-6,.999065],[.04739,-.013613,-.001212,.998783],[.049852,-.01262,-.001329,.998676],[.052234,-.011537,-.001313,.998567],[.05582,-.00881,-922e-6,.998402],[.057415,-.006821,-495e-6,.998327],[.059239,-.004108,29e-5,.998235],[.062667,.002454,.002459,.998028],[.063941,.006675,.003959,.997923],[.064575,.011355,.005677,.997832],[.064582,.015626,.007339,.997763],[.063324,.022799,.00987,.997684],[.062218,.02552,.010645,.997679],[.060433,.027622,.011204,.997727],[.057979,.028536,.010983,.997849],[.056044,.028438,.010584,.997967],[.052988,.0281,.009879,.998151],[.042088,.026705,.007203,.998731],[.035704,.025668,.005424,.999018],[.029678,.024507,.003588,.999253],[.024121,.023124,.001688,.99944],[.016067,.019626,-.001658,.999677],[.014952,.017162,-.002898,.999737],[.015992,.014875,-.003222,.999756],[.02087,.010293,-.003565,.999723],[.027948,.005001,-.003671,.99959],[.037025,-64e-5,-.003559,.999308],[.057266,-.012202,-.003465,.998278],[.066752,-.017264,-.003599,.997614],[.074387,-.021327,-.004029,.996993],[.077866,-.025357,-.004923,.996629],[.075186,-.025673,-.004925,.996827],[.070005,-.025163,-.004562,.997219],[.06293,-.023977,-.003894,.997722],[.045502,-.0192,-.001889,.998778],[.036222,-.016215,-868e-6,.999212],[.027629,-.013265,-21e-6,.99953],[.014529,-.008241,932e-6,.99986],[.011659,-.006358,911e-6,.999911],[.010349,-.004777,744e-6,.999935],[.008224,-.002471,495e-6,.999963],[.007299,-.00168,408e-6,.999972],[.006669,-.001087,342e-6,.999977],[.006038,-493e-6,273e-6,.999982]],chest:[[.058572,-439e-6,-541e-6,.998283],[.046735,-.001837,-928e-6,.998905],[.031459,-.005256,-.001441,.99949],[.016316,-.009325,-.001282,.999823],[-.001911,-.014273,255e-6,.999896],[-.001153,-.014379,55e-5,.999896],[.003981,-.014452,655e-6,.999887],[.02079,-.014727,349e-6,.999675],[.029367,-.014895,-33e-6,.999458],[.036102,-.014865,-383e-6,.999237],[.040667,-.014678,-698e-6,.999065],[.04739,-.013613,-.001212,.998783],[.049852,-.01262,-.001329,.998676],[.052234,-.011537,-.001313,.998567],[.05582,-.00881,-922e-6,.998402],[.057415,-.006821,-495e-6,.998327],[.059239,-.004108,29e-5,.998235],[.062667,.002454,.002459,.998028],[.063941,.006675,.003959,.997923],[.064575,.011355,.005677,.997832],[.064582,.015626,.007339,.997763],[.063324,.022799,.00987,.997684],[.062218,.02552,.010645,.997679],[.060433,.027622,.011204,.997727],[.057979,.028536,.010983,.997849],[.056044,.028438,.010584,.997967],[.052988,.0281,.009879,.998151],[.042088,.026705,.007203,.998731],[.035704,.025668,.005424,.999018],[.029678,.024507,.003588,.999253],[.024121,.023124,.001688,.99944],[.016067,.019626,-.001658,.999677],[.014952,.017162,-.002898,.999737],[.015992,.014875,-.003222,.999756],[.02087,.010293,-.003565,.999723],[.027948,.005001,-.003671,.99959],[.037025,-64e-5,-.003559,.999308],[.057266,-.012202,-.003465,.998278],[.066752,-.017264,-.003599,.997614],[.074387,-.021327,-.004029,.996993],[.077866,-.025357,-.004923,.996629],[.075186,-.025673,-.004925,.996827],[.070005,-.025163,-.004562,.997219],[.06293,-.023977,-.003894,.997722],[.045502,-.0192,-.001889,.998778],[.036222,-.016215,-868e-6,.999212],[.027629,-.013265,-21e-6,.99953],[.014529,-.008241,932e-6,.99986],[.011659,-.006358,911e-6,.999911],[.010349,-.004777,744e-6,.999935],[.008224,-.002471,495e-6,.999963],[.007299,-.00168,408e-6,.999972],[.006669,-.001087,342e-6,.999977],[.006038,-493e-6,273e-6,.999982]],upperChest:[[.058572,-439e-6,-541e-6,.998283],[.046735,-.001837,-928e-6,.998905],[.031459,-.005256,-.001441,.99949],[.016316,-.009325,-.001282,.999823],[-.001911,-.014273,255e-6,.999896],[-.001153,-.014379,55e-5,.999896],[.003981,-.014452,655e-6,.999887],[.02079,-.014727,349e-6,.999675],[.029367,-.014895,-33e-6,.999458],[.036102,-.014865,-383e-6,.999237],[.040667,-.014678,-698e-6,.999065],[.04739,-.013613,-.001212,.998783],[.049852,-.01262,-.001329,.998676],[.052234,-.011537,-.001313,.998567],[.05582,-.00881,-922e-6,.998402],[.057415,-.006821,-495e-6,.998327],[.059239,-.004108,29e-5,.998235],[.062667,.002454,.002459,.998028],[.063941,.006675,.003959,.997923],[.064575,.011355,.005677,.997832],[.064582,.015626,.007339,.997763],[.063324,.022799,.00987,.997684],[.062218,.02552,.010645,.997679],[.060433,.027622,.011204,.997727],[.057979,.028536,.010983,.997849],[.056044,.028438,.010584,.997967],[.052988,.0281,.009879,.998151],[.042088,.026705,.007203,.998731],[.035704,.025668,.005424,.999018],[.029678,.024507,.003588,.999253],[.024121,.023124,.001688,.99944],[.016067,.019626,-.001658,.999677],[.014952,.017162,-.002898,.999737],[.015992,.014875,-.003222,.999756],[.02087,.010293,-.003565,.999723],[.027948,.005001,-.003671,.99959],[.037025,-64e-5,-.003559,.999308],[.057266,-.012202,-.003465,.998278],[.066752,-.017264,-.003599,.997614],[.074387,-.021327,-.004029,.996993],[.077866,-.025357,-.004923,.996629],[.075186,-.025673,-.004925,.996827],[.070005,-.025163,-.004562,.997219],[.06293,-.023977,-.003894,.997722],[.045502,-.0192,-.001889,.998778],[.036222,-.016215,-868e-6,.999212],[.027629,-.013265,-21e-6,.99953],[.014529,-.008241,932e-6,.99986],[.011659,-.006358,911e-6,.999911],[.010349,-.004777,744e-6,.999935],[.008224,-.002471,495e-6,.999963],[.007299,-.00168,408e-6,.999972],[.006669,-.001087,342e-6,.999977],[.006038,-493e-6,273e-6,.999982]],neck:[[-.070417,-832e-6,-712e-6,.997517],[-.069061,354e-6,.002711,.997609],[-.068896,.005168,.006511,.997589],[-.069701,.01118,.009175,.997463],[-.071968,.020508,.008551,.997159],[-.071864,.021586,.008124,.997148],[-.070832,.0214,.007601,.99723],[-.068722,.020638,.00656,.997401],[-.067063,.02017,.005912,.997527],[-.064683,.019414,.005305,.997703],[-.061808,.01868,.004733,.997902],[-.05475,.016327,.003555,.99836],[-.051,.01455,.002903,.998588],[-.047244,.012696,.002177,.9988],[-.040175,.007708,623e-6,.999163],[-.037282,.004453,-62e-6,.999295],[-.034451,821e-6,-743e-6,.999406],[-.030359,-.008202,-.001848,.999504],[-.028995,-.013458,-.00218,.999487],[-.027517,-.01893,-.002542,.999439],[-.025919,-.024226,-.003032,.999366],[-.023259,-.033693,-.003462,.999156],[-.022112,-.037389,-.003511,.99905],[-.020797,-.040828,-.003636,.998943],[-.018951,-.04426,-.003236,.998835],[-.018048,-.044816,-.002867,.998828],[-.016868,-.044439,-.002195,.998867],[-.013915,-.041101,-163e-6,.999058],[-.012496,-.038536,.001112,.999178],[-.011129,-.035351,.002339,.99931],[-.009864,-.032027,.003562,.999432],[-.008495,-.024428,.005616,.99965],[-.0087,-.020521,.005998,.999734],[-.012635,-.016278,.007317,.999761],[-.02101,-.011465,.006957,.999689],[-.032472,-.006619,.005504,.999436],[-.045231,-.002066,.003062,.99897],[-.066785,.005213,-.003112,.997749],[-.071967,.007391,-.005702,.997363],[-.072627,.008685,-.007183,.997296],[-.059758,.009774,-.006817,.998142],[-.047725,.009725,-.005829,.998796],[-.033559,.009573,-.004559,.99938],[-.018348,.009342,-.00319,.999783],[.008181,.007734,-.001218,.999936],[.017026,.006532,-81e-5,.999833],[.021614,.005238,-691e-6,.999752],[.020103,.002894,-82e-5,.999793],[.016709,.002021,-82e-5,.999858],[.012971,.001307,-752e-6,.999915],[.006757,281e-6,-571e-6,.999977],[.005278,-66e-6,-474e-6,.999986],[.004694,-325e-6,-39e-5,.999989],[.00411,-585e-6,-301e-6,.999991]],head:[[-.11971,-.001414,-.00121,.992807],[-.117412,601e-6,.00461,.993072],[-.11713,.008786,.01107,.993016],[-.11849,.019006,.015596,.992651],[-.122319,.034856,.014534,.991772],[-.122142,.036687,.013809,.991738],[-.120395,.036374,.012919,.991975],[-.11682,.035083,.011151,.992471],[-.11401,.03429,.010051,.992837],[-.109976,.033009,.009019,.993345],[-.1051,.031765,.008048,.993922],[-.093127,.027771,.006046,.995249],[-.08676,.024751,.004938,.995909],[-.080381,.021601,.003704,.996523],[-.06837,.013117,.00106,.997573],[-.063452,.007579,-105e-6,.997956],[-.058638,.001397,-.001265,.998278],[-.051676,-.013961,-.003146,.998561],[-.049353,-.022907,-.00371,.998512],[-.046837,-.03222,-.004327,.998373],[-.044115,-.041233,-.00516,.998162],[-.039581,-.057339,-.005891,.997552],[-.037627,-.063625,-.005975,.997246],[-.035387,-.069471,-.006186,.996937],[-.032244,-.075305,-.005507,.996624],[-.030707,-.076251,-.004878,.996604],[-.028701,-.075612,-.003735,.996717],[-.02368,-.06994,-277e-6,.99727],[-.021266,-.06558,.001892,.997619],[-.018941,-.060166,.003981,.998001],[-.016789,-.054514,.006063,.998353],[-.014461,-.041585,.009561,.998985],[-.014812,-.034935,.010211,.999228],[-.02151,-.027713,.012457,.999307],[-.035767,-.019517,.011843,.999099],[-.05527,-.011266,.009367,.998364],[-.076965,-.003515,.00521,.997014],[-.113554,.008863,-.005292,.993478],[-.122334,.012564,-.009693,.992362],[-.12345,.014763,-.012209,.992166],[-.101631,.016623,-.011594,.994616],[-.081199,.016547,-.009917,.996511],[-.057119,.016293,-.00776,.998204],[-.031237,.015904,-.00543,.999371],[.013928,.013168,-.002075,.999814],[.028987,.011121,-.001378,.999517],[.036797,.008917,-.001176,.999282],[.034226,.004928,-.001396,.999401],[.028447,.003442,-.001396,.999588],[.022084,.002225,-.00128,.999753],[.011505,479e-6,-972e-6,.999933],[.008986,-112e-6,-807e-6,.999959],[.007992,-554e-6,-664e-6,.999968],[.006998,-996e-6,-513e-6,.999975]],leftUpperLeg:[[-.413092,-.002205,-.023195,.910391],[-.35666,.001042,-.022593,.93396],[-.288188,.007243,-.021348,.957308],[-.214144,.014576,-.020711,.976474],[-.125387,.023628,-.021513,.991593],[-.129241,.023747,-.02202,.991084],[-.108313,.024433,-.023184,.993546],[-.099907,.024877,-.02508,.99437],[-.10865,.024759,-.025493,.993445],[-.126108,.024204,-.025546,.991392],[-.149299,.023354,-.02524,.988194],[-.193728,.020813,-.024372,.980532],[-.211169,.019053,-.024037,.976968],[-.226362,.017224,-.023913,.973597],[-.250254,.013007,-.024099,.967793],[-.259756,.010147,-.024459,.965311],[-.267048,.006396,-.025268,.963331],[-.278472,-.002492,-.027502,.960047],[-.283382,-.008128,-.029036,.958533],[-.288897,-.014352,-.030854,.956755],[-.294799,-.020026,-.032769,.954787],[-.306515,-.029493,-.036042,.950726],[-.311922,-.033057,-.037273,.948801],[-.318001,-.035794,-.038532,.94663],[-.333176,-.037065,-.039306,.941316],[-.342668,-.036986,-.039556,.937895],[-.35347,-.036597,-.039656,.933888],[-.384984,-.035053,-.039185,.921425],[-.407833,-.034119,-.038448,.911608],[-.433744,-.033279,-.037399,.899644],[-.450165,-.032313,-.035606,.89165],[-.380236,-.027969,-.028733,.92402],[-.344767,-.02452,-.025231,.938029],[-.340579,-.021575,-.02375,.939668],[-.347548,-.01587,-.021429,.937283],[-.369237,-.009466,-.019621,.92908],[-.412053,-.003129,-.018379,.910969],[-.463047,.010867,-.01703,.886104],[-.470876,.017292,-.017359,.881859],[-.46365,.022714,-.018083,.885543],[-.410971,.029439,-.01963,.910962],[-.371244,.031121,-.020627,.927784],[-.327232,.031896,-.021608,.944158],[-.280219,.031858,-.022537,.959142],[-.189857,.028316,-.024058,.981108],[-.164304,.025141,-.024339,.985789],[-.154282,.021578,-.024484,.987488],[-.142382,.015308,-.024881,.989381],[-.140588,.01284,-.024792,.989675],[-.139435,.010731,-.02459,.989868],[-.144026,.007502,-.024351,.989246],[-.147675,.006344,-.024295,.988717],[-.151446,.00545,-.024267,.988153],[-.155216,.004555,-.02425,.987572]],leftLowerLeg:[[.685662,0,0,.72792],[.664446,0,0,.747337],[.600963,0,0,.799277],[.489731,0,0,.871874],[.325869,0,0,.945415],[.368331,0,0,.929695],[.358995,0,0,.933339],[.362465,0,0,.931997],[.371432,0,0,.92846],[.396863,0,0,.917878],[.431666,0,0,.902034],[.484263,0,0,.874922],[.50153,0,0,.86514],[.515251,0,0,.85704],[.535951,0,0,.844249],[.542619,0,0,.839979],[.545608,0,0,.83804],[.547202,0,0,.837001],[.548597,0,0,.836087],[.55129,0,0,.834314],[.553967,0,0,.832539],[.561359,0,0,.827572],[.565786,0,0,.824552],[.570221,0,0,.821492],[.580271,0,0,.814423],[.587522,0,0,.809208],[.596362,0,0,.802716],[.626125,0,0,.779722],[.64703,0,0,.762464],[.667389,0,0,.744709],[.668578,0,0,.743642],[.517121,0,0,.855912],[.44527,0,0,.895396],[.44116,0,0,.897429],[.471621,0,0,.881801],[.519315,0,0,.854583],[.585197,0,0,.810891],[.654377,0,0,.756168],[.663797,0,0,.747912],[.656153,0,0,.754628],[.595089,0,0,.80366],[.54562,0,0,.838033],[.483369,0,0,.875417],[.412034,0,0,.911169],[.268124,0,0,.963384],[.233676,0,0,.972315],[.230109,0,0,.973165],[.230783,0,0,.973005],[.231467,0,0,.972843],[.23448,0,0,.972121],[.249598,0,0,.968349],[.258568,0,0,.965993],[.267515,0,0,.963554],[.275253,0,0,.961372]],leftFoot:[[-.345955,.025797,-.009516,.937848],[-.365689,.025591,-.010059,.930331],[-.341445,.025843,-.009392,.939499],[-.251451,.026612,-.006917,.967479],[.027665,.027486,761e-6,.999239],[.075773,.027417,.002084,.996746],[.106077,.027341,.002918,.993978],[.112279,.027323,.003088,.993296],[.112613,.027321,.003098,.993258],[.103913,.027348,.002858,.994206],[.090807,.027383,.002498,.995489],[.090943,.027383,.002502,.995476],[.103313,.027349,.002842,.994269],[.119231,.0273,.00328,.992486],[.151127,.02718,.004157,.988132],[.163235,.027127,.00449,.986204],[.17113,.027091,.004707,.984865],[.174028,.027077,.004787,.984357],[.169891,.027097,.004673,.985079],[.163049,.027128,.004485,.986235],[.154126,.027168,.00424,.987669],[.133399,.027251,.003669,.990681],[.123067,.027287,.003385,.992017],[.112851,.027321,.003104,.993231],[.098326,.027363,.002705,.994774],[.094223,.027374,.002592,.995171],[.092558,.027378,.002546,.995328],[.083704,.0274,.002302,.996111],[.073496,.027422,.002022,.996916],[.060407,.027446,.001662,.997795],[.052644,.027458,.001448,.998235],[.068338,.027432,.00188,.997283],[.073357,.027422,.002018,.996927],[.048282,.027464,.001328,.998455],[-.051899,.027459,-.001428,.998274],[-.18463,.027023,-.005079,.982423],[-.220367,.02682,-.006062,.975029],[-.25972,.026552,-.007144,.965292],[-.267308,.026495,-.007353,.963219],[-.268441,.026487,-.007384,.962904],[-.251345,.026613,-.006914,.967507],[-.232072,.026745,-.006384,.97231],[-.205083,.026912,-.005641,.978358],[-.172642,.027083,-.004749,.984601],[-.105679,.027342,-.002907,.99402],[-.092486,.027379,-.002544,.995334],[-.095105,.027372,-.002616,.995087],[-.101806,.027354,-.0028,.994424],[-.104498,.027346,-.002874,.994145],[-.107643,.027337,-.002961,.993809],[-.117451,.027306,-.003231,.992698],[-.12248,.027289,-.003369,.99209],[-.127506,.027272,-.003507,.991457],[-.132297,.027255,-.003639,.990829]],leftShoulder:[[0,0,0,1],[0,0,0,1],[0,0,.036565,.999331],[0,0,.064548,.997915],[0,0,.086792,.996226],[0,0,.085633,.996327],[0,0,.074367,.997231],[0,0,.020739,.999785],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,.003838,.999993],[0,0,.002483,.999997],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1]],leftUpperArm:[[-.356486,-.324308,-.485082,.729684],[-.506855,-.402032,-.394562,.652525],[-.637183,-.438676,-.301674,.557274],[.681557,.460901,.213815,-.526625],[.646299,.484845,.087494,-.582724],[.624889,.485116,.075618,-.607007],[-.591087,-.481432,-.113623,.637126],[-.432723,-.42936,-.2598,.748936],[-.33262,-.356143,-.339776,.804412],[-.243443,-.257634,-.428497,.831114],[-.164984,-.150304,-.506312,.832969],[-.102255,.055106,-.582459,.804518],[-.125841,.128728,-.588472,.788222],[-.166133,.183397,-.583004,.773868],[-.247085,.250144,-.553386,.755077],[-.269902,.264984,-.536904,.754102],[-.280324,.273375,-.522238,.757596],[-.288048,.282126,-.494173,.770212],[-.291072,.283462,-.477462,.779074],[-.294787,.282347,-.459195,.789],[-.299212,.278401,-.44032,.799427],[-.310215,.261568,-.402934,.820362],[-.316735,.247922,-.385303,.830515],[-.325555,.228848,-.368408,.840189],[-.343234,.177838,-.339616,.857453],[-.355902,.142635,-.326486,.863942],[-.372687,.101311,-.312546,.867845],[-.414028,.008554,-.283845,.864835],[-.434371,-.038353,-.269789,.858525],[-.451203,-.083033,-.258111,.850235],[-.46391,-.124004,-.250091,.840753],[-.47064,-.190531,-.256555,.82242],[-.459996,-.216402,-.27211,.817025],[-.424281,-.214466,-.311853,.822641],[-.382396,-.163076,-.392174,.820597],[-.351966,-.056109,-.470585,.807169],[-.314223,.07468,-.536858,.779404],[-.218728,.262192,-.609704,.715314],[-.18133,.313735,-.624738,.691659],[-.156443,.347347,-.632242,.674646],[-.14903,.379921,-.635398,.65553],[-.15928,.389321,-.634331,.648601],[-.175865,.396792,-.630214,.643784],[-.199645,.403771,-.622286,.640212],[-.274427,.424678,-.588912,.630493],[-.314425,.436111,-.570496,.620869],[-.334302,.430189,-.565668,.619031],[-.325456,.386162,-.579658,.639495],[-.312579,.367449,-.587212,.649967],[-.297706,.350283,-.593812,.660348],[-.26341,.314983,-.60645,.680896],[-.245921,.298779,-.612556,.689224],[-.228203,.2829,-.61803,.697086],[-.211898,.268861,-.623142,.703212]],leftLowerArm:[[0,-.731163,0,.682202],[0,-.64633,0,.763058],[0,-.546755,0,.837292],[0,-.4528,0,.891612],[0,-.362539,0,.931968],[0,-.392217,0,.919873],[0,-.467442,0,.884024],[0,-.67808,0,.734988],[0,-.76501,0,.644018],[0,-.81908,0,.573679],[0,-.837638,0,.546225],[0,-.813944,0,.580944],[0,-.787242,0,.616645],[0,-.753322,0,.657652],[0,-.67664,0,.736314],[0,-.643571,0,.765386],[0,-.619971,0,.784625],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.611053,0,.79159],[0,-.609367,0,.792889],[0,-.609367,0,.792889],[0,-.609367,0,.792889],[0,-.609367,0,.792889],[0,-.609367,0,.792889],[0,-.609367,0,.792889],[0,-.598877,0,.800841],[0,-.521301,0,.853373],[0,-.459857,0,.887993],[0,-.389015,0,.921231],[0,-.315949,0,.948776],[0,-.194276,0,.980947],[0,-.160225,0,.987081],[0,-.148729,0,.988878],[0,-.151869,0,.988401],[0,-.155035,0,.987909],[0,-.158227,0,.987403],[0,-.167214,0,.985921],[0,-.172268,0,.98505],[0,-.177373,0,.984144],[0,-.182526,0,.983201]],leftHand:[[0,.00166,-.03821,.999268],[0,-.00544,-.02029,.999779],[0,-.016512,.026369,.999516],[0,-.021009,.089017,.995809],[0,-.00547,.190685,.981636],[0,-.012336,.205761,.978525],[0,-.027282,.176381,.983944],[0,-.018172,-.003608,.999828],[0,.004392,-.090805,.995859],[0,.021764,-.132509,.990943],[0,.03094,-.143722,.989134],[0,.044456,-.154188,.987041],[0,.049489,-.155187,.986645],[0,.053143,-.154995,.986485],[0,.046147,-.137957,.989363],[0,.026581,-.099343,.994698],[0,.009064,-.057605,.998298],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.002055,-.03819,.999268],[0,.003532,-.032205,.999475],[-0,.006478,.015893,.999853],[0,-.002677,.056869,.998378],[0,-.025837,.102644,.994383],[0,-.062798,.144588,.987497],[0,-.151893,.199687,.968015],[0,-.189193,.21701,.95766],[0,-.21141,.239173,.947682],[0,-.21035,.266612,.940569],[0,-.191393,.28983,.937746],[0,-.162759,.295113,.941498],[0,-.102333,.158455,.982049],[0,-.094612,.109606,.989462],[0,-.099534,.108331,.98912],[0,-.107301,.105952,.988565],[0,-.110921,.103819,.988392],[0,-.114739,.100251,.988324],[0,-.120142,.094422,.988256],[0,-.103246,.079675,.99146],[0,-.062473,.082012,.994671],[0,-.034289,.079373,.996255],[-0,.011091,.071106,.997407],[-0,.025229,.0647,.997586],[-0,.034154,.059385,.997651],[-0,.042368,.05684,.997484],[-0,.045776,.057881,.997273],[-0,.049225,.058789,.997056],[-0,.052706,.059562,.996832]],rightUpperLeg:[[-.259749,-673e-6,.024915,.965354],[-.193877,-429e-6,.025181,.980703],[-.118683,.002358,.025364,.992605],[-.042695,.006058,.024512,.998769],[-.043299,.012692,.023974,.998694],[-.108499,.014353,.025033,.993678],[-.191597,.016403,.026142,.980988],[-.302606,.019401,.026835,.95254],[-.342385,.020494,.027134,.938944],[-.377394,.021197,.027471,.925402],[-.408973,.021596,.027923,.911864],[-.455277,.021116,.02846,.889644],[-.471351,.020162,.028395,.881258],[-.484215,.019072,.02807,.874291],[-.503786,.016166,.026808,.863261],[-.510684,.013929,.025705,.859271],[-.515995,.010855,.023931,.856188],[-.521314,.00329,.019459,.853137],[-.522258,-.001629,.016559,.852625],[-.522326,-.007096,.013305,.852612],[-.521868,-.012061,.01018,.85288],[-.514388,-.020741,.005347,.85729],[-.506619,-.024311,.003856,.861819],[-.496166,-.027248,.002731,.867796],[-.464043,-.029943,.003719,.885299],[-.439631,-.030979,.004884,.897631],[-.403708,-.032188,.006705,.914297],[-.307089,-.034347,.011945,.950986],[-.254122,-.034925,.015105,.966423],[-.203003,-.035097,.018307,.978378],[-.161988,-.034521,.021355,.985958],[-.150465,-.030457,.02559,.987815],[-.170816,-.026892,.027146,.984562],[-.1829,-.023607,.027795,.982455],[-.232768,-.01641,.028619,.971973],[-.272715,-.008383,.029475,.961607],[-.298776,-82e-6,.029868,.953856],[-.323876,.01608,.028696,.945528],[-.327168,.022688,.027218,.944302],[-.324647,.027672,.025877,.945076],[-.288596,.031818,.02441,.956611],[-.25603,.031524,.023702,.965864],[-.216558,.030081,.022948,.975536],[-.171702,.027658,.022136,.984512],[-.075614,.019408,.020544,.996737],[-.039889,.014725,.020182,.998892],[-.020478,.010447,.020178,.999532],[-985e-6,.003419,.020388,.999786],[.003519,835e-6,.020767,.999778],[.00527,-.001293,.021252,.999759],[.001221,-.004249,.021987,.999748],[-.002565,-.00521,.02224,.999736],[-.006467,-.005909,.022428,.99971],[-.010368,-.006609,.022605,.999669]],rightLowerLeg:[[.733247,0,0,.679962],[.693916,0,0,.720056],[.606233,0,0,.795287],[.460158,0,0,.887837],[.347691,0,0,.937609],[.414847,0,0,.909891],[.507702,0,0,.861533],[.610517,0,0,.792003],[.635874,0,0,.771793],[.66329,0,0,.748362],[.690706,0,0,.723135],[.721414,0,0,.692504],[.727203,0,0,.686423],[.729956,0,0,.683494],[.732864,0,0,.680376],[.733591,0,0,.679591],[.734159,0,0,.678978],[.733558,0,0,.679627],[.734669,0,0,.678426],[.735933,0,0,.677054],[.737287,0,0,.67558],[.741742,0,0,.670685],[.743496,0,0,.668741],[.745248,0,0,.666787],[.741848,0,0,.670568],[.732547,0,0,.680716],[.706735,0,0,.707478],[.594534,0,0,.804071],[.511888,0,0,.859052],[.422207,0,0,.906499],[.34331,0,0,.939222],[.32481,0,0,.945779],[.378081,0,0,.925773],[.452409,0,0,.891811],[.559181,0,0,.829045],[.641401,0,0,.767205],[.69746,0,0,.716623],[.753902,0,0,.656987],[.759412,0,0,.650609],[.748594,0,0,.663029],[.679885,0,0,.733319],[.6235,0,0,.781823],[.554597,0,0,.832119],[.472871,0,0,.881132],[.294514,0,0,.955647],[.233289,0,0,.972407],[.208484,0,0,.978026],[.188063,0,0,.982157],[.183721,0,0,.982978],[.183993,0,0,.982928],[.198917,0,0,.980016],[.209376,0,0,.977835],[.219813,0,0,.975542],[.228786,0,0,.973477]],rightFoot:[[-.327787,-.025976,.009016,.944352],[-.352072,-.025735,.009684,.935569],[-.348289,-.025774,.00958,.936984],[-.281467,-.026384,.007742,.959177],[-.019225,-.027491,529e-6,.999437],[.040626,-.027474,-.001117,.998796],[.046258,-.027467,-.001272,.998551],[.036717,-.027478,-.00101,.998947],[.04405,-.02747,-.001212,.998651],[.044877,-.027469,-.001234,.998614],[.04107,-.027473,-.00113,.998778],[.046944,-.027466,-.001291,.998519],[.050423,-.027462,-.001387,.998349],[.048228,-.027465,-.001327,.998458],[.032091,-.027482,-883e-6,.999107],[.022834,-.027489,-628e-6,.999361],[.01645,-.027493,-452e-6,.999487],[.017953,-.027492,-494e-6,.999461],[.018527,-.027492,-51e-5,.99945],[.017347,-.027492,-477e-6,.999471],[.014389,-.027494,-396e-6,.999518],[.001444,-.027497,-4e-5,.999621],[-.008942,-.027495,246e-6,.999582],[-.021655,-.02749,596e-6,.999387],[-.051602,-.02746,.001419,.998289],[-.065256,-.027438,.001795,.99749],[-.071035,-.027427,.001954,.997095],[-.032541,-.027482,895e-6,.999092],[.017255,-.027492,-475e-6,.999473],[.07677,-.027415,-.002112,.99667],[.126903,-.027274,-.003491,.991534],[.104354,-.027346,-.00287,.99416],[.002027,-.027496,-56e-6,.99962],[-.204473,-.026915,.005624,.978486],[-.272663,-.026454,.0075,.961717],[-.30661,-.026171,.008434,.951438],[-.33583,-.025898,.009238,.941521],[-.377982,-.025455,.010397,.925405],[-.383444,-.025393,.010547,.923155],[-.373524,-.025505,.010274,.927213],[-.336367,-.025893,.009252,.94133],[-.316281,-.026084,.0087,.948267],[-.294565,-.026276,.008103,.955236],[-.270428,-.026471,.007439,.962347],[-.216339,-.026845,.005951,.975931],[-.199961,-.026941,.0055,.979418],[-.195806,-.026964,.005386,.980257],[-.189881,-.026996,.005223,.981422],[-.189463,-.026998,.005212,.981503],[-.19095,-.02699,.005252,.981215],[-.201274,-.026933,.005536,.979149],[-.207492,-.026898,.005707,.97785],[-.213706,-.026861,.005878,.976511],[-.219754,-.026824,.006045,.975168]],rightShoulder:[[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,-.022451,.999748],[0,0,-.039859,.999205],[0,0,-.02437,.999703],[0,0,-.007727,.99997],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,-981e-6,1],[0,0,-937e-6,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,-.012275,.999925],[0,0,-.019694,.999806],[0,0,-.024563,.999698],[0,0,-.028272,.9996],[0,0,-.028119,.999605],[0,0,-.019483,.99981],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1]],rightUpperArm:[[-.193238,.253512,.617715,.718901],[-.27556,.376894,.536624,.702888],[-.352488,.484302,.441549,.668011],[-.421836,.550173,.374652,.615631],[-.444331,.568694,.367787,.586421],[-.393816,.533889,.407585,.627492],[-.352262,.489991,.438696,.665857],[-.265229,.372966,.524325,.718076],[-.229636,.30723,.560186,.734213],[-.205321,.248917,.580945,.747253],[-.193326,.203924,.59031,.756686],[-.194343,.135001,.594984,.768114],[-.201844,.105223,.593271,.772151],[-.211237,.074246,.59052,.77534],[-.226539,-.005893,.584671,.778977],[-.227513,-.061719,.58364,.777041],[-.226345,-.132765,.581399,.770141],[-.222092,-.284752,.561983,.744155],[-.216105,-.348719,.545813,.730603],[-.20822,-.401533,.52695,.719541],[-.201756,-.446212,.505555,.710354],[-.191588,-.51861,.452647,.699605],[-.18972,-.547651,.42156,.697404],[-.191085,-.570804,.388068,.697906],[-.202379,-.599759,.309101,.709781],[-.214014,-.603318,.2711,.718826],[-.235553,-.594664,.236245,.73149],[-.309688,-.53061,.173676,.769664],[-.352257,-.476855,.145013,.792146],[-.39362,-.411674,.11592,.813726],[-.43182,-.33932,.088042,.831049],[-.487013,-.199644,.051639,.848702],[-.502786,-.143742,.041553,.851362],[-.513703,-.104326,.036461,.850821],[-.511008,-.082252,.032213,.855025],[-.499999,-.068142,.042576,.862291],[-.480713,-.051111,.092046,.870535],[-.409913,-.026775,.329191,.850228],[-.355847,-.026007,.419883,.834503],[-.296109,-.033538,.488706,.819976],[-.176876,-.075899,.56691,.800979],[-.124388,-.105136,.581451,.797113],[-.080288,-.13724,.589609,.791884],[-.047493,-.166167,.594468,.785328],[-.030572,-.201768,.602508,.771582],[-.042067,-.207312,.608846,.764565],[-.054495,-.211386,.615838,.757027],[-.077187,-.215648,.629521,.742457],[-.084397,-.217182,.634038,.737363],[-.089099,-.217455,.636912,.734247],[-.100314,-.219392,.640666,.728938],[-.107572,-.223057,.640884,.726596],[-.114999,-.228165,.640444,.724257],[-.122293,-.23337,.639922,.721861]],rightLowerArm:[[0,.749898,0,.661554],[0,.668421,0,.743783],[0,.577225,0,.816585],[0,.501933,0,.864907],[0,.496054,0,.868292],[0,.557541,0,.83015],[0,.63396,0,.773366],[0,.754394,0,.656421],[0,.772799,0,.634651],[0,.769085,0,.639146],[0,.758871,0,.651241],[0,.722876,0,.690978],[0,.69937,0,.71476],[0,.675082,0,.737743],[0,.631216,0,.775607],[0,.616002,0,.787745],[0,.605288,0,.796007],[0,.588706,0,.808347],[0,.582493,0,.812836],[0,.577904,0,.816105],[0,.573297,0,.819348],[0,.568672,0,.822564],[0,.567642,0,.823276],[0,.566611,0,.823985],[0,.565579,0,.824694],[0,.566097,0,.824339],[0,.566615,0,.823983],[0,.573877,0,.818942],[0,.579891,0,.814694],[0,.585874,0,.810402],[0,.591826,0,.806066],[0,.603907,0,.797055],[0,.608395,0,.793635],[0,.610533,0,.791991],[0,.612604,0,.79039],[0,.613179,0,.789944],[0,.613755,0,.789497],[0,.61433,0,.78905],[0,.612605,0,.790389],[0,.610878,0,.791725],[0,.60189,0,.798579],[0,.594987,0,.803735],[0,.579427,0,.815024],[0,.550421,0,.834887],[0,.466469,0,.884537],[0,.420183,0,.90744],[0,.376659,0,.926352],[0,.316565,0,.948571],[0,.30068,0,.953725],[0,.286866,0,.957971],[0,.266136,0,.963936],[0,.258896,0,.965905],[0,.253724,0,.967277],[0,.248546,0,.96862]],rightHand:[[0,.018519,-.052935,.998426],[0,.036314,-.089412,.995333],[0,.073627,-.126117,.989279],[0,.11315,-.147123,.982625],[0,.116453,-.141737,.983031],[0,.082137,-.107654,.99079],[0,.046824,-.051672,.997566],[0,.017788,.05593,.998276],[0,.042998,.079839,.99588],[0,.088514,.090604,.991946],[0,.111857,.096371,.98904],[0,.109865,.08272,.990498],[0,.110053,.062218,.991976],[0,.109875,.035964,.993295],[0,.102653,-.022629,.99446],[0,.092141,-.049627,.994509],[0,.074693,-.072216,.994588],[0,.024616,-.107578,.993892],[-0,-.002245,-.122441,.992473],[-0,-.025797,-.137502,.990166],[-0,-.043473,-.155263,.986916],[-0,-.063519,-.193623,.979018],[-0,-.066825,-.211655,.975057],[-0,-.066989,-.227238,.971533],[-0,-.060347,-.247085,.967113],[-0,-.055859,-.250173,.966588],[-0,-.048326,-.247972,.967561],[-0,-.017706,-.231367,.972706],[0,.003606,-.218212,.975895],[0,.027256,-.203431,.97871],[0,.051931,-.188143,.980768],[0,.097215,-.164242,.981618],[0,.115297,-.157451,.980773],[0,.128356,-.152361,.979955],[0,.139457,-.149267,.978913],[0,.147736,-.147564,.977956],[0,.153736,-.146798,.977147],[0,.160115,-.147389,.976033],[0,.160747,-.148083,.975824],[0,.161375,-.148777,.975614],[0,.144263,-.127845,.981246],[0,.126348,-.103899,.98653],[0,.104969,-.074608,.991673],[0,.082496,-.043942,.995622],[0,.045865,.002839,.998944],[0,.035053,.00911,.999344],[0,.029377,.006292,.999549],[0,.025403,-.003831,.99967],[0,.026274,-.009963,.999605],[0,.027174,-.016081,.999501],[0,.030679,-.026676,.999173],[0,.032336,-.03083,.999001],[0,.034031,-.034941,.99881],[0,.035734,-.03904,.998598]]};import*as Ue from"../island/three.module.min.js";function Ys(t,e){let o=S=>t.humanoid.getNormalizedBoneNode(S),r=o("hips"),i=r.position.clone(),n="stand",s=0,l=1,a=["left","right"],c=new Ue.Vector3,d=new Ue.Quaternion,u=new Map;function f(S){let{tracks:B,offset:_}=e[S],L=_[0].every((G,q)=>Math.abs(G-_.at(-1)[q])<1e-6),k=_.length-Number(L),T=Object.keys(B).map(o).filter(Boolean),E=3+4*T.length,V=[];for(let G=0;G<k;G++){v(G/_.length,!0);let q=new Float32Array(E);r.position.toArray(q),T.forEach((J,ie)=>{let z=3+4*ie,F=J.quaternion;if(F.toArray(q,z),G&&d.fromArray(V[G-1],z).dot(F)<0)for(let Y=z;Y<z+4;Y++)q[Y]*=-1}),V.push(q)}let D=V.map((G,q)=>{let J=G.slice(),ie=V[(q+k-1)%k],z=V[(q+1)%k];for(let F=0;F<E;F++){let Y=F===1?.24:.13;J[F]+=Y*(ie[F]+z[F]-2*G[F])}return J});if(S==="walk"){let G=[1,8,28,56,70,56,28,8,1],q=D.map(J=>J[1]);for(let J=0;J<k;J++)D[J][1]=G.reduce((ie,z,F)=>ie+z*q[(J+F-4+k)%k],0)/256}let H=new Float32Array(E);u.set(S,G=>{let q=G%1*k,J=Math.floor(q),ie=q-J,z=D[(J+k-1)%k],F=D[J],Y=D[(J+1)%k],j=D[(J+2)%k];for(let K=0;K<E;K++){let U=(Y[K]-z[K])*.5,W=(j[K]-F[K])*.5,oe=Y[K]-F[K];H[K]=F[K]+ie*(U+ie*(3*oe-2*U-W+ie*(U+W-2*oe)))}r.position.fromArray(H),T.forEach((K,U)=>K.quaternion.fromArray(H,3+4*U).normalize())})}function h(S,B=!1,_,L){if(!u.has(n))return v(S,!1,_,L);u.get(n)(S),B||(C(),l=1,t.expressionManager?.setValue("blink",0))}let g=Object.entries(Vr).map(([S,B])=>[o(S),B]),p=new Ue.Quaternion,m=[];function b(S,B,_){let L=Ue.MathUtils.clamp((S-.16)*64,0,53),k=Math.min(52,Math.floor(L)),T=B?y(S,.025,.16)*(1-y(S,.76,.96)):y(S,0,.16)*(1-y(S,.75,.94));T<1&&(B?u.get(B.key)(B.phase):S<.16&&_?M(_.clip,_.phase,!0):M(e.idle,0,!0),r.position.lerp(i,T));for(let[E,V]of m)E.quaternion.slerp(V,T);for(let[E,V]of g)E&&(p.fromArray(V[k]).slerp(d.fromArray(V[k+1]),L-k),E.quaternion.slerp(p,T));return .44*(1-((S-.443)/.232)**2)}function M(S,B,_){let{tracks:L,offset:k}=S,T=B*(k.length-(_?1:0)),E=Math.floor(T)%k.length,V=(E+1)%k.length,D=T%1;for(let[H,G]of Object.entries(L)){let q=o(H);q&&(G.length===1?q.quaternion.fromArray(G[0]):q.quaternion.fromArray(G[E]).slerp(d.fromArray(G[V]),D))}r.position.add(c.fromArray(k[E]).lerp(new Ue.Vector3().fromArray(k[V]),D))}function v(S,B,_,L){t.humanoid.resetNormalizedPose(),r.position.copy(i);let k=0;if(e[n])M(e[n],S,n==="idle");else if(n==="jump")k=b(S,_,L);else for(let V of a){let D=V==="left"?1:-1;o(V+"UpperLeg").rotation.set(-.03025,.08*D,.066*D),o(V+"LowerLeg").rotation.x=.055,o(V+"Foot").rotation.x=-.02475,o(V+"UpperArm").rotation.set(.12,0,-D*1.3),o(V+"LowerArm").rotation.y=-D*.2}(n==="walk"||n==="run")&&R(),x(),w(),B||C(),r.updateWorldMatrix(!0,!0);let T=1/0;for(let V of a){let D=o(V+"Foot");for(let H of[-.04,.12])T=Math.min(T,D.localToWorld(c.set(0,-.098,H)).y)}T=(T-t.scene.matrixWorld.elements[13])/t.scene.scale.y;let E=r.position.y-(n==="run"?Math.min(T,.018):T);r.position.y=n==="jump"?Math.max(E,i.y-.069+k):E,l=1-Math.max(0,k)*1.85,t.expressionManager?.setValue("blink",n==="idle"?Math.max(0,1-Math.abs(s%4-2.7)*13):0)}function x(){for(let S of a){let B=S==="left"?1:-1,_=o(S+"Shoulder"),L=o(S+"UpperArm"),k=o(S+"LowerArm"),T=_.quaternion.clone().multiply(L.quaternion),E=new Ue.Vector3(B,0,0).applyQuaternion(T),V=y(E.y,-.38,.72);if(!V)continue;let D=T.clone().multiply(k.quaternion);_.rotateZ(B*V*.29);let H=new Ue.Quaternion().setFromUnitVectors(new Ue.Vector3(B,0,0),E);T.slerp(H,.36*V),L.quaternion.copy(_.quaternion).invert().multiply(T),k.quaternion.copy(T).invert().multiply(D)}}let y=Ue.MathUtils.smoothstep;function w(){let S=o("upperChest");r.updateWorldMatrix(!0,!0);let B=new Ue.Matrix4().copy(S.matrixWorld).invert(),_=E=>new Ue.Vector3().setFromMatrixPosition(E.matrixWorld).applyMatrix4(B),L=_(r),k=_(o("spine")),T=[[new Ue.Vector3(0,-.018,.022),.143,.133,.137],[k.lerp(_(o("chest")),.52),.112,.148,.103],[L,.178,.152,.136]];for(let E of a){let W=function(Q,A,O){let X=new Ue.Vector3;for(let[$,ee,te,re]of T){let le=Q.clone().sub($),ge=1-Math.hypot(le.x/(ee+A),le.y/(te+A),le.z/(re+A));ge<=0||(O>0&&(le.x=V*Math.max(V*le.x,O)),le.y*=.12,X.addScaledVector(le.normalize(),ge*(ee+A)))}return X},oe=function(Q,A,O,X,$){if(O.lengthSq()<1e-10)return;let ee=A.clone().sub(Q),te=new Ue.Quaternion().setFromUnitVectors(ee.clone().normalize(),ee.add(O).normalize());X.premultiply(te);for(let re of $)re.sub(Q).applyQuaternion(te).add(Q)},V=E==="left"?1:-1,D=o(E+"UpperArm"),H=o(E+"LowerArm"),G=o(E+"Hand"),q=_(D),J=_(H),ie=_(G),z=o(E+"Shoulder").quaternion,F=z.clone().multiply(D.quaternion),Y=F.clone().multiply(H.quaternion),j=Y.clone().multiply(G.quaternion),K=G.quaternion.clone(),U=new Ue.Vector3(.105*V,0,0).applyQuaternion(j).add(ie),I=n==="walk";for(let Q=0;Q<5;Q++){let A=q.clone().lerp(J,.58),O=W(J,I?.024:.038,.09).addScaledVector(W(A,I?.012:.026,.1),.65),X=J.clone().lerp(ie,.5),$=W(X,I?.029:.037,.04);O.addScaledVector($,.35);let ee=F.clone().invert();oe(q,J,O.multiplyScalar(.64),F,[J,ie,U]),Y.premultiply(ee.premultiply(F));let te=W(ie,.031,0).addScaledVector(W(U,.026,0),.62).addScaledVector($,.7);if(I){let re=V*(ie.x-L.x);te.x-=V*Math.max(0,re-.206)*.68}oe(J,ie,te.multiplyScalar(.6),Y,[ie,U])}D.quaternion.copy(z).invert().multiply(F),H.quaternion.copy(F).invert().multiply(Y),G.quaternion.copy(K).rotateTowards(Y.clone().invert().multiply(j),.36)}}function R(){let S=r.quaternion.clone(),B=new Ue.Euler().setFromQuaternion(S,"YXZ");B.x*=.55,B.y*=.77,B.z*=.55,r.quaternion.setFromEuler(B);let _=r.quaternion.clone().invert().multiply(S);for(let L of["spine","leftUpperLeg","rightUpperLeg"])o(L).quaternion.premultiply(_)}let P=[];function C(){for(let{mesh:S,side:B,skinWeight:_,points:L}of P){if(!S.visible)continue;let k=o(B+"UpperLeg"),T=o(B+"LowerLeg"),E=new Ue.Vector3(0,-1,0).applyQuaternion(k.quaternion),V=y(Math.atan2(E.z,-E.y),.22,.93);E.set(0,-1,0).applyQuaternion(T.quaternion);let D=y(Math.atan2(-E.z,-E.y),.2,1.3);for(let{i:H,rest:G,target:q,knee:J}of L){let ie=Ue.MathUtils.lerp(G,q,J?D:V);_.setXYZW(H,ie,1-ie,0,0)}_.needsUpdate=!0}}function N(S){if(!S.isSkinnedMesh)return;let{position:B,skinIndex:_,skinWeight:L}=S.geometry.attributes,k=F=>S.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(F)),[T,E,V,D,H,G]=["hips","leftUpperLeg","rightUpperLeg","chest","upperChest","spine"].map(k);if(Math.min(T,E,V,D,H,G)<0)return;let q=a.map(F=>({mesh:S,side:F,skinWeight:L,points:[]})),J=a.map(F=>k(F+"UpperArm")),ie=a.map(F=>k(F+"Shoulder")),z=a.map(F=>k(F+"LowerLeg"));for(let F=0;F<B.count;F++){let Y=B.getX(F),j=B.getY(F),K=B.getZ(F);if(S.name==="Moto belt"||S.name==="Moto crest"||S.name==="Moto shorts"&&S.geometry.attributes.weave.getY(F)>=942){_.setXYZW(F,T,0,0,0),L.setXYZW(F,1,0,0,0);continue}if(j<.445||j>1.42)continue;let U=Q=>{let A=0;for(let O=0;O<4;O++)_.getComponent(F,O)===Q&&(A+=L.getComponent(F,O));return A},W=Y>0?0:1,oe=W===0?E:V,I=z[W];if(j>1.237&&Math.abs(Y)<.212&&Math.abs(Y)>.045&&U(H)+U(ie[W])+U(J[W])+U(D)>.999){let Q=Math.abs(Y),A=y(j,1.245,1.327)*(1-y(K,.008,.082)),O=Ue.MathUtils.lerp(A,1,y(Q,.136,.185)*y(j,1.276,1.305)),X=y(Q,.088,.177)*O,$=(1-X)*y(Q,.045,.126)*O,ee=U(D)*(1-O);_.setXYZW(F,J[W],ie[W],H,D),L.setXYZW(F,X,$,1-X-$-ee,ee);continue}if(j<.68){if(U(oe)+U(I)>.999){let Q=U(oe),A=y(j,.47,.61);_.setXYZW(F,oe,I,0,0),q[W].points.push({i:F,rest:Q,target:A,knee:!0})}continue}if(!(j<.71)){if(j<.966&&U(E)+U(V)+U(T)>.999){let Q=1-y(Math.abs(Y),.002,.075),A=1-y(j,.71+.033*y(K,-.05,.065),.964),O=1-y(j,.716,.906),X=Ue.MathUtils.lerp(A,O,Q),$=.004+.023*y(j,.818,.875),ee=y(Y,-$,$);_.setXYZW(F,E,V,T,0),L.setXYZW(F,X*ee,X*(1-ee),1-X,0);let te=y(K,-.074,.04)*y(Math.abs(Y),.027,.09)*(1-y(j,.842,.939));if(te>0){let re=Ue.MathUtils.lerp(X,1-y(j,.761,.96),te);_.setXYZW(F,oe,T,0,0),q[W].points.push({i:F,rest:X,target:re,knee:!1})}}else if(j>1.11&&U(D)+U(H)+U(G)>.999){let Q=y(j,1.11,1.155)*(1-y(j,1.25,1.31)),A=Ue.MathUtils.lerp(U(H),y(j,1.115,1.189),Q),O=U(G)*(1-Q);_.setXYZW(F,H,D,G,0),L.setXYZW(F,A,1-A-O,O,0)}}}P.push(...q.filter(F=>F.points.length)),_.needsUpdate=L.needsUpdate=!0}return{blendBodyWeights:N,updateLegSkin:C,bake(S,B){if(n=S,f(S),S==="walk"){u.get(S)(.18),m.length=0;for(let _ of Object.keys(e.walk.tracks)){let L=o(_);L&&!Vr[_]&&m.push([L,L.quaternion.clone()])}}B.prepare(S,e[S].duration,_=>h(_,!0))},sample(S,B,_,L,k){return n=S,s=B,h(_,!1,L,k),l}}}import*as _t from"../island/three.module.min.js";function Mo(t){let{position:e,normal:o}=t.attributes;if(!o||!t.index||e.isInterleavedBufferAttribute||o.isInterleavedBufferAttribute)return t.computeVertexNormals();let r=e.array,i=o.array,n=t.index.array;i.fill(0);for(let s=0;s<n.length;s+=3){let l=3*n[s],a=3*n[s+1],c=3*n[s+2],d=r[c]-r[a],u=r[c+1]-r[a+1],f=r[c+2]-r[a+2],h=r[l]-r[a],g=r[l+1]-r[a+1],p=r[l+2]-r[a+2],m=u*p-f*g,b=f*h-d*p,M=d*g-u*h;i[l]+=m,i[l+1]+=b,i[l+2]+=M,i[a]+=m,i[a+1]+=b,i[a+2]+=M,i[c]+=m,i[c+1]+=b,i[c+2]+=M}for(let s=0;s<i.length;s+=3){let l=i[s],a=i[s+1],c=i[s+2],d=1/(Math.sqrt(l*l+a*a+c*c)||1);i[s]=l*d,i[s+1]=a*d,i[s+2]=c*d}o.needsUpdate=!0}function Wo(t,e,o,r){let{position:i,skinIndex:n,skinWeight:s}=t,l=i.getX(e),a=i.getY(e),c=i.getZ(e),d=0,u=0,f=0;for(let h=0;h<4;h++){let g=s.getComponent(e,h);if(!g)continue;let p=o[n.getComponent(e,h)].elements;d+=g*(p[0]*l+p[4]*a+p[8]*c+p[12]),u+=g*(p[1]*l+p[5]*a+p[9]*c+p[13]),f+=g*(p[2]*l+p[6]*a+p[10]*c+p[14])}return r.set(d,u,f)}var De=96,Qs=2*Math.PI,Ur=.005,gi=_t.MathUtils.smoothstep;function Zs(t,e,o,r){let i=Math.ceil((r-o)/Ur)+1,n=new Float32Array(i*De),s=n.slice(),l=new _t.Matrix4,a=e.bones.map(()=>new _t.Matrix4),c=new _t.Vector3,d=new _t.Matrix4,u=a.map(()=>new _t.Matrix4),f=new WeakMap;function h(){l.multiplyMatrices(t.matrixWorld,e.boneInverses[e.bones.indexOf(t)]).invert(),a.forEach((v,x)=>v.multiplyMatrices(l,e.bones[x].matrixWorld).multiply(e.boneInverses[x])),n.fill(0)}function g(v,x){let{skinIndex:y,skinWeight:w,position:R}=v.geometry.attributes,P=d.elements;P.fill(0);for(let C=0;C<4;C++){let N=w.getComponent(x,C);if(!N)continue;let S=a[y.getComponent(x,C)].elements;for(let B=0;B<16;B++)P[B]+=N*S[B]}return d.multiply(v.bindMatrix),c.fromBufferAttribute(R,x).applyMatrix4(d)}function p(v){for(let x=0;x<a.length;x++)u[x].multiplyMatrices(a[x],v.bindMatrix)}function m(v,x=0){let y=v.geometry,w=y.attributes,R=w.cosmeticRest||w.tailorRest,P=f.get(v);if(!P){let B=[],_=[],L=new Uint8Array(R.count);for(let T=0;T<R.count;T++){let E=R.getY(T);E<o-.045||E>r+.045||Math.abs(R.getX(T))>.235||(L[T]=1,B.push(T))}let k=y.index.array;for(let T=0;T<k.length;T+=3)L[k[T]]&&L[k[T+1]]&&L[k[T+2]]&&_.push(k[T],k[T+1],k[T+2]);P={indices:B,triangles:_,coords:new Float32Array(R.count*3)},f.set(v,P)}let{indices:C,triangles:N,coords:S}=P;p(v);for(let B of C){let _=Wo(w,B,u,c),L=_.z+.02;S[3*B]=Math.atan2(_.x,L)*De/Qs,S[3*B+1]=(_.y-o)/Ur,S[3*B+2]=Math.sqrt(_.x*_.x+L*L)+x}for(let B=0;B<N.length;B+=3){let _=3*N[B],L=3*N[B+1],k=3*N[B+2],T=S[_],E=S[_+1],V=S[_+2],D=S[L]-T,H=S[k]-T;D-=De*Math.round(D/De),H-=De*Math.round(H/De);let G=S[L+1]-E,q=S[k+1]-E,J=D*q-G*H;if(Math.abs(J)<1e-6||Math.abs(D)>De/3||Math.abs(H)>De/3)continue;let ie=Math.ceil(T+Math.min(0,D,H)),z=T+Math.max(0,D,H),F=Math.min(i-1,E+Math.max(0,G,q));for(let Y=Math.max(0,Math.ceil(E+Math.min(0,G,q)));Y<=F;Y++)for(let j=ie;j<=z;j++){let K=((j-T)*q-(Y-E)*H)/J,U=((Y-E)*D-(j-T)*G)/J;if(K<0||U<0||K+U>1)continue;let W=Y*De+(j+De)%De;n[W]=Math.max(n[W],V+(S[L+2]-V)*K+(S[k+2]-V)*U)}}}function b(){for(let v=0;v<6;v++){for(let x=De;x<n.length-De;x++){let y=x%De,w=n[x+(y===0?De-1:-1)],R=n[x+(y===De-1?1-De:1)];s[x]=Math.max(n[x],(w+R)*.5-29e-5,(n[x-De]+n[x+De])*.5-24e-5)}n.set(s)}}function M(v,x,y,w,R){let P=Wo(v.geometry.attributes,x,u,c),C=P.z+.02,N=Math.sqrt(P.x*P.x+C*C),S=(P.y-o)/Ur;if(N<.032||S<1||S>=i-2)return;let B=(1+Math.atan2(P.x,C)/Qs)*De,_=Math.floor(B),L=Math.floor(S),k=B-_,T=S-L,E=L*De+_%De,V=L*De+(_+1)%De,D=(n[E]*(1-k)+n[V]*k)*(1-T)+(n[E+De]*(1-k)+n[V+De]*k)*T;if(D<.035)return;let H=D+w-N,G=_t.MathUtils.clamp(H*(H<0?y:1),-R,R);Math.abs(G)<1e-5||(g(v,x),P.x+=P.x*G/N,P.z+=C*G/N,P.applyMatrix4(d.invert()),v.geometry.attributes.position.setXYZ(x,P.x,P.y,P.z))}return{begin:h,add:m,relax:b,bind:p,fit:M}}function Nr(t,e,o,r){let i=t.humanoid.getRawBoneNode("hips"),n=t.humanoid.getRawBoneNode("upperChest"),s=Zs(i,e[0].skeleton,.84,1.13),l=Zs(n,e[0].skeleton,1.075,1.355),a=[];for(let{mesh:h}of r){let g=h.name,p=/^(Azure shorts|Moto shorts|Cotton twill)$/.test(g),m=/^(Bunny|Winter) dress$/.test(g);if(!p&&!/ (dress|bodice)$/.test(g)&&g!=="Cable knit"&&g!=="Moto rib")continue;let b=h.geometry,{position:M,tailorRest:v}=b.attributes,x=[];for(let y=0;y<v.count;y++){let w=v.getY(y);(p&&w>.865||!p&&w>.905&&w<1.315)&&x.push(y)}a.push({mesh:h,short:p,split:m,ids:x,rest:v,position:M,original:new Float32Array(x.length*3)})}let c=!0,d=[];function u(){for(let{position:h,ids:g,original:p}of d)for(let m=0;m<g.length;m++)h.setXYZ(g[m],p[m*3],p[m*3+1],p[m*3+2]);d.length=0}function f(h,g,p){if(!a.some(M=>M.mesh.visible)){c=!1;return}i.updateWorldMatrix(!0,!0);for(let M of h)M.mesh.visible&&(M.update(),M.mesh.userData.swingPulls?.(g,p||c));s.begin(),l.begin();for(let M of e)s.add(M);for(let M of o)M.visible&&(M.geometry.attributes.cosmeticRest.getY(0)>1.085?l:s).add(M,.001);s.relax(),l.relax();let m=a.some(M=>M.split&&M.mesh.visible&&M.mesh.geometry.drawRange.start===0),b=!1;for(let M of a){let{mesh:v,short:x,split:y,ids:w,rest:R,position:P,original:C}=M;if(!v.visible)continue;if(!x&&!b){for(let L of d)s.add(L.mesh,.001);d.length&&s.relax(),b=!0}s.bind(v),l.bind(v),d.push(M);let{start:N,count:S}=v.geometry.drawRange,B=y&&N===0,_=y&&N+S===v.geometry.index.count;for(let L=0;L<w.length;L++){let k=w[L],T=R.getY(k);for(let E=0;E<3;E++)C[3*L+E]=P.getComponent(k,E);if(x){let E=v.name==="Azure shorts",V=E?gi(T,.875,.952):0;if(E&&(k%96<8||k%96>88))continue;s.fit(v,k,V,.003,E?.042:.008)}else if(T>1.09)(!y||_)&&l.fit(v,k,0,.0025,.012);else if(y){let E=gi(T,.925,1.017)*(1-gi(T,1.038,1.089));(B||k>=2304)&&s.fit(v,k,E,.0035,.049)}else m&&T>1.008?s.fit(v,k,1-gi(T,1.049,1.092),.002,.052):T>.94&&s.fit(v,k,0,.002,.011)}if(y)for(let L=0;L<5;L++)for(let k=15;k<=18;k++){let T=k*144;for(let E=0;E<144;E++){let V=T+E,D=T+(E+143)%144,H=T+(E+1)%144,G=k===15?.18:.34;for(let q=0;q<3;q++){let J=P.array;J[V*3+q]+=G*(J[D*3+q]+J[H*3+q]-2*J[V*3+q])}}}if(y)for(let L=2304;L<2592;L++)s.fit(v,L,0,.002,.01);P.needsUpdate=!0,Mo(v.geometry)}c=!1}return a.sort((h,g)=>Number(g.short)-Number(h.short)),{restore:u,solve:f,invalidate(){c=!0},get dirty(){return c}}}var Ks={knit:["\u9732\u80A9\u9488\u7EC7\u886B"],shorts:[null,"\u9AD8\u8170\u77ED\u88E4"],moto:["\u65E5\u8680\u673A\u8F66\u5939\u514B","\u65E5\u8680\u8170\u5E26\u77ED\u88E4"],bunnySet:["\u5154\u8033\u536B\u8863","\u5154\u8033\u767E\u8936\u88D9"],winterSet:["\u51AC\u9752\u56F4\u5DFE\u6BDB\u8863","\u51AC\u9752\u683C\u88D9"],laceSet:["\u6697\u82B1\u540A\u5E26\u886B","\u6697\u82B1\u540A\u5E26\u889C\u9774"],roseSet:["\u7EEF\u7EA2\u8537\u8587\u80F8\u8863","\u8537\u8587\u540A\u5E26\u889C\u4E0E\u9AD8\u8DDF\u978B"],resortSet:["\u6D77\u98CE\u5EA6\u5047\u886B"],azureSet:["\u9752\u74F7\u6E38\u9F99\u66F3\u5C3E\u886B","\u9752\u74F7\u6E38\u9F99\u77ED\u88E4"]},Xt=["top","bottom","full"];function yi(t){let e=[];return t.forEach(([o,r],i)=>{(Ks[r]||[null,null,o]).forEach((s,l)=>{s&&e.push({name:s,key:r,i,rack:Xt[l]})})}),e}function $s(t,e,o,r){for(let i of Xt)t[i]=r.some(n=>n.rack===i&&n.key===e[i])?e[i]:"";if(!Xt.some(i=>Object.hasOwn(e,i))){let i=o.slice(2).find(([,n])=>e[n]===!0||n==="irisDress"&&e[n]===void 0&&e.iris===!0);for(let{key:n,rack:s}of r)(i?n===i[1]:e[n]===!0)&&(t[s]=n)}t.full&&(t.top=t.bottom="")}function Js(t,e){let{geometry:o,name:r}=e,i=r.split(" ")[1];if(t==="shorts")return"bottom";if(!Ks[t])return"full";if(t==="resortSet")return/^(band|sandal|sole)$/.test(i)?"sandals":"top";if((t==="bunnySet"||t==="winterSet")&&(i==="dress"||i==="edging")){let n;if(i==="dress"){let s=o.attributes.weave;for(n=0;n<o.index.count&&s.getY(o.index.getX(n))<1038;)n+=6}else{let s=o.index.array,l=o.attributes.position,a=[],c=[];for(let d=0;d<s.length;){let u=d,f=s[d],h=f;do for(let m=0;m<3;m++)f=Math.max(f,s[u]),h=Math.min(h,s[u++]);while(u<s.length&&s[u]<=f);let g=0;for(let m=h;m<=f;m++)g+=l.getY(m);let p=g/(f-h+1)<1.047?a:c;for(let m=d;m<u;m++)p.push(s[m]);d=u}n=a.length,o.setIndex(a.concat(c))}if(!n||n===o.index.count)throw Error("Missing waist seam on "+r);return n}return/^(shorts|belt|crest|boot|pump|heel|sole|band)$/.test(i)?"bottom":"top"}function Or(t,e,o,r,i){if(typeof e=="number"){let n=r?0:e,s=o?t.geometry.index.count:e;return t.geometry.setDrawRange(n,s-n),o||r}return e==="top"?o:e==="bottom"?r:e==="sandals"?o&&!r:i}function ea(t,e,o){if(!(t==="Cable knit")&&!/^(Azure|Resort|Lace) (dress|edging|ornament)$/.test(t))return;let i=e.onBeforeCompile,n=e.customProgramCacheKey();e.customProgramCacheKey=()=>n+"-tuck",e.onBeforeCompile=function(s,l){i.call(this,s,l),s.uniforms.lowerLayer=o;let a=`uniform float lowerLayer;
`,c="(lowerLayer==7.||lowerLayer==12.)";s.vertexShader=a+s.vertexShader.replace("#include <skinning_vertex>",`
   if(${c}){
    float tuck=1.-smoothstep(1.029,1.083,tailorRest.y);
    transformed.xz*=1.-${t.endsWith("edging")?".15":".025"}*tuck;
   }
   #include <skinning_vertex>`),s.fragmentShader=a+s.fragmentShader.replace("#include <color_fragment>",`
   if(${c}&&fibreRest.y<1.029)discard;
   #include <color_fragment>`)}}var ud=`
 float mm=a*133.;
 float coverage=1.-smoothstep(.45,1.6,length(fwidth(fibreRest))*1000.);
 float twist=cos(y*2.6+sin(mm*1.7))*coverage;
 float warp=cos(mm*2.8+.36*sin(2.6*y))*coverage;
 relief+=.085*(twist+warp);
 col*=1.+.038*(warp+twist);
`,ta=`
 vec2 branch=vec2(a*155.,y);
 branch.x+=28.*sin(y*.021+sin(a*4.));
 vec2 flowerId=floor(branch/vec2(132.,148.));
 float seed=sin(dot(flowerId,vec2(37.7,9.1)));
 vec2 offset=mod(branch,vec2(132.,148.))-vec2(66.,74.);
 offset+=vec2(19.,32.)*seed;
 float rad=length(offset);
 float ang=atan(offset.y,offset.x+.001)+seed;
 float petals=rad-(16.+6.*seed)*(1.+.38*cos(5.*ang)-.18*pow(max(0.,cos(5.*ang)),18.));
 float sakura=1.-smoothstep(-.7,1.,petals);
 float stamen=threadLine(rad-4.2-1.6*cos(10.*ang),.8);
 float spray=(1.-smoothstep(670.,1040.,y))+.82*smoothstep(1160.,1250.,y);
 col=mix(col,mix(dyeTrim,dyeDetail,.42+.3*sin(5.*ang+.12*rad)),sakura*clamp(.24+.72*spray,0.,1.));
 gilt=max(gilt,max(.72*threadLine(petals,.75),stamen)*spray);
 relief+=.49*sakura+.39*stamen;
`,fd={Kimono:ta+`
  float wave=abs(fract(a*12./6.283185)*2.-1.);
  float arcMM=y-368.-26.*sqrt(max(.0,1.-wave*wave));
  float comb=threadLine(mod(arcMM,7.)-3.5,.82)*(1.-smoothstep(385.,460.,y));
  if(abs(h-1104.)>46.)gilt=max(gilt,.58*comb);
 `,Scholar:`
  float sky=smoothstep(1.06,1.65,abs(a))*(1.-smoothstep(840.,1130.,y));
  vec2 starGrid=vec2(a*7.6394,y/42.);
  float seed=fract(sin(dot(floor(starGrid),vec2(22.1,42.7)))*237.3);
  vec2 starPos=abs(fract(starGrid)-.5)*30.;
  float dust=1.-smoothstep(.4,1.15,starPos.x*starPos.y+.09*length(starPos));
  float orbit=threadLine(y-398.-87.*sin(3.*a),1.5);
  gilt=max(gilt,sky*max(orbit,dust*smoothstep(.54,.84,seed)));
  float borderMM=abs(h-1093.-7.*cos(a));
  relief+=.35*threadLine(borderMM-49.,1.3);
 `,Resort:`
  vec2 meshUV=vec2(a*77.,y*.48);
  float knots=cos(meshUV.x+meshUV.y)*cos(meshUV.x-meshUV.y);
  float inset=smoothstep(124.,170.,x);
  float palms=texture2D(brocade,vec2(a*.955,y*.004+.06*cos(a*6.))).a;
  float scallops=threadLine(y-527.-13.*cos(a*23.),3.);
  float crochet=max(scallops,palms*(.26+.74*(1.-smoothstep(615.,911.,y))));
  col=mix(col,dyeTrim,.64*crochet);
  diffuseColor.a=clamp(diffuseColor.a+inset*(.28*crochet+.065*knots-.13),.26,1.);
  relief+=.54*crochet+.17*knots;
 `,Bunny:`
  if(h<1029.){
   float borderMM=h-704.;
   col=mix(col,dyeMain,.77*max(threadLine(borderMM-11.,3.),threadLine(borderMM,1.4)));
   relief+=stitches(borderMM-19.,a*180.)*.26;
  }else{
   float opening=abs(x-52.-.52*(1138.-h));
   float seam=threadLine(opening-7.,1.)*smoothstep(1065.,1078.,h)*(1.-smoothstep(1132.,1145.,h));
   col=mix(col,dyePanel,.77*seam);
   relief+=.45*seam;
  }
 `,Winter:`
  if(h>1055.){
   float crossing=abs(mod(mm+18.,36.)-18.);
   float rope=abs(crossing-7.-4.*sin(y*.113));
   float cable=threadLine(rope,2.35)*smoothstep(1054.,1080.,h);
   relief+=.62*cable;
   col*=.96+.11*cable-.09*threadLine(rope-3.4,1.);
  }else{
   float hemTrace=threadLine(h-713.,2.);
   col=mix(col,dyeTrim,.72*hemTrace);
   gilt=max(gilt,.66*threadLine(h-718.,.9));
  }
 `,Sun:`
  float garland=threadLine(h-723.-3.*sin(24.*a),1.5);
  float smock=smoothstep(1052.,1068.,h)*(1.-smoothstep(1140.,1160.,h));
  float cable=threadLine(abs(mod(mm,14.)-7.)-3.5-3.*sin(y*.34),1.);
  col=mix(col,dyePanel,.32*smock*cable+.64*garland);
  relief+=.38*smock*cable+.38*garland;
 `,Lace:`
  float corset=abs(abs(a)-1.64);
  float velvet=threadLine(corset-.38,.038);
  float filigree=texture2D(brocade,vec2(a*3.18,y*.015)).a;
  col=mix(col,dyeTrim,.36*filigree*velvet);
  diffuseColor.a=max(diffuseColor.a,.8*velvet);
  relief+=.42*velvet;
 `,Royal:`
  float vine=abs(x-88.-.29*(1190.-y));
  float leaflet=threadLine(vine-6.-4.*sin(y*.144),1.1)*smoothstep(1055.,1100.,y)*(1.-smoothstep(1168.,1220.,y));
  gilt=max(gilt,leaflet);
  relief+=.52*leaflet;
 `,Onyx:`
  float velvet=pow(max(0.,1.-abs(dot(normalize(vNormal),normalize(vViewPosition)))),2.);
  col+=dyeTrim*.08*velvet;
  relief+=.26*stitches(waist-14.,mm);
 `,Rose:`
  float lineMM=abs(x-56.-.14*(h-1170.));
  float boning=threadLine(lineMM-6.,1.2)*lining;
  col=mix(col,dyeTrim,.38*boning);
  relief+=.65*boning;
 `,Azure:`
  relief+=.26*stitches(border-9.,mm+y);
  col*=1.-.12*threadLine(border-8.,.75);
 `};function oa(t,e){return e==="dress"||e==="bodice"?ud+fd[t]:e==="sleeve"&&t==="Kimono"?ta.replace("a*155.,y","a*73.,h*1.7").replace("float spray=","float spray=.5+"):e==="tier"?`
  float seedPearl=threadLine(mod(a*154.+6.,12.)-6.,1.6);
  float pearls=seedPearl*threadLine(${t==="Onyx"?"border":"scallop"}-8.,1.9);
  gilt=max(gilt,.72*pearls);
  relief+=.76*pearls;
 `:e==="sandal"||e==="band"||e==="boot"||e==="pump"?`
  float threadMM=mod(y,18.)-9.;
  float selvage=threadLine(abs(a)-1.85,.032);
  relief+=.32*selvage+.22*stitches(threadMM,a*42.);
  col*=1.-.2*selvage;
 `:""}import*as ra from"../island/three.module.min.js";var jo;function na(){if(jo)return jo;let t=document.createElement("canvas");t.width=1024,t.height=2048;let e=t.getContext("2d");e.scale(4,4);function o(n,s,l){e.strokeStyle=l,e.lineWidth=s,e.stroke(new Path2D(n))}function r(n){let s=new Path2D(n),l=e.createLinearGradient(-10,0,18,-20);l.addColorStop(0,"#330000"),l.addColorStop(.46,"#d80000"),l.addColorStop(1,"#520000"),e.fillStyle=l,e.fill(s),o(n,.85,"#210000")}function i(n,s,l,a){e.save(),e.translate(n,s),e.rotate(a),e.scale(l,l);for(let c of[-.8,.67,0,-1.73,1.8,3.18]){e.save(),e.rotate(c),r("M0 2 C-4 -12 -21 -20 -13 -34 Q-7 -44 -2 -36 Q3 -48 9 -36 C21 -29 8 -12 0 2");for(let d=-2;d<=2;d++)o("M0 0 Q"+d*4+" -19 "+d*4+" -32",.6,"#fe0000");o("M0 0 Q-4 -7 0 -17",2.5,"#00ff00"),e.restore()}e.restore()}for(let[n,s,l,a]of[[91,461,1,1],[165,278,.74,-1],[110,132,.55,1]]){e.save(),e.translate(n,s),e.scale(a*l,l);let c="M-68 36 C160 -26 -68 -113 40 -193";o(c,3.5,"#350000"),o(c,1.7,"#ee0000"),r("M6 8 C56 -57 134 -17 128 -78 C139 -7 79 -28 6 8"),r("M35 -71 Q-28 -169 -83 -88 Q-17 -146 35 -71"),r("M23 -118 Q47 -167 118 -144 Q62 -187 23 -118"),r("M23 -122 Q-19 -160 2 -207 Q3 -171 23 -122"),i(36,-191,.95,-.23),i(34,-71,1.25,.14),e.restore()}return jo=new ra.CanvasTexture(t),jo.anisotropy=4,jo}var ia=`
 vec4 flower=texture2D(irisInk,uvIris);
 flower.a*=smoothstep(0.,.045,min(min(uvIris.x,uvIris.y),min(1.-uvIris.x,1.-uvIris.y)));
 float goldSeed=flower.g*flower.a;
 finishShift=mix(-.065,.095,flower.a);
 col=mix(col,dyeDetail*(.28+1.35*flower.r)+.13*pow(flower.r,4.),flower.a);
 gilt=max(gilt,goldSeed);
 relief+=flower.a*(.35+.26*flower.r);
`,hd={dress:`
  float u=a*145.;
  float panelWidth=1.23-.32*exp(-pow(abs(y-1096.)/91.,2.));
  float flank=abs(abs(a)-1.63)-(1.57-panelWidth);
  float train=smoothstep(.19,.66,.96*sin(a)-.28*cos(a))*(1.-smoothstep(792.,1032.,y));
  float lap=u+76.-.00093*pow(abs(y-1165.),2.)-98.*smoothstep(1270.,1400.,y);
  float split=abs(u+111.)-max(0.,919.-y)*.54;
  float opening=length(vec2((u+20.-.57*(y-1330.))*.016,(y-1330.)*.009));
  float key=(opening-0.59)*57.;
  float arm=1360.-y+135.*smoothstep(.22,1.12,abs(abs(a)-1.6))-57.*(1.-smoothstep(.02,.78,abs(abs(a)-1.6)));
  float edge=min(min(arm,key),min(split,1443.-y));
  if(h<986.)edge=min(edge,cutV.z);
  if(edge<0.)discard;
  float foldLine=y-819.-.58*u-.0013*u*u;
  float crossLine=abs(foldLine)+max(0.,abs(u)-164.);
  float border=min(edge,min(crossLine,abs(lap)+max(0.,994.-y)));
  float seam=flank*138.;
  float contrast=max(train,(1.-smoothstep(-2.,2.,seam))*smoothstep(830.,1025.,y));
  contrast=max(contrast,smoothstep(1386.,1391.,y));
  col=mix(col,dyePanel*(.92+.12*cos(18.*a+.009*y)),contrast);
  col+=.046*texture2D(brocade,vec2(1.59*a,y*.009)).a;
  vec2 uvIris=vec2((u-56.)/215.+.5,(y-814.)/564.);
  if(abs(a)>2.15)uvIris=vec2(sin(a)*.73+.5,(y-862.)/531.);
  bool tailMotif=y<826.&&a>.61;
  if(tailMotif)uvIris=vec2((a-1.21)*.78+.5,(y-154.)/677.);
  ${ia}
  if(tailMotif)col=mix(col,dyeMain,.87*flower.a*(1.-flower.r));
  border=min(border,abs(seam)+max(0.,max(955.-y,y-1375.)));
  col*=1.-.18*threadLine(border-7.,3.);
  col=mix(col,dyeTrim,threadLine(border,5.));
  gilt=max(gilt,max(threadLine(border-1.4,1.13),threadLine(border-6.,.85)));
  float silkStitch=stitches(border-9.,y+.63*u);
  relief+=.48*threadLine(border-3.,2.)+.27*silkStitch;
  col*=1.+.19*silkStitch-.12*threadLine(border-7.6,1.);
 `,sleeve:`
  float d=min(h-208.,561.-h);
  col=mix(dyePanel,dyeMain,smoothstep(242.,247.,h)*smoothstep(0.,85.,d));
  vec2 uvIris=vec2(.5+sin(a)*.55,(h-246.)/318.);
  ${ia}
  gilt=max(gilt,max(threadLine(d-5.,1.7),threadLine(d-11.,.84)));
  if(h<260.)gilt=max(gilt,threadLine(h-243.,1.5));
  relief+=gilt*.35;
 `,shorts:`
  float lip=956.-y;
  float stitch=stitches(lip-4.,a*156.);
  float join=threadLine(lip-20.,1.3);
  col=dyeMain*(.86-.11*join);
  col=mix(col,dyePanel,.29*(1.-smoothstep(17.,20.,lip)));
  col=mix(col,dyeTrim,.65*threadLine(lip-2.,1.2)+.32*stitch);
  gilt=.62*threadLine(lip-16.,.72);
  relief+=.62*threadLine(lip-2.,1.9)-.33*join+.37*stitch;
  relief+=threadLine(y-779.,1.);
  col=mix(col,dyeTrim,.36*threadLine(y-770.,1.1));
 `,pump:`
  if(h>1.21+.61*smoothstep(-.1,.87,-cos(a)))discard;
  col=dyeBoot*(.83+.17*cos(6.*a));
  gilt=threadLine(h-1.18-.61*smoothstep(-.1,.87,-cos(a)),.038);
  relief=.28*threadLine(a,.052);
 `,sole:"col=dyeBoot*.52;gilt=threadLine(h-17.,1.3);",heel:"col=dyeBoot;gilt=threadLine(h-11.,3.);",band:"col=dyeBoot;gilt=threadLine(abs(h-138.)-5.,1.)+threadLine(length(vec2((a-1.5)*30.,h-138.))-6.,1.5);"},sa=t=>hd[t];var pd={dress:`
  float floral=texture2D(brocade,vec2(a*1.91,y*.009)).a;
  float neck=1300.-51.*exp(-x*.046)+78.*smoothstep(88.,151.,x)-93.*smoothstep(204.,348.,x);
  float scallop=neck-y+2.6*cos(51.*a);
  if(scallop<0.)discard;
  float laceEdge=1.-smoothstep(22.,26.,scallop);
  float binding=threadLine(scallop-24.,2.);
  float waist=abs(h-1093.-.09*min(x,125.));
  float stay=threadLine(abs(x-62.-.0014*pow(abs(h-1100.),2.))-3.,1.1);
  float centre=1.-smoothstep(7.,12.,x);
  float cup=threadLine(y-1180.-.0043*pow(abs(x-68.),2.),1.8)*step(x,144.);
  float seam=max(cup,stay)*smoothstep(1065.,1092.,h);
  float lace=max(laceEdge,centre*smoothstep(1092.,1124.,h));
  finishShift=mix(-.09,.14,max(lace,seam));
  if(waist<19.)finishShift=-.15;
  col*=.94+.08*cos(18.*a)+.13*floral;
  if(waist<19.)col=dyeNet*(.82+.32*floral);
  col=mix(col,dyeNet*(.77+1.45*floral),max(seam,lace));
  col+=dyePanel*(.56*floral*lace+.28*binding);
  gilt=.42*threadLine(mod(h,24.)-12.,2.5)*threadLine(x,3.)*step(1120.,h);
  relief+=.44*seam+.66*binding+.9*lace*floral+.22*threadLine(waist-17.,2.);
 `,sleeve:`
  float cuff=max(threadLine(h-237.,10.),threadLine(h-545.,7.));
  float frill=max(threadLine(h-253.,7.),threadLine(h-568.,8.));
  float flowers=texture2D(brocade,vec2(a*.795,h*.012)).a;
  finishShift=mix(-.105,.12,max(cuff,frill));
  col=mix(dyeMain,dyePanel,.19+.11*sin(11.*a+.018*h));
  col=mix(col,dyeNet*(.74+.78*flowers),max(cuff,frill));
  col+=dyePanel*.19*flowers;
  relief+=.49*cuff+.62*flowers*frill;
 `,knot:`
  col=dyeTrim*(.86+.21*cos(4.*a));
  gilt=.62*threadLine(abs(h)-.72,.11);
 `,ribbon:`
  col=dyeTrim*(.94+.21*cos(a*2.5));
  gilt=.55*threadLine(abs(a-2.88)-2.71,.065);
  relief=.4*cos(a*2.);
 `,boot:`
  float arch=abs(h-79.);
  float strap=threadLine(arch,7.);
  float instep=smoothstep(43.,49.,h)*smoothstep(-.38,.15,cos(a));
  col=mix(dyeBoot,dyeStocking+.026,instep*(1.-strap));
  if(h<20.)col=dyeBoot*.47;
  gilt=max(.35*threadLine(h-19.,.85),threadLine(length(vec2((a-1.1)*35.,h-79.))-7.,1.6));
  relief+=.44*strap;
 `,band:`
  col=dyeBoot;
  float buckle=max(abs(32.*(a-1.24)),abs(h-135.)*1.24);
  gilt=threadLine(buckle-9.,1.9);
  relief+=.68*gilt;
 `};function aa(t,e){return t!=="tier"?pd[t]:`
  float layer=${Number(e.at(-1)).toFixed(1)};
  float hem=(1.-h)*(347.-51.*layer);
  float opening=(abs(a)-.08-(.79+.18*(layer-3.))*h+.036*sin(12.*h))*164.;
  float border=(layer>=3.?min(hem,opening):hem)+2.9*cos(48.*a+h*5.);
  if(border<0.)discard;
  float lace=1.-smoothstep(11.,15.,border);
  finishShift=mix(-.13,.14,lace);
  float floral=texture2D(brocade,vec2(a*2.86,y*.014)).a;
  float welt=threadLine(border-14.,.93);
  float stitch=threadLine(border-17.,.66);
  col=mix(dyeMain,dyePanel,.23+.53*h);
  col*=.6+.37*h+.11*mod(layer,2.)+.17*cos(15.*a+layer*1.65+.69*h);
  col=mix(col,dyeNet*(.67+1.2*floral),lace);
  col+=dyePanel*(.39*welt+.23*stitch+.44*lace*floral);
  relief+=.53*welt+.17*stitch+.64*lace*floral;
 `}var md=`
 float opening=x-32.-.162*(1060.-h);
 float leaf=y-792.-1.29*x-5.*cos(a*47.);
 if(h<1060.&&opening<0.&&leaf<0.)discard;
 float line=h-1041.-.47*min(x,125.);
 float neckline=y-1301.+35.*exp(-x*.038);
 float damask=texture2D(brocade,vec2(a*1.91,y*.008)).a;
 float stay=abs(x-60.-.002*pow(abs(h-1120.),2.));
 float hem=threadLine(opening-5.,2.)*step(leaf,0.);
 float corset=step(0.,line)*(1.-smoothstep(1184.,1234.,h));
 float piping=max(threadLine(stay,2.1),threadLine(stay-6.,.9))*corset;
 float vines=threadLine(abs(x-31.)-9.*cos(.061*h),1.3)*corset;
 float accent=max(threadLine(line-4.,3.),threadLine(line-11.,1.));
 col*=.97+.13*damask+.044*cos(18.*a);
 float underCup=y-1181.-.004*pow(abs(x-65.),2.);
 float soutache=threadLine(underCup,2.)*step(x,142.);
 col=mix(col,dyePanel,.23*corset);
 relief+=.72*soutache;
 if(leaf>0.&&line<0.)col=mix(dyeTrim,dyeMain,.64*damask);
 float collar=y-1364.+min(x,152.)*.35;
 if(neckline>0.)col=mix(dyePanel,dyeMain,.44*damask+.16);
 if(collar>0.)col=mix(dyeMain,dyeTrim,.23+.23*cos(a*17.));
 float braid=threadLine(collar,2.)+.5*threadLine(collar-6.,.85);
 relief+=.52*braid;
 if(h>1372.)col=dyeTrim;
 gilt=max(braid,max(max(piping,vines),max(hem,accent)));
 gilt=max(gilt,max(soutache,threadLine(neckline,2.)));
 gilt=max(gilt,threadLine(h-1389.,2.2));
 gilt=max(gilt,damask*(.19+.47*corset));
 relief+=.66*piping+.4*accent+.38*damask;
`,gd=`
 float picot=3.*cos(a*53.);
 float cup=1304.-70.*exp(-x*.033)+picot-y;
 float lengthMM=h-1151.+25.*exp(-x*.04)+picot+4.*sin(24.*a);
 if(lengthMM<0.)discard;
 float motif=texture2D(brocade,vec2(a*1.91,y*.011)).a;
 float mesh=cos(167.*a+1.16*y)*cos(167.*a-1.16*y);
 float lining=smoothstep(-2.,1.,cup)*step(0.,lengthMM);
 float border=max(threadLine(cup,5.),threadLine(lengthMM,9.));
 border=max(border,threadLine(lengthMM-17.,1.3));
 float lace=clamp(.28+.69*motif+.07*mesh+.64*border,.1,1.);
 col=mix(dyePanel,dyeMain,.36+.64*motif);
 col*=.96+.41*motif+.11*cos(24.*a);
 col+=dyeTrim*(.055*motif+.072*border);
 relief+=.38*threadLine(abs(x-72.)-16.-.1*cup,1.25)*lining;
 diffuseColor.a=max(lining,lace);
 if(h>1370.)diffuseColor.a=max(.78,diffuseColor.a);

 float path=cup-9.;
 vec2 bud=vec2(mod(x+16.,37.)-18.5,path);
 float phi=atan(bud.y,bud.x+.0001);
 float spiral=length(bud)+2.9*sin(5.*phi+.19*length(bud));
 float rose=(1.-smoothstep(10.,12.,spiral))*step(x,158.);
 col=mix(col,dyeTrim*(.71+.32*cos(spiral*1.27+phi*2.)),rose);
 diffuseColor.a=max(diffuseColor.a,rose);
 gilt=.48*threadLine(h-1374.,1.);
 relief+=.38*motif+.52*rose+.38*border;
`;function la(t,e,o){let r=t==="Royal";switch(e){case"dress":return md;case"bodice":return gd;case"tier":return`
  float layer=${Number(o.at(-1)).toFixed(1)};
  float edge=(abs(a)-.42-.14*layer-.71*h+.072*cos(20.*h+layer))*165.;
  float scallop=min(edge,(1.-h)*(805.-223.*layer))+3.*cos(47.*a);
  if(scallop<0.)discard;
  float lace=texture2D(brocade,vec2(a*2.23,y*.009)).a;
  float binding=1.-smoothstep(24.,34.,scallop);
  col=mix(dyeMain,dyePanel,.14+.14*layer+.08*cos(16.*a+h));
  col=mix(col,dyeTrim,binding);
  gilt=max(threadLine(scallop-4.,1.5),threadLine(scallop-29.,2.));
  gilt=max(gilt,lace*(.13+.64*binding));
  relief+=.36*lace+.5*binding;
 `;case"mantle":return`
  float damask=texture2D(brocade,vec2(a*.8,h*1.8)).a;
  col=mix(dyePanel,dyeMain,h*.75+.21*damask);
  gilt=max(.3*damask,threadLine(abs(137.*h-125.)-5.,1.7));
  relief=.33*damask;
 `;case"sleeve":return`
  float embroidery=texture2D(brocade,vec2(a*.795,h*.011)).a;
  float cuff=threadLine(h-547.,11.);
  relief=.52*embroidery+.43*cuff;
 `+(r?`
  col=mix(dyeTrim,dyeMain,embroidery);
  gilt=max(.34*embroidery,threadLine(abs(h-547.)-10.,1.5));
 `:`
  col=dyeMain*(.8+.27*embroidery);
  diffuseColor.a=min(.99,.24+.73*embroidery+.61*cuff);
  col+=dyeTrim*.24*embroidery*step(.43,cos(a*4.+h*.04));
 `);case"crown":return`
  float rim=abs(h-.49);
  float cutout=sin(a*24.)*.21;
  if(rim<.23&&abs(cutout)>.16)discard;
  gilt=.9;
  relief=.7*cos(24.*a);
 `;case"gem":return"col=dyeDetail*(.97+.35*cos(6.*a));gilt=.21;";case"pump":return`
  float toe=42.*(h-.89+.33*cos(a));
  col=mix(dyeBoot,dyePanel,smoothstep(0.,2.,toe)*smoothstep(.04,.11,abs(a)));
  gilt=.68*threadLine(toe,1.2);
  relief=.24*threadLine(toe,1.9);
 `;case"band":return"col=dyeBoot;gilt=max(threadLine(abs(h-138.)-5.,1.),1.-smoothstep(.15,.21,abs(a)));";case"heel":case"sole":return"col=dyeBoot*.68;gilt=.7*threadLine(h-6.,1.2);";default:throw Error(o)}}import*as bi from"../island/three.module.min.js";var no=[["Kimono","\u591C\u6A31\u6D74\u8863","211e30 9a2339 c43542 cba375 bb824c 3c2421"],["Bunny","\u5154\u8033\u536B\u8863","fae8c8 f3acb7 fff8ed cf974b f98824 eba5aa"],["Scholar","\u661F\u56FE\u5B66\u8005\u888D","134055 493128 28647c d8b575 48d2eb 38282a"],["Lace","\u6697\u82B1\u540A\u5E26\u5957\u88C5","221b29 15121d 53394e b29574 96455b 211b23"],["Resort","\u6D77\u98CE\u5EA6\u5047\u886B","81cdb7 fff8ed c7f3de e2be80 d09f65 a26a41"],["Sun","\u5411\u65E5\u8475\u957F\u88D9","fff4dd efaa26 ffe7a9 e8c17c 88532c a66b3d"],["Winter","\u51AC\u9752\u683C\u88D9","ecd6b9 992038 1b4239 c69655 1b1b31 55342d"],["Royal","\u938F\u91D1\u738B\u51A0\u793C\u670D","fff2d8 dcc399 fff8eb d8a249 72c5ca c59252"],["Rose","\u7EEF\u7EA2\u8537\u8587\u857E\u4E1D","191423 140f19 b31b39 d2a574 e73245 18121d"],["Onyx","\u9ED1\u9E22\u5C3E\u5C42\u53E0\u88D9","292034 382646 a472d0 bca3cd d3a3ff 201a26 21172b 633f80 191422"],["Azure","\u9752\u74F7\u6E38\u9F99","f5f4ff 364aa8 24328a f2d8a4 4854cc 253584"]],da=["88364b 561e36 ec91a5 f6c881 ca6e72 421e31","294973 142644 98b8e9 b8d5fb 558dae 222337","216155 163531 7acfbe ebc576 49ada8 253937","f2d8cf b15c72 f5adc4 e7ae67 703847 824754","272332 130f20 75537d d4b18a c088af 1f1826"],ua=no.map(([t,e,o])=>[e,t[0].toLowerCase()+t.slice(1)+"Set",[o,...da].map(r=>"#"+r.split(" ")[0])]),Dr=no.map(([t,,e],o)=>["\u4E3B\u9762\u6599",["\u8170\u5E26","\u767E\u8936\u88D9","\u76AE\u9769","\u5185\u886C","\u6CF3\u88C5","\u82B1\u74E3","\u683C\u88D9","\u62AB\u80A9","\u5185\u886C\u4E0E\u889C\u5E26",null,"\u66F3\u5C3E"][o],["\u9886\u7F18","\u62BD\u7EF3","\u62AB\u80A9","\u82B1\u8FB9","\u6EDA\u8FB9","\u5E3D\u5E26","\u56F4\u5DFE","\u82B1\u8FB9","\u8537\u8587",null,"\u7ACB\u9886\u4E0E\u6EDA\u8FB9"][o],"\u91D1\u5C5E",["\u523A\u7EE3","\u523A\u7EE3","\u5B9D\u77F3","\u523A\u7EE3","\u8349\u5E3D","\u82B1\u82AF","\u683C\u7EB9","\u5B9D\u77F3","\u6676\u77F3",null,"\u9E22\u5C3E\u523A\u7EE3"][o],"\u978B\u5C65"].map((r,i)=>[r,i?"#"+e.split(" ")[i]:void 0])),Fr=no.map(()=>[null,...da.map(t=>t.slice(7))]),Br=no.findIndex(([t])=>t==="Onyx");Dr[Br]=["\u4E3B\u7F0E\u9762","\u8377\u53F6\u8FB9","\u8774\u8776\u7ED3","\u91D1\u5C5E\u6263","\u6676\u77F3","\u739B\u4E3D\u73CD\u978B","\u523A\u7EE3\u857E\u4E1D","\u889C\u53E3\u7F0E\u5E26","\u82B1\u7EB9\u957F\u889C"].map((t,e)=>[t,e?"#"+no[Br][2].split(" ")[e]:void 0]);Fr[Br]=[null,"451728 d95373 ebb477 fa8096 27151c 37101d 90254c 291422","162849 78acda c0d9fd 98e2ff 171b2d 102139 37578c 11203a","102e2e 60bfab e3bd76 8bfaca 142625 0b2724 266559 172822","cda1b7 9f476a d4aa68 ea8e9f 81495c e9c9d3 ab7089 906a7d","15131c 676172 c0bfcc e8e2f3 14121a 0c0b10 292730 120f18"];var ca,fa=`
 float yarn=sin(96.*a+1.9*sin(y*.24));
 float twist=cos(28.*a+1.45*cos(y*.093));
 float rib=smoothstep(.25,.76,twist);
 relief+=.64*rib+.22*yarn;
 col*=.94+.11*rimLight+.075*rib+.055*yarn;
`,ha=`
 vec2 cell=vec2(a*16./6.283185,y/83.);
 cell.x+=.5*floor(cell.y);
 vec2 pet=fract(cell)-.5;
 float phase=atan(pet.y,pet.x+.00001)+floor(cell.x)*.56;
 float radius=length(pet)*(.96+.28*cos(floor(cell.x)+floor(cell.y)*5.));
 float petalFold=cos(15.*phase+radius*2.);
 float flower=1.-smoothstep(.20,.24,radius-.065*petalFold);
 float stalk=abs(pet.x+.075*sin(8.*pet.y));
 float blade=length(vec2((abs(pet.x)-.13)*.49,pet.y+.28-.45*abs(pet.x)));
 float sprig=max((1.-smoothstep(.011,.031,stalk))*smoothstep(-.45,-.39,pet.y)*(1.-step(0.,pet.y)),1.-smoothstep(.052,.073,blade));
 col=mix(col,mix(dyeDetail,dyePanel,.43)*vec3(.55,.95,.66),.81*sprig);
 col=mix(col,dyePanel*(1.04+.18*cos(13.*phase)),flower*.84);
 col=mix(col,dyeDetail,1.-smoothstep(.074,.093,radius));
 relief+=.34*flower+.14*sprig;
 col*=1.+flower*.16*petalFold;
 gilt=.65*threadLine((radius-.093)*72.,.85);
`,yd={Kimono:`
  float opening=h>1096.?min(104.,max(0.,(h-1149.)*.44)):max(0.,(1045.-h)*.21);
  float edge=h>=1096.?x-opening:abs(a*125.-max(0.,1045.-h)*.23)-opening*.73;
  if(edge<0.)discard;
  float petals=texture2D(brocade,vec2(1.59*a,y*.007)).a;
  col+=dyeDetail*petals*.073;
  col=mix(col,dyeTrim,1.-smoothstep(12.,15.,edge));
  gilt=.62*threadLine(edge-15.,1.2);
  if(h<1060.)col*=.97+.03*petals;
  if(h<880.)col+=dyeDetail*.067*petals;
  gilt=max(gilt,threadLine(h-710.,1.2));
  if(abs(h-1104.)<45.){
   col=dyePanel*(.8+.16*cos(h*.26+a*4.));
   relief+=.68*cos(h*.26+a*4.);
   gilt=.63*threadLine(abs(h-1104.)-39.,1.);
  }
 `,Scholar:`
  if(h>1283.+min(80.,x)*.5)col=dyeTrim*.65;
  if(h<1030.)col+=dyeTrim*.19*texture2D(brocade,vec2(a*2.23,y*.006)).a;
  float seam=x-96.*smoothstep(1042.,825.,h);
  float tab=abs(a)*118.-max(0.,45.-.28*max(0.,790.-h));
  if(h<1033.&&seam<0.&&tab>0.&&h<868.+.26*x)discard;
  if(h<1033.&&seam<0.&&tab>0.)col=mix(dyeTrim,dyeMain,.19+.14*cos(32.*a));
  float braid=abs(seam-16.);
  float lattice=abs(mod(y,52.)-26.)+braid;
  float star=threadLine(lattice-16.,1.3);
  col*=.92+.11*cos(18.*a);
  if(seam<34.&&seam>0.)col=dyeTrim*.69;
  if(h<1020.&&tab<0.){
   float spine=threadLine(x,2.1)+.4*threadLine(x-5.,.75);
   float atlas=texture2D(brocade,vec2(a*1.59,y*.006)).a;
   col=mix(dyeMain,dyeTrim,.54+.23*atlas)*(.73+.21*cos(a*13.));
   relief+=.28*atlas+.33*spine;
  }
  gilt=max(star,threadLine(braid-14.,1.2));
  if(h<965.){
   float link=abs(mod(y,72.)-36.)+x*1.16;
   float compass=threadLine(link-21.,1.24)*step(tab,0.);
   gilt=max(gilt,max(compass,threadLine(tab+4.,1.6)));
   if(link<7.&&tab<0.)col=dyeDetail;
  }
  if(abs(h-1090.+a*4.)<52.){
   col=dyePanel*(.84+.14*sin(h*.119+a*4.));
   gilt=max(threadLine(abs(h-1090.+a*4.)-47.,2.),threadLine(abs(h-1090.+a*4.)-41.,.8));
  }
  if(h>1160.){
   float sigil=abs(h-1250.)+x*1.44;
   gilt=max(threadLine(sigil-36.,2.),threadLine(sigil-46.,1.));
   if(sigil<19.)col=dyeDetail;
   float chain=abs(h-1286.-.30*x);
   gilt=max(gilt,threadLine(chain,1.4)+.55*threadLine(chain-7.,.92));
  }
 `,Resort:`
  float edge=x-126.+44.*smoothstep(1184.,1360.,h);
  if(edge<0.)discard;
  float border=1.-smoothstep(10.,13.,edge);
  col=mix(col,dyeTrim,border);
  diffuseColor.a=.58+.36*border+.08*cos(a*42.);
  relief+=.38*border;
 `,Lace:`
  float rim=1295.-54.*exp(-x*.04)-h+2.8*cos(54.*a);
  float hem=y-927.+22.*cos(a*4.)+4.*cos(a*48.);
  if(min(rim,hem)<0.)discard;
  float flower=texture2D(brocade,vec2(a*1.59,y*.009)).a;
  float edge=max(threadLine(min(rim,hem)-6.,6.),threadLine(x-53.-.001*pow(abs(h-1100.),2.),2.5));
  float lined=smoothstep(1171.,1185.,h);
  col=mix(dyePanel,dyeMain,lined)+dyeTrim*(.32*flower+.18*edge)+dyeDetail*.13*flower;
  diffuseColor.a=min(1.,.28+.77*flower+.67*lined+.71*edge);
  relief+=.44*flower+.62*edge;
 `,Sun:ha+`
  float tape=threadLine(h-1132.,13.);
  col=mix(col,dyeTrim,tape);
  relief+=.48*tape;
 `,Bunny:`
  if(h<1028.+6.*sin(4.*a)){
   col=dyePanel*(.91+.13*cos(a*24.));
   relief+=.35*cos(a*24.);
   col+=dyeTrim*.32*threadLine(h-707.,2.);
  }else{
   float pocket=abs(h-1101.)+max(0.,x-53.)*.92;
   relief+=.65*threadLine(pocket-43.,2.);
   col*=1.-.15*threadLine(pocket-44.,2.4);
   if(h<1060.)col*=.93+.072*cos(123.*a);
   vec2 carrot=mat2(.89,-.45,.45,.89)*vec2(a*132.+75.,h-1226.);
   if(abs(carrot.x)<12.+carrot.y*.32&&abs(carrot.y)<26.)col=dyeDetail;
   if(length(vec2(carrot.x-.4*carrot.y+10.,carrot.y-32.))<10.)col=vec3(.09,.32,.04);
  }
 `,Winter:`
  if(h<1031.+6.*sin(3.*a)){
   float plaid=abs(mod(a*135.,53.)-26.5);
   float weft=abs(mod(y,54.)-27.);
   col=mix(dyePanel,dyeDetail,.52*(step(plaid,11.)+step(weft,9.))*.94);
   col+=dyeMetal*.21*max(threadLine(plaid-15.,.92),threadLine(weft-14.,.92));
   col*=.89+.12*cos(a*24.);
  }else{`+fa+`
    if(h<1060.)col*=.89+.115*cos(110.*a);
  }
 `};function bd(t,e,o){if(t==="Azure")return sa(e);if(t==="Onyx")return aa(e,o);if(t==="Royal"||t==="Rose")return la(t,e,o);switch(e){case"dress":return yd[t];case"boot":return t==="Bunny"?`
    col=dyeBoot;
    if(h>77.)col=mix(dyeTrim,dyeBoot,.16);
    col*=.88+.09*cos(44.*a);
    relief=.39*cos(44.*a);
    if(h<13.)col*=.55;`:`
  col=dyeBoot;
  if(h<13.)col*=.44;
  float laceX=abs(mod(h,27.)-13.5);
  float tie=threadLine(abs(a)*38.-laceX*1.45,1.65)*step(61.,h);
  col=mix(col,dyeTrim,tie*.82);
  gilt=threadLine(length(vec2(abs(a)*38.-20.,laceX-13.5))-2.,1.)*step(64.,h);
  float tab=threadLine(abs(a)-.61,.056)*smoothstep(58.,89.,h);
  float beltMM=abs(h-119.);
  float edgeBoot=threadLine(h-19.,1.6);
  col=mix(col,dyePanel,.56*max(tab,threadLine(beltMM,7.)));
  gilt=max(gilt,max(edgeBoot,threadLine(length(vec2((a-1.25)*39.,h-119.))-6.,1.6)));
  relief+=.62*tie+.44*tab+.5*edgeBoot;
 `;case"band":return`
  float clasp=length(vec2((a-1.31)*36.,h-111.5));
  col=mix(dyeBoot,dyeTrim,.23);
  gilt=max(threadLine(abs(h-111.5)-5.,.86),threadLine(clasp-5.6,1.8));
  relief=.42*gilt;`;case"sole":return"col=dyeBoot*(.52+.36*step(8.,h));gilt=.52*threadLine(h-10.,.93);";case"sandal":return"col=dyeBoot;gilt=threadLine(abs(h)-11.,1.15);";case"hat":return`
  col=`+(t==="Sun"?"dyeMetal":"dyeDetail")+`;
  float straw=cos(1.28*(h+cutV.z)+.72*cos(125.*a));
  col*=.95+.085*straw;
  relief+=.23*straw;
  if(h<1594.&&cutV.z<140.)col=dyeTrim;
  gilt=.67*threadLine(h-1590.,1.2);
 `;case"hood":return"float edge=h-1514.-58.*cos(a);if(abs(a)<1.28&&edge<0.)discard;if((abs(edge)<13.&&abs(a)<1.28)||(abs(abs(a)-1.28)<.09&&edge<0.))col=dyeTrim;";case"ear":return"col=mix(dyeMain,dyePanel,smoothstep(.54,.72,cos(a))*smoothstep(.06,.22,h)*(1.-smoothstep(.88,.97,h)));";case"cord":return"col=dyeTrim;gilt=step(.94,h);";case"cowl":case"scarf":return"col=dyeTrim*(.9+.1*cos(68.*a));relief=.38*cos(68.*a);"+(e==="scarf"?"gilt=.45*threadLine(361.*abs(h-.88)-4.,.8);if(h>.94&&cos(a*42.)<-.2)discard;":"");case"strap":return"col=dyeMain;relief=.35;";case"sleeve":return t==="Sun"?ha+"if(h>255.)col=dyeTrim;":t==="Winter"?fa+"if(h>545.)col=mix(col,dyeTrim,.66);":t==="Bunny"?"if(h>546.)col=mix(dyeMain,dyePanel,.48)*(.95+.09*cos(48.*a));":t==="Resort"?"float net=texture2D(brocade,vec2(a*.955,h*.009)).a; diffuseColor.a=.43+.31*net; relief=.33*net;if(h>538.)col=dyeTrim;":`float embroidery=texture2D(brocade,vec2(a*.79,h*.009)).a;
   col+=dyeMetal*.075*embroidery;
   gilt=threadLine(abs(h-528.)-13.,1.6);
   if(h>544.)col=dyeTrim;`}throw Error(e)}function pa(t){let[e,o]=t.split(" "),r=e==="Rose"&&["bodice","sleeve"].includes(o)||o==="dress"&&["Lace","Resort"].includes(e)||o==="sleeve"&&e==="Resort",i=e==="Resort"&&r?"mesh":e==="Scholar"&&o==="dress"?"twill":["pump","band","heel","boot","sandal","sole"].includes(o)?"leather":["Winter","Bunny"].includes(e)?"wool":["Lace","Kimono","Royal","Rose","Onyx","Azure"].includes(e)?"satin":"cotton",n=new bi.MeshStandardMaterial({side:bi.DoubleSide,transparent:r,roughness:e==="Onyx"&&i==="satin"&&o!=="ribbon"?.64:{leather:.38,wool:.92,satin:.51,cotton:.76,mesh:.69,twill:.65}[i]});return n.customProgramCacheKey=()=>t,n.onBeforeCompile=s=>{e==="Azure"&&(s.uniforms.irisInk={value:na()},s.fragmentShader=`uniform sampler2D irisInk;
`+s.fragmentShader),ca??=vo(),s.uniforms.brocade={value:ca};let l=`varying vec4 cutV;
`;s.vertexShader=l+`attribute vec3 weave;
`+s.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   cutV=vec4(sin(weave.x),cos(weave.x),weave.z,weave.y);`),s.fragmentShader=l+`uniform sampler2D brocade;
`+s.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float a=atan(cutV.x,cutV.y),h=cutV.w,x=abs(a)*125.,y=fibreRest.y*1000.;
   float rimLight=.5+.5*cos(a*8.);
   vec3 col=dyeMain;
   float gilt=0.,finishShift=0.;
   ${bd(e,o,t)}
   { ${oa(e,o)} }
   gilt=clamp(gilt,0.,1.);
   diffuseColor.rgb=mix(col,dyeMetal,gilt);`);let a=e==="Onyx"||e==="Azure";Ke(s,i,"gilt",a&&o==="dress"?"waist":""),a&&(s.fragmentShader=s.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
 roughnessFactor+=finishShift;`))},n}import*as xi from"../island/three.module.min.js";var ma,zr={dress:`
  float x=abs(a)*125.;
  float front=1.-smoothstep(121.,178.,x);
  float bust=1183.+.0047*pow(abs(x-64.),2.);
  float neck=1294.-67.*exp(-x*.038);
  float notches=neck-h+1.8*cos(a*48.);
  float bodice=1043.+.34*min(x,91.)+3.*cos(29.*a);
  float peplum=h-bodice;
  float stay=abs(x-54.-.0012*pow(abs(h-1100.),2.));
  float binding=threadLine(stay,2.3);
  float cinch=smoothstep(-1.,2.,peplum)*(1.-smoothstep(bust-2.,bust+1.,h));
  float facingV=threadLine(peplum-5.,3.);
  float cup=threadLine(h-bust,2.3)*front;
  float scallop=1.-smoothstep(14.,17.,notches);
  float jacquard=texture2D(vLace,vec2(a*8./6.283185,fibreRest.y*10.)).a;
  float boning=max(binding,threadLine(stay-5.,.85))*cinch;
  float knot=abs(mod(h-1045.,22.)-11.);
  float lacing=threadLine(x-knot*1.52,1.55)*cinch;
  float eyelet=threadLine(length(vec2(x-16.,knot-11.))-2.3,.88)*cinch;
  float panelEdge=max(scallop,max(cup,facingV));
  diffuseColor.rgb=mix(dyeMain,dyePanel,cinch);
  diffuseColor.rgb*=.92+.14*cos(a*18.)+.15*jacquard;
  diffuseColor.rgb=mix(diffuseColor.rgb,dyeBelt,max(boning,panelEdge));
  diffuseColor.rgb=mix(diffuseColor.rgb,dyeTrim,lacing);
  diffuseColor.rgb+=dyeTrim*jacquard*.54*max(scallop,cinch);
  float piping=threadLine(stay-10.,1.35)*front*(1.-cinch)*step(bust,h);
  diffuseColor.rgb+=dyeTrim*(.35*piping+.17*jacquard*front);
  relief+=piping*.65;
  metal=max(eyelet,.4*threadLine(notches-4.,.94));
  relief+=.88*boning+.5*panelEdge+.32*jacquard+.58*lacing;
  if(notches<0.)discard;
  if(peplum<0.){
   float fall=smoothstep(.24,.66,abs(a));
   float drape=fibreRest.y*1000.-966.+258.*smoothstep(.03,.78,abs(a))+4.*cos(a*48.);
   if(drape<0.&&abs(a)<.78)discard;
   float hem=threadLine(drape-6.,5.);
   float slit=threadLine(x-27.-.22*(1040.-h),2.);
   diffuseColor.rgb=mix(dyeBelt,dyePanel,fall);
   diffuseColor.rgb+=.3*dyeTrim*jacquard;
   diffuseColor.a=max(fall,.22+.39*jacquard+.22*hem+.5*slit);
  }
 `,tier:`
  float layer=VIOLET_LAYER;
  float edge=(1.-h)*(267.-42.*layer);
  float opening=(abs(a)-(.34+.16*h+.088*layer+.03*cos(h*16.)))*155.;
  float border=min(edge,opening)+2.3*cos(a*63.+h*9.);
  float trim=1.-smoothstep(13.,17.,border);
  float rosette=texture2D(vLace,vec2(12.*a/6.283185,h*2.4)).a;
  float welt=threadLine(border-15.,1.1);
  if(border<0.)discard;
  diffuseColor.rgb=mix(dyePanel,dyeMain,.52+.37*h);
  diffuseColor.rgb*=.9+.29*cos(18.*a+layer*1.8+.8*h)+.18*h;
  diffuseColor.rgb=mix(diffuseColor.rgb,dyeBelt,trim);
  diffuseColor.rgb+=dyeTrim*(.66*welt+.48*trim*rosette);
  diffuseColor.a=mix(.96,.35+.62*rosette,trim);
  relief+=.49*trim*rosette+.36*welt+.14*cos(36.*a);
 `,sleeve:`
  float cuff=abs(h-271.);
  float rim=abs(h-550.+3.*sin(17.*a));
  float fold=max(threadLine(cuff,6.),threadLine(rim,11.));
  float bloom=texture2D(vLace,vec2(a*4./6.283185,h*.011)).a;
  float lace=max(fold,threadLine(h-296.,7.));
  diffuseColor.rgb=mix(dyeNet,dyeBelt,lace)+dyeTrim*.23*bloom;
  diffuseColor.a=min(.99,.43+.27*bloom+.52*lace+.06*sin(11.*a));
  relief+=.24*bloom+.57*fold;
 `,cap:`
  float bloom=texture2D(vLace,vec2(a*5./6.283185,h*.62)).a;
  diffuseColor.rgb=mix(dyePanel,dyeBelt,smoothstep(.69,.85,h))+.35*dyeTrim*bloom;
  diffuseColor.a=.54+.42*bloom;
  relief+=.3*bloom;
 `,collar:`
  float t=h-1376.+11.*cos(4.*a);
  float bloom=texture2D(vLace,vec2(a*6./6.283185,h*.013)).a;
  float border=t+4.*cos(a*32.);
  if(h>1406.+3.5*cos(a*28.))discard;
  float openV=(abs(a)-.51-.004*(1380.-h))*116.;
  if(border<0.&&openV<0.)discard;
  float edging=max(threadLine(border,6.),threadLine(openV,8.));
  diffuseColor.rgb=dyeBelt+dyeTrim*(.24+.22*edging)*bloom;
  diffuseColor.a=min(.98,.34+.43*bloom+.46*step(0.,border)+.29*edging);
  relief+=.38*bloom;
 `,bow:`
  diffuseColor.rgb=dyeTrim*(.87+.18*cos(a*4.));
  metal=1.-smoothstep(.04,.11,h);
 `,pump:`
  float vamp=h-.94+.36*cos(a)+.16*abs(sin(a));
  float piping=threadLine(vamp,.035);
  diffuseColor.rgb=mix(dyeBoot,dyeStocking*.81,smoothstep(-.02,.02,vamp)*smoothstep(.06,.09,abs(a)));
  metal=.012+.63*piping;
  metal=max(metal,threadLine(length(vec2(a,(h-1.68)*1.7))-.111,.027));
 `,shoe:`
  diffuseColor.rgb=dyeBoot;
  metal=.012;
 `};function ga(t){let e=t.split(" ")[1],o=!zr[e]||e==="pump",r=["dress","tier","collar","sleeve","cap"].includes(e),i=new xi.MeshStandardMaterial({side:xi.DoubleSide,transparent:r,depthWrite:!r||e==="dress",roughness:o?.27:e==="dress"?.47:.39});return i.customProgramCacheKey=()=>t,i.onBeforeCompile=n=>{ma??=vo(),n.uniforms.vLace={value:ma};let s=`varying vec3 violetPattern;
`;n.vertexShader=s+`attribute vec3 weave;
`+n.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   violetPattern=vec3(sin(weave.x),cos(weave.x),weave.y);`);let l=(zr[e]||zr.shoe).replace("VIOLET_LAYER",e==="tier"?Number(t.at(-1)).toFixed(1):"0.");n.fragmentShader=s+`uniform sampler2D vLace;
`+n.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float a=atan(violetPattern.x,violetPattern.y),h=violetPattern.z;
   float metal=0.;
   ${l}
   diffuseColor.rgb=mix(diffuseColor.rgb,dyeMetal,metal);`),Ke(n,o?"leather":"satin","metal")},i}import*as ft from"../island/three.module.min.js";var xd={dress:`
  float x=abs(theta)*125.;
  float waist=1064.-.51*max(0.,89.-x);
  float corset=smoothstep(waist-1.,waist+2.,h)*(1.-smoothstep(1184.,1191.,h));
  float cup=1180.+.007*pow(abs(x-62.),2.);
  float neckline=1293.-46.*exp(-x*.049);
  float arc=abs(h-cup);
  float stay=abs(x-48.-.0016*pow(abs(h-1107.),2.));
  float keyhole=abs(h-1174.)*.55+x-23.;
  float vline=abs(h-847.-1.48*min(141.,x));
  float front=1.-smoothstep(118.,148.,x);
  metal=max(threadLine(h-neckline,3.9),threadLine(arc,2.3)*front);
  metal=max(metal,threadLine(stay,2.1)*smoothstep(874.,1012.,h)*(1.-smoothstep(1184.,1190.,h)));
  metal=max(metal,threadLine(vline,2.8)*front);
  metal=max(metal,threadLine(keyhole,2.5));
  metal=max(metal,threadLine(abs(h-waist),1.15));
  metal=max(metal,.57*threadLine(stay-4.,.7)*corset);
  metal=max(metal,.6*threadLine(h-neckline+6.,.85));
  if(keyhole<-.6||h>neckline+4.)discard;
  float veilWeight=(1.-smoothstep(768.,857.,h))*smoothstep(.26,1.38,abs(theta));
  diffuseColor.rgb=mix(mix(dyeMain,dyePanel,.79*corset),dyeTrim,veilWeight*.73);
  diffuseColor.a=1.-.68*veilWeight;
  relief+=.46*metal;
  shine=.94;
 `,tier:`
  float fold=.5+.5*sin(11.*theta+1.9*h);
  float hem=(1.-h)*320.;
  float boundary=.40+h*.78+.12*sin(4.*h);
  float sideEdge=(abs(theta)-boundary)*196.;
  metal=max(threadLine(hem-2.,1.7),threadLine(sideEdge-2.,1.68));
  metal=max(metal,.43*threadLine(hem-7.,.75));
  float depth=smoothstep(.0,.91,h);
  diffuseColor.rgb=mix(dyeMain,dyeTrim,.22+.57*depth+.18*fold);
  diffuseColor.a=clamp(.31+.21*fold+.18*glance+.46*metal,.24,.94);
  if(sideEdge<0.)discard;
  shine=.62;
 `,veil:`
  float edge=min(h,1.-h)*204.;
  float band=1.-smoothstep(.048,.055,h);
  metal=max(threadLine(edge-2.,1.6),threadLine(edge-7.,.7));
  diffuseColor.rgb=mix(dyeNet,dyeMain,.57*(1.-h));
  metal=max(metal,.78*band);
  diffuseColor.a=min(1.,.24+.21*glance+.52*metal+band);
  shine=.43;
 `,strap:`
  metal=.69+.31*cos(2.*theta);
  diffuseColor.rgb=dyeMain;
 `,boot:`
  float zip=abs(theta)*38.;
  float sole=1.-smoothstep(9.,14.,h);
  float binding=threadLine(h-221.,3.);
  float edge=threadLine(zip-4.,1.)*smoothstep(28.,61.,h);
  float teeth=threadLine(zip,2.5)*smoothstep(28.,61.,h);
  diffuseColor.rgb=dyeBoot*(.89-.69*sole-.53*teeth);
  float band=threadLine(h-184.+11.*sin(theta),7.);
  float clasp=threadLine(max(abs(zip-16.)-6.,abs(h-184.+11.*sin(theta))-7.),1.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,dyePanel,.63*band);
  metal=.43+.38*binding+.15*edge+.45*clasp;
  relief+=1.5*band+clasp;
  relief+=.58*binding+.4*edge+.43*teeth*cos(h*1.65);
 `,pin:`
  metal=.88+.12*sin(8.*theta);
  diffuseColor.rgb=dyeDetail;
  shine=1.;
 `};function ya(t){let e=t.split(" ")[1],o=e==="tier"||e==="veil",r=new ft.MeshStandardMaterial({side:ft.DoubleSide,roughness:e==="boot"?.33:o?.57:.38,transparent:o||e==="dress",depthWrite:!o});return r.customProgramCacheKey=()=>t,r.onBeforeCompile=i=>{let n=`varying vec3 starPattern;
`;i.vertexShader=n+`attribute vec3 weave;
`+i.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   starPattern=vec3(sin(weave.x),cos(weave.x),weave.y);`),i.fragmentShader=n+`
   float stardust(vec2 uv){
    vec2 tile=floor(uv);
    vec2 p=fract(uv)-.5;
    float seed=fibreHash(vec3(tile,8.));
    p-=.55*vec2(seed-.5,fibreHash(vec3(tile,4.))-.5);
    float px=clamp(length(fwidth(uv)),.008,.58);
    float radius=.024+.064*pow(seed,5.);
    float glow=1.-smoothstep(max(0.,radius-px*.46),radius+.57*px,length(p));
    return glow*min(1.,2.*radius/px);
   }
  `+i.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float theta=atan(starPattern.x,starPattern.y);
   float h=starPattern.z;
   float glance=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
   float metal=0.,shine=0.;
   ${xd[e]}
   vec2 galaxy=vec2(theta*22.91831,h*${e==="dress"?".14":"56."});
   ${e==="tier"||e==="dress"?"galaxy.y=fibreRest.y*145.;":""}
   float dust=stardust(galaxy)+.64*stardust(galaxy*2.+.38);
   float cluster=fibreNoise(fibreRest*vec3(21.,32.,25.));
   dust*=.93+1.3*cluster;
   diffuseColor.rgb*=1.+shine*cluster*.38;
   dust+=1.84*stardust(galaxy*.375+vec2(.4,.16));
   vec2 crossCell=fract(galaxy*.125+.31)-.5;
   float glimmer=exp(-length(crossCell*vec2(89.,15.)))+exp(-length(crossCell*vec2(15.,89.)));
   dust+=2.5*glimmer*smoothstep(-.1,.38,cluster);
   float flare=dust*shine;
   diffuseColor.rgb=mix(diffuseColor.rgb,dyeMetal,clamp(metal,0.,1.));
   diffuseColor.rgb+=dyeBelt*.47*flare;
   diffuseColor.a=max(diffuseColor.a,min(1.,flare));
   relief+=.34*metal+.13*flare;`).replace("#include <opaque_fragment>",`
    outgoingLight+=dyeBelt*flare*(.24+.92*pow(abs(sin(theta*17.+h*.067+glance*4.)),5.));
    outgoingLight+=dyeMetal*.16*metal;
    #include <opaque_fragment>`),Ke(i,e==="boot"?"leather":"satin","metal")},r}function ba(t){let{position:e,weave:o,skinIndex:r}=t.geometry.attributes,i=e.clone(),n=new Float32Array(e.count),s=r.getX(0),l=t.skeleton,a=new ft.Matrix4,c=new ft.Matrix3,d=()=>new ft.Vector3,u=d(),f=d(),h=d(),g=d(),p=d(),m=d(),b=!0;for(let M=0;M<e.count;M++)n[M]=o.getY(M)**2*(.18+.82*ft.MathUtils.smoothstep(-Math.cos(o.getX(M)),-.3,.96));return{fit(){i.copyArray(e.array),b=!0},update(M,v){if(!t.visible){b=!0;return}if(!(!b&&!v&&!M)){if(a.multiplyMatrices(l.bones[s].matrixWorld,l.boneInverses[s]).multiply(t.bindMatrix),c.setFromMatrix4(a).invert(),g.fromBufferAttribute(i,e.count-40).applyMatrix4(a),v||b||M>.18)u.set(0,-.066,0),f.setScalar(0);else{p.subVectors(h,g).multiplyScalar(.03/Math.max(M,.001)).clampLength(0,.046),p.y-=.066;let x=Math.ceil(M*100),y=M/x;for(let w=0;w<x;w++)f.addScaledVector(p,155*y).addScaledVector(u,-155*y).multiplyScalar(Math.exp(-15*y)),u.addScaledVector(f,y)}b=!1,h.copy(g),m.copy(u).applyMatrix3(c);for(let x=0;x<e.count;x++){let y=n[x];e.setXYZ(x,i.getX(x)+y*m.x,i.getY(x)+y*m.y,i.getZ(x)+y*m.z)}e.needsUpdate=!0,t.geometry.computeVertexNormals()}}}}import*as va from"../island/three.module.min.js";var Ma=[[["\u9488\u7EC7\u4E3B\u4F53"],["\u9886\u8FB9\u8896\u53E3","#593543"],["\u8774\u8776\u7ED3","#64334a"],["\u80F8\u9488\u9576\u8FB9","#eabd79"],["\u5B9D\u77F3","#bf384e"]],[["\u88E4\u8EAB"],["\u4FA7\u7247","#dbbfa6"],["\u7F1D\u7EBF","#b27656"],["\u94C6\u9489","#d59a5f"]],[["\u68C9\u5E03"],["\u8170\u5C01","#982443"],["\u7F0E\u5E26","#c72a47"],["\u91D1\u5C5E","#f1bd71"],["\u540A\u5E26\u82B1\u8FB9","#fa9a9d"]],[["\u88D9\u8EAB"],["\u675F\u8170","#135961"],["\u8584\u7EB1","#91ebdb"],["\u91D1\u7EBF","#ffd487"],["\u5B9D\u77F3","#0c8395"],["\u77ED\u9774","#f6efe0"]],[["\u5939\u514B"],["\u62FC\u7247","#ede4d5"],["\u9970\u6761","#ff641f"],["\u91D1\u5C5E","#ebb96b"],["\u77ED\u88E4","#252330"],["\u77ED\u9774","#252330"],["\u7F51\u7EB1","#282333"],["\u8170\u5E26","#302633"],["\u957F\u889C","#302538"]],[["\u661F\u591C\u7F0E\u9762"],["\u675F\u8170","#101835"],["\u66F3\u5C3E\u8F7B\u7EB1","#475697"],["\u94F6\u9970","#d9e2fc"],["\u6676\u77F3","#709dff"],["\u77ED\u9774","#cdd3e4"],["\u62AB\u8896","#8194c4"],["\u661F\u5149","#abcfff"],["\u661F\u7EB9\u889C","#aab8df"]],[["\u4E3B\u7F0E\u9762"],["\u675F\u8170","#311d40"],["\u7F0E\u5E26","#874b9b"],["\u6263\u9970","#bb9aa4"],["\u6676\u77F3","#b17dcc"],["\u9AD8\u8DDF\u978B","#27172f"],["\u8896\u7EB1","#442558"],["\u857E\u4E1D","#24152e"],["\u540A\u5E26\u889C","#27182c"]]],Hr=[[null,"803958 b0486a f7debc 85223e","254946 336d66 dfc37a 24615f","24335b 485883 d6e3f5 385283","eed0b1 a5637f ecca99 651833","eee0c5 903653 f7d591 a32d45"],[null,"573a32 915434 d29b5f","3e5778 e8cfac b99675","233052 f1d5a8 e6bc71","542f46 dfab9d d7b782","181824 bba389 c0bdc2"],[null,"932a5b c23965 f2c188 d55a76","2b574b b42c4e f0c277 f3a7a5","244873 aa3043 ebc780 ffbfb8","593470 902750 f3ce89 f3bcd8","902143 d03951 f3bc70 f7b8aa"],[null,"213f77 b0daff fde2a4 2969c2 e9efff","502967 d3a4ec ffd291 8936a1 f5eaff","842e56 f5b9c4 f8d57a c93664 f9e4df","813f28 f3d799 ffd17b c76922 fff3d4","241b47 624680 f6c46c 616ce2 292439"],[null,"ecd3b4 d89f55 f6c678 291722 2e1926","dfd9ec b484ef e4e0f4 21192c 281d38","e2eee6 2ad5b9 c1d9df 102836 152635","f8dbb1 d98b4c f4c877 372628 322323","302e3b c42242 dcc6a1 272331 292630"],[null,"281540 8460bb e5d1ff c7adff e5dffb b191df f4d9ff dacbfb","062c36 31858a e5edfd 53ffff c5eceb 83d7cc aeefeb b9dbda","45102a 993b62 fde0b9 ffaa99 f1cfae e592ad fff2e7 e6c4c4","3a333c e0bb8c ffe199 ffd274 f8dfb8 f5dab6 fffde4 eee2cf","100e19 353347 c8cbdf b7a6fa 676278 625879 efeaff 756785"],[null,"361126 a7314c edc393 f57780 261622 572336 250e1c 2b1722","10233e 467db1 c6dcec 77d9ff 161928 253c6c 0e162a 212533","0f3937 51877b f9d58b 80eabc 172628 224646 122526 1c302c","d7b9b8 ae7788 e2b169 b86085 76485e f6dae2 854763 865965","130f1c 634957 cbc4d4 ad90b5 18151e 34263b 130f1d 211d26"]];Ma.push(...Dr);Hr.push(...Fr);var xa=["Main","Panel","Trim","Metal","Detail","Boot","Net","Belt","Stocking"];function wa(t,e,o){let r=Ma[t].map(([c,d],u)=>({label:c,base:d,id:e+"Dye"+xa[u],name:"dye"+xa[u],value:new va.Color})),i=Object.fromEntries(r.map(c=>[c.name,{value:c.value}])),n=r.map(c=>"uniform vec3 "+c.name+";").join(`
`)+`
`,s=Object.fromEntries(r.map(c=>[c.id,""])),l=c=>/^#[0-9a-f]{6}$/i.test(c);function a(c,d){let u=Hr[t][d]?.split(" ")||[];for(let[f,h]of r.entries()){let g=c[h.id]||(u[f-1]?"#"+u[f-1]:h.base)||o[d];h.value.set(g),h.input&&(h.input.value!==g&&(h.input.value=g),h.input.parentElement.classList.toggle("changed",!!c[h.id]))}return r[0].value}return a({},0),{reset:s,apply:a,uniforms:i,load(c,d){for(let u of r)c[u.id]=l(d[u.id])?d[u.id]:""},install(c){let d=c.onBeforeCompile;c.onBeforeCompile=function(u,f){d.call(this,u,f),Object.assign(u.uniforms,i),u.fragmentShader=n+u.fragmentShader}},mount(c,d,u){c.querySelectorAll("div button").forEach((h,g)=>{let p=Hr[t][g]?.split(" ")||[],m=p[0]?"#"+p[0]:r[1].base,b=p[1]?"#"+p[1]:r[2].base;h.style.background="linear-gradient(130deg,"+o[g]+" 52%,"+m+" 53% 78%,"+b+" 79%)"});let f=document.createElement("details");f.className="dyeParts",f.innerHTML='<summary>\u5206\u90E8\u4EF6\u8C03\u8272</summary><ul></ul><button type="button">\u6062\u590D\u5F53\u524D\u914D\u8272</button>';for(let h of r){let g=document.createElement("li"),p=document.createElement("label");p.textContent=h.label;let m=h.input=document.createElement("input");m.type="color",m.setAttribute("aria-label",h.label),m.oninput=()=>d({[h.id]:m.value},!1),m.onchange=()=>{d({[h.id]:m.value},!1),u()},p.prepend(m);let b=document.createElement("button");b.type="button",b.title="\u8FD8\u539F"+h.label,b.setAttribute("aria-label",b.title),b.textContent="\u21BA",b.onclick=()=>d({[h.id]:""}),g.append(p,b),f.querySelector("ul").append(g)}f.querySelector(":scope > button").onclick=()=>d({...s,[e]:!0}),c.append(f)}}}import*as vi from"../island/three.module.min.js";function Ta(t){let e=new vi.MeshStandardMaterial({side:vi.DoubleSide,roughness:.38});return e.customProgramCacheKey=()=>"trim"+t,e.onBeforeCompile=o=>{let r=`varying vec3 ribbon;
`;o.vertexShader=r+`attribute vec3 weave;
`+o.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   ribbon=weave;`),o.fragmentShader=r+o.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float zone=ribbon.x;
   float rimMM=min(ribbon.y,1.-ribbon.y)*36.;
   float gilt=0.;
   if(zone<.5){
    gilt=.65*threadLine(rimMM-1.6,.61);
    diffuseColor.rgb=dyeTrim*(.82+.18*sin(ribbon.y*11.+ribbon.z));
    relief+=.3*gilt;
   }else if(zone>4.5){
    float piping=threadLine(rimMM-1.6,.92);
    float stitch=stitches(rimMM-4.2,ribbon.z*480.);
    vec3 facing=zone<5.5?dyePanel:zone<6.5?dyeTrim:zone<7.5?dyeMain:dyeDetail;
    diffuseColor.rgb=facing*(.8+.21*sin(3.14159*ribbon.y)+.15*stitch);
    relief+=.42*stitch+.68*piping;
    gilt=piping*(zone<7.5?.82:.22);
    ${t===8||t===13?`
    if(zone<5.5&&fibreRest.y<1.055){
     float thread=stitches(rimMM-4.1,ribbon.z*806.);
     float fold=threadLine(rimMM-1.8,1.1);
     float wale=cos(6.283185*ribbon.z*226.);
     diffuseColor.rgb*=.93+.055*wale+.16*thread-.13*fold;
     relief+=.21*wale+.36*thread-.45*fold;
    }`:""}
   }else if(zone>3.5){
    gilt=max(threadLine(rimMM,2.1),threadLine(rimMM-18.,.91));
    diffuseColor.rgb=mix(dyePanel,dyeMain,ribbon.z);
   }else{
    gilt=1.-smoothstep(1.1,1.6,zone);
    diffuseColor.rgb=zone>2.5?vec3(.92,.87,.75):dyeDetail*(.85+.35*cos(floor(8.*ribbon.y)*4.2));
   }
   diffuseColor.rgb=mix(diffuseColor.rgb,dyeMetal,gilt);`),Ke(o,"satin","gilt")},e}import*as qe from"../island/three.module.min.js";import*as Mi from"../island/three.module.min.js";var{smoothstep:wo,lerp:Wr,clamp:jr}=Mi.MathUtils,gt=()=>new Mi.Vector3;function _a(t){if(!["Moto jacket","Azure dress","Onyx dress"].includes(t.name))return;let e=t.name==="Moto jacket",o=t.name==="Onyx dress",{position:r,tailorRest:i,weave:n}=t.geometry.attributes,s=e?121:144,l=6,a=e?21:24,c=r.clone(),d=v=>e?n.getY(v):i.getY(v)*1e3,u=e?3:19,f=u+1;for(;f*s<r.count&&d(f*s)<(e?1177:1190);)f++;let h=[],g=[];for(let v=0;v<a;v++){let x=u*s+v*l,y=f*s+v*l;h.push({start:x,end:y,length:0,ratio:1})}let p=gt(),m=gt();for(let v=u+1;v<f;v++)for(let x=0;x<s;x++){let y=v*s+x,w=d(y),R=i.getX(y),P=i.getZ(y)+.016,C=Math.atan2(R,P),N=Math.abs(Math.sin(C)),S=e?wo(Math.min(x,s-1-x),2,17):wo(N,.12,.76),B=wo(w,1070,1102)*(1-wo(w,1144,e?1174:1189)),_=S*B*(.42+.58*N);if(!_)continue;let L=w-1125+15*Math.sin(2*C+.45)+6*Math.sin(3*C-.4),k=(V,D)=>Math.exp(-(((L-V)/D)**2)),T=e?k(-5,14)+.45*k(34,11):k(-14,7)+.76*k(11,6)+.34*k(33,8),E=Math.floor(x/l);g.push({i:y,s:E,next:(E+1)%a,f:x%l/l,mask:_,wave:T,dx:Math.sin(C),dz:Math.cos(C)})}function b(){c.copyArray(r.array);for(let v of h)v.length=Math.max(.001,p.fromBufferAttribute(c,v.start).distanceTo(m.fromBufferAttribute(c,v.end)));for(let v of g){let x=v.i%s+u*s,y=v.i%s+f*s,w=(c.getY(v.i)-c.getY(x))/Math.max(.001,c.getY(y)-c.getY(x)),R=(Wr(c.getX(x),c.getX(y),w)-c.getX(v.i))*v.dx+(Wr(c.getZ(x),c.getZ(y),w)-c.getZ(v.i))*v.dz;v.bridge=jr(R*.23,0,.003)}}function M(){for(let v of h)t.applyBoneTransform(v.start,p.fromBufferAttribute(c,v.start)),t.applyBoneTransform(v.end,m.fromBufferAttribute(c,v.end)),v.ratio=p.distanceTo(m)/v.length;for(let v of g){let x=Wr(h[v.s].ratio,h[v.next].ratio,v.f),y=1-wo(x,.83,1.015),w=wo(x,.99,1.12),R=(e?.0055:o?.0026:.0041)*(.18+.82*y)*(1-w),P=v.mask*(R*v.wave+w*v.bridge);r.setX(v.i,c.getX(v.i)+P*v.dx),r.setZ(v.i,c.getZ(v.i)+P*v.dz)}e&&(r.needsUpdate=!0,t.geometry.computeVertexNormals())}return{mesh:t,fit:b,update:M}}function Aa(t,e,o,r,i,n,s){let{position:l}=t.geometry.attributes,a=gt(),c=gt(),d=gt(),u=gt(),f=gt(),h=gt(),g=gt(),p=gt(),m=gt(),b=0,M=0,v=!1,x=!1,y=!1;return{reset(){v=!1},update(w,R,P,C){if(!v||R||w>.15)v=!0,x=!1,y=!1,M=0;else if(!w)return;a.fromBufferAttribute(l,e),h.copy(a).add(r),g.copy(a).add(i),t.applyBoneTransform(e,a),t.applyBoneTransform(e,h).sub(a).normalize(),t.applyBoneTransform(e,g).sub(a).normalize(),f.set(0,-9.81,0),x&&w>0&&(u.subVectors(a,c).multiplyScalar(1/Math.max(.001,w)),y&&f.addScaledVector(p.subVectors(d,u).clampLength(0,w*12),.55/w),y=!0,d.copy(u)),c.copy(a);let N=jr(Math.atan2(f.dot(h),Math.max(2,-f.dot(g))),-.77,.77);if(!x)b=N,x=!0;else{let S=Math.ceil(w*120),B=w/S;for(let _=0;_<S;_++)M+=(370*Math.sin(N-b)-13*M)*B,b=jr(b+M*B,-.88,.88)}m.fromBufferAttribute(l,e);for(let S=n;S<s;S++)p.fromArray(C,S*3).applyAxisAngle(o,b).add(m),P.setXYZ(S,p.x,p.y,p.z)}}}var At=()=>new qe.Vector3,Sa=Math.PI*2,Gr=qe.MathUtils.smoothstep;function La(t){if(!["Moto sleeve","Onyx sleeve","Azure sleeve"].includes(t.name))return;let{position:e,weave:o,skinIndex:r,skinWeight:i}=t.geometry.attributes,n=80,s=b=>{let M=0;for(let v=n;v<o.count;v+=n)Math.abs(o.getY(v)-b)<Math.abs(o.getY(M)-b)&&(M=v);return M},l=s(281),a=s(411),c=new Set;for(let b of[l,a])for(let M=b;M<b+n;M+=5)for(let v=0;v<4;v++)i.getComponent(M,v)>0&&c.add(t.skeleton.bones[r.getComponent(M,v)]);let d=e.clone(),u=At(),f=At(),h=new Float32Array(16),g=new Float32Array(16),p=[],m=t.name==="Moto sleeve";for(let b=l+n;b<a;b++){let M=o.getX(b),v=o.getY(b),x=(v-334)*(m?.176:.106)+1.24*Math.sin(M+.57)+.35*Math.cos(3*M),y=(.5+.5*Math.cos(x))**2,w=(m?.0048:.0056)*y*Gr(v,280,321)*(1-Gr(v,377,412));p.push({i:b,dy:w*Math.sin(M),dz:w*Math.cos(M)})}return{fit(){d.copyArray(e.array),g.fill(-1)},update(){if(!t.visible)return;for(let M of c)M.updateWorldMatrix(!0,!1);let b=!1;for(let M=0;M<16;M++){let v=l+M*5,x=a+M*5;u.fromBufferAttribute(d,v),f.fromBufferAttribute(d,x);let y=u.distanceTo(f);t.applyBoneTransform(v,u),t.applyBoneTransform(x,f),h[M]=u.distanceTo(f)/Math.max(.001,y)}for(let M=0;M<16;M++){let v=Math.fround(Gr(h[(M+8)%16]-h[M],.035,.65));b||=v!==g[M],g[M]=v}if(b){for(let{i:M,dy:v,dz:x}of p){let y=Math.floor(M%n/5),w=qe.MathUtils.lerp(g[y],g[(y+1)%16],M%5/5);e.setXYZ(M,d.getX(M),d.getY(M)+v*w,d.getZ(M)+x*w)}e.needsUpdate=!0,t.geometry.computeVertexNormals()}}}}function Ra(t,e){let o=t.name;if(!["Moto lapel","Moto jacket","Moto sleeve","Azure sleeve","Onyx sleeve"].includes(o))return;let r=t.geometry;r.computeVertexNormals();let{tailorRest:i,position:n,normal:s,weave:l}=r.attributes,a=y=>At().fromBufferAttribute(i,y),c=y=>At().fromBufferAttribute(s,y).normalize(),d=new Map,u=[];function f(y){return d.has(y)||d.set(y,{offset:[],index:[],source:[]}),d.get(y)}function h(y,w,R){y.source.push(w),y.offset.push(R.x*.001,R.y*.001,R.z*.001)}function g(y,w,R,P,C){for(let N=0;N<P-+!C;N++)for(let S=0;S<R;S++){let B=w+N*R,_=w+(N+1)%P*R,L=(S+1)%R;y.index.push(B+S,B+L,_+S,_+S,B+L,_+L)}}function p(y,w,R,P=!0){let C=f(R),N=C.source.length,S=y.length;for(let B=0;B<S;B++){let _=y[B],L=y[B+1]??(P?y[0]:_),k=y[B-1]??(P?y[S-1]:_),T=a(L).sub(a(k)).normalize(),E=c(_),V=At().crossVectors(T,E).normalize();E.crossVectors(V,T);for(let D=0;D<8;D++){let H=Sa*D/8;h(C,_,At().addScaledVector(E,w*(.19+Math.cos(H))).addScaledVector(V,w*Math.sin(H)))}}g(C,N,8,S,P)}let m="dyeMetal";function b(y,w,R=!1){let P=f(m),C=P.source.length,N=c(y),S=At().crossVectors(new qe.Vector3(0,1,0),N).normalize(),B=At().crossVectors(N,S),_=[[1,-.65],[1,.65],[.86,1.35],[.65,1.42],[.55,1.05],[.03,1.18]];for(let[T,E]of _)for(let V=0;V<16;V++){let D=Sa*V/16;h(P,y,At().addScaledVector(N,E).addScaledVector(S,w*T*Math.cos(D)).addScaledVector(B,w*T*Math.sin(D)))}if(g(P,C,16,_.length,!1),!R)return;let L=[[0,0],[-3,-1],[-4,-14],[-3,-18],[3,-18],[4,-14],[3,-1]],k=P.source.length;for(let[T,E]of L)for(let[V,D]of[[1,1.4],[1,2.7],[.87,3.25],[.57,3.25],[.46,2.8],[.46,1.4]])h(P,y,At().addScaledVector(S,T*V).addScaledVector(B,(E+9)*V-9).addScaledVector(N,D-E*.13));g(P,k,6,L.length,!0),u.push(Aa(t,y,N,S,B,k,P.source.length))}let M=y=>Array.from({length:80},(w,R)=>y*80+R);if(o==="Moto lapel"){p(Array.from({length:25},(y,w)=>w*25+24),1.35,"dyePanel",!1);for(let[y,w,R]of[[39,1290,4],[36,1343,4],[15,1321,3],[20,1371,3],[31,1361,2.6],[38,1354,2.3]]){let P=1/0,C;for(let N=0;N<l.count;N++){let S=(l.getX(N)*52-y)**2+(l.getY(N)-w)**2;S<P&&(P=S,C=N)}b(C,R)}}else if(o==="Moto jacket"){p(Array.from({length:121},(R,P)=>P),1.65,"dyeTrim",!1);let y=1089,w=0;for(;l.getZ(y+w)<24;)w++;for(let R of[y+w,y+120-w])b(R,3.9,!0)}else o==="Moto sleeve"?(p(M(37),1.6,"dyeMain"),p(M(6),1.25,"dyePanel")):o==="Azure sleeve"?(p(M(19),1.65,"dyePanel"),p(M(18),.92,m),p(M(0),1.25,"dyePanel")):(p(M(23),1.25,"dyeNet"),p(M(41),1.35,"dyeNet"));let v=[];for(let[y,{offset:w,index:R,source:P}]of d){let C=new qe.BufferGeometry,N=new qe.Float32BufferAttribute(w,3);C.setIndex(R),C.setAttribute("position",N);for(let L of["skinWeight","skinIndex","weave"]){let k=r.attributes[L],T=new qe.BufferAttribute(new k.array.constructor(P.length*k.itemSize),k.itemSize);for(let E=0;E<P.length;E++)T.copyAt(E,k,P[E]);C.setAttribute(L,T)}let S=y===m,B=new qe.MeshStandardMaterial({side:qe.DoubleSide,metalness:S?.82:0,roughness:S?.25:.45,stencilWrite:!0,stencilRef:1,stencilZPass:qe.ReplaceStencilOp});B.color=e.uniforms[y].value;let _=new qe.SkinnedMesh(C,B);_.name=o+" "+y+" binding",_.bind(t.skeleton,t.bindMatrix),_.frustumCulled=!1,_.renderOrder=t.renderOrder,t.add(_),S&&u.length&&(t.userData.swingPulls=(L,k)=>{for(let T of u)T.update(L,k,N,w);N.needsUpdate=!0,C.computeVertexNormals()}),v.push(()=>{for(let L=0;L<P.length;L++){let k=P[L]*3;for(let T=0;T<3;T++)N.array[3*L+T]=n.array[k+T]+w[3*L+T]}N.needsUpdate=!0,C.computeVertexNormals()})}let x=()=>{for(let y of v)y();for(let y of u)y.reset()};return x(),x}import*as at from"../island/three.module.min.js";var St=()=>new at.Vector3,Go=at.MathUtils.smoothstep;function vd(t){let{skinIndex:e,skinWeight:o}=t.attributes,r=144;for(let i=0;i<5;i++){let n=[];for(let s=0;s<r;s++){let l=new Map;for(let a=-6;a<=6;a++){let c=i*r+(s+a+r)%r;for(let d=0;d<4;d++){let u=e.getComponent(c,d),f=o.getComponent(c,d)*(7-Math.abs(a));l.set(u,(l.get(u)||0)+f)}}n.push([...l].sort((a,c)=>c[1]-a[1]).slice(0,4))}n.forEach((s,l)=>{let a=s.reduce((c,d)=>c+d[1],0);for(let c=0;c<4;c++)e.setComponent(r*i+l,c,s[c]?.[0]||0),o.setComponent(r*i+l,c,(s[c]?.[1]||0)/a)})}}function Pa(t,e){let o=t.name==="Gathered sleeve",r=t.geometry,{position:i,skinIndex:n,skinWeight:s,weave:l}=r.attributes,a=i.clone(),c=o?80:144,d=8,u=c/d,f=o?[5,9,13,17,21,25,28,30]:[2,6,10,14];if(!o)vd(r);else{let _=i.getX(0)>0?"left":"right",L=E=>t.skeleton.bones.indexOf(e.humanoid.getRawBoneNode(_+E)),k=L("LowerArm"),T=L("Hand");for(let E=0;E<i.count;E++){let V=l.getY(E)*4.5;if(V<505)continue;let D=.84*Go(V,528,605);n.setXYZW(E,k,T,0,0),s.setXYZW(E,1-D,D,0,0)}}let{bones:h,boneInverses:g}=t.skeleton,p=new Map,m=[];for(let _ of f)for(let L=0;L<u;L++){let k=_*c+L*d;for(let T=0;T<4;T++)p.set(n.getComponent(k,T),new at.Matrix4);m.push({i:k,last:St(),speed:St(),force:St(),offset:St(),velocity:St(),local:St(),frame:new at.Matrix4,spring:St()})}let b=[];for(let _=0;_<f.length;_++)for(let L=0;L<u;L++){let k=_*u+L;b.push([m[k],m[_*u+(L+1)%u],175]),_&&b.push([m[k],m[k-u],240])}let M=[];for(let _=0;_<i.count;_++){let L=Math.floor(_/c),k=_%c,T=l.getY(_)*4.5,E=o?Go(T,185,309)*(1-Go(T,518,565)):1-Go(T,965,1084);if(!E)continue;let V=0;for(;V<f.length-2&&L>f[V+1];)V++;let D=at.MathUtils.clamp((L-f[V])/(f[V+1]-f[V]),0,1),H=V*u+Math.floor(k/d),G=V*u+(Math.floor(k/d)+1)%u,q=2*Math.PI*k/c,J=T+9*Math.cos(q),ie=o?.005*(Math.exp(-(((J-329)/16)**2))+.72*Math.exp(-(((J-370)/14)**2))):0;M.push({i:_,fold:ie,mobility:E,t:D,u:k%d/d,a:H,b:G,radial:o?new at.Vector3(0,Math.sin(q),Math.cos(q)):new at.Vector3(Math.sin(q),0,Math.cos(q))})}let v=St(),x=St(),y=St(),w=new at.Matrix3,R=o?.01:.008,P=o?2.2:1.45,C=o?615:490,N=!0,S=!1;function B(_,L){if(!t.visible){N=!0;return}let k=L||N||_>.21;if(!(!k&&!_)){N=!1,k&&(S=!1);for(let[T,E]of p)E.multiplyMatrices(h[T].matrixWorld,g[T]).multiply(t.bindMatrix);for(let T of m){let{i:E,frame:V,last:D,speed:H,offset:G,velocity:q,force:J}=T,ie=V.elements;ie.fill(0);for(let z=0;z<4;z++){let F=s.getComponent(E,z);if(!F)continue;let Y=p.get(n.getComponent(E,z)).elements;for(let j=0;j<16;j++)ie[j]+=Y[j]*F}v.fromBufferAttribute(a,E).applyMatrix4(V),k?(q.setScalar(0),H.setScalar(0),G.set(0,-P/C,0)):(x.subVectors(v,D).multiplyScalar(1/Math.max(_,.001)),S||H.copy(x),J.subVectors(H,x).multiplyScalar((1-Math.exp(-_*28))/_).clampLength(0,35).multiplyScalar(o?.36:.42),J.y-=P,H.lerp(x,1-Math.exp(-_*28))),D.copy(v)}if(!k){S=!0;let T=Math.ceil(_*120),E=_/T;for(let V=0;V<T;V++){for(let D of m)D.spring.copy(D.force).addScaledVector(D.offset,-C).addScaledVector(D.velocity,-26);for(let[D,H,G]of b)y.subVectors(H.offset,D.offset).multiplyScalar(G),D.spring.add(y),H.spring.sub(y);for(let D of m)D.velocity.addScaledVector(D.spring,E),D.offset.addScaledVector(D.velocity,E),D.offset.lengthSq()>R*R&&(D.offset.setLength(R),D.velocity.addScaledVector(D.offset,-Math.max(0,D.offset.dot(D.velocity))/(R*R)))}}for(let T of m)w.setFromMatrix4(T.frame).invert(),T.local.copy(T.offset).applyMatrix3(w).clampLength(0,R);if(o)for(let T=0;T<m.length;T+=u){let E=0;for(let V=T;V<T+u;V++){let D=m[T?V-u:V],H=m[T+u<m.length?V+u:V],G=v.fromBufferAttribute(a,D.i).distanceTo(x.fromBufferAttribute(a,H.i));m[V].stretch=D.last.distanceTo(H.last)/Math.max(.001,G),E+=m[V].stretch/u}for(let V=T;V<T+u;V++)m[V].compression=Go(1-m[V].stretch/Math.max(.001,E),.04,.35)}for(let{i:T,a:E,b:V,u:D,t:H,mobility:G,radial:q,fold:J}of M){if(y.lerpVectors(m[E].local,m[V].local,D),x.lerpVectors(m[E+u].local,m[V+u].local,D),y.lerp(x,H),J>1e-5){let z=m[E].compression*(1-D)+m[V].compression*D,F=m[E+u].compression*(1-D)+m[V+u].compression*D;y.addScaledVector(q,J*(z*(1-H)+F*H))}let ie=y.dot(q);y.addScaledVector(q,Math.max(0,(o?-.0025:-7e-4)-ie)),o||(y.y=at.MathUtils.clamp(y.y,-.007,.004),y.addScaledVector(q,Math.max(0,y.y)*.56)),v.fromBufferAttribute(a,T).addScaledVector(y,G),i.setXYZ(T,v.x,v.y,v.z)}i.needsUpdate=!0,r.computeVertexNormals()}}return{update:B,fit(){a.copyArray(i.array),N=!0}}}import*as Lt from"../island/three.module.min.js";function Ca(t,e){let o=Lt.MathUtils.smoothstep,r=81,i=69,n=new Float32Array(r*i),s=d=>40+d*250,l=d=>(d-1.11)*250;for(let d=0;d<e.length;d+=3){if(e[d+2]<.055)continue;let u=s(e[d]),f=l(e[d+1]);if(!(u<0||f<0||u>=r||f>=i))for(let h=Math.max(0,Math.ceil(f-4));h<=Math.min(i-1,f+4);h++)for(let g=Math.max(0,Math.ceil(u-4));g<=Math.min(r-1,u+4);g++){let p=h*r+g;n[p]=Math.max(n[p],e[d+2]-77e-5*((u-g)**2+(f-h)**2))}}let a=new Float32Array(t.length/3);for(let d=0;d<a.length;d++){let u=s(t[d*3]),f=l(t[d*3+1]),h=t[d*3+2];if(u<1||f<1||u>=r-1||f>=i-1||h<.045)continue;let g=Math.round(f)*r+Math.round(u);a[d]=Math.max(0,n[g]+.005-h)*o(h,.045,.084)*(1-o(Math.abs(t[d*3]),.095,.133))}let c=144;for(let d=0;d<9;d++){let u=a.slice();for(let f=c;f<a.length-c;f++){let h=f%c===0?f+c-1:f-1,g=f%c===c-1?f-c+1:f+1;a[f]=Math.max(u[f]*.97,(u[h]+u[g]+u[f-c]+u[f+c])*.25)}}for(let d=0;d<a.length;d++)t[3*d+2]+=a[d]}function Ea(t,e){let o=t.geometry.attributes,r=e.geometry.attributes,i=t.name==="Moto lapel",n=new Uint16Array(o.position.count);for(let s=0;s<n.length;s++){let l=i?9+Math.floor(s/25):1+Math.floor(s/121),a=o.weave.getZ(s);n[s]=l*144+Math.floor(a);let c=l*144+Math.round(a);for(let d of["skinWeight","skinIndex"])o[d].copyAt(s,r[d],c)}return()=>{let s=r.position.array,l=r.tailorRest.array;for(let a=0;a<n.length;a++){let c=o.weave.getZ(a)%1;for(let u=0;u<3;u++){let f=3*n[a]+u;o.position.array[3*a+u]=o.tailorRest.array[3*a+u]+Lt.MathUtils.lerp(s[f]-l[f],s[f+3]-l[f+3],c)}let d=o.weave.getY(a);if(d>1350){let u=Lt.MathUtils.smoothstep,f=u(Math.abs(o.tailorRest.getX(a)),.026,.062),h=u(d,1350,1378),g=u(d,1381,1394);o.position.array[3*a+1]+=.0045*h*f+.003*g,o.position.array[3*a]+=.006*g*f*Math.sign(o.tailorRest.getX(a))}}o.position.needsUpdate=!0}}var Md={belt:`
  float distanceMM=abs(a)*157.;
  float track=abs(h-960.);
  float clipMM=abs(distanceMM-78.);
  diffuseColor.rgb=mix(dyeBelt,ember,threadLine(track-12.,1.6));
  diffuseColor.rgb=mix(diffuseColor.rgb,cream,threadLine(clipMM,8.));
  seam=min(abs(clipMM-8.),abs(track-16.));
  hardware=max(threadLine(clipMM-9.,1.65),stud(clipMM,track-9.,2.45));
  relief+=.55*threadLine(clipMM,8.);
 `,crest:`
  vec2 badge=vec2(panel.x,panel.y-.928)*1000.;
  float mark=abs(badge.x)*.74+abs(badge.y);
  diffuseColor.rgb=mix(vec3(.012,.008,.018),ember,threadLine(mark,8.));
  hardware=max(smoothstep(.76,.82,s),threadLine(mark-11.,1.6));
  relief+=hardware*.82;
 `,rib:`
  // Two diagonal yarn families in panel space. Fade to the mean thread
  // coverage when a pixel spans most of a cell, including grazing views.
  vec2 uv=a*(84./6.283185)+vec2(h,-h)/11.;
  vec2 footprint=fwidth(uv);
  vec2 aa=clamp(.5*footprint,.005,.39);
  vec2 strand=1.-smoothstep(.097-aa,.097+aa,abs(fract(uv+.5)-.5));
  strand=mix(strand,vec2(.194),smoothstep(.28,.75,footprint));
  float thread=1.-(1.-strand.x)*(1.-strand.y);
  float cuff=min(h-1073.,1382.-h);
  float binding=1.-smoothstep(-.6,.6,cuff);
  diffuseColor.rgb=mix(dyeNet*.51,dyeNet*1.75,thread);
  diffuseColor.rgb=mix(diffuseColor.rgb,dyeNet,binding);
  diffuseColor.a=mix(.43+.55*thread,1.,binding);
  // Cut the transparent front in pattern space, following the fitted mesh.
  // Keep the rear collar and fold a narrow binding along both diagonal edges.
  float neckline=max(abs(panel.x)*1000.-.51*(h-1184.),(abs(a)-1.14)*80.);
  float hemAA=clamp(fwidth(neckline)*.54,.3,2.);
  float piping=1.-smoothstep(5.-hemAA,5.+hemAA,neckline);
  diffuseColor.rgb=mix(diffuseColor.rgb,dyeNet*.54,piping);
  diffuseColor.a=mix(diffuseColor.a,1.,piping)*smoothstep(-hemAA,hemAA,neckline);
  if(neckline < -hemAA)discard;
  hardware=threadLine(neckline-2.,.85);
  seam=min(abs(cuff+2.),abs(neckline-5.));
  relief+=.13*thread+.32*binding;
 `,jacket:`
  float edge=s*5.2;
  zip=max(zip,zipper(edge-2.4,h));
  seam=min(abs(edge-7.),abs(h-1086.));
  float belt=1.-smoothstep(1083.,1086.,h);
  relief+=belt*.7;
  hardware=max(hardware,belt*stud(abs(edge-18.),h-1073.,3.5));
  float pocket=(min(coord.z,144.-coord.z)-25.)*5.8;
  if(h>1096.&&h<1182.)zip=max(zip,zipper(pocket+(h-1143.)*.19,h));
  float yoke=h-1190.-abs(panel.x)*690.;
  float back=1.-smoothstep(-.025,.012,panel.z);
  float chevron=threadLine(yoke,22.)*back;
  ivory=chevron;
  accent=max(threadLine(yoke+34.,5.)*back,threadLine(h-1072.,6.));
  seam=min(seam,abs(yoke-23.)+200.*(1.-back));
  if(h>1350.)shade*=.85;
 `,lapel:`
  float width=52.*s;
  seam=min(width,52.-width);
  ivory=1.;
  accent=threadLine(width-7.,3.5);
  shade*=1.12-.62*threadLine(seam,2.3);
  zip=.38*threadLine(width-49.,.86)+.62*threadLine(width-1.2,1.25);
  relief+=.55*threadLine(seam-3.,1.2);
 `,sleeve:`
  float cuff=abs(h-542.);
  float band=1.-smoothstep(10.,12.,cuff);
  float shoulder=1.-smoothstep(166.,178.,h);
  seam=min(min(abs(h-574.),abs(h-176.)),min(abs(cuff-10.),abs(cos(a))*45.));
  float x=abs(a-.72)*36.;
  float buckle=max(abs(x-12.),cuff-1.);
  hardware=max(threadLine(buckle,1.6),stud(x-23.,cuff,2.3))*band;
  hardware=max(hardware,stud(x-11.,cuff,1.85)*band);
  hardware=max(hardware,stud((a-1.2)*49.,h-156.,4.));
  float cutline=h-206.+26.*cos(a);
  float gauntlet=h-471.-21.*cos(a);
  ivory=max(1.-smoothstep(-1.,1.,cutline),smoothstep(-1.,1.,gauntlet)*(1.-smoothstep(518.,521.,h)));
  accent=max(threadLine(cutline-14.,9.),threadLine(gauntlet+12.,6.));
  accent=max(accent,threadLine(cutline-36.,3.));
  // Echo the belt insignia on the outer shoulder with a gold surround.
  vec2 insignia=vec2((a-1.24)*55.,h-155.);
  float lozenge=abs(insignia.x)*.72+abs(insignia.y);
  float shoulderBadge=threadLine(lozenge,19.);
  ivory*=1.-shoulderBadge;
  accent=max(accent,threadLine(lozenge,7.));
  hardware=max(hardware,threadLine(lozenge-13.,1.35));
  relief+=.55*shoulderBadge;
  seam=min(seam,min(abs(cutline),abs(gauntlet)));
  shade*=1.-.18*band-.13*shoulder;
  relief+=.76*band+.31*cos(h*.71)*shoulder;
 `,shorts:`
  diffuseColor.rgb=dyeDetail;
  float x=abs(panel.x)*1000.,y=panel.y*1000.;
  // Slightly diffuse the stretched leather across the front rise.
  float riseMask=smoothstep(.02,.06,panel.z)*(1.-smoothstep(31.,94.,x))*smoothstep(805.,854.,h);
  float band=smoothstep(942.,946.,h);
  seam=min(abs(h-782.),min(abs(h-946.),abs(h-974.)));
  if(panel.z>0.){
   zip=zipper(x,h)*smoothstep(872.,884.,h);
   float slot=(y-971.+.82*x)*.71;
   zip=max(zip,zipper(slot,x*1.4)*smoothstep(62.,69.,x)*(1.-smoothstep(109.,113.,x)));
   float pull=max(abs(x-4.)-2.8,abs(y-909.)-8.);
   hardware=max(hardware,threadLine(pull,1.3));
   hardware=max(hardware,stud(x-70.,y-914.,3.4));
  }else{
   seam=min(seam,min(x,abs(y-889.-.23*x)));
  }
  // Intersect the rest panel with a shallow diagonal cutting plane.
  // Avoid the angular warp at the gusset where the two leg tubes separate.
  float blade=x-154.+.245*(y-813.)-.22*(abs(panel.z*1000.+24.)-82.);
  float inset=smoothstep(785.,792.,h)*(1.-smoothstep(941.,946.,h));
  ivory=smoothstep(1.,3.,blade)*inset;
  accent=threadLine(blade+6.,4.)*inset;
  seam=min(seam,abs(blade)+150.*(1.-inset));
  float loop=threadLine(x-85.,7.)*band;
  hardware=max(hardware,stud(x-85.,y-939.,2.1));
  shade*=coord.z*(1.-.2*band+.22*loop);
  relief+=.75*loop+.8*band;
 `,boot:`
  diffuseColor.rgb=dyeBoot;
  float bootCut=h-169.+cos(a)*28.;
  ivory=smoothstep(-1.,1.,bootCut)*(1.-smoothstep(219.,223.,h));
  accent=max(threadLine(bootCut+12.,6.),threadLine(h-19.,2.6));
  float sole=1.-smoothstep(16.,18.,h);
  float tongue=abs(a)*37.;
  float lacing=smoothstep(47.,68.,h)*(1.-smoothstep(209.,222.,h));
  float path=abs(mod(h,26.)-13.);
  float lace=threadLine(tongue-path*1.23,2.4)*lacing;
  hardware=stud(tongue-16.,path-13.,2.8)*lacing;
  seam=min(abs(h-221.),min(abs(h-18.),abs(tongue-21.)));
  relief+=1.5*lace+.55*hardware;
  shade*=1.-.66*sole+.85*lace-.19*threadLine(h-214.,5.);
  shade+=.085*sole*cos(48.*a);
 `};function ka(t){let e=t.slice(5),o=e==="rib",r=new Lt.MeshStandardMaterial({side:o?Lt.FrontSide:Lt.DoubleSide,roughness:o?.91:.43,transparent:o,depthWrite:!o});return r.customProgramCacheKey=()=>t,r.onBeforeCompile=i=>{let n=`varying vec3 coord,panel; varying vec2 arc;
`;i.vertexShader=n+`attribute vec3 weave,tailorRest;
`+i.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   coord=weave; panel=tailorRest; arc=vec2(cos(weave.x),sin(weave.x));`),i.fragmentShader=n+`
   float stud(float u,float v,float r){return 1.-smoothstep(r-.7,r+.25,length(vec2(u,v)));}
   float zipper(float d,float along){
    float teeth=cos(along*1.85+sign(d)*1.57)*(1.-smoothstep(.6,2.6,fwidth(along)));
    return (1.-smoothstep(1.65,2.7,abs(d)))*(.66+.3*teeth);
   }
  `+i.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float h=coord.y,s=coord.x,a=atan(arc.y,arc.x);
   float hardware=0.,zip=0.,shade=1.,seam=100.;
   vec3 cream=dyePanel,ember=dyeTrim;
   float ivory=0.,accent=0.;
   ${Md[e]}
   diffuseColor.rgb=mix(mix(diffuseColor.rgb,cream,ivory),ember,accent);
   relief+=.4*ivory+.24*accent;
   float grain=sin(panel.x*2240.+sin(panel.y*1400.))*sin(panel.y*1950.+panel.z*610.);
   grain*=1.-smoothstep(.0003,.0016,fwidth(panel.x)+fwidth(panel.y));
   shade*=1.-.4*threadLine(seam,1.1)+.13*threadLine(seam-2.1,.58)+.064*grain;
  float topstitch=stitches(seam-3.6,h+panel.x*840.);
  shade*=1.+.26*topstitch-.13*threadLine(seam,3.);
  relief+=.31*topstitch;
   relief+=.14*grain-.43*threadLine(seam,1.3)+.68*zip+.57*hardware;
   float alloy=max(hardware,zip);
   diffuseColor.rgb=mix(diffuseColor.rgb*shade,dyeMetal,alloy);
  `).replace("#include <opaque_fragment>",`
   vec3 eye=normalize(vViewPosition);
   vec3 refl=reflect(-eye,normal);
   float grazing=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
   float softbox=pow(max(0.,dot(refl,normalize(vec3(-.8,.51,.6)))),12.)
                +.7*pow(max(0.,dot(refl,normalize(vec3(.94,.17,.22)))),18.);
   outgoingLight+=vec3(.88,.9,1.)*(softbox*.045+.029*grazing)*${o?"0.08":"1."}*(1.-.66*ivory);
   outgoingLight+=alloy*sqrt(dyeMetal)*(.13+.69*softbox);
   #include <opaque_fragment>`),Ke(i,o?"mesh":"leather","alloy",{jacket:"waist",sleeve:"elbow",shorts:"hip"}[e]),o||(i.fragmentShader=i.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
 roughnessFactor+=.16*ivory-.075*accent;`)),e==="shorts"&&(i.fragmentShader=i.fragmentShader.replace("#include <normal_fragment_begin>",`roughnessFactor+=.145*riseMask;
#include <normal_fragment_begin>`))},r}import*as Ze from"../island/three.module.min.js";var To;function wd(){if(To)return To;let t=document.createElement("canvas");t.width=2048,t.height=1024;let e=t.getContext("2d");e.translate(1024,1024),e.scale(2.56,-1024/340);function o(s,l,a){let c=e.createRadialGradient(s-a*.3,l+a*.35,.1,s,l,a);c.addColorStop(0,"#fffef3"),c.addColorStop(.68,"#ffeabc"),c.addColorStop(1,"#ab824e"),e.fillStyle=c,e.beginPath(),e.arc(s,l,a,0,2*Math.PI),e.fill()}function r(s,l,a,c,d,u){e.save(),e.translate(s,l),e.rotate(a),e.beginPath(),e.moveTo(0,0),e.bezierCurveTo(-c,d*.5,-c*.75,d,0,d),e.bezierCurveTo(c*.75,d,c,d*.5,0,0),e.fillStyle=u,e.fill(),e.strokeStyle="#bb9564",e.lineWidth=.32,e.stroke(),e.beginPath(),e.moveTo(0,0),e.lineTo(0,d*.84),e.stroke(),e.restore()}function i(s,l,a){for(let c=0;c<5;c++)r(s,l,c*1.25664+s,a*.55,a,"#fffcef");o(s,l,a*.32)}function n(s,l,a,c){let d=u=>s+c*u+6*Math.sin(u*7);e.beginPath();for(let u=0;u<=32;u++)e.lineTo(d(u/32),l+a*u/32);e.strokeStyle="#edd7a2",e.lineWidth=.83,e.stroke();for(let u=1;u<=9;u++){let f=u/10,h=u%2?1:-1,g=d(f),p=l+a*f;r(g,p,h*.93,2.65,8,"#e5f4da"),u%3===0?i(g+4*h,p+2,6):o(g+5*h,p+3,1.25)}i(d(1),l+a,7.6)}for(let s of[1,-1]){e.save(),e.scale(s,1);for(let l of[0,180,300]){n(l+13,41,94,43),n(l+75,91,91,-34),n(l+76,210,70,41);for(let a=0;a<6;a++)i(l+13+a*23,267+14*Math.sin(a*.65),3+a%3)}n(103,82,86,11),n(15,183,41,31),e.restore()}for(let s of[42,72,102,132,162,192])o(0,s,2.1);return To=new Ze.CanvasTexture(t),To.colorSpace=Ze.SRGBColorSpace,To.anisotropy=8,To}function Ia(t){let e=t.startsWith("Iris tier"),o=t==="Iris dress",r=t==="Iris boot",i=new Ze.MeshStandardMaterial({side:Ze.DoubleSide,roughness:r?.43:.51,metalness:.035,transparent:e,depthWrite:!e});return i.customProgramCacheKey=()=>t,i.onBeforeCompile=n=>{let s=`varying vec4 lace;
`;n.vertexShader=s+`attribute vec3 weave;
`+n.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   lace=vec4(sin(weave.x),cos(weave.x),weave.yz);`),o&&(n.uniforms.brocade={value:wd()}),n.fragmentShader=s+`uniform sampler2D brocade;
`+n.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float a=atan(lace.x,lace.y),h=lace.z;
   float x=abs(a)*127.324;
   vec3 pearl=vec3(1.,.944,.821),gold=dyeMetal;
   float fres=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);
   float gain=1.,piping=0.;
   ${o?`
    float waist=1032.-58.*exp(-4.3*abs(sin(a)))*max(0.,cos(a));
    float line=h-waist;
    float bust=1186.+.005*pow(abs(x-64.),2.);
    float neck=1290.-13.*exp(-x*.043);
    float front=1.-smoothstep(109.,151.,x);
    float stays=abs(x-(49.+.0014*pow(abs(h-1058.),2.)));
    float seam=min(stays,min(abs(x-132.),x));
    float frame=1.-smoothstep(bust-2.,bust+3.,h);
    float basque=smoothstep(-1.,2.,line);
    float rim=min(abs(line),abs(h-neck));
    float piping2=threadLine(abs(line-6.),1.1)+threadLine(h-neck+5.,.9);
    piping=threadLine(rim,2.3)+.84*piping2+.67*threadLine(h-bust,1.5)*front;
    float bone=threadLine(seam,2.5)*frame*basque;
    float cord=threadLine(seam-2.8,.63)*frame*basque;
    vec4 flowers=texture2D(brocade,vec2(.5+a/6.283185,(h-996.)/340.));
    float motif=flowers.a*basque;
    float cinch=basque*frame;
    float laceV=threadLine(abs(x)-abs(mod(h-1010.,28.)-14.)*1.32,1.32);
    float lacing=laceV*cinch*smoothstep(1014.,1025.,h)*(1.-smoothstep(1154.,1166.,h));
    diffuseColor.rgb=mix(diffuseColor.rgb,dyePanel,cinch*(.89-.33*smoothstep(48.,81.,x)));
    piping=max(piping,max(lacing,cord*cinch));

    diffuseColor.rgb=mix(diffuseColor.rgb,flowers.rgb,motif);
    diffuseColor.rgb=mix(diffuseColor.rgb,pearl,bone*.28+cord*.48);
    gain=lace.w*(.83+.17*basque-.25*exp(-abs(line)/8.)-.11*exp(-abs(h-bust)/5.)*front);
    gain+=.034*cos(12.*a+h*.008)+.026*cos(a*90.)+.04*bone;
    relief=.7*bone+.45*motif+.3*cord;
    if(h<1032.){
     float border=threadLine(h-705.,2.)+threadLine(h-714.+2.*cos(a*48.),1.);
     diffuseColor.rgb=mix(diffuseColor.rgb,pearl,(.33+.5*border)*(1.-smoothstep(-160.,-4.,line)));
    }
   `:e?`
    diffuseColor.rgb=dyeTrim;
    float layer=${Number(t.at(-1)).toFixed(1)};
    float edge=(1.-h)*205.;
    float hem=threadLine(edge-1.7,1.7)+.6*threadLine(edge-6.,.63);
    float buds=threadLine(length(vec2(sin(a*78.)*3.1,edge-10.-2.5*cos(a*52.))),1.);
    hem+=buds*.84;
    float fold=sin(a*(10.+layer)+layer*1.8+.8*h);
    gain=.67+.36*h+.18*fold;
    diffuseColor.rgb=mix(diffuseColor.rgb,pearl,.04+.33*fres+.085*h+.23*(1.-step(.5,layer)));
    float glint=pow(max(0.,cos(a*166.+h*29.)*cos(h*103.+sin(a*11.)*3.)),16.);
    gain+=.3*glint+.049*sin(57.*a+.3*sin(44.*h));
    diffuseColor.a=clamp(.52+.19*fres+.09*fold+.36*hem,.34,.97);
    float arc=14.+8.*cos(a*20.+layer);
    float vine=threadLine(edge-arc,1.25);
    float droplet=threadLine(length(vec2(8.*sin(a*30.),edge-arc-6.)),2.4);
    piping=max(hem,max(.84*vine,droplet));
    diffuseColor.a=max(diffuseColor.a,piping);
    relief=.22*hem;
   `:t==="Iris pearl"?`
    diffuseColor.rgb=pearl;
    gain=1.12-.2*threadLine(abs(h)-1.02,.09);
   `:r?`
    float sole=1.-smoothstep(9.,12.,h);
    float tongue=abs(a)*37.;
    float laceUp=smoothstep(54.,71.,h)*(1.-smoothstep(204.,213.,h));
    float path=abs(mod(h,28.)-14.);
    float laces=threadLine(tongue-path,2.)*laceUp;
    float eye=threadLine(length(vec2(tongue-14.,path-14.)),2.4)*laceUp;
    diffuseColor.rgb=mix(dyeBoot,dyePanel,.05+.64*laces);
    gain=1.-.38*sole-.16*threadLine(tongue-17.,1.)*laceUp-.12*threadLine(h-215.,1.);
    piping=eye+threadLine(h-12.,1.5)+threadLine(h-219.,1.6);
    relief=laces*.96+eye*.44;
   `:`
    float t=h*104.;
    float sash=threadLine(t-28.,7.);
    piping=threadLine(t-2.,1.7)+threadLine(t-102.,1.7)+threadLine(abs(t-28.)-7.,1.);
    gain=.91+.09*sin(9.*a+h*1.4)+.1*sash;
    diffuseColor.rgb=mix(diffuseColor.rgb,pearl,.17+.3*fres+.09*cos(6.*a));
   `}
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(gold,pearl,.13+.31*fres),min(1.,piping));
   diffuseColor.rgb*=gain*(gl_FrontFacing?1.:.8);
   relief+=.35*piping;`),Ke(n,r?"leather":"satin","piping*.48")},i}function Va(t,e,o,r){let{position:i,weave:n}=t.geometry.attributes,s=e.geometry.attributes.position.array,l=e.geometry.attributes.tailorRest.array,a=new Float32Array(i.array.length),c=new Uint32Array(i.count);for(let m=0;m<i.count;m++){let b=n.getZ(m),M=c[m]=3*(Math.floor(b)*144+m%144),v=b%1;for(let x=0;x<3;x++)a[m*3+x]=i.array[m*3+x]-Ze.MathUtils.lerp(l[M+x],l[M+432+x],v)}let d=r?.geometry.attributes,u=new Map;if(d)for(let m=0;m<i.count;m++){let b=n.getZ(m),M=m%144;for(;M+144<d.position.count&&d.weave.getZ(M+144)<b;)M+=144;if(M+144>=d.position.count)continue;let v=d.weave.getZ(M),x=d.weave.getZ(M+144);b>=v&&x>v&&u.set(m,[M,(b-v)/(x-v)])}let f=new Ze.Vector3,h=new Ze.Vector3,g=new Ze.Vector3,p=new Ze.Vector3;return()=>{for(let m=0;m<i.count;m++){let b=c[m],M=n.getZ(m)%1,v=Ze.MathUtils.lerp(s[b],s[b+432],M),x=Ze.MathUtils.lerp(s[b+1],s[b+433],M),y=Ze.MathUtils.lerp(s[b+2],s[b+434],M),w=o(v,x,y);h.set(v,x,y),f.fromArray(a,3*m);let R=f.length();if(g.copy(h).addScaledVector(f,w),u.has(m)&&R>.001){let[P,C]=u.get(m);p.fromBufferAttribute(d.position,P).lerp(f.fromBufferAttribute(d.position,P+144),C),f.fromArray(a,3*m).normalize();let N=p.sub(g).dot(f)+.0022*Ze.MathUtils.smoothstep(R,.001,.012);N>0&&g.addScaledVector(f,Math.min(N,.016))}i.setXYZ(m,g.x,g.y,g.z)}i.needsUpdate=!0,Mo(t.geometry)}}import*as Rt from"../island/three.module.min.js";var qt;function Td(){if(qt)return qt;let t=document.createElement("canvas");t.width=t.height=1024;let e=t.getContext("2d");for(let o=0;o<8;o++)for(let r=0;r<8;r++){let i=17.3*o+r*73.41;if(e.save(),e.translate(128*(r+(o%2?.64:.36))+16*Math.sin(i),128*(o+.5)+26*Math.cos(1.47*i)),e.rotate(.62*Math.sin(i*7)),e.scale(.86+.12*Math.sin(i*5),.86+.09*Math.cos(i)),(o+r)%3!==0){e.save(),e.translate(31,28),e.rotate(i);for(let s=0;s<5;s++)e.rotate(Math.PI*.4),e.fillStyle="#e9a6a0",e.beginPath(),e.ellipse(0,5,2.7,4.9,0,0,Math.PI*2),e.fill();e.fillStyle="#b37a45",e.beginPath(),e.arc(0,0,2.8,0,Math.PI*2),e.fill(),e.restore()}let n=e.createRadialGradient(-8,-8,2,1,1,28);n.addColorStop(0,"#ffb6a0"),n.addColorStop(.58,"#ee6b68"),n.addColorStop(1,"#bd394f"),e.fillStyle=n,e.beginPath(),e.moveTo(0,28),e.bezierCurveTo(-13,24,-35,-18,-9,-19),e.quadraticCurveTo(0,-17,9,-19),e.bezierCurveTo(35,-18,13,24,0,28),e.fill(),e.fillStyle="#ffe3a4";for(let s=0;s<4;s++)for(let l=0;l<5-s;l++)e.beginPath(),e.ellipse((l-(4-s)/2)*7,-7+8*s,1,1.9,.1,0,Math.PI*2),e.fill();for(let s=-2;s<=2;s++)e.save(),e.translate(0,-16),e.rotate(s*.97+.16),e.fillStyle=s%2?"#557841":"#839e55",e.beginPath(),e.moveTo(0,0),e.quadraticCurveTo(-8,-8,0,-16),e.quadraticCurveTo(8,-7,0,0),e.fill(),e.strokeStyle="#b0bc78",e.lineWidth=.85,e.beginPath(),e.moveTo(0,0),e.lineTo(0,-13),e.stroke(),e.restore();e.restore()}return qt=new Rt.CanvasTexture(t),qt.colorSpace=Rt.SRGBColorSpace,qt.wrapS=qt.wrapT=Rt.RepeatWrapping,qt.anisotropy=8,qt}function Ua(t){let e=new Rt.MeshStandardMaterial({side:Rt.DoubleSide,roughness:.78});return e.customProgramCacheKey=()=>t,e.onBeforeCompile=o=>{let r=`varying vec4 cloth;
`;o.vertexShader=r+`attribute vec3 weave;
`+o.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   cloth=vec4(sin(weave.x),cos(weave.x),weave.y,weave.z);`);let i=t==="Berry dress";i&&(o.uniforms.berryPrint={value:Td()}),o.fragmentShader=r+`uniform sampler2D berryPrint;
`+o.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float h=cloth.z;
   float gain=cloth.w;
   ${i?`
    float a=atan(cloth.x,cloth.y)/6.2831853;
    float skirt=1.-step(1070.,h);
    vec2 st=vec2(a*(1.+skirt)+.033*skirt+.009*sin(18.849556*a),(h-689.)/569.);
    if(h>1145.)st=vec2(a+.062,(h-1144.)/540.);
    vec2 dx=dFdx(st),dy=dFdy(st);
    dx.x-=round(dx.x);dy.x-=round(dy.x);
    vec4 fruit=textureGrad(berryPrint,st,dx,dy);
    float band=smoothstep(1069.,1074.,h)*(1.-smoothstep(1143.,1148.,h));
    float clearance=smoothstep(0.,9.,max(1068.-h,h-1149.));
    float ink=fruit.a*clearance*smoothstep(719.,724.,h)*(1.-smoothstep(1261.,1274.,h));
    diffuseColor.rgb=mix(diffuseColor.rgb,fruit.rgb,ink*.95);
    float mm=a*mix(810.,1170.,skirt);
    float warp=cos(a*6.283185*mix(528.,768.,skirt));
    float weft=cos(h*4.2);
    float fine=1.-smoothstep(.36,1.2,fwidth(h)+fwidth(mm));
    float cotton=(warp+weft)*fine;
    float slub=sin(a*6.283185*173.+.06*h)*sin(a*6.283185*48.+.018*h);
    gain+=.034*cotton+.032*slub;
    relief+=.052*cotton+.082*slub;
    // Elastic channels, puckers and double needle stitching on the shirring.
    float channel=abs(mod(h-1073.,12.)-6.);
    float elastic=threadLine(channel,1.);
    float yarn=stitches(channel,mm);
    float gathers=cos(a*6.283185*84.+.48*sin(h*.53));
    gain*=1.+band*(.054*gathers-.14*elastic+.16*yarn-.075);
    relief+=band*(.19*gathers-.32*elastic+.21*yarn);
    float ribbon=threadLine(h-1107.,17.);
    float satin=cos(.13*(h-1107.)+.27*sin(a*125.));
    diffuseColor.rgb=mix(diffuseColor.rgb,dyePanel*(.94+.21*satin),ribbon);
    float edging=threadLine(abs(h-1107.)-13.,.94);
    diffuseColor.rgb=mix(diffuseColor.rgb,dyeMetal,.85*edging);
    relief+=ribbon*.78+edging*.22;
    float border=min(abs(h-1071.),abs(h-1146.));
    gain*=1.-.21*exp(-border*.29);
    float scallop=710.+2.1*cos(a*6.283185*81.);
    float braid=threadLine(h-scallop,.86)+threadLine(h-716.,.59);
    float stitch=stitches(h-704.,mm)+stitches(h-719.,mm);
    float festoon=719.+6.*cos(a*6.283185*36.);
    float flounce=1.-smoothstep(festoon-1.,festoon+1.,h);
    diffuseColor.rgb=mix(diffuseColor.rgb,dyeTrim,flounce);
    float eyelet=threadLine(length(vec2(4.*sin(a*6.283185*72.),h-festoon+6.))-2.,.91);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.97,.86,.72),eyelet);
    relief+=.36*eyelet;
    vec3 accent=dyeDetail;
    diffuseColor.rgb=mix(diffuseColor.rgb,accent,.68*braid);
    gain+=.13*stitch-.18*threadLine(h-703.,1.3);
    relief+=.27*braid+.23*stitch;
    gain*=1.-.13*smoothstep(1268.,1282.,h);
    float trim=smoothstep(1274.,1277.,h);
    diffuseColor.rgb=mix(diffuseColor.rgb,dyeDetail,trim);
   `:t==="Berry frill"?`
    diffuseColor.rgb=mix(dyeDetail,dyeMain,.4*h+.09);
    gain*=1.-.18*smoothstep(.1,.4,h)*(1.-smoothstep(.5,.8,h));
    float lace=threadLine((h-.91)*21.,1.35)+threadLine((h-.09)*21.,1.25);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.88,.8),lace);
    relief+=lace*.35;
   `:`
    diffuseColor.rgb=dyeDetail;
    float across=atan(cloth.x,cloth.y)/6.283185;
    float edge=stitches((abs(fract(across+.07)-.5)-.30)*12.,h*310.);
    gain*=.88+.08*cos(12.56637*across)+.13*edge;
    relief+=edge*.22;`}
   if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb,diffuse, .88);
   diffuseColor.rgb*=gain*(gl_FrontFacing?1.:.59);`),Ke(o)},e}import*as rt from"../island/three.module.min.js";var yt=36,Pt=144,Yt=15,so=2,ve=()=>new rt.Vector3,Ye=rt.MathUtils.smoothstep;function _d(t){let e=t.some(p=>p.name==="Azure shorts"),o=48,r=e?35:29,i=.01,n=e?.74:.8,s=new Float32Array(o*r),l=ve(),a=ve(),c=t[0].skeleton.bones.map(()=>new rt.Matrix4),d=[];function u(p){let{position:m,cosmeticRest:b,skinWeight:M,skinIndex:v}=p.geometry.attributes,x=[];for(let y=0;y<m.count;y++){let w=(b??m).getY(y);w>n-.01&&w<1.085&&x.push(y)}return{mesh:p,position:m,indices:x,skinWeight:M,skinIndex:v}}let f=(p,m)=>o*(1+Math.atan2(p,m)/(Math.PI*2));function h(p){for(s.fill(0);d.length<t.length;)d.push(u(t[d.length]));for(let{mesh:m,position:b,indices:M,skinWeight:v,skinIndex:x}of d){if(!m.visible)continue;let y=m.skeleton;c.forEach((w,R)=>w.multiplyMatrices(p,y.bones[R].matrixWorld).multiply(y.boneInverses[R]).multiply(m.bindMatrix));for(let w of M){Wo(m.geometry.attributes,w,c,l);let R=Math.round((l.y-n)/i);if(R<0||R>=r)continue;let P=l.z+.02,C=Math.round(f(l.x,P)),N=Math.sqrt(l.x*l.x+P*P);for(let S=-2;S<=2;S++)if(R+S>=0&&R+S<r)for(let B=-1;B<=1;B++){let _=(R+S)*o+(C+B)%o;s[_]=Math.max(s[_],N-.004*S*S-.008*B*B)}}}}function g(p,m){let b=(p.y-n)/i;if(b<=0||b>=r-1)return;let M=p.z+.02,v=f(p.x,M),x=Math.floor(v),y=Math.floor(b),w=x%o,R=(w+1)%o,P=y*o,C=v-x,N=s[P+w]*(1-C)+s[P+R]*C,S=s[P+w+o]*(1-C)+s[P+R+o]*C,B=Math.sqrt(p.x*p.x+M*M),_=N+(S-N)*(b-y)+m-B;if(_>0&&B>.01){let L=_/B*Ye(b,0,e?3:5)*(1-Ye(b,r-5,r-2));p.x+=p.x*L,p.z+=M*L}}return{sample:h,project:g}}function Ad(t,e){let o=new Map,r=new Int32Array(t.length),i=[],n=new rt.Triangle,s=ve(),l=ve(),a=ve(),c=ve();for(let u=so;u<Yt;u++)for(let f=0;f<yt;f++){let h=e(u,f),g=e(u,f+1),p=e(u+1,f),m=e(u+1,f+1);i.push([h,g,m,u,f],[h,m,p,u,f])}let d=(u,f,h)=>u+1024*(f+1024*h);return u=>{let f=.054*u,h=.006*u,g=p=>Math.floor(p/f);o.clear();for(let p=0;p<t.length;p++){let{p:m}=t[p],b=d(g(m.x),g(m.y),g(m.z));r[p]=o.get(b)??-1,o.set(b,p)}for(let[p,m,b,M,v]of i){n.a=p.p,n.b=m.p,n.c=b.p;let x=g(Math.min(p.p.x,m.p.x,b.p.x)-h),y=g(Math.max(p.p.x,m.p.x,b.p.x)+h),w=g(Math.min(p.p.y,m.p.y,b.p.y)-h),R=g(Math.max(p.p.y,m.p.y,b.p.y)+h),P=g(Math.min(p.p.z,m.p.z,b.p.z)-h),C=g(Math.max(p.p.z,m.p.z,b.p.z)+h);if(!((y-x+1)*(R-w+1)*(C-P+1)>256))for(let N=x;N<=y;N++)for(let S=w;S<=R;S++)for(let B=P;B<=C;B++)for(let _=o.get(d(N,S,B))??-1;_>=0;_=r[_]){let L=Math.floor(_/yt)+so-M,k=(_%yt-v+yt)%yt;if(L>=-1&&L<=2&&(k<=2||k===yt-1))continue;let T=t[_];n.closestPointToPoint(T.p,s),l.subVectors(T.p,s);let E=l.lengthSq();if(!(E<h*h&&E>1e-14)||!n.getBarycoord(s,a))continue;let V=a.x,D=a.y,H=a.z,G=T.w+p.w*V*V+m.w*D*D+b.w*H*H;if(G<.1)continue;c.copy(T.old).addScaledVector(p.old,-V).addScaledVector(m.old,-D).addScaledVector(b.old,-H);let q=c.dot(l)<0?-1:1;l.multiplyScalar(.68*(q*h/Math.sqrt(E)-1)/G),T.p.addScaledVector(l,T.w),p.p.addScaledVector(l,-V*p.w),m.p.addScaledVector(l,-D*m.w),b.p.addScaledVector(l,-H*b.w)}}}}function Na(t,e,o,r){let i=/^(Star|Scholar|Sun|Kimono|Resort|Royal|Onyx|Azure) dress$/.test(e.name),n=e.name==="Kimono dress"||e.name==="Scholar dress",s=n||e.name==="Sun dress"||e.name==="Onyx dress",l=ve(),a=ve(),c=_d(r),d=U=>t.humanoid.getRawBoneNode(U),u=d("hips"),f=e.skeleton,h=f.boneInverses[f.bones.indexOf(u)],g=e.geometry.attributes.position,p=e.geometry.attributes.weave;if(p.getY(Yt*Pt)!==995||p.getY(so*Pt)!==699)throw Error("Unexpected dress panel layout");let m=new rt.Matrix4,b=new rt.Matrix4,M=ve(),v=["right","left"].map(U=>({ankle:d(U+"Foot"),foot:ve(),fromFoot:ve(),shin:ve(),calf:ve(),thigh:d(U+"UpperLeg"),knee:d(U+"LowerLeg"),finger:d(U+"MiddleDistal"),wrist:d(U+"Hand"),inward:ve(),a:ve(),b:ve(),tip:ve(),fromA:ve(),fromB:ve(),fromTip:ve(),origin:ve(),axis:ve(),hand:ve(),palm:ve(),handAxis:ve(),fromPalm:ve(),end:ve()})),x=[],y=[],w=(U,W)=>x[(U-so)*yt+(W+yt)%yt];for(let U=so;U<=Yt;U++)for(let W=0;W<yt;W++)x.push({index:U*Pt+4*W,rest:ve(),p:ve(),old:ve(),target:ve(),from:ve(),offset:ve(),w:U===Yt?0:1});function R(U,W,oe){U.w+W.w&&y.push({a:U,b:W,k:oe/(U.w+W.w),length:0})}for(let U=so;U<Yt;U++)for(let W=0;W<yt;W++){let oe=w(U,W);R(oe,w(U,W+1),.88),R(oe,w(U+1,W),.95),R(oe,w(U+1,W-1),.24),R(oe,w(U+1,W+1),.24),R(oe,w(U,W+2),.1),U+2<=Yt&&R(oe,w(U+2,W),.19)}let P=Ad(x,w),C=ve(),N=ve(),S=ve(),B=ve(),_=ve(),L=ve(),k=-1,T=!1,E=0,V=1;function D(){for(let U of x)U.rest.fromArray(o,3*U.index);for(let U of y)U.length=U.a.rest.distanceTo(U.b.rest)*V;k=e.userData.fitVersion}let H=ve(),G=ve();function q(U,W,oe){for(let I of v){C.subVectors(U,I.origin);let Q=rt.MathUtils.clamp(C.dot(I.axis),0,.4*V);C.addScaledVector(I.axis,-Q);let A=(.104+e.userData.thighEase+W-.04*Ye(Q/V,.125,.39)-.029*(1-Ye(Q/V,0,.103)))*V,O=C.lengthSq();if(O<A*A&&U.addScaledVector(C,A/Math.sqrt(Math.max(1e-10,O))-1),i){if(C.subVectors(U,I.calf),s&&oe>.002){let Me=rt.MathUtils.clamp(C.dot(I.shin),0,I.shinLength);a.copy(C).addScaledVector(I.shin,-Me);let ne=a.dot(l),se=a.addScaledVector(l,-ne).length()/V,be=(1-Ye(se,.061,.149))*Ye(oe,.002,n?.047:.074),ue=.092+W-.025*Ye(Me/V,.05,.3);U.addScaledVector(l,be*Math.max(0,ue*V-ne)),C.subVectors(U,I.calf)}let te=C.dot(I.shin);if(oe<-.054&&I.shin.z<-.24&&te>-.07*V){H.set(0,-I.shin.z,Math.min(-.1,I.shin.y)).normalize(),G.crossVectors(H,I.shin);let Me=Math.abs(C.dot(G))/V,ne=Ye(-I.shin.z,.24,.6)*Ye(-oe,.054,.13)*(1-Ye(Me,.069,.18))*Ye(te/V,-.07,.045)*(1-Ye((te-I.shinLength)/V,.078,.18)),se=.077+.042*Ye(te/I.shinLength,.49,.86);U.addScaledVector(H,ne*Math.max(0,(se+W)*V-C.dot(H))),C.subVectors(U,I.calf)}let re=rt.MathUtils.clamp(te,0,I.shinLength);C.addScaledVector(I.shin,-re);let le=(.063-.016*Ye(re/V,.19,.36)+W)*V,ge=C.lengthSq();ge<le*le&&U.addScaledVector(C,le/Math.sqrt(Math.max(1e-10,ge))-1)}C.subVectors(U,I.palm);let X=rt.MathUtils.clamp(C.dot(I.handAxis),0,I.handLength);C.addScaledVector(I.handAxis,-X);let $=C.lengthSq(),ee=.052*V;if($<.0144*V*V){let te=C.dot(I.inward),re=Math.sqrt(Math.max(0,$-te*te)),le=1-Ye(re,ee*.48,ee*1.42);U.addScaledVector(I.inward,.62*le*Math.max(0,ee-te))}}U.y=Math.max(.006,U.y)}function J(U,W){for(let I of v)I.origin.lerpVectors(I.fromA,I.a,W),I.axis.lerpVectors(I.fromB,I.b,W).sub(I.origin).normalize(),i&&(I.calf.lerpVectors(I.fromB,I.b,W),I.shin.lerpVectors(I.fromFoot,I.foot,W).sub(I.calf),I.shinLength=I.shin.length(),I.shin.normalize()),I.hand.lerpVectors(I.fromTip,I.tip,W),I.palm.lerpVectors(I.fromPalm,I.end,W),I.handAxis.subVectors(I.hand,I.palm),I.handLength=I.handAxis.length()+.022*V,I.handAxis.normalize(),M.copy(I.palm).applyMatrix4(b),I.inward.set(-M.x,0,-M.z-.02).transformDirection(m);let oe=Math.exp(-7*U)*(E?U/E:1);for(let I of x){if(B.lerpVectors(I.from,I.target,W),!I.w){I.p.copy(B);continue}S.subVectors(I.p,I.old).multiplyScalar(oe).clampLength(0,3.6*U*V),I.old.copy(I.p),I.p.add(S),I.p.y-=9.81*U*U,I.p.lerp(B,U*U*(14+93*Ye(I.rest.y,.825,.995)))}for(let I=0;I<5;I++){for(let{a:Q,b:A,k:O,length:X}of y){C.subVectors(A.p,Q.p);let $=O*(1-X/Math.max(1e-5,C.length()));Q.p.addScaledVector(C,$*Q.w),A.p.addScaledVector(C,-$*A.w)}I===4&&P(V);for(let Q of x)Q.w&&(q(Q.p,.009,Q.rest.z),I===4&&(M.copy(Q.p).applyMatrix4(b),c.project(M,.012),Q.p.copy(M).applyMatrix4(m)))}E=U}let ie=new Float32Array(19*Pt*3);function z(){for(let U of x)U.offset.copy(U.p).applyMatrix4(b).sub(U.rest);for(let U=0;U<=18;U++)for(let W=0;W<Pt;W++){let oe=Math.min(Yt,Math.max(so,U)),I=Math.floor(W/4),Q=W%4/4,A=U*Pt+W;N.fromArray(o,A*3);let O=w(oe,I).offset,X=w(oe,I+1).offset;_.subVectors(X,w(oe,I-1).offset),L.subVectors(w(oe,I+2).offset,O);let $=Q*Q*(3-2*Q);N.addScaledVector(O,1-$).addScaledVector(X,$).addScaledVector(_,.5*Q*(1-Q)*(1-Q)).addScaledVector(L,.5*Q*Q*(Q-1)),U<Yt&&(N.applyMatrix4(m),q(N,.004,o[3*A+2]),N.applyMatrix4(b)),c.project(N,.01),N.toArray(ie,A*3)}for(let U=0;U<19*Pt;U++){let W=Math.floor(U/Pt),oe=U*3;if(N.fromArray(ie,oe),W>=4&&W<=16){let I=Ye(W,4,12)*.24;for(let Q=1;Q<=2;Q++)_.fromArray(ie,oe-Q*Pt*3),L.fromArray(ie,oe+Q*Pt*3),_.add(L).addScaledVector(M.fromArray(ie,oe),-2),N.addScaledVector(_,Q===1?I:I*.39);c.project(N,.006)}g.setXYZ(U,N.x,N.y,N.z)}g.needsUpdate=!0}let F=ve(),Y=ve();function j(U,W,oe){F.set(U,W,oe).applyMatrix4(m);let I=1;for(let Q of v){Y.subVectors(F,Q.palm);let A=rt.MathUtils.clamp(Y.dot(Q.handAxis),0,Q.handLength+.034*V);Y.addScaledVector(Q.handAxis,-A);let O=Y.dot(Q.inward);if(O>.158*V||O<-.06*V)continue;let X=Y.addScaledVector(Q.inward,-O).length()/V,$=1-Ye(X,.038,.13);I=Math.min(I,1-.97*$*(1-Ye(O/V,.045,.158)))}return I}function K(U,W,oe){if(!e.visible){T=!1;return}if(W=W||!T||k!==e.userData.fitVersion,T=!0,!(!U&&!W)){u.updateWorldMatrix(!0,!0),m.multiplyMatrices(u.matrixWorld,h),b.copy(m).invert(),s&&l.set(0,0,1).transformDirection(t.scene.matrixWorld),V=t.scene.scale.x,W&&D(),c.sample(b);for(let I of v)i&&(I.fromFoot.copy(I.foot),I.ankle.getWorldPosition(I.foot)),I.fromA.copy(I.a),I.fromB.copy(I.b),I.fromTip.copy(I.tip),I.fromPalm.copy(I.end),I.thigh.getWorldPosition(I.a),I.knee.getWorldPosition(I.b),I.finger.getWorldPosition(I.tip),I.wrist.getWorldPosition(I.end),I.a.distanceToSquared(I.fromA)>.09&&(W=!0);for(let I of x)I.from.copy(I.target),I.target.copy(I.rest).applyMatrix4(m),W&&(I.from.copy(I.target),I.p.copy(I.target),I.old.copy(I.p));if(W){E=0;for(let I of v)I.fromA.copy(I.a),I.fromB.copy(I.a).add(C.set(0,-.38,0).transformDirection(m).multiplyScalar(.38*V)),i&&I.fromFoot.copy(I.fromB).add(C),I.fromTip.copy(I.tip),I.fromPalm.copy(I.end);for(let I=1;I<=24;I++)J(1/90,Ye(I,0,16))}else{let I=Math.max(1,Math.ceil(U*(oe==="desktop"?30:oe==="island"?60:90)-1e-6));for(let Q=1;Q<=I;Q++)J(U/I,Q/I)}z()}}return{update:K,compress:j}}import*as Z from"../island/three.module.min.js";var nt=[["\u9732\u80A9\u9488\u7EC7\u886B","knit",["#f6dfc2","#edbdc2","#b0cbbd","#94adce","#68455e","#373345"]],["\u9AD8\u8170\u77ED\u88E4","shorts",["#fff8f1","#dabfa8","#a7b6ca","#52678e","#805764","#343342"]],["\u8349\u8393\u540A\u5E26\u88D9","berry",["#fff6ea","#ffc9d3","#b9dacb","#bbd4ec","#c8b4de","#323853"]],["\u8584\u8377\u82B1\u7075\u88D9","irisDress",["#86daca","#85bbe4","#bda2e6","#f2a4b8","#eed6ad","#374673"]],["\u65E5\u8680\u673A\u8F66\u88C5","moto",["#292634","#722338","#42325e","#234958","#523734","#c9c3bc"]],["\u661F\u591C\u66F3\u5C3E\u88D9","starDress",["#182b69","#4a287c","#125661","#772044","#b4906c","#242030"]],["\u7D2B\u591C\u54E5\u7279\u88D9","violetDress",["#573569","#841c3a","#264473","#245e56","#f2ddda","#302837"]]];nt.push(...ua);function Xr(t,e,o){let r=[],i=[],n=e[0].geometry.attributes.position.count;for(let[s,l,a,c,d]of t){let u=new Map;for(let[h,g]of[[s,c],[l,d],[a,1-c-d]]){let p=h<n?h:h-n,{skinIndex:m,skinWeight:b}=e[+(h>=n)].geometry.attributes;for(let M=0;M<4;M++){let v=m.getComponent(p,M);u.set(v,(u.get(v)||0)+Math.max(0,g)*b.getComponent(p,M))}}let f=[...u].sort((h,g)=>g[1]-h[1]);for(let h=0;h<4;h++)r.push(f[h]?.[0]||0),i.push(f[h]?.[1]||0)}o.setAttribute("skinIndex",new Z.Uint16BufferAttribute(r,4)),o.setAttribute("skinWeight",new Z.Float32BufferAttribute(i,4))}function Oa(t,e){let o=Math.round(e/7);for(let r=0;r<t.length/3;r+=e){let i=f=>3*(r+(f+e)%e),n=i(0),s=Z.MathUtils.smoothstep(t[n+1],1.178,1.218);if(!s)continue;let l=-1,a=1;for(let f=2;f<=o;f++)t[i(-f)+2]>t[i(l)+2]&&(l=-f),t[i(f)+2]>t[i(a)+2]&&(a=f);let c=i(l),d=i(a),u=t[d]-t[c];if(!(u<=0))for(let f=l+1;f<a;f++){let h=i(f),g=(f-l)/(a-l),p=4*g*(1-g)*u*.022,m=Z.MathUtils.lerp(t[c+2],t[d+2],g),b=s*Z.MathUtils.smoothstep(m-t[h+2],0,.005);t[h]=Z.MathUtils.lerp(t[h],Z.MathUtils.lerp(t[c],t[d],g),b),t[h+1]=Z.MathUtils.lerp(t[h+1],Z.MathUtils.lerp(t[c+1],t[d+1],g)-p,b),t[h+2]+=s*Math.max(0,m-t[h+2])}}}function Sd(t,e,o,r){let s=u=>e.findIndex((f,h)=>h%144===0&&(o?o[h][1]/1e3:f[1])>=u)*3,l=s(1.15),a=s(1.232),c=s(1.274);if(l<0||a<=l||c<=a)throw Error("Unexpected bodice rings");let d=t.slice();if(r){let u=s(1.36);for(let f=0;f<5;f++){for(let h=c-432;h<u;h++)t[h]+=.205*(d[h-432]+d[h+432]-2*d[h]);d.set(t)}}for(let u=0;u<144;u++){let f=l+3*u,h=a+3*u,g=Z.MathUtils.smoothstep(Math.abs(d[h]),.074,.13),p=Z.MathUtils.smoothstep(d[h+2],-.074,.03);for(let m=f+432;m<h;m+=432){let b=Z.MathUtils.clamp((d[m+1]-d[f+1])/(d[h+1]-d[f+1]),0,1),M=b+b*b*(1-b)*(1.55-.55*b),v=p*(.74+.26*g)*Z.MathUtils.smoothstep(b,0,.33);for(let x of[0,2]){let y=Z.MathUtils.lerp(d[f+x],d[h+x],M);t[m+x]=Z.MathUtils.lerp(d[m+x],y,v)}}}for(let u=0;u<4;u++){d.set(t);for(let f=l+432;f<c;f+=432)for(let h=0;h<144;h++){let g=f+3*h,p=f+3*((h+144-1)%144),m=f+3*((h+1)%144);for(let b=0;b<3;b++){let M=d[g+b];t[g+b]+=.2*(d[p+b]+d[m+b]-2*M)+.125*(d[g+b-432]+d[g+b+432]-2*M)}}}}function Ld(t,e){let o=new Z.MeshStandardMaterial({roughness:t==="shorts"?.74:.88,side:Z.DoubleSide});return o.customProgramCacheKey=()=>t,o.onBeforeCompile=r=>{r.uniforms.garmentMask=e;let i=`varying vec3 yarn,cut,pattern; varying vec2 loopUV;
`;r.vertexShader=i+`uniform vec2 garmentMask; attribute vec3 weave,tailorRest;
`+r.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
    yarn=weave;cut=position;pattern=tailorRest;
    float phase=weave.x*6.283185/${t==="sleeve"?"48.":"104."};
    loopUV=vec2(cos(phase),sin(phase));
    ${t==="shorts"?`
     // Taper only the concealed waistband, keeping the visible hips unchanged.
     float a=atan(position.x/.18,(position.z+.02)/.14);
     float lip= .950+.008*cos(a)-.013*sin(a)+.005*sin(3.*a+.6);
     float tuck=garmentMask.x*smoothstep(lip-.018,lip+.003,position.y);
     transformed.xz*=1.-vec2(.054,.145)*tuck;
    `:""}`),r.fragmentShader=`uniform vec2 garmentMask;
`+i+r.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float u=yarn.x,v=yarn.y;
   float gain=yarn.z;
   ${t==="shorts"?`
    // Hide the waistband beneath the asymmetric hem, leaving a seam allowance.
    float theta=atan(cut.x/.18,(cut.z+.02)/.14);
    float edge= .950+.008*cos(theta)-.013*sin(theta)+.005*sin(3.*theta+.6);
    if(garmentMask.x>.5 && cut.y>edge+.009)discard;
    // Pattern coordinates stay on the original panels when the hips change.
    float x=abs(pattern.x)*1000., y=pattern.y*1000.;
    float hem=abs(v*100.-781.);
    float seam=min(hem,abs(y-1003.));
    float topstitch=stitches(hem-3.,x)+stitches(hem-6.,x);
    float lip=threadLine(hem,1.35);
    float shade=.0;
    float metal=1000.;
    if(pattern.z<-.045){
     // Patch pocket with folded mouth, rounded corners and double topstitch.
     vec2 p=vec2(x-75.,y-886.-.13*x);
     float mouth=p.y-41.;
     float low=-40.+.34*sqrt(p.x*p.x+9.)-p.y;
     vec2 edges=vec2(abs(p.x)-45.+max(0.,-p.y)*.066,max(mouth,low));
     float d=length(max(edges,0.))+min(max(edges.x,edges.y),0.)-3.;
     float inside=1.-smoothstep(-1.,1.,d);
     float stitchUV=abs(edges.x-edges.y);
     float tuck=threadLine(mouth+9.,.8)*inside;
     shade+=.29*exp(-abs(d)*.45)+.105*tuck-.034*inside;
     relief+=1.65*inside+.48*threadLine(d+2.,1.7)-.25*tuck;
     topstitch+=stitches(d+2.4,stitchUV)+stitches(d+5.8,stitchUV)+stitches(mouth+9.,x)*inside;
     float yoke=abs(y-946.-.21*x);
     seam=min(seam,min(x,yoke));
     topstitch+=stitches(x-3.,y)+stitches(yoke-3.,x);
     metal=length(vec2(abs(p.x)-41.,mouth+3.));
    }else if(pattern.z>.008){
     float opening=.69*abs(y-1051.+.85*x+.0019*x*x);
     if(x>55.&&x<143.){
      seam=min(seam,opening);
      topstitch+=stitches(opening-3.,x*1.5)+stitches(opening-6.,x*1.5);
      shade+=.19*exp(-opening*.31);
      relief+=.73*exp(-abs(opening-3.)*.34);
     }
     metal=length(vec2(x-142.,y-892.));
     float fly=abs(length(vec2(max(0.,pattern.x*1000.+3.),max(0.,891.-y)))-19.);
     if(y>850.){
      seam=min(seam,x);
      topstitch+=stitches(x-2.,y);
      if(pattern.x>0.){
       topstitch+=stitches(fly,y+x)+stitches(fly-3.,y+x);
       shade+=.1*threadLine(fly,1.2);
      }
     }
     if(y>1008.)metal=length(vec2(x,y-1019.))*.40;
    }
    float stud=threadLine(metal,3.);
    float sideLine=x-151.+.18*(y-822.);
    float sideFacing=smoothstep(.0,2.,sideLine)*smoothstep(786.,791.,y);
    diffuseColor.rgb=mix(diffuseColor.rgb,dyePanel,sideFacing*.88);
    float cord=max(threadLine(sideLine+4.,1.7),threadLine(hem-6.,1.5));
    diffuseColor.rgb=mix(diffuseColor.rgb,dyeTrim,min(1.,max(.63*cord,.68*topstitch)));
    relief+=.31*cord;
    diffuseColor.rgb=mix(diffuseColor.rgb,dyeMetal*(1.-.62*smoothstep(1.,3.,metal)),stud);
    float groove=threadLine(seam,1.45);
    float twill=cos((pattern.x+pattern.y*.65)*3800.)*(1.-smoothstep(.32,1.2,fwidth(x)+fwidth(y)));
    gain*=.945-shade-.22*groove-.075*lip+.15*min(1.,topstitch)+.044*twill;
    relief+=.06*twill+.29*topstitch-.44*groove+.46*lip+.55*stud;
   `:`
    float rib=${t==="sleeve"?"step(125.,v)":"max(step(284.,v),1.-step(218.,v))"};
    float repeats=${t==="sleeve"?"48.":"104."};
    // Reconstruct the periodic coordinate across the sewn UV seam.
    u=atan(loopUV.y,loopUV.x)*repeats/6.283185;
    float du=length(fwidth(loopUV))*repeats/6.283185;
    float dv=fwidth(v);
    float visible=1.-smoothstep(.24,.76,du);
    float cable=sin(u*.785398)*sin(v*.68);
    float col=u+.11*cable*(1.-rib);
    float flute=cos(col*6.283185);
    float loop=abs(fract(col+.5)-.5);
    float yarnV=cos(6.283185*(v-1.26*loop));
    float stitch=yarnV*(1.-smoothstep(.25,.74,dv+du*.6));
    float strand=cos(col*12.56637)*(1.-smoothstep(.15,.46,du));
    float twist=cos((v+col)*25.13)*(1.-smoothstep(.05,.23,dv+du));
    float knit=visible*((.077+.082*rib)*flute+.045*strand+.067*stitch+.031*twist);
    float binding=${t==="sleeve"?"abs(v-125.)":"min(abs(v-284.),abs(v-218.))"};
    float selvedge=threadLine(binding-1.4,.42);
    float tuckShade=exp(-binding*.83);
    float seamMM=${t==="sleeve"?"abs(loopUV.x)*52.+step(0.,loopUV.y)*20.":"abs(loopUV.x)*142."};
    float joinLine=threadLine(seamMM,1.15);
    gain-=.095*joinLine;
    relief-=.32*joinLine;
    float stripeDistance=${t==="sleeve"?"(v-125.)*4.5":"max((v-284.)*4.5,(218.-v)*4.5)"};
    float ribbon=max(threadLine(stripeDistance-5.,2.45),threadLine(stripeDistance-12.,1.12));
    diffuseColor.rgb=mix(diffuseColor.rgb,dyePanel,ribbon);
    float braidMM=abs(abs(pattern.x)*1000.-60.-12.*sin(v*.47));
    float plait=threadLine(braidMM,3.2)*(1.-rib)*smoothstep(228.,244.,v)*${t==="sleeve"?"0.":"1."};
    relief+=.46*plait;
    gain+=.095*plait;
    gain+=knit*1.15+.024*cable-.022+.12*selvedge-.13*tuckShade;
    relief+=.23*selvedge-.18*tuckShade;
    relief+=knit*1.72+.07*cable;
   `}
   if(!gl_FrontFacing && cut.y>1.18 && abs(cut.x)<.07)gain*=.36;
   diffuseColor.rgb*=max(.16,gain);`),Ke(r,t==="shorts"?"twill":"wool",t==="shorts"?"stud":"0.")},o}function Rd(t){let e=t.geometry,{position:o,skinIndex:r,skinWeight:i}=e.attributes,n=33,s=o.count-n,l=o.clone(),a=r.clone(),c=i.clone(),{bones:d,boneInverses:u}=t.skeleton,f=a.getX(s),h=new Z.Matrix4,g=new Z.Matrix4,p=new Z.Vector3,m=new Z.Vector3,b=new Z.Vector3;for(let v=0;v<o.count;v++)r.setXYZW(v,f,0,0,0),i.setXYZW(v,1,0,0,0);function M(v,x){v.set(0,0,0);for(let y=0;y<4;y++){let w=c.getComponent(x,y);if(!w)continue;let R=a.getComponent(x,y);g.multiplyMatrices(d[R].matrixWorld,u[R]).multiply(t.bindMatrix),v.addScaledVector(b.fromBufferAttribute(l,x).applyMatrix4(g),w)}v.applyMatrix4(h)}return{fit(){l.copyArray(o.array)},update(){if(t.visible){h.multiplyMatrices(d[f].matrixWorld,u[f]).multiply(t.bindMatrix).invert();for(let v=0;v<n;v++){M(p,v),M(m,v+s);for(let x=v;x<o.count;x+=n){let y=(x-v)/s;b.lerpVectors(p,m,y),o.setXYZ(x,b.x,b.y+.002*Math.sin(Math.PI*y),b.z)}}o.needsUpdate=!0,e.computeVertexNormals()}}}}function Ba(t,e,o,r,i,n){let s=e.document||globalThis.document,{ui:l,bake:a}=e,c=r.mask,d=[];t.scene.traverse(A=>{if(!A.isSkinnedMesh)return;let O=["tripo_mat_01a2bc4f","tripo_mat_01a2bc52.002"].indexOf(A.material.name);O>=0&&A.geometry.attributes.position.count===[15593,8293][O]&&(d[O]=A)});for(let A of d)A.renderOrder=7,Object.assign(A.material,{stencilWrite:!0,stencilRef:0,stencilZPass:Z.ReplaceStencilOp});let u=Fs(d,n.pieces,r,Xr,i,o,e.textures),f=d.map(({geometry:{attributes:A}})=>({geometry:{attributes:{position:A.position,skinIndex:A.skinIndex,skinWeight:A.skinWeight.clone()}}})),h=nt.map(([,A,O],X)=>wa(X,A,O)),g=new Map,p=[],m=[],b=[],M=[],v=d.concat(u.meshes.filter(A=>A.geometry.attributes.cosmeticRest.getY(0)<1.085)),x,y,w=[],R=[],P=[],C;function N({name:A,p:O,f:X,uv:$,bind:ee,attach:te}){let re=A.startsWith("Iris"),le=A.startsWith("Star"),ge=A.includes(" tier "),Me=A.startsWith("Moto"),ne=A==="Moto rib",se=A.startsWith("Violet"),[be,ue]=A.split(" "),Ie=["Kimono","Bunny","Scholar","Resort","Winter","Royal","Rose","Onyx"].includes(be),ke=no.findIndex(([we])=>we===be),me=ke>=0,ye=me?7+ke:se?6:le?5:Me?4:re?3:A.startsWith("Berry")?2:+(A==="Cotton twill"),Se=me?ue==="dress":A==="Berry dress"||A==="Iris dress"||A==="Star dress"||A==="Violet dress",_e=Se||A==="Rose bodice",Le=new Z.BufferGeometry;Le.setAttribute("position",new Z.Float32BufferAttribute(O.flat(),3)),Le.setAttribute("weave",new Z.Float32BufferAttribute($.flat(),3)),Le.setAttribute("tailorRest",Le.attributes.position.clone()),Le.setIndex(X);let ot=te&&g.get(ye);ot?Xr(te,[ot],Le):Xr(ee,f,Le);let fe=new Z.SkinnedMesh(Le,te?Ta(ye):me?pa(A):se?ga(A):le?ya(A):Me?ka(A):re?Ia(A):ye===2?Ua(A):Ld(ye?"shorts":A.includes("sleeve")?"sleeve":"knit",c));if(h[ye].install(fe.material),ea(A,fe.material,r.lowerMask),(A==="Cable knit"||_e)&&g.set(ye,fe),fe.name=A,fe.frustumCulled=!1,(A==="Azure shorts"||A==="Cotton twill"||A==="Moto shorts")&&v.push(fe),fe.bind(d[0].skeleton,d[0].bindMatrix),fe.normalizeSkinWeights(),(ye===1||A==="Azure shorts"||A==="Moto shorts"||A==="Moto belt"||A==="Moto crest")&&i(fe),A==="Azure shorts"){let{skinWeight:we,skinIndex:ce}=Le.attributes,Ce=[];for(let he=672;he<O.length;he++)(he%96<=8||he%96>=88)&&Ce.push(he);if(C)for(let he of Ce)we.copyAt(he,C.skinWeight,he),ce.copyAt(he,C.skinIndex,he);C=Le.attributes;let We=[];for(let he=0;he<X.length;he+=3){let de=X[he],ae=X[he+1],Te=X[he+2];Math.min(de,ae,Te)>=672&&[de,ae,Te].every(xe=>xe%96<=8||xe%96>=88)||We.push(de,ae,Te)}Le.setIndex(We)}ne&&(x=fe);let Ut=A==="Moto lapel"||A==="Moto jacket"?Ea(fe,x):null;if(me&&_e||A==="Star dress"||A==="Violet dress"||A==="Star strap"){let we=de=>fe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(de)),ce=we("upperChest"),{skinWeight:Ce,skinIndex:We}=Le.attributes,he=["leftUpperArm","rightUpperArm","leftShoulder","rightShoulder"].map(we);for(let de=0;de<O.length;de++)if(!(O[de][1]<1.19)){if(_e){let[ae,Te]=O[de],xe=Ie?Z.MathUtils.smoothstep(Te,1.286,1.374)*Z.MathUtils.smoothstep(Math.abs(ae),.044,.097):0;if(xe>0)We.setXYZW(de,ce,he[ae>0?2:3],0,0),Ce.setXYZW(de,1-xe,xe,0,0);else for(let Ve=0;Ve<4;Ve++)he.includes(We.getComponent(de,Ve))&&We.setComponent(de,Ve,ce)}else if(de<98){let ae=Z.MathUtils.smoothstep(Math.floor(de/7),1,14),Te=91+de%7;for(let xe=0;xe<3;xe++)We.setComponent(de,xe,We.getComponent(Te,xe)),Ce.setComponent(de,xe,ae*Ce.getComponent(Te,xe));We.setComponent(de,3,ce),Ce.setComponent(de,3,1-ae)}}fe.normalizeSkinWeights()}let lt=me&&["ear","hat","hood","crown","gem"].includes(ue);if(A==="Star pin"||lt){let we=fe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("head"));for(let ce=0;ce<O.length;ce++)Le.attributes.skinIndex.setXYZW(ce,we,0,0,0),Le.attributes.skinWeight.setXYZW(ce,1,0,0,0)}let it,Je=me?["sole","sandal","boot","pump","heel","band"].includes(ue):se&&["pump","sole","heel","band"].includes(A.slice(7));if(Je||A==="Violet sleeve"||me&&ue==="sleeve"){let we=O[0][0]>0?"left":"right",ce=ae=>fe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(we+ae)),Ce=ce(Je?"Foot":"UpperArm"),We=ce(Je?"LowerLeg":"LowerArm"),he=ce("Shoulder"),de=fe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("upperChest"));Ie&&ue==="sleeve"&&(it=Pd(fe,Ce,he),M.push(it));for(let ae=0;ae<O.length;ae++){if(Ie&&ue==="sleeve"&&$[ae][1]<154){let xe=Z.MathUtils.smoothstep($[ae][1],84,154),Ve=Z.MathUtils.smoothstep($[ae][1],55,94);Le.attributes.skinIndex.setXYZW(ae,Ce,he,de,0),Le.attributes.skinWeight.setXYZW(ae,xe,Ve*(1-xe),(1-Ve)*(1-xe),0);continue}let Te=Je?ue==="boot"?Z.MathUtils.smoothstep($[ae][1],62,138):ue==="pump"?Z.MathUtils.smoothstep($[ae][1],1,2):+(ue==="band"):Z.MathUtils.smoothstep($[ae][1],292,392);Le.attributes.skinIndex.setXYZW(ae,Ce,We,0,0),Le.attributes.skinWeight.setXYZW(ae,1-Te,Te,0,0)}}let Nt=A==="Royal mantle"||A==="Violet cap"||A==="Star veil"||re&&["Iris sleeve","Iris ribbon","Iris pearl"].includes(A);if(Nt){let we=O[0][0]>0?"left":"right",ce=fe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(we+"UpperArm"));for(let Ce=0;Ce<O.length;Ce++)Le.attributes.skinIndex.setXYZW(Ce,ce,0,0,0),Le.attributes.skinWeight.setXYZW(Ce,1,0,0,0)}let _o=Se?new Float32Array(O.length*3):null;if(Se||ge){let we=fe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("hips"));for(let ce=0;ce<O.length;ce++)$[ce][1]<=995&&(Le.attributes.skinIndex.setXYZW(ce,we,0,0,0),Le.attributes.skinWeight.setXYZW(ce,1,0,0,0));if(ge)fe.renderOrder=4+Number(A.at(-1)),y.tiers.push(Va(fe,y.lining,y.motion.compress,y.previous)),y.previous=fe;else{let ce=Na(t,fe,_o,v);(re||le||se||be==="Royal"||be==="Onyx")&&(y={lining:fe,motion:ce,tiers:[],last:-1},m.push(y),(le||se)&&(fe.renderOrder=3)),p.push(ce)}}d[0].parent.add(fe),fe.material.transparent||(fe.renderOrder=8,Object.assign(fe.material,{stencilWrite:!0,stencilRef:1,stencilZPass:Z.ReplaceStencilOp}));let qo=Js(nt[ye][1],fe);if(ot){let he=function(de){let ae=de===Ce,Te=ce.position.array,xe=ce.tailorRest.array;for(let Ve=0;Ve<(ae?Ce.length:te.length);Ve++){let Xe=ae?Ce[Ve]:Ve,[Ot,Qt,ht,Zt,Kr]=te[Xe];for(let bt=0;bt<3;bt++)we.array[3*Xe+bt]=O[Xe][bt]+Zt*(Te[Ot*3+bt]-xe[Ot*3+bt])+Kr*(Te[Qt*3+bt]-xe[Qt*3+bt])+(1-Zt-Kr)*(Te[ht*3+bt]-xe[ht*3+bt])}we.needsUpdate=!0},we=Le.attributes.position,ce=ot.geometry.attributes,Ce=[],We=be==="Azure"||be==="Onyx";if((ue==="edging"||We)&&ot.name.endsWith(" dress"))for(let de=0;de<te.length;de++){let[ae,Te,xe]=te[de];(Math.min(ae,Te,xe)<2736||We&&[ae,Te,xe].some(Ve=>{let Xe=ce.tailorRest.getY(Ve);return Xe>1.065&&Xe<1.19}))&&Ce.push(de)}if(Ce.length){let de=-1;b.push(()=>{!fe.visible||de===ce.position.version||(de=ce.position.version,he(Ce),Mo(Le))})}return{slot:ye,mesh:fe,fit:he,cut:qo}}let Ao=o(fe,!1),So=A==="Star veil"?ba(fe):A==="Cable knit"||A==="Gathered sleeve"?Pa(fe,t):La(fe),Ti=Ra(fe,h[ye]),Lo=_a(fe);Lo&&P.push(Lo),So&&R.push(So);let ao=A==="Underarm"?Rd(fe):null;ao&&w.push(ao);let Yo=[],Ro=d[0].geometry.attributes;if(ye!==1&&A!=="Azure shorts"&&!lt&&!Je&&!ge&&!Nt&&!A.endsWith(" boot")&&A!=="Star pin"&&(!Me||ne||A==="Moto sleeve"))for(let we=0;we<O.length;we++){let ce=A==="Cable knit"||_e||ne?Z.MathUtils.smoothstep(O[we][1],1.17,1.216):1;if(!ce)continue;let[Ce,We,he,de,ae]=ee[we];Yo.push({i:we,mix:ce,ids:[Ce,We,he],weights:[de,ae,1-de-ae]})}function _i(we){if(lt)return;if(Ut)return Ut();if(ge)return;Ao(we);let ce=Le.attributes.position.array;if(Nt){let he=.235*we.arms+.15*we.upperArm-.09*we.upperLen;for(let de=0;de<O.length;de++){let[,ae,Te]=O[de],xe=Math.hypot(ae-1.337,Te+.034),Ve=1+he*.04/Math.max(.04,xe);ce[3*de+1]=1.337+(ae-1.337)*Ve,ce[3*de+2]=-.034+(Te+.034)*Ve}}let Ce=Ro.cosmeticRest.array,We=Ro.position.array;for(let{i:he,mix:de,ids:ae,weights:Te}of Yo)for(let xe=0;xe<3;xe++){let Ve=O[he][xe];for(let Xe=0;Xe<3;Xe++){let Ot=ae[Xe],Qt=Ro.position.count;if(Ot<Qt){let ht=Ot*3+xe;Ve+=Te[Xe]*(We[ht]-Ce[ht])}else{let ht=d[1].geometry.attributes,Zt=(Ot-Qt)*3+xe;Ve+=Te[Xe]*(ht.position.array[Zt]-ht.cosmeticRest.array[Zt])}}ce[he*3+xe]+=de*(Ve-ce[he*3+xe])}if(A==="Onyx sleeve")for(let he=0;he<$.length;he++){let[de,ae]=$[he];if(ae<199||ae>400)continue;let Te=.006*(1-Z.MathUtils.smoothstep(Math.abs(ae-340),0,60))*Z.MathUtils.smoothstep(-Math.cos(de),-.35,.8),xe=.008*Z.MathUtils.smoothstep(we.upperArm+we.arms,0,2)*Z.MathUtils.smoothstep(ae,199,228)*(1-Z.MathUtils.smoothstep(ae,315,355)),Ve=.0035*Z.MathUtils.smoothstep(Math.cos(de),.05,.85)*(1-Z.MathUtils.smoothstep(Math.abs(ae-315),0,42)),Xe=Te+xe+Ve;ce[3*he+1]+=Xe*Math.sin(de),ce[3*he+2]+=Xe*Math.cos(de)}if(it?.fit(),ao?.fit(),(A==="Cable knit"||_e||ne)&&(Oa(ce,144),Sd(ce,O,le||se||me?$:null,me),ne&&Ca(ce,We)),A==="Berry frill"&&Oa(ce,432),A==="Berry strap"||A==="Star strap")for(let ae=1;ae<13;ae++)for(let Te=0;Te<21;Te++){let xe=ae/13;ce[ae*7*3+Te]=Z.MathUtils.lerp(ce[Te],ce[273+Te],xe)}if(_e||A==="Berry frill")for(let he=0;he<O.length;he++){let[de,ae,Te]=O[he];Te>.025&&ae>1.224&&(ce[he*3+1]-=(_e?.002:.005)*Math.exp(-((de/.043)**2))*Z.MathUtils.smoothstep(ae,1.224,1.27))}if(Se){for(let he=0;he<O.length;he++){let[de,ae,Te]=O[he];if(ae>=.945)continue;let xe=1-Z.MathUtils.smoothstep(ae,.84,.945),Ve=.052*we.hips+.045*we.pelvis+.022*we.thigh+.018*we.legs;ce[he*3]=Z.MathUtils.lerp(ce[he*3],de*(1+Ve),xe),ce[he*3+2]=Z.MathUtils.lerp(ce[he*3+2],Te*(1+Ve+.04*we.seatDepth),xe)}fe.userData.thighEase=.02*we.legs+.012*we.thigh,fe.userData.fitVersion=(fe.userData.fitVersion||0)+1,_o.set(ce)}}return{slot:ye,mesh:fe,fit:_i,knit:So,trim:Ti,tension:Lo,cut:qo}}let S=[],B=new Set,_=new Map,L=Nr(t,d,u.meshes,S),k=Promise.resolve(),T=0;function E(A,O){if(B.has(A)||e.closed)return;L.restore();let X=O.map(N);for(let $ of X)$.mesh.visible=!1,a||$.mesh.traverse(e.bind),U&&I($,K);S.push(...X),L=Nr(t,d,u.meshes,S),B.add(A)}function V(A,O=!1){return _.has(A)||_.set(A,e.load(A).then(X=>{(O||[K.top,K.bottom,K.full].includes(A))&&E(A,X)}).finally(()=>_.delete(A))),_.get(A)}let D=l&&s.querySelector("#clothes"),H=l&&s.querySelector("#dyes"),G=yi(nt),q=l&&s.querySelector("#peek"),J=l&&s.querySelector("#wearing"),ie=l?[...s.querySelectorAll("#rack button")]:[],z="top";if(l)for(let A of G){let O=A.button=s.createElement("button");O.dataset.key=A.key,O.dataset.slot=A.rack,O.innerHTML=(a?'<canvas width="310" height="192"></canvas>':'<img alt="" width="310" height="192" src="card-'+A.key+"-"+A.rack+'.webp">')+A.name,D.append(O)}let F=nt.map(([A,O,X],$)=>{if(!l)return null;let ee=s.createElement("div");return ee.className="palette",ee.dataset.key=O,ee.innerHTML="<h3>"+A+" \xB7 \u914D\u8272</h3><div>"+X.map((te,re)=>'<button aria-label="'+A+"\u914D\u8272 "+(re+1)+'" style="background:'+te+';border:1px solid #0001"></button>').join("")+"</div>",H.append(ee),ee});function Y(){let A=new Z.WebGLRenderer({alpha:!0,antialias:!0});A.setSize(310,192);let O=new Z.Scene,X=new Z.OrthographicCamera(-.43,.43,.266,-.266,.1,5);O.add(new Z.HemisphereLight(16775930,11641016,1.8));let $=new Z.DirectionalLight(16774633,1.8);$.position.set(-2,4,3),O.add($);for(let{i:ee,button:te,rack:re,key:le}of G){let ge=re==="bottom"&&["roseSet","laceSet"].includes(le),Me=new Z.Group;for(let{mesh:se,slot:be,cut:ue}of S)if(ee===be&&Or(se,ue,re==="top",re==="bottom",re==="full")&&(ge||!/ (sole|sandal|pump|heel|band)$/.test(se.name))&&se.name!=="Underarm"&&se.name!=="Star pin"&&(ge||!se.name.endsWith(" boot"))){let Ie=se.geometry.clone();Ie.computeVertexNormals();let ke=new Z.Mesh(Ie,se.material);for(let me of se.children)ke.add(new Z.Mesh(me.geometry,me.material));if(ke.material.color.set(nt[ee][2][0]),se.name==="Royal mantle"||se.name==="Violet cap"||se.name==="Star veil"||se.name.includes("sleeve")||se.name==="Iris ribbon"||se.name==="Iris pearl"){let me=Math.sign(Ie.attributes.position.getX(0));Ie.translate(-me*.155,-1.34,.034);for(let ye of ke.children)ye.position.set(-me*.155,-1.34,.034);ke.rotation.z=-me*1.23,ke.position.set(me*.155,1.3,-.034)}Me.add(ke)}O.add(Me);let ne=re==="top"&&!["resortSet","azureSet"].includes(le);X.zoom=ge?1.3:re==="bottom"?1.22:ne?le==="bunnySet"?.61:.81:ee>=7?.45:.7,X.updateProjectionMatrix(),X.position.set(0,ge?.14:re==="bottom"?.9:ne?le==="bunnySet"?1.32:1.17:1.04,2),A.render(O,X),te.firstChild.getContext("2d").drawImage(A.domElement,0,0),O.remove(Me),Me.children.forEach(se=>se.geometry.dispose())}A.dispose()}let j=!1,K,U=0,W,oe;if(a){for(let[A,O]of a)E(A,O);Y()}function I(A,O){A.revision!==U&&(A.fit(O),A.knit?.fit(),A.tension?.fit(),A.trim?.(),A.mesh.geometry.computeVertexNormals(),A.revision=U)}function Q(){L.invalidate();let{top:A,bottom:O,full:X}=K,$=re=>Math.max(0,nt.findIndex(([,le])=>le===re)-1);if(c.value.set(+(A==="knit"&&!j),+(O==="shorts"&&!j),j?0:$(X||A)),r.lowerMask.value=j?0:$(X||O),l){for(let Me of ie){let ne=Me.dataset.rack===z;Me.classList.toggle("on",ne),Me.setAttribute("aria-pressed",ne)}s.querySelector("#outerwear").hidden=z==="inner",s.querySelector("#underwear").hidden=z!=="inner",s.querySelector("#undress").disabled=!(A||O||X);let re=s.querySelector("#wearClear");re.disabled=z!=="inner"&&!K[z],re.textContent=z==="inner"?"\u8FD8\u539F\u672C\u7EC4":"\u8131\u4E0B"+ie.find(Me=>Me.dataset.rack===z).textContent,q.setAttribute("aria-pressed",j),q.textContent=j?"\u6062\u590D\u5916\u88C5\u9884\u89C8":"\u4EC5\u9884\u89C8\u5185\u8863",J.replaceChildren();for(let Me of G){let ne=K[Me.rack]===Me.key;if(Me.button.hidden=Me.rack!==z,Me.button.classList.toggle("on",ne),Me.button.setAttribute("aria-pressed",ne),ne){let se=s.createElement("button");se.textContent=Me.name,se.ariaLabel="\u8131\u4E0B"+Me.name,se.onclick=Me.button.onclick,J.append(se)}}let le=G.filter(Me=>Me.key===K[z]),ge=s.querySelector("#outfit");ge.hidden=z==="full"||le.length===2&&A===O,ge.textContent=le.length===2?"\u642D\u914D\u540C\u6B3E"+(z==="top"?"\u4E0B\u88C5":"\u4E0A\u88C5"):"\u7A7F\u4E0A\u9488\u7EC7\u77ED\u88E4\u5957\u88C5"}F.forEach((re,le)=>{let[,ge]=nt[le],Me=Xt.some(be=>K[be]===ge),ne=K[ge+"Tone"];re?.querySelectorAll("div button").forEach((be,ue)=>be.setAttribute("aria-pressed",ue===ne));let se=h[le].apply(K,ne);if(ge==="moto"&&(r.stocking.value.copy(h[le].uniforms.dyeStocking.value),r.weltGold.value.copy(h[le].uniforms.dyeMetal.value)),le>=7&&(O===ge||X===ge)){let be=h[le].uniforms;r.setPanel.value.copy(be.dyePanel.value),r.setTrim.value.copy(be.dyeTrim.value)}if(ge==="onyxSet"&&(r.onyxSock.value.copy(h[le].uniforms.dyeStocking.value),r.onyxWelt.value.copy(h[le].uniforms.dyeBelt.value)),ge==="violetDress"&&(r.violetSock.value.copy(h[le].uniforms.dyeStocking.value),r.violetMetal.value.copy(h[le].uniforms.dyeMetal.value)),ge==="starDress"&&(r.starSock.value.copy(h[le].uniforms.dyeStocking.value),r.starLight.value.copy(h[le].uniforms.dyeBelt.value)),re&&(re.hidden=!Me),re&&Me){let be=G.filter(ue=>ue.key===ge&&K[ue.rack]===ge).map(ue=>ue.name);re.querySelector("h3").textContent=(be.length>1?nt[le][0]:be[0])+" \xB7 \u914D\u8272"}for(let be of S)if(be.slot===le){let{mesh:ue}=be;Me&&U&&I(be,K),ue.visible=Me&&!j&&Or(ue,be.cut,A===ge,O===ge,X===ge),be.cut==="sandals"&&O&&(ue.visible=!1),ue.material.color.copy(se)}}),u.show(K);let ee=++T,te=[...new Set([A,O,X].filter(re=>re&&!B.has(re)))];te.length?(k=Promise.all(te.map(re=>V(re))).then(()=>{if(!e.closed&&T===ee)Q();else if(!e.closed)return k}),e.wait?.(k)):(k=Promise.resolve(),oe?.())}return{ready:()=>k,preload:({top:A,bottom:O,full:X})=>Promise.all([...new Set([A,O,X])].filter($=>$&&!B.has($)).map($=>V($,!0))),prepare(A){oe=A(S),oe()},clear:()=>W(),inner(){u.show(K),L.invalidate()},init(A,O){if(K=A,!l)return;let X=(ee,te=!0)=>{Object.assign(K,ee),Q(),te&&O()},$={top:"",bottom:"",full:""};for(let ee of ie)ee.onclick=()=>{z=ee.dataset.rack,j=!1,Q()};q.onclick=()=>{j=!j,Q()};for(let ee of G){let{key:te,rack:re,button:le}=ee;le.onclick=()=>{j=!1,K[re]===te?X({[re]:""}):X(re==="full"?{...$,full:te}:{full:"",[re]:te})}}F.forEach((ee,te)=>{let re=nt[te][1];ee.querySelectorAll("div button").forEach((le,ge)=>le.onclick=()=>X({...h[te].reset,[re+"Tone"]:ge})),h[te].mount(ee,X,O)}),s.querySelector("#outfit").onclick=()=>{let ee=K[z],te=G.filter(re=>re.key===ee).length===2;X({full:"",top:te?ee:"knit",bottom:te?ee:"shorts"})},s.querySelector("#undress").onclick=()=>{j=!1,X($)},W=()=>X({[z]:""})},drape(A,O,X){let $=L.dirty||A>0||O;$&&L.restore();for(let ee of p)ee.update(A,O,X);for(let ee of M)ee.update();K.top==="knit"&&!j&&t.humanoid.getRawBoneNode("hips").updateWorldMatrix(!0,!0);for(let ee of R)ee.update(A,O);$&&L.solve(P,A,O);for(let ee of m){let te=ee.lining;if(!te.visible){ee.last=-1;continue}if($||ee.last!==te.userData.fitVersion){for(let re of ee.tiers)re();ee.last=te.userData.fitVersion}}for(let ee of b)ee();if(K.top==="knit"&&!j)for(let ee of w)ee.update()},load(A,O){K=A;for(let X of h)X.load(A,O);for(let[,X,$]of nt){let ee=O[X+"Tone"]??(X==="irisDress"?O.irisTone:void 0);A[X+"Tone"]=Number.isInteger(ee)&&$[ee]?ee:0}$s(A,O,nt,G),Q()},fit(A){L.restore(),L.invalidate(),U++,u.fit(A);for(let O of S)O.mesh.visible&&I(O,A)},hide(A){j!==A&&(j=A,Q())}}}function Pd(t,e,o){let{position:r,weave:i,skinWeight:n}=t.geometry.attributes,{bones:s,boneInverses:l}=t.skeleton,a=0;for(;a<i.count&&i.getY(a)<154;)a++;let c=new Float32Array(a*3),d=new Z.Matrix4,u=new Z.Matrix4,f=new Z.Vector3,h=new Z.Vector3,g=new Z.Vector3,p=new Z.Matrix3,m=null;return{fit(){c.set(r.array.subarray(0,c.length)),m=null},update(){if(t.visible&&(s[e].updateWorldMatrix(!0,!1),d.multiplyMatrices(s[e].matrixWorld,l[e]),u.multiplyMatrices(s[o].matrixWorld,l[o]),d.premultiply(u.invert()),!m?.equals(d))){m??=new Z.Matrix4,m.copy(d),p.setFromMatrix4(d);for(let b=0;b<a;b++){let M=n.getX(b);if(!M)continue;let v=b*3;f.set(0,c[v+1]-1.338,c[v+2]+.034),h.copy(f).applyMatrix3(p);let y=Z.MathUtils.lerp(f.length(),h.length(),M)/Math.max(.001,g.lerpVectors(f,h,M).length())-1,w=Math.min(.39,Math.max(0,y))*Z.MathUtils.smoothstep(f.y,-.022,.027);r.setXYZ(b,c[v],c[v+1]+w*f.y,c[v+2]+w*f.z)}r.needsUpdate=!0,t.geometry.computeVertexNormals()}}}}import*as Ne from"../island/three.module.min.js";function Da(){let t={value:new Ne.Vector4},e={value:new Ne.Vector4},o={value:new Ne.Vector4},r={value:new Ne.Vector4},i={value:new Ne.Vector4},n={value:new Ne.Vector4},s={value:new Ne.Color},l={value:new Ne.Color},a={value:new Ne.Color},c={value:new Ne.Color},d={value:new Ne.Color},u={value:new Ne.Color},f={value:new Ne.Color},h={value:new Ne.Color},g={value:new Ne.Color("#302538")},p={value:new Ne.Color("#ebb96b")},m={value:new Ne.Vector3},b={value:0},M={value:new Ne.Vector3};function v(y,w){let R=y.geometry,P=y.material;if(w){let{position:S,normal:B}=R.attributes,_=new Ne.Vector3,L=new Ne.Vector3;for(let k=0;k<S.count;k++){let T=S.getX(k),E=S.getY(k),V=S.getZ(k),D=(1-Ne.MathUtils.smoothstep(Math.hypot(T/.027,(E-1.448)/.014),.47,1))*Ne.MathUtils.smoothstep(V,.046,.057);D&&(_.fromBufferAttribute(B,k).lerp(L.set(T*8,-.17,1).normalize(),.87*D).normalize(),B.setXYZ(k,_.x,_.y,_.z))}}R.setAttribute("cosmeticRest",R.attributes.position.clone());let C=P.onBeforeCompile.bind(P),N=P.customProgramCacheKey();P.customProgramCacheKey=()=>N+(w?"cosmeticFace":"skin"),P.onBeforeCompile=(S,B)=>{C(S,B),Object.assign(S.uniforms,{onyxSock:a,onyxWelt:c,setPanel:s,setTrim:l,stocking:g,weltGold:p,starSock:f,starLight:h,violetSock:d,violetMetal:u,lowerMask:b,outerMask:m,skinTone:t,lipTone:e,cheekTone:o,lidTone:r,makeupDetail:M});let _=`varying vec3 makeupPos;
`;S.vertexShader=`attribute vec3 cosmeticRest;
`+_+S.vertexShader.replace("void main() {","void main() { makeupPos=cosmeticRest;");let L="material.shadingShift = shadingShiftFactor;";S.fragmentShader=_+`uniform float lowerMask; uniform vec3 outerMask,onyxSock,onyxWelt,setPanel,setTrim,stocking,weltGold,starSock,starLight,violetSock,violetMetal; uniform vec4 skinTone,lipTone,cheekTone,lidTone; uniform vec3 makeupDetail;
`+S.fragmentShader.replace(L,`
    vec3 base=diffuseColor.rgb;
    vec3 paint=base;
    float isSkin=smoothstep(.035,.14,base.r-base.b)*smoothstep(.10,.36,base.r);
    vec2 p=vec2(abs(makeupPos.x),makeupPos.y);
    ${w?"isSkin*=smoothstep(.88,1.1,length((p-vec2(.034,1.502))/vec2(.019,.0065)));":""}
    paint*=mix(vec3(1.),skinTone.rgb/vec3(.93,.62,.55),isSkin*skinTone.a);
    ${w?Cd:Ed}
    material.shadeColor*=clamp(paint/max(base,vec3(.002)),vec3(.04),vec3(4.));
    material.diffuseColor=paint;
    diffuseColor.rgb=paint;
    ${L}`)},P.needsUpdate=!0}function x(y,w,R){let P=new Ne.Color(w||"#ffffff");y.value.set(P.r,P.g,P.b,w?R:0)}return{mask:m,lowerMask:b,onyxSock:a,onyxWelt:c,setPanel:s,setTrim:l,stocking:g,weltGold:p,starSock:f,starLight:h,violetSock:d,violetMetal:u,top:i,bottom:n,skin:t,apply:v,update(y){x(i,y.topColor,1),x(n,y.bottomColor,1),x(t,y.skin,1),x(e,y.lipColor,.5+.5*y.lipAlpha),x(o,y.blush,.5+.5*y.blushAlpha),x(r,y.shadow,.5+.5*y.shadowAlpha),M.value.set(y.gloss,y.blushSize,y.blushY)}}}var Cd=`
 if(makeupPos.z>.015){
  float cheekMask=1.-smoothstep(.12,1.,length((p-vec2(.044,1.481+.009*makeupDetail.z))/vec2(.025,.012))/(1.+makeupDetail.y*.35));
  paint=mix(paint,cheekTone.rgb*base.r,.52*cheekTone.a*cheekMask);
  float lid=1.-smoothstep(.1,1.,length((p-vec2(.035,1.512))/vec2(.025,.009)));
  paint=mix(paint,lidTone.rgb*base.r,.72*lidTone.a*lid*smoothstep(.05,.057,makeupPos.z));
  float across=p.x/.017;
  float line=1.4495+.0008*across*across;
  float h=(p.y-line)/(p.y>line?.0035:.005);
  float lips=1.-smoothstep(.57,1.12,length(vec2(across,h)));
  float opening=1.-smoothstep(.00025,.00095,abs(p.y-line));
  float shine=exp(-pow(abs(h+.45)*8.,2.))*(1.-smoothstep(.06,.62,across));
  vec3 pigment=lipTone.rgb*(.56+.56*base.r);
  paint=mix(paint,pigment,lipTone.a*lips*(1.-.87*opening));
  paint+=vec3(.32,.22,.20)*shine*max(0.,makeupDetail.x)*lips;
 }
`,Ed=`
 // The open skirt can expose the thighs and the pelvis from below.
 // Only the closed, fitted bodice may mask the torso.
 if(lowerMask>1.5 && lowerMask<5.5 && p.y<(lowerMask>4.5?.088:.211))discard;
 float outfit=lowerMask;
 if((outfit==13.||outfit==14.||outfit==16.)&&p.y<.088)discard;
 if((outfit==7.||outfit==9.)&&p.y<.107)discard;
 if((outfit==8.||outfit==12.)&&p.y<.207)discard;
 if((outerMask.z==4.||outerMask.z==5.) && makeupPos.z<-.015 && p.x<.125 && p.y>1.053 && p.y<1.213)discard;
 if(outerMask.z==5. && p.y<.954){
  // Two angled garters, a suspension tab and a filigree rosette per leg.
  float x=(p.x-.082)*1000.,y=p.y*1000.;
  float front=smoothstep(-.05,.024,makeupPos.z);
  float welt=682.-y+6.*cos(x*.021);
  float edge=1.-clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.);
  float shaft=1.-smoothstep(-.85,.85,-welt);
  paint=mix(paint,mix(violetSock,paint,.076)*(1.-.76*edge),shaft);
  float bands=abs(abs(y-734.+.23*abs(x-6.))-.10*abs(x-6.));
  float tie=abs(x-6.-.072*(y-735.));
  float garter=(1.-smoothstep(2.5,4.,bands));
  garter=max(garter,front*(1.-smoothstep(2.5,4.,tie))*smoothstep(665.,683.,y));
  garter=max(garter,1.-smoothstep(9.,11.,abs(welt-10.)));
  vec2 d=vec2(x-6.,y-734.);
  float jewel=length(d);
  float flower=1.-smoothstep(12.,14.,jewel-3.*cos(7.*atan(d.y,d.x+.0001)));
  paint=mix(paint,violetSock*.49,max(garter,flower*front));
  float glint=1.-smoothstep(.55,1.65,abs(jewel-5.));
  paint+=violetMetal*(glint+.2*flower)*front*.54;
 }
 if(outerMask.z>3.5 && outerMask.z<4.5 && p.y<.817){
  float stockingAngle=atan(p.x-.084,makeupPos.z+.022);
  vec2 tile=vec2(stockingAngle*1.27324,p.y*13.);
  tile.x+=.44*floor(tile.y);
  vec2 local=fract(tile)-.5;
  float ray=atan(local.y,local.x+.00001);
  float flare=pow(abs(cos(2.*ray)),12.)+.48*pow(abs(sin(2.*ray)),16.);
  float sparkle=1.-smoothstep(.022,.052,length(local)-.11*flare);
  sparkle*=.56+.38*sin(floor(tile.x)*9.+floor(tile.y)*12.42);
  float edge=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);
  paint=mix(paint,starSock,.48+.35*edge);
  paint+=starLight*(.4*sparkle+.11*edge);
 }
 if(outerMask.z>2.5 && outerMask.z<3.5){

  if(p.x>.106 && p.x<.15 && p.y>1.14 && p.y<1.284)discard;
  if(p.x>.099 && p.x<.558 && p.y>1.283 && p.y<1.395)discard;
 }
 if(outfit==3.){
  if(p.y>.80 && p.y<.932)discard;
  // Bias-cut stocking edge, measured in bind space on each thigh.
  float welt=.696+.19*(p.x-.085)-p.y;
  if(welt>0.){
   float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),1.6);
   vec3 n=normalize(vNormal);
   float band=pow(max(0.,dot(n,normalize(vec3(-.42,.2,1.)))),8.);
   paint=mix(stocking*.85+.038*paint,stocking*.17,sqrt(rim));
   paint+=band*vec3(.034,.026,.042);
   float trim=1.-smoothstep(.017,.019,welt);
   paint=mix(paint,stocking*.32,trim);
   float cord=1.-smoothstep(.001,.0025,abs(welt-.005));
   paint=mix(paint,weltGold,cord*.82);
  }
 }
 // The sheer moto top needs the body and its base layer behind the net.
 bool dressMask=outerMask.z>.5 && outerMask.z<2.5;
 if(dressMask && p.y>1.065 && p.y<1.15)discard;
 if(dressMask && p.y>1.16 && p.y<1.302 && p.x<.145 && makeupPos.z>.077 && base.r-base.b<.095)discard;
 if((outerMask.x>.5||dressMask) && ((p.x<.148 && p.y>(dressMask?1.065:.981) && p.y<1.275+.018*smoothstep(.012,.062,makeupPos.z)-(dressMask?.046:.044)*(1.-smoothstep(.009,.026,p.x))*smoothstep(.01,.045,makeupPos.z)) || (outerMask.x>.5 && p.x>=.174 && p.x<.566 && p.y>1.28)))discard;
 if(outfit==16. && p.y>.777 && p.y<.941)discard;
 if(outerMask.y>.5 && p.y>.771 && p.y<1.027)discard;
 // The original VRM atlas contains both underwear and skin. Replace the
 // whole sewn region, not just the grey pixels along the former bindings.
 float bust=smoothstep(1.145,1.173,p.y)*(1.-smoothstep(1.306,1.331,p.y))*(1.-smoothstep(.144,.166,p.x));
 float hips=smoothstep(.744,.837,p.y)*(1.-smoothstep(1.024,1.052,p.y));
 float hipShade=.80+.16*smoothstep(.815,.967,p.y)+.045*smoothstep(.02,.14,p.x);
 hipShade-=.105*(1.-smoothstep(.015,.08,p.x))*(1.-smoothstep(.85,.93,p.y));
 float clean=max(bust,hips);
 vec3 neutral=mix(vec3(.89,.47,.393),vec3(.972,.606,.532),smoothstep(.824,.999,p.y));
 neutral*=mix(1.,hipShade,hips);
 // Linear atlas samples below the bust and at the clavicle include
 // the VRM's 0.8 base factor. Both MToon channels use the same atlas.
 vec3 torso=mix(vec3(.779,.472,.395),vec3(.786,.521,.472),smoothstep(1.14,1.325,p.y));
 neutral=mix(neutral,torso,step(1.1,p.y));
 neutral*=mix(vec3(1.),skinTone.rgb/vec3(.93,.62,.55),skinTone.a);
 paint=mix(paint,neutral,clean);
 material.shadeColor=mix(material.shadeColor,neutral*mix(vec3(.77,.70,.77),vec3(.512/.8),step(1.1,p.y)),clean);
 base=mix(base,neutral,clean);
 if(outfit==7.&&p.y<.695){
  paint=mix(vec3(.91,.83,.79),setTrim,.18);
  paint*=.98+.02*cos(p.y*220.);
  float topMM=695.-1000.*p.y;
  paint=mix(paint,setPanel,.82*(1.-smoothstep(1.,2.,abs(abs(topMM-14.)-6.))));
 }
 if(outfit==8.&&p.y<.99)paint=setPanel*.34;
 if(outfit==12.&&p.y<.30){
  float rib=cos(atan(p.x-.056,makeupPos.z+.048)*32.);
  paint=vec3(.89,.77,.65)*(.94+.045*rib);
  paint=mix(paint,setTrim,.83*(1.-smoothstep(.003,.005,abs(abs(p.y-.283)-.007))));
 }
 if(outfit==15.&&p.y<.106)discard;
 if(outfit==15.&&p.y<.888){
  float u=atan(p.x-.084,makeupPos.z+.039);
  float y=p.y*1000.;
  float rim=681.-y+3.*cos(19.*u);
  float suspension=1.-smoothstep(5.,6.5,abs((p.x-.095)*1000.-.075*(y-656.)));
  suspension*=smoothstep(-.018,.013,makeupPos.z);
  if(rim>=0.){
   vec2 thread=vec2(u*12.,y*.21);
   float weave=min(abs(sin(thread.x+thread.y)),abs(sin(thread.x-thread.y)));
   float lattice=1.-smoothstep(.08,.32,weave);
   vec2 pet=fract(vec2(u*1.91,y/49.))-.5;
   float blossom=1.-smoothstep(.19,.24,length(pet)-.066*cos(6.*atan(pet.y,pet.x+.0001)));
   float gloss=abs(dot(normalize(vNormal),normalize(vViewPosition)));
   float tint=(.033+.096*gloss)*(1.-.53*lattice)*(1.-.78*blossom);
   paint=mix(onyxSock,paint,tint)*(.51+.49*gloss);
   if(rim<29.)paint=mix(onyxSock,paint,.28);
   if(abs(y-655.)<8.)paint=onyxWelt;
  }else paint=mix(paint,onyxWelt*.68,suspension);
 }
 // Self-supporting garters. The two suspender ends meet a closed cuff
 // around each thigh, independent of the cut and height of the briefs.
 if((outfit==14.||outfit==9.)&&p.y<.81){
  bool rose=outfit==14.;
  float x=(p.x-.086)*1000.,y=p.y*1000.;
  float a=atan(x,makeupPos.z*1000.+22.);
  float top=rose?768.-.16*x:753.-.11*x;
  float welt=rose?697.-.27*x:661.+4.*cos(6.*a);
  float h=y-welt,t=y-top;
  float u=abs(x)-43.+.08*t;
  float rim=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
  float fade=smoothstep(.009,.048,abs(makeupPos.z+.022));
  float lace=cos(a*30.)*cos(t*.72);
  float edge=abs(t)-10.-2.4*cos(a*30.);
  float strap=(1.-smoothstep(2.8,4.2,abs(u)))*fade*step(0.,h)*step(t,0.);
  if(h<0.)paint=mix(setPanel*(rose?.57:.86),paint,.075)*(1.-.72*rim);
  float band=max(1.-smoothstep(8.,9.5,abs(h)),1.-smoothstep(-.8,.9,edge));
  float trace=max(1.-smoothstep(.35,1.3,abs(abs(t)-7.)),1.-smoothstep(.4,1.3,abs(abs(h)-6.)));
  vec3 satin=setPanel*(.79+.12*lace+.22*trace);
  paint=mix(paint,satin,max(band,strap));
  float clasp=max(abs(u)-5.,abs(t+3.)-4.);
  float buckle=fade*(1.-smoothstep(.5,1.6,abs(clasp)));
  paint=mix(paint,setTrim*.67+vec3(.2,.127,.056),max(buckle,.46*trace));
  float seam=1.-smoothstep(.9,2.,abs(x-4.));
  paint=mix(paint,setTrim,.44*seam*(1.-smoothstep(-.08,-.03,makeupPos.z))*step(h,-9.));
 }
`;import*as Qe from"../island/three.module.min.js";var wi={face:{\u8F6E\u5ED3:{width:"\u8138\u578B\u5BBD\u5EA6",cheek:"\u98A7\u9AA8\u5BBD\u5EA6",fullness:"\u8138\u988A\u9971\u6EE1",jaw:"\u4E0B\u988C\u5BBD\u5EA6",chin:"\u4E0B\u5DF4\u957F\u5EA6",chinWidth:"\u4E0B\u5DF4\u5BBD\u5EA6",profile:"\u4E0B\u5DF4\u524D\u7A81"},\u7709\u773C:{eyes:"\u773C\u775B\u5927\u5C0F",spacing:"\u773C\u95F4\u8DDD",eyeY:"\u773C\u775B\u9AD8\u5EA6",opening:"\u773C\u88C2\u9AD8\u5EA6",tilt:"\u773C\u5C3E\u4E0A\u626C",browY:"\u7709\u6BDB\u9AD8\u5EA6",browTilt:"\u7709\u5C3E\u89D2\u5EA6"},\u9F3B\u90E8:{nose:"\u9F3B\u6881\u9AD8\u5EA6",bridge:"\u9F3B\u6881\u5BBD\u5EA6",noseY:"\u9F3B\u5B50\u4F4D\u7F6E",tip:"\u9F3B\u5C16\u524D\u7A81",wing:"\u9F3B\u7FFC\u5BBD\u5EA6"},\u5634\u5507:{mouth:"\u5634\u5DF4\u5BBD\u5EA6",mouthY:"\u5634\u5DF4\u4F4D\u7F6E",smile:"\u5634\u89D2\u4E0A\u626C",lips:"\u5634\u5507\u539A\u5EA6",pout:"\u5634\u5507\u524D\u7A81"},\u773C\u8272:{},\u5934\u53D1:{sway:"\u53D1\u4E1D\u6446\u52A8",fade:"\u6E10\u53D8\u8D77\u70B9",blend:"\u8FC7\u6E21\u8303\u56F4"}},makeup:{\u80A4\u8272:{},\u5507\u5986:{lipAlpha:"\u5507\u5986\u6D53\u5EA6",gloss:"\u5507\u90E8\u5149\u6CFD"},\u816E\u7EA2:{blushAlpha:"\u816E\u7EA2\u6D53\u5EA6",blushSize:"\u816E\u7EA2\u8303\u56F4",blushY:"\u816E\u7EA2\u4F4D\u7F6E"},\u773C\u5F71:{shadowAlpha:"\u773C\u5F71\u6D53\u5EA6"}},clothes:{\u4E0A\u88C5:{},\u4E0B\u88C5:{}},body:{\u6BD4\u4F8B:{height:"\u8EAB\u9AD8",shoulder:"\u80A9\u5BBD",waist:"\u8170\u56F4",length:"\u817F\u957F",ratio:"\u4E0A\u4E0B\u8EAB\u6BD4",pelvis:"\u80EF\u5BBD",belly:"\u8179\u90E8\u9971\u6EE1",depth:"\u8179\u90E8\u539A\u5EA6"},\u4E0A\u8EAB:{chest:"\u80F8\u90E8\u5927\u5C0F",bustY:"\u80F8\u90E8\u9AD8\u5EA6",bustWidth:"\u80F8\u90E8\u5BBD\u5EA6",arms:"\u80F3\u818A\u7C97\u7EC6",upperArm:"\u4E0A\u81C2\u7C97\u7EC6",forearm:"\u524D\u81C2\u7C97\u7EC6",wrist:"\u624B\u8155\u7C97\u7EC6",upperLen:"\u4E0A\u81C2\u957F\u5EA6",foreLen:"\u4E0B\u81C2\u957F\u5EA6"},\u4E0B\u8EAB:{hips:"\u81C0\u90E8\u5927\u5C0F",seatY:"\u81C0\u90E8\u9AD8\u5EA6",seatDepth:"\u81C0\u90E8\u540E\u7A81",legs:"\u817F\u90E8\u7C97\u7EC6",thigh:"\u5927\u817F\u7C97\u7EC6",calf:"\u5C0F\u817F\u7C97\u7EC6",ankle:"\u811A\u8E1D\u7C97\u7EC6",thighLen:"\u5927\u817F\u957F\u5EA6",shinLen:"\u5C0F\u817F\u957F\u5EA6"}}},qr={topShape:["M3 9Q9 7 16 10Q23 7 29 9L28 19H4Z","M6 10V2H8V8Q11 7 16 11Q21 7 24 8V2H26V10L29 13L27 20H5L3 13Z","M8 2H12Q12 9 16 9Q20 9 20 2H24Q24 9 29 12L27 21H5L3 12Q8 9 8 2","M3 6Q9 2 16 7Q23 2 29 6L26 18L16 22L6 18Z","M2 17H30V19H2Z M3 16L9 3L15 16Z M17 16L23 3L29 16Z","M4 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M18 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0","M3 17L9 2Q11 11 16 15Q21 11 23 2L29 17Q26 22 22 19Q19 22 16 19Q13 22 10 19Q6 22 3 17Z","M5 11V2H7V8L14 13L10 16L14 20H4ZM27 11V2H25V8L18 13L22 16L18 20H28ZM12 12L20 19V21L12 14ZM20 12L12 19V21L20 14Z","M3 6Q6 1 10 5Q13 2 16 7Q19 2 22 5Q26 1 29 6L26 18L16 22L6 18Z"],bottomShape:["M2 6Q16 14 30 6L29 9Q21 11 18 19H14Q11 11 3 9Z","M2 4L16 9L30 4V10Q22 11 18 20H14Q10 11 2 10Z","M5 2H27L30 14Q22 13 19 21H13Q10 13 2 14Z","M5 4H27L30 20H18L16 15L14 20H2Z","M2 5Q16 11 30 5V7L23 10Q18 14 17 21H15Q14 14 9 10L2 7Z","M2 7L16 10L30 7V8L21 11L17 19H15L11 11L2 8Z","M2 5Q6 4 9 8Q13 7 16 11Q19 7 23 8Q26 4 30 5V10Q22 11 18 20H14Q10 11 2 10Z","M2 4L10 9H22L30 4V6L24 10H30V12H23L17 21H15L9 12H2V10H8L2 6Z","M5 3Q8 0 12 3Q16 0 20 3Q24 0 27 3L30 14Q22 13 19 21H13Q10 13 2 14Z"]},Qr=["\u68C9\u5E03","\u857E\u4E1D","\u7EF8\u7F0E","\u76AE\u9769","\u4E1D\u7ED2","\u7F57\u7EB9"],Fa={topPrint:Ho,bottomPrint:Ho,topFabric:Qr,bottomFabric:Qr,pupil:["\u539F\u751F","\u5706\u77B3","\u732B\u77B3","\u661F\u8292","\u7231\u5FC3","\u83F1\u5F62"],topShape:["\u62B9\u80F8","\u7EC6\u540A\u5E26","\u8FD0\u52A8\u80CC\u5FC3","\u957F\u62B9\u80F8","\u4E09\u89D2\u6BD4\u57FA\u5C3C","\u4E73\u8D34","\u82B1\u74E3\u857E\u4E1D","\u4EA4\u53C9\u857E\u4E1D","\u6247\u8D1D\u857E\u4E1D"],bottomShape:["\u4F4E\u8170","V\u8170\u4E09\u89D2","\u9AD8\u8170\u4E09\u89D2","\u5E73\u89D2\u88E4","\u4E01\u5B57\u88E4","\u8FF7\u4F60\u7EC6\u5E26","\u82B1\u74E3\u857E\u4E1D","\u4EA4\u53C9\u857E\u4E1D","\u6247\u8D1D\u857E\u4E1D"]},za={topColor:["\u4E0A\u88C5\u989C\u8272","#807782","#241f32","#fff3e6","#df7593","#7e8db6","#aa314a"],bottomColor:["\u4E0B\u88C5\u989C\u8272","#807782","#241f32","#fff3e6","#df7593","#7e8db6","#aa314a"],skin:["\u5168\u8EAB\u80A4\u8272","#fad1c9","#ffe8e0","#ffcabc","#edb28d","#c98970","#8b5141"],lipColor:["\u5507\u8272","#e7978e","#ec7674","#d63f52","#a93654","#bc6548","#9b546f"],blush:["\u816E\u7EA2\u989C\u8272","#f3c0b8","#ff788a","#ff976e","#f35461","#e976ab","#cc77a7"],shadow:["\u773C\u5F71\u989C\u8272","#e6b5ab","#a96751","#875276","#c26077","#9174bc","#688dad"],iris:["\u53CC\u773C\u5E95\u8272","#a55229","#4696de","#47af8c","#9663dd","#cf4766","#69748d"],other:["\u89D2\u8272\u53F3\u773C \xB7 \u9996\u8272\u8DDF\u968F\u53CC\u773C","#a55229","#4696de","#47af8c","#9663dd","#cf4766","#69748d"],hair:["\u5934\u53D1\u5E95\u8272","#edb6aa","#352f40","#935639","#edca82","#bcc9df","#9871cb"],ends:["\u53D1\u5C3E\u6E10\u53D8 \xB7 \u9996\u8272\u5173\u95ED","#edb6aa","#e889ac","#7846ad","#638fcc","#4ca39b","#fee2bc"]},kd=`
 if(pupilKind>.5 && miyaRest.z>.037 && miyaRest.z<.0522){
  vec2 eyePos=(vec2(abs(miyaRest.x),miyaRest.y)-vec2(.034,1.5015))/vec2(.010,.009);
  float d=length(eyePos);
  if(d<.83){
   vec2 q=eyePos*2.;
   float shape=length(q)-.73;
   if(pupilKind>1.5)shape=length(q*vec2(2.7,.8))-.82;
   if(pupilKind>2.5)shape=pow(abs(q.x),.65)+pow(abs(q.y),.65)-1.;
   if(pupilKind>3.5)shape=length(vec2(q.x,q.y-.58*sqrt(abs(q.x))+.23))-.72;
   if(pupilKind>4.5)shape=abs(q.x)*1.28+abs(q.y)-.9;
   vec4 chosen=miyaRest.x<0. && miyaAccent.a>.5?miyaAccent:miyaDye;
   vec3 hue=chosen.a>.5?chosen.rgb:vec3(.79,.39,.13);
   vec3 irisBase=hue*(.88-.48*eyePos.y+.08*cos(atan(q.y,q.x)*31.));
   vec3 pupil=pupilKind>2.5&&pupilKind<3.5?vec3(1.,.96,.78):hue*.19+vec3(.055,.023,.048);
   vec3 col=mix(irisBase,pupil,1.-smoothstep(-.07,.07,shape));
   col=mix(col,vec3(1.),1.-smoothstep(.11,.19,length(q-vec2(-.35,.45))));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,col,1.-smoothstep(.55,.83,d));
  }
 }`,Xo="miya.appearance.v1",Oe=Qe.MathUtils.smoothstep,Ee=(t,e,o,r,i)=>Oe(t,e,o)*(1-Oe(t,r,i));function Ha(t,e){t.geometry.setAttribute("tintRest",t.geometry.attributes.position.clone());let o=t.material,r=o.onBeforeCompile.bind(o),i=o.customProgramCacheKey(),n={value:0},s={value:new Qe.Vector4},l={value:new Qe.Vector4},a={value:new Qe.Vector2};o.customProgramCacheKey=()=>i+(e?"irisTint":"hairTint"),o.onBeforeCompile=(d,u)=>{r(d,u),Object.assign(d.uniforms,{pupilKind:n,miyaDye:s,miyaAccent:l,miyaFade:a});let f=`varying vec3 miyaRest;
`;d.vertexShader=`attribute vec3 tintRest;
`+f+d.vertexShader.replace("void main() {","void main() { miyaRest=tintRest;");let h=e?`
   vec2 eye=(vec2(abs(miyaRest.x),miyaRest.y)-vec2(.034,1.5015))/vec2(.0125,.011);
   float mask=(1.-smoothstep(.76,1.12,length(eye)))*smoothstep(.035,.042,miyaRest.z)
              *(1.-smoothstep(.0517,.0535,miyaRest.z))*smoothstep(.035,.21,src.r-src.b);`:"float mask=1.;";d.fragmentShader=f+`uniform float pupilKind; uniform vec4 miyaDye,miyaAccent; uniform vec2 miyaFade;
`+d.fragmentShader.replace("#include <colorspace_fragment>",`
   #include <colorspace_fragment>
   #ifndef TONE_MAPPING
    gl_FragColor=sRGBTransferOETF(gl_FragColor);
   #endif
   if(miyaDye.a+miyaAccent.a>0.){
    float mixFactor=${e?"1.-step(0.,miyaRest.x)":"1.-smoothstep(miyaFade.x-miyaFade.y,miyaFade.x,miyaRest.y)"};
    vec4 tint=mix(miyaDye,miyaAccent,mixFactor*miyaAccent.a);
    if(miyaDye.a==0.)tint.rgb=miyaAccent.rgb;
    vec3 src=gl_FragColor.rgb;
    ${h}
    float l=dot(src,vec3(.3,.59,.11));
    vec3 color=tint.rgb*min(l/${e?"0.49":"0.74"},1.);
    color=mix(color,vec3(1.),smoothstep(${e?"0.49":"0.74"},1.,l));
    gl_FragColor.rgb=mix(src,color,mask*tint.a);
   }
   ${e?kd:""}
   #ifndef TONE_MAPPING
    gl_FragColor=sRGBTransferEOTF(gl_FragColor);
   #endif`)},o.needsUpdate=!0;function c(d,u){let f=new Qe.Color(u||"#ffffff").convertLinearToSRGB();d.value.set(f.r,f.g,f.b,u?1:0)}return d=>{n.value=d.pupil,c(s,e?d.iris:d.hair),c(l,e?d.other:d.ends),a.value.set((t.name==="bob"||t.name==="bun"?1.55:1.48)+.115*d.fade,.145+.095*d.blend)}}function Id(t){let e=new Qe.BufferGeometry,o=new Map,r=[],i=[];for(let f of t){let{position:h,normal:g}=f.attributes,p=[];for(let m=0;m<h.count;m++){let b=h.getX(m),M=h.getY(m),v=h.getZ(m),x=[b,M,v].map(R=>Math.round(R*1e6)).join(",");o.has(x)||o.set(x,o.size);let y=p[m]=o.get(x),w=Ee(M,1.11,1.164,1.316,1.38)*(1-Oe(Math.abs(b),.14,.19))*Oe(v,-.02,.038);i.push({p:h,n:g,i:m,id:y,w,rest:w?new Qe.Vector3().fromBufferAttribute(g,m):null})}for(let m of f.index.array)r.push(p[m])}let n=new Qe.BufferAttribute(new Float32Array(o.size*3),3),s=new Qe.Vector3;e.setAttribute("position",n);let l=i.filter(f=>f.w),a=new Set(l.map(f=>f.id)),c=[];for(let f=0;f<r.length;f+=3){let h=r[f],g=r[f+1],p=r[f+2];(a.has(h)||a.has(g)||a.has(p))&&c.push(h,g,p)}e.setIndex(c);let d=new Set(c),u=i.filter(f=>d.delete(f.id));return()=>{for(let{p:f,i:h,id:g}of u)n.copyAt(g,f,h);e.computeVertexNormals();for(let{n:f,i:h,id:g,w:p,rest:m}of l)s.fromBufferAttribute(e.attributes.normal,g),s.lengthSq()&&(s.lerp(m,1-p).normalize(),f.setXYZ(h,s.x,s.y,s.z));for(let f of t)f.attributes.normal.needsUpdate=!0}}function Yr(t,e){let o=t.geometry.attributes.position,r=o.array.slice();return i=>{let n=i.chest-.35*(1-i.chest*i.chest),s=Math.min(0,n),l=Math.max(0,n);for(let a=0;a<o.count;a++){let c=r[a*3],d=r[a*3+1],u=r[a*3+2],f=Math.abs(c),h=Math.sign(c),g=0,p=0,m=0;if(e){let b=Oe(u,-.025,.035),M=Ee(f,.003,.021,.049,.067)*Ee(d,1.474,1.491,1.512,1.531)*b,v=Ee(f,.005,.019,.049,.067)*Ee(d,1.509,1.523,1.538,1.556)*b,x=b*Oe(f,.012,.055);g=c*.105*i.width*b*Ee(d,1.42,1.46,1.49,1.55),g+=h*x*(.005*i.cheek*Ee(d,1.458,1.481,1.49,1.524)+.007*i.jaw*Ee(d,1.418,1.439,1.45,1.482)),m=.006*i.fullness*Ee(f,.014,.035,.049,.073)*Ee(d,1.436,1.462,1.475,1.5)*b;let y=b*(1-Oe(d,1.422,1.456));p=-.009*i.chin*y,g+=c*.21*i.chinWidth*y,m+=.007*i.profile*y,g+=h*((f-.034)*.16*i.eyes+.004*i.spacing)*M,p+=((d-1.5015)*(.23*i.eyes+.16*i.opening)+.004*i.eyeY+.003*i.tilt*Oe(f,.027,.055))*M,p+=v*(.004*i.browY+.003*i.browTilt*Oe(f,.024,.052));let w=b*(1-Oe(f,.003,.018)),R=w*Ee(d,1.46,1.47,1.479,1.49);m+=.006*i.nose*w*Ee(d,1.46,1.478,1.496,1.518)+.004*i.tip*R,g+=c*(.24*i.wing*R+.22*i.bridge*w*Ee(d,1.479,1.49,1.502,1.52)),p+=.004*i.noseY*R;let P=b*(1-Oe(f,.017,.034))*Ee(d,1.434,1.445,1.453,1.466);g+=c*.22*i.mouth*P,p+=P*(.0035*i.mouthY+.003*i.smile*Oe(f,.004,.018)+.42*i.lips*(d-1.449)),m+=.004*i.pout*P}else{let b=.078-.025*Oe(f,.022,.119),M=u-b,v=Ee(d,1.126,1.182,1.287,1.366)*(1-Oe(f,.13,.19)),x=v*Oe(u,.012,.084),y=M<.016?Math.max(0,M+.016)**2/.064:M;g=h*((f-.044)*(.145*l+.17*s)+.009*i.bustWidth)*x*Oe(f,0,.041),p=((d-1.237)*(.23*l+.235*s)-.004*l+.012*i.bustY)*x,m=v*y*(.39*l+.45*s);let w=.14*i.waist*Ee(d,.958,1.069,1.095,1.197);g+=c*w,m+=(u+.007)*w;let R=i.hips*Ee(d,.754,.884,.938,1.061);g+=c*.105*R*Oe(f,.028,.126),m-=.026*R*Oe(-u,.021,.13),g+=.082*i.pelvis*c*Ee(d,.69,.855,.95,1.065),m+=.19*i.depth*(u+.008)*Ee(d,.931,1.012,1.107,1.189),m+=.016*i.belly*Oe(u,.018,.073)*Ee(d,.947,1.015,1.06,1.16);let P=Ee(d,.77,.869,.939,1.047)*Oe(-u,.025,.12);p+=.018*i.seatY*P,m-=.017*i.seatDepth*P;let C=(.195*i.legs-.065*i.length-.043*i.ratio)*Ee(d,.112,.272,.695,.9)+.135*i.thigh*Ee(d,.46,.601,.717,.881)+.14*i.calf*Ee(d,.14,.29,.361,.48)+.13*i.ankle*Ee(d,.063,.129,.185,.259),N=.055+.035*Oe(d,.18,.68),S=.085*Qe.MathUtils.lerp(i.shinLen,i.thighLen,Oe(d,.43,.55))*Ee(d,.068,.16,.696,.91);g+=h*(f-N)*(C-S)*Oe(f,.005,.046),m+=(u+.048-.026*Oe(d,.42,.74))*(C-S);let B=Oe(d,1.23,1.29)*(.235*i.arms*Ee(f,.128,.215,.5,.62)+.15*i.upperArm*Ee(f,.154,.23,.31,.399)+.16*i.forearm*Ee(f,.355,.433,.49,.57)+.13*i.wrist*Ee(f,.476,.548,.569,.62)),_=.09*Qe.MathUtils.lerp(i.upperLen,i.foreLen,Oe(f,.33,.4))*Ee(f,.12,.19,.53,.61)*Oe(d,1.23,1.29);p+=(d-1.34)*(B-_),m+=(u+.034)*(B-_)}o.setXYZ(a,c+g,d+p,u+m)}o.needsUpdate=!0}}function Wa(t,e,o,r,i,n){let s=r.document||globalThis.document,l=r.ui,a=l&&s.querySelector("#sliders"),c=Da(),d=o.filter(Boolean).flat(),u=d.map(z=>Ha(z,!1)),f=[],h={face:[],body:[]},g={},p={};t.scene.traverse(z=>{if(!z.isSkinnedMesh)return;let F=z.material.name;d.includes(z)||(F==="tripo_mat_01a2bc52"?(g.iris||(g.iris=Ha(z,!0)),c.apply(z,!0),h.face.push(Yr(z,!0))):(f.push(z.geometry),c.apply(z,!1),h.body.push(Yr(z,!1))))}),g.hair=z=>d.forEach((F,Y)=>{F.visible=o[z.style].includes(F),F.visible&&F.userData.loadMap?.(),u[Y](z)});let m=Id(f),b=Ba(t,r,Yr,c,i,n),M=z=>t.humanoid.getRawBoneNode(z),v=["chest","upperChest"].map(z=>{let F=M(z),Y=t.humanoid.getNormalizedBoneNode(z);return{joint:F,proxy:Y,rest:F.position.clone(),neutral:Y.position.clone()}}),x=()=>.065*p.length+.043*p.ratio,y=["left","right"].map(z=>{let F=["UpperArm","LowerArm","Hand","UpperLeg","LowerLeg","Foot"].map(Y=>M(z+Y));return{side:z,chain:F,origin:F[0].position.clone(),scales:F.map(Y=>Y.scale.clone())}}),w=()=>[1+p.upperLen*.09,1+p.foreLen*.09,1,1+x()+p.thighLen*.085,1+x()+p.shinLen*.085,1];function R(z){if(z==="makeup"||z==="clothes"){c.update(p),b.inner();return}for(let F of h[z])F(p);if(z==="face"&&(g.iris(p),g.hair(p),c.update(p)),z==="body"){m(),b.fit(p);for(let{joint:Y,rest:j}of v)Y.position.copy(j).multiplyScalar(1-.15*p.ratio);t.scene.scale.setScalar(1+p.height*.085);let F=w();for(let{chain:Y,origin:j,scales:K}of y)Y[0].position.copy(j).multiplyScalar(1+p.shoulder*.19),Y.forEach((U,W)=>U.scale.copy(K[W]).multiplyScalar(F[W]/(F[W-1]||1)))}}let P=z=>z==="sway"?.66:0,C=r.initial||{};if(l&&!r.initial&&!r.document)try{C=JSON.parse(localStorage.getItem(Xo))||{},C.chest===-.25&&localStorage.getItem(Xo+".fit")!=="2"&&delete C.chest}catch{}function N(){if(l){if(!r.document)try{localStorage.setItem(Xo,JSON.stringify(p)),localStorage.setItem(Xo+".fit","2")}catch{}s.querySelector(".caption span").textContent=Object.entries(p).some(([z,F])=>typeof F=="number"?F!==P(z):!!F)?"\u81EA\u5B9A\u4E49\u5F62\u8C61":"\u57FA\u7840\u5F62\u8C61"}}let S="face",B=0,_=l&&s.querySelector("#editView");_&&_.querySelectorAll("button").forEach((z,F)=>z.onclick=()=>{B=F*Math.PI/4,T()});let L={clothes:"\u4E0A\u88C5",face:"\u8F6E\u5ED3",body:"\u6BD4\u4F8B",makeup:"\u80A4\u8272"},k=["face","makeup","body"],T=()=>e(S==="makeup"?"face":S,B),E=[],V=[],D=Xo+(r.document?".island.slots":".slots"),H=[];if(l)try{let z=JSON.parse(localStorage.getItem(D));Array.isArray(z)&&(H=z)}catch{}function G(z){for(let[F,Y]of Object.entries(Fa))p[F]=Y[z[F]]&&Number.isInteger(z[F])?z[F]:0;b.load(p,z),p.style=Number.isInteger(z.style)&&o[z.style]?z.style:0;for(let F of Object.values(wi))for(let Y of Object.values(F))for(let j of Object.keys(Y))p[j]=Qe.MathUtils.clamp(Number(z[j]??P(j))||0,-1,1);for(let F of Object.keys(za))p[F]=/^#[0-9a-f]{6}$/i.test(z[F])?z[F]:"";R("face"),R("body")}let q=G,J=()=>{};l?ie():(b.init(p),G(C));function ie(){b.init(p,O),G(C);let z={...p};N(),a.innerHTML=`
  <div class="segments"><button>\u9762\u90E8</button><button>\u5986\u5BB9</button><button>\u4F53\u578B</button></div>
  <div class="parts"></div><div class="adjust"></div>
  <div class="editActions"><button>\u64A4\u9500</button><button>\u91CD\u505A</button><button>\u8FD8\u539F\u672C\u7EC4</button></div>
  <div class="looks"><select aria-label="\u5F62\u8C61\u65B9\u6848"></select><button>\u4FDD\u5B58\u65B9\u6848</button><button>\u4F7F\u7528</button></div>
  <div role="status"></div>`;let[F,Y,j]=a.querySelectorAll(".editActions button"),[K,U]=a.querySelectorAll(".looks button"),W=a.querySelector("select"),oe=a.querySelector("[role=status]"),I=s.querySelector("#wearUndo"),Q=s.querySelector("#wearRedo");function A(){F.disabled=I.disabled=!E.length,Y.disabled=Q.disabled=!V.length,U.disabled=!H[W.selectedIndex];for(let[ne,se]of[...W.options].entries())se.textContent="\u65B9\u6848 "+(ne+1)+(H[ne]?"":" \xB7 \u7A7A")}for(let ne=0;ne<5;ne++)W.add(new Option("",ne));W.onchange=()=>{oe.textContent="",A()};function O(){JSON.stringify(z)!==JSON.stringify(p)&&(E.push(z),E.length>60&&E.shift(),V.length=0,z={...p},N(),A(),oe.textContent="")}function X(ne,se){ne.length&&(se.push(z),G(ne.pop()),z={...p},N(),ge(),!a.parentElement.hidden&&S!=="body"&&requestAnimationFrame(()=>T()))}F.onclick=()=>X(E,V),Y.onclick=()=>X(V,E),K.onclick=()=>{let ne=W.selectedIndex;if(H[ne]&&!confirm("\u8986\u76D6\u65B9\u6848 "+(ne+1)+" \u7684\u5168\u90E8\u5916\u89C2\u8BBE\u7F6E\uFF1F"))return;let se=H.slice();se[ne]={...p};try{localStorage.setItem(D,JSON.stringify(se)),H=se,A(),oe.textContent="\u5DF2\u4FDD\u5B58\u5230\u65B9\u6848 "+(ne+1)}catch{oe.textContent="\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6D4F\u89C8\u5668\u5B58\u50A8\u6743\u9650"}};function $(ne){G(ne),O(),ge(),!a.parentElement.hidden&&S!=="body"&&requestAnimationFrame(()=>T())}U.onclick=()=>$(H[W.selectedIndex]),s.querySelector("#restore").onclick=()=>$({});let ee={\u773C\u8272:"pupil",\u4E0A\u88C5:"topShape",\u4E0B\u88C5:"bottomShape"},te={\u4E0A\u88C5:["topColor"],\u4E0B\u88C5:["bottomColor"],\u80A4\u8272:["skin"],\u5507\u5986:["lipColor"],\u816E\u7EA2:["blush"],\u773C\u5F71:["shadow"],\u773C\u8272:["iris","other"],\u5934\u53D1:["hair","ends"]};I.onclick=F.onclick,Q.onclick=Y.onclick,s.querySelector("#wearClear").onclick=()=>{s.querySelector("#underwear").hidden?b.clear():re("clothes")},j.onclick=()=>re(S);function re(ne){let se=L[ne],be={...p};for(let ue of[...Object.keys(wi[ne][se]),...te[se]||[]])delete be[ue];if(se==="\u5934\u53D1"&&(be.style=0),ne==="clothes"){let ue=se==="\u4E0A\u88C5"?"top":"bottom";delete be[ue+"Fabric"],delete be[ue+"Print"]}delete be[ee[se]],$(be)}function le(ne,se){let[be,...ue]=za[se],Ie=s.createElement("div");Ie.className="palette",Ie.innerHTML="<h3>"+be+"</h3><div>"+ue.map((ye,Se)=>'<button style="background:'+ye+'" title="'+(Se?ye:"\u9ED8\u8BA4")+'"></button>').join("")+'<input type="color" aria-label="\u81EA\u5B9A\u4E49'+be+'" title="\u81EA\u5B9A\u4E49\u989C\u8272"></div>';let ke=Ie.querySelector("input");function me(ye){if(p[se]=ye,ke.value=ye||ue[0],Ie.querySelectorAll("button").forEach((Se,_e)=>Se.setAttribute("aria-pressed",ye===(_e?ue[_e]:""))),ke.classList.toggle("custom",!!ye&&!ue.slice(1).includes(ye)),["topColor","bottomColor","skin","lipColor","blush","shadow"].includes(se)?c.update(p):g[se==="hair"||se==="ends"?"hair":"iris"](p),se==="ends")for(let Se of ne.querySelectorAll("input[type=range]"))Se.disabled=!ye}Ie.querySelectorAll("button").forEach((ye,Se)=>ye.onclick=()=>{me(Se?ue[Se]:""),O()}),ke.oninput=()=>me(ke.value),ke.onchange=O,me(p[se]),ne.append(Ie)}function ge(){oe.textContent="",a.querySelectorAll(".segments button").forEach((ne,se)=>ne.classList.toggle("on",S===k[se])),Me(S,a),Me("clothes",s.querySelector("#underwear")),A()}function Me(ne,se){let be=se.querySelector(".parts"),ue=se.querySelector(".adjust");be.classList.toggle("clothingTabs",ne==="clothes"),be.classList.toggle("makeupTabs",ne==="makeup"),be.replaceChildren(),ue.replaceChildren();let Ie=L[ne];for(let me of Object.keys(wi[ne])){let ye=s.createElement("button");ye.textContent=me,ye.classList.toggle("on",Ie===me),ye.onclick=()=>{L[ne]=me,ge()},be.append(ye)}let ke=ee[Ie];if(ke){if(ne==="clothes"){let ye=s.createElement("h3");ye.textContent="\u6B3E\u5F0F",ue.append(ye)}let me=s.createElement("div");if(me.className="parts hairstyles",me.dataset.choice=ke,qr[ke]&&me.classList.add("innerShapes"),Fa[ke].forEach((ye,Se)=>{let _e=s.createElement("button");_e.setAttribute("aria-pressed",Se===p[ke]),_e.textContent=ye,_e.classList.toggle("on",Se===p[ke]),qr[ke]&&_e.insertAdjacentHTML("afterbegin",`<svg viewBox="0 0 32 24" aria-hidden="true"><path fill="currentColor" d="${qr[ke][Se]}"/></svg>`),_e.onclick=()=>{p[ke]=Se,R(ne),O(),ge()},me.append(_e)}),ue.append(me),ne==="clothes"){let ye=ke==="topShape"?"top":"bottom",Se=ye+"Fabric",_e=s.createElement("h3");_e.textContent="\u9762\u6599\u4E0E\u56FE\u6848";let Le=s.createElement("div");Le.className="parts fabrics",Le.dataset.fabric=Se,Qr.forEach((Ut,lt)=>{let it=s.createElement("button");it.textContent=Ut,it.classList.toggle("on",p[Se]===lt),it.setAttribute("aria-pressed",p[Se]===lt),it.onclick=()=>{p[Se]=lt,R(ne),O(),ge()},Le.append(it)}),ue.append(_e,Le);let ot=ye+"Print",fe=s.createElement("div");fe.className="parts prints",Ho.forEach(([Ut,lt],it)=>{let Je=s.createElement("button");Je.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${lt}"/></svg>${Ut}`,Je.classList.toggle("on",p[ot]===it),Je.setAttribute("aria-pressed",p[ot]===it),Je.onclick=()=>{p[ot]=it,R(ne),O(),ge()},fe.append(Je)}),ue.append(fe)}}if(Ie==="\u5934\u53D1"){let me=s.createElement("div");me.className="parts hairstyles",Hs.forEach((ye,Se)=>{if(!ye)return;let _e=s.createElement("button");_e.textContent=ye,_e.classList.toggle("on",p.style===Se),_e.onclick=()=>{p.style=Se,g.hair(p),O(),ge()},me.append(_e)}),ue.append(me)}for(let me of te[Ie]||[])le(ue,me);if(Ie==="\u6BD4\u4F8B"||["\u80A4\u8272","\u5507\u5986","\u816E\u7EA2","\u773C\u5F71"].includes(Ie)){let me=s.createElement("p");me.textContent=Ie==="\u6BD4\u4F8B"?"\u4E0A\u4E0B\u8EAB\u6BD4\u5411\u5DE6\u62C9\u957F\u4E0A\u8EAB\uFF0C\u5411\u53F3\u62C9\u957F\u53CC\u817F\uFF0C\u7AD9\u7ACB\u603B\u8EAB\u9AD8\u57FA\u672C\u4E0D\u53D8\u3002":"\u9996\u4E2A\u8272\u5757\u6062\u590D\u539F\u8272\uFF0C\u5F69\u8272\u5706\u73AF\u53EF\u81EA\u9009\u989C\u8272\u3002",ue.append(me)}for(let[me,ye]of Object.entries(wi[ne][Ie])){let ot=function(){let fe=Math.round(100*p[me]);_e.value=fe,Se.lastChild.textContent=me==="sway"?fe+"%":Le?Math.round(50+fe/2)+"%":(fe>0?"+":"")+fe},Se=s.createElement("label");Se.innerHTML="<span>"+ye+'</span><input type="range" min="-100" max="100" aria-label="'+ye+'"><output></output>';let _e=Se.querySelector("input");Ie==="\u5934\u53D1"&&me!=="sway"&&(_e.disabled=!p.ends);let Le=me.endsWith("Alpha");(me==="gloss"||me==="sway")&&(_e.min=0),ot(),_e.oninput=()=>{p[me]=_e.valueAsNumber/100,ot(),Ie==="\u5934\u53D1"?g.hair(p):R(ne)},_e.onchange=O,_e.ondblclick=()=>{_e.value=100*P(me),_e.oninput(),O()},ue.append(Se)}}a.querySelectorAll(".segments button").forEach((ne,se)=>ne.onclick=()=>{S=k[se],B=0,ge(),T()}),ge(),J=()=>{E.length=V.length=0,z={...p},oe.textContent="",A()},q=$}return{snapshot:()=>({...p}),apply:z=>q(z),beginSession:()=>J(),ready:b.ready,preload:b.preload,open:()=>{b.hide(!1),T()},leave:()=>b.hide(!1),prepareClothes:b.prepare,drape:b.drape,style:()=>p.style,sway:()=>Math.max(0,p.sway),armPadding:()=>.036*(.235*p.arms+.15*p.upperArm),extraHeight:()=>Math.max(0,.14*p.height+.053*p.length+.033*p.thighLen+.037*p.shinLen),ground(){for(let{proxy:W,neutral:oe}of v)W.position.copy(oe).multiplyScalar(1-.15*p.ratio);if(!x()&&!p.thighLen&&!p.shinLen)return;let z=W=>t.humanoid.getNormalizedBoneNode(W),F=z("hips"),Y=new Qe.Vector3,j=w(),K=1/0,U=1/0;for(let{side:W}of y){let oe=O=>z(W+O).getWorldPosition(Y).y,I=oe("UpperLeg"),Q=oe("LowerLeg"),A=oe("Foot");K=Math.min(K,A),U=Math.min(U,I+(Q-I)*j[3]+(A-Q)*j[4])}F.position.y+=(K-U)/t.scene.scale.y}}}var ja={desktop:{idle:15,fps:30,physics:15,shadow:1024,pixelRatio:1},island:{idle:24,fps:60,physics:30,shadow:1536,pixelRatio:1.25},studio:{idle:24,fps:30,physics:0,shadow:2048,pixelRatio:2}};function Zr(t){if(!t||typeof t!="object"||Array.isArray(t))throw Error("\u65E0\u6548\u7684\u5F62\u8C61\u6587\u4EF6");if(t.version===void 0)return t;if(t.version!==1||t.avatar!=="miya"||!t.values||typeof t.values!="object"||Array.isArray(t.values))throw Error("\u4E0D\u652F\u6301\u7684\u5F62\u8C61\u7248\u672C");return t.values}var Ga=class t{static async create(e={}){let o=new t;try{return await o.init(e),o}catch(r){throw o.dispose(),r}}async init({scene:e,base:o=new URL("./",import.meta.url),quality:r="island",look:i,editor:n,bake:s=!1}){this.setQuality(r),this.base=new URL(o,import.meta.url),this.controller=new AbortController;let l=async y=>{let w=await fetch(new URL(y,this.base),{signal:this.controller.signal});if(!w.ok)throw Error("\u8D44\u6E90\u52A0\u8F7D\u5931\u8D25 "+y);return y.endsWith(".gz")?new Response(w.body.pipeThrough(new DecompressionStream("gzip"))).json():w.json()},a=new Zo().register(y=>new ks(y)),[c,d,u,f]=await Promise.all([a.loadAsync(new URL("avatar.vrm",this.base).href),l("motions.json"),l("idles.json"),l("inner.json")]),h=this.vrm=c.userData.vrm;this.root=h.scene,this.clips=d,this.variants=u;let g=this.rig=Ys(h,d);Ds(h,f),this.root.traverse(y=>{y.frustumCulled=!1,g.blendBodyWeights(y)});let p=await Ws(h,this.base);this.strands=Xs(h,p);let m=this.secondary=qs(h);for(let y of["run","walk"])g.bake(y,m);h.humanoid.resetNormalizedPose(),g.updateLegSkin();let b=new WeakSet,M=this.textures=new Set,v=y=>{if(!y||b.has(y))return;b.add(y);let w=y.onBeforeCompile,R=y.customProgramCacheKey();y.customProgramCacheKey=()=>R,y.onBeforeCompile=function(P,C){w.call(this,P,C);for(let N of Object.values(P.uniforms))N.value?.isTexture&&M.add(N.value)}},x=this.assets={textures:M,ui:!!n,document:n?.document,initial:i&&Zr(i),load:y=>l("wear-"+y+".gz"),bind:y=>{if(!(b.has(y)||!y.material)){b.add(y),(y.geometry?.attributes.weave||y.geometry?.attributes.innerEdge)&&(m.bindMotion(y),this.decorate?.(y));for(let w of[y.material].flat())v(w)}}};s&&(x.bake=await Promise.all(nt.map(async([,y])=>[y,await x.load(y)]))),this.editor=Wa(h,n?.focus,p,x,g.blendBodyWeights,f),this.root.traverse(x.bind),await this.ready(),d.idle=await l(u[0].key+".json"),this.play(n&&!n.document?"stand":"idle"),e?.add(this.root),this.update(0)}ready(){return this.editor.ready()}exportAppearance(){return{version:1,avatar:"miya",values:this.editor.snapshot()}}prepareAppearance(e){return this.editor.preload(Zr(e))}async loadAppearance(e){this.editor.apply(Zr(e)),this.reset=!0,await this.ready()}async wear(e,o){let r=yi(nt).filter(n=>n.key===e&&(!o||n.rack===o));if(!r.length)throw Error("\u672A\u77E5\u6B3E\u5F0F\u6216\u90E8\u4F4D "+e);let i=this.editor.snapshot();r[0].rack==="full"?i.top=i.bottom="":i.full="";for(let n of r)i[n.rack]=e;await this.loadAppearance(i)}async clear(e){if(e&&!Xt.includes(e))throw Error("\u672A\u77E5\u90E8\u4F4D");let o=this.editor.snapshot();for(let r of e?[e]:Xt)o[r]="";await this.loadAppearance(o)}setQuality(e){if(!Object.hasOwn(ja,e))throw Error("\u672A\u77E5\u753B\u8D28");this.quality=e,this.profile=ja[e],this.reset=!0,this.acc=0}play(e){if(!["stand","idle","walk","run","jump"].includes(e))throw Error("\u672A\u77E5\u52A8\u4F5C");this.action=e,this.time=0,this.reset=!0,this.duration=this.clips[e]?.duration??(e==="jump"?1.6:1)}update(e){this.time=(this.time+e)%this.duration,this.sample(this.action,this.time,this.time/this.duration,e)}sample(e,o,r,i,n=!1,s){n||=this.reset,this.reset=!1,n&&(this.acc=this.elapsed=0,this.strands.reset());let l=this.editor;e==="idle"?this.lastIdle={clip:this.clips.idle,phase:r}:(e!=="jump"||r>=.16||n&&!i&&r>0)&&(this.lastIdle=null),this.shadowOpacity=this.rig.sample(e,o,r,s,this.lastIdle),this.poseModifier?.(this.vrm.humanoid),l.ground(),this.vrm.update(Math.min(.04,i)),this.acc+=i,this.elapsed+=i;let a=this.profile.physics;if(n||!a||!i||this.acc+1e-6>=1/a){let c=i?this.elapsed:0;this.elapsed=0,this.acc=a&&i&&!n?Math.max(0,Math.min(1/a,this.acc-1/a)):0,l.drape(c,n,this.quality),this.strands.update(e,l.style(),l.sway(),c)}this.secondary.update(e,r,l.armPadding())}dispose(){if(this.assets&&(this.assets.closed=!0),this.controller?.abort(),!this.root)return;this.root.removeFromParent();let e=new Set(this.textures);this.root.traverse(o=>{o.geometry&&e.add(o.geometry),o.skeleton&&e.add(o.skeleton);for(let r of[o.material].flat())if(r){e.add(r);for(let i of Object.values(r))i?.isTexture&&e.add(i)}});for(let o of e)o.dispose();this.textures?.clear(),this.clips=this.variants=null,this.root=this.vrm=this.editor=this.rig=this.strands=this.secondary=this.assets=this.decorate=null}};export{Ga as Miya,ja as profiles,Zr as readLook,Xa as studioEnvironment,qa as studioMaterials};
/*! (c) 2019-2026 pixiv Inc. - https://github.com/pixiv/three-vrm/blob/release/LICENSE */
/*!
 * @pixiv/three-vrm-core v3.5.5
 * The implementation of core features of VRM, for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-core is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-materials-mtoon v3.5.5
 * MToon (toon material) module for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-materials-mtoon is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-materials-hdr-emissive-multiplier v3.5.5
 * Support VRMC_hdr_emissiveMultiplier for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-materials-hdr-emissive-multiplier is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-materials-v0compat v3.5.5
 * VRM0.0 materials compatibility layer plugin for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-materials-v0compat is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-node-constraint v3.5.5
 * Node constraint module for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-node-constraint is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-springbone v3.5.5
 * Spring bone module for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-springbone is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
