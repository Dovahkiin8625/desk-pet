// Screen-space contact shading for the walking camera. Average opposite
// horizon directions so planar surfaces, including tilted ones, stay clear.
const closeBuffer=new T.WebGLRenderTarget(8,8,{
 colorSpace:T.SRGBColorSpace,samples:Math.min(4,renderer.capabilities.maxSamples),
 depthTexture:new T.DepthTexture(8,8,T.UnsignedIntType),generateMipmaps:true,
 minFilter:T.LinearMipmapLinearFilter
})
const screenPass=new T.Scene(),screenCamera=new T.OrthographicCamera(-1,1,1,-1,0,2)
const optics={image:{value:closeBuffer.texture},depth:{value:closeBuffer.depthTexture},pixel:{value:new T.Vector2()},lens:{value:1},eye:{value:camera.position},orientation:{value:camera.matrixWorld},clock:U.clock,dive:U.dive,noiseMap:U.grain,nearFar:{value:new T.Vector2(camera.near,camera.far)},night:U.night}
Object.assign(optics,{gold:U.evening,morning:U.sunrise,weatherCover:U.overcast,insideView:U.indoors,solar:U.realSun,quality:U.quality,flash:U.flash,exposure:{value:0},toning:{value:0},tintShift:{value:0},bloom:{value:.57},defocus:{value:0},focalDepth:{value:5},contrast:{value:1},surfaceTime:{value:9},toon:U.toon,ink:{value:1}})
const contactMat=new T.ShaderMaterial({
 uniforms:optics,depthWrite:false,depthTest:false,
 vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 varying vec2 st;
 uniform vec2 pixel,nearFar;
 uniform sampler2D depth,image;
 uniform float lens,night,dive,clock,exposure,toning,tintShift,bloom,defocus,focalDepth,contrast,insideView,weatherCover,gold,morning,quality,flash,surfaceTime,toon,ink;
 uniform vec3 solar;
 uniform sampler2D noiseMap;
 uniform vec3 eye;
 uniform mat4 orientation;
 float waterNoise(vec2 p){return texture2D(noiseMap,p/256.).r;}
 float zAt(vec2 p){
  return nearFar.x*nearFar.y/mix(nearFar.y,nearFar.x,texture2D(depth,p).x);
 }
 float horizon(float difference,float lengthXY,float cutoff){
  float d=difference*inversesqrt(lengthXY*lengthXY+difference*difference+.0000004);
  return d*(1.-smoothstep(cutoff*.35,cutoff,abs(difference)));
 }
 void main(){
  vec3 D=mat3(orientation)*vec3((st-.5)*vec2(pixel.y/pixel.x,1.)/lens,-1.);
  vec3 look=normalize(D);
  vec2 coord=st;
  if(surfaceTime<2.2){
    vec2 glass=st*vec2(11.,6.)+vec2(.0,clock*.32);
    float radius=length(fract(glass)-.5);
    if(waterNoise(floor(glass)*7.)>.67)coord+=.071*(fract(glass)-.5)*(1.-smoothstep(.071,.164,radius))*(1.-smoothstep(.18,2.136,surfaceTime));
  }
  vec3 col=texture2D(image,coord).rgb;
  float z=zAt(st);
  if(defocus>.01){
    float amount=clamp(abs(1.-focalDepth/z)*defocus,0.,1.);
    vec3 sum=col;
    float den=1.;
    for(int j=0;j<13;j++){
     float u=float(j);
     vec2 q=coord+vec2(cos(u*2.4),sin(u*2.4))*pixel*(1.+sqrt(u)*3.8)*amount;
     float w=smoothstep(-.128,0.,zAt(q)-z);
     sum+=textureLod(image,q,2.6*amount).rgb*w;den+=w;
    }
    col=sum/den;
  }
  float ao=0.;
  float random=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(z<11.&&quality>.1){
   float footprint=z*pixel.y/lens;
   float span=min(48.,.224/footprint);
   vec2 axis=vec2(cos(random*1.1),sin(random*1.1));
   for(int i=0;i<10;i++){
    float weight=(float(i)+random)*.1;
    float r=1.3+span*weight*weight;
    vec2 stepUV=axis*r*pixel;
    float len=r*footprint,cut=.14+len*1.84;
    float a=horizon(z-zAt(st+stepUV),len,cut);
    float b=horizon(z-zAt(st-stepUV),len,cut);
    ao+=max(0.,a+b-.044);
    axis=mat2(.36236,.93204,-.93204,.36236)*axis;
   }
   ao*=.094*(1.-smoothstep(5.,11.,z))*(1.-.55*toon);
  }
  vec3 blur=textureLod(image,st,4.6).rgb;
  vec3 local=textureLod(image,st,1.5).rgb;
  col=max(col+(col-local)*.073*(1.-min(1.,defocus)),vec3(.0));
  col*=exp(-min(ao,.88)*vec3(1.99,2.28,2.53));
  float b=dot(blur,vec3(.24,.66,.1));
  vec3 warm=vec3(1.,.736,.397);
  vec3 glow=max(blur-.235,vec3(.0))*.134;
  if(quality>.1){
   for(int j=0;j<6;j++){
     float a=float(j)*1.047198;
     vec2 offset=pixel*vec2(cos(a),sin(a))*14.;
     vec3 v=textureLod(image,st+offset,3.26).rgb;
     glow+=v*(.079*smoothstep(.24-.14*night,.86,dot(v,vec3(.28,.61,.11))));
   }
  }
  col+=bloom*glow*(.78+.27*night)*vec3(1.,.946,.89)*(1.-col*.58);
  if(dive<.5){
   float daylight=(1.-weatherCover)*(1.-night);
   float a=clamp(dot(solar,look),0.,1.);
   float ds=pow(a,22.);
   float L=min(14.,z*length(D));
   if(quality>.1 && insideView>.002 && daylight>.02){
    float rays=0.;
    for(int j=0;j<10;j++){
     float pos=(float(j)+random)*.1;
     vec3 world=eye+look*(pos*L);
     vec3 q=world+vec3(.423,.479,1.)*(-.98-world.z);
     float side=1.-smoothstep(2.7,3.29,abs(q.x+4.08));
     float gate=smoothstep(4.7,5.,q.y)*(1.-smoothstep(6.46,6.92,q.y))*side;
     float shafts=smoothstep(.017,.231,abs(fract(q.x*.91)-.5));
     float dapple=smoothstep(.38,.73,waterNoise(q.xy*1.86+.026*clock));
     rays+=gate*shafts*(.24+.76*dapple)*smoothstep(.0,.47,-.98-world.z)*smoothstep(-7.,-5.91,world.z);
    }
    col+=warm*rays*.0098*L*daylight*insideView*(1.-col*.7);
   }
   float air=smoothstep(8.,48.,z);
   col+=daylight*air*warm*(.064+.122*gold)*ds;
   col*=1.+insideView*(.071-.184*smoothstep(.14,.84,b));
   col+=vec3(.016,.019,.025)*night*insideView;
   col+=flash*vec3(.39,.47,.56)*(.154+col);
  }
  col*=vec3(1.05,1.034,1.008)-.225*dot(st-.5,st-.5);
  col=mix(col,col/(1.+col*.11),.72);
  col+=vec3(.001,.002,.003)+.022*(random-.5)*sqrt(max(col,vec3(.0)));
  if(dive>.5){

   float dist=min(z*length(D),65.);
   vec3 ray=normalize(D),pos=eye+min(z,50.)*D;
   float t=clock*.39;
   vec2 uv=pos.xz+pos.y*vec2(.37,-.29);
   float u=waterNoise(uv*2.39+t*.5),v=waterNoise(uv*2.68-u*.81-t*.53);
   float c1=abs(u+v-.981);
   float c2=abs(waterNoise(uv*3.02+v*.92+t*.45)-waterNoise(uv*1.8-t*.61));
   float glints=1.23*(1.-smoothstep(.0,.11,c1))+.74*(1.-smoothstep(.0,.078,c2));
   float day=1.-night*.86;
   col*=vec3(.93,1.24,1.36)*(.85+.44*u)+glints*day*.67;
   float up=smoothstep(-.55,.78,ray.y);
   vec3 deep=mix(vec3(.003,.051,.152),vec3(.004,.373,.572),up)*mix(vec3(1.),vec3(.075,.186,.36),night);
   vec3 absorption=exp(-max(vec3(.0),dist-.65)*vec3(.163,.10,.074));
   col=mix(deep,col,absorption);
   vec2 sun=vec2(.31,-.24);
   float haze=0.;
   for(int i=0;i<7;i++){
    float f=(float(i)+random)*.143;
    vec3 q=eye+min(14.,dist)*f*ray;
    vec2 p=q.xz+q.y*sun;
    float g=waterNoise(p*.98+vec2(.14*t,-.17*t));
    float net=waterNoise(p*2.9+vec2(.31*t,-.21*t));
    haze+=smoothstep(.51,.82,g*.82+.18*net)*.14;
   }
   col+=vec3(.224,.89,.94)*haze*day*(.162+.29*up)*smoothstep(.0,8.,dist);
   vec3 shaft=normalize(ray+vec3(.27,.93,-.19));
   float slices=atan(shaft.x,shaft.z+.68);
   float beams=waterNoise(vec2(14.*slices+.22*t,.08*t));
   float fine=waterNoise(vec2(44.*slices-.3*t,.1*t));
   float light=smoothstep(.54,.88,beams*.72+.28*fine);
   col+=vec3(.15,.77,.87)*light*day*smoothstep(1.,10.,dist)*(.043+.148*up);
   col+=vec3(.0,.006,.011);
  }
  float temp=tintShift,range=contrast,sat=1.04+.2*toon;
  vec3 lift=vec3(.0);
  if(toning==1.){sat=1.27;range*=1.078;lift=vec3(.0,.009,.015);col.g*=1.06;}
  if(toning==2.){temp+=.48;sat=.95;lift=vec3(.019,.008,.004);col+=.084*glow*warm;}
  if(toning==3.){sat=1.09;range*=1.156;lift=vec3(.0,.012,.023);col*=vec3(1.096,1.,.918);col+=vec3(.044,.019,.012)*b;}
  if(toning==4.){sat=.916;lift=vec3(.04,.013,.035);col+=glow*vec3(.25,.105,.226);col.r*=1.112;}
  if(toning==5.){sat=1.18;lift=vec3(.006,.008,.044);col*=vec3(.87,.921,1.241);col+=.29*glow;}
  col*=exp2(exposure)*vec3(1.+.32*temp,1.+temp*.03,1.-.31*temp);
  col+=lift*(1.-smoothstep(.04,.52,b));
  col=mix(vec3(dot(col,vec3(.259,.646,.095))),col,sat);
  col=pow(max(.0*col,col/.245),vec3(range))*.245;
  vec3 shoulder=max(col-.718,0.);
  col=min(col,vec3(.718))+.282*(1.-exp(-shoulder*3.54));
  // Ink lines from the depth buffer. Raw depth is linear in screen space on a
  // plane, so its Laplacian only fires on silhouettes and creases.
  if(toon>.5){
   vec2 o=pixel*ink;
   float dc=texture2D(depth,st).x;
   float lap=abs(texture2D(depth,st-vec2(o.x,0.)).x+texture2D(depth,st+vec2(o.x,0.)).x-2.*dc)
            +abs(texture2D(depth,st-vec2(0.,o.y)).x+texture2D(depth,st+vec2(0.,o.y)).x-2.*dc);
   float zc=zAt(st);
   float line=smoothstep(.0012,.0045,lap*zc/.06)*(1.-smoothstep(90.,220.,zc));
   col=mix(col,col*vec3(.3,.27,.36),line*.72);
  }
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`
})
screenPass.add(new T.Mesh(new T.PlaneGeometry(2,2),contactMat))
function drawScene(){
 updateDetails()
 waterMirror()

 const w=canvas.width,h=canvas.height
 if(w!==closeBuffer.width||h!==closeBuffer.height){
  closeBuffer.setSize(w,h)
  optics.pixel.value.set(1/w,1/h)
 }
 optics.lens.value=camera.projectionMatrix.elements[5]*.5
 renderer.setRenderTarget(closeBuffer)
 renderer.render(scene,camera)
 renderer.setRenderTarget(null)
 renderer.render(screenPass,screenCamera)
}
