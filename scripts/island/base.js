import * as T from './three.module.min.js'
const $=id=>document.getElementById(id), canvas=$('view'),V=(...a)=>new T.Vector3(...a),C=n=>new T.Color(n)
// 动作模式：界面藏起来，只剩场景、准星和地图。
function actionMode(){return document.body.classList.contains('clean')}
const {sin,cos,sqrt,hypot,abs,floor,PI,pow,max,min,exp}=Math,TAU=2*PI
let seed=32729
function rand(a=0,b=1){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296}
const pick=arr=>arr[floor(rand(0,arr.length))],clamp=(x,a=0,b=1)=>max(a,min(b,x)),mix=(a,b,t)=>a+(b-a)*t
function smooth(a,b,x){let t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const grid=Float32Array.from({length:65536},()=>rand(-1,1))
function noise(x,y){
 let i=floor(x),j=floor(y),a=smooth(0,1,x-i),b=smooth(0,1,y-j),f=(u,v)=>grid[(u&255)+((v&255)<<8)]
 return mix(mix(f(i,j),f(i+1,j),a),mix(f(i,j+1),f(i+1,j+1),a),b)
}
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false
const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.06,530)
let place=0,season=0,weather=0,phase=1,now=0
const sun=new T.DirectionalLight(0xffedd3,2.3),hemi=new T.HemisphereLight(0xfff7ed,0xb4aa99,1.48)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-28,right:28,bottom:-26,top:26,near:1,far:95})
sun.shadow.mapSize.set(2048,2048)
sun.shadow.bias=-.00022;sun.shadow.normalBias=.027;sun.shadow.radius=1.55
scene.add(sun,sun.target,hemi)
scene.fog=new T.FogExp2('#cde9ee',.005)
const island=new T.Group(),room=new T.Group()
scene.add(island,room)
function texture(data,size){
 const map=new T.DataTexture(data,size,size,T.RGBAFormat)
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;map.generateMipmaps=true
 map.wrapS=map.wrapT=T.RepeatWrapping;map.needsUpdate=true
 return map
}
let pixels=new Uint8Array(512*512*4)
for(let j=0;j<512;j++)for(let i=0;i<512;i++){
 let k=(j*512+i)*4
 pixels[k]=128+126*noise(i/2,j/2)
 pixels[k+1]=rand(0,255)
 pixels[k+2]=128+125*noise(j/2,i/2)
 pixels[k+3]=255
}
const textures={}
for(let key in assets){
 let tex=new T.TextureLoader().load(assets[key],()=>{renderer.shadowMap.needsUpdate=true})
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;textures[key]=tex
}
const U={timber:{value:textures.wood},brush:{value:textures.wash},stone:{value:textures.bark},grain:{value:texture(pixels,512)},clock:{value:0},winter:{value:0},month:{value:0},lit:{value:0},wet:{value:0},tint:{value:C('#ffffff')},haze:{value:C('#a8dfff')},fogginess:{value:0},sunDir:{value:V()},skyColor:{value:C('#3289cf')},sunColor:{value:C('#fff7d6')},night:{value:0},moonlight:{value:0},indoors:{value:0}}
U.dive={value:0};U.see={value:0};U.seeAt={value:V()};U.scheme={value:1};U.roomSchemes={value:new T.Vector4(1,1,1,1)};U.toon={value:0}
const shared=`
uniform sampler2D grain,timber,brush,stone;
uniform vec4 roomSchemes;
uniform float tide,torch,flurry,windTime,gust,quality,puddle,afterRain;
uniform float toon,dive,clock, winter, month, lit, wet, fogginess,night,moonlight,indoors;
uniform vec3 tint,haze,sunDir,skyColor,sunColor;
float n(vec2 p){return texture2D(grain,p/256.).x;}
float fb(vec2 p){return n(p)*.52+n(p*2.19)*.25+n(p*4.36)*.14+n(p*9.)*.09;}
// Grass, canopy and moss share cool and sunlit yellow-green patches.
// Use world coordinates so patches remain aligned as the camera moves.
vec3 meadow(vec3 c,vec2 p){
 if(month>=2.)return c;
 float patchLight=smoothstep(.39,.59,n(p*.39)+.12*(n(p*1.42)-.5));
 float green=smoothstep(-.095,.09,(c.g-c.r)/max(.01,c.g));
 vec3 shade=c*vec3(.53,1.04,1.09)+vec3(.0,.0,.21)*c.g;
 vec3 gold=c*vec3(.87,1.14,1.13)+vec3(.03,.0,.066)*c.g;
 return mix(c,mix(shade,gold,patchLight),green*(month==1.?.55:1.));
}
`
// One shared uniform switches the scene, including newly created materials.
// Quantize the shadowed fraction of the sun, leaving albedo and emission intact.
function prepareLambert(s){
 Object.assign(s.uniforms,U)
 s.fragmentShader=shared+s.fragmentShader.replace('#include <opaque_fragment>',`
 #if NUM_DIR_LIGHTS > 0
 if(toon>.5){
   vec3 sunlit=diffuseColor.rgb*directionalLights[0].color*RECIPROCAL_PI;
   float light=dot(reflectedLight.directDiffuse,vec3(1.))/max(.0001,dot(sunlit,vec3(1.)));
   float aa=clamp(.6*fwidth(light),.028,.105);
   float halfTone=smoothstep(.16-aa,.16+aa,light);
   float fullTone=smoothstep(.61-aa,.61+aa,light);
   float band=.47*halfTone+.42*fullTone;
   vec3 ambient=reflectedLight.indirectDiffuse;
   vec3 shade=ambient*vec3(.72,.94,1.42)+vec3(.04,.088,.19)*dot(ambient,vec3(.3,.6,.1));
   float facing=abs(dot(normal,normalize(vViewPosition)));
   float rim=(1.-smoothstep(.08,.32,facing))*halfTone;
   outgoingLight=mix(shade,ambient,band)+sunlit*(band+.21*rim)+totalEmissiveRadiance;
 }
 #endif
 #include <opaque_fragment>`)
}
let toonOn=islandPrefs.toon??false,studioLine=islandPrefs.studioLine??50
U.toon.value=+toonOn
function setToon(on){
 toonOn=!!on;U.toon.value=+toonOn;rememberIsland('toon',toonOn)
 nextReflection=0
}
const matte=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
matte.onBeforeCompile=s=>{
 prepareLambert(s)
 s.vertexShader=shared+`attribute float kind; flat varying float type; flat varying float eave; varying vec3 wp; varying vec3 wn;\n`+s.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 type=mod(kind,100.);eave=step(99.,kind);
 wp=(modelMatrix*vec4(position,1.)).xyz;
 wn=mat3(modelMatrix)*normal;
 if(kind==23.){
   float anchor=smoothstep(.02,.77,6.72-wp.y)*smoothstep(.2,.76,abs(wp.y-5.41));
   float wind=(.054+.034*sin(windTime*2.36+wp.x*2.51+wp.y*1.5))*(1.+gust)*anchor;
   if(abs(wn.x)>.74 && wp.x< -9.7)transformed.x+=wind;
   else transformed.z+=wind*(wp.z< -4.?1.:-1.);
 }
 if(kind==21.){
  float flow=(.052*sin(clock*1.63+wp.x*1.19+wp.y)+.045*cos(clock*1.36+wp.z))*(.64+sin(wp.y*3.)*.32);
  transformed.x+=flow;transformed.z+=.5*flow;
 }
 if(kind==15.) {
  float chest=smoothstep(.01,.22,position.x)*(1.-smoothstep(.275,.51,position.x));
  float breath=sin(clock*1.78)+.126*sin(clock*3.56);
  transformed.y+=.011*chest*breath*smoothstep(4.69,4.88,wp.y);
  transformed.z+=.008*chest*breath*sin((position.z+4.128)*6.51);
 }
 if(kind==2.||kind==4.||kind==5.||kind==6.){
 float wave=sin(wp.x*1.5+wp.z+windTime*2.2)*.022 + sin(wp.z*3.1+windTime*3.6)*.009;
 if(kind==4.)wave+=.056*sin(wp.x*.4+wp.z*.28+windTime*1.7)*smoothstep(3.76,8.1,wp.y)*(gust+.66*flurry);
 transformed.x+=wave*(1.+wet*1.3);
 }`)
 s.fragmentShader=`flat varying float type; flat varying float eave; varying vec3 wp;varying vec3 wn;uniform float see;uniform vec3 seeAt;\n`+s.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 if(see>.5&&(type==4.||type==5.||type==12.)){
  vec3 rel=-vViewPosition,axis=(viewMatrix*vec4(seeAt,1.)).xyz;
  float reach=length(axis),along=dot(rel,axis)/reach;
  float keep=smoothstep(.68,1.,length((rel-axis*along).xy/vec2(.15,.25))/max(.001,along));
  keep=min(keep,smoothstep(.9,1.7,length(rel)));
  if(along<reach&&keep<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
 }
 bool interior=wp.y>4.53 && ((wp.x>-7.09 && wp.x<.34 && wp.z>-6.76 && wp.z<-.955 && wp.y<7.51)||
  (wp.x>-.34&&wp.x<3.53&&wp.z>-6.76&&wp.z<-.404&&wp.y<7.18)||
  (wp.x>-10.32&&wp.x< -6.92&&wp.z> -5.08&&wp.z<-.63&&wp.y<7.04));
 if((eave>.5||type==4.)&&interior)discard;
 vec2 p=wp.xz+vec2(.53,1.27)*wp.y;
 float g=n(p*37.)-.5;
 float d=n(p*4.)-.5;
 float fleck=texture2D(grain,p*.13).y-.5;
 float y=normalize(wn).y*(gl_FrontFacing?1.:-1.);
 vec3 b=diffuseColor.rgb;
 float l=dot(b,vec3(.26,.62,.12));
 if(type==1.||type==2.||type==5.){
  if(month==1.) b*=vec3(.57,.89,1.23);
  if(month==2.) b=mix(b,l*vec3(1.6,.83,.24),type==5.? .95:.78);
  if(month==3.) b=mix(b,l*vec3(.65,.78,.85),.65);
 }
 if(type==4.){
  if(month==1.) b=l*vec3(.27,.67,.086);
  if(month==2.) b=mix(vec3(.51,.042,.017),vec3(1.,.42,.04),smoothstep(.2,.94,l));
  if(month==3.) b=l*vec3(.85,.97,1.08);
 }
 if(type==6. && month==3.) b=vec3(.73,.82,.85);
 vec3 pigment=b;
 if(type==3.) {
  vec2 wood=abs(y)>.71?vec2(wp.x,wp.z*.66):vec2(wp.y*2.2,(wp.x+wp.z)*.53);
  float line=n(wood*vec2(2.68,1.13));
  float vein=n(wood*vec2(57.,4.8)+line*2.1);
  wood.x+=(line-.5)*.042+.007*(vein-.5);
  vec3 grainColor=texture2D(timber,wood*.83).rgb;
  b*=.9+.159*vein+.086*line-.117*smoothstep(.838,.949,vein);
  b*=.29+grainColor*vec3(1.37,1.79,2.29)+g*.084;
 }
 float scheme=wp.x< -7.04?roomSchemes.w:wp.x< -1.38?roomSchemes.x:wp.z< -3.9?roomSchemes.y:roomSchemes.z;
 if(scheme>.5 && wp.x> -10.29&&wp.x<3.54&&wp.z<-.43&&wp.z> -6.745&&wp.y>4.444&&wp.y<7.49){
  bool pop=scheme>1.5;
  if(type==3.){
   float shade=dot(b,vec3(.31,.52,.17));
   vec3 oak=pop?vec3(.13,.158,.216):vec3(.91,.727,.517);
   if(wp.y<4.604&&abs(y)>.8){
    oak=pop?vec3(.72,.63,.524):vec3(1.19,.97,.738);
    b=oak*(.54+.39*shade+.093*n(wp.xz*vec2(48.,4.)));
   }else b=oak*(.48+.79*shade+.09*d);
  }
  if(type==23.)b=mix(b,pop?vec3(.443,.691,.825):vec3(.936,.983,.996),.83);
  if(type==16.&&l>.34)b=pop?vec3(.589,.737,.739):vec3(.96,.953,.81);
  if(type==8.&&lit<.1)b=pop?vec3(.46,.64,.701):vec3(.95,.93,.816);
 }
 if(type==19.){
  vec2 rockUV=vec2(wp.x*.83+wp.z*.62,wp.y+.24*wp.x-.175*wp.z);
  float pores=n(rockUV*47.);
  float layers=n(rockUV*vec2(2.3,23.)+n(p*2.)*.62);
  float cracks=smoothstep(.426,.496,abs(layers-.5)+.066*g);
  b*=.51+.25*layers+.21*pores+.38*texture2D(stone,rockUV*.93).r-.36*cracks;
  b*=mix(vec3(.47,.52,.53),vec3(1.),smoothstep(.19,.71,wp.y+.14*d));
  b=mix(b,b*vec3(.41,1.,.47),smoothstep(.65,.79,n(p*3.)+.23*g)*smoothstep(.079,.31,wp.y));
 }
 if(type==18.){
  vec2 patchUv=wp.xz;
  float pale=n(patchUv*.52);
  float sandRipples=sin(32.*(wp.x*.82+wp.z*.36)+3.*n(patchUv*1.62)+.81*sin(wp.z*2.1));
  b*=.87+.24*pale+.14*g+.118*fleck+.088*texture2D(brush,patchUv*.55).g+.046*sandRipples;
  float strand=wp.y-tide+.048*d+.013*g;
  b*=mix(vec3(.69,.718,.73),vec3(1.),smoothstep(.06,.461,strand));
  float banks=n(wp.xz*.63)+.18*g+.2*d;
  b=mix(b,b*vec3(.748,.831,.69),smoothstep(1.56,2.72,wp.y+.37*d+.34*banks)*smoothstep(.36,.89,banks));
  b*=.81+.121*n(p*1.62)+.036*cos(dot(p,vec2(5.,19.))+6.*n(p*.72));
 }
 if(type==17.){
  vec2 uv=vec2(wp.x+wp.z*.783,wp.y);
  uv.x+=.104*n(uv*vec2(2.,1.22))+.018*n(uv*8.);
  float groove=n(uv*vec2(22.,3.4));
  float fissure=n(uv*vec2(81.,12.));
  float patches=texture2D(stone,uv*vec2(1.3,.63)).r;
  b*=.38+.72*patches+.5*groove+.18*fissure;
  b=mix(b,b*vec3(1.66,1.68,1.48),smoothstep(.74,.85,groove+.2*d));
  float moss=smoothstep(.63,.72,.52*patches+.38*n(p*1.91)+.19*g+.23*max(y,.0));
  b=mix(b,vec3(.192,.216,.063),moss*(1.-.76*winter));
 }
 if(type==16.){
  b*=.91+.105*texture2D(brush,p*.42).r+.18*d;
 }
 if(type==12.||type==13.)b*=.94+.075*texture2D(brush,p*.73).r;
 if(type==11.||type==23.){
  vec2 thread=vec2((wp.x+wp.z)*184.,(wp.y+wp.z*.36)*196.);
  b*=.94+.062*sin(thread.x)+.06*cos(thread.y)+.054*d;
 }
 if(type==7.)b*=.5+texture2D(stone,vec2(wp.x+wp.z*.71,wp.y+wp.z*.31)*.7).r;
 if(type==1.)b*=.47+texture2D(brush,wp.xz*.25).g*.8;
 if(type==0.&&wp.y<3.31)b*=.82+.31*texture2D(brush,wp.xz*.34).r;
 if(type==7.)b*=.83+.31*n(p*1.7)+.51*d+.24*g;
 if(type==7.||type==1.)b*=.78+.38*smoothstep(-.1,.5,wn.y)+.12*d;
 b*=1.+(.25*g+.19*fleck+.24*d)*(type==7.?1.33:(type==1.||type==5.?.53:.87));
 // Leave room finishes intact. Simplify high-frequency texture outside.
 if(toon>.5&&!interior){
  b=mix(pigment,b,type==3.?.44:.21);
  if(type==1.||type==2.||type==5.||(type==4.&&month==1.))b=meadow(b,wp.xz);
  if(type==4.&&month==0.)b*=vec3(1.08,.93,1.03);
  if(type==7.||type==19.)b*=vec3(.85,.98,1.19)*(.91+.11*smoothstep(-.08,.08,d));
  if(type==18.)b*=vec3(.94,.95,1.09)*mix(.62,1.,smoothstep(.08,.33,wp.y-tide+.058*d));
  if(eave>.5&&type==0.)b*=vec3(.52,.91,1.44);
 }
 if(!interior && type!=8. && type!=9. && type<20. && wp.y>-.12){
  float snow=smoothstep(.13,.68,y+.37*d+.26*g+.12*fleck)*winter;
  b=mix(b,vec3(.708,.825,.949)*(1.+g*.096+.16*d),snow*.943);
  b*=1.-wet*.17;
  if(type==7.)b*=mix(.47,1.,smoothstep(-.18,1.69,wp.y));
  if(type==1.||type==7.)b*=.83+.35*n(wp.xz*.31);
  if(wp.y<1.7)b=mix(b,b*vec3(.83,.91,1.),.44);
  if(type==0.&&wp.y<.32)b*=.76+.24*smoothstep(-.13,.33,wp.y+.13*d);
  b*=.96+.07*smoothstep(.28,.69,n(wp.xz*.094+clock*.008));
 }
 diffuseColor.rgb=b;`).replace('#include <opaque_fragment>',`
 if(type==12.||type==13.||type==14.){
   vec3 view=normalize(cameraPosition-wp);
   vec3 surfNormal=normalize(wn)*(gl_FrontFacing?1.:-1.);
   vec3 reflection=reflect(-view,surfNormal);
   float window=pow(max(0.,dot(reflection,normalize(vec3(.3,.71,-.46)))),19.);
   float glint=pow(max(0.,dot(reflection,sunDir)),type==13.?62.:94.);
   float edge=pow(1.-clamp(dot(view,surfNormal),0.,1.),3.);
   vec3 gleam=vec3(.99,.87,.68)*(glint*.54+.27*window+.085*edge);
   outgoingLight+=gleam*(type==13.?vec3(1.,.74,.47):vec3(.76,.91,.99))*(1.-night*.52);
  }
 if(dive>.5 && wp.y<.24){
  float rip=.5+.5*sin(wp.x*19.+wp.z*7.+1.7*n(wp.xz*3.));
  if(type==18.)outgoingLight=b*(.65+.19*rip)*vec3(.64,.88,.86);
  if(type>=20.)outgoingLight+=b*(.271+.083*n(p*22.));
  outgoingLight*=mix(vec3(1.),vec3(.29,.47,.74),night);
  if(type==22.)outgoingLight+=b*(.254+night*.77);
 }
 if(type==29.)outgoingLight=b*(1.1+.65*night);
 if(type==26.)outgoingLight=vec3(1.46,.362+.183*g,.027)*(.84+.196*cos(wp.z*27.+clock*14.));
 if(type==8.) outgoingLight=mix(outgoingLight,vec3(1.32,.61,.145)*(1.+.32*d),lit);
 if(type==9.) outgoingLight+=vec3(1.25,.48,.08)*(.09+lit*.91);
 if(type==10.) outgoingLight+=vec3(.58,.53,.41)*(1.-night);
 if(lit>.0){
   vec3 warm=vec3(.83,.322,.047);
   if(!interior){
    vec3 q=wp-vec3(-1.31,4.4,6.05);
    float fall=1./(1.+dot(q,q)*1.4);
    q=wp-vec3(4.15,4.52,4.73);
    fall+=1./(1.+dot(q,q)*1.4);
    q=wp-vec3(-5.38,4.43,1.99);
    fall+=1./(1.+dot(q,q)*1.4);
    q=wp-vec3(6.69,4.25,-.09);
    fall+=1./(1.+dot(q,q)*1.4);
    q=wp-vec3(5.33,1.85,22.64);
    fall+=1./(.71+dot(q,q)*.57);
    q=wp-vec3(4.33,2.44,14.6);
    fall+=1./(.83+dot(q,q)*.54);
    q=wp-vec3(clamp(wp.x,-6.7,3.3),5.69,.04);
    fall+=1./(1.+dot(q,q)*.83);
    float conservatory=length((wp-vec3(16.56,4.73,-6.53))*vec3(.74,.95,.57));
    fall+=1.13*(1.-smoothstep(.39,3.22,conservatory));
    float reed=length((wp-vec3(-2.22,3.22,-14.88))*vec3(.618,.52,.79));
    outgoingLight+=vec3(.016,.33,.328)*(1.-smoothstep(.26,2.3,reed))*lit*b;
    outgoingLight+=warm*fall*b*2.1;
   }else {
    vec2 xz=wp.xz;
    float lampDist=min(min(length(xz-vec2(1.94,-6.15)),length(xz-vec2(.42,-1.56))),length(xz-vec2(-6.07,-5.09)));
    outgoingLight+=warm*b*(.27+1.11/(.87+lampDist*lampDist));
   }
 }
 if(interior){
   vec3 local=wp-vec3(0.,4.56,0.);
   bool study=wp.x> -1.38&&wp.z> -3.9;
   float winZ=wp.x< -7.04?-5.035:(study?-.43:(wp.x< -1.38?-.98:-6.72));
   float longitudinal=abs(winZ-wp.z);
   float u=wp.x+longitudinal*sunDir.x*.48;
   float v=local.y+longitudinal*.54;
   float span=wp.x< -7.04?abs(u+8.)/.99:(study?abs(u-1.42)/1.18:wp.x< -1.38?abs(u+4.02)/2.92:abs(u-.41)/1.82);
   float mask=(1.-smoothstep(.93,1.02,span))*smoothstep(.61,.8,v)*(1.-smoothstep(2.08,2.28,v));
   mask*=smoothstep(.017,.073,abs(fract(u*1.22)-.5))*smoothstep(.024,.07,abs(v-1.51));
   float light=(1.-night)*(1.-wet)*max(.06,1.-fogginess*2.71);
   outgoingLight+=b*vec3(.111,.08,.041)*(1.-night);
   outgoingLight+=b*vec3(.876,.6,.355)*light*mask*(type==15.?.45:1.)*(.85+.22*d+.24*fb(wp.xz*1.78+.022*clock));
   float sideFade=smoothstep(.0,.83,min(min(abs(wp.x+7.04),abs(wp.x+1.38)),min(abs(wp.z+6.72),abs(wp.x-3.48))));
   float bounce=exp(-1.23*local.y)*light*(1.-abs(y));
   outgoingLight+=b*vec3(.21,.121,.041)*bounce;
   outgoingLight*=.79+.09*smoothstep(.02,.27,local.y)+.12*sideFade;
   if(type==23.)outgoingLight+=vec3(.41,.271,.094)*light*(.66+.23*d);
   float flame=length(wp-vec3(-9.137,4.982,-3.324));
   outgoingLight+=vec3(.469,.135,.014)*torch*b*(.93+.104*sin(clock*13.2)) /(.381+flame*flame*2.);
  }
  if(type==15.){
   float fur=n(vec2(177.*wp.x+wp.y*92.,wp.z*128.-wp.y*33.));
   outgoingLight*=.935+.13*fur;
  }
  if(type==3.||type==11.||type==16.){
   vec3 R=reflect(normalize(wp-cameraPosition),normalize(wn));
   float window=pow(max(dot(R,normalize(vec3(.15,.47,.81))),.0),13.);
   outgoingLight+=vec3(1.,.797,.514)*window*.089*(1.-night)*(.75+.33*d+.25*g);
  }
  if(!interior&&wp.y>-.17){
   if(type==1.||type==2.||type==4.||type==5.){
     float back=pow(max(.0,dot(normalize(wp-cameraPosition),sunDir)),4.);
     outgoingLight+=b*vec3(.93,.88,.43)*back*(.41+.26*d)*(1.-night);
   }
   float glassy=type==18.?1.-smoothstep(.05,.48,wp.y-tide+.04*d+.02*g):0.;
   float pool=puddle*smoothstep(.46,.65,n(wp.xz*1.82)+.127*d+.061*g)*smoothstep(.59,.99,abs(y));
   if(type==7.||type==18.||type==3.||type==19.||eave>.5){
     vec3 R=reflect(normalize(wp-cameraPosition),normalize(wn));
     float glitter=pow(max(.0,dot(R,sunDir)+.017*g),42.);
     vec3 refl=mix(haze,skyColor,smoothstep(.0,.48,R.y));
     float weight=max(pool,glassy);
     outgoingLight=mix(outgoingLight,refl*refl,weight*.22);
     outgoingLight+=sunColor*weight*glitter*.24;
   }
   if(wp.y<4.6&&wp.y>2.3){
     float leafShade=fb((wp.xz-wp.y*vec2(.27,.34))*1.7+.13*sin(.87*windTime+wp.z));
     float cover=max(1.-smoothstep(.26,3.42,length(wp.xz-vec2(-9.33,3.44))),1.-smoothstep(1.,4.06,length(wp.xz-vec2(6.43,-4.19))));
     outgoingLight*=1.-cover*(.31-.28*night)*smoothstep(.42,.58,leafShade);
   }
   float clouds=fb(wp.xz*.107+windTime*.024);
   outgoingLight*=.956+.081*smoothstep(.29,.71,clouds);
   if(toon>.5){
    float shade=(1.-smoothstep(.33,.43,clouds))*(1.-night)*(1.-wet);
    outgoingLight*=1.-vec3(.23,.14,.025)*shade;
   }
  }
 outgoingLight+=.009*vec3(.7,.85,1.)*(1.-night);
 if(!interior){
   float dust=.035*(g+fleck)*(1.-toon);
   outgoingLight*=1.+dust;
   if(type==4.)outgoingLight+=b*.19*(1.-night);
   if(type==1.||type==5.||type==2.)outgoingLight+=b*.054*(1.-night);
 }
 #include <opaque_fragment>`)
}
// Static brush strokes, architecture and vegetation are batched by spatial cell.
class Batch {
 constructor(){this.pos=[];this.col=[];this.k=[];this.idx=[]}
 vert(a,c,t){this.pos.push(...a);this.col.push(c.r,c.g,c.b);this.k.push(t);return this.k.length-1}
 tri(a,b,c,col,t=0){let p=C(col),i=this.vert(a,p,t);this.vert(b,p,t);this.vert(c,p,t);this.idx.push(i,i+1,i+2)}
 quad(a,b,c,d,col,t=0){let p=C(col),i=this.vert(a,p,t);this.vert(b,p,t);this.vert(c,p,t);this.vert(d,p,t);this.idx.push(i,i+1,i+2,i,i+2,i+3)}
 end(parent=island,shadow=true){
  let geo=new T.BufferGeometry()
  for(let [n,a,size] of [['position',this.pos,3],['color',this.col,3],['kind',this.k,1]])geo.setAttribute(n,new T.Float32BufferAttribute(a,size))
  geo.setIndex(this.idx);geo.computeVertexNormals()
  let m=new T.Mesh(geo,matte)
  m.castShadow=shadow;m.receiveShadow=true;parent.add(m)
  this.pos=this.k=this.col=this.idx=null
  return m
 }
}
let B=new Batch()
const shade=(c,m)=>C(c).multiplyScalar(m)
function box(x,y,z,w,h,d,c,t=3,rot=0){
 let a=cos(rot),b=sin(rot)
 let f=(i,j,k)=>[x+(i*a*w+k*b*d)*.5,y+j*h*.5,z+(-i*b*w+k*a*d)*.5]
 let q=[f(-1,-1,1),f(1,-1,1),f(1,1,1),f(-1,1,1),f(-1,-1,-1),f(1,-1,-1),f(1,1,-1),f(-1,1,-1)]
 for(let [i,j,k,l] of [[0,1,2,3],[1,5,6,2],[5,4,7,6],[4,0,3,7],[3,2,6,7],[4,5,1,0]])B.quad(q[i],q[j],q[k],q[l],c,t)
}
function rod(a,b,r,col,end=r,N=7,t=3){
 let p=V(...a),q=V(...b),v=q.clone().sub(p).normalize(),u=v.clone().cross(abs(v.y)>.9?V(0,0,1):V(0,1,0)).normalize(),w=v.clone().cross(u)
 let first,last
 for(let i=0;i<=N;i++){
  let ang=i*TAU/N,off=u.clone().multiplyScalar(cos(ang)).addScaledVector(w,sin(ang))
  let A=p.clone().addScaledVector(off,r).toArray(),D=q.clone().addScaledVector(off,end).toArray()
  if(i){
   B.quad(first,A,D,last,col,t)
   B.tri(b,last,D,col,t)
   B.tri(a,A,first,col,t)
  }
  first=A;last=D
 }
}
function cyl(x,y,z,r,h,c,r2=r,n=12,t=3){rod([x,y,z],[x,y+h,z],r,c,r2,n,t)}
const ico=[0,1,2].map(i=>new T.IcosahedronGeometry(1,i).attributes.position.array)
function lump(x,y,z,w,h,d,c,t=0,level=0,rough=.09,angle=0){
 let p=ico[level],co=cos(angle),si=sin(angle),points=[],color=C(c)
 for(let i=0;i<p.length;i+=3){
  let a=p[i],b=p[i+1],e=p[i+2],s=1+rough*sin(24*a+37*b+9*e+x+z)
  points.push([x+(a*w*co+e*d*si)*s,y+b*s*h,z+(e*d*co-a*w*si)*s])
  if(points.length==3){B.tri(...points,color,t);points=[]}
 }
}
let targets=[],surfaces=[],lanterns=[],ships=[]
function hit(name,x,y,z,w,h,d,click,move=null){
 let obj={name,p:V(x,y,z),r:V(w,h,d).multiplyScalar(.5),click,move}
 targets.push(obj);return obj
}
function surface(x,z,y,w,d){surfaces.push({x,y,z,w,d})}
function finish(parent=island,shadow=true){let m=B.end(parent,shadow);B=new Batch();return m}

