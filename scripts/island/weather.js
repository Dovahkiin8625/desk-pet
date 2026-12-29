// One cylindrical bank of cumulus. Overlapping domes store height and the
// two components of their slope for changing sunlight, rather than a painted sky.
function cloudBank(){
 const w=2048,h=384,z=new Float32Array(w*h),pix=new Uint8Array(w*h*4)
 const old=seed;seed=74833
 function lobe(cx,cy,r,flat,depth){
   for(let y=max(0,floor(cy-r*flat));y<=min(h-1,cy+r*flat);y++){
    let a=(y-cy)/(r*flat)
    for(let x=floor(cx-r);x<=cx+r;x++){
      let u=(x-cx)/r,l=1-u*u-a*a;if(l<=0)continue
      let i=y*w+(x&(w-1)),b=depth+r*sqrt(l)
      z[i]=max(z[i],b)+max(0,3-abs(z[i]-b))**2/12
    }
   }
 }
 for(let i=0;i<16;i++){
   const anchor=i*128+rand(-40,40),base=rand(9,34),height=rand(23,112),wide=rand(45,106)
   for(let j=0;j<20;j++){
     let a=rand(-1,1),k=1-abs(a),r=(.11+rand()*.25)*height*(.74+k*.62)
     let x=anchor+wide*a,y=base+rand(.15,.91)*height*k**.82
     lobe(x,y,r,1,0)
     for(let m=0;m<8;m++){
       let q=rand(0,TAU),p=rand(.48,1.03)
       lobe(x+r*cos(q)*p,y+r*sin(q)*p,r*rand(.22,.56),rand(.68,1.12),r*.56)
     }
   }
   for(let j=0;j<18;j++)lobe(anchor+rand(-wide*1.3,wide*1.3),base+rand(0,9),rand(6,38),rand(.14,.33),rand(4,10))
 }
 for(let y=1;y<h-1;y++)for(let x=0;x<w;x++){
   let i=x+y*w,o=i*4
   let a=.32*(z[y*w+((x-2)&2047)]-z[y*w+((x+2)&2047)]),b=.5*(z[i-w]-z[i+w]),v=1/sqrt(a*a+b*b+1)
   pix[o]=128+124*a*v;pix[o+1]=128+124*b*v;pix[o+2]=min(255,3.4*z[i]);pix[o+3]=clamp(z[i]*.39)*255
 }
 seed=old
 let tx=new T.DataTexture(pix,w,h)
 tx.magFilter=T.LinearFilter;tx.minFilter=T.LinearMipMapLinearFilter;tx.wrapS=T.RepeatWrapping;tx.wrapT=T.ClampToEdgeWrapping;tx.generateMipmaps=true;tx.needsUpdate=true
 return tx
}
Object.assign(U,{billows:{value:cloudBank()},tide:{value:0},evening:{value:0},sunrise:{value:0},overcast:{value:0},flash:{value:0},gust:{value:.25},afterRain:{value:0},puddle:{value:0},rainbow:{value:0},realSun:{value:V()},torch:{value:1},quality:{value:1},windTime:{value:0},flurry:{value:0}})
const seascape=`
uniform sampler2D billows;
uniform vec3 realSun;
uniform float overcast,evening,sunrise,rainbow,flash;
float rnd(vec2 a){
 vec3 p=fract(a.xyx*vec3(.1031,.103,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float hillNoise(vec2 p){return textureLod(grain,p/256.,0.).r;}
float angular(vec3 d){return atan(d.x,d.z)*.1591549431+.5;}
vec3 paintedSky(vec3 d,bool mirror){
 float noon=1.-night;
 float h=max(.0,d.y),glow=evening+.6*sunrise;
 float arc=angular(d);
 float s=max(0.,dot(d,realSun)),distanceSun=length(d-realSun);
 if(d.y<-.0001)return haze;
 vec3 col=mix(haze,skyColor,pow(smoothstep(.0,.865,h),.52));
 col=mix(col,col*vec3(.68,.83,.95),smoothstep(.2,.94,h)*noon*.62);
 col*=1.+toon*noon*(1.-glow)*(1.-overcast)*smoothstep(.015,.43,h)*vec3(-.23,.039,.036);
 col+=vec3(.15,.06,.013)*glow*pow(s,8.);
 if(!mirror && night>.03){
   vec2 m=d.xz/(1.+h)*293.;
   vec2 star=floor(m);
   float sh=rnd(star),k=length(fract(m)-.15-.7*vec2(rnd(star+54.),rnd(star-27.)));
   float blink=.76+.21*sin(clock*2.+sh*857.);
   float size=max(.064,length(fwidth(m))*.29);
   float light=exp(-k*k/(.44*size*size))*.71+exp(-k*9.)*.27;
   col+=vec3(.85,.91,1.)*light*smoothstep(.962,.997,sh)*blink*night*smoothstep(.03,.25,h)*(1.-overcast);
 }
 vec2 uv=d.xz/max(.071,h+.1);
 float high=fb(uv*vec2(.77,2.7)+vec2(.021*clock,0.));
 float cirrus=smoothstep(.56,.78,high)*smoothstep(.04,.3,h);
 col=mix(col,mix(haze,vec3(1.),.62*noon),.42*cirrus);
 vec3 sunInk=mix(vec3(1.,.77,.48),vec3(.46,.72,1.),night);
 col+=sunInk*(.105*pow(s,16.)+.239*pow(s,155.))*(1.-overcast)*(.66+.31*noon);
 float sunDisk=1.-smoothstep(.025,.028,distanceSun);
 col=mix(col,mix(vec3(1.45,1.3,.96),vec3(.97,.984,1.),night),sunDisk*(1.-overcast));
 if(h<.84){
   float u=arc+.00098*windTime;
   vec2 q=vec2(u,asin(h)*1.028);
   vec2 a=d.xz*77.+vec2(clock*.062,h*77.);
   float fine=fb(a*.86+vec2(h*17.,.24*clock));
   vec2 bend=vec2(fine-.5,n(a*2.)-.5);
   bend*=1.-toon*.66;
   vec4 cloud=texture2D(billows,q+bend*vec2(.004,.014)+vec2(.0,.003*sin(clock*.23)));
   vec3 normal=normalize(vec3(cloud.rg*2.-1.,.68));
   float ndl=dot(normal,vec3(dot(realSun.xz,vec2(d.z,-d.x)),.69,.19));
   float hlight=smoothstep(.01,.41,h);
   float shade=clamp(.43+.42*ndl+.32*hlight-.34*cloud.b+.26*(fine-.45),0.,1.);
   if(toon>.5){
    shade=.16+.31*smoothstep(.29,.37,shade)+.42*smoothstep(.54,.62,shade);
   }else shade=mix(shade,floor(5.*shade+.5)*.2,.37);
   vec3 bottom=mix(mix(vec3(.58,.747,.896),vec3(.644,.417,.516),glow),vec3(.081,.132,.267),night);
   vec3 top=mix(mix(vec3(1.,.998,.953),vec3(1.14,.797,.544),glow),vec3(.315,.403,.569),night);
   vec3 body=mix(bottom,top,smoothstep(.17,.84,shade));
   body+=toon*sunInk*(1.-smoothstep(.03,.21,cloud.b))*.16*(1.-overcast);
   body+=sunInk*pow(s,6.)*(1.-cloud.b)*.28*(1.-overcast);
   float amount=cloud.a*smoothstep(.012,.071,h)*(1.-.93*smoothstep(.956,.994,s));
   float layer=smoothstep(.25,.72,high+.18*overcast);
   col=mix(col,body,amount*.954);
   col=mix(col,mix(haze*.774,haze*.973,high),overcast*(.42+.51*layer));
   col+=flash*vec3(.66,.716,.833)*(.48+.52*layer);
 }
 if(!mirror&&rainbow>.01){
   float a=length(d-vec3(-.27,-.24,.95));
   vec3 hue=.5+.5*cos(vec3(.0,2.09,4.18)+(a-.672)*93.);
   col+=rainbow*hue*.196*(1.-smoothstep(.012,.043,abs(a-.672)));
 }
 // A diorama of distant, progressively desaturated headlands.
 if(h<.19){
   float m=atan(d.x,d.z);
   for(int j=0;j<3;j++){
     float k=float(j);
     float a=m*5.+k*4.82;
     vec2 p=vec2(sin(a),cos(a));
     vec2 b=p*2.73+8.*k;
     float detail=.53*hillNoise(b)+.27*hillNoise(2.19*b)+.14*hillNoise(4.36*b)+.06*hillNoise(9.*b)+.05*hillNoise(p*51.);
     float hill=(.094+.147*(detail-.5))*smoothstep(.16,.91,cos(a)+.29*sin(a*2.7+2.39*k));
     hill*=.77*smoothstep(.091,.37,abs(m+.33));
     hill*=1.-.236*k;
     hill-=.019;
     float peak=smoothstep(h-.0028,h+.002,hill);
     vec3 land=mix(vec3(.19,.48,.58),vec3(.14,.294,.37),k*.46);
     land=mix(land,vec3(.403,.286,.406),glow)*tint;
     vec3 rock=mix(haze,land,(.295+.136*k)*(.836+.19*detail));
     rock=mix(haze,rock,.59+.41*smoothstep(.0,.059,h));
     col=mix(col,rock,peak*(1.-fogginess*.87));
   }
 }
 col=mix(col,haze,smoothstep(.0,.026,.026-h));
 return mix(col,haze,fogginess*.58);
}
`

