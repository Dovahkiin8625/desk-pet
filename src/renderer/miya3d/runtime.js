import*as Be from"../island/three.module.min.js";var Zr=`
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
 }`;function ja(t){let e=new Be.Scene,o=new Be.SphereGeometry(40,48,24),r=[],i=o.attributes.position;for(let a=0;a<i.count;a++){let c=Be.MathUtils.clamp(i.getY(a)/40*.5+.5,0,1),d=.02+.17*c*c;r.push(d*.94,d*.97,d*1.04)}o.setAttribute("color",new Be.Float32BufferAttribute(r,3)),e.add(new Be.Mesh(o,new Be.MeshBasicMaterial({vertexColors:!0,side:Be.BackSide})));let n=(a,c,d,u,f,h,p)=>{let g=new Be.Mesh(new Be.PlaneGeometry(a,c),new Be.MeshBasicMaterial({color:new Be.Color(p).multiplyScalar(d),side:Be.DoubleSide}));g.position.set(u,f,h),g.lookAt(0,0,0),e.add(g)};n(6,4,12,0,7.7,9.2,16774118),n(5,7,3,-10,4,-2.5,14477055),n(9,1.4,16,0,7,-10.5,15660031),n(24,24,.1,0,-4,0,14210252);let s=new Be.PMREMGenerator(t),l=s.fromScene(e,.02,.1,100);return s.dispose(),e.traverse(a=>{a.geometry?.dispose(),a.material?.dispose()}),l}function Ga(t,{castShadow:e=!0,neutral:o=!1}={}){let r=new WeakSet;return function(n){if(!n.isSkinnedMesh||(n.castShadow=e&&!n.geometry.attributes.innerEdge,n.receiveShadow=!0,r.has(n.material)))return;r.add(n.material);let s=n.material,l=s.onBeforeCompile.bind(s),a=s.customProgramCacheKey(),c=!!n.geometry.attributes.cosmeticRest,d=!!n.geometry.attributes.tintRest&&s.name!=="tripo_mat_01a2bc52";s.customProgramCacheKey=()=>a+"studio"+d+c+o,s.onBeforeCompile=(u,f)=>{if(l(u,f),Object.assign(u.uniforms,t),o&&(u.fragmentShader=`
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
     ${Kr.replace("postCorrection();","")}
    `);return}let h=u.fragmentShader.lastIndexOf("postCorrection();");u.fragmentShader=(c?`#define MIYA_SKIN_POS
`:"")+(d?`#define MIYA_HAIR
`:"")+(s.name==="tripo_mat_01a2bc52"?`#define MIYA_FACE
`:"")+`uniform vec3 miyaStyle,miyaSun,miyaEdge,miyaKey,miyaSky,miyaBack;
`+u.fragmentShader.slice(0,h)+Kr.replace("postCorrection();",Zr+`
postCorrection();`)+u.fragmentShader.slice(h+17)},s.needsUpdate=!0}}var Kr=`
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
`;import{AnimationClip as Ya,Bone as Qa,Box3 as Za,BufferAttribute as Si,BufferGeometry as Ka,ClampToEdgeWrapping as $a,Color as Jt,ColorManagement as Jr,DirectionalLight as Ja,DoubleSide as el,FileLoader as cn,FrontSide as tl,Group as Li,ImageBitmapLoader as ol,InstancedMesh as il,InterleavedBuffer as rl,InterleavedBufferAttribute as nl,Interpolant as sl,InterpolateDiscrete as al,InterpolateLinear as dn,Line as ll,LineBasicMaterial as cl,LineLoop as dl,LineSegments as ul,LinearFilter as ki,LinearMipmapLinearFilter as un,LinearMipmapNearestFilter as fl,LinearSRGBColorSpace as Ct,Loader as hl,LoaderUtils as Co,Material as Ri,MathUtils as pl,Matrix4 as Yo,Mesh as ml,MeshBasicMaterial as Eo,MeshPhysicalMaterial as bt,MeshStandardMaterial as fn,MirroredRepeatWrapping as gl,NearestFilter as hn,NearestMipmapLinearFilter as yl,NearestMipmapNearestFilter as xl,NumberKeyframeTrack as en,Object3D as pn,OrthographicCamera as bl,PerspectiveCamera as vl,PointLight as Ml,Points as wl,PointsMaterial as _l,PropertyBinding as Tl,Quaternion as mn,QuaternionKeyframeTrack as tn,RepeatWrapping as Ii,Skeleton as Al,SkinnedMesh as Sl,Sphere as Ll,SpotLight as Rl,Texture as on,TextureLoader as Pl,TriangleFanDrawMode as El,TriangleStripDrawMode as Cl,Vector2 as gn,Vector3 as lo,VectorKeyframeTrack as rn,SRGBColorSpace as ko,InstancedBufferAttribute as kl}from"../island/three.module.min.js";import{BufferAttribute as Nu,BufferGeometry as Ou,Float32BufferAttribute as Bu,InstancedBufferAttribute as Du,InterleavedBuffer as Fu,InterleavedBufferAttribute as zu,TriangleFanDrawMode as $r,TriangleStripDrawMode as Xa,TrianglesDrawMode as qa,Vector3 as Hu}from"../island/three.module.min.js";function Ai(t,e){if(e===qa)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),t;if(e===$r||e===Xa){let o=t.getIndex();if(o===null){let s=[],l=t.getAttribute("position");if(l!==void 0){for(let a=0;a<l.count;a++)s.push(a);t.setIndex(s),o=t.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),t}let r=o.count-2,i=[];if(e===$r)for(let s=1;s<=r;s++)i.push(o.getX(0)),i.push(o.getX(s)),i.push(o.getX(s+1));else for(let s=0;s<r;s++)s%2===0?(i.push(o.getX(s)),i.push(o.getX(s+1)),i.push(o.getX(s+2))):(i.push(o.getX(s+2)),i.push(o.getX(s+1)),i.push(o.getX(s)));i.length/3!==r&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.");let n=t.clone();return n.setIndex(i),n.clearGroups(),n}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",e),t}var Qo=class extends hl{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(o){return new Oi(o)}),this.register(function(o){return new Bi(o)}),this.register(function(o){return new qi(o)}),this.register(function(o){return new Yi(o)}),this.register(function(o){return new Qi(o)}),this.register(function(o){return new Fi(o)}),this.register(function(o){return new zi(o)}),this.register(function(o){return new Hi(o)}),this.register(function(o){return new Wi(o)}),this.register(function(o){return new Ni(o)}),this.register(function(o){return new ji(o)}),this.register(function(o){return new Di(o)}),this.register(function(o){return new Xi(o)}),this.register(function(o){return new Gi(o)}),this.register(function(o){return new Vi(o)}),this.register(function(o){return new Zi(o)}),this.register(function(o){return new Ki(o)})}load(e,o,r,i){let n=this,s;if(this.resourcePath!=="")s=this.resourcePath;else if(this.path!==""){let c=Co.extractUrlBase(e);s=Co.resolveURL(c,this.path)}else s=Co.extractUrlBase(e);this.manager.itemStart(e);let l=function(c){i?i(c):console.error(c),n.manager.itemError(e),n.manager.itemEnd(e)},a=new cn(this.manager);a.setPath(this.path),a.setResponseType("arraybuffer"),a.setRequestHeader(this.requestHeader),a.setWithCredentials(this.withCredentials),a.load(e,function(c){try{n.parse(c,s,function(d){o(d),n.manager.itemEnd(e)},l)}catch(d){l(d)}},r,l)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,o,r,i){let n,s={},l={},a=new TextDecoder;if(typeof e=="string")n=JSON.parse(e);else if(e instanceof ArrayBuffer)if(a.decode(new Uint8Array(e,0,4))===yn){try{s[Te.KHR_BINARY_GLTF]=new $i(e)}catch(u){i&&i(u);return}n=JSON.parse(s[Te.KHR_BINARY_GLTF].content)}else n=JSON.parse(a.decode(e));else n=e;if(n.asset===void 0||n.asset.version[0]<2){i&&i(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}let c=new nr(n,{path:o||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});c.fileLoader.setRequestHeader(this.requestHeader);for(let d=0;d<this.pluginCallbacks.length;d++){let u=this.pluginCallbacks[d](c);u.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),l[u.name]=u,s[u.name]=!0}if(n.extensionsUsed)for(let d=0;d<n.extensionsUsed.length;++d){let u=n.extensionsUsed[d],f=n.extensionsRequired||[];switch(u){case Te.KHR_MATERIALS_UNLIT:s[u]=new Ui;break;case Te.KHR_DRACO_MESH_COMPRESSION:s[u]=new Ji(n,this.dracoLoader);break;case Te.KHR_TEXTURE_TRANSFORM:s[u]=new er;break;case Te.KHR_MESH_QUANTIZATION:s[u]=new tr;break;default:f.indexOf(u)>=0&&l[u]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+u+'".')}}c.setExtensions(s),c.setPlugins(l),c.parse(r,i)}parseAsync(e,o){let r=this;return new Promise(function(i,n){r.parse(e,o,i,n)})}};function Il(){let t={};return{get:function(e){return t[e]},add:function(e,o){t[e]=o},remove:function(e){delete t[e]},removeAll:function(){t={}}}}var Te={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"},Vi=class{constructor(e){this.parser=e,this.name=Te.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,o=this.parser.json.nodes||[];for(let r=0,i=o.length;r<i;r++){let n=o[r];n.extensions&&n.extensions[this.name]&&n.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,n.extensions[this.name].light)}}_loadLight(e){let o=this.parser,r="light:"+e,i=o.cache.get(r);if(i)return i;let n=o.json,a=((n.extensions&&n.extensions[this.name]||{}).lights||[])[e],c,d=new Jt(16777215);a.color!==void 0&&d.setRGB(a.color[0],a.color[1],a.color[2],Ct);let u=a.range!==void 0?a.range:0;switch(a.type){case"directional":c=new Ja(d),c.target.position.set(0,0,-1),c.add(c.target);break;case"point":c=new Ml(d),c.distance=u;break;case"spot":c=new Rl(d),c.distance=u,a.spot=a.spot||{},a.spot.innerConeAngle=a.spot.innerConeAngle!==void 0?a.spot.innerConeAngle:0,a.spot.outerConeAngle=a.spot.outerConeAngle!==void 0?a.spot.outerConeAngle:Math.PI/4,c.angle=a.spot.outerConeAngle,c.penumbra=1-a.spot.innerConeAngle/a.spot.outerConeAngle,c.target.position.set(0,0,-1),c.add(c.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+a.type)}return c.position.set(0,0,0),c.decay=2,Et(c,a),a.intensity!==void 0&&(c.intensity=a.intensity),c.name=o.createUniqueName(a.name||"light_"+e),i=Promise.resolve(c),o.cache.add(r,i),i}getDependency(e,o){if(e==="light")return this._loadLight(o)}createNodeAttachment(e){let o=this,r=this.parser,n=r.json.nodes[e],l=(n.extensions&&n.extensions[this.name]||{}).light;return l===void 0?null:this._loadLight(l).then(function(a){return r._getNodeRef(o.cache,l,a)})}},Ui=class{constructor(){this.name=Te.KHR_MATERIALS_UNLIT}getMaterialType(){return Eo}extendParams(e,o,r){let i=[];e.color=new Jt(1,1,1),e.opacity=1;let n=o.pbrMetallicRoughness;if(n){if(Array.isArray(n.baseColorFactor)){let s=n.baseColorFactor;e.color.setRGB(s[0],s[1],s[2],Ct),e.opacity=s[3]}n.baseColorTexture!==void 0&&i.push(r.assignTexture(e,"map",n.baseColorTexture,ko))}return Promise.all(i)}},Ni=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,o){let i=this.parser.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=i.extensions[this.name].emissiveStrength;return n!==void 0&&(o.emissiveIntensity=n),Promise.resolve()}},Oi=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];if(s.clearcoatFactor!==void 0&&(o.clearcoat=s.clearcoatFactor),s.clearcoatTexture!==void 0&&n.push(r.assignTexture(o,"clearcoatMap",s.clearcoatTexture)),s.clearcoatRoughnessFactor!==void 0&&(o.clearcoatRoughness=s.clearcoatRoughnessFactor),s.clearcoatRoughnessTexture!==void 0&&n.push(r.assignTexture(o,"clearcoatRoughnessMap",s.clearcoatRoughnessTexture)),s.clearcoatNormalTexture!==void 0&&(n.push(r.assignTexture(o,"clearcoatNormalMap",s.clearcoatNormalTexture)),s.clearcoatNormalTexture.scale!==void 0)){let l=s.clearcoatNormalTexture.scale;o.clearcoatNormalScale=new gn(l,l)}return Promise.all(n)}},Bi=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_DISPERSION}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let i=this.parser.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=i.extensions[this.name];return o.dispersion=n.dispersion!==void 0?n.dispersion:0,Promise.resolve()}},Di=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return s.iridescenceFactor!==void 0&&(o.iridescence=s.iridescenceFactor),s.iridescenceTexture!==void 0&&n.push(r.assignTexture(o,"iridescenceMap",s.iridescenceTexture)),s.iridescenceIor!==void 0&&(o.iridescenceIOR=s.iridescenceIor),o.iridescenceThicknessRange===void 0&&(o.iridescenceThicknessRange=[100,400]),s.iridescenceThicknessMinimum!==void 0&&(o.iridescenceThicknessRange[0]=s.iridescenceThicknessMinimum),s.iridescenceThicknessMaximum!==void 0&&(o.iridescenceThicknessRange[1]=s.iridescenceThicknessMaximum),s.iridescenceThicknessTexture!==void 0&&n.push(r.assignTexture(o,"iridescenceThicknessMap",s.iridescenceThicknessTexture)),Promise.all(n)}},Fi=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_SHEEN}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[];o.sheenColor=new Jt(0,0,0),o.sheenRoughness=0,o.sheen=1;let s=i.extensions[this.name];if(s.sheenColorFactor!==void 0){let l=s.sheenColorFactor;o.sheenColor.setRGB(l[0],l[1],l[2],Ct)}return s.sheenRoughnessFactor!==void 0&&(o.sheenRoughness=s.sheenRoughnessFactor),s.sheenColorTexture!==void 0&&n.push(r.assignTexture(o,"sheenColorMap",s.sheenColorTexture,ko)),s.sheenRoughnessTexture!==void 0&&n.push(r.assignTexture(o,"sheenRoughnessMap",s.sheenRoughnessTexture)),Promise.all(n)}},zi=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return s.transmissionFactor!==void 0&&(o.transmission=s.transmissionFactor),s.transmissionTexture!==void 0&&n.push(r.assignTexture(o,"transmissionMap",s.transmissionTexture)),Promise.all(n)}},Hi=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_VOLUME}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];o.thickness=s.thicknessFactor!==void 0?s.thicknessFactor:0,s.thicknessTexture!==void 0&&n.push(r.assignTexture(o,"thicknessMap",s.thicknessTexture)),o.attenuationDistance=s.attenuationDistance||1/0;let l=s.attenuationColor||[1,1,1];return o.attenuationColor=new Jt().setRGB(l[0],l[1],l[2],Ct),Promise.all(n)}},Wi=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_IOR}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let i=this.parser.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=i.extensions[this.name];return o.ior=n.ior!==void 0?n.ior:1.5,Promise.resolve()}},ji=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_SPECULAR}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];o.specularIntensity=s.specularFactor!==void 0?s.specularFactor:1,s.specularTexture!==void 0&&n.push(r.assignTexture(o,"specularIntensityMap",s.specularTexture));let l=s.specularColorFactor||[1,1,1];return o.specularColor=new Jt().setRGB(l[0],l[1],l[2],Ct),s.specularColorTexture!==void 0&&n.push(r.assignTexture(o,"specularColorMap",s.specularColorTexture,ko)),Promise.all(n)}},Gi=class{constructor(e){this.parser=e,this.name=Te.EXT_MATERIALS_BUMP}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return o.bumpScale=s.bumpFactor!==void 0?s.bumpFactor:1,s.bumpTexture!==void 0&&n.push(r.assignTexture(o,"bumpMap",s.bumpTexture)),Promise.all(n)}},Xi=class{constructor(e){this.parser=e,this.name=Te.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){let r=this.parser.json.materials[e];return!r.extensions||!r.extensions[this.name]?null:bt}extendMaterialParams(e,o){let r=this.parser,i=r.json.materials[e];if(!i.extensions||!i.extensions[this.name])return Promise.resolve();let n=[],s=i.extensions[this.name];return s.anisotropyStrength!==void 0&&(o.anisotropy=s.anisotropyStrength),s.anisotropyRotation!==void 0&&(o.anisotropyRotation=s.anisotropyRotation),s.anisotropyTexture!==void 0&&n.push(r.assignTexture(o,"anisotropyMap",s.anisotropyTexture)),Promise.all(n)}},qi=class{constructor(e){this.parser=e,this.name=Te.KHR_TEXTURE_BASISU}loadTexture(e){let o=this.parser,r=o.json,i=r.textures[e];if(!i.extensions||!i.extensions[this.name])return null;let n=i.extensions[this.name],s=o.options.ktx2Loader;if(!s){if(r.extensionsRequired&&r.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return o.loadTextureImage(e,n.source,s)}},Yi=class{constructor(e){this.parser=e,this.name=Te.EXT_TEXTURE_WEBP,this.isSupported=null}loadTexture(e){let o=this.name,r=this.parser,i=r.json,n=i.textures[e];if(!n.extensions||!n.extensions[o])return null;let s=n.extensions[o],l=i.images[s.source],a=r.textureLoader;if(l.uri){let c=r.options.manager.getHandler(l.uri);c!==null&&(a=c)}return this.detectSupport().then(function(c){if(c)return r.loadTextureImage(e,s.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(o)>=0)throw new Error("THREE.GLTFLoader: WebP required by asset but unsupported.");return r.loadTexture(e)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(e){let o=new Image;o.src="data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",o.onload=o.onerror=function(){e(o.height===1)}})),this.isSupported}},Qi=class{constructor(e){this.parser=e,this.name=Te.EXT_TEXTURE_AVIF,this.isSupported=null}loadTexture(e){let o=this.name,r=this.parser,i=r.json,n=i.textures[e];if(!n.extensions||!n.extensions[o])return null;let s=n.extensions[o],l=i.images[s.source],a=r.textureLoader;if(l.uri){let c=r.options.manager.getHandler(l.uri);c!==null&&(a=c)}return this.detectSupport().then(function(c){if(c)return r.loadTextureImage(e,s.source,a);if(i.extensionsRequired&&i.extensionsRequired.indexOf(o)>=0)throw new Error("THREE.GLTFLoader: AVIF required by asset but unsupported.");return r.loadTexture(e)})}detectSupport(){return this.isSupported||(this.isSupported=new Promise(function(e){let o=new Image;o.src="data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAABcAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=",o.onload=o.onerror=function(){e(o.height===1)}})),this.isSupported}},Zi=class{constructor(e){this.name=Te.EXT_MESHOPT_COMPRESSION,this.parser=e}loadBufferView(e){let o=this.parser.json,r=o.bufferViews[e];if(r.extensions&&r.extensions[this.name]){let i=r.extensions[this.name],n=this.parser.getDependency("buffer",i.buffer),s=this.parser.options.meshoptDecoder;if(!s||!s.supported){if(o.extensionsRequired&&o.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return n.then(function(l){let a=i.byteOffset||0,c=i.byteLength||0,d=i.count,u=i.byteStride,f=new Uint8Array(l,a,c);return s.decodeGltfBufferAsync?s.decodeGltfBufferAsync(d,u,f,i.mode,i.filter).then(function(h){return h.buffer}):s.ready.then(function(){let h=new ArrayBuffer(d*u);return s.decodeGltfBuffer(new Uint8Array(h),d,u,f,i.mode,i.filter),h})})}else return null}},Ki=class{constructor(e){this.name=Te.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let o=this.parser.json,r=o.nodes[e];if(!r.extensions||!r.extensions[this.name]||r.mesh===void 0)return null;let i=o.meshes[r.mesh];for(let c of i.primitives)if(c.mode!==at.TRIANGLES&&c.mode!==at.TRIANGLE_STRIP&&c.mode!==at.TRIANGLE_FAN&&c.mode!==void 0)return null;let s=r.extensions[this.name].attributes,l=[],a={};for(let c in s)l.push(this.parser.getDependency("accessor",s[c]).then(d=>(a[c]=d,a[c])));return l.length<1?null:(l.push(this.parser.createNodeMesh(e)),Promise.all(l).then(c=>{let d=c.pop(),u=d.isGroup?d.children:[d],f=c[0].count,h=[];for(let p of u){let g=new Yo,m=new lo,x=new mn,M=new lo(1,1,1),v=new il(p.geometry,p.material,f);for(let b=0;b<f;b++)a.TRANSLATION&&m.fromBufferAttribute(a.TRANSLATION,b),a.ROTATION&&x.fromBufferAttribute(a.ROTATION,b),a.SCALE&&M.fromBufferAttribute(a.SCALE,b),v.setMatrixAt(b,g.compose(m,x,M));for(let b in a)if(b==="_COLOR_0"){let y=a[b];v.instanceColor=new kl(y.array,y.itemSize,y.normalized)}else b!=="TRANSLATION"&&b!=="ROTATION"&&b!=="SCALE"&&p.geometry.setAttribute(b,a[b]);pn.prototype.copy.call(v,p),this.parser.assignFinalMaterial(v),h.push(v)}return d.isGroup?(d.clear(),d.add(...h),d):h[0]}))}},yn="glTF",Po=12,nn={JSON:1313821514,BIN:5130562},$i=class{constructor(e){this.name=Te.KHR_BINARY_GLTF,this.content=null,this.body=null;let o=new DataView(e,0,Po),r=new TextDecoder;if(this.header={magic:r.decode(new Uint8Array(e.slice(0,4))),version:o.getUint32(4,!0),length:o.getUint32(8,!0)},this.header.magic!==yn)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");let i=this.header.length-Po,n=new DataView(e,Po),s=0;for(;s<i;){let l=n.getUint32(s,!0);s+=4;let a=n.getUint32(s,!0);if(s+=4,a===nn.JSON){let c=new Uint8Array(e,Po+s,l);this.content=r.decode(c)}else if(a===nn.BIN){let c=Po+s;this.body=e.slice(c,c+l)}s+=l}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}},Ji=class{constructor(e,o){if(!o)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=Te.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=o,this.dracoLoader.preload()}decodePrimitive(e,o){let r=this.json,i=this.dracoLoader,n=e.extensions[this.name].bufferView,s=e.extensions[this.name].attributes,l={},a={},c={};for(let d in s){let u=ir[d]||d.toLowerCase();l[u]=s[d]}for(let d in e.attributes){let u=ir[d]||d.toLowerCase();if(s[d]!==void 0){let f=r.accessors[e.attributes[d]],h=co[f.componentType];c[u]=h.name,a[u]=f.normalized===!0}}return o.getDependency("bufferView",n).then(function(d){return new Promise(function(u,f){i.decodeDracoFile(d,function(h){for(let p in h.attributes){let g=h.attributes[p],m=a[p];m!==void 0&&(g.normalized=m)}u(h)},l,c,Ct,f)})})}},er=class{constructor(){this.name=Te.KHR_TEXTURE_TRANSFORM}extendTexture(e,o){return(o.texCoord===void 0||o.texCoord===e.channel)&&o.offset===void 0&&o.rotation===void 0&&o.scale===void 0||(e=e.clone(),o.texCoord!==void 0&&(e.channel=o.texCoord),o.offset!==void 0&&e.offset.fromArray(o.offset),o.rotation!==void 0&&(e.rotation=o.rotation),o.scale!==void 0&&e.repeat.fromArray(o.scale),e.needsUpdate=!0),e}},tr=class{constructor(){this.name=Te.KHR_MESH_QUANTIZATION}},Zo=class extends sl{constructor(e,o,r,i){super(e,o,r,i)}copySampleValue_(e){let o=this.resultBuffer,r=this.sampleValues,i=this.valueSize,n=e*i*3+i;for(let s=0;s!==i;s++)o[s]=r[n+s];return o}interpolate_(e,o,r,i){let n=this.resultBuffer,s=this.sampleValues,l=this.valueSize,a=l*2,c=l*3,d=i-o,u=(r-o)/d,f=u*u,h=f*u,p=e*c,g=p-c,m=-2*h+3*f,x=h-f,M=1-m,v=x-f+u;for(let b=0;b!==l;b++){let y=s[g+b+l],w=s[g+b+a]*d,S=s[p+b+l],T=s[p+b]*d;n[b]=M*y+v*w+m*S+x*T}return n}},Vl=new mn,or=class extends Zo{interpolate_(e,o,r,i){let n=super.interpolate_(e,o,r,i);return Vl.fromArray(n).normalize().toArray(n),n}},at={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},co={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},sn={9728:hn,9729:ki,9984:xl,9985:fl,9986:yl,9987:un},an={33071:$a,33648:gl,10497:Ii},Pi={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},ir={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},Ot={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},Ul={CUBICSPLINE:void 0,LINEAR:dn,STEP:al},Ei={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function Nl(t){return t.DefaultMaterial===void 0&&(t.DefaultMaterial=new fn({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:tl})),t.DefaultMaterial}function $t(t,e,o){for(let r in o.extensions)t[r]===void 0&&(e.userData.gltfExtensions=e.userData.gltfExtensions||{},e.userData.gltfExtensions[r]=o.extensions[r])}function Et(t,e){e.extras!==void 0&&(typeof e.extras=="object"?Object.assign(t.userData,e.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+e.extras))}function Ol(t,e,o){let r=!1,i=!1,n=!1;for(let c=0,d=e.length;c<d;c++){let u=e[c];if(u.POSITION!==void 0&&(r=!0),u.NORMAL!==void 0&&(i=!0),u.COLOR_0!==void 0&&(n=!0),r&&i&&n)break}if(!r&&!i&&!n)return Promise.resolve(t);let s=[],l=[],a=[];for(let c=0,d=e.length;c<d;c++){let u=e[c];if(r){let f=u.POSITION!==void 0?o.getDependency("accessor",u.POSITION):t.attributes.position;s.push(f)}if(i){let f=u.NORMAL!==void 0?o.getDependency("accessor",u.NORMAL):t.attributes.normal;l.push(f)}if(n){let f=u.COLOR_0!==void 0?o.getDependency("accessor",u.COLOR_0):t.attributes.color;a.push(f)}}return Promise.all([Promise.all(s),Promise.all(l),Promise.all(a)]).then(function(c){let d=c[0],u=c[1],f=c[2];return r&&(t.morphAttributes.position=d),i&&(t.morphAttributes.normal=u),n&&(t.morphAttributes.color=f),t.morphTargetsRelative=!0,t})}function Bl(t,e){if(t.updateMorphTargets(),e.weights!==void 0)for(let o=0,r=e.weights.length;o<r;o++)t.morphTargetInfluences[o]=e.weights[o];if(e.extras&&Array.isArray(e.extras.targetNames)){let o=e.extras.targetNames;if(t.morphTargetInfluences.length===o.length){t.morphTargetDictionary={};for(let r=0,i=o.length;r<i;r++)t.morphTargetDictionary[o[r]]=r}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function Dl(t){let e,o=t.extensions&&t.extensions[Te.KHR_DRACO_MESH_COMPRESSION];if(o?e="draco:"+o.bufferView+":"+o.indices+":"+Ci(o.attributes):e=t.indices+":"+Ci(t.attributes)+":"+t.mode,t.targets!==void 0)for(let r=0,i=t.targets.length;r<i;r++)e+=":"+Ci(t.targets[r]);return e}function Ci(t){let e="",o=Object.keys(t).sort();for(let r=0,i=o.length;r<i;r++)e+=o[r]+":"+t[o[r]]+";";return e}function rr(t){switch(t){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function Fl(t){return t.search(/\.jpe?g($|\?)/i)>0||t.search(/^data\:image\/jpeg/)===0?"image/jpeg":t.search(/\.webp($|\?)/i)>0||t.search(/^data\:image\/webp/)===0?"image/webp":t.search(/\.ktx2($|\?)/i)>0||t.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}var zl=new Yo,nr=class{constructor(e={},o={}){this.json=e,this.extensions={},this.plugins={},this.options=o,this.cache=new Il,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let r=!1,i=-1,n=!1,s=-1;if(typeof navigator<"u"){let l=navigator.userAgent;r=/^((?!chrome|android).)*safari/i.test(l)===!0;let a=l.match(/Version\/(\d+)/);i=r&&a?parseInt(a[1],10):-1,n=l.indexOf("Firefox")>-1,s=n?l.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||r&&i<17||n&&s<98?this.textureLoader=new Pl(this.options.manager):this.textureLoader=new ol(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new cn(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,o){let r=this,i=this.json,n=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(s){return s._markDefs&&s._markDefs()}),Promise.all(this._invokeAll(function(s){return s.beforeRoot&&s.beforeRoot()})).then(function(){return Promise.all([r.getDependencies("scene"),r.getDependencies("animation"),r.getDependencies("camera")])}).then(function(s){let l={scene:s[0][i.scene||0],scenes:s[0],animations:s[1],cameras:s[2],asset:i.asset,parser:r,userData:{}};return $t(n,l,i),Et(l,i),Promise.all(r._invokeAll(function(a){return a.afterRoot&&a.afterRoot(l)})).then(function(){for(let a of l.scenes)a.updateMatrixWorld();e(l)})}).catch(o)}_markDefs(){let e=this.json.nodes||[],o=this.json.skins||[],r=this.json.meshes||[];for(let i=0,n=o.length;i<n;i++){let s=o[i].joints;for(let l=0,a=s.length;l<a;l++)e[s[l]].isBone=!0}for(let i=0,n=e.length;i<n;i++){let s=e[i];s.mesh!==void 0&&(this._addNodeRef(this.meshCache,s.mesh),s.skin!==void 0&&(r[s.mesh].isSkinnedMesh=!0)),s.camera!==void 0&&this._addNodeRef(this.cameraCache,s.camera)}}_addNodeRef(e,o){o!==void 0&&(e.refs[o]===void 0&&(e.refs[o]=e.uses[o]=0),e.refs[o]++)}_getNodeRef(e,o,r){if(e.refs[o]<=1)return r;let i=r.clone(),n=(s,l)=>{let a=this.associations.get(s);a!=null&&this.associations.set(l,a);for(let[c,d]of s.children.entries())n(d,l.children[c])};return n(r,i),i.name+="_instance_"+e.uses[o]++,i}_invokeOne(e){let o=Object.values(this.plugins);o.push(this);for(let r=0;r<o.length;r++){let i=e(o[r]);if(i)return i}return null}_invokeAll(e){let o=Object.values(this.plugins);o.unshift(this);let r=[];for(let i=0;i<o.length;i++){let n=e(o[i]);n&&r.push(n)}return r}getDependency(e,o){let r=e+":"+o,i=this.cache.get(r);if(!i){switch(e){case"scene":i=this.loadScene(o);break;case"node":i=this._invokeOne(function(n){return n.loadNode&&n.loadNode(o)});break;case"mesh":i=this._invokeOne(function(n){return n.loadMesh&&n.loadMesh(o)});break;case"accessor":i=this.loadAccessor(o);break;case"bufferView":i=this._invokeOne(function(n){return n.loadBufferView&&n.loadBufferView(o)});break;case"buffer":i=this.loadBuffer(o);break;case"material":i=this._invokeOne(function(n){return n.loadMaterial&&n.loadMaterial(o)});break;case"texture":i=this._invokeOne(function(n){return n.loadTexture&&n.loadTexture(o)});break;case"skin":i=this.loadSkin(o);break;case"animation":i=this._invokeOne(function(n){return n.loadAnimation&&n.loadAnimation(o)});break;case"camera":i=this.loadCamera(o);break;default:if(i=this._invokeOne(function(n){return n!=this&&n.getDependency&&n.getDependency(e,o)}),!i)throw new Error("Unknown type: "+e);break}this.cache.add(r,i)}return i}getDependencies(e){let o=this.cache.get(e);if(!o){let r=this,i=this.json[e+(e==="mesh"?"es":"s")]||[];o=Promise.all(i.map(function(n,s){return r.getDependency(e,s)})),this.cache.add(e,o)}return o}loadBuffer(e){let o=this.json.buffers[e],r=this.fileLoader;if(o.type&&o.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+o.type+" buffer type is not supported.");if(o.uri===void 0&&e===0)return Promise.resolve(this.extensions[Te.KHR_BINARY_GLTF].body);let i=this.options;return new Promise(function(n,s){r.load(Co.resolveURL(o.uri,i.path),n,void 0,function(){s(new Error('THREE.GLTFLoader: Failed to load buffer "'+o.uri+'".'))})})}loadBufferView(e){let o=this.json.bufferViews[e];return this.getDependency("buffer",o.buffer).then(function(r){let i=o.byteLength||0,n=o.byteOffset||0;return r.slice(n,n+i)})}loadAccessor(e){let o=this,r=this.json,i=this.json.accessors[e];if(i.bufferView===void 0&&i.sparse===void 0){let s=Pi[i.type],l=co[i.componentType],a=i.normalized===!0,c=new l(i.count*s);return Promise.resolve(new Si(c,s,a))}let n=[];return i.bufferView!==void 0?n.push(this.getDependency("bufferView",i.bufferView)):n.push(null),i.sparse!==void 0&&(n.push(this.getDependency("bufferView",i.sparse.indices.bufferView)),n.push(this.getDependency("bufferView",i.sparse.values.bufferView))),Promise.all(n).then(function(s){let l=s[0],a=Pi[i.type],c=co[i.componentType],d=c.BYTES_PER_ELEMENT,u=d*a,f=i.byteOffset||0,h=i.bufferView!==void 0?r.bufferViews[i.bufferView].byteStride:void 0,p=i.normalized===!0,g,m;if(h&&h!==u){let x=Math.floor(f/h),M="InterleavedBuffer:"+i.bufferView+":"+i.componentType+":"+x+":"+i.count,v=o.cache.get(M);v||(g=new c(l,x*h,i.count*h/d),v=new rl(g,h/d),o.cache.add(M,v)),m=new nl(v,a,f%h/d,p)}else l===null?g=new c(i.count*a):g=new c(l,f,i.count*a),m=new Si(g,a,p);if(i.sparse!==void 0){let x=Pi.SCALAR,M=co[i.sparse.indices.componentType],v=i.sparse.indices.byteOffset||0,b=i.sparse.values.byteOffset||0,y=new M(s[1],v,i.sparse.count*x),w=new c(s[2],b,i.sparse.count*a);l!==null&&(m=new Si(m.array.slice(),m.itemSize,m.normalized)),m.normalized=!1;for(let S=0,T=y.length;S<T;S++){let R=y[S];if(m.setX(R,w[S*a]),a>=2&&m.setY(R,w[S*a+1]),a>=3&&m.setZ(R,w[S*a+2]),a>=4&&m.setW(R,w[S*a+3]),a>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}m.normalized=p}return m})}loadTexture(e){let o=this.json,r=this.options,n=o.textures[e].source,s=o.images[n],l=this.textureLoader;if(s.uri){let a=r.manager.getHandler(s.uri);a!==null&&(l=a)}return this.loadTextureImage(e,n,l)}loadTextureImage(e,o,r){let i=this,n=this.json,s=n.textures[e],l=n.images[o],a=(l.uri||l.bufferView)+":"+s.sampler;if(this.textureCache[a])return this.textureCache[a];let c=this.loadImageSource(o,r).then(function(d){d.flipY=!1,d.name=s.name||l.name||"",d.name===""&&typeof l.uri=="string"&&l.uri.startsWith("data:image/")===!1&&(d.name=l.uri);let f=(n.samplers||{})[s.sampler]||{};return d.magFilter=sn[f.magFilter]||ki,d.minFilter=sn[f.minFilter]||un,d.wrapS=an[f.wrapS]||Ii,d.wrapT=an[f.wrapT]||Ii,d.generateMipmaps=!d.isCompressedTexture&&d.minFilter!==hn&&d.minFilter!==ki,i.associations.set(d,{textures:e}),d}).catch(function(){return null});return this.textureCache[a]=c,c}loadImageSource(e,o){let r=this,i=this.json,n=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(u=>u.clone());let s=i.images[e],l=self.URL||self.webkitURL,a=s.uri||"",c=!1;if(s.bufferView!==void 0)a=r.getDependency("bufferView",s.bufferView).then(function(u){c=!0;let f=new Blob([u],{type:s.mimeType});return a=l.createObjectURL(f),a});else if(s.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+e+" is missing URI and bufferView");let d=Promise.resolve(a).then(function(u){return new Promise(function(f,h){let p=f;o.isImageBitmapLoader===!0&&(p=function(g){let m=new on(g);m.needsUpdate=!0,f(m)}),o.load(Co.resolveURL(u,n.path),p,void 0,h)})}).then(function(u){return c===!0&&l.revokeObjectURL(a),Et(u,s),u.userData.mimeType=s.mimeType||Fl(s.uri),u}).catch(function(u){throw console.error("THREE.GLTFLoader: Couldn't load texture",a),u});return this.sourceCache[e]=d,d}assignTexture(e,o,r,i){let n=this;return this.getDependency("texture",r.index).then(function(s){if(!s)return null;if(r.texCoord!==void 0&&r.texCoord>0&&(s=s.clone(),s.channel=r.texCoord),n.extensions[Te.KHR_TEXTURE_TRANSFORM]){let l=r.extensions!==void 0?r.extensions[Te.KHR_TEXTURE_TRANSFORM]:void 0;if(l){let a=n.associations.get(s);s=n.extensions[Te.KHR_TEXTURE_TRANSFORM].extendTexture(s,l),n.associations.set(s,a)}}return i!==void 0&&(s.colorSpace=i),e[o]=s,s})}assignFinalMaterial(e){let o=e.geometry,r=e.material,i=o.attributes.tangent===void 0,n=o.attributes.color!==void 0,s=o.attributes.normal===void 0;if(e.isPoints){let l="PointsMaterial:"+r.uuid,a=this.cache.get(l);a||(a=new _l,Ri.prototype.copy.call(a,r),a.color.copy(r.color),a.map=r.map,a.sizeAttenuation=!1,this.cache.add(l,a)),r=a}else if(e.isLine){let l="LineBasicMaterial:"+r.uuid,a=this.cache.get(l);a||(a=new cl,Ri.prototype.copy.call(a,r),a.color.copy(r.color),a.map=r.map,this.cache.add(l,a)),r=a}if(i||n||s){let l="ClonedMaterial:"+r.uuid+":";i&&(l+="derivative-tangents:"),n&&(l+="vertex-colors:"),s&&(l+="flat-shading:");let a=this.cache.get(l);a||(a=r.clone(),n&&(a.vertexColors=!0),s&&(a.flatShading=!0),i&&(a.normalScale&&(a.normalScale.y*=-1),a.clearcoatNormalScale&&(a.clearcoatNormalScale.y*=-1)),this.cache.add(l,a),this.associations.set(a,this.associations.get(r))),r=a}e.material=r}getMaterialType(){return fn}loadMaterial(e){let o=this,r=this.json,i=this.extensions,n=r.materials[e],s,l={},a=n.extensions||{},c=[];if(a[Te.KHR_MATERIALS_UNLIT]){let u=i[Te.KHR_MATERIALS_UNLIT];s=u.getMaterialType(),c.push(u.extendParams(l,n,o))}else{let u=n.pbrMetallicRoughness||{};if(l.color=new Jt(1,1,1),l.opacity=1,Array.isArray(u.baseColorFactor)){let f=u.baseColorFactor;l.color.setRGB(f[0],f[1],f[2],Ct),l.opacity=f[3]}u.baseColorTexture!==void 0&&c.push(o.assignTexture(l,"map",u.baseColorTexture,ko)),l.metalness=u.metallicFactor!==void 0?u.metallicFactor:1,l.roughness=u.roughnessFactor!==void 0?u.roughnessFactor:1,u.metallicRoughnessTexture!==void 0&&(c.push(o.assignTexture(l,"metalnessMap",u.metallicRoughnessTexture)),c.push(o.assignTexture(l,"roughnessMap",u.metallicRoughnessTexture))),s=this._invokeOne(function(f){return f.getMaterialType&&f.getMaterialType(e)}),c.push(Promise.all(this._invokeAll(function(f){return f.extendMaterialParams&&f.extendMaterialParams(e,l)})))}n.doubleSided===!0&&(l.side=el);let d=n.alphaMode||Ei.OPAQUE;if(d===Ei.BLEND?(l.transparent=!0,l.depthWrite=!1):(l.transparent=!1,d===Ei.MASK&&(l.alphaTest=n.alphaCutoff!==void 0?n.alphaCutoff:.5)),n.normalTexture!==void 0&&s!==Eo&&(c.push(o.assignTexture(l,"normalMap",n.normalTexture)),l.normalScale=new gn(1,1),n.normalTexture.scale!==void 0)){let u=n.normalTexture.scale;l.normalScale.set(u,u)}if(n.occlusionTexture!==void 0&&s!==Eo&&(c.push(o.assignTexture(l,"aoMap",n.occlusionTexture)),n.occlusionTexture.strength!==void 0&&(l.aoMapIntensity=n.occlusionTexture.strength)),n.emissiveFactor!==void 0&&s!==Eo){let u=n.emissiveFactor;l.emissive=new Jt().setRGB(u[0],u[1],u[2],Ct)}return n.emissiveTexture!==void 0&&s!==Eo&&c.push(o.assignTexture(l,"emissiveMap",n.emissiveTexture,ko)),Promise.all(c).then(function(){let u=new s(l);return n.name&&(u.name=n.name),Et(u,n),o.associations.set(u,{materials:e}),n.extensions&&$t(i,u,n),u})}createUniqueName(e){let o=Tl.sanitizeNodeName(e||"");return o in this.nodeNamesUsed?o+"_"+ ++this.nodeNamesUsed[o]:(this.nodeNamesUsed[o]=0,o)}loadGeometries(e){let o=this,r=this.extensions,i=this.primitiveCache;function n(l){return r[Te.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(l,o).then(function(a){return ln(a,l,o)})}let s=[];for(let l=0,a=e.length;l<a;l++){let c=e[l],d=Dl(c),u=i[d];if(u)s.push(u.promise);else{let f;c.extensions&&c.extensions[Te.KHR_DRACO_MESH_COMPRESSION]?f=n(c):f=ln(new Ka,c,o),i[d]={primitive:c,promise:f},s.push(f)}}return Promise.all(s)}loadMesh(e){let o=this,r=this.json,i=this.extensions,n=r.meshes[e],s=n.primitives,l=[];for(let a=0,c=s.length;a<c;a++){let d=s[a].material===void 0?Nl(this.cache):this.getDependency("material",s[a].material);l.push(d)}return l.push(o.loadGeometries(s)),Promise.all(l).then(function(a){let c=a.slice(0,a.length-1),d=a[a.length-1],u=[];for(let h=0,p=d.length;h<p;h++){let g=d[h],m=s[h],x,M=c[h];if(m.mode===at.TRIANGLES||m.mode===at.TRIANGLE_STRIP||m.mode===at.TRIANGLE_FAN||m.mode===void 0)x=n.isSkinnedMesh===!0?new Sl(g,M):new ml(g,M),x.isSkinnedMesh===!0&&x.normalizeSkinWeights(),m.mode===at.TRIANGLE_STRIP?x.geometry=Ai(x.geometry,Cl):m.mode===at.TRIANGLE_FAN&&(x.geometry=Ai(x.geometry,El));else if(m.mode===at.LINES)x=new ul(g,M);else if(m.mode===at.LINE_STRIP)x=new ll(g,M);else if(m.mode===at.LINE_LOOP)x=new dl(g,M);else if(m.mode===at.POINTS)x=new wl(g,M);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+m.mode);Object.keys(x.geometry.morphAttributes).length>0&&Bl(x,n),x.name=o.createUniqueName(n.name||"mesh_"+e),Et(x,n),m.extensions&&$t(i,x,m),o.assignFinalMaterial(x),u.push(x)}for(let h=0,p=u.length;h<p;h++)o.associations.set(u[h],{meshes:e,primitives:h});if(u.length===1)return n.extensions&&$t(i,u[0],n),u[0];let f=new Li;n.extensions&&$t(i,f,n),o.associations.set(f,{meshes:e});for(let h=0,p=u.length;h<p;h++)f.add(u[h]);return f})}loadCamera(e){let o,r=this.json.cameras[e],i=r[r.type];if(!i){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return r.type==="perspective"?o=new vl(pl.radToDeg(i.yfov),i.aspectRatio||1,i.znear||1,i.zfar||2e6):r.type==="orthographic"&&(o=new bl(-i.xmag,i.xmag,i.ymag,-i.ymag,i.znear,i.zfar)),r.name&&(o.name=this.createUniqueName(r.name)),Et(o,r),Promise.resolve(o)}loadSkin(e){let o=this.json.skins[e],r=[];for(let i=0,n=o.joints.length;i<n;i++)r.push(this._loadNodeShallow(o.joints[i]));return o.inverseBindMatrices!==void 0?r.push(this.getDependency("accessor",o.inverseBindMatrices)):r.push(null),Promise.all(r).then(function(i){let n=i.pop(),s=i,l=[],a=[];for(let c=0,d=s.length;c<d;c++){let u=s[c];if(u){l.push(u);let f=new Yo;n!==null&&f.fromArray(n.array,c*16),a.push(f)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',o.joints[c])}return new Al(l,a)})}loadAnimation(e){let o=this.json,r=this,i=o.animations[e],n=i.name?i.name:"animation_"+e,s=[],l=[],a=[],c=[],d=[];for(let u=0,f=i.channels.length;u<f;u++){let h=i.channels[u],p=i.samplers[h.sampler],g=h.target,m=g.node,x=i.parameters!==void 0?i.parameters[p.input]:p.input,M=i.parameters!==void 0?i.parameters[p.output]:p.output;g.node!==void 0&&(s.push(this.getDependency("node",m)),l.push(this.getDependency("accessor",x)),a.push(this.getDependency("accessor",M)),c.push(p),d.push(g))}return Promise.all([Promise.all(s),Promise.all(l),Promise.all(a),Promise.all(c),Promise.all(d)]).then(function(u){let f=u[0],h=u[1],p=u[2],g=u[3],m=u[4],x=[];for(let M=0,v=f.length;M<v;M++){let b=f[M],y=h[M],w=p[M],S=g[M],T=m[M];if(b===void 0)continue;b.updateMatrix&&b.updateMatrix();let R=r._createAnimationTracks(b,y,w,S,T);if(R)for(let P=0;P<R.length;P++)x.push(R[P])}return new Ya(n,void 0,x)})}createNodeMesh(e){let o=this.json,r=this,i=o.nodes[e];return i.mesh===void 0?null:r.getDependency("mesh",i.mesh).then(function(n){let s=r._getNodeRef(r.meshCache,i.mesh,n);return i.weights!==void 0&&s.traverse(function(l){if(l.isMesh)for(let a=0,c=i.weights.length;a<c;a++)l.morphTargetInfluences[a]=i.weights[a]}),s})}loadNode(e){let o=this.json,r=this,i=o.nodes[e],n=r._loadNodeShallow(e),s=[],l=i.children||[];for(let c=0,d=l.length;c<d;c++)s.push(r.getDependency("node",l[c]));let a=i.skin===void 0?Promise.resolve(null):r.getDependency("skin",i.skin);return Promise.all([n,Promise.all(s),a]).then(function(c){let d=c[0],u=c[1],f=c[2];f!==null&&d.traverse(function(h){h.isSkinnedMesh&&h.bind(f,zl)});for(let h=0,p=u.length;h<p;h++)d.add(u[h]);return d})}_loadNodeShallow(e){let o=this.json,r=this.extensions,i=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let n=o.nodes[e],s=n.name?i.createUniqueName(n.name):"",l=[],a=i._invokeOne(function(c){return c.createNodeMesh&&c.createNodeMesh(e)});return a&&l.push(a),n.camera!==void 0&&l.push(i.getDependency("camera",n.camera).then(function(c){return i._getNodeRef(i.cameraCache,n.camera,c)})),i._invokeAll(function(c){return c.createNodeAttachment&&c.createNodeAttachment(e)}).forEach(function(c){l.push(c)}),this.nodeCache[e]=Promise.all(l).then(function(c){let d;if(n.isBone===!0?d=new Qa:c.length>1?d=new Li:c.length===1?d=c[0]:d=new pn,d!==c[0])for(let u=0,f=c.length;u<f;u++)d.add(c[u]);if(n.name&&(d.userData.name=n.name,d.name=s),Et(d,n),n.extensions&&$t(r,d,n),n.matrix!==void 0){let u=new Yo;u.fromArray(n.matrix),d.applyMatrix4(u)}else n.translation!==void 0&&d.position.fromArray(n.translation),n.rotation!==void 0&&d.quaternion.fromArray(n.rotation),n.scale!==void 0&&d.scale.fromArray(n.scale);return i.associations.has(d)||i.associations.set(d,{}),i.associations.get(d).nodes=e,d}),this.nodeCache[e]}loadScene(e){let o=this.extensions,r=this.json.scenes[e],i=this,n=new Li;r.name&&(n.name=i.createUniqueName(r.name)),Et(n,r),r.extensions&&$t(o,n,r);let s=r.nodes||[],l=[];for(let a=0,c=s.length;a<c;a++)l.push(i.getDependency("node",s[a]));return Promise.all(l).then(function(a){for(let d=0,u=a.length;d<u;d++)n.add(a[d]);let c=d=>{let u=new Map;for(let[f,h]of i.associations)(f instanceof Ri||f instanceof on)&&u.set(f,h);return d.traverse(f=>{let h=i.associations.get(f);h!=null&&u.set(f,h)}),u};return i.associations=c(n),n})}_createAnimationTracks(e,o,r,i,n){let s=[],l=e.name?e.name:e.uuid,a=[];Ot[n.path]===Ot.weights?e.traverse(function(f){f.morphTargetInfluences&&a.push(f.name?f.name:f.uuid)}):a.push(l);let c;switch(Ot[n.path]){case Ot.weights:c=en;break;case Ot.rotation:c=tn;break;case Ot.position:case Ot.scale:c=rn;break;default:r.itemSize===1?c=en:c=rn;break}let d=i.interpolation!==void 0?Ul[i.interpolation]:dn,u=this._getArrayFromAccessor(r);for(let f=0,h=a.length;f<h;f++){let p=new c(a[f]+"."+Ot[n.path],o.array,u,d);i.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(p),s.push(p)}return s}_getArrayFromAccessor(e){let o=e.array;if(e.normalized){let r=rr(o.constructor),i=new Float32Array(o.length);for(let n=0,s=o.length;n<s;n++)i[n]=o[n]*r;o=i}return o}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(r){let i=this instanceof tn?or:Zo;return new i(this.times,this.values,this.getValueSize()/3,r)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function Hl(t,e,o){let r=e.attributes,i=new Za;if(r.POSITION!==void 0){let l=o.json.accessors[r.POSITION],a=l.min,c=l.max;if(a!==void 0&&c!==void 0){if(i.set(new lo(a[0],a[1],a[2]),new lo(c[0],c[1],c[2])),l.normalized){let d=rr(co[l.componentType]);i.min.multiplyScalar(d),i.max.multiplyScalar(d)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;let n=e.targets;if(n!==void 0){let l=new lo,a=new lo;for(let c=0,d=n.length;c<d;c++){let u=n[c];if(u.POSITION!==void 0){let f=o.json.accessors[u.POSITION],h=f.min,p=f.max;if(h!==void 0&&p!==void 0){if(a.setX(Math.max(Math.abs(h[0]),Math.abs(p[0]))),a.setY(Math.max(Math.abs(h[1]),Math.abs(p[1]))),a.setZ(Math.max(Math.abs(h[2]),Math.abs(p[2]))),f.normalized){let g=rr(co[f.componentType]);a.multiplyScalar(g)}l.max(a)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}i.expandByVector(l)}t.boundingBox=i;let s=new Ll;i.getCenter(s.center),s.radius=i.min.distanceTo(i.max)/2,t.boundingSphere=s}function ln(t,e,o){let r=e.attributes,i=[];function n(s,l){return o.getDependency("accessor",s).then(function(a){t.setAttribute(l,a)})}for(let s in r){let l=ir[s]||s.toLowerCase();l in t.attributes||i.push(n(r[s],l))}if(e.indices!==void 0&&!t.index){let s=o.getDependency("accessor",e.indices).then(function(l){t.setIndex(l)});i.push(s)}return Jr.workingColorSpace!==Ct&&"COLOR_0"in r&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${Jr.workingColorSpace}" not supported.`),Et(t,e),Hl(t,e,o),Promise.all(i).then(function(){return e.targets!==void 0?Ol(t,e.targets,o):t})}import*as es from"../island/three.module.min.js";import*as Dt from"../island/three.module.min.js";import*as Ar from"../island/three.module.min.js";import*as ts from"../island/three.module.min.js";import*as ft from"../island/three.module.min.js";import*as Vt from"../island/three.module.min.js";import*as li from"../island/three.module.min.js";import*as ht from"../island/three.module.min.js";import*as Ue from"../island/three.module.min.js";import*as Do from"../island/three.module.min.js";import*as Ft from"../island/three.module.min.js";import*as We from"../island/three.module.min.js";import*as Sr from"../island/three.module.min.js";import*as Fe from"../island/three.module.min.js";import*as xr from"../island/three.module.min.js";import*as os from"../island/three.module.min.js";import*as ci from"../island/three.module.min.js";import*as ys from"../island/three.module.min.js";import*as xs from"../island/three.module.min.js";import*as Pe from"../island/three.module.min.js";import*as bs from"../island/three.module.min.js";import*as ws from"../island/three.module.min.js";import*as rt from"../island/three.module.min.js";import*as _t from"../island/three.module.min.js";import*as Rr from"../island/three.module.min.js";import*as Fo from"../island/three.module.min.js";import*as kt from"../island/three.module.min.js";import*as Ht from"../island/three.module.min.js";import*as zo from"../island/three.module.min.js";import*as xo from"../island/three.module.min.js";import*as Er from"../island/three.module.min.js";import*as It from"../island/three.module.min.js";import*as zt from"../island/three.module.min.js";import*as io from"../island/three.module.min.js";import*as Wt from"../island/three.module.min.js";import*as ro from"../island/three.module.min.js";import*as di from"../island/three.module.min.js";import*as Je from"../island/three.module.min.js";import*as Ts from"../island/three.module.min.js";import*as As from"../island/three.module.min.js";import*as ct from"../island/three.module.min.js";import*as Cs from"../island/three.module.min.js";import*as bo from"../island/three.module.min.js";import*as ks from"../island/three.module.min.js";import*as Is from"../island/three.module.min.js";import*as ui from"../island/three.module.min.js";import*as jt from"../island/three.module.min.js";import{BufferAttribute as kr}from"../island/three.module.min.js";var Ko=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Re=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),xn=class extends es.Object3D{constructor(t){super(),this.weight=0,this.isBinary=!1,this.overrideBlink="none",this.overrideLookAt="none",this.overrideMouth="none",this._binds=[],this.name=`VRMExpression_${t}`,this.expressionName=t,this.type="VRMExpression",this.visible=!1}get binds(){return this._binds}get overrideBlinkAmount(){return this.overrideBlink==="block"?0<this.outputWeight?1:0:this.overrideBlink==="blend"?this.outputWeight:0}get overrideLookAtAmount(){return this.overrideLookAt==="block"?0<this.outputWeight?1:0:this.overrideLookAt==="blend"?this.outputWeight:0}get overrideMouthAmount(){return this.overrideMouth==="block"?0<this.outputWeight?1:0:this.overrideMouth==="blend"?this.outputWeight:0}get outputWeight(){return this.isBinary?this.weight>.5?1:0:this.weight}addBind(t){this._binds.push(t)}deleteBind(t){let e=this._binds.indexOf(t);e>=0&&this._binds.splice(e,1)}applyWeight(t){var e;let o=this.outputWeight;o*=(e=t?.multiplier)!=null?e:1,this.isBinary&&o<1&&(o=0),this._binds.forEach(r=>r.applyWeight(o))}clearAppliedWeight(){this._binds.forEach(t=>t.clearAppliedWeight())}};function is(t,e,o){var r,i;let n=t.parser.json,s=(r=n.nodes)==null?void 0:r[e];if(s==null)return console.warn(`extractPrimitivesInternal: Attempt to use nodes[${e}] of glTF but the node doesn't exist`),null;let l=s.mesh;if(l==null)return null;let a=(i=n.meshes)==null?void 0:i[l];if(a==null)return console.warn(`extractPrimitivesInternal: Attempt to use meshes[${l}] of glTF but the mesh doesn't exist`),null;let c=a.primitives.length,d=[];return o.traverse(u=>{d.length<c&&u.isMesh&&d.push(u)}),d}function bn(t,e){return Re(this,null,function*(){let o=yield t.parser.getDependency("node",e);return is(t,e,o)})}function vn(t){return Re(this,null,function*(){let e=yield t.parser.getDependencies("node"),o=new Map;return e.forEach((r,i)=>{let n=is(t,i,r);n!=null&&o.set(i,n)}),o})}var br={Aa:"aa",Ih:"ih",Ou:"ou",Ee:"ee",Oh:"oh",Blink:"blink",Happy:"happy",Angry:"angry",Sad:"sad",Relaxed:"relaxed",LookUp:"lookUp",Surprised:"surprised",LookDown:"lookDown",LookLeft:"lookLeft",LookRight:"lookRight",BlinkLeft:"blinkLeft",BlinkRight:"blinkRight",Neutral:"neutral"};function rs(t){return Math.max(Math.min(t,1),0)}var Mn=class ns{constructor(){this.blinkExpressionNames=["blink","blinkLeft","blinkRight"],this.lookAtExpressionNames=["lookLeft","lookRight","lookUp","lookDown"],this.mouthExpressionNames=["aa","ee","ih","oh","ou"],this._expressions=[],this._expressionMap={}}get expressions(){return this._expressions.concat()}get expressionMap(){return Object.assign({},this._expressionMap)}get presetExpressionMap(){let e={},o=new Set(Object.values(br));return Object.entries(this._expressionMap).forEach(([r,i])=>{o.has(r)&&(e[r]=i)}),e}get customExpressionMap(){let e={},o=new Set(Object.values(br));return Object.entries(this._expressionMap).forEach(([r,i])=>{o.has(r)||(e[r]=i)}),e}copy(e){return this._expressions.concat().forEach(o=>{this.unregisterExpression(o)}),e._expressions.forEach(o=>{this.registerExpression(o)}),this.blinkExpressionNames=e.blinkExpressionNames.concat(),this.lookAtExpressionNames=e.lookAtExpressionNames.concat(),this.mouthExpressionNames=e.mouthExpressionNames.concat(),this}clone(){return new ns().copy(this)}getExpression(e){var o;return(o=this._expressionMap[e])!=null?o:null}registerExpression(e){this._expressions.push(e),this._expressionMap[e.expressionName]=e}unregisterExpression(e){let o=this._expressions.indexOf(e);o===-1&&console.warn("VRMExpressionManager: The specified expressions is not registered"),this._expressions.splice(o,1),delete this._expressionMap[e.expressionName]}getValue(e){var o;let r=this.getExpression(e);return(o=r?.weight)!=null?o:null}setValue(e,o){let r=this.getExpression(e);r&&(r.weight=rs(o))}resetValues(){this._expressions.forEach(e=>{e.weight=0})}getExpressionTrackName(e){let o=this.getExpression(e);return o?`${o.name}.weight`:null}update(){let e=this._calculateWeightMultipliers();this._expressions.forEach(o=>{o.clearAppliedWeight()}),this._expressions.forEach(o=>{let r=1,i=o.expressionName;this.blinkExpressionNames.indexOf(i)!==-1&&(r*=e.blink),this.lookAtExpressionNames.indexOf(i)!==-1&&(r*=e.lookAt),this.mouthExpressionNames.indexOf(i)!==-1&&(r*=e.mouth),o.applyWeight({multiplier:r})})}_calculateWeightMultipliers(){let e=1,o=1,r=1;return this._expressions.forEach(i=>{e-=i.overrideBlinkAmount,o-=i.overrideLookAtAmount,r-=i.overrideMouthAmount}),e=Math.max(0,e),o=Math.max(0,o),r=Math.max(0,r),{blink:e,lookAt:o,mouth:r}}},Io={Color:"color",EmissionColor:"emissionColor",ShadeColor:"shadeColor",MatcapColor:"matcapColor",RimColor:"rimColor",OutlineColor:"outlineColor"},Wl={_Color:Io.Color,_EmissionColor:Io.EmissionColor,_ShadeColor:Io.ShadeColor,_RimColor:Io.RimColor,_OutlineColor:Io.OutlineColor},jl=new Ar.Color,ss=class as{constructor({material:e,type:o,targetValue:r,targetAlpha:i}){this.material=e,this.type=o,this.targetValue=r,this.targetAlpha=i??1;let n=this._initColorBindState(),s=this._initAlphaBindState();this._state={color:n,alpha:s}}applyWeight(e){let{color:o,alpha:r}=this._state;if(o!=null){let{propertyName:i,deltaValue:n}=o,s=this.material[i];s?.add(jl.copy(n).multiplyScalar(e))}if(r!=null){let{propertyName:i,deltaValue:n}=r;this.material[i]!=null&&(this.material[i]+=n*e)}}clearAppliedWeight(){let{color:e,alpha:o}=this._state;if(e!=null){let{propertyName:r,initialValue:i}=e,n=this.material[r];n?.copy(i)}if(o!=null){let{propertyName:r,initialValue:i}=o;this.material[r]!=null&&(this.material[r]=i)}}_initColorBindState(){var e,o,r;let{material:i,type:n,targetValue:s}=this,l=this._getPropertyNameMap(),a=(o=(e=l?.[n])==null?void 0:e[0])!=null?o:null;if(a==null)return console.warn(`Tried to add a material color bind to the material ${(r=i.name)!=null?r:"(no name)"}, the type ${n} but the material or the type is not supported.`),null;let c=i[a].clone(),d=new Ar.Color(s.r-c.r,s.g-c.g,s.b-c.b);return{propertyName:a,initialValue:c,deltaValue:d}}_initAlphaBindState(){var e,o,r;let{material:i,type:n,targetAlpha:s}=this,l=this._getPropertyNameMap(),a=(o=(e=l?.[n])==null?void 0:e[1])!=null?o:null;if(a==null&&s!==1)return console.warn(`Tried to add a material alpha bind to the material ${(r=i.name)!=null?r:"(no name)"}, the type ${n} but the material or the type does not support alpha.`),null;if(a==null)return null;let c=i[a],d=s-c;return{propertyName:a,initialValue:c,deltaValue:d}}_getPropertyNameMap(){var e,o;return(o=(e=Object.entries(as._propertyNameMapMap).find(([r])=>this.material[r]===!0))==null?void 0:e[1])!=null?o:null}};ss._propertyNameMapMap={isMeshStandardMaterial:{color:["color","opacity"],emissionColor:["emissive",null]},isMeshBasicMaterial:{color:["color","opacity"]},isMToonMaterial:{color:["color","opacity"],emissionColor:["emissive",null],outlineColor:["outlineColorFactor",null],matcapColor:["matcapFactor",null],rimColor:["parametricRimColorFactor",null],shadeColor:["shadeColorFactor",null]}};var wn=ss,ri=class{constructor({primitives:t,index:e,weight:o}){this.primitives=t,this.index=e,this.weight=o}applyWeight(t){this.primitives.forEach(e=>{var o;((o=e.morphTargetInfluences)==null?void 0:o[this.index])!=null&&(e.morphTargetInfluences[this.index]+=this.weight*t)})}clearAppliedWeight(){this.primitives.forEach(t=>{var e;((e=t.morphTargetInfluences)==null?void 0:e[this.index])!=null&&(t.morphTargetInfluences[this.index]=0)})}},_n=new ts.Vector2,ls=class cs{constructor({material:e,scale:o,offset:r}){var i,n;this.material=e,this.scale=o,this.offset=r;let s=(i=Object.entries(cs._propertyNamesMap).find(([l])=>e[l]===!0))==null?void 0:i[1];s==null?(console.warn(`Tried to add a texture transform bind to the material ${(n=e.name)!=null?n:"(no name)"} but the material is not supported.`),this._properties=[]):(this._properties=[],s.forEach(l=>{var a;let c=(a=e[l])==null?void 0:a.clone();if(!c)return null;e[l]=c;let d=c.offset.clone(),u=c.repeat.clone(),f=r.clone().sub(d),h=o.clone().sub(u);this._properties.push({name:l,initialOffset:d,deltaOffset:f,initialScale:u,deltaScale:h})}))}applyWeight(e){this._properties.forEach(o=>{let r=this.material[o.name];r!==void 0&&(r.offset.add(_n.copy(o.deltaOffset).multiplyScalar(e)),r.repeat.add(_n.copy(o.deltaScale).multiplyScalar(e)))})}clearAppliedWeight(){this._properties.forEach(e=>{let o=this.material[e.name];o!==void 0&&(o.offset.copy(e.initialOffset),o.repeat.copy(e.initialScale))})}};ls._propertyNamesMap={isMeshStandardMaterial:["map","emissiveMap","bumpMap","normalMap","displacementMap","roughnessMap","metalnessMap","alphaMap"],isMeshBasicMaterial:["map","specularMap","alphaMap"],isMToonMaterial:["map","normalMap","emissiveMap","shadeMultiplyTexture","rimMultiplyTexture","outlineWidthMultiplyTexture","uvAnimationMaskTexture"]};var Tn=ls,Gl=new Set(["1.0","1.0-beta"]),ds=class us{get name(){return"VRMExpressionLoaderPlugin"}constructor(e){this.parser=e}afterRoot(e){return Re(this,null,function*(){e.userData.vrmExpressionManager=yield this._import(e)})}_import(e){return Re(this,null,function*(){let o=yield this._v1Import(e);return o||(yield this._v0Import(e))||null})}_v1Import(e){return Re(this,null,function*(){var o,r;let i=this.parser.json;if(((o=i.extensionsUsed)==null?void 0:o.indexOf("VRMC_vrm"))===-1)return null;let n=(r=i.extensions)==null?void 0:r.VRMC_vrm;if(!n)return null;let s=n.specVersion;if(!Gl.has(s))return console.warn(`VRMExpressionLoaderPlugin: Unknown VRMC_vrm specVersion "${s}"`),null;let l=n.expressions;if(!l)return null;let a=new Set(Object.values(br)),c=new Map;l.preset!=null&&Object.entries(l.preset).forEach(([u,f])=>{if(f!=null){if(!a.has(u)){console.warn(`VRMExpressionLoaderPlugin: Unknown preset name "${u}" detected. Ignoring the expression`);return}c.set(u,f)}}),l.custom!=null&&Object.entries(l.custom).forEach(([u,f])=>{if(a.has(u)){console.warn(`VRMExpressionLoaderPlugin: Custom expression cannot have preset name "${u}". Ignoring the expression`);return}c.set(u,f)});let d=new Mn;return yield Promise.all(Array.from(c.entries()).map(u=>Re(this,[u],function*([f,h]){var p,g,m,x,M,v,b;let y=new xn(f);if(e.scene.add(y),y.isBinary=(p=h.isBinary)!=null?p:!1,y.overrideBlink=(g=h.overrideBlink)!=null?g:"none",y.overrideLookAt=(m=h.overrideLookAt)!=null?m:"none",y.overrideMouth=(x=h.overrideMouth)!=null?x:"none",(M=h.morphTargetBinds)==null||M.forEach(w=>Re(this,null,function*(){var S;if(w.node===void 0||w.index===void 0)return;let T=yield bn(e,w.node),R=w.index;if(!T.every(P=>Array.isArray(P.morphTargetInfluences)&&R<P.morphTargetInfluences.length)){console.warn(`VRMExpressionLoaderPlugin: ${h.name} attempts to index morph #${R} but not found.`);return}y.addBind(new ri({primitives:T,index:R,weight:(S=w.weight)!=null?S:1}))})),h.materialColorBinds||h.textureTransformBinds){let w=[];e.scene.traverse(S=>{let T=S.material;T&&(Array.isArray(T)?w.push(...T):w.push(T))}),(v=h.materialColorBinds)==null||v.forEach(S=>Re(this,null,function*(){w.filter(T=>{var R;let P=(R=this.parser.associations.get(T))==null?void 0:R.materials;return S.material===P}).forEach(T=>{y.addBind(new wn({material:T,type:S.type,targetValue:new Dt.Color().fromArray(S.targetValue),targetAlpha:S.targetValue[3]}))})})),(b=h.textureTransformBinds)==null||b.forEach(S=>Re(this,null,function*(){w.filter(T=>{var R;let P=(R=this.parser.associations.get(T))==null?void 0:R.materials;return S.material===P}).forEach(T=>{var R,P;y.addBind(new Tn({material:T,offset:new Dt.Vector2().fromArray((R=S.offset)!=null?R:[0,0]),scale:new Dt.Vector2().fromArray((P=S.scale)!=null?P:[1,1])}))})}))}d.registerExpression(y)}))),d})}_v0Import(e){return Re(this,null,function*(){var o;let r=this.parser.json,i=(o=r.extensions)==null?void 0:o.VRM;if(!i)return null;let n=i.blendShapeMaster;if(!n)return null;let s=new Mn,l=n.blendShapeGroups;if(!l)return s;let a=new Set;return yield Promise.all(l.map(c=>Re(this,null,function*(){var d;let u=c.presetName,f=u!=null&&us.v0v1PresetNameMap[u]||null,h=f??c.name;if(h==null){console.warn("VRMExpressionLoaderPlugin: One of custom expressions has no name. Ignoring the expression");return}if(a.has(h)){console.warn(`VRMExpressionLoaderPlugin: An expression preset ${u} has duplicated entries. Ignoring the expression`);return}a.add(h);let p=new xn(h);e.scene.add(p),p.isBinary=(d=c.isBinary)!=null?d:!1,c.binds&&c.binds.forEach(m=>Re(this,null,function*(){var x;if(m.mesh===void 0||m.index===void 0)return;let M=[];if((x=r.nodes)==null||x.forEach((b,y)=>{b.mesh===m.mesh&&M.push(y)}),M.length===0){console.warn(`VRMExpressionLoaderPlugin: ${c.name} attempts to bind a morph target to the mesh #${m.mesh} but the mesh is not found or not used in the scene. Ignoring the bind.`);return}let v=m.index;yield Promise.all(M.map(b=>Re(this,null,function*(){var y;let w=yield bn(e,b);if(!w.every(S=>Array.isArray(S.morphTargetInfluences)&&v<S.morphTargetInfluences.length)){console.warn(`VRMExpressionLoaderPlugin: ${c.name} attempts to index ${v}th morph but not found.`);return}p.addBind(new ri({primitives:w,index:v,weight:.01*((y=m.weight)!=null?y:100)}))})))}));let g=c.materialValues;g&&g.length!==0&&g.forEach(m=>{if(m.materialName===void 0||m.propertyName===void 0||m.targetValue===void 0)return;let x=[];e.scene.traverse(v=>{if(v.material){let b=v.material;Array.isArray(b)?x.push(...b.filter(y=>(y.name===m.materialName||y.name===m.materialName+" (Outline)")&&x.indexOf(y)===-1)):b.name===m.materialName&&x.indexOf(b)===-1&&x.push(b)}});let M=m.propertyName;x.forEach(v=>{if(M==="_MainTex_ST"){let y=new Dt.Vector2(m.targetValue[0],m.targetValue[1]),w=new Dt.Vector2(m.targetValue[2],m.targetValue[3]);w.y=1-w.y-y.y,p.addBind(new Tn({material:v,scale:y,offset:w}));return}let b=Wl[M];if(b){p.addBind(new wn({material:v,type:b,targetValue:new Dt.Color().fromArray(m.targetValue),targetAlpha:m.targetValue[3]}));return}console.warn(M+" is not supported")})}),s.registerExpression(p)}))),s})}};ds.v0v1PresetNameMap={a:"aa",e:"ee",i:"ih",o:"oh",u:"ou",blink:"blink",joy:"happy",angry:"angry",sorrow:"sad",fun:"relaxed",lookup:"lookUp",lookdown:"lookDown",lookleft:"lookLeft",lookright:"lookRight",blink_l:"blinkLeft",blink_r:"blinkRight",neutral:"neutral"};var Xl=ds;var Lr=class go{constructor(e,o){this._firstPersonOnlyLayer=go.DEFAULT_FIRSTPERSON_ONLY_LAYER,this._thirdPersonOnlyLayer=go.DEFAULT_THIRDPERSON_ONLY_LAYER,this._initializedLayers=!1,this.humanoid=e,this.meshAnnotations=o}copy(e){if(this.humanoid!==e.humanoid)throw new Error("VRMFirstPerson: humanoid must be same in order to copy");return this.meshAnnotations=e.meshAnnotations.map(o=>({meshes:o.meshes.concat(),type:o.type})),this}clone(){return new go(this.humanoid,this.meshAnnotations).copy(this)}get firstPersonOnlyLayer(){return this._firstPersonOnlyLayer}get thirdPersonOnlyLayer(){return this._thirdPersonOnlyLayer}setup({firstPersonOnlyLayer:e=go.DEFAULT_FIRSTPERSON_ONLY_LAYER,thirdPersonOnlyLayer:o=go.DEFAULT_THIRDPERSON_ONLY_LAYER}={}){this._initializedLayers||(this._firstPersonOnlyLayer=e,this._thirdPersonOnlyLayer=o,this.meshAnnotations.forEach(r=>{r.meshes.forEach(i=>{r.type==="firstPersonOnly"?(i.layers.set(this._firstPersonOnlyLayer),i.traverse(n=>n.layers.set(this._firstPersonOnlyLayer))):r.type==="thirdPersonOnly"?(i.layers.set(this._thirdPersonOnlyLayer),i.traverse(n=>n.layers.set(this._thirdPersonOnlyLayer))):r.type==="auto"&&this._createHeadlessModel(i)})}),this._initializedLayers=!0)}_excludeTriangles(e,o,r,i){let n=0;if(o!=null&&o.length>0)for(let s=0;s<e.length;s+=3){let l=e[s],a=e[s+1],c=e[s+2],d=o[l],u=r[l];if(d[0]>0&&i.includes(u[0])||d[1]>0&&i.includes(u[1])||d[2]>0&&i.includes(u[2])||d[3]>0&&i.includes(u[3]))continue;let f=o[a],h=r[a];if(f[0]>0&&i.includes(h[0])||f[1]>0&&i.includes(h[1])||f[2]>0&&i.includes(h[2])||f[3]>0&&i.includes(h[3]))continue;let p=o[c],g=r[c];p[0]>0&&i.includes(g[0])||p[1]>0&&i.includes(g[1])||p[2]>0&&i.includes(g[2])||p[3]>0&&i.includes(g[3])||(e[n++]=l,e[n++]=a,e[n++]=c)}return n}_createErasedMesh(e,o){let r=new ft.SkinnedMesh(e.geometry.clone(),e.material);r.name=`${e.name}(erase)`,r.frustumCulled=e.frustumCulled,r.layers.set(this._firstPersonOnlyLayer);let i=r.geometry,n=i.getAttribute("skinIndex"),s=n instanceof ft.GLBufferAttribute?[]:n.array,l=[];for(let g=0;g<s.length;g+=4)l.push([s[g],s[g+1],s[g+2],s[g+3]]);let a=i.getAttribute("skinWeight"),c=a instanceof ft.GLBufferAttribute?[]:a.array,d=[];for(let g=0;g<c.length;g+=4)d.push([c[g],c[g+1],c[g+2],c[g+3]]);let u=i.getIndex();if(!u)throw new Error("The geometry doesn't have an index buffer");let f=Array.from(u.array),h=this._excludeTriangles(f,d,l,o),p=[];for(let g=0;g<h;g++)p[g]=f[g];return i.setIndex(p),e.onBeforeRender&&(r.onBeforeRender=e.onBeforeRender),r.bind(new ft.Skeleton(e.skeleton.bones,e.skeleton.boneInverses),new ft.Matrix4),r}_createHeadlessModelForSkinnedMesh(e,o){let r=[];if(o.skeleton.bones.forEach((n,s)=>{this._isEraseTarget(n)&&r.push(s)}),!r.length){o.layers.enable(this._thirdPersonOnlyLayer),o.layers.enable(this._firstPersonOnlyLayer);return}o.layers.set(this._thirdPersonOnlyLayer);let i=this._createErasedMesh(o,r);e.add(i)}_createHeadlessModel(e){if(e.type==="Group")if(e.layers.set(this._thirdPersonOnlyLayer),this._isEraseTarget(e))e.traverse(o=>o.layers.set(this._thirdPersonOnlyLayer));else{let o=new ft.Group;o.name=`_headless_${e.name}`,o.layers.set(this._firstPersonOnlyLayer),e.parent.add(o),e.children.filter(r=>r.type==="SkinnedMesh").forEach(r=>{let i=r;this._createHeadlessModelForSkinnedMesh(o,i)})}else if(e.type==="SkinnedMesh"){let o=e;this._createHeadlessModelForSkinnedMesh(e.parent,o)}else this._isEraseTarget(e)&&(e.layers.set(this._thirdPersonOnlyLayer),e.traverse(o=>o.layers.set(this._thirdPersonOnlyLayer)))}_isEraseTarget(e){return e===this.humanoid.getRawBoneNode("head")?!0:e.parent?this._isEraseTarget(e.parent):!1}};Lr.DEFAULT_FIRSTPERSON_ONLY_LAYER=9;Lr.DEFAULT_THIRDPERSON_ONLY_LAYER=10;var An=Lr,ql=new Set(["1.0","1.0-beta"]),Yl=class{get name(){return"VRMFirstPersonLoaderPlugin"}constructor(t){this.parser=t}afterRoot(t){return Re(this,null,function*(){let e=t.userData.vrmHumanoid;if(e!==null){if(e===void 0)throw new Error("VRMFirstPersonLoaderPlugin: vrmHumanoid is undefined. VRMHumanoidLoaderPlugin have to be used first");t.userData.vrmFirstPerson=yield this._import(t,e)}})}_import(t,e){return Re(this,null,function*(){if(e==null)return null;let o=yield this._v1Import(t,e);return o||(yield this._v0Import(t,e))||null})}_v1Import(t,e){return Re(this,null,function*(){var o,r;let i=this.parser.json;if(((o=i.extensionsUsed)==null?void 0:o.indexOf("VRMC_vrm"))===-1)return null;let n=(r=i.extensions)==null?void 0:r.VRMC_vrm;if(!n)return null;let s=n.specVersion;if(!ql.has(s))return console.warn(`VRMFirstPersonLoaderPlugin: Unknown VRMC_vrm specVersion "${s}"`),null;let l=n.firstPerson,a=[],c=yield vn(t);return Array.from(c.entries()).forEach(([d,u])=>{var f,h;let p=(f=l?.meshAnnotations)==null?void 0:f.find(g=>g.node===d);a.push({meshes:u,type:(h=p?.type)!=null?h:"auto"})}),new An(e,a)})}_v0Import(t,e){return Re(this,null,function*(){var o;let r=this.parser.json,i=(o=r.extensions)==null?void 0:o.VRM;if(!i)return null;let n=i.firstPerson;if(!n)return null;let s=[],l=yield vn(t);return Array.from(l.entries()).forEach(([a,c])=>{let d=r.nodes[a],u=n.meshAnnotations?n.meshAnnotations.find(f=>f.mesh===d.mesh):void 0;s.push({meshes:c,type:this._convertV0FlagToV1Type(u?.firstPersonFlag)})}),new An(e,s)})}_convertV0FlagToV1Type(t){return t==="FirstPersonOnly"?"firstPersonOnly":t==="ThirdPersonOnly"?"thirdPersonOnly":t==="Both"?"both":"auto"}};var Sn=new Vt.Vector3,Ln=new Vt.Vector3,Ql=new Vt.Quaternion,Rn=class extends Vt.Group{constructor(t){super(),this.vrmHumanoid=t,this._boneAxesMap=new Map,Object.values(t.humanBones).forEach(e=>{let o=new Vt.AxesHelper(1);o.matrixAutoUpdate=!1,o.material.depthTest=!1,o.material.depthWrite=!1,this.add(o),this._boneAxesMap.set(e,o)})}dispose(){Array.from(this._boneAxesMap.values()).forEach(t=>{t.geometry.dispose(),t.material.dispose()})}updateMatrixWorld(t){Array.from(this._boneAxesMap.entries()).forEach(([e,o])=>{e.node.updateWorldMatrix(!0,!1),e.node.matrixWorld.decompose(Sn,Ql,Ln);let r=Sn.set(.1,.1,.1).divide(Ln);o.matrix.copy(e.node.matrixWorld).scale(r)}),super.updateMatrixWorld(t)}},sr=["hips","spine","chest","upperChest","neck","head","leftEye","rightEye","jaw","leftUpperLeg","leftLowerLeg","leftFoot","leftToes","rightUpperLeg","rightLowerLeg","rightFoot","rightToes","leftShoulder","leftUpperArm","leftLowerArm","leftHand","rightShoulder","rightUpperArm","rightLowerArm","rightHand","leftThumbMetacarpal","leftThumbProximal","leftThumbDistal","leftIndexProximal","leftIndexIntermediate","leftIndexDistal","leftMiddleProximal","leftMiddleIntermediate","leftMiddleDistal","leftRingProximal","leftRingIntermediate","leftRingDistal","leftLittleProximal","leftLittleIntermediate","leftLittleDistal","rightThumbMetacarpal","rightThumbProximal","rightThumbDistal","rightIndexProximal","rightIndexIntermediate","rightIndexDistal","rightMiddleProximal","rightMiddleIntermediate","rightMiddleDistal","rightRingProximal","rightRingIntermediate","rightRingDistal","rightLittleProximal","rightLittleIntermediate","rightLittleDistal"];var Zl={hips:null,spine:"hips",chest:"spine",upperChest:"chest",neck:"upperChest",head:"neck",leftEye:"head",rightEye:"head",jaw:"head",leftUpperLeg:"hips",leftLowerLeg:"leftUpperLeg",leftFoot:"leftLowerLeg",leftToes:"leftFoot",rightUpperLeg:"hips",rightLowerLeg:"rightUpperLeg",rightFoot:"rightLowerLeg",rightToes:"rightFoot",leftShoulder:"upperChest",leftUpperArm:"leftShoulder",leftLowerArm:"leftUpperArm",leftHand:"leftLowerArm",rightShoulder:"upperChest",rightUpperArm:"rightShoulder",rightLowerArm:"rightUpperArm",rightHand:"rightLowerArm",leftThumbMetacarpal:"leftHand",leftThumbProximal:"leftThumbMetacarpal",leftThumbDistal:"leftThumbProximal",leftIndexProximal:"leftHand",leftIndexIntermediate:"leftIndexProximal",leftIndexDistal:"leftIndexIntermediate",leftMiddleProximal:"leftHand",leftMiddleIntermediate:"leftMiddleProximal",leftMiddleDistal:"leftMiddleIntermediate",leftRingProximal:"leftHand",leftRingIntermediate:"leftRingProximal",leftRingDistal:"leftRingIntermediate",leftLittleProximal:"leftHand",leftLittleIntermediate:"leftLittleProximal",leftLittleDistal:"leftLittleIntermediate",rightThumbMetacarpal:"rightHand",rightThumbProximal:"rightThumbMetacarpal",rightThumbDistal:"rightThumbProximal",rightIndexProximal:"rightHand",rightIndexIntermediate:"rightIndexProximal",rightIndexDistal:"rightIndexIntermediate",rightMiddleProximal:"rightHand",rightMiddleIntermediate:"rightMiddleProximal",rightMiddleDistal:"rightMiddleIntermediate",rightRingProximal:"rightHand",rightRingIntermediate:"rightRingProximal",rightRingDistal:"rightRingIntermediate",rightLittleProximal:"rightHand",rightLittleIntermediate:"rightLittleProximal",rightLittleDistal:"rightLittleIntermediate"};function fs(t){return t.invert?t.invert():t.inverse(),t}var eo=new li.Vector3,to=new li.Quaternion,vr=class{constructor(t){this.humanBones=t,this.restPose=this.getAbsolutePose()}getAbsolutePose(){let t={};return Object.keys(this.humanBones).forEach(e=>{let o=e,r=this.getBoneNode(o);r&&(eo.copy(r.position),to.copy(r.quaternion),t[o]={position:eo.toArray(),rotation:to.toArray()})}),t}getPose(){let t={};return Object.keys(this.humanBones).forEach(e=>{let o=e,r=this.getBoneNode(o);if(!r)return;eo.set(0,0,0),to.identity();let i=this.restPose[o];i!=null&&i.position&&eo.fromArray(i.position).negate(),i!=null&&i.rotation&&fs(to.fromArray(i.rotation)),eo.add(r.position),to.premultiply(r.quaternion),t[o]={position:eo.toArray(),rotation:to.toArray()}}),t}setPose(t){Object.entries(t).forEach(([e,o])=>{let r=e,i=this.getBoneNode(r);if(!i)return;let n=this.restPose[r];n&&(o!=null&&o.position&&(i.position.fromArray(o.position),n.position&&i.position.add(eo.fromArray(n.position))),o!=null&&o.rotation&&(i.quaternion.fromArray(o.rotation),n.rotation&&i.quaternion.multiply(to.fromArray(n.rotation))))})}resetPose(){Object.entries(this.restPose).forEach(([t,e])=>{let o=this.getBoneNode(t);o&&(e!=null&&e.position&&o.position.fromArray(e.position),e!=null&&e.rotation&&o.quaternion.fromArray(e.rotation))})}getBone(t){var e;return(e=this.humanBones[t])!=null?e:void 0}getBoneNode(t){var e,o;return(o=(e=this.humanBones[t])==null?void 0:e.node)!=null?o:null}},ar=new ht.Vector3,Kl=new ht.Quaternion,$l=new ht.Vector3,Pn=class hs extends vr{static _setupTransforms(e){let o=new ht.Object3D;o.name="VRMHumanoidRig";let r={},i={},n={},s={};sr.forEach(a=>{var c;let d=e.getBoneNode(a);if(d){let u=new ht.Vector3,f=new ht.Quaternion;d.updateWorldMatrix(!0,!1),d.matrixWorld.decompose(u,f,ar),r[a]=u,i[a]=f,n[a]=d.quaternion.clone();let h=new ht.Quaternion;(c=d.parent)==null||c.matrixWorld.decompose(ar,h,ar),s[a]=h}});let l={};return sr.forEach(a=>{var c;let d=e.getBoneNode(a);if(d){let u=r[a],f=a,h;for(;h==null&&(f=Zl[f],f!=null);)h=r[f];let p=new ht.Object3D;p.name="Normalized_"+d.name,(f?(c=l[f])==null?void 0:c.node:o).add(p),p.position.copy(u),h&&p.position.sub(h),l[a]={node:p}}}),{rigBones:l,root:o,parentWorldRotations:s,boneRotations:n}}constructor(e){let{rigBones:o,root:r,parentWorldRotations:i,boneRotations:n}=hs._setupTransforms(e);super(o),this.original=e,this.root=r,this._parentWorldRotations=i,this._boneRotations=n}update(){sr.forEach(e=>{let o=this.original.getBoneNode(e);if(o!=null){let r=this.getBoneNode(e),i=this._parentWorldRotations[e],n=Kl.copy(i).invert(),s=this._boneRotations[e];if(o.quaternion.copy(r.quaternion).multiply(i).premultiply(n).multiply(s),e==="hips"){let l=r.getWorldPosition($l);o.parent.updateWorldMatrix(!0,!1);let a=o.parent.matrixWorld,c=l.applyMatrix4(a.invert());o.position.copy(c)}}})}},En=class ps{get restPose(){return console.warn("VRMHumanoid: restPose is deprecated. Use either rawRestPose or normalizedRestPose instead."),this.rawRestPose}get rawRestPose(){return this._rawHumanBones.restPose}get normalizedRestPose(){return this._normalizedHumanBones.restPose}get humanBones(){return this._rawHumanBones.humanBones}get rawHumanBones(){return this._rawHumanBones.humanBones}get normalizedHumanBones(){return this._normalizedHumanBones.humanBones}get normalizedHumanBonesRoot(){return this._normalizedHumanBones.root}constructor(e,o){var r;this.autoUpdateHumanBones=(r=o?.autoUpdateHumanBones)!=null?r:!0,this._rawHumanBones=new vr(e),this._normalizedHumanBones=new Pn(this._rawHumanBones)}copy(e){return this.autoUpdateHumanBones=e.autoUpdateHumanBones,this._rawHumanBones=new vr(e.humanBones),this._normalizedHumanBones=new Pn(this._rawHumanBones),this}clone(){return new ps(this.humanBones,{autoUpdateHumanBones:this.autoUpdateHumanBones}).copy(this)}getAbsolutePose(){return console.warn("VRMHumanoid: getAbsolutePose() is deprecated. Use either getRawAbsolutePose() or getNormalizedAbsolutePose() instead."),this.getRawAbsolutePose()}getRawAbsolutePose(){return this._rawHumanBones.getAbsolutePose()}getNormalizedAbsolutePose(){return this._normalizedHumanBones.getAbsolutePose()}getPose(){return console.warn("VRMHumanoid: getPose() is deprecated. Use either getRawPose() or getNormalizedPose() instead."),this.getRawPose()}getRawPose(){return this._rawHumanBones.getPose()}getNormalizedPose(){return this._normalizedHumanBones.getPose()}setPose(e){return console.warn("VRMHumanoid: setPose() is deprecated. Use either setRawPose() or setNormalizedPose() instead."),this.setRawPose(e)}setRawPose(e){return this._rawHumanBones.setPose(e)}setNormalizedPose(e){return this._normalizedHumanBones.setPose(e)}resetPose(){return console.warn("VRMHumanoid: resetPose() is deprecated. Use either resetRawPose() or resetNormalizedPose() instead."),this.resetRawPose()}resetRawPose(){return this._rawHumanBones.resetPose()}resetNormalizedPose(){return this._normalizedHumanBones.resetPose()}getBone(e){return console.warn("VRMHumanoid: getBone() is deprecated. Use either getRawBone() or getNormalizedBone() instead."),this.getRawBone(e)}getRawBone(e){return this._rawHumanBones.getBone(e)}getNormalizedBone(e){return this._normalizedHumanBones.getBone(e)}getBoneNode(e){return console.warn("VRMHumanoid: getBoneNode() is deprecated. Use either getRawBoneNode() or getNormalizedBoneNode() instead."),this.getRawBoneNode(e)}getRawBoneNode(e){return this._rawHumanBones.getBoneNode(e)}getNormalizedBoneNode(e){return this._normalizedHumanBones.getBoneNode(e)}update(){this.autoUpdateHumanBones&&this._normalizedHumanBones.update()}},Jl={Hips:"hips",Spine:"spine",Head:"head",LeftUpperLeg:"leftUpperLeg",LeftLowerLeg:"leftLowerLeg",LeftFoot:"leftFoot",RightUpperLeg:"rightUpperLeg",RightLowerLeg:"rightLowerLeg",RightFoot:"rightFoot",LeftUpperArm:"leftUpperArm",LeftLowerArm:"leftLowerArm",LeftHand:"leftHand",RightUpperArm:"rightUpperArm",RightLowerArm:"rightLowerArm",RightHand:"rightHand"},ec=new Set(["1.0","1.0-beta"]),Cn={leftThumbProximal:"leftThumbMetacarpal",leftThumbIntermediate:"leftThumbProximal",rightThumbProximal:"rightThumbMetacarpal",rightThumbIntermediate:"rightThumbProximal"},tc=class{get name(){return"VRMHumanoidLoaderPlugin"}constructor(t,e){this.parser=t,this.helperRoot=e?.helperRoot,this.autoUpdateHumanBones=e?.autoUpdateHumanBones}afterRoot(t){return Re(this,null,function*(){t.userData.vrmHumanoid=yield this._import(t)})}_import(t){return Re(this,null,function*(){let e=yield this._v1Import(t);return e||(yield this._v0Import(t))||null})}_v1Import(t){return Re(this,null,function*(){var e,o;let r=this.parser.json;if(((e=r.extensionsUsed)==null?void 0:e.indexOf("VRMC_vrm"))===-1)return null;let i=(o=r.extensions)==null?void 0:o.VRMC_vrm;if(!i)return null;let n=i.specVersion;if(!ec.has(n))return console.warn(`VRMHumanoidLoaderPlugin: Unknown VRMC_vrm specVersion "${n}"`),null;let s=i.humanoid;if(!s)return null;let l=s.humanBones.leftThumbIntermediate!=null||s.humanBones.rightThumbIntermediate!=null,a={};s.humanBones!=null&&(yield Promise.all(Object.entries(s.humanBones).map(d=>Re(this,[d],function*([u,f]){let h=u,p=f.node;if(l){let m=Cn[h];m!=null&&(h=m)}let g=yield this.parser.getDependency("node",p);if(g==null){console.warn(`A glTF node bound to the humanoid bone ${h} (index = ${p}) does not exist`);return}a[h]={node:g}}))));let c=new En(this._ensureRequiredBonesExist(a),{autoUpdateHumanBones:this.autoUpdateHumanBones});if(t.scene.add(c.normalizedHumanBonesRoot),this.helperRoot){let d=new Rn(c);this.helperRoot.add(d),d.renderOrder=this.helperRoot.renderOrder}return c})}_v0Import(t){return Re(this,null,function*(){var e;let o=(e=this.parser.json.extensions)==null?void 0:e.VRM;if(!o)return null;let r=o.humanoid;if(!r)return null;let i={};r.humanBones!=null&&(yield Promise.all(r.humanBones.map(s=>Re(this,null,function*(){let l=s.bone,a=s.node;if(l==null||a==null)return;if(a<0){console.warn(`A glTF node index for the humanoid bone ${l} is negative (${a}), ignoring this bone.`);return}let c=yield this.parser.getDependency("node",a);if(c==null){console.warn(`A glTF node bound to the humanoid bone ${l} (index = ${a}) does not exist`);return}let d=Cn[l],u=d??l;if(i[u]!=null){console.warn(`Multiple bone entries for ${u} detected (index = ${a}), ignoring duplicated entries.`);return}i[u]={node:c}}))));let n=new En(this._ensureRequiredBonesExist(i),{autoUpdateHumanBones:this.autoUpdateHumanBones});if(t.scene.add(n.normalizedHumanBonesRoot),this.helperRoot){let s=new Rn(n);this.helperRoot.add(s),s.renderOrder=this.helperRoot.renderOrder}return n})}_ensureRequiredBonesExist(t){let e=Object.values(Jl).filter(o=>t[o]==null);if(e.length>0)throw new Error(`VRMHumanoidLoaderPlugin: These humanoid bones are required but not exist: ${e.join(", ")}`);return t}},kn=class extends Do.BufferGeometry{constructor(){super(),this._currentTheta=0,this._currentRadius=0,this.theta=0,this.radius=0,this._currentTheta=0,this._currentRadius=0,this._attrPos=new Do.BufferAttribute(new Float32Array(195),3),this.setAttribute("position",this._attrPos),this._attrIndex=new Do.BufferAttribute(new Uint16Array(189),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1;this._currentTheta!==this.theta&&(this._currentTheta=this.theta,t=!0),this._currentRadius!==this.radius&&(this._currentRadius=this.radius,t=!0),t&&this._buildPosition()}_buildPosition(){this._attrPos.setXYZ(0,0,0,0);for(let t=0;t<64;t++){let e=t/63*this._currentTheta;this._attrPos.setXYZ(t+1,this._currentRadius*Math.sin(e),0,this._currentRadius*Math.cos(e))}this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<63;t++)this._attrIndex.setXYZ(t*3,0,t+1,t+2);this._attrIndex.needsUpdate=!0}},oc=class extends Ft.BufferGeometry{constructor(){super(),this.radius=0,this._currentRadius=0,this.tail=new Ft.Vector3,this._currentTail=new Ft.Vector3,this._attrPos=new Ft.BufferAttribute(new Float32Array(294),3),this.setAttribute("position",this._attrPos),this._attrIndex=new Ft.BufferAttribute(new Uint16Array(194),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1;this._currentRadius!==this.radius&&(this._currentRadius=this.radius,t=!0),this._currentTail.equals(this.tail)||(this._currentTail.copy(this.tail),t=!0),t&&this._buildPosition()}_buildPosition(){for(let t=0;t<32;t++){let e=t/16*Math.PI;this._attrPos.setXYZ(t,Math.cos(e),Math.sin(e),0),this._attrPos.setXYZ(32+t,0,Math.cos(e),Math.sin(e)),this._attrPos.setXYZ(64+t,Math.sin(e),0,Math.cos(e))}this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.setXYZ(96,0,0,0),this._attrPos.setXYZ(97,this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(64+t*2,32+t,32+e),this._attrIndex.setXY(128+t*2,64+t,64+e)}this._attrIndex.setXY(192,96,97),this._attrIndex.needsUpdate=!0}},$o=new Ue.Quaternion,In=new Ue.Quaternion,Vo=new Ue.Vector3,Vn=new Ue.Vector3,Un=Math.sqrt(2)/2,ic=new Ue.Quaternion(0,0,-Un,Un),rc=new Ue.Vector3(0,1,0),nc=class extends Ue.Group{constructor(t){super(),this.matrixAutoUpdate=!1,this.vrmLookAt=t;{let e=new kn;e.radius=.5;let o=new Ue.MeshBasicMaterial({color:65280,transparent:!0,opacity:.5,side:Ue.DoubleSide,depthTest:!1,depthWrite:!1});this._meshPitch=new Ue.Mesh(e,o),this.add(this._meshPitch)}{let e=new kn;e.radius=.5;let o=new Ue.MeshBasicMaterial({color:16711680,transparent:!0,opacity:.5,side:Ue.DoubleSide,depthTest:!1,depthWrite:!1});this._meshYaw=new Ue.Mesh(e,o),this.add(this._meshYaw)}{let e=new oc;e.radius=.1;let o=new Ue.LineBasicMaterial({color:16777215,depthTest:!1,depthWrite:!1});this._lineTarget=new Ue.LineSegments(e,o),this._lineTarget.frustumCulled=!1,this.add(this._lineTarget)}}dispose(){this._meshYaw.geometry.dispose(),this._meshYaw.material.dispose(),this._meshPitch.geometry.dispose(),this._meshPitch.material.dispose(),this._lineTarget.geometry.dispose(),this._lineTarget.material.dispose()}updateMatrixWorld(t){let e=Ue.MathUtils.DEG2RAD*this.vrmLookAt.yaw;this._meshYaw.geometry.theta=e,this._meshYaw.geometry.update();let o=Ue.MathUtils.DEG2RAD*this.vrmLookAt.pitch;this._meshPitch.geometry.theta=o,this._meshPitch.geometry.update(),this.vrmLookAt.getLookAtWorldPosition(Vo),this.vrmLookAt.getLookAtWorldQuaternion($o),$o.multiply(this.vrmLookAt.getFaceFrontQuaternion(In)),this._meshYaw.position.copy(Vo),this._meshYaw.quaternion.copy($o),this._meshPitch.position.copy(Vo),this._meshPitch.quaternion.copy($o),this._meshPitch.quaternion.multiply(In.setFromAxisAngle(rc,e)),this._meshPitch.quaternion.multiply(ic);let{target:r,autoUpdate:i}=this.vrmLookAt;r!=null&&i&&(r.getWorldPosition(Vn).sub(Vo),this._lineTarget.geometry.tail.copy(Vn),this._lineTarget.geometry.update(),this._lineTarget.position.copy(Vo)),super.updateMatrixWorld(t)}},sc=new Sr.Vector3,ac=new Sr.Vector3;function Mr(t,e){return t.matrixWorld.decompose(sc,e,ac),e}function ti(t){return[Math.atan2(-t.z,t.x),Math.atan2(t.y,Math.sqrt(t.x*t.x+t.z*t.z))]}function Nn(t){let e=Math.round(t/2/Math.PI);return t-2*Math.PI*e}var On=new We.Vector3(0,0,1),lc=new We.Vector3,cc=new We.Vector3,dc=new We.Vector3,uc=new We.Quaternion,lr=new We.Quaternion,Bn=new We.Quaternion,fc=new We.Quaternion,cr=new We.Euler,ms=class gs{constructor(e,o){this.offsetFromHeadBone=new We.Vector3,this.autoUpdate=!0,this.faceFront=new We.Vector3(0,0,1),this.humanoid=e,this.applier=o,this._yaw=0,this._pitch=0,this._needsUpdate=!0,this._restHeadWorldQuaternion=this.getLookAtWorldQuaternion(new We.Quaternion)}get yaw(){return this._yaw}set yaw(e){this._yaw=e,this._needsUpdate=!0}get pitch(){return this._pitch}set pitch(e){this._pitch=e,this._needsUpdate=!0}get euler(){return console.warn("VRMLookAt: euler is deprecated. use getEuler() instead."),this.getEuler(new We.Euler)}getEuler(e){return e.set(We.MathUtils.DEG2RAD*this._pitch,We.MathUtils.DEG2RAD*this._yaw,0,"YXZ")}copy(e){if(this.humanoid!==e.humanoid)throw new Error("VRMLookAt: humanoid must be same in order to copy");return this.offsetFromHeadBone.copy(e.offsetFromHeadBone),this.applier=e.applier,this.autoUpdate=e.autoUpdate,this.target=e.target,this.faceFront.copy(e.faceFront),this}clone(){return new gs(this.humanoid,this.applier).copy(this)}reset(){this._yaw=0,this._pitch=0,this._needsUpdate=!0}getLookAtWorldPosition(e){let o=this.humanoid.getRawBoneNode("head");return e.copy(this.offsetFromHeadBone).applyMatrix4(o.matrixWorld)}getLookAtWorldQuaternion(e){let o=this.humanoid.getRawBoneNode("head");return Mr(o,e)}getFaceFrontQuaternion(e){if(this.faceFront.distanceToSquared(On)<.01)return e.copy(this._restHeadWorldQuaternion).invert();let[o,r]=ti(this.faceFront);return cr.set(0,.5*Math.PI+o,r,"YZX"),e.setFromEuler(cr).premultiply(fc.copy(this._restHeadWorldQuaternion).invert())}getLookAtWorldDirection(e){return this.getLookAtWorldQuaternion(lr),this.getFaceFrontQuaternion(Bn),e.copy(On).applyQuaternion(lr).applyQuaternion(Bn).applyEuler(this.getEuler(cr))}lookAt(e){let o=uc.copy(this._restHeadWorldQuaternion).multiply(fs(this.getLookAtWorldQuaternion(lr))),r=this.getLookAtWorldPosition(cc),i=dc.copy(e).sub(r).applyQuaternion(o).normalize(),[n,s]=ti(this.faceFront),[l,a]=ti(i),c=Nn(l-n),d=Nn(s-a);this._yaw=We.MathUtils.RAD2DEG*c,this._pitch=We.MathUtils.RAD2DEG*d,this._needsUpdate=!0}update(e){this.target!=null&&this.autoUpdate&&this.lookAt(this.target.getWorldPosition(lc)),this._needsUpdate&&(this._needsUpdate=!1,this.applier.applyYawPitch(this._yaw,this._pitch))}};ms.EULER_ORDER="YXZ";var hc=ms,pc=new Fe.Vector3(0,0,1),vt=new Fe.Quaternion,uo=new Fe.Quaternion,lt=new Fe.Euler(0,0,0,"YXZ"),oi=class{constructor(t,e,o,r,i){this.humanoid=t,this.rangeMapHorizontalInner=e,this.rangeMapHorizontalOuter=o,this.rangeMapVerticalDown=r,this.rangeMapVerticalUp=i,this.faceFront=new Fe.Vector3(0,0,1),this._restQuatLeftEye=new Fe.Quaternion,this._restQuatRightEye=new Fe.Quaternion,this._restLeftEyeParentWorldQuat=new Fe.Quaternion,this._restRightEyeParentWorldQuat=new Fe.Quaternion;let n=this.humanoid.getRawBoneNode("leftEye"),s=this.humanoid.getRawBoneNode("rightEye");n&&(this._restQuatLeftEye.copy(n.quaternion),Mr(n.parent,this._restLeftEyeParentWorldQuat)),s&&(this._restQuatRightEye.copy(s.quaternion),Mr(s.parent,this._restRightEyeParentWorldQuat))}applyYawPitch(t,e){let o=this.humanoid.getRawBoneNode("leftEye"),r=this.humanoid.getRawBoneNode("rightEye"),i=this.humanoid.getNormalizedBoneNode("leftEye"),n=this.humanoid.getNormalizedBoneNode("rightEye");o&&(e<0?lt.x=-Fe.MathUtils.DEG2RAD*this.rangeMapVerticalDown.map(-e):lt.x=Fe.MathUtils.DEG2RAD*this.rangeMapVerticalUp.map(e),t<0?lt.y=-Fe.MathUtils.DEG2RAD*this.rangeMapHorizontalInner.map(-t):lt.y=Fe.MathUtils.DEG2RAD*this.rangeMapHorizontalOuter.map(t),vt.setFromEuler(lt),this._getWorldFaceFrontQuat(uo),i.quaternion.copy(uo).multiply(vt).multiply(uo.invert()),vt.copy(this._restLeftEyeParentWorldQuat),o.quaternion.copy(i.quaternion).multiply(vt).premultiply(vt.invert()).multiply(this._restQuatLeftEye)),r&&(e<0?lt.x=-Fe.MathUtils.DEG2RAD*this.rangeMapVerticalDown.map(-e):lt.x=Fe.MathUtils.DEG2RAD*this.rangeMapVerticalUp.map(e),t<0?lt.y=-Fe.MathUtils.DEG2RAD*this.rangeMapHorizontalOuter.map(-t):lt.y=Fe.MathUtils.DEG2RAD*this.rangeMapHorizontalInner.map(t),vt.setFromEuler(lt),this._getWorldFaceFrontQuat(uo),n.quaternion.copy(uo).multiply(vt).multiply(uo.invert()),vt.copy(this._restRightEyeParentWorldQuat),r.quaternion.copy(n.quaternion).multiply(vt).premultiply(vt.invert()).multiply(this._restQuatRightEye))}lookAt(t){console.warn("VRMLookAtBoneApplier: lookAt() is deprecated. use apply() instead.");let e=Fe.MathUtils.RAD2DEG*t.y,o=Fe.MathUtils.RAD2DEG*t.x;this.applyYawPitch(e,o)}_getWorldFaceFrontQuat(t){if(this.faceFront.distanceToSquared(pc)<.01)return t.identity();let[e,o]=ti(this.faceFront);return lt.set(0,.5*Math.PI+e,o,"YZX"),t.setFromEuler(lt)}};oi.type="bone";var wr=class{constructor(t,e,o,r,i){this.expressions=t,this.rangeMapHorizontalInner=e,this.rangeMapHorizontalOuter=o,this.rangeMapVerticalDown=r,this.rangeMapVerticalUp=i}applyYawPitch(t,e){e<0?(this.expressions.setValue("lookDown",0),this.expressions.setValue("lookUp",this.rangeMapVerticalUp.map(-e))):(this.expressions.setValue("lookUp",0),this.expressions.setValue("lookDown",this.rangeMapVerticalDown.map(e))),t<0?(this.expressions.setValue("lookLeft",0),this.expressions.setValue("lookRight",this.rangeMapHorizontalOuter.map(-t))):(this.expressions.setValue("lookRight",0),this.expressions.setValue("lookLeft",this.rangeMapHorizontalOuter.map(t)))}lookAt(t){console.warn("VRMLookAtBoneApplier: lookAt() is deprecated. use apply() instead.");let e=xr.MathUtils.RAD2DEG*t.y,o=xr.MathUtils.RAD2DEG*t.x;this.applyYawPitch(e,o)}};wr.type="expression";var Dn=class{constructor(t,e){this.inputMaxValue=t,this.outputScale=e}map(t){return this.outputScale*rs(t/this.inputMaxValue)}},mc=new Set(["1.0","1.0-beta"]),Jo=.01,gc=class{get name(){return"VRMLookAtLoaderPlugin"}constructor(t,e){this.parser=t,this.helperRoot=e?.helperRoot}afterRoot(t){return Re(this,null,function*(){let e=t.userData.vrmHumanoid;if(e===null)return;if(e===void 0)throw new Error("VRMLookAtLoaderPlugin: vrmHumanoid is undefined. VRMHumanoidLoaderPlugin have to be used first");let o=t.userData.vrmExpressionManager;if(o!==null){if(o===void 0)throw new Error("VRMLookAtLoaderPlugin: vrmExpressionManager is undefined. VRMExpressionLoaderPlugin have to be used first");t.userData.vrmLookAt=yield this._import(t,e,o)}})}_import(t,e,o){return Re(this,null,function*(){if(e==null||o==null)return null;let r=yield this._v1Import(t,e,o);return r||(yield this._v0Import(t,e,o))||null})}_v1Import(t,e,o){return Re(this,null,function*(){var r,i,n;let s=this.parser.json;if(((r=s.extensionsUsed)==null?void 0:r.indexOf("VRMC_vrm"))===-1)return null;let l=(i=s.extensions)==null?void 0:i.VRMC_vrm;if(!l)return null;let a=l.specVersion;if(!mc.has(a))return console.warn(`VRMLookAtLoaderPlugin: Unknown VRMC_vrm specVersion "${a}"`),null;let c=l.lookAt;if(!c)return null;let d=c.type==="expression"?1:10,u=this._v1ImportRangeMap(c.rangeMapHorizontalInner,d),f=this._v1ImportRangeMap(c.rangeMapHorizontalOuter,d),h=this._v1ImportRangeMap(c.rangeMapVerticalDown,d),p=this._v1ImportRangeMap(c.rangeMapVerticalUp,d),g;c.type==="expression"?g=new wr(o,u,f,h,p):g=new oi(e,u,f,h,p);let m=this._importLookAt(e,g);return m.offsetFromHeadBone.fromArray((n=c.offsetFromHeadBone)!=null?n:[0,.06,0]),m})}_v1ImportRangeMap(t,e){var o,r;let i=(o=t?.inputMaxValue)!=null?o:90,n=(r=t?.outputScale)!=null?r:e;return i<Jo&&(console.warn("VRMLookAtLoaderPlugin: inputMaxValue of a range map is too small. Consider reviewing the range map!"),i=Jo),new Dn(i,n)}_v0Import(t,e,o){return Re(this,null,function*(){var r,i,n,s;let l=(r=this.parser.json.extensions)==null?void 0:r.VRM;if(!l)return null;let a=l.firstPerson;if(!a)return null;let c=a.lookAtTypeName==="BlendShape"?1:10,d=this._v0ImportDegreeMap(a.lookAtHorizontalInner,c),u=this._v0ImportDegreeMap(a.lookAtHorizontalOuter,c),f=this._v0ImportDegreeMap(a.lookAtVerticalDown,c),h=this._v0ImportDegreeMap(a.lookAtVerticalUp,c),p;a.lookAtTypeName==="BlendShape"?p=new wr(o,d,u,f,h):p=new oi(e,d,u,f,h);let g=this._importLookAt(e,p);return a.firstPersonBoneOffset?g.offsetFromHeadBone.set((i=a.firstPersonBoneOffset.x)!=null?i:0,(n=a.firstPersonBoneOffset.y)!=null?n:.06,-((s=a.firstPersonBoneOffset.z)!=null?s:0)):g.offsetFromHeadBone.set(0,.06,0),g.faceFront.set(0,0,-1),p instanceof oi&&p.faceFront.set(0,0,-1),g})}_v0ImportDegreeMap(t,e){var o,r;let i=t?.curve;JSON.stringify(i)!=="[0,0,0,1,1,1,1,0]"&&console.warn("Curves of LookAtDegreeMap defined in VRM 0.0 are not supported");let n=(o=t?.xRange)!=null?o:90,s=(r=t?.yRange)!=null?r:e;return n<Jo&&(console.warn("VRMLookAtLoaderPlugin: xRange of a degree map is too small. Consider reviewing the degree map!"),n=Jo),new Dn(n,s)}_importLookAt(t,e){let o=new hc(t,e);if(this.helperRoot){let r=new nc(o);this.helperRoot.add(r),r.renderOrder=this.helperRoot.renderOrder}return o}};function yc(t,e){return typeof t!="string"||t===""?"":(/^https?:\/\//i.test(e)&&/^\//.test(t)&&(e=e.replace(/(^https?:\/\/[^/]+).*/i,"$1")),/^(https?:)?\/\//i.test(t)||/^data:.*,.*$/i.test(t)||/^blob:.*$/i.test(t)?t:e+t)}var xc=new Set(["1.0","1.0-beta"]),bc=class{get name(){return"VRMMetaLoaderPlugin"}constructor(t,e){var o,r,i;this.parser=t,this.needThumbnailImage=(o=e?.needThumbnailImage)!=null?o:!1,this.acceptLicenseUrls=(r=e?.acceptLicenseUrls)!=null?r:["https://vrm.dev/licenses/1.0/"],this.acceptV0Meta=(i=e?.acceptV0Meta)!=null?i:!0}afterRoot(t){return Re(this,null,function*(){t.userData.vrmMeta=yield this._import(t)})}_import(t){return Re(this,null,function*(){let e=yield this._v1Import(t);if(e!=null)return e;let o=yield this._v0Import(t);return o??null})}_v1Import(t){return Re(this,null,function*(){var e,o,r;let i=this.parser.json;if(((e=i.extensionsUsed)==null?void 0:e.indexOf("VRMC_vrm"))===-1)return null;let n=(o=i.extensions)==null?void 0:o.VRMC_vrm;if(n==null)return null;let s=n.specVersion;if(!xc.has(s))return console.warn(`VRMMetaLoaderPlugin: Unknown VRMC_vrm specVersion "${s}"`),null;let l=n.meta;if(!l)return null;let a=l.licenseUrl;if(!new Set(this.acceptLicenseUrls).has(a))throw new Error(`VRMMetaLoaderPlugin: The license url "${a}" is not accepted`);let c;return this.needThumbnailImage&&l.thumbnailImage!=null&&(c=(r=yield this._extractGLTFImage(l.thumbnailImage))!=null?r:void 0),{metaVersion:"1",name:l.name,version:l.version,authors:l.authors,copyrightInformation:l.copyrightInformation,contactInformation:l.contactInformation,references:l.references,thirdPartyLicenses:l.thirdPartyLicenses,thumbnailImage:c,licenseUrl:l.licenseUrl,avatarPermission:l.avatarPermission,allowExcessivelyViolentUsage:l.allowExcessivelyViolentUsage,allowExcessivelySexualUsage:l.allowExcessivelySexualUsage,commercialUsage:l.commercialUsage,allowPoliticalOrReligiousUsage:l.allowPoliticalOrReligiousUsage,allowAntisocialOrHateUsage:l.allowAntisocialOrHateUsage,creditNotation:l.creditNotation,allowRedistribution:l.allowRedistribution,modification:l.modification,otherLicenseUrl:l.otherLicenseUrl}})}_v0Import(t){return Re(this,null,function*(){var e;let o=(e=this.parser.json.extensions)==null?void 0:e.VRM;if(!o)return null;let r=o.meta;if(!r)return null;if(!this.acceptV0Meta)throw new Error("VRMMetaLoaderPlugin: Attempted to load VRM0.0 meta but acceptV0Meta is false");let i;return this.needThumbnailImage&&r.texture!=null&&r.texture!==-1&&(i=yield this.parser.getDependency("texture",r.texture)),{metaVersion:"0",allowedUserName:r.allowedUserName,author:r.author,commercialUssageName:r.commercialUssageName,contactInformation:r.contactInformation,licenseName:r.licenseName,otherLicenseUrl:r.otherLicenseUrl,otherPermissionUrl:r.otherPermissionUrl,reference:r.reference,sexualUssageName:r.sexualUssageName,texture:i??void 0,title:r.title,version:r.version,violentUssageName:r.violentUssageName}})}_extractGLTFImage(t){return Re(this,null,function*(){var e;let o=(e=this.parser.json.images)==null?void 0:e[t];if(o==null)return console.warn(`VRMMetaLoaderPlugin: Attempt to use images[${t}] of glTF as a thumbnail but the image doesn't exist`),null;let r=o.uri;if(o.bufferView!=null){let i=yield this.parser.getDependency("bufferView",o.bufferView),n=new Blob([i],{type:o.mimeType});r=URL.createObjectURL(n)}return r==null?(console.warn(`VRMMetaLoaderPlugin: Attempt to use images[${t}] of glTF as a thumbnail but the image couldn't load properly`),null):yield new os.ImageLoader().loadAsync(yc(r,this.parser.options.path)).catch(i=>(console.error(i),console.warn("VRMMetaLoaderPlugin: Failed to load a thumbnail image"),null))})}},vc=class{constructor(t){this.scene=t.scene,this.meta=t.meta,this.humanoid=t.humanoid,this.expressionManager=t.expressionManager,this.firstPerson=t.firstPerson,this.lookAt=t.lookAt}update(t){this.humanoid.update(),this.lookAt&&this.lookAt.update(t),this.expressionManager&&this.expressionManager.update()}};var Mc=class extends vc{constructor(t){super(t),this.materials=t.materials,this.springBoneManager=t.springBoneManager,this.nodeConstraintManager=t.nodeConstraintManager}update(t){super.update(t),this.nodeConstraintManager&&this.nodeConstraintManager.update(),this.springBoneManager&&this.springBoneManager.update(t),this.materials&&this.materials.forEach(e=>{e.update&&e.update(t)})}},wc=Object.defineProperty,Fn=Object.getOwnPropertySymbols,_c=Object.prototype.hasOwnProperty,Tc=Object.prototype.propertyIsEnumerable,zn=(t,e,o)=>e in t?wc(t,e,{enumerable:!0,configurable:!0,writable:!0,value:o}):t[e]=o,Hn=(t,e)=>{for(var o in e||(e={}))_c.call(e,o)&&zn(t,o,e[o]);if(Fn)for(var o of Fn(e))Tc.call(e,o)&&zn(t,o,e[o]);return t},oo=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Ac={"":3e3,srgb:3001};function Sc(t,e){parseInt(xs.REVISION,10)>=152?t.colorSpace=e:t.encoding=Ac[e]}var Lc=class{get pending(){return Promise.all(this._pendings)}constructor(t,e){this._parser=t,this._materialParams=e,this._pendings=[]}assignPrimitive(t,e){e!=null&&(this._materialParams[t]=e)}assignColor(t,e,o){if(e!=null){let r=new ys.Color().fromArray(e);o&&r.convertSRGBToLinear(),this._materialParams[t]=r}}assignTexture(t,e,o){return oo(this,null,function*(){let r=oo(this,null,function*(){if(e!=null){let i=yield this._parser.assignTexture(this._materialParams,t,e);if(i==null){console.warn("GLTFMToonMaterialParamsAssignHelper: Failed to load texture. The rendering result may be wrong");return}o&&Sc(i,"srgb")}});return this._pendings.push(r),r})}assignTextureByIndex(t,e,o){return oo(this,null,function*(){return this.assignTexture(t,e!=null?{index:e}:void 0,o)})}},Rc=`// #define PHONG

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

}`,Pc=`// #define PHONG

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
`,Ec={None:"none",Normal:"normal",LitShadeRate:"litShadeRate",UV:"uv"},Wn={None:"none",WorldCoordinates:"worldCoordinates",ScreenCoordinates:"screenCoordinates"},Cc={3e3:"",3001:"srgb"};function dr(t){return parseInt(bs.REVISION,10)>=152?t.colorSpace:Cc[t.encoding]}var kc=class extends Pe.ShaderMaterial{constructor(t={}){var e;super({vertexShader:Rc,fragmentShader:Pc}),this.uvAnimationScrollXSpeedFactor=0,this.uvAnimationScrollYSpeedFactor=0,this.uvAnimationRotationSpeedFactor=0,this.fog=!0,this.normalMapType=Pe.TangentSpaceNormalMap,this._ignoreVertexColor=!0,this._v0CompatShade=!1,this._debugMode=Ec.None,this._outlineWidthMode=Wn.None,this._isOutline=!1,t.transparentWithZWrite&&(t.depthWrite=!0),delete t.transparentWithZWrite,t.fog=!0,t.lights=!0,t.clipping=!0,this.uniforms=Pe.UniformsUtils.merge([Pe.UniformsLib.common,Pe.UniformsLib.normalmap,Pe.UniformsLib.emissivemap,Pe.UniformsLib.fog,Pe.UniformsLib.lights,{litFactor:{value:new Pe.Color(1,1,1)},mapUvTransform:{value:new Pe.Matrix3},colorAlpha:{value:1},normalMapUvTransform:{value:new Pe.Matrix3},shadeColorFactor:{value:new Pe.Color(0,0,0)},shadeMultiplyTexture:{value:null},shadeMultiplyTextureUvTransform:{value:new Pe.Matrix3},shadingShiftFactor:{value:0},shadingShiftTexture:{value:null},shadingShiftTextureUvTransform:{value:new Pe.Matrix3},shadingShiftTextureScale:{value:1},shadingToonyFactor:{value:.9},giEqualizationFactor:{value:.9},matcapFactor:{value:new Pe.Color(1,1,1)},matcapTexture:{value:null},matcapTextureUvTransform:{value:new Pe.Matrix3},parametricRimColorFactor:{value:new Pe.Color(0,0,0)},rimMultiplyTexture:{value:null},rimMultiplyTextureUvTransform:{value:new Pe.Matrix3},rimLightingMixFactor:{value:1},parametricRimFresnelPowerFactor:{value:5},parametricRimLiftFactor:{value:0},emissive:{value:new Pe.Color(0,0,0)},emissiveIntensity:{value:1},emissiveMapUvTransform:{value:new Pe.Matrix3},outlineWidthMultiplyTexture:{value:null},outlineWidthMultiplyTextureUvTransform:{value:new Pe.Matrix3},outlineWidthFactor:{value:0},outlineColorFactor:{value:new Pe.Color(0,0,0)},outlineLightingMixFactor:{value:1},uvAnimationMaskTexture:{value:null},uvAnimationMaskTextureUvTransform:{value:new Pe.Matrix3},uvAnimationScrollXOffset:{value:0},uvAnimationScrollYOffset:{value:0},uvAnimationRotationPhase:{value:0}},(e=t.uniforms)!=null?e:{}]),this.setValues(t),this._uploadUniformsWorkaround(),this.customProgramCacheKey=()=>[...Object.entries(this._generateDefines()).map(([o,r])=>`${o}:${r}`),this.matcapTexture?`matcapTextureColorSpace:${dr(this.matcapTexture)}`:"",this.shadeMultiplyTexture?`shadeMultiplyTextureColorSpace:${dr(this.shadeMultiplyTexture)}`:"",this.rimMultiplyTexture?`rimMultiplyTextureColorSpace:${dr(this.rimMultiplyTexture)}`:""].join(","),this.onBeforeCompile=o=>{let r=parseInt(Pe.REVISION,10),i=Object.entries(Hn(Hn({},this._generateDefines()),this.defines)).filter(([n,s])=>!!s).map(([n,s])=>`#define ${n} ${s}`).join(`
`)+`
`;o.vertexShader=i+o.vertexShader,o.fragmentShader=i+o.fragmentShader,r<154&&(o.fragmentShader=o.fragmentShader.replace("#include <colorspace_fragment>","#include <encodings_fragment>"))}}get color(){return this.uniforms.litFactor.value}set color(t){this.uniforms.litFactor.value=t}get map(){return this.uniforms.map.value}set map(t){this.uniforms.map.value=t}get normalMap(){return this.uniforms.normalMap.value}set normalMap(t){this.uniforms.normalMap.value=t}get normalScale(){return this.uniforms.normalScale.value}set normalScale(t){this.uniforms.normalScale.value=t}get emissive(){return this.uniforms.emissive.value}set emissive(t){this.uniforms.emissive.value=t}get emissiveIntensity(){return this.uniforms.emissiveIntensity.value}set emissiveIntensity(t){this.uniforms.emissiveIntensity.value=t}get emissiveMap(){return this.uniforms.emissiveMap.value}set emissiveMap(t){this.uniforms.emissiveMap.value=t}get shadeColorFactor(){return this.uniforms.shadeColorFactor.value}set shadeColorFactor(t){this.uniforms.shadeColorFactor.value=t}get shadeMultiplyTexture(){return this.uniforms.shadeMultiplyTexture.value}set shadeMultiplyTexture(t){this.uniforms.shadeMultiplyTexture.value=t}get shadingShiftFactor(){return this.uniforms.shadingShiftFactor.value}set shadingShiftFactor(t){this.uniforms.shadingShiftFactor.value=t}get shadingShiftTexture(){return this.uniforms.shadingShiftTexture.value}set shadingShiftTexture(t){this.uniforms.shadingShiftTexture.value=t}get shadingShiftTextureScale(){return this.uniforms.shadingShiftTextureScale.value}set shadingShiftTextureScale(t){this.uniforms.shadingShiftTextureScale.value=t}get shadingToonyFactor(){return this.uniforms.shadingToonyFactor.value}set shadingToonyFactor(t){this.uniforms.shadingToonyFactor.value=t}get giEqualizationFactor(){return this.uniforms.giEqualizationFactor.value}set giEqualizationFactor(t){this.uniforms.giEqualizationFactor.value=t}get matcapFactor(){return this.uniforms.matcapFactor.value}set matcapFactor(t){this.uniforms.matcapFactor.value=t}get matcapTexture(){return this.uniforms.matcapTexture.value}set matcapTexture(t){this.uniforms.matcapTexture.value=t}get parametricRimColorFactor(){return this.uniforms.parametricRimColorFactor.value}set parametricRimColorFactor(t){this.uniforms.parametricRimColorFactor.value=t}get rimMultiplyTexture(){return this.uniforms.rimMultiplyTexture.value}set rimMultiplyTexture(t){this.uniforms.rimMultiplyTexture.value=t}get rimLightingMixFactor(){return this.uniforms.rimLightingMixFactor.value}set rimLightingMixFactor(t){this.uniforms.rimLightingMixFactor.value=t}get parametricRimFresnelPowerFactor(){return this.uniforms.parametricRimFresnelPowerFactor.value}set parametricRimFresnelPowerFactor(t){this.uniforms.parametricRimFresnelPowerFactor.value=t}get parametricRimLiftFactor(){return this.uniforms.parametricRimLiftFactor.value}set parametricRimLiftFactor(t){this.uniforms.parametricRimLiftFactor.value=t}get outlineWidthMultiplyTexture(){return this.uniforms.outlineWidthMultiplyTexture.value}set outlineWidthMultiplyTexture(t){this.uniforms.outlineWidthMultiplyTexture.value=t}get outlineWidthFactor(){return this.uniforms.outlineWidthFactor.value}set outlineWidthFactor(t){this.uniforms.outlineWidthFactor.value=t}get outlineColorFactor(){return this.uniforms.outlineColorFactor.value}set outlineColorFactor(t){this.uniforms.outlineColorFactor.value=t}get outlineLightingMixFactor(){return this.uniforms.outlineLightingMixFactor.value}set outlineLightingMixFactor(t){this.uniforms.outlineLightingMixFactor.value=t}get uvAnimationMaskTexture(){return this.uniforms.uvAnimationMaskTexture.value}set uvAnimationMaskTexture(t){this.uniforms.uvAnimationMaskTexture.value=t}get uvAnimationScrollXOffset(){return this.uniforms.uvAnimationScrollXOffset.value}set uvAnimationScrollXOffset(t){this.uniforms.uvAnimationScrollXOffset.value=t}get uvAnimationScrollYOffset(){return this.uniforms.uvAnimationScrollYOffset.value}set uvAnimationScrollYOffset(t){this.uniforms.uvAnimationScrollYOffset.value=t}get uvAnimationRotationPhase(){return this.uniforms.uvAnimationRotationPhase.value}set uvAnimationRotationPhase(t){this.uniforms.uvAnimationRotationPhase.value=t}get ignoreVertexColor(){return this._ignoreVertexColor}set ignoreVertexColor(t){this._ignoreVertexColor=t,this.needsUpdate=!0}get v0CompatShade(){return this._v0CompatShade}set v0CompatShade(t){this._v0CompatShade=t,this.needsUpdate=!0}get debugMode(){return this._debugMode}set debugMode(t){this._debugMode=t,this.needsUpdate=!0}get outlineWidthMode(){return this._outlineWidthMode}set outlineWidthMode(t){this._outlineWidthMode=t,this.needsUpdate=!0}get isOutline(){return this._isOutline}set isOutline(t){this._isOutline=t,this.needsUpdate=!0}get isMToonMaterial(){return!0}update(t){this._uploadUniformsWorkaround(),this._updateUVAnimation(t)}copy(t){return super.copy(t),this.map=t.map,this.normalMap=t.normalMap,this.emissiveMap=t.emissiveMap,this.shadeMultiplyTexture=t.shadeMultiplyTexture,this.shadingShiftTexture=t.shadingShiftTexture,this.matcapTexture=t.matcapTexture,this.rimMultiplyTexture=t.rimMultiplyTexture,this.outlineWidthMultiplyTexture=t.outlineWidthMultiplyTexture,this.uvAnimationMaskTexture=t.uvAnimationMaskTexture,this.normalMapType=t.normalMapType,this.uvAnimationScrollXSpeedFactor=t.uvAnimationScrollXSpeedFactor,this.uvAnimationScrollYSpeedFactor=t.uvAnimationScrollYSpeedFactor,this.uvAnimationRotationSpeedFactor=t.uvAnimationRotationSpeedFactor,this.ignoreVertexColor=t.ignoreVertexColor,this.v0CompatShade=t.v0CompatShade,this.debugMode=t.debugMode,this.outlineWidthMode=t.outlineWidthMode,this.isOutline=t.isOutline,this.needsUpdate=!0,this}_updateUVAnimation(t){this.uniforms.uvAnimationScrollXOffset.value+=t*this.uvAnimationScrollXSpeedFactor,this.uniforms.uvAnimationScrollYOffset.value+=t*this.uvAnimationScrollYSpeedFactor,this.uniforms.uvAnimationRotationPhase.value+=t*this.uvAnimationRotationSpeedFactor,this.uniforms.alphaTest.value=this.alphaTest,this.uniformsNeedUpdate=!0}_uploadUniformsWorkaround(){this.uniforms.opacity.value=this.opacity,this._updateTextureMatrix(this.uniforms.map,this.uniforms.mapUvTransform),this._updateTextureMatrix(this.uniforms.normalMap,this.uniforms.normalMapUvTransform),this._updateTextureMatrix(this.uniforms.emissiveMap,this.uniforms.emissiveMapUvTransform),this._updateTextureMatrix(this.uniforms.shadeMultiplyTexture,this.uniforms.shadeMultiplyTextureUvTransform),this._updateTextureMatrix(this.uniforms.shadingShiftTexture,this.uniforms.shadingShiftTextureUvTransform),this._updateTextureMatrix(this.uniforms.matcapTexture,this.uniforms.matcapTextureUvTransform),this._updateTextureMatrix(this.uniforms.rimMultiplyTexture,this.uniforms.rimMultiplyTextureUvTransform),this._updateTextureMatrix(this.uniforms.outlineWidthMultiplyTexture,this.uniforms.outlineWidthMultiplyTextureUvTransform),this._updateTextureMatrix(this.uniforms.uvAnimationMaskTexture,this.uniforms.uvAnimationMaskTextureUvTransform),this.uniformsNeedUpdate=!0}_generateDefines(){let t=parseInt(Pe.REVISION,10),e=this.outlineWidthMultiplyTexture!==null,o=this.map!==null||this.normalMap!==null||this.emissiveMap!==null||this.shadeMultiplyTexture!==null||this.shadingShiftTexture!==null||this.rimMultiplyTexture!==null||this.uvAnimationMaskTexture!==null;return{THREE_VRM_THREE_REVISION:t,OUTLINE:this._isOutline,MTOON_USE_UV:e||o,MTOON_UVS_VERTEX_ONLY:e&&!o,V0_COMPAT_SHADE:this._v0CompatShade,USE_SHADEMULTIPLYTEXTURE:this.shadeMultiplyTexture!==null,USE_SHADINGSHIFTTEXTURE:this.shadingShiftTexture!==null,USE_MATCAPTEXTURE:this.matcapTexture!==null,USE_RIMMULTIPLYTEXTURE:this.rimMultiplyTexture!==null,USE_OUTLINEWIDTHMULTIPLYTEXTURE:this._isOutline&&this.outlineWidthMultiplyTexture!==null,USE_UVANIMATIONMASKTEXTURE:this.uvAnimationMaskTexture!==null,IGNORE_VERTEX_COLOR:this._ignoreVertexColor===!0,DEBUG_NORMAL:this._debugMode==="normal",DEBUG_LITSHADERATE:this._debugMode==="litShadeRate",DEBUG_UV:this._debugMode==="uv",OUTLINE_WIDTH_SCREEN:this._isOutline&&this._outlineWidthMode===Wn.ScreenCoordinates}}_updateTextureMatrix(t,e){t.value&&(t.value.matrixAutoUpdate&&t.value.updateMatrix(),e.value.copy(t.value.matrix))}},Ic=new Set(["1.0","1.0-beta"]),vs=class ii{get name(){return ii.EXTENSION_NAME}constructor(e,o={}){var r,i,n,s;this.parser=e,this.materialType=(r=o.materialType)!=null?r:kc,this.renderOrderOffset=(i=o.renderOrderOffset)!=null?i:0,this.v0CompatShade=(n=o.v0CompatShade)!=null?n:!1,this.debugMode=(s=o.debugMode)!=null?s:"none",this._mToonMaterialSet=new Set}beforeRoot(){return oo(this,null,function*(){this._removeUnlitExtensionIfMToonExists()})}afterRoot(e){return oo(this,null,function*(){e.userData.vrmMToonMaterials=Array.from(this._mToonMaterialSet)})}getMaterialType(e){return this._getMToonExtension(e)?this.materialType:null}extendMaterialParams(e,o){let r=this._getMToonExtension(e);return r?this._extendMaterialParams(r,o):null}loadMesh(e){return oo(this,null,function*(){var o;let r=this.parser,i=(o=r.json.meshes)==null?void 0:o[e];if(i==null)throw new Error(`MToonMaterialLoaderPlugin: Attempt to use meshes[${e}] of glTF but the mesh doesn't exist`);let n=i.primitives,s=yield r.loadMesh(e);if(n.length===1){let l=s,a=n[0].material;a!=null&&this._setupPrimitive(l,a)}else{let l=s;for(let a=0;a<n.length;a++){let c=l.children[a],d=n[a].material;d!=null&&this._setupPrimitive(c,d)}}return s})}_removeUnlitExtensionIfMToonExists(){let e=this.parser.json.materials;e?.map((o,r)=>{var i;this._getMToonExtension(r)&&(i=o.extensions)!=null&&i.KHR_materials_unlit&&delete o.extensions.KHR_materials_unlit})}_getMToonExtension(e){var o,r;let i=(o=this.parser.json.materials)==null?void 0:o[e];if(i==null){console.warn(`MToonMaterialLoaderPlugin: Attempt to use materials[${e}] of glTF but the material doesn't exist`);return}let n=(r=i.extensions)==null?void 0:r[ii.EXTENSION_NAME];if(n==null)return;let s=n.specVersion;if(!Ic.has(s)){console.warn(`MToonMaterialLoaderPlugin: Unknown ${ii.EXTENSION_NAME} specVersion "${s}"`);return}return n}_extendMaterialParams(e,o){return oo(this,null,function*(){var r;delete o.metalness,delete o.roughness;let i=new Lc(this.parser,o);i.assignPrimitive("transparentWithZWrite",e.transparentWithZWrite),i.assignColor("shadeColorFactor",e.shadeColorFactor),i.assignTexture("shadeMultiplyTexture",e.shadeMultiplyTexture,!0),i.assignPrimitive("shadingShiftFactor",e.shadingShiftFactor),i.assignTexture("shadingShiftTexture",e.shadingShiftTexture,!0),i.assignPrimitive("shadingShiftTextureScale",(r=e.shadingShiftTexture)==null?void 0:r.scale),i.assignPrimitive("shadingToonyFactor",e.shadingToonyFactor),i.assignPrimitive("giEqualizationFactor",e.giEqualizationFactor),i.assignColor("matcapFactor",e.matcapFactor),i.assignTexture("matcapTexture",e.matcapTexture,!0),i.assignColor("parametricRimColorFactor",e.parametricRimColorFactor),i.assignTexture("rimMultiplyTexture",e.rimMultiplyTexture,!0),i.assignPrimitive("rimLightingMixFactor",e.rimLightingMixFactor),i.assignPrimitive("parametricRimFresnelPowerFactor",e.parametricRimFresnelPowerFactor),i.assignPrimitive("parametricRimLiftFactor",e.parametricRimLiftFactor),i.assignPrimitive("outlineWidthMode",e.outlineWidthMode),i.assignPrimitive("outlineWidthFactor",e.outlineWidthFactor),i.assignTexture("outlineWidthMultiplyTexture",e.outlineWidthMultiplyTexture,!1),i.assignColor("outlineColorFactor",e.outlineColorFactor),i.assignPrimitive("outlineLightingMixFactor",e.outlineLightingMixFactor),i.assignTexture("uvAnimationMaskTexture",e.uvAnimationMaskTexture,!1),i.assignPrimitive("uvAnimationScrollXSpeedFactor",e.uvAnimationScrollXSpeedFactor),i.assignPrimitive("uvAnimationScrollYSpeedFactor",e.uvAnimationScrollYSpeedFactor),i.assignPrimitive("uvAnimationRotationSpeedFactor",e.uvAnimationRotationSpeedFactor),i.assignPrimitive("v0CompatShade",this.v0CompatShade),i.assignPrimitive("debugMode",this.debugMode),yield i.pending})}_setupPrimitive(e,o){let r=this._getMToonExtension(o);if(r){let i=this._parseRenderOrder(r);e.renderOrder=i+this.renderOrderOffset,this._generateOutline(e),this._addToMaterialSet(e);return}}_shouldGenerateOutline(e){return typeof e.outlineWidthMode=="string"&&e.outlineWidthMode!=="none"&&typeof e.outlineWidthFactor=="number"&&e.outlineWidthFactor>0}_generateOutline(e){let o=e.material;if(!(o instanceof ci.Material)||!this._shouldGenerateOutline(o))return;e.material=[o];let r=o.clone();r.name+=" (Outline)",r.isOutline=!0,r.side=ci.BackSide,e.material.push(r);let i=e.geometry,n=i.index?i.index.count:i.attributes.position.count/3;i.addGroup(0,n,0),i.addGroup(0,n,1)}_addToMaterialSet(e){let o=e.material,r=new Set;Array.isArray(o)?o.forEach(i=>r.add(i)):r.add(o);for(let i of r)this._mToonMaterialSet.add(i)}_parseRenderOrder(e){var o;return(e.transparentWithZWrite?0:19)+((o=e.renderQueueOffsetNumber)!=null?o:0)}};vs.EXTENSION_NAME="VRMC_materials_mtoon";var Vc=vs,Uc=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Ms=class _r{get name(){return _r.EXTENSION_NAME}constructor(e){this.parser=e}extendMaterialParams(e,o){return Uc(this,null,function*(){let r=this._getHDREmissiveMultiplierExtension(e);if(r==null)return;console.warn("VRMMaterialsHDREmissiveMultiplierLoaderPlugin: `VRMC_materials_hdr_emissiveMultiplier` is archived. Use `KHR_materials_emissive_strength` instead.");let i=r.emissiveMultiplier;o.emissiveIntensity=i})}_getHDREmissiveMultiplierExtension(e){var o,r;let i=(o=this.parser.json.materials)==null?void 0:o[e];if(i==null){console.warn(`VRMMaterialsHDREmissiveMultiplierLoaderPlugin: Attempt to use materials[${e}] of glTF but the material doesn't exist`);return}let n=(r=i.extensions)==null?void 0:r[_r.EXTENSION_NAME];if(n!=null)return n}};Ms.EXTENSION_NAME="VRMC_materials_hdr_emissiveMultiplier";var Nc=Ms,Oc=Object.defineProperty,Bc=Object.defineProperties,Dc=Object.getOwnPropertyDescriptors,jn=Object.getOwnPropertySymbols,Fc=Object.prototype.hasOwnProperty,zc=Object.prototype.propertyIsEnumerable,Gn=(t,e,o)=>e in t?Oc(t,e,{enumerable:!0,configurable:!0,writable:!0,value:o}):t[e]=o,Mt=(t,e)=>{for(var o in e||(e={}))Fc.call(e,o)&&Gn(t,o,e[o]);if(jn)for(var o of jn(e))zc.call(e,o)&&Gn(t,o,e[o]);return t},Xn=(t,e)=>Bc(t,Dc(e)),Hc=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())});function fo(t){return Math.pow(t,2.2)}var Wc=class{get name(){return"VRMMaterialsV0CompatPlugin"}constructor(t){var e;this.parser=t,this._renderQueueMapTransparent=new Map,this._renderQueueMapTransparentZWrite=new Map;let o=this.parser.json;o.extensionsUsed=(e=o.extensionsUsed)!=null?e:[],o.extensionsUsed.indexOf("KHR_texture_transform")===-1&&o.extensionsUsed.push("KHR_texture_transform")}beforeRoot(){return Hc(this,null,function*(){var t;let e=this.parser.json,o=(t=e.extensions)==null?void 0:t.VRM,r=o?.materialProperties;r&&(this._populateRenderQueueMap(r),r.forEach((i,n)=>{var s,l;let a=(s=e.materials)==null?void 0:s[n];if(a==null){console.warn(`VRMMaterialsV0CompatPlugin: Attempt to use materials[${n}] of glTF but the material doesn't exist`);return}if(i.shader==="VRM/MToon"){let c=this._parseV0MToonProperties(i,a);e.materials[n]=c}else if((l=i.shader)!=null&&l.startsWith("VRM/Unlit")){let c=this._parseV0UnlitProperties(i,a);e.materials[n]=c}else i.shader==="VRM_USE_GLTFSHADER"||console.warn(`VRMMaterialsV0CompatPlugin: Unknown shader: ${i.shader}`)}))})}_parseV0MToonProperties(t,e){var o,r,i,n,s,l,a,c,d,u,f,h,p,g,m,x,M,v,b,y,w,S,T,R,P,k,O,L,C,V,_,I,U,B,W,F,q,D,z,Q,ie,Z,G,J,N,j,te,E,A,H,X,$,ee,xe,oe;let re=(r=(o=t.keywordMap)==null?void 0:o._ALPHABLEND_ON)!=null?r:!1,ge=((i=t.floatProperties)==null?void 0:i._ZWrite)===1&&re,K=this._v0ParseRenderQueue(t),ce=(s=(n=t.keywordMap)==null?void 0:n._ALPHATEST_ON)!=null?s:!1,ue=re?"BLEND":ce?"MASK":"OPAQUE",fe=ce?(a=(l=t.floatProperties)==null?void 0:l._Cutoff)!=null?a:.5:void 0,me=((d=(c=t.floatProperties)==null?void 0:c._CullMode)!=null?d:2)===0,Ae=this._portTextureTransform(t),be=((f=(u=t.vectorProperties)==null?void 0:u._Color)!=null?f:[1,1,1,1]).map((Nt,qo)=>qo===3?Nt:fo(Nt)),he=(h=t.textureProperties)==null?void 0:h._MainTex,ve=he!=null?{index:he,extensions:Mt({},Ae)}:void 0,Se=(g=(p=t.floatProperties)==null?void 0:p._BumpScale)!=null?g:1,Qe=(m=t.textureProperties)==null?void 0:m._BumpMap,Le=Qe!=null?{index:Qe,scale:Se,extensions:Mt({},Ae)}:void 0,Ze=((M=(x=t.vectorProperties)==null?void 0:x._EmissionColor)!=null?M:[0,0,0,1]).map(fo),pe=(v=t.textureProperties)==null?void 0:v._EmissionMap,gt=pe!=null?{index:pe,extensions:Mt({},Ae)}:void 0,tt=((y=(b=t.vectorProperties)==null?void 0:b._ShadeColor)!=null?y:[.97,.81,.86,1]).map(fo),st=(w=t.textureProperties)==null?void 0:w._ShadeTexture,Yt=st!=null?{index:st,extensions:Mt({},Ae)}:void 0,Ut=(T=(S=t.floatProperties)==null?void 0:S._ShadeShift)!=null?T:0,Qt=(P=(R=t.floatProperties)==null?void 0:R._ShadeToony)!=null?P:.9;Qt=ws.MathUtils.lerp(Qt,1,.5+.5*Ut),Ut=-Ut-(1-Qt);let To=(O=(k=t.floatProperties)==null?void 0:k._IndirectLightIntensity)!=null?O:.1,wi=To?1-To:void 0,Zt=(L=t.textureProperties)==null?void 0:L._SphereAdd,_i=Zt!=null?[1,1,1]:void 0,Ao=Zt!=null?{index:Zt}:void 0,So=(V=(C=t.floatProperties)==null?void 0:C._RimLightingMix)!=null?V:0,Lo=(_=t.textureProperties)==null?void 0:_._RimTexture,Ro=Lo!=null?{index:Lo,extensions:Mt({},Ae)}:void 0,Ti=((U=(I=t.vectorProperties)==null?void 0:I._RimColor)!=null?U:[0,0,0,1]).map(fo),we=(W=(B=t.floatProperties)==null?void 0:B._RimFresnelPower)!=null?W:1,se=(q=(F=t.floatProperties)==null?void 0:F._RimLift)!=null?q:0,Ce=["none","worldCoordinates","screenCoordinates"][(z=(D=t.floatProperties)==null?void 0:D._OutlineWidthMode)!=null?z:0],De=(ie=(Q=t.floatProperties)==null?void 0:Q._OutlineWidth)!=null?ie:0;De=.01*De;let ae=(Z=t.textureProperties)==null?void 0:Z._OutlineWidthTexture,le=ae!=null?{index:ae,extensions:Mt({},Ae)}:void 0,ne=((J=(G=t.vectorProperties)==null?void 0:G._OutlineColor)!=null?J:[0,0,0]).map(fo),_e=((j=(N=t.floatProperties)==null?void 0:N._OutlineColorMode)!=null?j:0)===1?(E=(te=t.floatProperties)==null?void 0:te._OutlineLightingMix)!=null?E:1:0,ye=(A=t.textureProperties)==null?void 0:A._UvAnimMaskTexture,ke=ye!=null?{index:ye,extensions:Mt({},Ae)}:void 0,Ke=(X=(H=t.floatProperties)==null?void 0:H._UvAnimScrollX)!=null?X:0,ut=(ee=($=t.floatProperties)==null?void 0:$._UvAnimScrollY)!=null?ee:0;ut!=null&&(ut=-ut);let Kt=(oe=(xe=t.floatProperties)==null?void 0:xe._UvAnimRotation)!=null?oe:0,yt={specVersion:"1.0",transparentWithZWrite:ge,renderQueueOffsetNumber:K,shadeColorFactor:tt,shadeMultiplyTexture:Yt,shadingShiftFactor:Ut,shadingToonyFactor:Qt,giEqualizationFactor:wi,matcapFactor:_i,matcapTexture:Ao,rimLightingMixFactor:So,rimMultiplyTexture:Ro,parametricRimColorFactor:Ti,parametricRimFresnelPowerFactor:we,parametricRimLiftFactor:se,outlineWidthMode:Ce,outlineWidthFactor:De,outlineWidthMultiplyTexture:le,outlineColorFactor:ne,outlineLightingMixFactor:_e,uvAnimationMaskTexture:ke,uvAnimationScrollXSpeedFactor:Ke,uvAnimationScrollYSpeedFactor:ut,uvAnimationRotationSpeedFactor:Kt};return Xn(Mt({},e),{pbrMetallicRoughness:{baseColorFactor:be,baseColorTexture:ve},normalTexture:Le,emissiveTexture:gt,emissiveFactor:Ze,alphaMode:ue,alphaCutoff:fe,doubleSided:me,extensions:{VRMC_materials_mtoon:yt}})}_parseV0UnlitProperties(t,e){var o,r,i,n,s;let l=t.shader==="VRM/UnlitTransparentZWrite",a=t.shader==="VRM/UnlitTransparent"||l,c=this._v0ParseRenderQueue(t),d=t.shader==="VRM/UnlitCutout",u=a?"BLEND":d?"MASK":"OPAQUE",f=d?(r=(o=t.floatProperties)==null?void 0:o._Cutoff)!=null?r:.5:void 0,h=this._portTextureTransform(t),p=((n=(i=t.vectorProperties)==null?void 0:i._Color)!=null?n:[1,1,1,1]).map(fo),g=(s=t.textureProperties)==null?void 0:s._MainTex,m=g!=null?{index:g,extensions:Mt({},h)}:void 0,x={specVersion:"1.0",transparentWithZWrite:l,renderQueueOffsetNumber:c,shadeColorFactor:p,shadeMultiplyTexture:m};return Xn(Mt({},e),{pbrMetallicRoughness:{baseColorFactor:p,baseColorTexture:m},alphaMode:u,alphaCutoff:f,extensions:{VRMC_materials_mtoon:x}})}_portTextureTransform(t){var e,o,r,i,n;let s=(e=t.vectorProperties)==null?void 0:e._MainTex;if(s==null)return{};let l=[(o=s?.[0])!=null?o:0,(r=s?.[1])!=null?r:0],a=[(i=s?.[2])!=null?i:1,(n=s?.[3])!=null?n:1];return l[1]=1-a[1]-l[1],{KHR_texture_transform:{offset:l,scale:a}}}_v0ParseRenderQueue(t){var e,o;let r=t.shader==="VRM/UnlitTransparentZWrite",i=((e=t.keywordMap)==null?void 0:e._ALPHABLEND_ON)!=null||t.shader==="VRM/UnlitTransparent"||r,n=((o=t.floatProperties)==null?void 0:o._ZWrite)===1||r,s=0;if(i){let l=t.renderQueue;l!=null&&(n?s=this._renderQueueMapTransparentZWrite.get(l):s=this._renderQueueMapTransparent.get(l))}return s}_populateRenderQueueMap(t){let e=new Set,o=new Set;t.forEach(r=>{var i,n;let s=r.shader==="VRM/UnlitTransparentZWrite",l=((i=r.keywordMap)==null?void 0:i._ALPHABLEND_ON)!=null||r.shader==="VRM/UnlitTransparent"||s,a=((n=r.floatProperties)==null?void 0:n._ZWrite)===1||s;if(l){let c=r.renderQueue;c!=null&&(a?o.add(c):e.add(c))}}),e.size>10&&console.warn(`VRMMaterialsV0CompatPlugin: This VRM uses ${e.size} render queues for Transparent materials while VRM 1.0 only supports up to 10 render queues. The model might not be rendered correctly.`),o.size>10&&console.warn(`VRMMaterialsV0CompatPlugin: This VRM uses ${o.size} render queues for TransparentZWrite materials while VRM 1.0 only supports up to 10 render queues. The model might not be rendered correctly.`),Array.from(e).sort().forEach((r,i)=>{let n=Math.min(Math.max(i-e.size+1,-9),0);this._renderQueueMapTransparent.set(r,n)}),Array.from(o).sort().forEach((r,i)=>{let n=Math.min(Math.max(i,0),9);this._renderQueueMapTransparentZWrite.set(r,n)})}},qn=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Bt=new rt.Vector3,ur=class extends rt.Group{constructor(t){super(),this._attrPosition=new rt.BufferAttribute(new Float32Array([0,0,0,0,0,0]),3),this._attrPosition.setUsage(rt.DynamicDrawUsage);let e=new rt.BufferGeometry;e.setAttribute("position",this._attrPosition);let o=new rt.LineBasicMaterial({color:16711935,depthTest:!1,depthWrite:!1});this._line=new rt.Line(e,o),this.add(this._line),this.constraint=t}updateMatrixWorld(t){Bt.setFromMatrixPosition(this.constraint.destination.matrixWorld),this._attrPosition.setXYZ(0,Bt.x,Bt.y,Bt.z),this.constraint.source&&Bt.setFromMatrixPosition(this.constraint.source.matrixWorld),this._attrPosition.setXYZ(1,Bt.x,Bt.y,Bt.z),this._attrPosition.needsUpdate=!0,super.updateMatrixWorld(t)}};function Yn(t,e){return e.set(t.elements[12],t.elements[13],t.elements[14])}var jc=new Rr.Vector3,Gc=new Rr.Vector3;function Xc(t,e){return t.decompose(jc,e,Gc),e}function ni(t){return t.invert?t.invert():t.inverse(),t}var Pr=class{constructor(t,e){this.destination=t,this.source=e,this.weight=1}},qc=new _t.Vector3,Yc=new _t.Vector3,Qc=new _t.Vector3,Zc=new _t.Quaternion,Kc=new _t.Quaternion,$c=new _t.Quaternion,Jc=class extends Pr{get aimAxis(){return this._aimAxis}set aimAxis(t){this._aimAxis=t,this._v3AimAxis.set(t==="PositiveX"?1:t==="NegativeX"?-1:0,t==="PositiveY"?1:t==="NegativeY"?-1:0,t==="PositiveZ"?1:t==="NegativeZ"?-1:0)}get dependencies(){let t=new Set([this.source]);return this.destination.parent&&t.add(this.destination.parent),t}constructor(t,e){super(t,e),this._aimAxis="PositiveX",this._v3AimAxis=new _t.Vector3(1,0,0),this._dstRestQuat=new _t.Quaternion}setInitState(){this._dstRestQuat.copy(this.destination.quaternion)}update(){this.destination.updateWorldMatrix(!0,!1),this.source.updateWorldMatrix(!0,!1);let t=Zc.identity(),e=Kc.identity();this.destination.parent&&(Xc(this.destination.parent.matrixWorld,t),ni(e.copy(t)));let o=qc.copy(this._v3AimAxis).applyQuaternion(this._dstRestQuat).applyQuaternion(t),r=Yn(this.source.matrixWorld,Yc).sub(Yn(this.destination.matrixWorld,Qc)).normalize(),i=$c.setFromUnitVectors(o,r).premultiply(e).multiply(t).multiply(this._dstRestQuat);this.destination.quaternion.copy(this._dstRestQuat).slerp(i,this.weight)}};function ed(t,e){let o=[t],r=t.parent;for(;r!==null;)o.unshift(r),r=r.parent;o.forEach(i=>{e(i)})}var td=class{constructor(){this._constraints=new Set,this._objectConstraintsMap=new Map}get constraints(){return this._constraints}addConstraint(t){this._constraints.add(t);let e=this._objectConstraintsMap.get(t.destination);e==null&&(e=new Set,this._objectConstraintsMap.set(t.destination,e)),e.add(t)}deleteConstraint(t){this._constraints.delete(t),this._objectConstraintsMap.get(t.destination).delete(t)}setInitState(){let t=new Set,e=new Set;for(let o of this._constraints)this._processConstraint(o,t,e,r=>r.setInitState())}update(){let t=new Set,e=new Set;for(let o of this._constraints)this._processConstraint(o,t,e,r=>r.update())}_processConstraint(t,e,o,r){if(o.has(t))return;if(e.has(t))throw new Error("VRMNodeConstraintManager: Circular dependency detected while updating constraints");e.add(t);let i=t.dependencies;for(let n of i)ed(n,s=>{let l=this._objectConstraintsMap.get(s);if(l)for(let a of l)this._processConstraint(a,e,o,r)});r(t),o.add(t)}},od=new Fo.Quaternion,id=new Fo.Quaternion,rd=class extends Pr{get dependencies(){return new Set([this.source])}constructor(t,e){super(t,e),this._dstRestQuat=new Fo.Quaternion,this._invSrcRestQuat=new Fo.Quaternion}setInitState(){this._dstRestQuat.copy(this.destination.quaternion),ni(this._invSrcRestQuat.copy(this.source.quaternion))}update(){let t=od.copy(this._invSrcRestQuat).multiply(this.source.quaternion),e=id.copy(this._dstRestQuat).multiply(t);this.destination.quaternion.copy(this._dstRestQuat).slerp(e,this.weight)}},nd=new kt.Vector3,sd=new kt.Quaternion,ad=new kt.Quaternion,ld=class extends Pr{get rollAxis(){return this._rollAxis}set rollAxis(t){this._rollAxis=t,this._v3RollAxis.set(t==="X"?1:0,t==="Y"?1:0,t==="Z"?1:0)}get dependencies(){return new Set([this.source])}constructor(t,e){super(t,e),this._rollAxis="X",this._v3RollAxis=new kt.Vector3(1,0,0),this._dstRestQuat=new kt.Quaternion,this._invDstRestQuat=new kt.Quaternion,this._invSrcRestQuatMulDstRestQuat=new kt.Quaternion}setInitState(){this._dstRestQuat.copy(this.destination.quaternion),ni(this._invDstRestQuat.copy(this._dstRestQuat)),ni(this._invSrcRestQuatMulDstRestQuat.copy(this.source.quaternion)).multiply(this._dstRestQuat)}update(){let t=sd.copy(this._invDstRestQuat).multiply(this.source.quaternion).multiply(this._invSrcRestQuatMulDstRestQuat),e=nd.copy(this._v3RollAxis).applyQuaternion(t),o=ad.setFromUnitVectors(e,this._v3RollAxis).premultiply(this._dstRestQuat).multiply(t);this.destination.quaternion.copy(this._dstRestQuat).slerp(o,this.weight)}},cd=new Set(["1.0","1.0-beta"]),_s=class Bo{get name(){return Bo.EXTENSION_NAME}constructor(e,o){this.parser=e,this.helperRoot=o?.helperRoot}afterRoot(e){return qn(this,null,function*(){e.userData.vrmNodeConstraintManager=yield this._import(e)})}_import(e){return qn(this,null,function*(){var o;let r=this.parser.json;if(((o=r.extensionsUsed)==null?void 0:o.indexOf(Bo.EXTENSION_NAME))===-1)return null;let i=new td,n=yield this.parser.getDependencies("node");return n.forEach((s,l)=>{var a;let c=r.nodes[l],d=(a=c?.extensions)==null?void 0:a[Bo.EXTENSION_NAME];if(d==null)return;let u=d.specVersion;if(!cd.has(u)){console.warn(`VRMNodeConstraintLoaderPlugin: Unknown ${Bo.EXTENSION_NAME} specVersion "${u}"`);return}let f=d.constraint;if(f.roll!=null){let h=this._importRollConstraint(s,n,f.roll);i.addConstraint(h)}else if(f.aim!=null){let h=this._importAimConstraint(s,n,f.aim);i.addConstraint(h)}else if(f.rotation!=null){let h=this._importRotationConstraint(s,n,f.rotation);i.addConstraint(h)}}),e.scene.updateMatrixWorld(),i.setInitState(),i})}_importRollConstraint(e,o,r){let{source:i,rollAxis:n,weight:s}=r,l=o[i],a=new ld(e,l);if(n!=null&&(a.rollAxis=n),s!=null&&(a.weight=s),this.helperRoot){let c=new ur(a);this.helperRoot.add(c)}return a}_importAimConstraint(e,o,r){let{source:i,aimAxis:n,weight:s}=r,l=o[i],a=new Jc(e,l);if(n!=null&&(a.aimAxis=n),s!=null&&(a.weight=s),this.helperRoot){let c=new ur(a);this.helperRoot.add(c)}return a}_importRotationConstraint(e,o,r){let{source:i,weight:n}=r,s=o[i],l=new rd(e,s);if(n!=null&&(l.weight=n),this.helperRoot){let a=new ur(l);this.helperRoot.add(a)}return l}};_s.EXTENSION_NAME="VRMC_node_constraint";var dd=_s,ei=(t,e,o)=>new Promise((r,i)=>{var n=a=>{try{l(o.next(a))}catch(c){i(c)}},s=a=>{try{l(o.throw(a))}catch(c){i(c)}},l=a=>a.done?r(a.value):Promise.resolve(a.value).then(n,s);l((o=o.apply(t,e)).next())}),Cr=class{},fr=new zo.Vector3,ho=new zo.Vector3,Ss=class extends Cr{get type(){return"capsule"}constructor(t){var e,o,r,i;super(),this.offset=(e=t?.offset)!=null?e:new zo.Vector3(0,0,0),this.tail=(o=t?.tail)!=null?o:new zo.Vector3(0,0,0),this.radius=(r=t?.radius)!=null?r:0,this.inside=(i=t?.inside)!=null?i:!1}calculateCollision(t,e,o,r){fr.setFromMatrixPosition(t),ho.subVectors(this.tail,this.offset).applyMatrix4(t),ho.sub(fr);let i=ho.lengthSq();r.copy(e).sub(fr);let n=ho.dot(r);n<=0||(i<=n||ho.multiplyScalar(n/i),r.sub(ho));let s=r.length(),l=this.inside?this.radius-o-s:s-o-this.radius;return l<0&&(r.multiplyScalar(1/s),this.inside&&r.negate()),l}},hr=new xo.Vector3,Qn=new xo.Matrix3,Ls=class extends Cr{get type(){return"plane"}constructor(t){var e,o;super(),this.offset=(e=t?.offset)!=null?e:new xo.Vector3(0,0,0),this.normal=(o=t?.normal)!=null?o:new xo.Vector3(0,0,1)}calculateCollision(t,e,o,r){r.setFromMatrixPosition(t),r.negate().add(e),Qn.getNormalMatrix(t),hr.copy(this.normal).applyNormalMatrix(Qn).normalize();let i=r.dot(hr)-o;return r.copy(hr),i}},ud=new Er.Vector3,Rs=class extends Cr{get type(){return"sphere"}constructor(t){var e,o,r;super(),this.offset=(e=t?.offset)!=null?e:new Er.Vector3(0,0,0),this.radius=(o=t?.radius)!=null?o:0,this.inside=(r=t?.inside)!=null?r:!1}calculateCollision(t,e,o,r){r.subVectors(e,ud.setFromMatrixPosition(t));let i=r.length(),n=this.inside?this.radius-o-i:i-o-this.radius;return n<0&&(r.multiplyScalar(1/i),this.inside&&r.negate()),n}},wt=new It.Vector3,fd=class extends It.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentRadius=0,this._currentOffset=new It.Vector3,this._currentTail=new It.Vector3,this._shape=t,this._attrPos=new It.BufferAttribute(new Float32Array(396),3),this.setAttribute("position",this._attrPos),this._attrIndex=new It.BufferAttribute(new Uint16Array(264),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1,e=this._shape.radius/this.worldScale;this._currentRadius!==e&&(this._currentRadius=e,t=!0),this._currentOffset.equals(this._shape.offset)||(this._currentOffset.copy(this._shape.offset),t=!0);let o=wt.copy(this._shape.tail).divideScalar(this.worldScale);this._currentTail.distanceToSquared(o)>1e-10&&(this._currentTail.copy(o),t=!0),t&&this._buildPosition()}_buildPosition(){wt.copy(this._currentTail).sub(this._currentOffset);let t=wt.length()/this._currentRadius;for(let r=0;r<=16;r++){let i=r/16*Math.PI;this._attrPos.setXYZ(r,-Math.sin(i),-Math.cos(i),0),this._attrPos.setXYZ(17+r,t+Math.sin(i),Math.cos(i),0),this._attrPos.setXYZ(34+r,-Math.sin(i),0,-Math.cos(i)),this._attrPos.setXYZ(51+r,t+Math.sin(i),0,Math.cos(i))}for(let r=0;r<32;r++){let i=r/16*Math.PI;this._attrPos.setXYZ(68+r,0,Math.sin(i),Math.cos(i)),this._attrPos.setXYZ(100+r,t,Math.sin(i),Math.cos(i))}let e=Math.atan2(wt.y,Math.sqrt(wt.x*wt.x+wt.z*wt.z)),o=-Math.atan2(wt.z,wt.x);this.rotateZ(e),this.rotateY(o),this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentOffset.x,this._currentOffset.y,this._currentOffset.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<34;t++){let e=(t+1)%34;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(68+t*2,34+t,34+e)}for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(136+t*2,68+t,68+e),this._attrIndex.setXY(200+t*2,100+t,100+e)}this._attrIndex.needsUpdate=!0}},hd=class extends zt.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentOffset=new zt.Vector3,this._currentNormal=new zt.Vector3,this._shape=t,this._attrPos=new zt.BufferAttribute(new Float32Array(18),3),this.setAttribute("position",this._attrPos),this._attrIndex=new zt.BufferAttribute(new Uint16Array(10),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1;this._currentOffset.equals(this._shape.offset)||(this._currentOffset.copy(this._shape.offset),t=!0),this._currentNormal.equals(this._shape.normal)||(this._currentNormal.copy(this._shape.normal),t=!0),t&&this._buildPosition()}_buildPosition(){this._attrPos.setXYZ(0,-.5,-.5,0),this._attrPos.setXYZ(1,.5,-.5,0),this._attrPos.setXYZ(2,.5,.5,0),this._attrPos.setXYZ(3,-.5,.5,0),this._attrPos.setXYZ(4,0,0,0),this._attrPos.setXYZ(5,0,0,.25),this.translate(this._currentOffset.x,this._currentOffset.y,this._currentOffset.z),this.lookAt(this._currentNormal),this._attrPos.needsUpdate=!0}_buildIndex(){this._attrIndex.setXY(0,0,1),this._attrIndex.setXY(2,1,2),this._attrIndex.setXY(4,2,3),this._attrIndex.setXY(6,3,0),this._attrIndex.setXY(8,4,5),this._attrIndex.needsUpdate=!0}},pd=class extends io.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentRadius=0,this._currentOffset=new io.Vector3,this._shape=t,this._attrPos=new io.BufferAttribute(new Float32Array(288),3),this.setAttribute("position",this._attrPos),this._attrIndex=new io.BufferAttribute(new Uint16Array(192),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1,e=this._shape.radius/this.worldScale;this._currentRadius!==e&&(this._currentRadius=e,t=!0),this._currentOffset.equals(this._shape.offset)||(this._currentOffset.copy(this._shape.offset),t=!0),t&&this._buildPosition()}_buildPosition(){for(let t=0;t<32;t++){let e=t/16*Math.PI;this._attrPos.setXYZ(t,Math.cos(e),Math.sin(e),0),this._attrPos.setXYZ(32+t,0,Math.cos(e),Math.sin(e)),this._attrPos.setXYZ(64+t,Math.sin(e),0,Math.cos(e))}this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentOffset.x,this._currentOffset.y,this._currentOffset.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(64+t*2,32+t,32+e),this._attrIndex.setXY(128+t*2,64+t,64+e)}this._attrIndex.needsUpdate=!0}},md=new Ht.Vector3,pr=class extends Ht.Group{constructor(t){if(super(),this.matrixAutoUpdate=!1,this.collider=t,this.collider.shape instanceof Rs)this._geometry=new pd(this.collider.shape);else if(this.collider.shape instanceof Ss)this._geometry=new fd(this.collider.shape);else if(this.collider.shape instanceof Ls)this._geometry=new hd(this.collider.shape);else throw new Error("VRMSpringBoneColliderHelper: Unknown collider shape type detected");let e=new Ht.LineBasicMaterial({color:16711935,depthTest:!1,depthWrite:!1});this._line=new Ht.LineSegments(this._geometry,e),this.add(this._line)}dispose(){this._geometry.dispose()}updateMatrixWorld(t){this.collider.updateWorldMatrix(!0,!1),this.matrix.copy(this.collider.matrixWorld);let e=this.matrix.elements;this._geometry.worldScale=md.set(e[0],e[1],e[2]).length(),this._geometry.update(),super.updateMatrixWorld(t)}},gd=class extends ro.BufferGeometry{constructor(t){super(),this.worldScale=1,this._currentRadius=0,this._currentTail=new ro.Vector3,this._springBone=t,this._attrPos=new ro.BufferAttribute(new Float32Array(294),3),this.setAttribute("position",this._attrPos),this._attrIndex=new ro.BufferAttribute(new Uint16Array(194),1),this.setIndex(this._attrIndex),this._buildIndex(),this.update()}update(){let t=!1,e=this._springBone.settings.hitRadius/this.worldScale;this._currentRadius!==e&&(this._currentRadius=e,t=!0),this._currentTail.equals(this._springBone.initialLocalChildPosition)||(this._currentTail.copy(this._springBone.initialLocalChildPosition),t=!0),t&&this._buildPosition()}_buildPosition(){for(let t=0;t<32;t++){let e=t/16*Math.PI;this._attrPos.setXYZ(t,Math.cos(e),Math.sin(e),0),this._attrPos.setXYZ(32+t,0,Math.cos(e),Math.sin(e)),this._attrPos.setXYZ(64+t,Math.sin(e),0,Math.cos(e))}this.scale(this._currentRadius,this._currentRadius,this._currentRadius),this.translate(this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.setXYZ(96,0,0,0),this._attrPos.setXYZ(97,this._currentTail.x,this._currentTail.y,this._currentTail.z),this._attrPos.needsUpdate=!0}_buildIndex(){for(let t=0;t<32;t++){let e=(t+1)%32;this._attrIndex.setXY(t*2,t,e),this._attrIndex.setXY(64+t*2,32+t,32+e),this._attrIndex.setXY(128+t*2,64+t,64+e)}this._attrIndex.setXY(192,96,97),this._attrIndex.needsUpdate=!0}},yd=new Wt.Vector3,xd=class extends Wt.Group{constructor(t){super(),this.matrixAutoUpdate=!1,this.springBone=t,this._geometry=new gd(this.springBone);let e=new Wt.LineBasicMaterial({color:16776960,depthTest:!1,depthWrite:!1});this._line=new Wt.LineSegments(this._geometry,e),this.add(this._line)}dispose(){this._geometry.dispose()}updateMatrixWorld(t){this.springBone.bone.updateWorldMatrix(!0,!1),this.matrix.copy(this.springBone.bone.matrixWorld);let e=this.matrix.elements;this._geometry.worldScale=yd.set(e[0],e[1],e[2]).length(),this._geometry.update(),super.updateMatrixWorld(t)}},mr=class extends di.Object3D{constructor(t){super(),this.colliderMatrix=new di.Matrix4,this.shape=t}updateWorldMatrix(t,e){super.updateWorldMatrix(t,e),bd(this.colliderMatrix,this.matrixWorld,this.shape.offset)}};function bd(t,e,o){let r=e.elements;t.copy(e),o&&(t.elements[12]=r[0]*o.x+r[4]*o.y+r[8]*o.z+r[12],t.elements[13]=r[1]*o.x+r[5]*o.y+r[9]*o.z+r[13],t.elements[14]=r[2]*o.x+r[6]*o.y+r[10]*o.z+r[14])}var vd=new As.Matrix4;function Md(t){return t.invert?t.invert():t.getInverse(vd.copy(t)),t}var wd=class{constructor(t){this._inverseCache=new Ts.Matrix4,this._shouldUpdateInverse=!0,this.matrix=t;let e={set:(o,r,i)=>(this._shouldUpdateInverse=!0,o[r]=i,!0)};this._originalElements=t.elements,t.elements=new Proxy(t.elements,e)}get inverse(){return this._shouldUpdateInverse&&(Md(this._inverseCache.copy(this.matrix)),this._shouldUpdateInverse=!1),this._inverseCache}revert(){this.matrix.elements=this._originalElements}},gr=new Je.Matrix4,po=new Je.Vector3,Uo=new Je.Vector3,No=new Je.Vector3,Oo=new Je.Vector3,_d=new Je.Matrix4,Td=class{constructor(t,e,o={},r=[]){this._currentTail=new Je.Vector3,this._prevTail=new Je.Vector3,this._boneAxis=new Je.Vector3,this._worldSpaceBoneLength=0,this._center=null,this._initialLocalMatrix=new Je.Matrix4,this._initialLocalRotation=new Je.Quaternion,this._initialLocalChildPosition=new Je.Vector3;var i,n,s,l,a,c;this.bone=t,this.bone.matrixAutoUpdate=!1,this.child=e,this.settings={hitRadius:(i=o.hitRadius)!=null?i:0,stiffness:(n=o.stiffness)!=null?n:1,gravityPower:(s=o.gravityPower)!=null?s:0,gravityDir:(a=(l=o.gravityDir)==null?void 0:l.clone())!=null?a:new Je.Vector3(0,-1,0),dragForce:(c=o.dragForce)!=null?c:.4},this.colliderGroups=r}get dependencies(){let t=new Set,e=this.bone.parent;e&&t.add(e);for(let o=0;o<this.colliderGroups.length;o++)for(let r=0;r<this.colliderGroups[o].colliders.length;r++)t.add(this.colliderGroups[o].colliders[r]);return t}get center(){return this._center}set center(t){var e;(e=this._center)!=null&&e.userData.inverseCacheProxy&&(this._center.userData.inverseCacheProxy.revert(),delete this._center.userData.inverseCacheProxy),this._center=t,this._center&&(this._center.userData.inverseCacheProxy||(this._center.userData.inverseCacheProxy=new wd(this._center.matrixWorld)))}get initialLocalChildPosition(){return this._initialLocalChildPosition}get _parentMatrixWorld(){return this.bone.parent?this.bone.parent.matrixWorld:gr}setInitState(){this._initialLocalMatrix.copy(this.bone.matrix),this._initialLocalRotation.copy(this.bone.quaternion),this.child?this._initialLocalChildPosition.copy(this.child.position):this._initialLocalChildPosition.copy(this.bone.position).normalize().multiplyScalar(.07);let t=this._getMatrixWorldToCenter();this.bone.localToWorld(this._currentTail.copy(this._initialLocalChildPosition)).applyMatrix4(t),this._prevTail.copy(this._currentTail),this._boneAxis.copy(this._initialLocalChildPosition).normalize()}reset(){this.bone.quaternion.copy(this._initialLocalRotation),this.bone.updateMatrix(),this.bone.matrixWorld.multiplyMatrices(this._parentMatrixWorld,this.bone.matrix);let t=this._getMatrixWorldToCenter();this.bone.localToWorld(this._currentTail.copy(this._initialLocalChildPosition)).applyMatrix4(t),this._prevTail.copy(this._currentTail)}update(t){if(t<=0)return;this._calcWorldSpaceBoneLength();let e=Uo.copy(this._boneAxis).transformDirection(this._initialLocalMatrix).transformDirection(this._parentMatrixWorld);Oo.copy(this._currentTail).add(po.subVectors(this._currentTail,this._prevTail).multiplyScalar(1-this.settings.dragForce)).applyMatrix4(this._getMatrixCenterToWorld()).addScaledVector(e,this.settings.stiffness*t).addScaledVector(this.settings.gravityDir,this.settings.gravityPower*t),No.setFromMatrixPosition(this.bone.matrixWorld),Oo.sub(No).normalize().multiplyScalar(this._worldSpaceBoneLength).add(No),this._collision(Oo),this._prevTail.copy(this._currentTail),this._currentTail.copy(Oo).applyMatrix4(this._getMatrixWorldToCenter());let o=_d.multiplyMatrices(this._parentMatrixWorld,this._initialLocalMatrix).invert();this.bone.quaternion.setFromUnitVectors(this._boneAxis,po.copy(Oo).applyMatrix4(o).normalize()).premultiply(this._initialLocalRotation),this.bone.updateMatrix(),this.bone.matrixWorld.multiplyMatrices(this._parentMatrixWorld,this.bone.matrix)}_collision(t){for(let e=0;e<this.colliderGroups.length;e++)for(let o=0;o<this.colliderGroups[e].colliders.length;o++){let r=this.colliderGroups[e].colliders[o],i=r.shape.calculateCollision(r.colliderMatrix,t,this.settings.hitRadius,po);if(i<0){t.addScaledVector(po,-i),t.sub(No);let n=t.length();t.multiplyScalar(this._worldSpaceBoneLength/n).add(No)}}}_calcWorldSpaceBoneLength(){po.setFromMatrixPosition(this.bone.matrixWorld),this.child?Uo.setFromMatrixPosition(this.child.matrixWorld):(Uo.copy(this._initialLocalChildPosition),Uo.applyMatrix4(this.bone.matrixWorld)),this._worldSpaceBoneLength=po.sub(Uo).length()}_getMatrixCenterToWorld(){return this._center?this._center.matrixWorld:gr}_getMatrixWorldToCenter(){return this._center?this._center.userData.inverseCacheProxy.inverse:gr}};function Ad(t,e){let o=[],r=t;for(;r!==null;)o.unshift(r),r=r.parent;o.forEach(i=>{e(i)})}function Tr(t,e){t.children.forEach(o=>{e(o)||Tr(o,e)})}function Sd(t){var e;let o=new Map;for(let r of t){let i=r;do{let n=((e=o.get(i))!=null?e:0)+1;if(n===t.size)return i;o.set(i,n),i=i.parent}while(i!==null)}return null}var Zn=class{constructor(){this._joints=new Set,this._sortedJoints=[],this._hasWarnedCircularDependency=!1,this._ancestors=[],this._objectSpringBonesMap=new Map,this._isSortedJointsDirty=!1,this._relevantChildrenUpdated=this._relevantChildrenUpdated.bind(this)}get joints(){return this._joints}get springBones(){return console.warn("VRMSpringBoneManager: springBones is deprecated. use joints instead."),this._joints}get colliderGroups(){let t=new Set;return this._joints.forEach(e=>{e.colliderGroups.forEach(o=>{t.add(o)})}),Array.from(t)}get colliders(){let t=new Set;return this.colliderGroups.forEach(e=>{e.colliders.forEach(o=>{t.add(o)})}),Array.from(t)}addJoint(t){this._joints.add(t);let e=this._objectSpringBonesMap.get(t.bone);e==null&&(e=new Set,this._objectSpringBonesMap.set(t.bone,e)),e.add(t),this._isSortedJointsDirty=!0}addSpringBone(t){console.warn("VRMSpringBoneManager: addSpringBone() is deprecated. use addJoint() instead."),this.addJoint(t)}deleteJoint(t){this._joints.delete(t),this._objectSpringBonesMap.get(t.bone).delete(t),this._isSortedJointsDirty=!0}deleteSpringBone(t){console.warn("VRMSpringBoneManager: deleteSpringBone() is deprecated. use deleteJoint() instead."),this.deleteJoint(t)}setInitState(){this._sortJoints();for(let t=0;t<this._sortedJoints.length;t++){let e=this._sortedJoints[t];e.bone.updateMatrix(),e.bone.updateWorldMatrix(!1,!1),e.setInitState()}}reset(){this._sortJoints();for(let t=0;t<this._sortedJoints.length;t++){let e=this._sortedJoints[t];e.bone.updateMatrix(),e.bone.updateWorldMatrix(!1,!1),e.reset()}}update(t){this._sortJoints();for(let e=0;e<this._ancestors.length;e++)this._ancestors[e].updateWorldMatrix(e===0,!1);for(let e=0;e<this._sortedJoints.length;e++){let o=this._sortedJoints[e];o.bone.updateMatrix(),o.bone.updateWorldMatrix(!1,!1),o.update(t),Tr(o.bone,this._relevantChildrenUpdated)}}_sortJoints(){if(!this._isSortedJointsDirty)return;let t=[],e=new Set,o=new Set,r=new Set;for(let n of this._joints)this._insertJointSort(n,e,o,t,r);this._sortedJoints=t;let i=Sd(r);this._ancestors=[],i&&(this._ancestors.push(i),Tr(i,n=>{var s,l;return((l=(s=this._objectSpringBonesMap.get(n))==null?void 0:s.size)!=null?l:0)>0?!0:(this._ancestors.push(n),!1)})),this._isSortedJointsDirty=!1}_insertJointSort(t,e,o,r,i){if(o.has(t))return;if(e.has(t)){this._hasWarnedCircularDependency||(console.warn("VRMSpringBoneManager: Circular dependency detected"),this._hasWarnedCircularDependency=!0);return}e.add(t);let n=t.dependencies;for(let s of n){let l=!1,a=null;Ad(s,c=>{let d=this._objectSpringBonesMap.get(c);if(d)for(let u of d)l=!0,this._insertJointSort(u,e,o,r,i);else l||(a=c)}),a&&i.add(a)}r.push(t),o.add(t)}_relevantChildrenUpdated(t){var e,o;return((o=(e=this._objectSpringBonesMap.get(t))==null?void 0:e.size)!=null?o:0)>0?!0:(t.updateWorldMatrix(!1,!1),!1)}},Kn="VRMC_springBone_extended_collider",Ld=new Set(["1.0","1.0-beta"]),Rd=new Set(["1.0"]),Ps=class yo{get name(){return yo.EXTENSION_NAME}constructor(e,o){var r;this.parser=e,this.jointHelperRoot=o?.jointHelperRoot,this.colliderHelperRoot=o?.colliderHelperRoot,this.useExtendedColliders=(r=o?.useExtendedColliders)!=null?r:!0}afterRoot(e){return ei(this,null,function*(){e.userData.vrmSpringBoneManager=yield this._import(e)})}_import(e){return ei(this,null,function*(){let o=yield this._v1Import(e);if(o!=null)return o;let r=yield this._v0Import(e);return r??null})}_v1Import(e){return ei(this,null,function*(){var o,r,i,n,s;let l=e.parser.json;if(((o=l.extensionsUsed)==null?void 0:o.indexOf(yo.EXTENSION_NAME))===-1)return null;let a=new Zn,c=yield e.parser.getDependencies("node"),d=(r=l.extensions)==null?void 0:r[yo.EXTENSION_NAME];if(!d)return null;let u=d.specVersion;if(!Ld.has(u))return console.warn(`VRMSpringBoneLoaderPlugin: Unknown ${yo.EXTENSION_NAME} specVersion "${u}"`),null;let f=(i=d.colliders)==null?void 0:i.map((p,g)=>{var m,x,M,v,b,y,w,S,T,R,P,k,O,L,C;let V=c[p.node];if(V==null)return console.warn(`VRMSpringBoneLoaderPlugin: The collider #${g} attempted to reference a node #${p.node} but not found. Skipping the collider`),null;let _=p.shape,I=(m=p.extensions)==null?void 0:m[Kn];if(this.useExtendedColliders&&I!=null){let U=I.specVersion;if(!Rd.has(U))console.warn(`VRMSpringBoneLoaderPlugin: Unknown ${Kn} specVersion "${U}". Fallbacking to the ${yo.EXTENSION_NAME} definition`);else{let B=I.shape;if(B.sphere)return this._importSphereCollider(V,{offset:new ct.Vector3().fromArray((x=B.sphere.offset)!=null?x:[0,0,0]),radius:(M=B.sphere.radius)!=null?M:0,inside:(v=B.sphere.inside)!=null?v:!1});if(B.capsule)return this._importCapsuleCollider(V,{offset:new ct.Vector3().fromArray((b=B.capsule.offset)!=null?b:[0,0,0]),radius:(y=B.capsule.radius)!=null?y:0,tail:new ct.Vector3().fromArray((w=B.capsule.tail)!=null?w:[0,0,0]),inside:(S=B.capsule.inside)!=null?S:!1});if(B.plane)return this._importPlaneCollider(V,{offset:new ct.Vector3().fromArray((T=B.plane.offset)!=null?T:[0,0,0]),normal:new ct.Vector3().fromArray((R=B.plane.normal)!=null?R:[0,0,1])})}}if(_.sphere)return this._importSphereCollider(V,{offset:new ct.Vector3().fromArray((P=_.sphere.offset)!=null?P:[0,0,0]),radius:(k=_.sphere.radius)!=null?k:0,inside:!1});if(_.capsule)return this._importCapsuleCollider(V,{offset:new ct.Vector3().fromArray((O=_.capsule.offset)!=null?O:[0,0,0]),radius:(L=_.capsule.radius)!=null?L:0,tail:new ct.Vector3().fromArray((C=_.capsule.tail)!=null?C:[0,0,0]),inside:!1});console.warn(`VRMSpringBoneLoaderPlugin: The collider #${g} has no valid shape. Skipping the collider`)}),h=(n=d.colliderGroups)==null?void 0:n.map((p,g)=>{var m;return{colliders:((m=p.colliders)!=null?m:[]).map(x=>{let M=f?.[x];return M??(console.warn(`VRMSpringBoneLoaderPlugin: The collider group #${g} attempted to reference a collider #${x} but not found. Skipping the collider`),null)}).filter(x=>x!=null),name:p.name}});return(s=d.springs)==null||s.forEach((p,g)=>{var m;let x=p.joints,M=(m=p.colliderGroups)==null?void 0:m.map(y=>{let w=h?.[y];return w??(console.warn(`VRMSpringBoneLoaderPlugin: The spring #${g} attempted to reference a collider group #${y} but not found. Skipping the collider group`),null)}).filter(y=>y!=null),v=p.center!=null?c[p.center]:void 0,b;x.forEach(y=>{if(b){let w=b.node,S=c[w],T=y.node,R=c[T],P={hitRadius:b.hitRadius,dragForce:b.dragForce,gravityPower:b.gravityPower,stiffness:b.stiffness,gravityDir:b.gravityDir!=null?new ct.Vector3().fromArray(b.gravityDir):void 0},k=this._importJoint(S,R,P,M);v&&(k.center=v),a.addJoint(k)}b=y})}),a.setInitState(),a})}_v0Import(e){return ei(this,null,function*(){var o,r,i;let n=e.parser.json;if(((o=n.extensionsUsed)==null?void 0:o.indexOf("VRM"))===-1)return null;let s=(r=n.extensions)==null?void 0:r.VRM,l=s?.secondaryAnimation;if(!l)return null;let a=l?.boneGroups;if(!a)return null;let c=new Zn,d=yield e.parser.getDependencies("node"),u=(i=l.colliderGroups)==null?void 0:i.map((f,h)=>{var p;let g=d[f.node];return g==null?(console.warn(`VRMSpringBoneLoaderPlugin: The collider group #${h} attempted to reference a node #${f.node} but not found. Skipping the collider group`),null):{colliders:((p=f.colliders)!=null?p:[]).map((m,x)=>{var M,v,b;let y=new ct.Vector3(0,0,0);return m.offset&&y.set((M=m.offset.x)!=null?M:0,(v=m.offset.y)!=null?v:0,m.offset.z?-m.offset.z:0),this._importSphereCollider(g,{offset:y,radius:(b=m.radius)!=null?b:0,inside:!1})})}});return a?.forEach((f,h)=>{let p=f.bones;p&&p.forEach(g=>{var m,x,M,v;let b=d[g];if(b==null){console.warn(`VRMSpringBoneLoaderPlugin: The spring bone group #${h} attempted to reference a node #${g} but not found. Skipping the node`);return}let y=new ct.Vector3;f.gravityDir?y.set((m=f.gravityDir.x)!=null?m:0,(x=f.gravityDir.y)!=null?x:0,(M=f.gravityDir.z)!=null?M:0):y.set(0,-1,0);let w=f.center!=null?d[f.center]:void 0,S={hitRadius:f.hitRadius,dragForce:f.dragForce,gravityPower:f.gravityPower,stiffness:f.stiffiness,gravityDir:y},T=(v=f.colliderGroups)==null?void 0:v.map(R=>{let P=u?.[R];return P??(console.warn(`VRMSpringBoneLoaderPlugin: The spring #${h} attempted to reference a collider group #${R} but not found. Skipping the collider group`),null)}).filter(R=>R!=null);b.traverse(R=>{var P;let k=(P=R.children[0])!=null?P:null,O=this._importJoint(R,k,S,T);w&&(O.center=w),c.addJoint(O)})})}),e.scene.updateMatrixWorld(),c.setInitState(),c})}_importJoint(e,o,r,i){let n=new Td(e,o,r,i);if(this.jointHelperRoot){let s=new xd(n);this.jointHelperRoot.add(s),s.renderOrder=this.jointHelperRoot.renderOrder}return n}_importSphereCollider(e,o){let r=new Rs(o),i=new mr(r);if(e.add(i),this.colliderHelperRoot){let n=new pr(i);this.colliderHelperRoot.add(n),n.renderOrder=this.colliderHelperRoot.renderOrder}return i}_importCapsuleCollider(e,o){let r=new Ss(o),i=new mr(r);if(e.add(i),this.colliderHelperRoot){let n=new pr(i);this.colliderHelperRoot.add(n),n.renderOrder=this.colliderHelperRoot.renderOrder}return i}_importPlaneCollider(e,o){let r=new Ls(o),i=new mr(r);if(e.add(i),this.colliderHelperRoot){let n=new pr(i);this.colliderHelperRoot.add(n),n.renderOrder=this.colliderHelperRoot.renderOrder}return i}};Ps.EXTENSION_NAME="VRMC_springBone";var Pd=Ps,Es=class{get name(){return"VRMLoaderPlugin"}constructor(t,e){var o,r,i,n,s,l,a,c,d,u;this.parser=t;let f=e?.helperRoot,h=e?.autoUpdateHumanBones;this.expressionPlugin=(o=e?.expressionPlugin)!=null?o:new Xl(t),this.firstPersonPlugin=(r=e?.firstPersonPlugin)!=null?r:new Yl(t),this.humanoidPlugin=(i=e?.humanoidPlugin)!=null?i:new tc(t,{helperRoot:f,autoUpdateHumanBones:h}),this.lookAtPlugin=(n=e?.lookAtPlugin)!=null?n:new gc(t,{helperRoot:f}),this.metaPlugin=(s=e?.metaPlugin)!=null?s:new bc(t),this.mtoonMaterialPlugin=(l=e?.mtoonMaterialPlugin)!=null?l:new Vc(t),this.materialsHDREmissiveMultiplierPlugin=(a=e?.materialsHDREmissiveMultiplierPlugin)!=null?a:new Nc(t),this.materialsV0CompatPlugin=(c=e?.materialsV0CompatPlugin)!=null?c:new Wc(t),this.springBonePlugin=(d=e?.springBonePlugin)!=null?d:new Pd(t,{colliderHelperRoot:f,jointHelperRoot:f}),this.nodeConstraintPlugin=(u=e?.nodeConstraintPlugin)!=null?u:new dd(t,{helperRoot:f})}beforeRoot(){return Ko(this,null,function*(){yield this.materialsV0CompatPlugin.beforeRoot(),yield this.mtoonMaterialPlugin.beforeRoot()})}loadMesh(t){return Ko(this,null,function*(){return yield this.mtoonMaterialPlugin.loadMesh(t)})}getMaterialType(t){let e=this.mtoonMaterialPlugin.getMaterialType(t);return e??null}extendMaterialParams(t,e){return Ko(this,null,function*(){yield this.materialsHDREmissiveMultiplierPlugin.extendMaterialParams(t,e),yield this.mtoonMaterialPlugin.extendMaterialParams(t,e)})}afterRoot(t){return Ko(this,null,function*(){yield this.metaPlugin.afterRoot(t),yield this.humanoidPlugin.afterRoot(t),yield this.expressionPlugin.afterRoot(t),yield this.lookAtPlugin.afterRoot(t),yield this.firstPersonPlugin.afterRoot(t),yield this.springBonePlugin.afterRoot(t),yield this.nodeConstraintPlugin.afterRoot(t),yield this.mtoonMaterialPlugin.afterRoot(t);let e=t.userData.vrmMeta,o=t.userData.vrmHumanoid;if(e&&o){let r=new Mc({scene:t.scene,expressionManager:t.userData.vrmExpressionManager,firstPerson:t.userData.vrmFirstPerson,humanoid:o,lookAt:t.userData.vrmLookAt,meta:e,materials:t.userData.vrmMToonMaterials,springBoneManager:t.userData.vrmSpringBoneManager,nodeConstraintManager:t.userData.vrmNodeConstraintManager});t.userData.vrm=r}})}};function Ed(t){let e=new Set;return t.traverse(o=>{if(!o.isMesh)return;let r=o;e.add(r)}),e}function $n(t,e,o){if(e.size===1){let n=e.values().next().value;if(n.weight===1)return t[n.index]}let r=new Float32Array(t[0].count*3),i=0;if(o)i=1;else for(let n of e)i+=n.weight;for(let n of e){let s=t[n.index],l=n.weight/i;for(let a=0;a<s.count;a++)r[a*3+0]+=s.getX(a)*l,r[a*3+1]+=s.getY(a)*l,r[a*3+2]+=s.getZ(a)*l}return new Cs.BufferAttribute(r,3)}function Cd(t){var e;let o=Ed(t.scene),r=new Map,i=(e=t.expressionManager)==null?void 0:e.expressionMap;if(i!=null)for(let[n,s]of Object.entries(i)){let l=new Set;for(let a of s.binds)if(a instanceof ri){if(a.weight!==0)for(let c of a.primitives){let d=r.get(c);d==null&&(d=new Map,r.set(c,d));let u=d.get(n);u==null&&(u=new Set,d.set(n,u)),u.add(a)}l.add(a)}for(let a of l)s.deleteBind(a)}for(let n of o){let s=r.get(n);if(s==null)continue;let l=n.geometry.morphAttributes;n.geometry.morphAttributes={};let a=n.geometry.clone();n.geometry=a;let c=a.morphTargetsRelative,d=l.position!=null,u=l.normal!=null,f={},h={},p=[];if(d||u){d&&(f.position=[]),u&&(f.normal=[]);let g=0;for(let[m,x]of s)d&&(f.position[g]=$n(l.position,x,c)),u&&(f.normal[g]=$n(l.normal,x,c)),i?.[m].addBind(new ri({index:g,weight:1,primitives:[n]})),h[m]=g,p.push(0),g++}a.morphAttributes=f,n.morphTargetDictionary=h,n.morphTargetInfluences=p}}function si(t,e,o){if(t.getComponent)return t.getComponent(e,o);{let r=t.array[e*t.itemSize+o];return t.normalized&&(r=ks.MathUtils.denormalize(r,t.array)),r}}function Vs(t,e,o,r){t.setComponent?t.setComponent(e,o,r):(t.normalized&&(r=Is.MathUtils.normalize(r,t.array)),t.array[e*t.itemSize+o]=r)}function kd(t){var e;let o=Id(t),r=new Set;for(let u of o)r.has(u.geometry)&&(u.geometry=Dd(u.geometry)),r.add(u.geometry);let i=new Map;for(let u of r){let f=u.getAttribute("skinIndex"),h=(e=i.get(f))!=null?e:new Map;i.set(f,h);let p=u.getAttribute("skinWeight"),g=Vd(f,p);h.set(p,g)}let n=new Map;for(let u of o){let f=Ud(u,i);n.set(u,f)}let s=[];for(let[u,f]of n){let h=!1;for(let p of s)if(Nd(f,p.boneInverseMap)){h=!0,p.meshes.add(u);for(let[g,m]of f)p.boneInverseMap.set(g,m);break}h||s.push({boneInverseMap:f,meshes:new Set([u])})}let l=new Map,a=new yr,c=new yr,d=new yr;for(let u of s){let{boneInverseMap:f,meshes:h}=u,p=Array.from(f.keys()),g=Array.from(f.values()),m=new bo.Skeleton(p,g),x=c.getOrCreate(m);for(let M of h){let v=M.geometry.getAttribute("skinIndex"),b=a.getOrCreate(v),y=M.skeleton.bones,w=y.map(R=>d.getOrCreate(R)).join(","),S=`${b};${x};${w}`,T=l.get(S);T==null&&(T=v.clone(),Od(T,y,p),l.set(S,T)),M.geometry.setAttribute("skinIndex",T)}for(let M of h)M.bind(m,new bo.Matrix4)}}function Id(t){let e=new Set;return t.traverse(o=>{if(!o.isSkinnedMesh)return;let r=o;e.add(r)}),e}function Vd(t,e){let o=new Set;for(let r=0;r<t.count;r++)for(let i=0;i<t.itemSize;i++){let n=si(t,r,i);si(e,r,i)!==0&&o.add(n)}return o}function Ud(t,e){let o=new Map,r=t.skeleton,i=t.geometry,n=i.getAttribute("skinIndex"),s=i.getAttribute("skinWeight"),l=e.get(n),a=l?.get(s);if(!a)throw new Error("Unreachable. attributeUsedIndexSetMap does not know the skin index attribute or the skin weight attribute.");for(let c of a)o.set(r.bones[c],r.boneInverses[c]);return o}function Nd(t,e){for(let[o,r]of t.entries()){let i=e.get(o);if(i!=null&&!Bd(r,i))return!1}return!0}function Od(t,e,o){let r=new Map;for(let n of e)r.set(n,r.size);let i=new Map;for(let[n,s]of o.entries()){let l=r.get(s);i.set(l,n)}for(let n=0;n<t.count;n++)for(let s=0;s<t.itemSize;s++){let l=si(t,n,s),a=i.get(l);Vs(t,n,s,a)}t.needsUpdate=!0}function Bd(t,e,o){if(o=o||1e-4,t.elements.length!=e.elements.length)return!1;for(let r=0,i=t.elements.length;r<i;r++)if(Math.abs(t.elements[r]-e.elements[r])>o)return!1;return!0}var yr=class{constructor(){this._objectIndexMap=new Map,this._index=0}get(t){return this._objectIndexMap.get(t)}getOrCreate(t){let e=this._objectIndexMap.get(t);return e==null&&(e=this._index,this._objectIndexMap.set(t,e),this._index++),e}};function Dd(t){var e,o,r,i;let n=new bo.BufferGeometry;n.name=t.name,n.setIndex(t.index);for(let[s,l]of Object.entries(t.attributes))n.setAttribute(s,l);for(let[s,l]of Object.entries(t.morphAttributes)){let a=s;n.morphAttributes[a]=l.concat()}n.morphTargetsRelative=t.morphTargetsRelative,n.groups=[];for(let s of t.groups)n.addGroup(s.start,s.count,s.materialIndex);return n.boundingSphere=(o=(e=t.boundingSphere)==null?void 0:e.clone())!=null?o:null,n.boundingBox=(i=(r=t.boundingBox)==null?void 0:r.clone())!=null?i:null,n.drawRange.start=t.drawRange.start,n.drawRange.count=t.drawRange.count,n.userData=t.userData,n}function Jn(t){if(Object.values(t).forEach(e=>{e!=null&&e.isTexture&&e.dispose()}),t.isShaderMaterial){let e=t.uniforms;e&&Object.values(e).forEach(o=>{let r=o.value;r!=null&&r.isTexture&&r.dispose()})}t.dispose()}function Fd(t){let e=t.geometry;e&&e.dispose();let o=t.skeleton;o&&o.dispose();let r=t.material;r&&(Array.isArray(r)?r.forEach(i=>Jn(i)):r&&Jn(r))}function zd(t){t.traverse(Fd)}function Hd(t,e){var o,r;console.warn("VRMUtils.removeUnnecessaryJoints: removeUnnecessaryJoints is deprecated. Use combineSkeletons instead. combineSkeletons contributes more to the performance improvement. This function will be removed in the next major version.");let i=(o=e?.experimentalSameBoneCounts)!=null?o:!1,n=[];t.traverse(a=>{a.type==="SkinnedMesh"&&n.push(a)});let s=new Map,l=0;for(let a of n){let c=a.geometry.getAttribute("skinIndex");if(s.has(c))continue;let d=new Map,u=new Map;for(let f=0;f<c.count;f++)for(let h=0;h<c.itemSize;h++){let p=si(c,f,h),g=d.get(p);g==null&&(g=d.size,d.set(p,g),u.set(g,p)),Vs(c,f,h,g)}c.needsUpdate=!0,s.set(c,u),l=Math.max(l,d.size)}for(let a of n){let c=a.geometry.getAttribute("skinIndex"),d=s.get(c),u=[],f=[],h=i?l:d.size;for(let g=0;g<h;g++){let m=(r=d.get(g))!=null?r:0;u.push(a.skeleton.bones[m]),f.push(a.skeleton.boneInverses[m])}let p=new ui.Skeleton(u,f);a.bind(p,new ui.Matrix4)}}function Wd(t,e){let o=t.position.count,r=new Array(o),i=0,n=e.array;for(let s=0;s<n.length;s++){let l=n[s];r[l]||(r[l]=!0,i++)}return{isVertexUsed:r,vertexCount:o,verticesUsed:i}}function jd(t){let e=[],o=[],r=0;for(let i=0;i<t.length;i++)if(t[i]){let n=r++;e[i]=n,o[n]=i}return{originalIndexNewIndexMap:e,newIndexOriginalIndexMap:o}}function Gd(t,e){var o,r,i,n;e.name=t.name,e.morphTargetsRelative=t.morphTargetsRelative,t.groups.forEach(s=>{e.addGroup(s.start,s.count,s.materialIndex)}),e.boundingBox=(r=(o=t.boundingBox)==null?void 0:o.clone())!=null?r:null,e.boundingSphere=(n=(i=t.boundingSphere)==null?void 0:i.clone())!=null?n:null,e.setDrawRange(t.drawRange.start,t.drawRange.count),e.userData=t.userData}function Xd(t,e,o){let r=e.array,i=new r.constructor(r.length);for(let n=0;n<r.length;n++){let s=r[n];i[n]=o[s]}t.setIndex(new kr(i,e.itemSize,e.normalized))}function ai(t,e,o){let r=t.constructor,i=new r(e.length*o),n=!0;for(let s=0;s<e.length;s++){let l=e[s]*o,a=s*o;for(let c=0;c<o;c++){let d=t[l+c];i[a+c]=d,n=n&&d===0}}return[i,n]}function qd(t){var e;let o=new Map,r=[];for(let[i,n]of Object.entries(t))if(n.isInterleavedBufferAttribute){let s=n,l=s.data,a=(e=o.get(l))!=null?e:[];o.set(l,a),a.push([i,s])}else{let s=n;r.push([i,s])}return[o,r]}function Yd(t,e,o){let[r,i]=qd(e);for(let[n,s]of r){let l=n.array,{stride:a}=n,[c,d]=ai(l,o,a),u=new jt.InterleavedBuffer(c,a);u.setUsage(n.usage);for(let[f,h]of s){let{itemSize:p,offset:g,normalized:m}=h,x=new jt.InterleavedBufferAttribute(u,p,g,m);t.setAttribute(f,x)}}for(let[n,s]of i){let l=s.array,{itemSize:a,normalized:c}=s,[d,u]=ai(l,o,a);t.setAttribute(n,new kr(d,a,c))}}function Qd(t){var e;let o=new Map,r=[];for(let[i,n]of Object.entries(t)){let s=i;for(let l=0;l<n.length;l++){let a=n[l];if(a.isInterleavedBufferAttribute){let c=a,d=c.data,u=(e=o.get(d))!=null?e:[];o.set(d,u),u.push([s,l,c])}else{let c=a;r.push([s,l,c])}}}return[o,r]}function Zd(t,e,o){var r,i;let n=!0,[s,l]=Qd(e),a={};for(let[c,d]of s){let u=c.array,{stride:f}=c,[h,p]=ai(u,o,f);n=n&&p;let g=new jt.InterleavedBuffer(h,f);g.setUsage(c.usage);for(let[m,x,M]of d){let{itemSize:v,offset:b,normalized:y}=M,w=new jt.InterleavedBufferAttribute(g,v,b,y);(r=a[m])!=null||(a[m]=[]),a[m][x]=w}}for(let[c,d,u]of l){let f=u,h=f.array,{itemSize:p,normalized:g}=f,[m,x]=ai(h,o,p);n=n&&x,(i=a[c])!=null||(a[c]=[]),a[c][d]=new kr(m,p,g)}t.morphAttributes=n?{}:a}function Kd(t){let e=new Map;t.traverse(o=>{if(!o.isMesh)return;let r=o,i=r.geometry,n=i.index;if(n==null)return;let s=e.get(i);if(s!=null){r.geometry=s;return}let{isVertexUsed:l,vertexCount:a,verticesUsed:c}=Wd(i.attributes,n);if(c===a)return;let{originalIndexNewIndexMap:d,newIndexOriginalIndexMap:u}=jd(l),f=new jt.BufferGeometry;Gd(i,f),e.set(i,f),Xd(f,n,d),Yd(f,i.attributes,u),Zd(f,i.morphAttributes,u),r.geometry=f}),Array.from(e.keys()).forEach(o=>{o.dispose()})}function $d(t){var e;((e=t.meta)==null?void 0:e.metaVersion)==="0"&&(t.scene.rotation.y=Math.PI)}var mo=class{constructor(){}};mo.combineMorphs=Cd,mo.combineSkeletons=kd,mo.deepDispose=zd,mo.removeUnnecessaryJoints=Hd,mo.removeUnnecessaryVertices=Kd,mo.rotateVRM0=$d;var Jd={wool:[.16,.078,.13],twill:[.07,.048,.085],cotton:[.09,.036,.075],jersey:[.085,.032,.075],satin:[.19,.018,.14],mesh:[.055,.022,.056],leather:[.012,.033,.095]};function eu(t){if(!t)return"";let e=t==="elbow",o=t==="hip";return`{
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
 }`}function Ye(t,e="cotton",o="0.",r=""){let i={satin:.32,jersey:.065,wool:.024,mesh:.042,twill:.036,cotton:.026,leather:0}[e],[n,s,l]=Jd[e],a=`varying vec3 fibreRest;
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
  ${eu(r)}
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
  #include <opaque_fragment>`)}function Us(t,e){Object.assign(t.uniforms,e),Ye(t,"jersey"),t.fragmentShader=`uniform int innerFabric,laceStyle; uniform sampler2D printMap,laceMap; uniform vec4 liningTone; uniform bool hasPrint;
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
  #include <opaque_fragment>`)}import*as fi from"../island/three.module.min.js";var Ho=[["\u7D20\u8272","M4 19L19 4L20 5L5 20Z"],["\u661F\u661F","M12 1L15 8L23 9L17 14L19 22L12 18L5 22L7 14L1 9L9 8Z"],["\u7231\u5FC3","M12 22C-9 8 7 -3 12 7C17 -3 33 8 12 22Z"],["\u6708\u7259","M18 3A10 10 0 1 0 21 17A9 9 0 0 1 18 3Z"],["\u661F\u8292","M10 2Q11 12 19 13Q11 14 10 23Q9 14 1 13Q9 12 10 2M19 1L20 5L24 6L20 7L19 11L18 7L14 6L18 5Z"],["\u6CE2\u70B9","M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0"],["\u8774\u8776\u7ED3","M11 10Q0 0 2 12Q1 20 10 14L5 21L9 20L12 14L15 20L19 21L14 14Q23 20 22 12Q24 0 13 10Z"],["\u5C0F\u82B1","M9 7C8 0 16 0 15 7C22 2 25 11 18 12C25 16 18 23 15 17C16 24 8 24 9 17C4 23 -1 16 6 12C-1 11 2 2 9 7Z M14 12a2 2 0 1 1-4 0a2 2 0 1 1 4 0"],["\u8774\u8776","M12 11C0 -6 -2 10 6 13C-2 20 10 24 12 15C14 24 26 20 18 13C26 10 24 -6 12 11Z"],["\u83F1\u683C","M12 0L22 12L12 24L2 12Z M12 5L6 12L12 19L18 12Z"],["\u6A31\u6843","M6 14Q7 8 13 2Q14 9 18 15L16 15Q13 10 12 6Q9 9 8 14Z M13 3Q21 1 22 8Q16 8 13 3M11 16a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0M22 18a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0"],["\u732B\u722A","M7 14Q12 5 17 14Q24 23 12 20Q0 23 7 14M6 10a2 3 0 1 1-4 0a2 3 0 1 1 4 0M11 6a2 3 0 1 1-4 0a2 3 0 1 1 4 0M17 6a2 3 0 1 1-4 0a2 3 0 1 1 4 0M22 10a2 3 0 1 1-4 0a2 3 0 1 1 4 0"]],Ir=new Map;function Ns(t){if(!t)return null;if(Ir.has(t))return Ir.get(t);let e=document.createElement("canvas");e.width=e.height=640;let o=e.getContext("2d");o.fillStyle="white";let r=Ho.map(([,l])=>new Path2D(l));function i(l,a,c,d=0,u=t,f=1){for(let h of[-160,0,160])for(let p of[-160,0,160]){let g=l+h,m=a+p;g<-c||m<-c||g>160+c||m>160+c||(o.setTransform(4,0,0,4,g*4,m*4),o.rotate(d),o.scale(c/24,c/24),o.translate(-12,-12),o.globalAlpha=f,o.fill(r[u],"evenodd"))}}let n=[[12,18,24,-.32],[62,8,15,.17],[110,22,19,.4],[145,46,13,-.24],[39,57,17,.29],[83,48,25,-.18],[118,81,16,-.41],[5,88,22,.27],[61,99,15,-.23],[32,128,21,-.12],[91,139,23,.38],[139,124,18,-.32]];if(t===5||t===9)for(let l=0;l<8;l++)for(let a=0;a<4;a++){let c=40*a+20*(l%2),d=l*20;t===5?(i(c,d,[26,14,20,9][(l+a)%4]),i(c+19,d+4,7,0,5,.73)):(i(c,d,l%2?21:31),l%2===0&&i(c,d,11,0,9,.65),i(c+20,d,8,0,4,.8))}else if(t===11)for(let l=0;l<2;l++)for(let a=0;a<8;a++){let c=a*Math.PI/4;i(39+l*80+20*Math.sin(c)+7*(-1)**a,20*a+l*9,14+4*Math.cos(c),-.65*Math.cos(c)+.16*(-1)**a)}else n.forEach(([l,a,c,d],u)=>{let f=u%2?1:-1;i(l,a,c,d),t===1||t===4||t===3?(i(l+16,a+11,11,-d,t===1?4:1,.9),i(l+21,a-6,6,d,5,.8),i(l-14,a+15,8,d,t===4?5:1,.72),u%3===0&&i(l+5,a-18,9,.2,4)):t===2?(i(l-16*f,a+12,u%3?10:13,-d,u%3?2:4,.76),i(l+14,a-10,7,0,4)):t===7||t===8?(i(l+14*f,a+12,12,-d,7,.85),i(l+18*f,a-3,8,.3,7,.66),u%2&&i(l-11,a-12,8,0,5)):t===6?(i(l+18,a+6,8,-d,2,.85),i(l+12,a+14,5,0,5)):t===10&&(i(l-16,a+9,10,d,7,.87),i(l+14,a-8,8,0,5,.73))});let s=new fi.CanvasTexture(e);return s.wrapS=s.wrapT=fi.RepeatWrapping,s.anisotropy=4,Ir.set(t,s),s}import*as hi from"../island/three.module.min.js";function vo(){let t=document.createElement("canvas");t.width=t.height=1024;let e=t.getContext("2d");e.lineJoin=e.lineCap="round",e.scale(1024/104,1024/104);function o(l,a,c=1,d=0){let u=new Path2D(l);d&&(e.fillStyle="rgba(255,255,255,"+d+")",e.fill(u)),e.lineWidth=a,e.strokeStyle="rgba(255,255,255,"+c+")",e.stroke(u)}function r(l,a,c,d,u){e.save(),e.translate(l,a),e.rotate(c),e.scale(d,d),u(),e.restore()}function i(){o("M0 0Q-10 -12 2 -23Q11 -6 0 0Z",1.05,.98,.46),o("M0 0Q-1 -10 2 -23",.65);for(let l=1;l<14;l++){let a=-l*1.26,c=4.3*Math.sin(l*.21),d=l*l*.008;o(`M${d-c} ${a-3}l${c} 3l${c} -3`,.55,.86)}}function n(){for(let l=0;l<6;l++)r(0,0,l*1.047,1+.12*Math.sin(l*5),()=>{o("M0 -2C-2 -6 -14 -12 -8 -18Q-6 -23 -2 -20Q3 -25 6 -19C14 -17 6 -8 0 -2Z",1.28,1,.31),o("M-6 -16Q-6 -20 -2 -17Q2 -21 5 -17L6 -14",.82,.95);for(let a=-4;a<=4;a++)o(`M0 -3Q${a*.72} -7 ${a*1.4} ${-16+Math.abs(a)*.78}`,.54,.84)});o("M4 0a4 4 0 1 1-8 0a4 4 0 1 1 8 0",1.5,1,.91);for(let l=0;l<9;l++)r(0,0,l*.698,1,()=>o("M0 -5v-1",1.35))}for(let l of[-104,0,104])for(let a of[-104,0,104])r(l,a,0,1,()=>{o("M0 60C30 65 57 46 42 20C32 2 9 13 19 26C24 32 33 24 27 21M42 20C59 53 74 -3 104 5M0 5C9 7 14 17 14 32C14 75 72 51 64 89L61 104M61 0L60 12C59 47 75 56 104 60",1.42),o("M0 63Q40 69 47 34Q49 11 33 7M65 88C83 64 106 92 89 95C80 97 79 87 85 88",.83);for(let c=0;c<10;c++)o(`M${c*3+1} ${65-c*c*.085}l.3 .1`,1.29);r(40,46,.47,.92,i),r(17,57,-.95,.9,i),r(63,74,-.46,.87,i),r(67,79,1.05,1.05,i),r(60,24,-2.88,.81,i),r(26,85,2.06,1.2,i),r(19,78,-1.72,.94,i),r(88,20,-2.11,.75,i),r(28,78,.37,1.06,n),r(80,32,-.42,.84,n),r(27,39,.21,.42,n)});let s=new hi.CanvasTexture(t);return s.wrapS=s.wrapT=hi.RepeatWrapping,s.anisotropy=4,s}import*as He from"../island/three.module.min.js";function Os(t,{patch:e,discarded:o,repairs:r}){let i=[];if(t.scene.traverse(s=>{if(!s.isSkinnedMesh)return;let l=[15593,8293].indexOf(s.geometry.attributes.position.count);if(l===-1)return;let a=new Set(o[l]),c=s.geometry.index.array,d=[];for(let u=0;u<c.length;u+=3)a.has(u/3)||d.push(c[u],c[u+1],c[u+2]);d.push(...r[l]),s.geometry.setIndex(d),i[l]=s.geometry.attributes}),!i[0]||!i[1])throw Error("Unexpected avatar topology");let n=i[0].position.count;for(let[s,l,a,c,d,u,f]of e){let{position:h,normal:p}=i[+(s>=n)],g=s>=n?s-n:s;h.setXYZ(g,l/1e6,a/1e6,c/1e6),p.setXYZ(g,d/1e4,u/1e4,f/1e4)}}function Bs(t,e,o,r,i,n,s){let l=t[0].geometry.attributes.position.count,a=t.map(u=>u.geometry.attributes),c={value:vo()},d=e.map(({style:u,p:f,bind:h,edges:p,indices:g,outer:m,rings:x,turn:M,uv:v,duplicates:b})=>{let y=new He.BufferGeometry,w=_=>_.concat(b.map(I=>_[I])),S=new He.Float32BufferAttribute(w(f).flat(),3);y.setAttribute("uv",new He.Float32BufferAttribute(v.flat(),2)),h=w(h);for(let _=0;_<S.array.length;_++)S.array[_]/=1e6;y.setAttribute("cosmeticRest",S);let T=S.clone();y.setAttribute("position",T),y.setAttribute("innerEdge",new He.Float32BufferAttribute(w(p).flat(),4)),y.setIndex(g);let R=new He.BufferGeometry;R.setAttribute("position",T),R.setIndex(g.map(_=>_<f.length?_:b[_-f.length])),r(h,t,y);let P=u<3,k=new He.MeshStandardMaterial({roughness:u===1||u===5?.82:.64,side:He.DoubleSide}),O={innerFabric:{value:0},laceStyle:{value:0},printMap:{value:null},hasPrint:{value:!1}};k.customProgramCacheKey=()=>"inner"+u,k.onBeforeCompile=_=>{Object.assign(_.uniforms,{tone:P?o.top:o.bottom,laceMap:c,liningTone:o.skin});let I=`varying vec4 border; varying vec3 makeupPos;
`;_.vertexShader=I+`attribute vec4 innerEdge; attribute vec3 cosmeticRest;
`+_.vertexShader.replace("#include <begin_vertex>",`
    #include <begin_vertex>
    border=innerEdge*.1;
    makeupPos=cosmeticRest;
   `),_.fragmentShader=I+`uniform vec4 tone;
`+_.fragmentShader.replace("#include <color_fragment>",`
    #include <color_fragment>
    bool upper=${P};
    float seam=min(border.x,max(border.y,min(border.z,border.w)));
    seam=max(0.,seam);
    vec2 p=vec2(abs(makeupPos.x),makeupPos.y);
    vec3 fabric=tone.a>.5?tone.rgb:vec3(.126,.091,.163);
    vec3 trim=dot(fabric,vec3(.3,.6,.1))>.55?vec3(.24,.1,.19):vec3(.97,.81,.73);
    float elastic=${[0,7,7,10,24,6,9,16,23,5,6,4][u+3]}.;
    float hem=${P?"border.x":"border.y"};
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
   `),Us(_,O)};let L=new He.SkinnedMesh(y,k);if(L.renderOrder=9,Object.assign(k,{stencilWrite:!0,stencilFunc:He.EqualStencilFunc,stencilRef:0}),L.name="Inner "+u,L.frustumCulled=!1,L.visible=!1,L.bind(t[0].skeleton,t[0].bindMatrix),L.normalizeSkinWeights(),!P||u<=-2)for(let _=0;_<T.count;_++){let[I,U,B,W,F]=h[_],q=W===1?I:F===1?U:W+F===0?B:-1;q<0||T.copyAt(_,a[+(q>=l)].cosmeticRest,q>=l?q-l:q)}i(L),T.copyArray(S.array);let C=n(L,!1);t[0].parent.add(L);function V(_){let I=new He.Vector3,U=new He.Vector3;y.attributes.normal||y.setAttribute("normal",new He.BufferAttribute(new Float32Array(T.count*3),3));let B=y.attributes.normal;if(C(_),P){let W=Math.max(0,_.chest);for(let F=0;F<f.length;F++){if(F>=x&&(F<m||M[F-m]>=x))continue;let q=S.getX(F),D=S.getZ(F),z=S.getY(F);if(D<.052)continue;let Q=Math.exp(-((q/.052)**2)-((z-1.236)/.056)**2),ie=.0018*Math.exp(-(((z-1.154)/.028)**2)-(q/.058)**2);T.setZ(F,T.getZ(F)+ie-W*.008*Q*He.MathUtils.smoothstep(z,1.181,1.223))}R.setAttribute("normal",B),R.computeVertexNormals()}for(let W=0;W<f.length;W++){if(W<x||W>=m&&M[W-m]<x)continue;let F=h[W];T.setXYZ(W,S.getX(W),S.getY(W),S.getZ(W)),I.set(0,0,0);for(let q=0;q<3;q++){let D=q<2?F[q+3]:1-F[3]-F[4];if(!D)continue;let z=F[q],Q=a[+(z>=l)],ie=z>=l?z-l:z;I.addScaledVector(U.fromBufferAttribute(Q.normal,ie),D);for(let Z=0;Z<3;Z++)T.array[W*3+Z]+=D*(Q.position.array[ie*3+Z]-Q.cosmeticRest.array[ie*3+Z])}if(I.normalize(),u===4&&S.getZ(W)>.055){let q=Math.exp(-((S.getX(W)/.029)**2)-((S.getY(W)-1.054)/.025)**2);I.lerp(U.set(S.getX(W)*3,-.04,1),q).normalize(),T.setZ(W,T.getZ(W)+.005*q)}B.setXYZ(W,I.x,I.y,I.z)}b.forEach((W,F)=>{T.copyAt(f.length+F,T,W),B.copyAt(f.length+F,B,W)}),T.needsUpdate=B.needsUpdate=!0}return{mesh:L,style:u,upper:P,fit:V,finish:O}});return{meshes:d.map(u=>u.mesh),fit(u){for(let f of d)f.fit(u)},show(u){for(let{mesh:f,style:h,upper:p,finish:g}of d){let m=p?u.topShape:u.bottomShape,x=p?[-1,0,1,2,-2,-3,-2,0,2]:[6,3,4,5,7,8,8,7,4];f.visible=h===x[m],f.visible&&(g.innerFabric.value=p?u.topFabric:u.bottomFabric,g.laceStyle.value=Math.max(0,m-5),g.printMap.value=Ns(p?u.topPrint:u.bottomPrint),g.hasPrint.value=!!g.printMap.value,g.hasPrint.value&&s.add(g.printMap.value))}}}}import*as de from"../island/three.module.min.js";var Ds=["pixie","pony","twins","braid","hime","buns","wolf","plaits","lob"],Fs=["\u539F\u751F\u957F\u53D1","\u5FAE\u5377\u77ED\u53D1","\u4FA7\u5206\u76D8\u53D1","\u7CBE\u7075\u77ED\u53D1","\u6D41\u5149\u9AD8\u9A6C\u5C3E","\u87BA\u65CB\u53CC\u5C3E","\u4FA7\u7F16\u957F\u8FAB","\u9F50\u5218\u6D77\u59EC\u53D1","\u53CC\u4E38\u5B50",null,"\u5C42\u6B21\u72FC\u5C3E","\u53CC\u9EBB\u82B1\u8FAB","\u4E0D\u5BF9\u79F0\u957F\u6CE2\u6CE2"];function pi(t,e=Float32Array){let o=atob(t),r=new Uint8Array(o.length);for(let i=0;i<o.length;i++)r[i]=o.charCodeAt(i);return new e(r.buffer)}async function zs(t,e=import.meta.url){let o;t.scene.traverse(L=>{L.material?.name==="tripo_mat_01a2bc52.001"&&(o=L)});let r=o.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("head")),i=o.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("neck")),{skinIndex:n,skinWeight:s}=o.geometry.attributes,l=await fetch(new URL("fringe.json",e)).then(L=>L.json()),a=await Promise.all(["bob","bun",...Ds].map(async L=>{let C=await fetch(new URL(L+".json",e)).then(G=>G.json()),V=Ds.includes(L);V&&(C.position=pi(C.position),C.index=new de.BufferAttribute(pi(C.index,Uint16Array),1));let _=new de.BufferGeometry,I=new de.Float32BufferAttribute(C.position,3);if(_.setAttribute("position",I),V||_.scale(1e-5,1e-5,1e-5),L==="bob"){_.scale(.88,.79,.78),_.translate(0,.315,-.008);for(let G=0;G<I.count;G++){let J=I.getZ(G),N=I.getX(G);I.setZ(G,J-.024*de.MathUtils.smoothstep(J,.018,.065)*(1-de.MathUtils.smoothstep(Math.abs(N),.04,.069)))}}_.setIndex(C.index),L==="bun"&&ou(_),V?_.setAttribute("normal",new de.BufferAttribute(pi(C.normal),3)):_.computeVertexNormals();let U=[],B=[],W=[],F=_.attributes.normal;for(let G=0;G<I.count;G++){let J=I.getY(G),N=I.getX(G),j=I.getZ(G);if(V){let oe=.91*(1-de.MathUtils.smoothstep(J,1.285,1.485));U.push(r,i>=0?i:r,0,0),B.push(1-oe,oe,0,0);continue}let te=.48*(1-de.MathUtils.smoothstep(J,1.405,1.512)),E=new Map([[r,1-te]]);for(let oe=0;oe<4;oe++){let re=C.near[G*4+oe];for(let ge=0;ge<4;ge++){let K=n.getComponent(re,ge);E.set(K,(E.get(K)||0)+te*.25*s.getComponent(re,ge))}}let A=[...E].sort((oe,re)=>re[1]-oe[1]).slice(0,4),H=A.reduce((oe,re)=>oe+re[1],0);for(let oe=0;oe<4;oe++)U.push(A[oe]?.[0]??r),B.push((A[oe]?.[1]||0)/H);let X=(N*F.getX(G)+(j+.015)*F.getZ(G))/.1,$=Math.exp(-Math.pow((J-1.575+.007*Math.sin(N*77))/.016,2)),ee=Math.exp(-Math.pow((J-1.673+.008*Math.sin(N*70))/.01,2)),xe=Math.sin((J-.45*j)*1230+Math.cos(N*90))*.044;W.push(de.MathUtils.clamp(.36+.3*X+.29*$+.25*ee+.14*F.getY(G)+xe,0,1),.5)}_.setAttribute("skinIndex",new de.Uint16BufferAttribute(U,4)),_.setAttribute("skinWeight",new de.Float32BufferAttribute(B,4)),_.setAttribute("uv",new de.Float32BufferAttribute(V?pi(C.uv):W,2));let q=document.createElement("canvas");q.width=256,q.height=2;let D=q.getContext("2d"),z=D.createLinearGradient(0,0,256,0);for(let[G,J]of[[0,"#8e535c"],[.35,"#cd8a88"],[.65,"#f6bfb2"],[1,"#fff0e5"]])z.addColorStop(G,J);D.fillStyle=z,D.fillRect(0,0,256,2);let Q=new de.CanvasTexture(q);Q.colorSpace=de.SRGBColorSpace;let ie=o.material.clone();if(ie.map=Q,ie.shadeMultiplyTexture=Q,ie.side=de.DoubleSide,ie.transparent=!1,ie.depthWrite=!0,L==="bun"&&iu(ie),L==="lob"){let G=ie.onBeforeCompile.bind(ie),J=ie.customProgramCacheKey();ie.customProgramCacheKey=()=>J+"lobLining",ie.onBeforeCompile=(N,j)=>{G(N,j);let te="material.diffuseColor = diffuseColor.rgb;";N.fragmentShader=N.fragmentShader.replace(te,`
     float lining=(1.-smoothstep(.12,.36,(diffuseColor.r-diffuseColor.g)/max(.01,diffuseColor.r)))
                  *(1.-smoothstep(.4,.7,diffuseColor.r));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.185,.19)*(.58+diffuseColor.r),lining);
     ${te}`)}}let Z=new de.SkinnedMesh(_,ie);if(Z.position.copy(o.position),Z.quaternion.copy(o.quaternion),Z.scale.copy(o.scale),Z.bind(o.skeleton,o.bindMatrix),Z.frustumCulled=!1,Z.name=L,Z.visible=!1,o.parent.add(Z),V){Q.flipY=!0;let G=async()=>{Z.userData.loadMap=null;try{let J=await fetch(new URL(L+"-map.json",e)).then(j=>j.json()),N=new Image;N.src=J,await N.decode(),Q.dispose(),Q.image=N,Q.needsUpdate=!0}catch(J){Z.userData.loadMap=G,console.error(L,J)}};return Z.userData.loadMap=G,["braid","lob","buns","twins"].includes(L)?[Z,ru(o,r,L)]:[Z]}return[Z,tu(o,r,L,l)]})),c;t.scene.traverse(L=>{L.material?.name==="tripo_mat_01a2bc4f"&&(c=L)});let d;t.scene.traverse(L=>{L.material?.name==="tripo_mat_01a2bc52"&&(d=L)});let u=[132,155,131,103,57,6,2037,2073,2108,2124,2150,2175,2187,2208,2242,2300,2552,2735,3067,3074,3081,3034,3071,3035,3056,3068,2737,2553,2302,2243,2209,2188,2176,2151,2135,2149,2125,2109,2074,2038,9,58,106],f=new de.BufferGeometry,h=[],p=[],g=[],m=[],x=[],M=d.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("head")),v=new de.Vector3(0,1.444,-.014),b=new de.Vector3;for(let L=0;L<=5;L++)for(let C=0;C<u.length;C++){let V=L/5,_=u.length,I=L*_+C,U=L*_+(C+1)%_;b.fromBufferAttribute(d.geometry.attributes.position,u[C]).lerp(v,V),b.y-=.004*Math.sin(Math.PI*V),h.push(...b.toArray()),x.push(.317,.409),g.push(M,0,0,0),m.push(1,0,0,0),L<5&&p.push(I,I+_,U),L<4&&p.push(U,I+_,U+_)}f.setAttribute("position",new de.Float32BufferAttribute(h,3)),f.setAttribute("uv",new de.Float32BufferAttribute(x,2)),f.setAttribute("skinIndex",new de.Uint16BufferAttribute(g,4)),f.setAttribute("skinWeight",new de.Float32BufferAttribute(m,4)),f.setIndex(p),f.computeVertexNormals();let y=new de.SkinnedMesh(f,d.material.clone());y.material.side=de.DoubleSide,y.material.name=d.material.name,y.frustumCulled=!1,y.bind(d.skeleton,d.bindMatrix),d.parent.add(y);let w=new de.SphereGeometry(1,36,24);w.scale(.034,.056,.036),w.translate(0,1.453,-.027);let S=[],T=[],R=L=>c.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(L)),P=R("neck"),k=R("head");for(let L=0;L<w.attributes.position.count;L++){let C=de.MathUtils.smoothstep(w.attributes.position.getY(L),1.416,1.479);S.push(P,k,0,0),T.push(1-C,C,0,0),w.attributes.uv.setXY(L,.19897,.94409)}w.setAttribute("skinIndex",new de.Uint16BufferAttribute(S,4)),w.setAttribute("skinWeight",new de.Float32BufferAttribute(T,4));let O=new de.SkinnedMesh(w,c.material.clone());return O.bind(c.skeleton,c.bindMatrix),O.frustumCulled=!1,c.parent.add(O),a.splice(8,0,null),[[o],...a]}function tu(t,e,o,r){let i=t.geometry.clone(),{position:n,skinIndex:s,skinWeight:l}=i.attributes,a=o==="bob",c=de.MathUtils.smoothstep,d=a?null:new Set(r);for(let f=0;f<n.count;f++){let h=n.getX(f),p=n.getY(f),g=n.getZ(f),m=1-c(p,1.21,1.52),x=c(g,-.055,.05);if(a){let b=Math.max(0,1.514-p),y=c(b,.09,.315);p+=.65*b*(1-Math.exp(-b/.083))-.023*x*y,h*=1-.29*m;let w=c(b,.036,.21)*x;h+=Math.sign(h)*w*Math.max(0,.078-Math.abs(h)),g*=1-m*(.41+.31*x),g-=.014*x*y}else{let b=c(g,0,.066),y=1-c(p,1.433,1.514),w=c(p,1.57,1.64),S=1-b*(1-y);if(d.has(f))h*=1.09,p+=.32*Math.max(0,1.488-p);else{let R=1-c(p,1.51,1.605),P=b*(1-y)*R;h+=.023*P,p+=.012*b*(1-y),h*=1-.55*S,g=(g+.012)*(1-.69*S)-.012+.006*b,p+=Math.max(0,1.515-p)*.94,p-=w*.016}}n.setXYZ(f,h,p,g);let M=m*(a?.2:.32),v=0;for(let b=1;b<4;b++)l.getComponent(f,b)>l.getComponent(f,v)&&(v=b);s.setXYZW(f,e,s.getComponent(f,v),0,0),l.setXYZW(f,1-M,M,0,0)}let u=new de.SkinnedMesh(i,t.material.clone());return u.bind(t.skeleton,t.bindMatrix),u.frustumCulled=!1,u.name=o,u.visible=!1,t.parent.add(u),u}function ou(t){let e=t.attributes.position,o=t.index.array,r=Array.from({length:e.count},()=>new Set);for(let s=0;s<o.length;s+=3)for(let l=0;l<3;l++){let a=o[s+l],c=o[s+(l+1)%3];r[a].add(c),r[c].add(a)}let i=new de.Vector3,n=new de.Vector3;for(let s of[.45,.38,.33]){let l=e.clone();r.forEach((a,c)=>{if(a.size){i.set(0,0,0);for(let d of a)i.add(n.fromBufferAttribute(l,d));n.fromBufferAttribute(l,c).lerp(i.divideScalar(a.size),s),e.setXYZ(c,n.x,n.y,n.z)}})}}function iu(t){let e=t.onBeforeCompile.bind(t),o=t.customProgramCacheKey();t.customProgramCacheKey=()=>o+"knotFibres",t.onBeforeCompile=(r,i)=>{e(r,i);let n=`varying vec3 fibrePos;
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
   material.diffuseColor = diffuseColor.rgb;`)}}function ru(t,e,o){let r=new de.BufferGeometry,i=[],n=[],s=[],l=[],a=[],c=36,d=128,u=de.MathUtils.smoothstep;for(let x=0;x<=c;x++)for(let M=0;M<=d;M++){let v=M/d,b=x/c,y=(v-.5)*2*Math.PI,w=Math.abs(y),S=Math.exp(-(((w-1.72)/.25)**2)),T=1.561-.024*u(w,.23,.92)-.044*u(w,.79,1.48)+.026*S-.052*u(w,1.72,2.25)+8e-4*Math.sin(17*y)+4e-4*Math.sin(39*y),R=b*Math.acos((T-1.523)/.104),P=Math.sin(R),k=u(b,.94,1),O=o==="twins"?.009*u(1-b,0,.22):o==="lob"?.006*u(1-b,.06,.33)*u(b,.22,.48):0,L=(.08+O-.008*k)*P*Math.sin(y),C=-.015+(.095+O-.009*k)*P*Math.cos(y);i.push(L,1.523+.104*Math.cos(R),C),n.push(v+.067*Math.sin(2.5*b)*Math.sin(y)+(o==="braid"?.085*b:0),1-b),s.push(e,0,0,0),l.push(1,0,0,0);let V=x*(d+1)+M;M<d&&x<c&&a.push(V,V+d+1,V+1,V+1,V+d+1,V+d+2)}r.setAttribute("position",new de.Float32BufferAttribute(i,3)),r.setAttribute("uv",new de.Float32BufferAttribute(n,2)),r.setAttribute("skinIndex",new de.Uint16BufferAttribute(s,4)),r.setAttribute("skinWeight",new de.Float32BufferAttribute(l,4)),r.setIndex(a),r.computeVertexNormals();let f=document.createElement("canvas");f.width=1024,f.height=128;let h=f.getContext("2d");for(let x=0;x<f.width;x++){let M=x*2*Math.PI/f.width,v=8*Math.cos(47*M+Math.sin(15*M))+4*Math.cos(181*M)+5*Math.cos(93*M);h.fillStyle="rgb("+(201+v)+","+(133+v)+","+(135+v)+")",h.fillRect(x,0,1,f.height)}let p=t.material.clone(),g=new de.CanvasTexture(f);g.colorSpace=de.SRGBColorSpace,p.map=g,p.shadeMultiplyTexture=g,p.side=de.DoubleSide,p.transparent=!1,p.depthWrite=!0;let m=new de.SkinnedMesh(r,p);return m.name=o,m.visible=!1,m.frustumCulled=!1,m.bind(t.skeleton,t.bindMatrix),t.parent.add(m),m}import*as $e from"../island/three.module.min.js";var et=()=>new $e.Vector3,no=$e.MathUtils.smoothstep,Hs={original:[1.515,.31,.43],pony:[1.6,.3,1],twins:[1.565,.27,.95],plaits:[1.5,.245,.73],braid:[1.51,.17,.71],lob:[1.51,.21,.76],bob:[1.51,.145,.57],hime:[1.52,.155,.65],wolf:[1.51,.115,.56],pixie:[1.51,.105,.38],bun:[1.51,.13,.39],buns:[1.51,.145,.42]};function Ws(t,e,o){let[r,i,n]=e,s=t.geometry.attributes.position,l=new Float32Array(s.count*4);for(let u=0;u<s.count;u++){let f=s.getX(u),h=s.getY(u),p=s.getZ(u),g=t.name==="pony"?no(-p,.133,.205):t.name==="twins"?no(Math.abs(f),.094,.142):0,m=$e.MathUtils.clamp(($e.MathUtils.lerp(Math.min(r,1.514),r,g)-h)/i,0,1),x=no(Math.abs(f),.015,.106),M=no(p,.008,.065)*(1-x);l.set([m,no(f,-.115,.115),n*(1-.85*M),no(-p,.029,.094)*(1-no(h,1.33,1.46))],u*4)}t.geometry.setAttribute("strand",new $e.BufferAttribute(l,4));let a=t.material,c=a.onBeforeCompile.bind(a),d=a.customProgramCacheKey();a.customProgramCacheKey=()=>d+"guideHair",a.onBeforeCompile=(u,f)=>{c(u,f),Object.assign(u.uniforms,o),u.vertexShader=nu+u.vertexShader.replace("#include <skinning_vertex>",`#include <skinning_vertex>
`+su)},a.needsUpdate=!0}var nu=`
attribute vec4 strand;
uniform vec3 guideMotion[9];
uniform vec3 hairShoulders[2];
uniform float hairScale, braidClearance;
uniform mat4 hairToChest;
vec3 strandOffset(int n,float d){
 vec3 a=guideMotion[n],b=guideMotion[n+1],c=guideMotion[n+2];
 return mix(mix(a*d,mix(a,b,d-1.),step(1.,d)),mix(b,c,d-2.),step(2.,d));
}
`,su=`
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
}`;function js(t,e){let o=t.humanoid.getRawBoneNode("head"),r=t.humanoid.getRawBoneNode("upperChest"),i=["rightUpperArm","leftUpperArm"].map(C=>t.humanoid.getRawBoneNode(C)),n=e[0][0],s=n.skeleton,l=s.boneInverses[s.bones.indexOf(o)],a=Array.from({length:9},et),c={braidClearance:{value:0},hairToChest:{value:new $e.Matrix4},guideMotion:{value:a},hairScale:{value:0},hairShoulders:{value:[et(),et()]}};for(let C of e)if(C){let V=Hs[C[0]===n?"original":C[0].name];Ws(C[0],V,c),C[1]&&["bun","bob"].includes(C[0].name)&&Ws(C[1],V,c)}let d=t.springBoneManager,u=Array.from(d?.joints||[],C=>({j:C,stiff:C.settings.stiffness,drag:C.settings.dragForce})),f=[-1,0,1].map(C=>({side:C,root:et(),previous:et(),down:et(),lastDown:et(),nodes:Array.from({length:4},et),old:Array.from({length:4},et)})),h=new $e.Matrix3,p=new $e.Matrix4,g=new $e.Matrix4,m=new $e.Matrix3,x=et(),M=et(),v=et(),b=et(),y=et(),w=et(),S=et(),T,R,P=-1,k=0,O=!0;function L(C,V,_,I){let U=e[V][0],B=V?U.name:"original",[W,F]=Hs[B],q=O||T!==C||R!==V||!P&&_>0;if(O=!1,T=C,R=V,_!==P){for(let{j:Z,stiff:G,drag:J}of u)Z.settings.stiffness=G*$e.MathUtils.clamp(.66/Math.max(.08,_),.72,5),Z.settings.dragForce=$e.MathUtils.clamp(J+.49*(.66-_),.25,.96);P=_}if((q||!_)&&d?.reset(),c.hairScale.value=_/.66,c.braidClearance.value=B==="plaits"?1:0,!_&&B!=="plaits"||(o.updateWorldMatrix(!0,!1),U.updateWorldMatrix(!0,!1),r.updateWorldMatrix(!0,!1),c.hairToChest.value.copy(r.matrixWorld).invert().multiply(U.matrixWorld),p.multiplyMatrices(o.matrixWorld,l),g.copy(U.matrixWorld).invert(),m.setFromMatrix4(g),i.forEach((Z,G)=>Z.getWorldPosition(c.hairShoulders.value[G]).applyMatrix4(g)),!I&&!q))return;let D=Math.max(1,Math.ceil(I*120)),z=I/D,Q=t.scene.scale.x,ie=Math.exp(-z*(B==="pony"?6:8));w.set(0,-4,C==="run"?-5.5:C==="walk"?-1.65:0).add(S).multiplyScalar(Q);for(let[Z,G]of f.entries()){let{side:J,nodes:N,old:j,previous:te,down:E,lastDown:A}=G,H=B==="pony"?-.177:J?-.031:-.126;G.root.set(J*.104,W,H).applyMatrix4(p),E.set(0,-F/3,J?-.005:-.012).applyMatrix3(h.setFromMatrix4(p)),(q||G.root.distanceToSquared(te)>.09)&&(te.copy(G.root),A.copy(E),N.forEach((X,$)=>{X.copy(te).addScaledVector(E,$),j[$].copy(X)}));for(let X=1;X<=D;X++){x.lerpVectors(te,G.root,X/D),M.lerpVectors(A,E,X/D),N[0].copy(x);for(let $=1;$<=3;$++){let ee=N[$];y.subVectors(ee,j[$]).multiplyScalar(ie*(X===1&&k?z/k:1)),v.copy(x).addScaledVector(M,$).sub(ee),b.copy(ee).add(y).addScaledVector(v,z*z*(300-54*$)).addScaledVector(w,z*z),j[$].copy(ee),ee.subVectors(b,N[$-1]).setLength(M.length()).add(N[$-1])}}for(let X=1;X<=3;X++){let $=a[Z*3+X-1];$.subVectors(N[X],G.root).addScaledVector(E,-X).applyMatrix3(m),$.y*=.63,$.clampLength(0,F*X*.125)}te.copy(G.root),A.copy(E)}k=z}return{update:L,breeze:S,reset(){O=!0}}}import*as ze from"../island/three.module.min.js";function Gs(t){let e=t.humanoid.getNormalizedBoneNode("upperChest"),o={value:new ze.Matrix4},r={value:new ze.Matrix4},i={value:new ze.Vector3},n=new Map,s={value:new ze.Vector2},l=["left","right"].map(h=>["UpperArm","LowerArm"].map(p=>t.humanoid.getRawBoneNode(h+p))),a=new ze.Vector3,c=new ze.Vector3;function d(h){l.forEach(([p,g],m)=>{p.getWorldPosition(a).applyMatrix4(r.value),g.getWorldPosition(c).applyMatrix4(r.value).sub(a);let x=-c.y;a.addScaledVector(c,ze.MathUtils.clamp(a.y/Math.max(.12,x),.22,.55));let M=1-ze.MathUtils.smoothstep(Math.abs(a.z+.022),.055,.145),v=(m?-1:1)*a.x,b=.162+(m?.0065:0)+h,y=ze.MathUtils.smoothstep(b-v,0,.048);s.value.setComponent(m,y*M*ze.MathUtils.smoothstep(x,.055,.182))})}function u(h){if(!h.isSkinnedMesh)return;let{skinIndex:p,skinWeight:g,position:m}=h.geometry.attributes,x=h.skeleton.bones,M=x.map(R=>/^Back[CLR]/.test(R.name)),v=new Float32Array(m.count),b=!1,y=!1;for(let R=0;R<m.count;R++){for(let P=0;P<4;P++){let k=p.getComponent(R,P),O=g.getComponent(R,P);M[k]&&(v[R]+=O),O>.5&&x[k].name==="upperChest"&&(y=!0)}v[R]>.5&&(b=!0)}if(!b&&!y)return;b&&h.geometry.setAttribute("backWeight",new ze.BufferAttribute(v,1));let w=h.material,S=w.onBeforeCompile.bind(w),T=w.customProgramCacheKey();w.customProgramCacheKey=()=>T+(b?"backDrape":"chestMotion"),w.onBeforeCompile=(R,P)=>{S(R,P),Object.assign(R.uniforms,{chestFrame:o,chestInverse:r,bodyLag:i,armGap:s});let k=`uniform mat4 chestFrame, chestInverse; uniform vec3 bodyLag; uniform vec2 armGap;
`+(b?`attribute float backWeight;
`:"");R.vertexShader=k+R.vertexShader.replace("#include <skinning_vertex>",`#include <skinning_vertex>
`+(b?au:lu))},w.needsUpdate=!0}t.scene.traverse(u);function f(h,p,g){let m=Math.ceil(p*120),x=p/m,M=[],v=[],b=[];for(let T=0;T<m;T++)g(T/m),M.push(e.localToWorld(new ze.Vector3(0,0,.1))),v.push(e.getWorldQuaternion(new ze.Quaternion).invert());let y=new ze.Vector3,w=new ze.Vector3,S=new ze.Vector3;for(let T=0;T<4*m;T++){let R=T%m;S.copy(M[(R+1)%m]).add(M[(R+m-1)%m]).addScaledVector(M[R],-2).multiplyScalar(1/(x*x)).applyQuaternion(v[R]).clampLength(0,32),w.addScaledVector(S,-x).addScaledVector(y,-760*x).multiplyScalar(Math.exp(-23*x)),y.addScaledVector(w,x);let P=h==="run"?.85:.52;b[R]=y.clone().multiplyScalar(P).multiply(new ze.Vector3(.48,1,.62)).clampLength(0,.019)}n.set(h,b)}return{bindMotion:u,prepare(h,p,g){(h==="walk"||h==="run")&&!n.has(h)&&f(h,p,g)},update(h,p,g=0){e.updateWorldMatrix(!0,!1),o.value.copy(e.matrixWorld),r.value.copy(o.value).invert(),d(g);let m=n.get(h);if(i.value.set(0,0,0),!m)return;let x=p*m.length,M=Math.floor(x)%m.length;i.value.copy(m[M]).lerp(m[(M+1)%m.length],x%1)}}}var au=`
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
}`,lu=`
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
}`;import*as Oe from"../island/three.module.min.js";function Xs(t,e){let o=w=>t.humanoid.getNormalizedBoneNode(w),r=o("hips"),i=r.position.clone(),n="stand",s=0,l=1,a=["left","right"],c=new Oe.Vector3,d=new Oe.Quaternion,u=new Map;function f(w){let{tracks:S,offset:T}=e[w],R=T[0].every((_,I)=>Math.abs(_-T.at(-1)[I])<1e-6),P=T.length-Number(R),k=Object.keys(S).map(o).filter(Boolean),O=3+4*k.length,L=[];for(let _=0;_<P;_++){p(_/T.length,!0);let I=new Float32Array(O);r.position.toArray(I),k.forEach((U,B)=>{let W=3+4*B,F=U.quaternion;if(F.toArray(I,W),_&&d.fromArray(L[_-1],W).dot(F)<0)for(let q=W;q<W+4;q++)I[q]*=-1}),L.push(I)}let C=L.map((_,I)=>{let U=_.slice(),B=L[(I+P-1)%P],W=L[(I+1)%P];for(let F=0;F<O;F++){let q=F===1?.24:.13;U[F]+=q*(B[F]+W[F]-2*_[F])}return U});if(w==="walk"){let _=[1,8,28,56,70,56,28,8,1],I=C.map(U=>U[1]);for(let U=0;U<P;U++)C[U][1]=_.reduce((B,W,F)=>B+W*I[(U+F-4+P)%P],0)/256}let V=new Float32Array(O);u.set(w,_=>{let I=_%1*P,U=Math.floor(I),B=I-U,W=C[(U+P-1)%P],F=C[U],q=C[(U+1)%P],D=C[(U+2)%P];for(let z=0;z<O;z++){let Q=(q[z]-W[z])*.5,ie=(D[z]-F[z])*.5,Z=q[z]-F[z];V[z]=F[z]+B*(Q+B*(3*Z-2*Q-ie+B*(Q+ie-2*Z)))}r.position.fromArray(V),k.forEach((z,Q)=>z.quaternion.fromArray(V,3+4*Q).normalize())})}function h(w,S=!1){if(!u.has(n))return p(w,!1);u.get(n)(w),S||(b(),l=1,t.expressionManager?.setValue("blink",0))}function p(w,S){t.humanoid.resetNormalizedPose(),r.position.copy(i);let T=0;if(e[n]){let{tracks:P,offset:k}=e[n],O=w*(k.length-(n==="idle"?1:0)),L=Math.floor(O)%k.length,C=(L+1)%k.length,V=O%1;for(let[_,I]of Object.entries(P)){let U=o(_);U&&(I.length===1?U.quaternion.fromArray(I[0]):U.quaternion.fromArray(I[L]).slerp(d.fromArray(I[C]),V))}r.position.add(c.fromArray(k[L]).lerp(new Oe.Vector3().fromArray(k[C]),V))}else{let P=n==="jump",k=n==="stand"?0:Math.sin(w*2*Math.PI),O=(V,_)=>Math.cos(Math.min(1,Math.abs(w-V)/_)*Math.PI/2)**2,L=P?O(.24,.15)+.8*O(.71,.14):0,C=P?Math.max(0,1-((w-.48)/.16)**2):0;T=.29*C,r.rotation.y=P?0:k*.046,r.position.x+=P?0:k*.014,o("spine").rotation.x=.32*L+.013*k,o("chest").rotation.x=.1*L+.022*k,o("head").rotation.set(-.19*L-.016*k,.05*k,.027*k);for(let V of a){let _=V==="left"?1:-1,I=1.12*L+C*(.76+_*.22)+.055;o(V+"UpperLeg").rotation.set(-I*.55,.08*_,.066*_),o(V+"LowerLeg").rotation.x=I,o(V+"Foot").rotation.x=-.45*I+.55*C,o(V+"UpperArm").rotation.set(.12+.55*L-1.8*C,0,-_*(1.3-.44*C+.022*k)),o(V+"LowerArm").rotation.y=-_*(.2+.35*C)}}(n==="walk"||n==="run")&&M(),g(),x(),S||b(),r.updateWorldMatrix(!0,!0);let R=1/0;for(let P of a){let k=o(P+"Foot");for(let O of[-.04,.12])R=Math.min(R,k.localToWorld(c.set(0,-.098,O)).y)}R=(R-t.scene.matrixWorld.elements[13])/t.scene.scale.y,r.position.y+=T-(n==="run"?Math.min(R,.018):R),l=1-T*2.4,t.expressionManager?.setValue("blink",n==="idle"?Math.max(0,1-Math.abs(s%4-2.7)*13):0)}function g(){for(let w of a){let S=w==="left"?1:-1,T=o(w+"Shoulder"),R=o(w+"UpperArm"),P=o(w+"LowerArm"),k=T.quaternion.clone().multiply(R.quaternion),O=new Oe.Vector3(S,0,0).applyQuaternion(k),L=m(O.y,-.38,.72);if(!L)continue;let C=k.clone().multiply(P.quaternion);T.rotateZ(S*L*.29);let V=new Oe.Quaternion().setFromUnitVectors(new Oe.Vector3(S,0,0),O);k.slerp(V,.36*L),R.quaternion.copy(T.quaternion).invert().multiply(k),P.quaternion.copy(k).invert().multiply(C)}}let m=Oe.MathUtils.smoothstep;function x(){let w=o("upperChest");r.updateWorldMatrix(!0,!0);let S=new Oe.Matrix4().copy(w.matrixWorld).invert(),T=O=>new Oe.Vector3().setFromMatrixPosition(O.matrixWorld).applyMatrix4(S),R=T(r),P=T(o("spine")),k=[[new Oe.Vector3(0,-.018,.022),.143,.133,.137],[P.lerp(T(o("chest")),.52),.112,.148,.103],[R,.178,.152,.136]];for(let O of a){let ie=function(J,N,j){let te=new Oe.Vector3;for(let[E,A,H,X]of k){let $=J.clone().sub(E),ee=1-Math.hypot($.x/(A+N),$.y/(H+N),$.z/(X+N));ee<=0||(j>0&&($.x=L*Math.max(L*$.x,j)),$.y*=.12,te.addScaledVector($.normalize(),ee*(A+N)))}return te},Z=function(J,N,j,te,E){if(j.lengthSq()<1e-10)return;let A=N.clone().sub(J),H=new Oe.Quaternion().setFromUnitVectors(A.clone().normalize(),A.add(j).normalize());te.premultiply(H);for(let X of E)X.sub(J).applyQuaternion(H).add(J)},L=O==="left"?1:-1,C=o(O+"UpperArm"),V=o(O+"LowerArm"),_=o(O+"Hand"),I=T(C),U=T(V),B=T(_),W=o(O+"Shoulder").quaternion,F=W.clone().multiply(C.quaternion),q=F.clone().multiply(V.quaternion),D=q.clone().multiply(_.quaternion),z=_.quaternion.clone(),Q=new Oe.Vector3(.105*L,0,0).applyQuaternion(D).add(B),G=n==="walk";for(let J=0;J<5;J++){let N=I.clone().lerp(U,.58),j=ie(U,G?.024:.038,.09).addScaledVector(ie(N,G?.012:.026,.1),.65),te=U.clone().lerp(B,.5),E=ie(te,G?.029:.037,.04);j.addScaledVector(E,.35);let A=F.clone().invert();Z(I,U,j.multiplyScalar(.64),F,[U,B,Q]),q.premultiply(A.premultiply(F));let H=ie(B,.031,0).addScaledVector(ie(Q,.026,0),.62).addScaledVector(E,.7);if(G){let X=L*(B.x-R.x);H.x-=L*Math.max(0,X-.206)*.68}Z(U,B,H.multiplyScalar(.6),q,[B,Q])}C.quaternion.copy(W).invert().multiply(F),V.quaternion.copy(F).invert().multiply(q),_.quaternion.copy(z).rotateTowards(q.clone().invert().multiply(D),.36)}}function M(){let w=r.quaternion.clone(),S=new Oe.Euler().setFromQuaternion(w,"YXZ");S.x*=.55,S.y*=.77,S.z*=.55,r.quaternion.setFromEuler(S);let T=r.quaternion.clone().invert().multiply(w);for(let R of["spine","leftUpperLeg","rightUpperLeg"])o(R).quaternion.premultiply(T)}let v=[];function b(){for(let{mesh:w,side:S,skinWeight:T,points:R}of v){if(!w.visible)continue;let P=o(S+"UpperLeg"),k=o(S+"LowerLeg"),O=new Oe.Vector3(0,-1,0).applyQuaternion(P.quaternion),L=m(Math.atan2(O.z,-O.y),.22,.93);O.set(0,-1,0).applyQuaternion(k.quaternion);let C=m(Math.atan2(-O.z,-O.y),.2,1.3);for(let{i:V,rest:_,target:I,knee:U}of R){let B=Oe.MathUtils.lerp(_,I,U?C:L);T.setXYZW(V,B,1-B,0,0)}T.needsUpdate=!0}}function y(w){if(!w.isSkinnedMesh)return;let{position:S,skinIndex:T,skinWeight:R}=w.geometry.attributes,P=F=>w.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(F)),[k,O,L,C,V,_]=["hips","leftUpperLeg","rightUpperLeg","chest","upperChest","spine"].map(P);if(Math.min(k,O,L,C,V,_)<0)return;let I=a.map(F=>({mesh:w,side:F,skinWeight:R,points:[]})),U=a.map(F=>P(F+"UpperArm")),B=a.map(F=>P(F+"Shoulder")),W=a.map(F=>P(F+"LowerLeg"));for(let F=0;F<S.count;F++){let q=S.getX(F),D=S.getY(F),z=S.getZ(F);if(w.name==="Moto belt"||w.name==="Moto crest"||w.name==="Moto shorts"&&w.geometry.attributes.weave.getY(F)>=942){T.setXYZW(F,k,0,0,0),R.setXYZW(F,1,0,0,0);continue}if(D<.445||D>1.42)continue;let Q=J=>{let N=0;for(let j=0;j<4;j++)T.getComponent(F,j)===J&&(N+=R.getComponent(F,j));return N},ie=q>0?0:1,Z=ie===0?O:L,G=W[ie];if(D>1.237&&Math.abs(q)<.212&&Math.abs(q)>.045&&Q(V)+Q(B[ie])+Q(U[ie])+Q(C)>.999){let J=Math.abs(q),N=m(D,1.245,1.327)*(1-m(z,.008,.082)),j=Oe.MathUtils.lerp(N,1,m(J,.136,.185)*m(D,1.276,1.305)),te=m(J,.088,.177)*j,E=(1-te)*m(J,.045,.126)*j,A=Q(C)*(1-j);T.setXYZW(F,U[ie],B[ie],V,C),R.setXYZW(F,te,E,1-te-E-A,A);continue}if(D<.68){if(Q(Z)+Q(G)>.999){let J=Q(Z),N=m(D,.47,.61);T.setXYZW(F,Z,G,0,0),I[ie].points.push({i:F,rest:J,target:N,knee:!0})}continue}if(!(D<.71)){if(D<.966&&Q(O)+Q(L)+Q(k)>.999){let J=1-m(Math.abs(q),.002,.075),N=1-m(D,.71+.033*m(z,-.05,.065),.964),j=1-m(D,.716,.906),te=Oe.MathUtils.lerp(N,j,J),E=.004+.023*m(D,.818,.875),A=m(q,-E,E);T.setXYZW(F,O,L,k,0),R.setXYZW(F,te*A,te*(1-A),1-te,0);let H=m(z,-.074,.04)*m(Math.abs(q),.027,.09)*(1-m(D,.842,.939));if(H>0){let X=Oe.MathUtils.lerp(te,1-m(D,.761,.96),H);T.setXYZW(F,Z,k,0,0),I[ie].points.push({i:F,rest:te,target:X,knee:!1})}}else if(D>1.11&&Q(C)+Q(V)+Q(_)>.999){let J=m(D,1.11,1.155)*(1-m(D,1.25,1.31)),N=Oe.MathUtils.lerp(Q(V),m(D,1.115,1.189),J),j=Q(_)*(1-J);T.setXYZW(F,V,C,_,0),R.setXYZW(F,N,1-N-j,j,0)}}}v.push(...I.filter(F=>F.points.length)),T.needsUpdate=R.needsUpdate=!0}return{blendBodyWeights:y,updateLegSkin:b,bake(w,S){n=w,f(w),S.prepare(w,e[w].duration,T=>h(T,!0))},sample(w,S,T){return n=w,s=S,h(T),l}}}import*as Tt from"../island/three.module.min.js";function Mo(t){let{position:e,normal:o}=t.attributes;if(!o||!t.index||e.isInterleavedBufferAttribute||o.isInterleavedBufferAttribute)return t.computeVertexNormals();let r=e.array,i=o.array,n=t.index.array;i.fill(0);for(let s=0;s<n.length;s+=3){let l=3*n[s],a=3*n[s+1],c=3*n[s+2],d=r[c]-r[a],u=r[c+1]-r[a+1],f=r[c+2]-r[a+2],h=r[l]-r[a],p=r[l+1]-r[a+1],g=r[l+2]-r[a+2],m=u*g-f*p,x=f*h-d*g,M=d*p-u*h;i[l]+=m,i[l+1]+=x,i[l+2]+=M,i[a]+=m,i[a+1]+=x,i[a+2]+=M,i[c]+=m,i[c+1]+=x,i[c+2]+=M}for(let s=0;s<i.length;s+=3){let l=i[s],a=i[s+1],c=i[s+2],d=1/(Math.sqrt(l*l+a*a+c*c)||1);i[s]=l*d,i[s+1]=a*d,i[s+2]=c*d}o.needsUpdate=!0}function Wo(t,e,o,r){let{position:i,skinIndex:n,skinWeight:s}=t,l=i.getX(e),a=i.getY(e),c=i.getZ(e),d=0,u=0,f=0;for(let h=0;h<4;h++){let p=s.getComponent(e,h);if(!p)continue;let g=o[n.getComponent(e,h)].elements;d+=p*(g[0]*l+g[4]*a+g[8]*c+g[12]),u+=p*(g[1]*l+g[5]*a+g[9]*c+g[13]),f+=p*(g[2]*l+g[6]*a+g[10]*c+g[14])}return r.set(d,u,f)}var Ne=96,qs=2*Math.PI,Vr=.005,mi=Tt.MathUtils.smoothstep;function Ys(t,e,o,r){let i=Math.ceil((r-o)/Vr)+1,n=new Float32Array(i*Ne),s=n.slice(),l=new Tt.Matrix4,a=e.bones.map(()=>new Tt.Matrix4),c=new Tt.Vector3,d=new Tt.Matrix4,u=a.map(()=>new Tt.Matrix4),f=new WeakMap;function h(){l.multiplyMatrices(t.matrixWorld,e.boneInverses[e.bones.indexOf(t)]).invert(),a.forEach((v,b)=>v.multiplyMatrices(l,e.bones[b].matrixWorld).multiply(e.boneInverses[b])),n.fill(0)}function p(v,b){let{skinIndex:y,skinWeight:w,position:S}=v.geometry.attributes,T=d.elements;T.fill(0);for(let R=0;R<4;R++){let P=w.getComponent(b,R);if(!P)continue;let k=a[y.getComponent(b,R)].elements;for(let O=0;O<16;O++)T[O]+=P*k[O]}return d.multiply(v.bindMatrix),c.fromBufferAttribute(S,b).applyMatrix4(d)}function g(v){for(let b=0;b<a.length;b++)u[b].multiplyMatrices(a[b],v.bindMatrix)}function m(v,b=0){let y=v.geometry,w=y.attributes,S=w.cosmeticRest||w.tailorRest,T=f.get(v);if(!T){let O=[],L=[],C=new Uint8Array(S.count);for(let _=0;_<S.count;_++){let I=S.getY(_);I<o-.045||I>r+.045||Math.abs(S.getX(_))>.235||(C[_]=1,O.push(_))}let V=y.index.array;for(let _=0;_<V.length;_+=3)C[V[_]]&&C[V[_+1]]&&C[V[_+2]]&&L.push(V[_],V[_+1],V[_+2]);T={indices:O,triangles:L,coords:new Float32Array(S.count*3)},f.set(v,T)}let{indices:R,triangles:P,coords:k}=T;g(v);for(let O of R){let L=Wo(w,O,u,c),C=L.z+.02;k[3*O]=Math.atan2(L.x,C)*Ne/qs,k[3*O+1]=(L.y-o)/Vr,k[3*O+2]=Math.sqrt(L.x*L.x+C*C)+b}for(let O=0;O<P.length;O+=3){let L=3*P[O],C=3*P[O+1],V=3*P[O+2],_=k[L],I=k[L+1],U=k[L+2],B=k[C]-_,W=k[V]-_;B-=Ne*Math.round(B/Ne),W-=Ne*Math.round(W/Ne);let F=k[C+1]-I,q=k[V+1]-I,D=B*q-F*W;if(Math.abs(D)<1e-6||Math.abs(B)>Ne/3||Math.abs(W)>Ne/3)continue;let z=Math.ceil(_+Math.min(0,B,W)),Q=_+Math.max(0,B,W),ie=Math.min(i-1,I+Math.max(0,F,q));for(let Z=Math.max(0,Math.ceil(I+Math.min(0,F,q)));Z<=ie;Z++)for(let G=z;G<=Q;G++){let J=((G-_)*q-(Z-I)*W)/D,N=((Z-I)*B-(G-_)*F)/D;if(J<0||N<0||J+N>1)continue;let j=Z*Ne+(G+Ne)%Ne;n[j]=Math.max(n[j],U+(k[C+2]-U)*J+(k[V+2]-U)*N)}}}function x(){for(let v=0;v<6;v++){for(let b=Ne;b<n.length-Ne;b++){let y=b%Ne,w=n[b+(y===0?Ne-1:-1)],S=n[b+(y===Ne-1?1-Ne:1)];s[b]=Math.max(n[b],(w+S)*.5-29e-5,(n[b-Ne]+n[b+Ne])*.5-24e-5)}n.set(s)}}function M(v,b,y,w,S){let T=Wo(v.geometry.attributes,b,u,c),R=T.z+.02,P=Math.sqrt(T.x*T.x+R*R),k=(T.y-o)/Vr;if(P<.032||k<1||k>=i-2)return;let O=(1+Math.atan2(T.x,R)/qs)*Ne,L=Math.floor(O),C=Math.floor(k),V=O-L,_=k-C,I=C*Ne+L%Ne,U=C*Ne+(L+1)%Ne,B=(n[I]*(1-V)+n[U]*V)*(1-_)+(n[I+Ne]*(1-V)+n[U+Ne]*V)*_;if(B<.035)return;let W=B+w-P,F=Tt.MathUtils.clamp(W*(W<0?y:1),-S,S);Math.abs(F)<1e-5||(p(v,b),T.x+=T.x*F/P,T.z+=R*F/P,T.applyMatrix4(d.invert()),v.geometry.attributes.position.setXYZ(b,T.x,T.y,T.z))}return{begin:h,add:m,relax:x,bind:g,fit:M}}function Ur(t,e,o,r){let i=t.humanoid.getRawBoneNode("hips"),n=t.humanoid.getRawBoneNode("upperChest"),s=Ys(i,e[0].skeleton,.84,1.13),l=Ys(n,e[0].skeleton,1.075,1.355),a=[];for(let{mesh:h}of r){let p=h.name,g=/^(Azure shorts|Moto shorts|Cotton twill)$/.test(p),m=/^(Bunny|Winter) dress$/.test(p);if(!g&&!/ (dress|bodice)$/.test(p)&&p!=="Cable knit"&&p!=="Moto rib")continue;let x=h.geometry,{position:M,tailorRest:v}=x.attributes,b=[];for(let y=0;y<v.count;y++){let w=v.getY(y);(g&&w>.865||!g&&w>.905&&w<1.315)&&b.push(y)}a.push({mesh:h,short:g,split:m,ids:b,rest:v,position:M,original:new Float32Array(b.length*3)})}let c=!0,d=[];function u(){for(let{position:h,ids:p,original:g}of d)for(let m=0;m<p.length;m++)h.setXYZ(p[m],g[m*3],g[m*3+1],g[m*3+2]);d.length=0}function f(h,p,g){if(!a.some(M=>M.mesh.visible)){c=!1;return}i.updateWorldMatrix(!0,!0);for(let M of h)M.mesh.visible&&(M.update(),M.mesh.userData.swingPulls?.(p,g||c));s.begin(),l.begin();for(let M of e)s.add(M);for(let M of o)M.visible&&(M.geometry.attributes.cosmeticRest.getY(0)>1.085?l:s).add(M,.001);s.relax(),l.relax();let m=a.some(M=>M.split&&M.mesh.visible&&M.mesh.geometry.drawRange.start===0),x=!1;for(let M of a){let{mesh:v,short:b,split:y,ids:w,rest:S,position:T,original:R}=M;if(!v.visible)continue;if(!b&&!x){for(let C of d)s.add(C.mesh,.001);d.length&&s.relax(),x=!0}s.bind(v),l.bind(v),d.push(M);let{start:P,count:k}=v.geometry.drawRange,O=y&&P===0,L=y&&P+k===v.geometry.index.count;for(let C=0;C<w.length;C++){let V=w[C],_=S.getY(V);for(let I=0;I<3;I++)R[3*C+I]=T.getComponent(V,I);if(b){let I=v.name==="Azure shorts",U=I?mi(_,.875,.952):0;if(I&&(V%96<8||V%96>88))continue;s.fit(v,V,U,.003,I?.042:.008)}else if(_>1.09)(!y||L)&&l.fit(v,V,0,.0025,.012);else if(y){let I=mi(_,.925,1.017)*(1-mi(_,1.038,1.089));(O||V>=2304)&&s.fit(v,V,I,.0035,.049)}else m&&_>1.008?s.fit(v,V,1-mi(_,1.049,1.092),.002,.052):_>.94&&s.fit(v,V,0,.002,.011)}if(y)for(let C=0;C<5;C++)for(let V=15;V<=18;V++){let _=V*144;for(let I=0;I<144;I++){let U=_+I,B=_+(I+143)%144,W=_+(I+1)%144,F=V===15?.18:.34;for(let q=0;q<3;q++){let D=T.array;D[U*3+q]+=F*(D[B*3+q]+D[W*3+q]-2*D[U*3+q])}}}if(y)for(let C=2304;C<2592;C++)s.fit(v,C,0,.002,.01);T.needsUpdate=!0,Mo(v.geometry)}c=!1}return a.sort((h,p)=>Number(p.short)-Number(h.short)),{restore:u,solve:f,invalidate(){c=!0},get dirty(){return c}}}var Qs={knit:["\u9732\u80A9\u9488\u7EC7\u886B"],shorts:[null,"\u9AD8\u8170\u77ED\u88E4"],moto:["\u65E5\u8680\u673A\u8F66\u5939\u514B","\u65E5\u8680\u8170\u5E26\u77ED\u88E4"],bunnySet:["\u5154\u8033\u536B\u8863","\u5154\u8033\u767E\u8936\u88D9"],winterSet:["\u51AC\u9752\u56F4\u5DFE\u6BDB\u8863","\u51AC\u9752\u683C\u88D9"],laceSet:["\u6697\u82B1\u540A\u5E26\u886B","\u6697\u82B1\u540A\u5E26\u889C\u9774"],roseSet:["\u7EEF\u7EA2\u8537\u8587\u80F8\u8863","\u8537\u8587\u540A\u5E26\u889C\u4E0E\u9AD8\u8DDF\u978B"],resortSet:["\u6D77\u98CE\u5EA6\u5047\u886B"],azureSet:["\u9752\u74F7\u6E38\u9F99\u66F3\u5C3E\u886B","\u9752\u74F7\u6E38\u9F99\u77ED\u88E4"]},Gt=["top","bottom","full"];function gi(t){let e=[];return t.forEach(([o,r],i)=>{(Qs[r]||[null,null,o]).forEach((s,l)=>{s&&e.push({name:s,key:r,i,rack:Gt[l]})})}),e}function Zs(t,e,o,r){for(let i of Gt)t[i]=r.some(n=>n.rack===i&&n.key===e[i])?e[i]:"";if(!Gt.some(i=>Object.hasOwn(e,i))){let i=o.slice(2).find(([,n])=>e[n]===!0||n==="irisDress"&&e[n]===void 0&&e.iris===!0);for(let{key:n,rack:s}of r)(i?n===i[1]:e[n]===!0)&&(t[s]=n)}t.full&&(t.top=t.bottom="")}function Ks(t,e){let{geometry:o,name:r}=e,i=r.split(" ")[1];if(t==="shorts")return"bottom";if(!Qs[t])return"full";if(t==="resortSet")return/^(band|sandal|sole)$/.test(i)?"sandals":"top";if((t==="bunnySet"||t==="winterSet")&&(i==="dress"||i==="edging")){let n;if(i==="dress"){let s=o.attributes.weave;for(n=0;n<o.index.count&&s.getY(o.index.getX(n))<1038;)n+=6}else{let s=o.index.array,l=o.attributes.position,a=[],c=[];for(let d=0;d<s.length;){let u=d,f=s[d],h=f;do for(let m=0;m<3;m++)f=Math.max(f,s[u]),h=Math.min(h,s[u++]);while(u<s.length&&s[u]<=f);let p=0;for(let m=h;m<=f;m++)p+=l.getY(m);let g=p/(f-h+1)<1.047?a:c;for(let m=d;m<u;m++)g.push(s[m]);d=u}n=a.length,o.setIndex(a.concat(c))}if(!n||n===o.index.count)throw Error("Missing waist seam on "+r);return n}return/^(shorts|belt|crest|boot|pump|heel|sole|band)$/.test(i)?"bottom":"top"}function Nr(t,e,o,r,i){if(typeof e=="number"){let n=r?0:e,s=o?t.geometry.index.count:e;return t.geometry.setDrawRange(n,s-n),o||r}return e==="top"?o:e==="bottom"?r:e==="sandals"?o&&!r:i}function $s(t,e,o){if(!(t==="Cable knit")&&!/^(Azure|Resort|Lace) (dress|edging|ornament)$/.test(t))return;let i=e.onBeforeCompile,n=e.customProgramCacheKey();e.customProgramCacheKey=()=>n+"-tuck",e.onBeforeCompile=function(s,l){i.call(this,s,l),s.uniforms.lowerLayer=o;let a=`uniform float lowerLayer;
`,c="(lowerLayer==7.||lowerLayer==12.)";s.vertexShader=a+s.vertexShader.replace("#include <skinning_vertex>",`
   if(${c}){
    float tuck=1.-smoothstep(1.029,1.083,tailorRest.y);
    transformed.xz*=1.-${t.endsWith("edging")?".15":".025"}*tuck;
   }
   #include <skinning_vertex>`),s.fragmentShader=a+s.fragmentShader.replace("#include <color_fragment>",`
   if(${c}&&fibreRest.y<1.029)discard;
   #include <color_fragment>`)}}var cu=`
 float mm=a*133.;
 float coverage=1.-smoothstep(.45,1.6,length(fwidth(fibreRest))*1000.);
 float twist=cos(y*2.6+sin(mm*1.7))*coverage;
 float warp=cos(mm*2.8+.36*sin(2.6*y))*coverage;
 relief+=.085*(twist+warp);
 col*=1.+.038*(warp+twist);
`,Js=`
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
`,du={Kimono:Js+`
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
 `};function ea(t,e){return e==="dress"||e==="bodice"?cu+du[t]:e==="sleeve"&&t==="Kimono"?Js.replace("a*155.,y","a*73.,h*1.7").replace("float spray=","float spray=.5+"):e==="tier"?`
  float seedPearl=threadLine(mod(a*154.+6.,12.)-6.,1.6);
  float pearls=seedPearl*threadLine(${t==="Onyx"?"border":"scallop"}-8.,1.9);
  gilt=max(gilt,.72*pearls);
  relief+=.76*pearls;
 `:e==="sandal"||e==="band"||e==="boot"||e==="pump"?`
  float threadMM=mod(y,18.)-9.;
  float selvage=threadLine(abs(a)-1.85,.032);
  relief+=.32*selvage+.22*stitches(threadMM,a*42.);
  col*=1.-.2*selvage;
 `:""}import*as oa from"../island/three.module.min.js";var jo;function ia(){if(jo)return jo;let t=document.createElement("canvas");t.width=1024,t.height=2048;let e=t.getContext("2d");e.scale(4,4);function o(n,s,l){e.strokeStyle=l,e.lineWidth=s,e.stroke(new Path2D(n))}function r(n){let s=new Path2D(n),l=e.createLinearGradient(-10,0,18,-20);l.addColorStop(0,"#330000"),l.addColorStop(.46,"#d80000"),l.addColorStop(1,"#520000"),e.fillStyle=l,e.fill(s),o(n,.85,"#210000")}function i(n,s,l,a){e.save(),e.translate(n,s),e.rotate(a),e.scale(l,l);for(let c of[-.8,.67,0,-1.73,1.8,3.18]){e.save(),e.rotate(c),r("M0 2 C-4 -12 -21 -20 -13 -34 Q-7 -44 -2 -36 Q3 -48 9 -36 C21 -29 8 -12 0 2");for(let d=-2;d<=2;d++)o("M0 0 Q"+d*4+" -19 "+d*4+" -32",.6,"#fe0000");o("M0 0 Q-4 -7 0 -17",2.5,"#00ff00"),e.restore()}e.restore()}for(let[n,s,l,a]of[[91,461,1,1],[165,278,.74,-1],[110,132,.55,1]]){e.save(),e.translate(n,s),e.scale(a*l,l);let c="M-68 36 C160 -26 -68 -113 40 -193";o(c,3.5,"#350000"),o(c,1.7,"#ee0000"),r("M6 8 C56 -57 134 -17 128 -78 C139 -7 79 -28 6 8"),r("M35 -71 Q-28 -169 -83 -88 Q-17 -146 35 -71"),r("M23 -118 Q47 -167 118 -144 Q62 -187 23 -118"),r("M23 -122 Q-19 -160 2 -207 Q3 -171 23 -122"),i(36,-191,.95,-.23),i(34,-71,1.25,.14),e.restore()}return jo=new oa.CanvasTexture(t),jo.anisotropy=4,jo}var ta=`
 vec4 flower=texture2D(irisInk,uvIris);
 flower.a*=smoothstep(0.,.045,min(min(uvIris.x,uvIris.y),min(1.-uvIris.x,1.-uvIris.y)));
 float goldSeed=flower.g*flower.a;
 finishShift=mix(-.065,.095,flower.a);
 col=mix(col,dyeDetail*(.28+1.35*flower.r)+.13*pow(flower.r,4.),flower.a);
 gilt=max(gilt,goldSeed);
 relief+=flower.a*(.35+.26*flower.r);
`,uu={dress:`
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
  ${ta}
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
  ${ta}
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
 `,sole:"col=dyeBoot*.52;gilt=threadLine(h-17.,1.3);",heel:"col=dyeBoot;gilt=threadLine(h-11.,3.);",band:"col=dyeBoot;gilt=threadLine(abs(h-138.)-5.,1.)+threadLine(length(vec2((a-1.5)*30.,h-138.))-6.,1.5);"},ra=t=>uu[t];var fu={dress:`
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
 `};function na(t,e){return t!=="tier"?fu[t]:`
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
 `}var hu=`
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
`,pu=`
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
`;function sa(t,e,o){let r=t==="Royal";switch(e){case"dress":return hu;case"bodice":return pu;case"tier":return`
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
 `;case"band":return"col=dyeBoot;gilt=max(threadLine(abs(h-138.)-5.,1.),1.-smoothstep(.15,.21,abs(a)));";case"heel":case"sole":return"col=dyeBoot*.68;gilt=.7*threadLine(h-6.,1.2);";default:throw Error(o)}}import*as yi from"../island/three.module.min.js";var so=[["Kimono","\u591C\u6A31\u6D74\u8863","211e30 9a2339 c43542 cba375 bb824c 3c2421"],["Bunny","\u5154\u8033\u536B\u8863","fae8c8 f3acb7 fff8ed cf974b f98824 eba5aa"],["Scholar","\u661F\u56FE\u5B66\u8005\u888D","134055 493128 28647c d8b575 48d2eb 38282a"],["Lace","\u6697\u82B1\u540A\u5E26\u5957\u88C5","221b29 15121d 53394e b29574 96455b 211b23"],["Resort","\u6D77\u98CE\u5EA6\u5047\u886B","81cdb7 fff8ed c7f3de e2be80 d09f65 a26a41"],["Sun","\u5411\u65E5\u8475\u957F\u88D9","fff4dd efaa26 ffe7a9 e8c17c 88532c a66b3d"],["Winter","\u51AC\u9752\u683C\u88D9","ecd6b9 992038 1b4239 c69655 1b1b31 55342d"],["Royal","\u938F\u91D1\u738B\u51A0\u793C\u670D","fff2d8 dcc399 fff8eb d8a249 72c5ca c59252"],["Rose","\u7EEF\u7EA2\u8537\u8587\u857E\u4E1D","191423 140f19 b31b39 d2a574 e73245 18121d"],["Onyx","\u9ED1\u9E22\u5C3E\u5C42\u53E0\u88D9","292034 382646 a472d0 bca3cd d3a3ff 201a26 21172b 633f80 191422"],["Azure","\u9752\u74F7\u6E38\u9F99","f5f4ff 364aa8 24328a f2d8a4 4854cc 253584"]],la=["88364b 561e36 ec91a5 f6c881 ca6e72 421e31","294973 142644 98b8e9 b8d5fb 558dae 222337","216155 163531 7acfbe ebc576 49ada8 253937","f2d8cf b15c72 f5adc4 e7ae67 703847 824754","272332 130f20 75537d d4b18a c088af 1f1826"],ca=so.map(([t,e,o])=>[e,t[0].toLowerCase()+t.slice(1)+"Set",[o,...la].map(r=>"#"+r.split(" ")[0])]),Br=so.map(([t,,e],o)=>["\u4E3B\u9762\u6599",["\u8170\u5E26","\u767E\u8936\u88D9","\u76AE\u9769","\u5185\u886C","\u6CF3\u88C5","\u82B1\u74E3","\u683C\u88D9","\u62AB\u80A9","\u5185\u886C\u4E0E\u889C\u5E26",null,"\u66F3\u5C3E"][o],["\u9886\u7F18","\u62BD\u7EF3","\u62AB\u80A9","\u82B1\u8FB9","\u6EDA\u8FB9","\u5E3D\u5E26","\u56F4\u5DFE","\u82B1\u8FB9","\u8537\u8587",null,"\u7ACB\u9886\u4E0E\u6EDA\u8FB9"][o],"\u91D1\u5C5E",["\u523A\u7EE3","\u523A\u7EE3","\u5B9D\u77F3","\u523A\u7EE3","\u8349\u5E3D","\u82B1\u82AF","\u683C\u7EB9","\u5B9D\u77F3","\u6676\u77F3",null,"\u9E22\u5C3E\u523A\u7EE3"][o],"\u978B\u5C65"].map((r,i)=>[r,i?"#"+e.split(" ")[i]:void 0])),Dr=so.map(()=>[null,...la.map(t=>t.slice(7))]),Or=so.findIndex(([t])=>t==="Onyx");Br[Or]=["\u4E3B\u7F0E\u9762","\u8377\u53F6\u8FB9","\u8774\u8776\u7ED3","\u91D1\u5C5E\u6263","\u6676\u77F3","\u739B\u4E3D\u73CD\u978B","\u523A\u7EE3\u857E\u4E1D","\u889C\u53E3\u7F0E\u5E26","\u82B1\u7EB9\u957F\u889C"].map((t,e)=>[t,e?"#"+so[Or][2].split(" ")[e]:void 0]);Dr[Or]=[null,"451728 d95373 ebb477 fa8096 27151c 37101d 90254c 291422","162849 78acda c0d9fd 98e2ff 171b2d 102139 37578c 11203a","102e2e 60bfab e3bd76 8bfaca 142625 0b2724 266559 172822","cda1b7 9f476a d4aa68 ea8e9f 81495c e9c9d3 ab7089 906a7d","15131c 676172 c0bfcc e8e2f3 14121a 0c0b10 292730 120f18"];var aa,da=`
 float yarn=sin(96.*a+1.9*sin(y*.24));
 float twist=cos(28.*a+1.45*cos(y*.093));
 float rib=smoothstep(.25,.76,twist);
 relief+=.64*rib+.22*yarn;
 col*=.94+.11*rimLight+.075*rib+.055*yarn;
`,ua=`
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
`,mu={Kimono:`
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
 `,Sun:ua+`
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
  }else{`+da+`
    if(h<1060.)col*=.89+.115*cos(110.*a);
  }
 `};function gu(t,e,o){if(t==="Azure")return ra(e);if(t==="Onyx")return na(e,o);if(t==="Royal"||t==="Rose")return sa(t,e,o);switch(e){case"dress":return mu[t];case"boot":return t==="Bunny"?`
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
 `;case"hood":return"float edge=h-1514.-58.*cos(a);if(abs(a)<1.28&&edge<0.)discard;if((abs(edge)<13.&&abs(a)<1.28)||(abs(abs(a)-1.28)<.09&&edge<0.))col=dyeTrim;";case"ear":return"col=mix(dyeMain,dyePanel,smoothstep(.54,.72,cos(a))*smoothstep(.06,.22,h)*(1.-smoothstep(.88,.97,h)));";case"cord":return"col=dyeTrim;gilt=step(.94,h);";case"cowl":case"scarf":return"col=dyeTrim*(.9+.1*cos(68.*a));relief=.38*cos(68.*a);"+(e==="scarf"?"gilt=.45*threadLine(361.*abs(h-.88)-4.,.8);if(h>.94&&cos(a*42.)<-.2)discard;":"");case"strap":return"col=dyeMain;relief=.35;";case"sleeve":return t==="Sun"?ua+"if(h>255.)col=dyeTrim;":t==="Winter"?da+"if(h>545.)col=mix(col,dyeTrim,.66);":t==="Bunny"?"if(h>546.)col=mix(dyeMain,dyePanel,.48)*(.95+.09*cos(48.*a));":t==="Resort"?"float net=texture2D(brocade,vec2(a*.955,h*.009)).a; diffuseColor.a=.43+.31*net; relief=.33*net;if(h>538.)col=dyeTrim;":`float embroidery=texture2D(brocade,vec2(a*.79,h*.009)).a;
   col+=dyeMetal*.075*embroidery;
   gilt=threadLine(abs(h-528.)-13.,1.6);
   if(h>544.)col=dyeTrim;`}throw Error(e)}function fa(t){let[e,o]=t.split(" "),r=e==="Rose"&&["bodice","sleeve"].includes(o)||o==="dress"&&["Lace","Resort"].includes(e)||o==="sleeve"&&e==="Resort",i=e==="Resort"&&r?"mesh":e==="Scholar"&&o==="dress"?"twill":["pump","band","heel","boot","sandal","sole"].includes(o)?"leather":["Winter","Bunny"].includes(e)?"wool":["Lace","Kimono","Royal","Rose","Onyx","Azure"].includes(e)?"satin":"cotton",n=new yi.MeshStandardMaterial({side:yi.DoubleSide,transparent:r,roughness:e==="Onyx"&&i==="satin"&&o!=="ribbon"?.64:{leather:.38,wool:.92,satin:.51,cotton:.76,mesh:.69,twill:.65}[i]});return n.customProgramCacheKey=()=>t,n.onBeforeCompile=s=>{e==="Azure"&&(s.uniforms.irisInk={value:ia()},s.fragmentShader=`uniform sampler2D irisInk;
`+s.fragmentShader),aa??=vo(),s.uniforms.brocade={value:aa};let l=`varying vec4 cutV;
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
   ${gu(e,o,t)}
   { ${ea(e,o)} }
   gilt=clamp(gilt,0.,1.);
   diffuseColor.rgb=mix(col,dyeMetal,gilt);`);let a=e==="Onyx"||e==="Azure";Ye(s,i,"gilt",a&&o==="dress"?"waist":""),a&&(s.fragmentShader=s.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
 roughnessFactor+=finishShift;`))},n}import*as xi from"../island/three.module.min.js";var ha,Fr={dress:`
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
 `};function pa(t){let e=t.split(" ")[1],o=!Fr[e]||e==="pump",r=["dress","tier","collar","sleeve","cap"].includes(e),i=new xi.MeshStandardMaterial({side:xi.DoubleSide,transparent:r,depthWrite:!r||e==="dress",roughness:o?.27:e==="dress"?.47:.39});return i.customProgramCacheKey=()=>t,i.onBeforeCompile=n=>{ha??=vo(),n.uniforms.vLace={value:ha};let s=`varying vec3 violetPattern;
`;n.vertexShader=s+`attribute vec3 weave;
`+n.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   violetPattern=vec3(sin(weave.x),cos(weave.x),weave.y);`);let l=(Fr[e]||Fr.shoe).replace("VIOLET_LAYER",e==="tier"?Number(t.at(-1)).toFixed(1):"0.");n.fragmentShader=s+`uniform sampler2D vLace;
`+n.fragmentShader.replace("#include <color_fragment>",`
   #include <color_fragment>
   float a=atan(violetPattern.x,violetPattern.y),h=violetPattern.z;
   float metal=0.;
   ${l}
   diffuseColor.rgb=mix(diffuseColor.rgb,dyeMetal,metal);`),Ye(n,o?"leather":"satin","metal")},i}import*as dt from"../island/three.module.min.js";var yu={dress:`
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
 `};function ma(t){let e=t.split(" ")[1],o=e==="tier"||e==="veil",r=new dt.MeshStandardMaterial({side:dt.DoubleSide,roughness:e==="boot"?.33:o?.57:.38,transparent:o||e==="dress",depthWrite:!o});return r.customProgramCacheKey=()=>t,r.onBeforeCompile=i=>{let n=`varying vec3 starPattern;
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
   ${yu[e]}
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
    #include <opaque_fragment>`),Ye(i,e==="boot"?"leather":"satin","metal")},r}function ga(t){let{position:e,weave:o,skinIndex:r}=t.geometry.attributes,i=e.clone(),n=new Float32Array(e.count),s=r.getX(0),l=t.skeleton,a=new dt.Matrix4,c=new dt.Matrix3,d=()=>new dt.Vector3,u=d(),f=d(),h=d(),p=d(),g=d(),m=d(),x=!0;for(let M=0;M<e.count;M++)n[M]=o.getY(M)**2*(.18+.82*dt.MathUtils.smoothstep(-Math.cos(o.getX(M)),-.3,.96));return{fit(){i.copyArray(e.array),x=!0},update(M,v){if(!t.visible){x=!0;return}if(!(!x&&!v&&!M)){if(a.multiplyMatrices(l.bones[s].matrixWorld,l.boneInverses[s]).multiply(t.bindMatrix),c.setFromMatrix4(a).invert(),p.fromBufferAttribute(i,e.count-40).applyMatrix4(a),v||x||M>.18)u.set(0,-.066,0),f.setScalar(0);else{g.subVectors(h,p).multiplyScalar(.03/Math.max(M,.001)).clampLength(0,.046),g.y-=.066;let b=Math.ceil(M*100),y=M/b;for(let w=0;w<b;w++)f.addScaledVector(g,155*y).addScaledVector(u,-155*y).multiplyScalar(Math.exp(-15*y)),u.addScaledVector(f,y)}x=!1,h.copy(p),m.copy(u).applyMatrix3(c);for(let b=0;b<e.count;b++){let y=n[b];e.setXYZ(b,i.getX(b)+y*m.x,i.getY(b)+y*m.y,i.getZ(b)+y*m.z)}e.needsUpdate=!0,t.geometry.computeVertexNormals()}}}}import*as xa from"../island/three.module.min.js";var ba=[[["\u9488\u7EC7\u4E3B\u4F53"],["\u9886\u8FB9\u8896\u53E3","#593543"],["\u8774\u8776\u7ED3","#64334a"],["\u80F8\u9488\u9576\u8FB9","#eabd79"],["\u5B9D\u77F3","#bf384e"]],[["\u88E4\u8EAB"],["\u4FA7\u7247","#dbbfa6"],["\u7F1D\u7EBF","#b27656"],["\u94C6\u9489","#d59a5f"]],[["\u68C9\u5E03"],["\u8170\u5C01","#982443"],["\u7F0E\u5E26","#c72a47"],["\u91D1\u5C5E","#f1bd71"],["\u540A\u5E26\u82B1\u8FB9","#fa9a9d"]],[["\u88D9\u8EAB"],["\u675F\u8170","#135961"],["\u8584\u7EB1","#91ebdb"],["\u91D1\u7EBF","#ffd487"],["\u5B9D\u77F3","#0c8395"],["\u77ED\u9774","#f6efe0"]],[["\u5939\u514B"],["\u62FC\u7247","#ede4d5"],["\u9970\u6761","#ff641f"],["\u91D1\u5C5E","#ebb96b"],["\u77ED\u88E4","#252330"],["\u77ED\u9774","#252330"],["\u7F51\u7EB1","#282333"],["\u8170\u5E26","#302633"],["\u957F\u889C","#302538"]],[["\u661F\u591C\u7F0E\u9762"],["\u675F\u8170","#101835"],["\u66F3\u5C3E\u8F7B\u7EB1","#475697"],["\u94F6\u9970","#d9e2fc"],["\u6676\u77F3","#709dff"],["\u77ED\u9774","#cdd3e4"],["\u62AB\u8896","#8194c4"],["\u661F\u5149","#abcfff"],["\u661F\u7EB9\u889C","#aab8df"]],[["\u4E3B\u7F0E\u9762"],["\u675F\u8170","#311d40"],["\u7F0E\u5E26","#874b9b"],["\u6263\u9970","#bb9aa4"],["\u6676\u77F3","#b17dcc"],["\u9AD8\u8DDF\u978B","#27172f"],["\u8896\u7EB1","#442558"],["\u857E\u4E1D","#24152e"],["\u540A\u5E26\u889C","#27182c"]]],zr=[[null,"803958 b0486a f7debc 85223e","254946 336d66 dfc37a 24615f","24335b 485883 d6e3f5 385283","eed0b1 a5637f ecca99 651833","eee0c5 903653 f7d591 a32d45"],[null,"573a32 915434 d29b5f","3e5778 e8cfac b99675","233052 f1d5a8 e6bc71","542f46 dfab9d d7b782","181824 bba389 c0bdc2"],[null,"932a5b c23965 f2c188 d55a76","2b574b b42c4e f0c277 f3a7a5","244873 aa3043 ebc780 ffbfb8","593470 902750 f3ce89 f3bcd8","902143 d03951 f3bc70 f7b8aa"],[null,"213f77 b0daff fde2a4 2969c2 e9efff","502967 d3a4ec ffd291 8936a1 f5eaff","842e56 f5b9c4 f8d57a c93664 f9e4df","813f28 f3d799 ffd17b c76922 fff3d4","241b47 624680 f6c46c 616ce2 292439"],[null,"ecd3b4 d89f55 f6c678 291722 2e1926","dfd9ec b484ef e4e0f4 21192c 281d38","e2eee6 2ad5b9 c1d9df 102836 152635","f8dbb1 d98b4c f4c877 372628 322323","302e3b c42242 dcc6a1 272331 292630"],[null,"281540 8460bb e5d1ff c7adff e5dffb b191df f4d9ff dacbfb","062c36 31858a e5edfd 53ffff c5eceb 83d7cc aeefeb b9dbda","45102a 993b62 fde0b9 ffaa99 f1cfae e592ad fff2e7 e6c4c4","3a333c e0bb8c ffe199 ffd274 f8dfb8 f5dab6 fffde4 eee2cf","100e19 353347 c8cbdf b7a6fa 676278 625879 efeaff 756785"],[null,"361126 a7314c edc393 f57780 261622 572336 250e1c 2b1722","10233e 467db1 c6dcec 77d9ff 161928 253c6c 0e162a 212533","0f3937 51877b f9d58b 80eabc 172628 224646 122526 1c302c","d7b9b8 ae7788 e2b169 b86085 76485e f6dae2 854763 865965","130f1c 634957 cbc4d4 ad90b5 18151e 34263b 130f1d 211d26"]];ba.push(...Br);zr.push(...Dr);var ya=["Main","Panel","Trim","Metal","Detail","Boot","Net","Belt","Stocking"];function va(t,e,o){let r=ba[t].map(([c,d],u)=>({label:c,base:d,id:e+"Dye"+ya[u],name:"dye"+ya[u],value:new xa.Color})),i=Object.fromEntries(r.map(c=>[c.name,{value:c.value}])),n=r.map(c=>"uniform vec3 "+c.name+";").join(`
`)+`
`,s=Object.fromEntries(r.map(c=>[c.id,""])),l=c=>/^#[0-9a-f]{6}$/i.test(c);function a(c,d){let u=zr[t][d]?.split(" ")||[];for(let[f,h]of r.entries()){let p=c[h.id]||(u[f-1]?"#"+u[f-1]:h.base)||o[d];h.value.set(p),h.input&&(h.input.value!==p&&(h.input.value=p),h.input.parentElement.classList.toggle("changed",!!c[h.id]))}return r[0].value}return a({},0),{reset:s,apply:a,uniforms:i,load(c,d){for(let u of r)c[u.id]=l(d[u.id])?d[u.id]:""},install(c){let d=c.onBeforeCompile;c.onBeforeCompile=function(u,f){d.call(this,u,f),Object.assign(u.uniforms,i),u.fragmentShader=n+u.fragmentShader}},mount(c,d,u){c.querySelectorAll("div button").forEach((h,p)=>{let g=zr[t][p]?.split(" ")||[],m=g[0]?"#"+g[0]:r[1].base,x=g[1]?"#"+g[1]:r[2].base;h.style.background="linear-gradient(130deg,"+o[p]+" 52%,"+m+" 53% 78%,"+x+" 79%)"});let f=document.createElement("details");f.className="dyeParts",f.innerHTML='<summary>\u5206\u90E8\u4EF6\u8C03\u8272</summary><ul></ul><button type="button">\u6062\u590D\u5F53\u524D\u914D\u8272</button>';for(let h of r){let p=document.createElement("li"),g=document.createElement("label");g.textContent=h.label;let m=h.input=document.createElement("input");m.type="color",m.setAttribute("aria-label",h.label),m.oninput=()=>d({[h.id]:m.value},!1),m.onchange=()=>{d({[h.id]:m.value},!1),u()},g.prepend(m);let x=document.createElement("button");x.type="button",x.title="\u8FD8\u539F"+h.label,x.setAttribute("aria-label",x.title),x.textContent="\u21BA",x.onclick=()=>d({[h.id]:""}),p.append(g,x),f.querySelector("ul").append(p)}f.querySelector(":scope > button").onclick=()=>d({...s,[e]:!0}),c.append(f)}}}import*as bi from"../island/three.module.min.js";function Ma(t){let e=new bi.MeshStandardMaterial({side:bi.DoubleSide,roughness:.38});return e.customProgramCacheKey=()=>"trim"+t,e.onBeforeCompile=o=>{let r=`varying vec3 ribbon;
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
   diffuseColor.rgb=mix(diffuseColor.rgb,dyeMetal,gilt);`),Ye(o,"satin","gilt")},e}import*as je from"../island/three.module.min.js";import*as vi from"../island/three.module.min.js";var{smoothstep:wo,lerp:Hr,clamp:Wr}=vi.MathUtils,pt=()=>new vi.Vector3;function wa(t){if(!["Moto jacket","Azure dress","Onyx dress"].includes(t.name))return;let e=t.name==="Moto jacket",o=t.name==="Onyx dress",{position:r,tailorRest:i,weave:n}=t.geometry.attributes,s=e?121:144,l=6,a=e?21:24,c=r.clone(),d=v=>e?n.getY(v):i.getY(v)*1e3,u=e?3:19,f=u+1;for(;f*s<r.count&&d(f*s)<(e?1177:1190);)f++;let h=[],p=[];for(let v=0;v<a;v++){let b=u*s+v*l,y=f*s+v*l;h.push({start:b,end:y,length:0,ratio:1})}let g=pt(),m=pt();for(let v=u+1;v<f;v++)for(let b=0;b<s;b++){let y=v*s+b,w=d(y),S=i.getX(y),T=i.getZ(y)+.016,R=Math.atan2(S,T),P=Math.abs(Math.sin(R)),k=e?wo(Math.min(b,s-1-b),2,17):wo(P,.12,.76),O=wo(w,1070,1102)*(1-wo(w,1144,e?1174:1189)),L=k*O*(.42+.58*P);if(!L)continue;let C=w-1125+15*Math.sin(2*R+.45)+6*Math.sin(3*R-.4),V=(U,B)=>Math.exp(-(((C-U)/B)**2)),_=e?V(-5,14)+.45*V(34,11):V(-14,7)+.76*V(11,6)+.34*V(33,8),I=Math.floor(b/l);p.push({i:y,s:I,next:(I+1)%a,f:b%l/l,mask:L,wave:_,dx:Math.sin(R),dz:Math.cos(R)})}function x(){c.copyArray(r.array);for(let v of h)v.length=Math.max(.001,g.fromBufferAttribute(c,v.start).distanceTo(m.fromBufferAttribute(c,v.end)));for(let v of p){let b=v.i%s+u*s,y=v.i%s+f*s,w=(c.getY(v.i)-c.getY(b))/Math.max(.001,c.getY(y)-c.getY(b)),S=(Hr(c.getX(b),c.getX(y),w)-c.getX(v.i))*v.dx+(Hr(c.getZ(b),c.getZ(y),w)-c.getZ(v.i))*v.dz;v.bridge=Wr(S*.23,0,.003)}}function M(){for(let v of h)t.applyBoneTransform(v.start,g.fromBufferAttribute(c,v.start)),t.applyBoneTransform(v.end,m.fromBufferAttribute(c,v.end)),v.ratio=g.distanceTo(m)/v.length;for(let v of p){let b=Hr(h[v.s].ratio,h[v.next].ratio,v.f),y=1-wo(b,.83,1.015),w=wo(b,.99,1.12),S=(e?.0055:o?.0026:.0041)*(.18+.82*y)*(1-w),T=v.mask*(S*v.wave+w*v.bridge);r.setX(v.i,c.getX(v.i)+T*v.dx),r.setZ(v.i,c.getZ(v.i)+T*v.dz)}e&&(r.needsUpdate=!0,t.geometry.computeVertexNormals())}return{mesh:t,fit:x,update:M}}function _a(t,e,o,r,i,n,s){let{position:l}=t.geometry.attributes,a=pt(),c=pt(),d=pt(),u=pt(),f=pt(),h=pt(),p=pt(),g=pt(),m=pt(),x=0,M=0,v=!1,b=!1,y=!1;return{reset(){v=!1},update(w,S,T,R){if(!v||S||w>.15)v=!0,b=!1,y=!1,M=0;else if(!w)return;a.fromBufferAttribute(l,e),h.copy(a).add(r),p.copy(a).add(i),t.applyBoneTransform(e,a),t.applyBoneTransform(e,h).sub(a).normalize(),t.applyBoneTransform(e,p).sub(a).normalize(),f.set(0,-9.81,0),b&&w>0&&(u.subVectors(a,c).multiplyScalar(1/Math.max(.001,w)),y&&f.addScaledVector(g.subVectors(d,u).clampLength(0,w*12),.55/w),y=!0,d.copy(u)),c.copy(a);let P=Wr(Math.atan2(f.dot(h),Math.max(2,-f.dot(p))),-.77,.77);if(!b)x=P,b=!0;else{let k=Math.ceil(w*120),O=w/k;for(let L=0;L<k;L++)M+=(370*Math.sin(P-x)-13*M)*O,x=Wr(x+M*O,-.88,.88)}m.fromBufferAttribute(l,e);for(let k=n;k<s;k++)g.fromArray(R,k*3).applyAxisAngle(o,x).add(m),T.setXYZ(k,g.x,g.y,g.z)}}}var At=()=>new je.Vector3,Ta=Math.PI*2,jr=je.MathUtils.smoothstep;function Aa(t){if(!["Moto sleeve","Onyx sleeve","Azure sleeve"].includes(t.name))return;let{position:e,weave:o,skinIndex:r,skinWeight:i}=t.geometry.attributes,n=80,s=x=>{let M=0;for(let v=n;v<o.count;v+=n)Math.abs(o.getY(v)-x)<Math.abs(o.getY(M)-x)&&(M=v);return M},l=s(281),a=s(411),c=new Set;for(let x of[l,a])for(let M=x;M<x+n;M+=5)for(let v=0;v<4;v++)i.getComponent(M,v)>0&&c.add(t.skeleton.bones[r.getComponent(M,v)]);let d=e.clone(),u=At(),f=At(),h=new Float32Array(16),p=new Float32Array(16),g=[],m=t.name==="Moto sleeve";for(let x=l+n;x<a;x++){let M=o.getX(x),v=o.getY(x),b=(v-334)*(m?.176:.106)+1.24*Math.sin(M+.57)+.35*Math.cos(3*M),y=(.5+.5*Math.cos(b))**2,w=(m?.0048:.0056)*y*jr(v,280,321)*(1-jr(v,377,412));g.push({i:x,dy:w*Math.sin(M),dz:w*Math.cos(M)})}return{fit(){d.copyArray(e.array),p.fill(-1)},update(){if(!t.visible)return;for(let M of c)M.updateWorldMatrix(!0,!1);let x=!1;for(let M=0;M<16;M++){let v=l+M*5,b=a+M*5;u.fromBufferAttribute(d,v),f.fromBufferAttribute(d,b);let y=u.distanceTo(f);t.applyBoneTransform(v,u),t.applyBoneTransform(b,f),h[M]=u.distanceTo(f)/Math.max(.001,y)}for(let M=0;M<16;M++){let v=Math.fround(jr(h[(M+8)%16]-h[M],.035,.65));x||=v!==p[M],p[M]=v}if(x){for(let{i:M,dy:v,dz:b}of g){let y=Math.floor(M%n/5),w=je.MathUtils.lerp(p[y],p[(y+1)%16],M%5/5);e.setXYZ(M,d.getX(M),d.getY(M)+v*w,d.getZ(M)+b*w)}e.needsUpdate=!0,t.geometry.computeVertexNormals()}}}}function Sa(t,e){let o=t.name;if(!["Moto lapel","Moto jacket","Moto sleeve","Azure sleeve","Onyx sleeve"].includes(o))return;let r=t.geometry;r.computeVertexNormals();let{tailorRest:i,position:n,normal:s,weave:l}=r.attributes,a=y=>At().fromBufferAttribute(i,y),c=y=>At().fromBufferAttribute(s,y).normalize(),d=new Map,u=[];function f(y){return d.has(y)||d.set(y,{offset:[],index:[],source:[]}),d.get(y)}function h(y,w,S){y.source.push(w),y.offset.push(S.x*.001,S.y*.001,S.z*.001)}function p(y,w,S,T,R){for(let P=0;P<T-+!R;P++)for(let k=0;k<S;k++){let O=w+P*S,L=w+(P+1)%T*S,C=(k+1)%S;y.index.push(O+k,O+C,L+k,L+k,O+C,L+C)}}function g(y,w,S,T=!0){let R=f(S),P=R.source.length,k=y.length;for(let O=0;O<k;O++){let L=y[O],C=y[O+1]??(T?y[0]:L),V=y[O-1]??(T?y[k-1]:L),_=a(C).sub(a(V)).normalize(),I=c(L),U=At().crossVectors(_,I).normalize();I.crossVectors(U,_);for(let B=0;B<8;B++){let W=Ta*B/8;h(R,L,At().addScaledVector(I,w*(.19+Math.cos(W))).addScaledVector(U,w*Math.sin(W)))}}p(R,P,8,k,T)}let m="dyeMetal";function x(y,w,S=!1){let T=f(m),R=T.source.length,P=c(y),k=At().crossVectors(new je.Vector3(0,1,0),P).normalize(),O=At().crossVectors(P,k),L=[[1,-.65],[1,.65],[.86,1.35],[.65,1.42],[.55,1.05],[.03,1.18]];for(let[_,I]of L)for(let U=0;U<16;U++){let B=Ta*U/16;h(T,y,At().addScaledVector(P,I).addScaledVector(k,w*_*Math.cos(B)).addScaledVector(O,w*_*Math.sin(B)))}if(p(T,R,16,L.length,!1),!S)return;let C=[[0,0],[-3,-1],[-4,-14],[-3,-18],[3,-18],[4,-14],[3,-1]],V=T.source.length;for(let[_,I]of C)for(let[U,B]of[[1,1.4],[1,2.7],[.87,3.25],[.57,3.25],[.46,2.8],[.46,1.4]])h(T,y,At().addScaledVector(k,_*U).addScaledVector(O,(I+9)*U-9).addScaledVector(P,B-I*.13));p(T,V,6,C.length,!0),u.push(_a(t,y,P,k,O,V,T.source.length))}let M=y=>Array.from({length:80},(w,S)=>y*80+S);if(o==="Moto lapel"){g(Array.from({length:25},(y,w)=>w*25+24),1.35,"dyePanel",!1);for(let[y,w,S]of[[39,1290,4],[36,1343,4],[15,1321,3],[20,1371,3],[31,1361,2.6],[38,1354,2.3]]){let T=1/0,R;for(let P=0;P<l.count;P++){let k=(l.getX(P)*52-y)**2+(l.getY(P)-w)**2;k<T&&(T=k,R=P)}x(R,S)}}else if(o==="Moto jacket"){g(Array.from({length:121},(S,T)=>T),1.65,"dyeTrim",!1);let y=1089,w=0;for(;l.getZ(y+w)<24;)w++;for(let S of[y+w,y+120-w])x(S,3.9,!0)}else o==="Moto sleeve"?(g(M(37),1.6,"dyeMain"),g(M(6),1.25,"dyePanel")):o==="Azure sleeve"?(g(M(19),1.65,"dyePanel"),g(M(18),.92,m),g(M(0),1.25,"dyePanel")):(g(M(23),1.25,"dyeNet"),g(M(41),1.35,"dyeNet"));let v=[];for(let[y,{offset:w,index:S,source:T}]of d){let R=new je.BufferGeometry,P=new je.Float32BufferAttribute(w,3);R.setIndex(S),R.setAttribute("position",P);for(let C of["skinWeight","skinIndex","weave"]){let V=r.attributes[C],_=new je.BufferAttribute(new V.array.constructor(T.length*V.itemSize),V.itemSize);for(let I=0;I<T.length;I++)_.copyAt(I,V,T[I]);R.setAttribute(C,_)}let k=y===m,O=new je.MeshStandardMaterial({side:je.DoubleSide,metalness:k?.82:0,roughness:k?.25:.45,stencilWrite:!0,stencilRef:1,stencilZPass:je.ReplaceStencilOp});O.color=e.uniforms[y].value;let L=new je.SkinnedMesh(R,O);L.name=o+" "+y+" binding",L.bind(t.skeleton,t.bindMatrix),L.frustumCulled=!1,L.renderOrder=t.renderOrder,t.add(L),k&&u.length&&(t.userData.swingPulls=(C,V)=>{for(let _ of u)_.update(C,V,P,w);P.needsUpdate=!0,R.computeVertexNormals()}),v.push(()=>{for(let C=0;C<T.length;C++){let V=T[C]*3;for(let _=0;_<3;_++)P.array[3*C+_]=n.array[V+_]+w[3*C+_]}P.needsUpdate=!0,R.computeVertexNormals()})}let b=()=>{for(let y of v)y();for(let y of u)y.reset()};return b(),b}import*as nt from"../island/three.module.min.js";var St=()=>new nt.Vector3,Go=nt.MathUtils.smoothstep;function xu(t){let{skinIndex:e,skinWeight:o}=t.attributes,r=144;for(let i=0;i<5;i++){let n=[];for(let s=0;s<r;s++){let l=new Map;for(let a=-6;a<=6;a++){let c=i*r+(s+a+r)%r;for(let d=0;d<4;d++){let u=e.getComponent(c,d),f=o.getComponent(c,d)*(7-Math.abs(a));l.set(u,(l.get(u)||0)+f)}}n.push([...l].sort((a,c)=>c[1]-a[1]).slice(0,4))}n.forEach((s,l)=>{let a=s.reduce((c,d)=>c+d[1],0);for(let c=0;c<4;c++)e.setComponent(r*i+l,c,s[c]?.[0]||0),o.setComponent(r*i+l,c,(s[c]?.[1]||0)/a)})}}function La(t,e){let o=t.name==="Gathered sleeve",r=t.geometry,{position:i,skinIndex:n,skinWeight:s,weave:l}=r.attributes,a=i.clone(),c=o?80:144,d=8,u=c/d,f=o?[5,9,13,17,21,25,28,30]:[2,6,10,14];if(!o)xu(r);else{let L=i.getX(0)>0?"left":"right",C=I=>t.skeleton.bones.indexOf(e.humanoid.getRawBoneNode(L+I)),V=C("LowerArm"),_=C("Hand");for(let I=0;I<i.count;I++){let U=l.getY(I)*4.5;if(U<505)continue;let B=.84*Go(U,528,605);n.setXYZW(I,V,_,0,0),s.setXYZW(I,1-B,B,0,0)}}let{bones:h,boneInverses:p}=t.skeleton,g=new Map,m=[];for(let L of f)for(let C=0;C<u;C++){let V=L*c+C*d;for(let _=0;_<4;_++)g.set(n.getComponent(V,_),new nt.Matrix4);m.push({i:V,last:St(),speed:St(),force:St(),offset:St(),velocity:St(),local:St(),frame:new nt.Matrix4,spring:St()})}let x=[];for(let L=0;L<f.length;L++)for(let C=0;C<u;C++){let V=L*u+C;x.push([m[V],m[L*u+(C+1)%u],175]),L&&x.push([m[V],m[V-u],240])}let M=[];for(let L=0;L<i.count;L++){let C=Math.floor(L/c),V=L%c,_=l.getY(L)*4.5,I=o?Go(_,185,309)*(1-Go(_,518,565)):1-Go(_,965,1084);if(!I)continue;let U=0;for(;U<f.length-2&&C>f[U+1];)U++;let B=nt.MathUtils.clamp((C-f[U])/(f[U+1]-f[U]),0,1),W=U*u+Math.floor(V/d),F=U*u+(Math.floor(V/d)+1)%u,q=2*Math.PI*V/c,D=_+9*Math.cos(q),z=o?.005*(Math.exp(-(((D-329)/16)**2))+.72*Math.exp(-(((D-370)/14)**2))):0;M.push({i:L,fold:z,mobility:I,t:B,u:V%d/d,a:W,b:F,radial:o?new nt.Vector3(0,Math.sin(q),Math.cos(q)):new nt.Vector3(Math.sin(q),0,Math.cos(q))})}let v=St(),b=St(),y=St(),w=new nt.Matrix3,S=o?.01:.008,T=o?2.2:1.45,R=o?615:490,P=!0,k=!1;function O(L,C){if(!t.visible){P=!0;return}let V=C||P||L>.21;if(!(!V&&!L)){P=!1,V&&(k=!1);for(let[_,I]of g)I.multiplyMatrices(h[_].matrixWorld,p[_]).multiply(t.bindMatrix);for(let _ of m){let{i:I,frame:U,last:B,speed:W,offset:F,velocity:q,force:D}=_,z=U.elements;z.fill(0);for(let Q=0;Q<4;Q++){let ie=s.getComponent(I,Q);if(!ie)continue;let Z=g.get(n.getComponent(I,Q)).elements;for(let G=0;G<16;G++)z[G]+=Z[G]*ie}v.fromBufferAttribute(a,I).applyMatrix4(U),V?(q.setScalar(0),W.setScalar(0),F.set(0,-T/R,0)):(b.subVectors(v,B).multiplyScalar(1/Math.max(L,.001)),k||W.copy(b),D.subVectors(W,b).multiplyScalar((1-Math.exp(-L*28))/L).clampLength(0,35).multiplyScalar(o?.36:.42),D.y-=T,W.lerp(b,1-Math.exp(-L*28))),B.copy(v)}if(!V){k=!0;let _=Math.ceil(L*120),I=L/_;for(let U=0;U<_;U++){for(let B of m)B.spring.copy(B.force).addScaledVector(B.offset,-R).addScaledVector(B.velocity,-26);for(let[B,W,F]of x)y.subVectors(W.offset,B.offset).multiplyScalar(F),B.spring.add(y),W.spring.sub(y);for(let B of m)B.velocity.addScaledVector(B.spring,I),B.offset.addScaledVector(B.velocity,I),B.offset.lengthSq()>S*S&&(B.offset.setLength(S),B.velocity.addScaledVector(B.offset,-Math.max(0,B.offset.dot(B.velocity))/(S*S)))}}for(let _ of m)w.setFromMatrix4(_.frame).invert(),_.local.copy(_.offset).applyMatrix3(w).clampLength(0,S);if(o)for(let _=0;_<m.length;_+=u){let I=0;for(let U=_;U<_+u;U++){let B=m[_?U-u:U],W=m[_+u<m.length?U+u:U],F=v.fromBufferAttribute(a,B.i).distanceTo(b.fromBufferAttribute(a,W.i));m[U].stretch=B.last.distanceTo(W.last)/Math.max(.001,F),I+=m[U].stretch/u}for(let U=_;U<_+u;U++)m[U].compression=Go(1-m[U].stretch/Math.max(.001,I),.04,.35)}for(let{i:_,a:I,b:U,u:B,t:W,mobility:F,radial:q,fold:D}of M){if(y.lerpVectors(m[I].local,m[U].local,B),b.lerpVectors(m[I+u].local,m[U+u].local,B),y.lerp(b,W),D>1e-5){let Q=m[I].compression*(1-B)+m[U].compression*B,ie=m[I+u].compression*(1-B)+m[U+u].compression*B;y.addScaledVector(q,D*(Q*(1-W)+ie*W))}let z=y.dot(q);y.addScaledVector(q,Math.max(0,(o?-.0025:-7e-4)-z)),o||(y.y=nt.MathUtils.clamp(y.y,-.007,.004),y.addScaledVector(q,Math.max(0,y.y)*.56)),v.fromBufferAttribute(a,_).addScaledVector(y,F),i.setXYZ(_,v.x,v.y,v.z)}i.needsUpdate=!0,r.computeVertexNormals()}}return{update:O,fit(){a.copyArray(i.array),P=!0}}}import*as Lt from"../island/three.module.min.js";function Ra(t,e){let o=Lt.MathUtils.smoothstep,r=81,i=69,n=new Float32Array(r*i),s=d=>40+d*250,l=d=>(d-1.11)*250;for(let d=0;d<e.length;d+=3){if(e[d+2]<.055)continue;let u=s(e[d]),f=l(e[d+1]);if(!(u<0||f<0||u>=r||f>=i))for(let h=Math.max(0,Math.ceil(f-4));h<=Math.min(i-1,f+4);h++)for(let p=Math.max(0,Math.ceil(u-4));p<=Math.min(r-1,u+4);p++){let g=h*r+p;n[g]=Math.max(n[g],e[d+2]-77e-5*((u-p)**2+(f-h)**2))}}let a=new Float32Array(t.length/3);for(let d=0;d<a.length;d++){let u=s(t[d*3]),f=l(t[d*3+1]),h=t[d*3+2];if(u<1||f<1||u>=r-1||f>=i-1||h<.045)continue;let p=Math.round(f)*r+Math.round(u);a[d]=Math.max(0,n[p]+.005-h)*o(h,.045,.084)*(1-o(Math.abs(t[d*3]),.095,.133))}let c=144;for(let d=0;d<9;d++){let u=a.slice();for(let f=c;f<a.length-c;f++){let h=f%c===0?f+c-1:f-1,p=f%c===c-1?f-c+1:f+1;a[f]=Math.max(u[f]*.97,(u[h]+u[p]+u[f-c]+u[f+c])*.25)}}for(let d=0;d<a.length;d++)t[3*d+2]+=a[d]}function Pa(t,e){let o=t.geometry.attributes,r=e.geometry.attributes,i=t.name==="Moto lapel",n=new Uint16Array(o.position.count);for(let s=0;s<n.length;s++){let l=i?9+Math.floor(s/25):1+Math.floor(s/121),a=o.weave.getZ(s);n[s]=l*144+Math.floor(a);let c=l*144+Math.round(a);for(let d of["skinWeight","skinIndex"])o[d].copyAt(s,r[d],c)}return()=>{let s=r.position.array,l=r.tailorRest.array;for(let a=0;a<n.length;a++){let c=o.weave.getZ(a)%1;for(let u=0;u<3;u++){let f=3*n[a]+u;o.position.array[3*a+u]=o.tailorRest.array[3*a+u]+Lt.MathUtils.lerp(s[f]-l[f],s[f+3]-l[f+3],c)}let d=o.weave.getY(a);if(d>1350){let u=Lt.MathUtils.smoothstep,f=u(Math.abs(o.tailorRest.getX(a)),.026,.062),h=u(d,1350,1378),p=u(d,1381,1394);o.position.array[3*a+1]+=.0045*h*f+.003*p,o.position.array[3*a]+=.006*p*f*Math.sign(o.tailorRest.getX(a))}}o.position.needsUpdate=!0}}var bu={belt:`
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
 `};function Ea(t){let e=t.slice(5),o=e==="rib",r=new Lt.MeshStandardMaterial({side:o?Lt.FrontSide:Lt.DoubleSide,roughness:o?.91:.43,transparent:o,depthWrite:!o});return r.customProgramCacheKey=()=>t,r.onBeforeCompile=i=>{let n=`varying vec3 coord,panel; varying vec2 arc;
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
   ${bu[e]}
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
   #include <opaque_fragment>`),Ye(i,o?"mesh":"leather","alloy",{jacket:"waist",sleeve:"elbow",shorts:"hip"}[e]),o||(i.fragmentShader=i.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
 roughnessFactor+=.16*ivory-.075*accent;`)),e==="shorts"&&(i.fragmentShader=i.fragmentShader.replace("#include <normal_fragment_begin>",`roughnessFactor+=.145*riseMask;
#include <normal_fragment_begin>`))},r}import*as qe from"../island/three.module.min.js";var _o;function vu(){if(_o)return _o;let t=document.createElement("canvas");t.width=2048,t.height=1024;let e=t.getContext("2d");e.translate(1024,1024),e.scale(2.56,-1024/340);function o(s,l,a){let c=e.createRadialGradient(s-a*.3,l+a*.35,.1,s,l,a);c.addColorStop(0,"#fffef3"),c.addColorStop(.68,"#ffeabc"),c.addColorStop(1,"#ab824e"),e.fillStyle=c,e.beginPath(),e.arc(s,l,a,0,2*Math.PI),e.fill()}function r(s,l,a,c,d,u){e.save(),e.translate(s,l),e.rotate(a),e.beginPath(),e.moveTo(0,0),e.bezierCurveTo(-c,d*.5,-c*.75,d,0,d),e.bezierCurveTo(c*.75,d,c,d*.5,0,0),e.fillStyle=u,e.fill(),e.strokeStyle="#bb9564",e.lineWidth=.32,e.stroke(),e.beginPath(),e.moveTo(0,0),e.lineTo(0,d*.84),e.stroke(),e.restore()}function i(s,l,a){for(let c=0;c<5;c++)r(s,l,c*1.25664+s,a*.55,a,"#fffcef");o(s,l,a*.32)}function n(s,l,a,c){let d=u=>s+c*u+6*Math.sin(u*7);e.beginPath();for(let u=0;u<=32;u++)e.lineTo(d(u/32),l+a*u/32);e.strokeStyle="#edd7a2",e.lineWidth=.83,e.stroke();for(let u=1;u<=9;u++){let f=u/10,h=u%2?1:-1,p=d(f),g=l+a*f;r(p,g,h*.93,2.65,8,"#e5f4da"),u%3===0?i(p+4*h,g+2,6):o(p+5*h,g+3,1.25)}i(d(1),l+a,7.6)}for(let s of[1,-1]){e.save(),e.scale(s,1);for(let l of[0,180,300]){n(l+13,41,94,43),n(l+75,91,91,-34),n(l+76,210,70,41);for(let a=0;a<6;a++)i(l+13+a*23,267+14*Math.sin(a*.65),3+a%3)}n(103,82,86,11),n(15,183,41,31),e.restore()}for(let s of[42,72,102,132,162,192])o(0,s,2.1);return _o=new qe.CanvasTexture(t),_o.colorSpace=qe.SRGBColorSpace,_o.anisotropy=8,_o}function Ca(t){let e=t.startsWith("Iris tier"),o=t==="Iris dress",r=t==="Iris boot",i=new qe.MeshStandardMaterial({side:qe.DoubleSide,roughness:r?.43:.51,metalness:.035,transparent:e,depthWrite:!e});return i.customProgramCacheKey=()=>t,i.onBeforeCompile=n=>{let s=`varying vec4 lace;
`;n.vertexShader=s+`attribute vec3 weave;
`+n.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   lace=vec4(sin(weave.x),cos(weave.x),weave.yz);`),o&&(n.uniforms.brocade={value:vu()}),n.fragmentShader=s+`uniform sampler2D brocade;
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
   relief+=.35*piping;`),Ye(n,r?"leather":"satin","piping*.48")},i}function ka(t,e,o,r){let{position:i,weave:n}=t.geometry.attributes,s=e.geometry.attributes.position.array,l=e.geometry.attributes.tailorRest.array,a=new Float32Array(i.array.length),c=new Uint32Array(i.count);for(let m=0;m<i.count;m++){let x=n.getZ(m),M=c[m]=3*(Math.floor(x)*144+m%144),v=x%1;for(let b=0;b<3;b++)a[m*3+b]=i.array[m*3+b]-qe.MathUtils.lerp(l[M+b],l[M+432+b],v)}let d=r?.geometry.attributes,u=new Map;if(d)for(let m=0;m<i.count;m++){let x=n.getZ(m),M=m%144;for(;M+144<d.position.count&&d.weave.getZ(M+144)<x;)M+=144;if(M+144>=d.position.count)continue;let v=d.weave.getZ(M),b=d.weave.getZ(M+144);x>=v&&b>v&&u.set(m,[M,(x-v)/(b-v)])}let f=new qe.Vector3,h=new qe.Vector3,p=new qe.Vector3,g=new qe.Vector3;return()=>{for(let m=0;m<i.count;m++){let x=c[m],M=n.getZ(m)%1,v=qe.MathUtils.lerp(s[x],s[x+432],M),b=qe.MathUtils.lerp(s[x+1],s[x+433],M),y=qe.MathUtils.lerp(s[x+2],s[x+434],M),w=o(v,b,y);h.set(v,b,y),f.fromArray(a,3*m);let S=f.length();if(p.copy(h).addScaledVector(f,w),u.has(m)&&S>.001){let[T,R]=u.get(m);g.fromBufferAttribute(d.position,T).lerp(f.fromBufferAttribute(d.position,T+144),R),f.fromArray(a,3*m).normalize();let P=g.sub(p).dot(f)+.0022*qe.MathUtils.smoothstep(S,.001,.012);P>0&&p.addScaledVector(f,Math.min(P,.016))}i.setXYZ(m,p.x,p.y,p.z)}i.needsUpdate=!0,Mo(t.geometry)}}import*as Rt from"../island/three.module.min.js";var Xt;function Mu(){if(Xt)return Xt;let t=document.createElement("canvas");t.width=t.height=1024;let e=t.getContext("2d");for(let o=0;o<8;o++)for(let r=0;r<8;r++){let i=17.3*o+r*73.41;if(e.save(),e.translate(128*(r+(o%2?.64:.36))+16*Math.sin(i),128*(o+.5)+26*Math.cos(1.47*i)),e.rotate(.62*Math.sin(i*7)),e.scale(.86+.12*Math.sin(i*5),.86+.09*Math.cos(i)),(o+r)%3!==0){e.save(),e.translate(31,28),e.rotate(i);for(let s=0;s<5;s++)e.rotate(Math.PI*.4),e.fillStyle="#e9a6a0",e.beginPath(),e.ellipse(0,5,2.7,4.9,0,0,Math.PI*2),e.fill();e.fillStyle="#b37a45",e.beginPath(),e.arc(0,0,2.8,0,Math.PI*2),e.fill(),e.restore()}let n=e.createRadialGradient(-8,-8,2,1,1,28);n.addColorStop(0,"#ffb6a0"),n.addColorStop(.58,"#ee6b68"),n.addColorStop(1,"#bd394f"),e.fillStyle=n,e.beginPath(),e.moveTo(0,28),e.bezierCurveTo(-13,24,-35,-18,-9,-19),e.quadraticCurveTo(0,-17,9,-19),e.bezierCurveTo(35,-18,13,24,0,28),e.fill(),e.fillStyle="#ffe3a4";for(let s=0;s<4;s++)for(let l=0;l<5-s;l++)e.beginPath(),e.ellipse((l-(4-s)/2)*7,-7+8*s,1,1.9,.1,0,Math.PI*2),e.fill();for(let s=-2;s<=2;s++)e.save(),e.translate(0,-16),e.rotate(s*.97+.16),e.fillStyle=s%2?"#557841":"#839e55",e.beginPath(),e.moveTo(0,0),e.quadraticCurveTo(-8,-8,0,-16),e.quadraticCurveTo(8,-7,0,0),e.fill(),e.strokeStyle="#b0bc78",e.lineWidth=.85,e.beginPath(),e.moveTo(0,0),e.lineTo(0,-13),e.stroke(),e.restore();e.restore()}return Xt=new Rt.CanvasTexture(t),Xt.colorSpace=Rt.SRGBColorSpace,Xt.wrapS=Xt.wrapT=Rt.RepeatWrapping,Xt.anisotropy=8,Xt}function Ia(t){let e=new Rt.MeshStandardMaterial({side:Rt.DoubleSide,roughness:.78});return e.customProgramCacheKey=()=>t,e.onBeforeCompile=o=>{let r=`varying vec4 cloth;
`;o.vertexShader=r+`attribute vec3 weave;
`+o.vertexShader.replace("#include <begin_vertex>",`
   #include <begin_vertex>
   cloth=vec4(sin(weave.x),cos(weave.x),weave.y,weave.z);`);let i=t==="Berry dress";i&&(o.uniforms.berryPrint={value:Mu()}),o.fragmentShader=r+`uniform sampler2D berryPrint;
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
   diffuseColor.rgb*=gain*(gl_FrontFacing?1.:.59);`),Ye(o)},e}import*as ot from"../island/three.module.min.js";var mt=36,Pt=144,qt=15,ao=2,Me=()=>new ot.Vector3,Ge=ot.MathUtils.smoothstep;function wu(t){let e=t.some(g=>g.name==="Azure shorts"),o=48,r=e?35:29,i=.01,n=e?.74:.8,s=new Float32Array(o*r),l=Me(),a=Me(),c=t[0].skeleton.bones.map(()=>new ot.Matrix4),d=[];function u(g){let{position:m,cosmeticRest:x,skinWeight:M,skinIndex:v}=g.geometry.attributes,b=[];for(let y=0;y<m.count;y++){let w=(x??m).getY(y);w>n-.01&&w<1.085&&b.push(y)}return{mesh:g,position:m,indices:b,skinWeight:M,skinIndex:v}}let f=(g,m)=>o*(1+Math.atan2(g,m)/(Math.PI*2));function h(g){for(s.fill(0);d.length<t.length;)d.push(u(t[d.length]));for(let{mesh:m,position:x,indices:M,skinWeight:v,skinIndex:b}of d){if(!m.visible)continue;let y=m.skeleton;c.forEach((w,S)=>w.multiplyMatrices(g,y.bones[S].matrixWorld).multiply(y.boneInverses[S]).multiply(m.bindMatrix));for(let w of M){Wo(m.geometry.attributes,w,c,l);let S=Math.round((l.y-n)/i);if(S<0||S>=r)continue;let T=l.z+.02,R=Math.round(f(l.x,T)),P=Math.sqrt(l.x*l.x+T*T);for(let k=-2;k<=2;k++)if(S+k>=0&&S+k<r)for(let O=-1;O<=1;O++){let L=(S+k)*o+(R+O)%o;s[L]=Math.max(s[L],P-.004*k*k-.008*O*O)}}}}function p(g,m){let x=(g.y-n)/i;if(x<=0||x>=r-1)return;let M=g.z+.02,v=f(g.x,M),b=Math.floor(v),y=Math.floor(x),w=b%o,S=(w+1)%o,T=y*o,R=v-b,P=s[T+w]*(1-R)+s[T+S]*R,k=s[T+w+o]*(1-R)+s[T+S+o]*R,O=Math.sqrt(g.x*g.x+M*M),L=P+(k-P)*(x-y)+m-O;if(L>0&&O>.01){let C=L/O*Ge(x,0,e?3:5)*(1-Ge(x,r-5,r-2));g.x+=g.x*C,g.z+=M*C}}return{sample:h,project:p}}function _u(t,e){let o=new Map,r=new Int32Array(t.length),i=[],n=new ot.Triangle,s=Me(),l=Me(),a=Me(),c=Me();for(let u=ao;u<qt;u++)for(let f=0;f<mt;f++){let h=e(u,f),p=e(u,f+1),g=e(u+1,f),m=e(u+1,f+1);i.push([h,p,m,u,f],[h,m,g,u,f])}let d=(u,f,h)=>u+1024*(f+1024*h);return u=>{let f=.054*u,h=.006*u,p=g=>Math.floor(g/f);o.clear();for(let g=0;g<t.length;g++){let{p:m}=t[g],x=d(p(m.x),p(m.y),p(m.z));r[g]=o.get(x)??-1,o.set(x,g)}for(let[g,m,x,M,v]of i){n.a=g.p,n.b=m.p,n.c=x.p;let b=p(Math.min(g.p.x,m.p.x,x.p.x)-h),y=p(Math.max(g.p.x,m.p.x,x.p.x)+h),w=p(Math.min(g.p.y,m.p.y,x.p.y)-h),S=p(Math.max(g.p.y,m.p.y,x.p.y)+h),T=p(Math.min(g.p.z,m.p.z,x.p.z)-h),R=p(Math.max(g.p.z,m.p.z,x.p.z)+h);if(!((y-b+1)*(S-w+1)*(R-T+1)>256))for(let P=b;P<=y;P++)for(let k=w;k<=S;k++)for(let O=T;O<=R;O++)for(let L=o.get(d(P,k,O))??-1;L>=0;L=r[L]){let C=Math.floor(L/mt)+ao-M,V=(L%mt-v+mt)%mt;if(C>=-1&&C<=2&&(V<=2||V===mt-1))continue;let _=t[L];n.closestPointToPoint(_.p,s),l.subVectors(_.p,s);let I=l.lengthSq();if(!(I<h*h&&I>1e-14)||!n.getBarycoord(s,a))continue;let U=a.x,B=a.y,W=a.z,F=_.w+g.w*U*U+m.w*B*B+x.w*W*W;if(F<.1)continue;c.copy(_.old).addScaledVector(g.old,-U).addScaledVector(m.old,-B).addScaledVector(x.old,-W);let q=c.dot(l)<0?-1:1;l.multiplyScalar(.68*(q*h/Math.sqrt(I)-1)/F),_.p.addScaledVector(l,_.w),g.p.addScaledVector(l,-U*g.w),m.p.addScaledVector(l,-B*m.w),x.p.addScaledVector(l,-W*x.w)}}}}function Va(t,e,o,r){let i=/^(Star|Scholar|Sun|Kimono|Resort|Royal|Onyx|Azure) dress$/.test(e.name),n=e.name==="Kimono dress"||e.name==="Scholar dress",s=n||e.name==="Sun dress"||e.name==="Onyx dress",l=Me(),a=Me(),c=wu(r),d=N=>t.humanoid.getRawBoneNode(N),u=d("hips"),f=e.skeleton,h=f.boneInverses[f.bones.indexOf(u)],p=e.geometry.attributes.position,g=e.geometry.attributes.weave;if(g.getY(qt*Pt)!==995||g.getY(ao*Pt)!==699)throw Error("Unexpected dress panel layout");let m=new ot.Matrix4,x=new ot.Matrix4,M=Me(),v=["right","left"].map(N=>({ankle:d(N+"Foot"),foot:Me(),fromFoot:Me(),shin:Me(),calf:Me(),thigh:d(N+"UpperLeg"),knee:d(N+"LowerLeg"),finger:d(N+"MiddleDistal"),wrist:d(N+"Hand"),inward:Me(),a:Me(),b:Me(),tip:Me(),fromA:Me(),fromB:Me(),fromTip:Me(),origin:Me(),axis:Me(),hand:Me(),palm:Me(),handAxis:Me(),fromPalm:Me(),end:Me()})),b=[],y=[],w=(N,j)=>b[(N-ao)*mt+(j+mt)%mt];for(let N=ao;N<=qt;N++)for(let j=0;j<mt;j++)b.push({index:N*Pt+4*j,rest:Me(),p:Me(),old:Me(),target:Me(),from:Me(),offset:Me(),w:N===qt?0:1});function S(N,j,te){N.w+j.w&&y.push({a:N,b:j,k:te/(N.w+j.w),length:0})}for(let N=ao;N<qt;N++)for(let j=0;j<mt;j++){let te=w(N,j);S(te,w(N,j+1),.88),S(te,w(N+1,j),.95),S(te,w(N+1,j-1),.24),S(te,w(N+1,j+1),.24),S(te,w(N,j+2),.1),N+2<=qt&&S(te,w(N+2,j),.19)}let T=_u(b,w),R=Me(),P=Me(),k=Me(),O=Me(),L=Me(),C=Me(),V=-1,_=!1,I=0,U=1;function B(){for(let N of b)N.rest.fromArray(o,3*N.index);for(let N of y)N.length=N.a.rest.distanceTo(N.b.rest)*U;V=e.userData.fitVersion}let W=Me(),F=Me();function q(N,j,te){for(let E of v){R.subVectors(N,E.origin);let A=ot.MathUtils.clamp(R.dot(E.axis),0,.4*U);R.addScaledVector(E.axis,-A);let H=(.104+e.userData.thighEase+j-.04*Ge(A/U,.125,.39)-.029*(1-Ge(A/U,0,.103)))*U,X=R.lengthSq();if(X<H*H&&N.addScaledVector(R,H/Math.sqrt(Math.max(1e-10,X))-1),i){if(R.subVectors(N,E.calf),s&&te>.002){let ce=ot.MathUtils.clamp(R.dot(E.shin),0,E.shinLength);a.copy(R).addScaledVector(E.shin,-ce);let ue=a.dot(l),fe=a.addScaledVector(l,-ue).length()/U,me=(1-Ge(fe,.061,.149))*Ge(te,.002,n?.047:.074),Ae=.092+j-.025*Ge(ce/U,.05,.3);N.addScaledVector(l,me*Math.max(0,Ae*U-ue)),R.subVectors(N,E.calf)}let oe=R.dot(E.shin);if(te<-.054&&E.shin.z<-.24&&oe>-.07*U){W.set(0,-E.shin.z,Math.min(-.1,E.shin.y)).normalize(),F.crossVectors(W,E.shin);let ce=Math.abs(R.dot(F))/U,ue=Ge(-E.shin.z,.24,.6)*Ge(-te,.054,.13)*(1-Ge(ce,.069,.18))*Ge(oe/U,-.07,.045)*(1-Ge((oe-E.shinLength)/U,.078,.18)),fe=.077+.042*Ge(oe/E.shinLength,.49,.86);N.addScaledVector(W,ue*Math.max(0,(fe+j)*U-R.dot(W))),R.subVectors(N,E.calf)}let re=ot.MathUtils.clamp(oe,0,E.shinLength);R.addScaledVector(E.shin,-re);let ge=(.063-.016*Ge(re/U,.19,.36)+j)*U,K=R.lengthSq();K<ge*ge&&N.addScaledVector(R,ge/Math.sqrt(Math.max(1e-10,K))-1)}R.subVectors(N,E.palm);let $=ot.MathUtils.clamp(R.dot(E.handAxis),0,E.handLength);R.addScaledVector(E.handAxis,-$);let ee=R.lengthSq(),xe=.052*U;if(ee<.0144*U*U){let oe=R.dot(E.inward),re=Math.sqrt(Math.max(0,ee-oe*oe)),ge=1-Ge(re,xe*.48,xe*1.42);N.addScaledVector(E.inward,.62*ge*Math.max(0,xe-oe))}}N.y=Math.max(.006,N.y)}function D(N,j){for(let E of v)E.origin.lerpVectors(E.fromA,E.a,j),E.axis.lerpVectors(E.fromB,E.b,j).sub(E.origin).normalize(),i&&(E.calf.lerpVectors(E.fromB,E.b,j),E.shin.lerpVectors(E.fromFoot,E.foot,j).sub(E.calf),E.shinLength=E.shin.length(),E.shin.normalize()),E.hand.lerpVectors(E.fromTip,E.tip,j),E.palm.lerpVectors(E.fromPalm,E.end,j),E.handAxis.subVectors(E.hand,E.palm),E.handLength=E.handAxis.length()+.022*U,E.handAxis.normalize(),M.copy(E.palm).applyMatrix4(x),E.inward.set(-M.x,0,-M.z-.02).transformDirection(m);let te=Math.exp(-7*N)*(I?N/I:1);for(let E of b){if(O.lerpVectors(E.from,E.target,j),!E.w){E.p.copy(O);continue}k.subVectors(E.p,E.old).multiplyScalar(te).clampLength(0,3.6*N*U),E.old.copy(E.p),E.p.add(k),E.p.y-=9.81*N*N,E.p.lerp(O,N*N*(14+93*Ge(E.rest.y,.825,.995)))}for(let E=0;E<5;E++){for(let{a:A,b:H,k:X,length:$}of y){R.subVectors(H.p,A.p);let ee=X*(1-$/Math.max(1e-5,R.length()));A.p.addScaledVector(R,ee*A.w),H.p.addScaledVector(R,-ee*H.w)}E===4&&T(U);for(let A of b)A.w&&(q(A.p,.009,A.rest.z),E===4&&(M.copy(A.p).applyMatrix4(x),c.project(M,.012),A.p.copy(M).applyMatrix4(m)))}I=N}let z=new Float32Array(19*Pt*3);function Q(){for(let N of b)N.offset.copy(N.p).applyMatrix4(x).sub(N.rest);for(let N=0;N<=18;N++)for(let j=0;j<Pt;j++){let te=Math.min(qt,Math.max(ao,N)),E=Math.floor(j/4),A=j%4/4,H=N*Pt+j;P.fromArray(o,H*3);let X=w(te,E).offset,$=w(te,E+1).offset;L.subVectors($,w(te,E-1).offset),C.subVectors(w(te,E+2).offset,X);let ee=A*A*(3-2*A);P.addScaledVector(X,1-ee).addScaledVector($,ee).addScaledVector(L,.5*A*(1-A)*(1-A)).addScaledVector(C,.5*A*A*(A-1)),N<qt&&(P.applyMatrix4(m),q(P,.004,o[3*H+2]),P.applyMatrix4(x)),c.project(P,.01),P.toArray(z,H*3)}for(let N=0;N<19*Pt;N++){let j=Math.floor(N/Pt),te=N*3;if(P.fromArray(z,te),j>=4&&j<=16){let E=Ge(j,4,12)*.24;for(let A=1;A<=2;A++)L.fromArray(z,te-A*Pt*3),C.fromArray(z,te+A*Pt*3),L.add(C).addScaledVector(M.fromArray(z,te),-2),P.addScaledVector(L,A===1?E:E*.39);c.project(P,.006)}p.setXYZ(N,P.x,P.y,P.z)}p.needsUpdate=!0}let ie=Me(),Z=Me();function G(N,j,te){ie.set(N,j,te).applyMatrix4(m);let E=1;for(let A of v){Z.subVectors(ie,A.palm);let H=ot.MathUtils.clamp(Z.dot(A.handAxis),0,A.handLength+.034*U);Z.addScaledVector(A.handAxis,-H);let X=Z.dot(A.inward);if(X>.158*U||X<-.06*U)continue;let $=Z.addScaledVector(A.inward,-X).length()/U,ee=1-Ge($,.038,.13);E=Math.min(E,1-.97*ee*(1-Ge(X/U,.045,.158)))}return E}function J(N,j,te){if(!e.visible){_=!1;return}if(j=j||!_||V!==e.userData.fitVersion,_=!0,!(!N&&!j)){u.updateWorldMatrix(!0,!0),m.multiplyMatrices(u.matrixWorld,h),x.copy(m).invert(),s&&l.set(0,0,1).transformDirection(t.scene.matrixWorld),U=t.scene.scale.x,j&&B(),c.sample(x);for(let E of v)i&&(E.fromFoot.copy(E.foot),E.ankle.getWorldPosition(E.foot)),E.fromA.copy(E.a),E.fromB.copy(E.b),E.fromTip.copy(E.tip),E.fromPalm.copy(E.end),E.thigh.getWorldPosition(E.a),E.knee.getWorldPosition(E.b),E.finger.getWorldPosition(E.tip),E.wrist.getWorldPosition(E.end),E.a.distanceToSquared(E.fromA)>.09&&(j=!0);for(let E of b)E.from.copy(E.target),E.target.copy(E.rest).applyMatrix4(m),j&&(E.from.copy(E.target),E.p.copy(E.target),E.old.copy(E.p));if(j){I=0;for(let E of v)E.fromA.copy(E.a),E.fromB.copy(E.a).add(R.set(0,-.38,0).transformDirection(m).multiplyScalar(.38*U)),i&&E.fromFoot.copy(E.fromB).add(R),E.fromTip.copy(E.tip),E.fromPalm.copy(E.end);for(let E=1;E<=24;E++)D(1/90,Ge(E,0,16))}else{let E=Math.max(1,Math.ceil(N*(te==="desktop"?30:te==="island"?60:90)-1e-6));for(let A=1;A<=E;A++)D(N/E,A/E)}Q()}}return{update:J,compress:G}}import*as Y from"../island/three.module.min.js";var it=[["\u9732\u80A9\u9488\u7EC7\u886B","knit",["#f6dfc2","#edbdc2","#b0cbbd","#94adce","#68455e","#373345"]],["\u9AD8\u8170\u77ED\u88E4","shorts",["#fff8f1","#dabfa8","#a7b6ca","#52678e","#805764","#343342"]],["\u8349\u8393\u540A\u5E26\u88D9","berry",["#fff6ea","#ffc9d3","#b9dacb","#bbd4ec","#c8b4de","#323853"]],["\u8584\u8377\u82B1\u7075\u88D9","irisDress",["#86daca","#85bbe4","#bda2e6","#f2a4b8","#eed6ad","#374673"]],["\u65E5\u8680\u673A\u8F66\u88C5","moto",["#292634","#722338","#42325e","#234958","#523734","#c9c3bc"]],["\u661F\u591C\u66F3\u5C3E\u88D9","starDress",["#182b69","#4a287c","#125661","#772044","#b4906c","#242030"]],["\u7D2B\u591C\u54E5\u7279\u88D9","violetDress",["#573569","#841c3a","#264473","#245e56","#f2ddda","#302837"]]];it.push(...ca);function Gr(t,e,o){let r=[],i=[],n=e[0].geometry.attributes.position.count;for(let[s,l,a,c,d]of t){let u=new Map;for(let[h,p]of[[s,c],[l,d],[a,1-c-d]]){let g=h<n?h:h-n,{skinIndex:m,skinWeight:x}=e[+(h>=n)].geometry.attributes;for(let M=0;M<4;M++){let v=m.getComponent(g,M);u.set(v,(u.get(v)||0)+Math.max(0,p)*x.getComponent(g,M))}}let f=[...u].sort((h,p)=>p[1]-h[1]);for(let h=0;h<4;h++)r.push(f[h]?.[0]||0),i.push(f[h]?.[1]||0)}o.setAttribute("skinIndex",new Y.Uint16BufferAttribute(r,4)),o.setAttribute("skinWeight",new Y.Float32BufferAttribute(i,4))}function Ua(t,e){let o=Math.round(e/7);for(let r=0;r<t.length/3;r+=e){let i=f=>3*(r+(f+e)%e),n=i(0),s=Y.MathUtils.smoothstep(t[n+1],1.178,1.218);if(!s)continue;let l=-1,a=1;for(let f=2;f<=o;f++)t[i(-f)+2]>t[i(l)+2]&&(l=-f),t[i(f)+2]>t[i(a)+2]&&(a=f);let c=i(l),d=i(a),u=t[d]-t[c];if(!(u<=0))for(let f=l+1;f<a;f++){let h=i(f),p=(f-l)/(a-l),g=4*p*(1-p)*u*.022,m=Y.MathUtils.lerp(t[c+2],t[d+2],p),x=s*Y.MathUtils.smoothstep(m-t[h+2],0,.005);t[h]=Y.MathUtils.lerp(t[h],Y.MathUtils.lerp(t[c],t[d],p),x),t[h+1]=Y.MathUtils.lerp(t[h+1],Y.MathUtils.lerp(t[c+1],t[d+1],p)-g,x),t[h+2]+=s*Math.max(0,m-t[h+2])}}}function Tu(t,e,o,r){let s=u=>e.findIndex((f,h)=>h%144===0&&(o?o[h][1]/1e3:f[1])>=u)*3,l=s(1.15),a=s(1.232),c=s(1.274);if(l<0||a<=l||c<=a)throw Error("Unexpected bodice rings");let d=t.slice();if(r){let u=s(1.36);for(let f=0;f<5;f++){for(let h=c-432;h<u;h++)t[h]+=.205*(d[h-432]+d[h+432]-2*d[h]);d.set(t)}}for(let u=0;u<144;u++){let f=l+3*u,h=a+3*u,p=Y.MathUtils.smoothstep(Math.abs(d[h]),.074,.13),g=Y.MathUtils.smoothstep(d[h+2],-.074,.03);for(let m=f+432;m<h;m+=432){let x=Y.MathUtils.clamp((d[m+1]-d[f+1])/(d[h+1]-d[f+1]),0,1),M=x+x*x*(1-x)*(1.55-.55*x),v=g*(.74+.26*p)*Y.MathUtils.smoothstep(x,0,.33);for(let b of[0,2]){let y=Y.MathUtils.lerp(d[f+b],d[h+b],M);t[m+b]=Y.MathUtils.lerp(d[m+b],y,v)}}}for(let u=0;u<4;u++){d.set(t);for(let f=l+432;f<c;f+=432)for(let h=0;h<144;h++){let p=f+3*h,g=f+3*((h+144-1)%144),m=f+3*((h+1)%144);for(let x=0;x<3;x++){let M=d[p+x];t[p+x]+=.2*(d[g+x]+d[m+x]-2*M)+.125*(d[p+x-432]+d[p+x+432]-2*M)}}}}function Au(t,e){let o=new Y.MeshStandardMaterial({roughness:t==="shorts"?.74:.88,side:Y.DoubleSide});return o.customProgramCacheKey=()=>t,o.onBeforeCompile=r=>{r.uniforms.garmentMask=e;let i=`varying vec3 yarn,cut,pattern; varying vec2 loopUV;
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
   diffuseColor.rgb*=max(.16,gain);`),Ye(r,t==="shorts"?"twill":"wool",t==="shorts"?"stud":"0.")},o}function Su(t){let e=t.geometry,{position:o,skinIndex:r,skinWeight:i}=e.attributes,n=33,s=o.count-n,l=o.clone(),a=r.clone(),c=i.clone(),{bones:d,boneInverses:u}=t.skeleton,f=a.getX(s),h=new Y.Matrix4,p=new Y.Matrix4,g=new Y.Vector3,m=new Y.Vector3,x=new Y.Vector3;for(let v=0;v<o.count;v++)r.setXYZW(v,f,0,0,0),i.setXYZW(v,1,0,0,0);function M(v,b){v.set(0,0,0);for(let y=0;y<4;y++){let w=c.getComponent(b,y);if(!w)continue;let S=a.getComponent(b,y);p.multiplyMatrices(d[S].matrixWorld,u[S]).multiply(t.bindMatrix),v.addScaledVector(x.fromBufferAttribute(l,b).applyMatrix4(p),w)}v.applyMatrix4(h)}return{fit(){l.copyArray(o.array)},update(){if(t.visible){h.multiplyMatrices(d[f].matrixWorld,u[f]).multiply(t.bindMatrix).invert();for(let v=0;v<n;v++){M(g,v),M(m,v+s);for(let b=v;b<o.count;b+=n){let y=(b-v)/s;x.lerpVectors(g,m,y),o.setXYZ(b,x.x,x.y+.002*Math.sin(Math.PI*y),x.z)}}o.needsUpdate=!0,e.computeVertexNormals()}}}}function Na(t,e,o,r,i,n){let{ui:s,bake:l}=e,a=r.mask,c=[];t.scene.traverse(A=>{if(!A.isSkinnedMesh)return;let H=["tripo_mat_01a2bc4f","tripo_mat_01a2bc52.002"].indexOf(A.material.name);H>=0&&A.geometry.attributes.position.count===[15593,8293][H]&&(c[H]=A)});for(let A of c)A.renderOrder=7,Object.assign(A.material,{stencilWrite:!0,stencilRef:0,stencilZPass:Y.ReplaceStencilOp});let d=Bs(c,n.pieces,r,Gr,i,o,e.textures),u=c.map(({geometry:{attributes:A}})=>({geometry:{attributes:{position:A.position,skinIndex:A.skinIndex,skinWeight:A.skinWeight.clone()}}})),f=it.map(([,A,H],X)=>va(X,A,H)),h=new Map,p=[],g=[],m=[],x=[],M=c.concat(d.meshes.filter(A=>A.geometry.attributes.cosmeticRest.getY(0)<1.085)),v,b,y=[],w=[],S=[],T;function R({name:A,p:H,f:X,uv:$,bind:ee,attach:xe}){let oe=A.startsWith("Iris"),re=A.startsWith("Star"),ge=A.includes(" tier "),K=A.startsWith("Moto"),ce=A==="Moto rib",ue=A.startsWith("Violet"),[fe,me]=A.split(" "),Ae=["Kimono","Bunny","Scholar","Resort","Winter","Royal","Rose","Onyx"].includes(fe),be=so.findIndex(([we])=>we===fe),he=be>=0,ve=he?7+be:ue?6:re?5:K?4:oe?3:A.startsWith("Berry")?2:+(A==="Cotton twill"),Se=he?me==="dress":A==="Berry dress"||A==="Iris dress"||A==="Star dress"||A==="Violet dress",Qe=Se||A==="Rose bodice",Le=new Y.BufferGeometry;Le.setAttribute("position",new Y.Float32BufferAttribute(H.flat(),3)),Le.setAttribute("weave",new Y.Float32BufferAttribute($.flat(),3)),Le.setAttribute("tailorRest",Le.attributes.position.clone()),Le.setIndex(X);let Ze=xe&&h.get(ve);Ze?Gr(xe,[Ze],Le):Gr(ee,u,Le);let pe=new Y.SkinnedMesh(Le,xe?Ma(ve):he?fa(A):ue?pa(A):re?ma(A):K?Ea(A):oe?Ca(A):ve===2?Ia(A):Au(ve?"shorts":A.includes("sleeve")?"sleeve":"knit",a));if(f[ve].install(pe.material),$s(A,pe.material,r.lowerMask),(A==="Cable knit"||Qe)&&h.set(ve,pe),pe.name=A,pe.frustumCulled=!1,(A==="Azure shorts"||A==="Cotton twill"||A==="Moto shorts")&&M.push(pe),pe.bind(c[0].skeleton,c[0].bindMatrix),pe.normalizeSkinWeights(),(ve===1||A==="Azure shorts"||A==="Moto shorts"||A==="Moto belt"||A==="Moto crest")&&i(pe),A==="Azure shorts"){let{skinWeight:we,skinIndex:se}=Le.attributes,Ce=[];for(let ae=672;ae<H.length;ae++)(ae%96<=8||ae%96>=88)&&Ce.push(ae);if(T)for(let ae of Ce)we.copyAt(ae,T.skinWeight,ae),se.copyAt(ae,T.skinIndex,ae);T=Le.attributes;let De=[];for(let ae=0;ae<X.length;ae+=3){let le=X[ae],ne=X[ae+1],_e=X[ae+2];Math.min(le,ne,_e)>=672&&[le,ne,_e].every(ye=>ye%96<=8||ye%96>=88)||De.push(le,ne,_e)}Le.setIndex(De)}ce&&(v=pe);let gt=A==="Moto lapel"||A==="Moto jacket"?Pa(pe,v):null;if(he&&Qe||A==="Star dress"||A==="Violet dress"||A==="Star strap"){let we=le=>pe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(le)),se=we("upperChest"),{skinWeight:Ce,skinIndex:De}=Le.attributes,ae=["leftUpperArm","rightUpperArm","leftShoulder","rightShoulder"].map(we);for(let le=0;le<H.length;le++)if(!(H[le][1]<1.19)){if(Qe){let[ne,_e]=H[le],ye=Ae?Y.MathUtils.smoothstep(_e,1.286,1.374)*Y.MathUtils.smoothstep(Math.abs(ne),.044,.097):0;if(ye>0)De.setXYZW(le,se,ae[ne>0?2:3],0,0),Ce.setXYZW(le,1-ye,ye,0,0);else for(let ke=0;ke<4;ke++)ae.includes(De.getComponent(le,ke))&&De.setComponent(le,ke,se)}else if(le<98){let ne=Y.MathUtils.smoothstep(Math.floor(le/7),1,14),_e=91+le%7;for(let ye=0;ye<3;ye++)De.setComponent(le,ye,De.getComponent(_e,ye)),Ce.setComponent(le,ye,ne*Ce.getComponent(_e,ye));De.setComponent(le,3,se),Ce.setComponent(le,3,1-ne)}}pe.normalizeSkinWeights()}let tt=he&&["ear","hat","hood","crown","gem"].includes(me);if(A==="Star pin"||tt){let we=pe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("head"));for(let se=0;se<H.length;se++)Le.attributes.skinIndex.setXYZW(se,we,0,0,0),Le.attributes.skinWeight.setXYZW(se,1,0,0,0)}let st,Yt=he?["sole","sandal","boot","pump","heel","band"].includes(me):ue&&["pump","sole","heel","band"].includes(A.slice(7));if(Yt||A==="Violet sleeve"||he&&me==="sleeve"){let we=H[0][0]>0?"left":"right",se=ne=>pe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(we+ne)),Ce=se(Yt?"Foot":"UpperArm"),De=se(Yt?"LowerLeg":"LowerArm"),ae=se("Shoulder"),le=pe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("upperChest"));Ae&&me==="sleeve"&&(st=Lu(pe,Ce,ae),x.push(st));for(let ne=0;ne<H.length;ne++){if(Ae&&me==="sleeve"&&$[ne][1]<154){let ye=Y.MathUtils.smoothstep($[ne][1],84,154),ke=Y.MathUtils.smoothstep($[ne][1],55,94);Le.attributes.skinIndex.setXYZW(ne,Ce,ae,le,0),Le.attributes.skinWeight.setXYZW(ne,ye,ke*(1-ye),(1-ke)*(1-ye),0);continue}let _e=Yt?me==="boot"?Y.MathUtils.smoothstep($[ne][1],62,138):me==="pump"?Y.MathUtils.smoothstep($[ne][1],1,2):+(me==="band"):Y.MathUtils.smoothstep($[ne][1],292,392);Le.attributes.skinIndex.setXYZW(ne,Ce,De,0,0),Le.attributes.skinWeight.setXYZW(ne,1-_e,_e,0,0)}}let Ut=A==="Royal mantle"||A==="Violet cap"||A==="Star veil"||oe&&["Iris sleeve","Iris ribbon","Iris pearl"].includes(A);if(Ut){let we=H[0][0]>0?"left":"right",se=pe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode(we+"UpperArm"));for(let Ce=0;Ce<H.length;Ce++)Le.attributes.skinIndex.setXYZW(Ce,se,0,0,0),Le.attributes.skinWeight.setXYZW(Ce,1,0,0,0)}let Qt=Se?new Float32Array(H.length*3):null;if(Se||ge){let we=pe.skeleton.bones.indexOf(t.humanoid.getRawBoneNode("hips"));for(let se=0;se<H.length;se++)$[se][1]<=995&&(Le.attributes.skinIndex.setXYZW(se,we,0,0,0),Le.attributes.skinWeight.setXYZW(se,1,0,0,0));if(ge)pe.renderOrder=4+Number(A.at(-1)),b.tiers.push(ka(pe,b.lining,b.motion.compress,b.previous)),b.previous=pe;else{let se=Va(t,pe,Qt,M);(oe||re||ue||fe==="Royal"||fe==="Onyx")&&(b={lining:pe,motion:se,tiers:[],last:-1},g.push(b),(re||ue)&&(pe.renderOrder=3)),p.push(se)}}c[0].parent.add(pe),pe.material.transparent||(pe.renderOrder=8,Object.assign(pe.material,{stencilWrite:!0,stencilRef:1,stencilZPass:Y.ReplaceStencilOp}));let To=Ks(it[ve][1],pe);if(Ze){let ae=function(le){let ne=le===Ce,_e=se.position.array,ye=se.tailorRest.array;for(let ke=0;ke<(ne?Ce.length:xe.length);ke++){let Ke=ne?Ce[ke]:ke,[ut,Kt,yt,Nt,qo]=xe[Ke];for(let xt=0;xt<3;xt++)we.array[3*Ke+xt]=H[Ke][xt]+Nt*(_e[ut*3+xt]-ye[ut*3+xt])+qo*(_e[Kt*3+xt]-ye[Kt*3+xt])+(1-Nt-qo)*(_e[yt*3+xt]-ye[yt*3+xt])}we.needsUpdate=!0},we=Le.attributes.position,se=Ze.geometry.attributes,Ce=[],De=fe==="Azure"||fe==="Onyx";if((me==="edging"||De)&&Ze.name.endsWith(" dress"))for(let le=0;le<xe.length;le++){let[ne,_e,ye]=xe[le];(Math.min(ne,_e,ye)<2736||De&&[ne,_e,ye].some(ke=>{let Ke=se.tailorRest.getY(ke);return Ke>1.065&&Ke<1.19}))&&Ce.push(le)}if(Ce.length){let le=-1;m.push(()=>{!pe.visible||le===se.position.version||(le=se.position.version,ae(Ce),Mo(Le))})}return{slot:ve,mesh:pe,fit:ae,cut:To}}let wi=o(pe,!1),Zt=A==="Star veil"?ga(pe):A==="Cable knit"||A==="Gathered sleeve"?La(pe,t):Aa(pe),_i=Sa(pe,f[ve]),Ao=wa(pe);Ao&&S.push(Ao),Zt&&w.push(Zt);let So=A==="Underarm"?Su(pe):null;So&&y.push(So);let Lo=[],Ro=c[0].geometry.attributes;if(ve!==1&&A!=="Azure shorts"&&!tt&&!Yt&&!ge&&!Ut&&!A.endsWith(" boot")&&A!=="Star pin"&&(!K||ce||A==="Moto sleeve"))for(let we=0;we<H.length;we++){let se=A==="Cable knit"||Qe||ce?Y.MathUtils.smoothstep(H[we][1],1.17,1.216):1;if(!se)continue;let[Ce,De,ae,le,ne]=ee[we];Lo.push({i:we,mix:se,ids:[Ce,De,ae],weights:[le,ne,1-le-ne]})}function Ti(we){if(tt)return;if(gt)return gt();if(ge)return;wi(we);let se=Le.attributes.position.array;if(Ut){let ae=.235*we.arms+.15*we.upperArm-.09*we.upperLen;for(let le=0;le<H.length;le++){let[,ne,_e]=H[le],ye=Math.hypot(ne-1.337,_e+.034),ke=1+ae*.04/Math.max(.04,ye);se[3*le+1]=1.337+(ne-1.337)*ke,se[3*le+2]=-.034+(_e+.034)*ke}}let Ce=Ro.cosmeticRest.array,De=Ro.position.array;for(let{i:ae,mix:le,ids:ne,weights:_e}of Lo)for(let ye=0;ye<3;ye++){let ke=H[ae][ye];for(let Ke=0;Ke<3;Ke++){let ut=ne[Ke],Kt=Ro.position.count;if(ut<Kt){let yt=ut*3+ye;ke+=_e[Ke]*(De[yt]-Ce[yt])}else{let yt=c[1].geometry.attributes,Nt=(ut-Kt)*3+ye;ke+=_e[Ke]*(yt.position.array[Nt]-yt.cosmeticRest.array[Nt])}}se[ae*3+ye]+=le*(ke-se[ae*3+ye])}if(A==="Onyx sleeve")for(let ae=0;ae<$.length;ae++){let[le,ne]=$[ae];if(ne<199||ne>400)continue;let _e=.006*(1-Y.MathUtils.smoothstep(Math.abs(ne-340),0,60))*Y.MathUtils.smoothstep(-Math.cos(le),-.35,.8),ye=.008*Y.MathUtils.smoothstep(we.upperArm+we.arms,0,2)*Y.MathUtils.smoothstep(ne,199,228)*(1-Y.MathUtils.smoothstep(ne,315,355)),ke=.0035*Y.MathUtils.smoothstep(Math.cos(le),.05,.85)*(1-Y.MathUtils.smoothstep(Math.abs(ne-315),0,42)),Ke=_e+ye+ke;se[3*ae+1]+=Ke*Math.sin(le),se[3*ae+2]+=Ke*Math.cos(le)}if(st?.fit(),So?.fit(),(A==="Cable knit"||Qe||ce)&&(Ua(se,144),Tu(se,H,re||ue||he?$:null,he),ce&&Ra(se,De)),A==="Berry frill"&&Ua(se,432),A==="Berry strap"||A==="Star strap")for(let ne=1;ne<13;ne++)for(let _e=0;_e<21;_e++){let ye=ne/13;se[ne*7*3+_e]=Y.MathUtils.lerp(se[_e],se[273+_e],ye)}if(Qe||A==="Berry frill")for(let ae=0;ae<H.length;ae++){let[le,ne,_e]=H[ae];_e>.025&&ne>1.224&&(se[ae*3+1]-=(Qe?.002:.005)*Math.exp(-((le/.043)**2))*Y.MathUtils.smoothstep(ne,1.224,1.27))}if(Se){for(let ae=0;ae<H.length;ae++){let[le,ne,_e]=H[ae];if(ne>=.945)continue;let ye=1-Y.MathUtils.smoothstep(ne,.84,.945),ke=.052*we.hips+.045*we.pelvis+.022*we.thigh+.018*we.legs;se[ae*3]=Y.MathUtils.lerp(se[ae*3],le*(1+ke),ye),se[ae*3+2]=Y.MathUtils.lerp(se[ae*3+2],_e*(1+ke+.04*we.seatDepth),ye)}pe.userData.thighEase=.02*we.legs+.012*we.thigh,pe.userData.fitVersion=(pe.userData.fitVersion||0)+1,Qt.set(se)}}return{slot:ve,mesh:pe,fit:Ti,knit:Zt,trim:_i,tension:Ao,cut:To}}let P=[],k=new Set,O=new Map,L=Ur(t,c,d.meshes,P),C=Promise.resolve(),V=0;function _(A,H){if(k.has(A)||e.closed)return;L.restore();let X=H.map(R);for(let $ of X)$.mesh.visible=!1,l||$.mesh.traverse(e.bind),J&&te($,G);P.push(...X),L=Ur(t,c,d.meshes,P),k.add(A)}function I(A,H=!1){return O.has(A)||O.set(A,e.load(A).then(X=>{(H||[G.top,G.bottom,G.full].includes(A))&&_(A,X)}).finally(()=>O.delete(A))),O.get(A)}let U=s&&document.querySelector("#clothes"),B=s&&document.querySelector("#dyes"),W=gi(it),F=s&&document.querySelector("#peek"),q=s&&document.querySelector("#wearing"),D=s?[...document.querySelectorAll("#rack button")]:[],z="top";if(s)for(let A of W){let H=A.button=document.createElement("button");H.dataset.key=A.key,H.dataset.slot=A.rack,H.innerHTML=(l?'<canvas width="310" height="192"></canvas>':'<img alt="" width="310" height="192" src="card-'+A.key+"-"+A.rack+'.webp">')+A.name,U.append(H)}let Q=it.map(([A,H,X],$)=>{if(!s)return null;let ee=document.createElement("div");return ee.className="palette",ee.dataset.key=H,ee.innerHTML="<h3>"+A+" \xB7 \u914D\u8272</h3><div>"+X.map((xe,oe)=>'<button aria-label="'+A+"\u914D\u8272 "+(oe+1)+'" style="background:'+xe+';border:1px solid #0001"></button>').join("")+"</div>",B.append(ee),ee});function ie(){let A=new Y.WebGLRenderer({alpha:!0,antialias:!0});A.setSize(310,192);let H=new Y.Scene,X=new Y.OrthographicCamera(-.43,.43,.266,-.266,.1,5);H.add(new Y.HemisphereLight(16775930,11641016,1.8));let $=new Y.DirectionalLight(16774633,1.8);$.position.set(-2,4,3),H.add($);for(let{i:ee,button:xe,rack:oe,key:re}of W){let ge=oe==="bottom"&&["roseSet","laceSet"].includes(re),K=new Y.Group;for(let{mesh:ue,slot:fe,cut:me}of P)if(ee===fe&&Nr(ue,me,oe==="top",oe==="bottom",oe==="full")&&(ge||!/ (sole|sandal|pump|heel|band)$/.test(ue.name))&&ue.name!=="Underarm"&&ue.name!=="Star pin"&&(ge||!ue.name.endsWith(" boot"))){let Ae=ue.geometry.clone();Ae.computeVertexNormals();let be=new Y.Mesh(Ae,ue.material);for(let he of ue.children)be.add(new Y.Mesh(he.geometry,he.material));if(be.material.color.set(it[ee][2][0]),ue.name==="Royal mantle"||ue.name==="Violet cap"||ue.name==="Star veil"||ue.name.includes("sleeve")||ue.name==="Iris ribbon"||ue.name==="Iris pearl"){let he=Math.sign(Ae.attributes.position.getX(0));Ae.translate(-he*.155,-1.34,.034);for(let ve of be.children)ve.position.set(-he*.155,-1.34,.034);be.rotation.z=-he*1.23,be.position.set(he*.155,1.3,-.034)}K.add(be)}H.add(K);let ce=oe==="top"&&!["resortSet","azureSet"].includes(re);X.zoom=ge?1.3:oe==="bottom"?1.22:ce?re==="bunnySet"?.61:.81:ee>=7?.45:.7,X.updateProjectionMatrix(),X.position.set(0,ge?.14:oe==="bottom"?.9:ce?re==="bunnySet"?1.32:1.17:1.04,2),A.render(H,X),xe.firstChild.getContext("2d").drawImage(A.domElement,0,0),H.remove(K),K.children.forEach(ue=>ue.geometry.dispose())}A.dispose()}let Z=!1,G,J=0,N,j;if(l){for(let[A,H]of l)_(A,H);ie()}function te(A,H){A.revision!==J&&(A.fit(H),A.knit?.fit(),A.tension?.fit(),A.trim?.(),A.mesh.geometry.computeVertexNormals(),A.revision=J)}function E(){L.invalidate();let{top:A,bottom:H,full:X}=G,$=oe=>Math.max(0,it.findIndex(([,re])=>re===oe)-1);if(a.value.set(+(A==="knit"&&!Z),+(H==="shorts"&&!Z),Z?0:$(X||A)),r.lowerMask.value=Z?0:$(X||H),s){for(let K of D){let ce=K.dataset.rack===z;K.classList.toggle("on",ce),K.setAttribute("aria-pressed",ce)}document.querySelector("#outerwear").hidden=z==="inner",document.querySelector("#underwear").hidden=z!=="inner",document.querySelector("#undress").disabled=!(A||H||X);let oe=document.querySelector("#wearClear");oe.disabled=z!=="inner"&&!G[z],oe.textContent=z==="inner"?"\u8FD8\u539F\u672C\u7EC4":"\u8131\u4E0B"+D.find(K=>K.dataset.rack===z).textContent,F.setAttribute("aria-pressed",Z),F.textContent=Z?"\u6062\u590D\u5916\u88C5\u9884\u89C8":"\u4EC5\u9884\u89C8\u5185\u8863",q.replaceChildren();for(let K of W){let ce=G[K.rack]===K.key;if(K.button.hidden=K.rack!==z,K.button.classList.toggle("on",ce),K.button.setAttribute("aria-pressed",ce),ce){let ue=document.createElement("button");ue.textContent=K.name,ue.ariaLabel="\u8131\u4E0B"+K.name,ue.onclick=K.button.onclick,q.append(ue)}}let re=W.filter(K=>K.key===G[z]),ge=document.querySelector("#outfit");ge.hidden=z==="full"||re.length===2&&A===H,ge.textContent=re.length===2?"\u642D\u914D\u540C\u6B3E"+(z==="top"?"\u4E0B\u88C5":"\u4E0A\u88C5"):"\u7A7F\u4E0A\u9488\u7EC7\u77ED\u88E4\u5957\u88C5"}Q.forEach((oe,re)=>{let[,ge]=it[re],K=Gt.some(fe=>G[fe]===ge),ce=G[ge+"Tone"];oe?.querySelectorAll("div button").forEach((fe,me)=>fe.setAttribute("aria-pressed",me===ce));let ue=f[re].apply(G,ce);if(ge==="moto"&&(r.stocking.value.copy(f[re].uniforms.dyeStocking.value),r.weltGold.value.copy(f[re].uniforms.dyeMetal.value)),re>=7&&(H===ge||X===ge)){let fe=f[re].uniforms;r.setPanel.value.copy(fe.dyePanel.value),r.setTrim.value.copy(fe.dyeTrim.value)}if(ge==="onyxSet"&&(r.onyxSock.value.copy(f[re].uniforms.dyeStocking.value),r.onyxWelt.value.copy(f[re].uniforms.dyeBelt.value)),ge==="violetDress"&&(r.violetSock.value.copy(f[re].uniforms.dyeStocking.value),r.violetMetal.value.copy(f[re].uniforms.dyeMetal.value)),ge==="starDress"&&(r.starSock.value.copy(f[re].uniforms.dyeStocking.value),r.starLight.value.copy(f[re].uniforms.dyeBelt.value)),oe&&(oe.hidden=!K),oe&&K){let fe=W.filter(me=>me.key===ge&&G[me.rack]===ge).map(me=>me.name);oe.querySelector("h3").textContent=(fe.length>1?it[re][0]:fe[0])+" \xB7 \u914D\u8272"}for(let fe of P)if(fe.slot===re){let{mesh:me}=fe;K&&J&&te(fe,G),me.visible=K&&!Z&&Nr(me,fe.cut,A===ge,H===ge,X===ge),fe.cut==="sandals"&&H&&(me.visible=!1),me.material.color.copy(ue)}}),d.show(G);let ee=++V,xe=[...new Set([A,H,X].filter(oe=>oe&&!k.has(oe)))];xe.length?(C=Promise.all(xe.map(oe=>I(oe))).then(()=>{if(!e.closed&&V===ee)E();else if(!e.closed)return C}),e.wait?.(C)):(C=Promise.resolve(),j?.())}return{ready:()=>C,preload:({top:A,bottom:H,full:X})=>Promise.all([...new Set([A,H,X])].filter($=>$&&!k.has($)).map($=>I($,!0))),prepare(A){j=A(P),j()},clear:()=>N(),inner(){d.show(G),L.invalidate()},init(A,H){if(G=A,!s)return;let X=(ee,xe=!0)=>{Object.assign(G,ee),E(),xe&&H()},$={top:"",bottom:"",full:""};for(let ee of D)ee.onclick=()=>{z=ee.dataset.rack,Z=!1,E()};F.onclick=()=>{Z=!Z,E()};for(let ee of W){let{key:xe,rack:oe,button:re}=ee;re.onclick=()=>{Z=!1,G[oe]===xe?X({[oe]:""}):X(oe==="full"?{...$,full:xe}:{full:"",[oe]:xe})}}Q.forEach((ee,xe)=>{let oe=it[xe][1];ee.querySelectorAll("div button").forEach((re,ge)=>re.onclick=()=>X({...f[xe].reset,[oe+"Tone"]:ge})),f[xe].mount(ee,X,H)}),document.querySelector("#outfit").onclick=()=>{let ee=G[z],xe=W.filter(oe=>oe.key===ee).length===2;X({full:"",top:xe?ee:"knit",bottom:xe?ee:"shorts"})},document.querySelector("#undress").onclick=()=>{Z=!1,X($)},N=()=>X({[z]:""})},drape(A,H,X){let $=L.dirty||A>0||H;$&&L.restore();for(let ee of p)ee.update(A,H,X);for(let ee of x)ee.update();G.top==="knit"&&!Z&&t.humanoid.getRawBoneNode("hips").updateWorldMatrix(!0,!0);for(let ee of w)ee.update(A,H);$&&L.solve(S,A,H);for(let ee of g){let xe=ee.lining;if(!xe.visible){ee.last=-1;continue}if($||ee.last!==xe.userData.fitVersion){for(let oe of ee.tiers)oe();ee.last=xe.userData.fitVersion}}for(let ee of m)ee();if(G.top==="knit"&&!Z)for(let ee of y)ee.update()},load(A,H){G=A;for(let X of f)X.load(A,H);for(let[,X,$]of it){let ee=H[X+"Tone"]??(X==="irisDress"?H.irisTone:void 0);A[X+"Tone"]=Number.isInteger(ee)&&$[ee]?ee:0}Zs(A,H,it,W),E()},fit(A){L.restore(),L.invalidate(),J++,d.fit(A);for(let H of P)H.mesh.visible&&te(H,A)},hide(A){Z!==A&&(Z=A,E())}}}function Lu(t,e,o){let{position:r,weave:i,skinWeight:n}=t.geometry.attributes,{bones:s,boneInverses:l}=t.skeleton,a=0;for(;a<i.count&&i.getY(a)<154;)a++;let c=new Float32Array(a*3),d=new Y.Matrix4,u=new Y.Matrix4,f=new Y.Vector3,h=new Y.Vector3,p=new Y.Vector3,g=new Y.Matrix3,m=null;return{fit(){c.set(r.array.subarray(0,c.length)),m=null},update(){if(t.visible&&(s[e].updateWorldMatrix(!0,!1),d.multiplyMatrices(s[e].matrixWorld,l[e]),u.multiplyMatrices(s[o].matrixWorld,l[o]),d.premultiply(u.invert()),!m?.equals(d))){m??=new Y.Matrix4,m.copy(d),g.setFromMatrix4(d);for(let x=0;x<a;x++){let M=n.getX(x);if(!M)continue;let v=x*3;f.set(0,c[v+1]-1.338,c[v+2]+.034),h.copy(f).applyMatrix3(g);let y=Y.MathUtils.lerp(f.length(),h.length(),M)/Math.max(.001,p.lerpVectors(f,h,M).length())-1,w=Math.min(.39,Math.max(0,y))*Y.MathUtils.smoothstep(f.y,-.022,.027);r.setXYZ(x,c[v],c[v+1]+w*f.y,c[v+2]+w*f.z)}r.needsUpdate=!0,t.geometry.computeVertexNormals()}}}}import*as Ie from"../island/three.module.min.js";function Oa(){let t={value:new Ie.Vector4},e={value:new Ie.Vector4},o={value:new Ie.Vector4},r={value:new Ie.Vector4},i={value:new Ie.Vector4},n={value:new Ie.Vector4},s={value:new Ie.Color},l={value:new Ie.Color},a={value:new Ie.Color},c={value:new Ie.Color},d={value:new Ie.Color},u={value:new Ie.Color},f={value:new Ie.Color},h={value:new Ie.Color},p={value:new Ie.Color("#302538")},g={value:new Ie.Color("#ebb96b")},m={value:new Ie.Vector3},x={value:0},M={value:new Ie.Vector3};function v(y,w){let S=y.geometry,T=y.material;if(w){let{position:k,normal:O}=S.attributes,L=new Ie.Vector3,C=new Ie.Vector3;for(let V=0;V<k.count;V++){let _=k.getX(V),I=k.getY(V),U=k.getZ(V),B=(1-Ie.MathUtils.smoothstep(Math.hypot(_/.027,(I-1.448)/.014),.47,1))*Ie.MathUtils.smoothstep(U,.046,.057);B&&(L.fromBufferAttribute(O,V).lerp(C.set(_*8,-.17,1).normalize(),.87*B).normalize(),O.setXYZ(V,L.x,L.y,L.z))}}S.setAttribute("cosmeticRest",S.attributes.position.clone());let R=T.onBeforeCompile.bind(T),P=T.customProgramCacheKey();T.customProgramCacheKey=()=>P+(w?"cosmeticFace":"skin"),T.onBeforeCompile=(k,O)=>{R(k,O),Object.assign(k.uniforms,{onyxSock:a,onyxWelt:c,setPanel:s,setTrim:l,stocking:p,weltGold:g,starSock:f,starLight:h,violetSock:d,violetMetal:u,lowerMask:x,outerMask:m,skinTone:t,lipTone:e,cheekTone:o,lidTone:r,makeupDetail:M});let L=`varying vec3 makeupPos;
`;k.vertexShader=`attribute vec3 cosmeticRest;
`+L+k.vertexShader.replace("void main() {","void main() { makeupPos=cosmeticRest;");let C="material.shadingShift = shadingShiftFactor;";k.fragmentShader=L+`uniform float lowerMask; uniform vec3 outerMask,onyxSock,onyxWelt,setPanel,setTrim,stocking,weltGold,starSock,starLight,violetSock,violetMetal; uniform vec4 skinTone,lipTone,cheekTone,lidTone; uniform vec3 makeupDetail;
`+k.fragmentShader.replace(C,`
    vec3 base=diffuseColor.rgb;
    vec3 paint=base;
    float isSkin=smoothstep(.035,.14,base.r-base.b)*smoothstep(.10,.36,base.r);
    vec2 p=vec2(abs(makeupPos.x),makeupPos.y);
    ${w?"isSkin*=smoothstep(.88,1.1,length((p-vec2(.034,1.502))/vec2(.019,.0065)));":""}
    paint*=mix(vec3(1.),skinTone.rgb/vec3(.93,.62,.55),isSkin*skinTone.a);
    ${w?Ru:Pu}
    material.shadeColor*=clamp(paint/max(base,vec3(.002)),vec3(.04),vec3(4.));
    material.diffuseColor=paint;
    diffuseColor.rgb=paint;
    ${C}`)},T.needsUpdate=!0}function b(y,w,S){let T=new Ie.Color(w||"#ffffff");y.value.set(T.r,T.g,T.b,w?S:0)}return{mask:m,lowerMask:x,onyxSock:a,onyxWelt:c,setPanel:s,setTrim:l,stocking:p,weltGold:g,starSock:f,starLight:h,violetSock:d,violetMetal:u,top:i,bottom:n,skin:t,apply:v,update(y){b(i,y.topColor,1),b(n,y.bottomColor,1),b(t,y.skin,1),b(e,y.lipColor,.5+.5*y.lipAlpha),b(o,y.blush,.5+.5*y.blushAlpha),b(r,y.shadow,.5+.5*y.shadowAlpha),M.value.set(y.gloss,y.blushSize,y.blushY)}}}var Ru=`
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
`,Pu=`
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
`;import*as Xe from"../island/three.module.min.js";var Mi={face:{\u8F6E\u5ED3:{width:"\u8138\u578B\u5BBD\u5EA6",cheek:"\u98A7\u9AA8\u5BBD\u5EA6",fullness:"\u8138\u988A\u9971\u6EE1",jaw:"\u4E0B\u988C\u5BBD\u5EA6",chin:"\u4E0B\u5DF4\u957F\u5EA6",chinWidth:"\u4E0B\u5DF4\u5BBD\u5EA6",profile:"\u4E0B\u5DF4\u524D\u7A81"},\u7709\u773C:{eyes:"\u773C\u775B\u5927\u5C0F",spacing:"\u773C\u95F4\u8DDD",eyeY:"\u773C\u775B\u9AD8\u5EA6",opening:"\u773C\u88C2\u9AD8\u5EA6",tilt:"\u773C\u5C3E\u4E0A\u626C",browY:"\u7709\u6BDB\u9AD8\u5EA6",browTilt:"\u7709\u5C3E\u89D2\u5EA6"},\u9F3B\u90E8:{nose:"\u9F3B\u6881\u9AD8\u5EA6",bridge:"\u9F3B\u6881\u5BBD\u5EA6",noseY:"\u9F3B\u5B50\u4F4D\u7F6E",tip:"\u9F3B\u5C16\u524D\u7A81",wing:"\u9F3B\u7FFC\u5BBD\u5EA6"},\u5634\u5507:{mouth:"\u5634\u5DF4\u5BBD\u5EA6",mouthY:"\u5634\u5DF4\u4F4D\u7F6E",smile:"\u5634\u89D2\u4E0A\u626C",lips:"\u5634\u5507\u539A\u5EA6",pout:"\u5634\u5507\u524D\u7A81"},\u773C\u8272:{},\u5934\u53D1:{sway:"\u53D1\u4E1D\u6446\u52A8",fade:"\u6E10\u53D8\u8D77\u70B9",blend:"\u8FC7\u6E21\u8303\u56F4"}},makeup:{\u80A4\u8272:{},\u5507\u5986:{lipAlpha:"\u5507\u5986\u6D53\u5EA6",gloss:"\u5507\u90E8\u5149\u6CFD"},\u816E\u7EA2:{blushAlpha:"\u816E\u7EA2\u6D53\u5EA6",blushSize:"\u816E\u7EA2\u8303\u56F4",blushY:"\u816E\u7EA2\u4F4D\u7F6E"},\u773C\u5F71:{shadowAlpha:"\u773C\u5F71\u6D53\u5EA6"}},clothes:{\u4E0A\u88C5:{},\u4E0B\u88C5:{}},body:{\u6BD4\u4F8B:{height:"\u8EAB\u9AD8",shoulder:"\u80A9\u5BBD",waist:"\u8170\u56F4",length:"\u817F\u957F",ratio:"\u4E0A\u4E0B\u8EAB\u6BD4",pelvis:"\u80EF\u5BBD",belly:"\u8179\u90E8\u9971\u6EE1",depth:"\u8179\u90E8\u539A\u5EA6"},\u4E0A\u8EAB:{chest:"\u80F8\u90E8\u5927\u5C0F",bustY:"\u80F8\u90E8\u9AD8\u5EA6",bustWidth:"\u80F8\u90E8\u5BBD\u5EA6",arms:"\u80F3\u818A\u7C97\u7EC6",upperArm:"\u4E0A\u81C2\u7C97\u7EC6",forearm:"\u524D\u81C2\u7C97\u7EC6",wrist:"\u624B\u8155\u7C97\u7EC6",upperLen:"\u4E0A\u81C2\u957F\u5EA6",foreLen:"\u4E0B\u81C2\u957F\u5EA6"},\u4E0B\u8EAB:{hips:"\u81C0\u90E8\u5927\u5C0F",seatY:"\u81C0\u90E8\u9AD8\u5EA6",seatDepth:"\u81C0\u90E8\u540E\u7A81",legs:"\u817F\u90E8\u7C97\u7EC6",thigh:"\u5927\u817F\u7C97\u7EC6",calf:"\u5C0F\u817F\u7C97\u7EC6",ankle:"\u811A\u8E1D\u7C97\u7EC6",thighLen:"\u5927\u817F\u957F\u5EA6",shinLen:"\u5C0F\u817F\u957F\u5EA6"}}},Xr={topShape:["M3 9Q9 7 16 10Q23 7 29 9L28 19H4Z","M6 10V2H8V8Q11 7 16 11Q21 7 24 8V2H26V10L29 13L27 20H5L3 13Z","M8 2H12Q12 9 16 9Q20 9 20 2H24Q24 9 29 12L27 21H5L3 12Q8 9 8 2","M3 6Q9 2 16 7Q23 2 29 6L26 18L16 22L6 18Z","M2 17H30V19H2Z M3 16L9 3L15 16Z M17 16L23 3L29 16Z","M4 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M18 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0","M3 17L9 2Q11 11 16 15Q21 11 23 2L29 17Q26 22 22 19Q19 22 16 19Q13 22 10 19Q6 22 3 17Z","M5 11V2H7V8L14 13L10 16L14 20H4ZM27 11V2H25V8L18 13L22 16L18 20H28ZM12 12L20 19V21L12 14ZM20 12L12 19V21L20 14Z","M3 6Q6 1 10 5Q13 2 16 7Q19 2 22 5Q26 1 29 6L26 18L16 22L6 18Z"],bottomShape:["M2 6Q16 14 30 6L29 9Q21 11 18 19H14Q11 11 3 9Z","M2 4L16 9L30 4V10Q22 11 18 20H14Q10 11 2 10Z","M5 2H27L30 14Q22 13 19 21H13Q10 13 2 14Z","M5 4H27L30 20H18L16 15L14 20H2Z","M2 5Q16 11 30 5V7L23 10Q18 14 17 21H15Q14 14 9 10L2 7Z","M2 7L16 10L30 7V8L21 11L17 19H15L11 11L2 8Z","M2 5Q6 4 9 8Q13 7 16 11Q19 7 23 8Q26 4 30 5V10Q22 11 18 20H14Q10 11 2 10Z","M2 4L10 9H22L30 4V6L24 10H30V12H23L17 21H15L9 12H2V10H8L2 6Z","M5 3Q8 0 12 3Q16 0 20 3Q24 0 27 3L30 14Q22 13 19 21H13Q10 13 2 14Z"]},Yr=["\u68C9\u5E03","\u857E\u4E1D","\u7EF8\u7F0E","\u76AE\u9769","\u4E1D\u7ED2","\u7F57\u7EB9"],Ba={topPrint:Ho,bottomPrint:Ho,topFabric:Yr,bottomFabric:Yr,pupil:["\u539F\u751F","\u5706\u77B3","\u732B\u77B3","\u661F\u8292","\u7231\u5FC3","\u83F1\u5F62"],topShape:["\u62B9\u80F8","\u7EC6\u540A\u5E26","\u8FD0\u52A8\u80CC\u5FC3","\u957F\u62B9\u80F8","\u4E09\u89D2\u6BD4\u57FA\u5C3C","\u4E73\u8D34","\u82B1\u74E3\u857E\u4E1D","\u4EA4\u53C9\u857E\u4E1D","\u6247\u8D1D\u857E\u4E1D"],bottomShape:["\u4F4E\u8170","V\u8170\u4E09\u89D2","\u9AD8\u8170\u4E09\u89D2","\u5E73\u89D2\u88E4","\u4E01\u5B57\u88E4","\u8FF7\u4F60\u7EC6\u5E26","\u82B1\u74E3\u857E\u4E1D","\u4EA4\u53C9\u857E\u4E1D","\u6247\u8D1D\u857E\u4E1D"]},Da={topColor:["\u4E0A\u88C5\u989C\u8272","#807782","#241f32","#fff3e6","#df7593","#7e8db6","#aa314a"],bottomColor:["\u4E0B\u88C5\u989C\u8272","#807782","#241f32","#fff3e6","#df7593","#7e8db6","#aa314a"],skin:["\u5168\u8EAB\u80A4\u8272","#fad1c9","#ffe8e0","#ffcabc","#edb28d","#c98970","#8b5141"],lipColor:["\u5507\u8272","#e7978e","#ec7674","#d63f52","#a93654","#bc6548","#9b546f"],blush:["\u816E\u7EA2\u989C\u8272","#f3c0b8","#ff788a","#ff976e","#f35461","#e976ab","#cc77a7"],shadow:["\u773C\u5F71\u989C\u8272","#e6b5ab","#a96751","#875276","#c26077","#9174bc","#688dad"],iris:["\u53CC\u773C\u5E95\u8272","#a55229","#4696de","#47af8c","#9663dd","#cf4766","#69748d"],other:["\u89D2\u8272\u53F3\u773C \xB7 \u9996\u8272\u8DDF\u968F\u53CC\u773C","#a55229","#4696de","#47af8c","#9663dd","#cf4766","#69748d"],hair:["\u5934\u53D1\u5E95\u8272","#edb6aa","#352f40","#935639","#edca82","#bcc9df","#9871cb"],ends:["\u53D1\u5C3E\u6E10\u53D8 \xB7 \u9996\u8272\u5173\u95ED","#edb6aa","#e889ac","#7846ad","#638fcc","#4ca39b","#fee2bc"]},Eu=`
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
 }`,Xo="miya.appearance.v1",Ve=Xe.MathUtils.smoothstep,Ee=(t,e,o,r,i)=>Ve(t,e,o)*(1-Ve(t,r,i));function Fa(t,e){t.geometry.setAttribute("tintRest",t.geometry.attributes.position.clone());let o=t.material,r=o.onBeforeCompile.bind(o),i=o.customProgramCacheKey(),n={value:0},s={value:new Xe.Vector4},l={value:new Xe.Vector4},a={value:new Xe.Vector2};o.customProgramCacheKey=()=>i+(e?"irisTint":"hairTint"),o.onBeforeCompile=(d,u)=>{r(d,u),Object.assign(d.uniforms,{pupilKind:n,miyaDye:s,miyaAccent:l,miyaFade:a});let f=`varying vec3 miyaRest;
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
   ${e?Eu:""}
   #ifndef TONE_MAPPING
    gl_FragColor=sRGBTransferEOTF(gl_FragColor);
   #endif`)},o.needsUpdate=!0;function c(d,u){let f=new Xe.Color(u||"#ffffff").convertLinearToSRGB();d.value.set(f.r,f.g,f.b,u?1:0)}return d=>{n.value=d.pupil,c(s,e?d.iris:d.hair),c(l,e?d.other:d.ends),a.value.set((t.name==="bob"||t.name==="bun"?1.55:1.48)+.115*d.fade,.145+.095*d.blend)}}function Cu(t){let e=new Xe.BufferGeometry,o=new Map,r=[],i=[];for(let f of t){let{position:h,normal:p}=f.attributes,g=[];for(let m=0;m<h.count;m++){let x=h.getX(m),M=h.getY(m),v=h.getZ(m),b=[x,M,v].map(S=>Math.round(S*1e6)).join(",");o.has(b)||o.set(b,o.size);let y=g[m]=o.get(b),w=Ee(M,1.11,1.164,1.316,1.38)*(1-Ve(Math.abs(x),.14,.19))*Ve(v,-.02,.038);i.push({p:h,n:p,i:m,id:y,w,rest:w?new Xe.Vector3().fromBufferAttribute(p,m):null})}for(let m of f.index.array)r.push(g[m])}let n=new Xe.BufferAttribute(new Float32Array(o.size*3),3),s=new Xe.Vector3;e.setAttribute("position",n);let l=i.filter(f=>f.w),a=new Set(l.map(f=>f.id)),c=[];for(let f=0;f<r.length;f+=3){let h=r[f],p=r[f+1],g=r[f+2];(a.has(h)||a.has(p)||a.has(g))&&c.push(h,p,g)}e.setIndex(c);let d=new Set(c),u=i.filter(f=>d.delete(f.id));return()=>{for(let{p:f,i:h,id:p}of u)n.copyAt(p,f,h);e.computeVertexNormals();for(let{n:f,i:h,id:p,w:g,rest:m}of l)s.fromBufferAttribute(e.attributes.normal,p),s.lengthSq()&&(s.lerp(m,1-g).normalize(),f.setXYZ(h,s.x,s.y,s.z));for(let f of t)f.attributes.normal.needsUpdate=!0}}function qr(t,e){let o=t.geometry.attributes.position,r=o.array.slice();return i=>{let n=i.chest-.35*(1-i.chest*i.chest),s=Math.min(0,n),l=Math.max(0,n);for(let a=0;a<o.count;a++){let c=r[a*3],d=r[a*3+1],u=r[a*3+2],f=Math.abs(c),h=Math.sign(c),p=0,g=0,m=0;if(e){let x=Ve(u,-.025,.035),M=Ee(f,.003,.021,.049,.067)*Ee(d,1.474,1.491,1.512,1.531)*x,v=Ee(f,.005,.019,.049,.067)*Ee(d,1.509,1.523,1.538,1.556)*x,b=x*Ve(f,.012,.055);p=c*.105*i.width*x*Ee(d,1.42,1.46,1.49,1.55),p+=h*b*(.005*i.cheek*Ee(d,1.458,1.481,1.49,1.524)+.007*i.jaw*Ee(d,1.418,1.439,1.45,1.482)),m=.006*i.fullness*Ee(f,.014,.035,.049,.073)*Ee(d,1.436,1.462,1.475,1.5)*x;let y=x*(1-Ve(d,1.422,1.456));g=-.009*i.chin*y,p+=c*.21*i.chinWidth*y,m+=.007*i.profile*y,p+=h*((f-.034)*.16*i.eyes+.004*i.spacing)*M,g+=((d-1.5015)*(.23*i.eyes+.16*i.opening)+.004*i.eyeY+.003*i.tilt*Ve(f,.027,.055))*M,g+=v*(.004*i.browY+.003*i.browTilt*Ve(f,.024,.052));let w=x*(1-Ve(f,.003,.018)),S=w*Ee(d,1.46,1.47,1.479,1.49);m+=.006*i.nose*w*Ee(d,1.46,1.478,1.496,1.518)+.004*i.tip*S,p+=c*(.24*i.wing*S+.22*i.bridge*w*Ee(d,1.479,1.49,1.502,1.52)),g+=.004*i.noseY*S;let T=x*(1-Ve(f,.017,.034))*Ee(d,1.434,1.445,1.453,1.466);p+=c*.22*i.mouth*T,g+=T*(.0035*i.mouthY+.003*i.smile*Ve(f,.004,.018)+.42*i.lips*(d-1.449)),m+=.004*i.pout*T}else{let x=.078-.025*Ve(f,.022,.119),M=u-x,v=Ee(d,1.126,1.182,1.287,1.366)*(1-Ve(f,.13,.19)),b=v*Ve(u,.012,.084),y=M<.016?Math.max(0,M+.016)**2/.064:M;p=h*((f-.044)*(.145*l+.17*s)+.009*i.bustWidth)*b*Ve(f,0,.041),g=((d-1.237)*(.23*l+.235*s)-.004*l+.012*i.bustY)*b,m=v*y*(.39*l+.45*s);let w=.14*i.waist*Ee(d,.958,1.069,1.095,1.197);p+=c*w,m+=(u+.007)*w;let S=i.hips*Ee(d,.754,.884,.938,1.061);p+=c*.105*S*Ve(f,.028,.126),m-=.026*S*Ve(-u,.021,.13),p+=.082*i.pelvis*c*Ee(d,.69,.855,.95,1.065),m+=.19*i.depth*(u+.008)*Ee(d,.931,1.012,1.107,1.189),m+=.016*i.belly*Ve(u,.018,.073)*Ee(d,.947,1.015,1.06,1.16);let T=Ee(d,.77,.869,.939,1.047)*Ve(-u,.025,.12);g+=.018*i.seatY*T,m-=.017*i.seatDepth*T;let R=(.195*i.legs-.065*i.length-.043*i.ratio)*Ee(d,.112,.272,.695,.9)+.135*i.thigh*Ee(d,.46,.601,.717,.881)+.14*i.calf*Ee(d,.14,.29,.361,.48)+.13*i.ankle*Ee(d,.063,.129,.185,.259),P=.055+.035*Ve(d,.18,.68),k=.085*Xe.MathUtils.lerp(i.shinLen,i.thighLen,Ve(d,.43,.55))*Ee(d,.068,.16,.696,.91);p+=h*(f-P)*(R-k)*Ve(f,.005,.046),m+=(u+.048-.026*Ve(d,.42,.74))*(R-k);let O=Ve(d,1.23,1.29)*(.235*i.arms*Ee(f,.128,.215,.5,.62)+.15*i.upperArm*Ee(f,.154,.23,.31,.399)+.16*i.forearm*Ee(f,.355,.433,.49,.57)+.13*i.wrist*Ee(f,.476,.548,.569,.62)),L=.09*Xe.MathUtils.lerp(i.upperLen,i.foreLen,Ve(f,.33,.4))*Ee(f,.12,.19,.53,.61)*Ve(d,1.23,1.29);g+=(d-1.34)*(O-L),m+=(u+.034)*(O-L)}o.setXYZ(a,c+p,d+g,u+m)}o.needsUpdate=!0}}function za(t,e,o,r,i,n){let s=r.ui,l=s&&document.querySelector("#sliders"),a=Oa(),c=o.filter(Boolean).flat(),d=c.map(D=>Fa(D,!1)),u=[],f={face:[],body:[]},h={},p={};t.scene.traverse(D=>{if(!D.isSkinnedMesh)return;let z=D.material.name;c.includes(D)||(z==="tripo_mat_01a2bc52"?(h.iris||(h.iris=Fa(D,!0)),a.apply(D,!0),f.face.push(qr(D,!0))):(u.push(D.geometry),a.apply(D,!1),f.body.push(qr(D,!1))))}),h.hair=D=>c.forEach((z,Q)=>{z.visible=o[D.style].includes(z),z.visible&&z.userData.loadMap?.(),d[Q](D)});let g=Cu(u),m=Na(t,r,qr,a,i,n),x=D=>t.humanoid.getRawBoneNode(D),M=["chest","upperChest"].map(D=>{let z=x(D),Q=t.humanoid.getNormalizedBoneNode(D);return{joint:z,proxy:Q,rest:z.position.clone(),neutral:Q.position.clone()}}),v=()=>.065*p.length+.043*p.ratio,b=["left","right"].map(D=>{let z=["UpperArm","LowerArm","Hand","UpperLeg","LowerLeg","Foot"].map(Q=>x(D+Q));return{side:D,chain:z,origin:z[0].position.clone(),scales:z.map(Q=>Q.scale.clone())}}),y=()=>[1+p.upperLen*.09,1+p.foreLen*.09,1,1+v()+p.thighLen*.085,1+v()+p.shinLen*.085,1];function w(D){if(D==="makeup"||D==="clothes"){a.update(p),m.inner();return}for(let z of f[D])z(p);if(D==="face"&&(h.iris(p),h.hair(p),a.update(p)),D==="body"){g(),m.fit(p);for(let{joint:Q,rest:ie}of M)Q.position.copy(ie).multiplyScalar(1-.15*p.ratio);t.scene.scale.setScalar(1+p.height*.085);let z=y();for(let{chain:Q,origin:ie,scales:Z}of b)Q[0].position.copy(ie).multiplyScalar(1+p.shoulder*.19),Q.forEach((G,J)=>G.scale.copy(Z[J]).multiplyScalar(z[J]/(z[J-1]||1)))}}let S=D=>D==="sway"?.66:0,T=r.initial||{};if(s&&!r.initial)try{T=JSON.parse(localStorage.getItem(Xo))||{},T.chest===-.25&&localStorage.getItem(Xo+".fit")!=="2"&&delete T.chest}catch{}function R(){if(s){try{localStorage.setItem(Xo,JSON.stringify(p)),localStorage.setItem(Xo+".fit","2")}catch{}document.querySelector(".caption span").textContent=Object.entries(p).some(([D,z])=>typeof z=="number"?z!==S(D):!!z)?"\u81EA\u5B9A\u4E49\u5F62\u8C61":"\u57FA\u7840\u5F62\u8C61"}}let P="face",k=0,O=s&&document.querySelector("#editView");O&&O.querySelectorAll("button").forEach((D,z)=>D.onclick=()=>{k=z*Math.PI/4,V()});let L={clothes:"\u4E0A\u88C5",face:"\u8F6E\u5ED3",body:"\u6BD4\u4F8B",makeup:"\u80A4\u8272"},C=["face","makeup","body"],V=()=>e(P==="makeup"?"face":P,k),_=[],I=[],U=Xo+".slots",B=[];if(s)try{let D=JSON.parse(localStorage.getItem(U));Array.isArray(D)&&(B=D)}catch{}function W(D){for(let[z,Q]of Object.entries(Ba))p[z]=Q[D[z]]&&Number.isInteger(D[z])?D[z]:0;m.load(p,D),p.style=Number.isInteger(D.style)&&o[D.style]?D.style:0;for(let z of Object.values(Mi))for(let Q of Object.values(z))for(let ie of Object.keys(Q))p[ie]=Xe.MathUtils.clamp(Number(D[ie]??S(ie))||0,-1,1);for(let z of Object.keys(Da))p[z]=/^#[0-9a-f]{6}$/i.test(D[z])?D[z]:"";w("face"),w("body")}let F=W;s?q():(m.init(p),W(T));function q(){m.init(p,A),W(T);let D={...p};R(),l.innerHTML=`
  <div class="segments"><button>\u9762\u90E8</button><button>\u5986\u5BB9</button><button>\u4F53\u578B</button></div>
  <div class="parts"></div><div class="adjust"></div>
  <div class="editActions"><button>\u64A4\u9500</button><button>\u91CD\u505A</button><button>\u8FD8\u539F\u672C\u7EC4</button></div>
  <div class="looks"><select aria-label="\u5F62\u8C61\u65B9\u6848"></select><button>\u4FDD\u5B58\u65B9\u6848</button><button>\u4F7F\u7528</button></div>
  <div role="status"></div>`;let[z,Q,ie]=l.querySelectorAll(".editActions button"),[Z,G]=l.querySelectorAll(".looks button"),J=l.querySelector("select"),N=l.querySelector("[role=status]"),j=document.querySelector("#wearUndo"),te=document.querySelector("#wearRedo");function E(){z.disabled=j.disabled=!_.length,Q.disabled=te.disabled=!I.length,G.disabled=!B[J.selectedIndex];for(let[K,ce]of[...J.options].entries())ce.textContent="\u65B9\u6848 "+(K+1)+(B[K]?"":" \xB7 \u7A7A")}for(let K=0;K<5;K++)J.add(new Option("",K));J.onchange=()=>{N.textContent="",E()};function A(){JSON.stringify(D)!==JSON.stringify(p)&&(_.push(D),_.length>60&&_.shift(),I.length=0,D={...p},R(),E(),N.textContent="")}function H(K,ce){K.length&&(ce.push(D),W(K.pop()),D={...p},R(),re(),!l.parentElement.hidden&&P!=="body"&&requestAnimationFrame(()=>V()))}z.onclick=()=>H(_,I),Q.onclick=()=>H(I,_),Z.onclick=()=>{let K=J.selectedIndex;if(B[K]&&!confirm("\u8986\u76D6\u65B9\u6848 "+(K+1)+" \u7684\u5168\u90E8\u5916\u89C2\u8BBE\u7F6E\uFF1F"))return;let ce=B.slice();ce[K]={...p};try{localStorage.setItem(U,JSON.stringify(ce)),B=ce,E(),N.textContent="\u5DF2\u4FDD\u5B58\u5230\u65B9\u6848 "+(K+1)}catch{N.textContent="\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6D4F\u89C8\u5668\u5B58\u50A8\u6743\u9650"}};function X(K){W(K),A(),re(),!l.parentElement.hidden&&P!=="body"&&requestAnimationFrame(()=>V())}G.onclick=()=>X(B[J.selectedIndex]),document.querySelector("#restore").onclick=()=>X({});let $={\u773C\u8272:"pupil",\u4E0A\u88C5:"topShape",\u4E0B\u88C5:"bottomShape"},ee={\u4E0A\u88C5:["topColor"],\u4E0B\u88C5:["bottomColor"],\u80A4\u8272:["skin"],\u5507\u5986:["lipColor"],\u816E\u7EA2:["blush"],\u773C\u5F71:["shadow"],\u773C\u8272:["iris","other"],\u5934\u53D1:["hair","ends"]};j.onclick=z.onclick,te.onclick=Q.onclick,document.querySelector("#wearClear").onclick=()=>{document.querySelector("#underwear").hidden?m.clear():xe("clothes")},ie.onclick=()=>xe(P);function xe(K){let ce=L[K],ue={...p};for(let fe of[...Object.keys(Mi[K][ce]),...ee[ce]||[]])delete ue[fe];if(ce==="\u5934\u53D1"&&(ue.style=0),K==="clothes"){let fe=ce==="\u4E0A\u88C5"?"top":"bottom";delete ue[fe+"Fabric"],delete ue[fe+"Print"]}delete ue[$[ce]],X(ue)}function oe(K,ce){let[ue,...fe]=Da[ce],me=document.createElement("div");me.className="palette",me.innerHTML="<h3>"+ue+"</h3><div>"+fe.map((he,ve)=>'<button style="background:'+he+'" title="'+(ve?he:"\u9ED8\u8BA4")+'"></button>').join("")+'<input type="color" aria-label="\u81EA\u5B9A\u4E49'+ue+'" title="\u81EA\u5B9A\u4E49\u989C\u8272"></div>';let Ae=me.querySelector("input");function be(he){if(p[ce]=he,Ae.value=he||fe[0],me.querySelectorAll("button").forEach((ve,Se)=>ve.setAttribute("aria-pressed",he===(Se?fe[Se]:""))),Ae.classList.toggle("custom",!!he&&!fe.slice(1).includes(he)),["topColor","bottomColor","skin","lipColor","blush","shadow"].includes(ce)?a.update(p):h[ce==="hair"||ce==="ends"?"hair":"iris"](p),ce==="ends")for(let ve of K.querySelectorAll("input[type=range]"))ve.disabled=!he}me.querySelectorAll("button").forEach((he,ve)=>he.onclick=()=>{be(ve?fe[ve]:""),A()}),Ae.oninput=()=>be(Ae.value),Ae.onchange=A,be(p[ce]),K.append(me)}function re(){N.textContent="",l.querySelectorAll(".segments button").forEach((K,ce)=>K.classList.toggle("on",P===C[ce])),ge(P,l),ge("clothes",document.querySelector("#underwear")),E()}function ge(K,ce){let ue=ce.querySelector(".parts"),fe=ce.querySelector(".adjust");ue.classList.toggle("clothingTabs",K==="clothes"),ue.classList.toggle("makeupTabs",K==="makeup"),ue.replaceChildren(),fe.replaceChildren();let me=L[K];for(let be of Object.keys(Mi[K])){let he=document.createElement("button");he.textContent=be,he.classList.toggle("on",me===be),he.onclick=()=>{L[K]=be,re()},ue.append(he)}let Ae=$[me];if(Ae){if(K==="clothes"){let he=document.createElement("h3");he.textContent="\u6B3E\u5F0F",fe.append(he)}let be=document.createElement("div");if(be.className="parts hairstyles",be.dataset.choice=Ae,Xr[Ae]&&be.classList.add("innerShapes"),Ba[Ae].forEach((he,ve)=>{let Se=document.createElement("button");Se.setAttribute("aria-pressed",ve===p[Ae]),Se.textContent=he,Se.classList.toggle("on",ve===p[Ae]),Xr[Ae]&&Se.insertAdjacentHTML("afterbegin",`<svg viewBox="0 0 32 24" aria-hidden="true"><path fill="currentColor" d="${Xr[Ae][ve]}"/></svg>`),Se.onclick=()=>{p[Ae]=ve,w(K),A(),re()},be.append(Se)}),fe.append(be),K==="clothes"){let he=Ae==="topShape"?"top":"bottom",ve=he+"Fabric",Se=document.createElement("h3");Se.textContent="\u9762\u6599\u4E0E\u56FE\u6848";let Qe=document.createElement("div");Qe.className="parts fabrics",Qe.dataset.fabric=ve,Yr.forEach((pe,gt)=>{let tt=document.createElement("button");tt.textContent=pe,tt.classList.toggle("on",p[ve]===gt),tt.setAttribute("aria-pressed",p[ve]===gt),tt.onclick=()=>{p[ve]=gt,w(K),A(),re()},Qe.append(tt)}),fe.append(Se,Qe);let Le=he+"Print",Ze=document.createElement("div");Ze.className="parts prints",Ho.forEach(([pe,gt],tt)=>{let st=document.createElement("button");st.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${gt}"/></svg>${pe}`,st.classList.toggle("on",p[Le]===tt),st.setAttribute("aria-pressed",p[Le]===tt),st.onclick=()=>{p[Le]=tt,w(K),A(),re()},Ze.append(st)}),fe.append(Ze)}}if(me==="\u5934\u53D1"){let be=document.createElement("div");be.className="parts hairstyles",Fs.forEach((he,ve)=>{if(!he)return;let Se=document.createElement("button");Se.textContent=he,Se.classList.toggle("on",p.style===ve),Se.onclick=()=>{p.style=ve,h.hair(p),A(),re()},be.append(Se)}),fe.append(be)}for(let be of ee[me]||[])oe(fe,be);if(me==="\u6BD4\u4F8B"||["\u80A4\u8272","\u5507\u5986","\u816E\u7EA2","\u773C\u5F71"].includes(me)){let be=document.createElement("p");be.textContent=me==="\u6BD4\u4F8B"?"\u4E0A\u4E0B\u8EAB\u6BD4\u5411\u5DE6\u62C9\u957F\u4E0A\u8EAB\uFF0C\u5411\u53F3\u62C9\u957F\u53CC\u817F\uFF0C\u7AD9\u7ACB\u603B\u8EAB\u9AD8\u57FA\u672C\u4E0D\u53D8\u3002":"\u9996\u4E2A\u8272\u5757\u6062\u590D\u539F\u8272\uFF0C\u5F69\u8272\u5706\u73AF\u53EF\u81EA\u9009\u989C\u8272\u3002",fe.append(be)}for(let[be,he]of Object.entries(Mi[K][me])){let Le=function(){let Ze=Math.round(100*p[be]);Se.value=Ze,ve.lastChild.textContent=be==="sway"?Ze+"%":Qe?Math.round(50+Ze/2)+"%":(Ze>0?"+":"")+Ze},ve=document.createElement("label");ve.innerHTML="<span>"+he+'</span><input type="range" min="-100" max="100" aria-label="'+he+'"><output></output>';let Se=ve.querySelector("input");me==="\u5934\u53D1"&&be!=="sway"&&(Se.disabled=!p.ends);let Qe=be.endsWith("Alpha");(be==="gloss"||be==="sway")&&(Se.min=0),Le(),Se.oninput=()=>{p[be]=Se.valueAsNumber/100,Le(),me==="\u5934\u53D1"?h.hair(p):w(K)},Se.onchange=A,Se.ondblclick=()=>{Se.value=100*S(be),Se.oninput(),A()},fe.append(ve)}}l.querySelectorAll(".segments button").forEach((K,ce)=>K.onclick=()=>{P=C[ce],k=0,re(),V()}),re(),F=X}return{snapshot:()=>({...p}),apply:D=>F(D),ready:m.ready,preload:m.preload,open:()=>{m.hide(!1),V()},leave:()=>m.hide(!1),prepareClothes:m.prepare,drape:m.drape,style:()=>p.style,sway:()=>Math.max(0,p.sway),armPadding:()=>.036*(.235*p.arms+.15*p.upperArm),extraHeight:()=>Math.max(0,.14*p.height+.053*p.length+.033*p.thighLen+.037*p.shinLen),ground(){for(let{proxy:J,neutral:N}of M)J.position.copy(N).multiplyScalar(1-.15*p.ratio);if(!v()&&!p.thighLen&&!p.shinLen)return;let D=J=>t.humanoid.getNormalizedBoneNode(J),z=D("hips"),Q=new Xe.Vector3,ie=y(),Z=1/0,G=1/0;for(let{side:J}of b){let N=A=>D(J+A).getWorldPosition(Q).y,j=N("UpperLeg"),te=N("LowerLeg"),E=N("Foot");Z=Math.min(Z,E),G=Math.min(G,j+(te-j)*ie[3]+(E-te)*ie[4])}z.position.y+=(Z-G)/t.scene.scale.y}}}var Ha={desktop:{idle:15,fps:30,physics:15,shadow:1024,pixelRatio:1},island:{idle:24,fps:60,physics:30,shadow:1536,pixelRatio:1.25},studio:{idle:24,fps:30,physics:0,shadow:2048,pixelRatio:2}};function Qr(t){if(!t||typeof t!="object"||Array.isArray(t))throw Error("\u65E0\u6548\u7684\u5F62\u8C61\u6587\u4EF6");if(t.version===void 0)return t;if(t.version!==1||t.avatar!=="miya"||!t.values||typeof t.values!="object"||Array.isArray(t.values))throw Error("\u4E0D\u652F\u6301\u7684\u5F62\u8C61\u7248\u672C");return t.values}var Wa=class t{static async create(e={}){let o=new t;try{return await o.init(e),o}catch(r){throw o.dispose(),r}}async init({scene:e,base:o=new URL("./",import.meta.url),quality:r="island",look:i,editor:n,bake:s=!1}){this.setQuality(r),this.base=new URL(o,import.meta.url),this.controller=new AbortController;let l=async y=>{let w=await fetch(new URL(y,this.base),{signal:this.controller.signal});if(!w.ok)throw Error("\u8D44\u6E90\u52A0\u8F7D\u5931\u8D25 "+y);return y.endsWith(".gz")?new Response(w.body.pipeThrough(new DecompressionStream("gzip"))).json():w.json()},a=new Qo().register(y=>new Es(y)),[c,d,u,f]=await Promise.all([a.loadAsync(new URL("avatar.vrm",this.base).href),l("motions.json"),l("idles.json"),l("inner.json")]),h=this.vrm=c.userData.vrm;this.root=h.scene,this.clips=d,this.variants=u;let p=this.rig=Xs(h,d);Os(h,f),this.root.traverse(y=>{y.frustumCulled=!1,p.blendBodyWeights(y)});let g=await zs(h,this.base);this.strands=js(h,g);let m=this.secondary=Gs(h);for(let y of["run","walk"])p.bake(y,m);h.humanoid.resetNormalizedPose(),p.updateLegSkin();let x=new WeakSet,M=this.textures=new Set,v=y=>{if(!y||x.has(y))return;x.add(y);let w=y.onBeforeCompile,S=y.customProgramCacheKey();y.customProgramCacheKey=()=>S,y.onBeforeCompile=function(T,R){w.call(this,T,R);for(let P of Object.values(T.uniforms))P.value?.isTexture&&M.add(P.value)}},b=this.assets={textures:M,ui:!!n,initial:i&&Qr(i),load:y=>l("wear-"+y+".gz"),bind:y=>{if(!(x.has(y)||!y.material)){x.add(y),(y.geometry?.attributes.weave||y.geometry?.attributes.innerEdge)&&(m.bindMotion(y),this.decorate?.(y));for(let w of[y.material].flat())v(w)}}};s&&(b.bake=await Promise.all(it.map(async([,y])=>[y,await b.load(y)]))),this.editor=za(h,n?.focus,g,b,p.blendBodyWeights,f),this.root.traverse(b.bind),await this.ready(),n||(d.idle=await l(u[0].key+".json")),this.play(n?"stand":"idle"),e?.add(this.root),this.update(0)}ready(){return this.editor.ready()}exportAppearance(){return{version:1,avatar:"miya",values:this.editor.snapshot()}}prepareAppearance(e){return this.editor.preload(Qr(e))}async loadAppearance(e){this.editor.apply(Qr(e)),this.reset=!0,await this.ready()}async wear(e,o){let r=gi(it).filter(n=>n.key===e&&(!o||n.rack===o));if(!r.length)throw Error("\u672A\u77E5\u6B3E\u5F0F\u6216\u90E8\u4F4D "+e);let i=this.editor.snapshot();r[0].rack==="full"?i.top=i.bottom="":i.full="";for(let n of r)i[n.rack]=e;await this.loadAppearance(i)}async clear(e){if(e&&!Gt.includes(e))throw Error("\u672A\u77E5\u90E8\u4F4D");let o=this.editor.snapshot();for(let r of e?[e]:Gt)o[r]="";await this.loadAppearance(o)}setQuality(e){if(!Object.hasOwn(Ha,e))throw Error("\u672A\u77E5\u753B\u8D28");this.quality=e,this.profile=Ha[e],this.reset=!0,this.acc=0}play(e){if(!["stand","idle","walk","run","jump"].includes(e))throw Error("\u672A\u77E5\u52A8\u4F5C");this.action=e,this.time=0,this.reset=!0,this.duration=this.clips[e]?.duration??(e==="jump"?1.6:1)}update(e){this.time=(this.time+e)%this.duration,this.sample(this.action,this.time,this.time/this.duration,e)}sample(e,o,r,i,n=!1){n||=this.reset,this.reset=!1,n&&(this.acc=this.elapsed=0,this.strands.reset());let s=this.editor;this.shadowOpacity=this.rig.sample(e,o,r),this.poseModifier?.(this.vrm.humanoid),s.ground(),this.vrm.update(Math.min(.04,i)),this.acc+=i,this.elapsed+=i;let l=this.profile.physics;if(n||!l||!i||this.acc+1e-6>=1/l){let a=i?this.elapsed:0;this.elapsed=0,this.acc=l&&i&&!n?Math.max(0,Math.min(1/l,this.acc-1/l)):0,s.drape(a,n,this.quality),this.strands.update(e,s.style(),s.sway(),a)}this.secondary.update(e,r,s.armPadding())}dispose(){if(this.assets&&(this.assets.closed=!0),this.controller?.abort(),!this.root)return;this.root.removeFromParent();let e=new Set(this.textures);this.root.traverse(o=>{o.geometry&&e.add(o.geometry),o.skeleton&&e.add(o.skeleton);for(let r of[o.material].flat())if(r){e.add(r);for(let i of Object.values(r))i?.isTexture&&e.add(i)}});for(let o of e)o.dispose();this.textures?.clear(),this.clips=this.variants=null,this.root=this.vrm=this.editor=this.rig=this.strands=this.secondary=this.assets=this.decorate=null}};export{Wa as Miya,Ha as profiles,Qr as readLook,ja as studioEnvironment,Ga as studioMaterials};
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
