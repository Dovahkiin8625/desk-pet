// The scene's audio graph is created only on the first click of the music button.
let brookTrack,mixBus,mixCapture,windTrack,rainTrack,fireTrack,eveningTrack,audioDelay=0,bellDelay=0,noiseSource
function audioStage(){
 mixBus=ctx.createGain();mixBus.gain.value=.78*systemVolume/100
 mixBus.connect(ctx.destination)
 mixCapture=ctx.createMediaStreamDestination()
 mixBus.connect(mixCapture)
 noiseSource=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate)
 let samples=noiseSource.getChannelData(0)
 for(let j=0;j<samples.length;j++)samples[j]=2*Math.random()-1
 function atmosphere(lo,hi){
   let source=ctx.createBufferSource(),a=ctx.createBiquadFilter(),b=ctx.createBiquadFilter(),vol=ctx.createGain(),pan=ctx.createStereoPanner()
   a.type='highpass';a.frequency.value=lo;b.frequency.value=hi
   source.buffer=noiseSource;source.loop=true;vol.gain.value=0
   source.connect(a).connect(b).connect(vol).connect(pan).connect(mixBus)
   source.start(0,Math.random()*3.5)
   return {vol,pan,a,b}
 }
 brookTrack=atmosphere(278,3188);rainTrack=atmosphere(716,6600);windTrack=atmosphere(71,426);fireTrack=atmosphere(242,1066);eveningTrack=atmosphere(5280,5520)
 eveningTrack.a.Q.value=7;eveningTrack.b.Q.value=6
}
function relativeSound(x,z){
 let a=x-camera.position.x,b=z-camera.position.z,r=max(.012,hypot(a,b))
 return [r,clamp((a*cos(yaw)-b*sin(yaw))/r,-.92,.92)]
}
function fxNote(delay,duration,vol,az,f1,f2,isNoise=false,attack=.009){
 if(!audioOn)return
 let start=ctx.currentTime+delay,voice,rate
 let gain=ctx.createGain(),p=ctx.createStereoPanner()
 p.pan.value=az
 if(isNoise){
   let filter=ctx.createBiquadFilter()
   voice=ctx.createBufferSource();voice.buffer=noiseSource
   rate=filter.frequency
   voice.connect(filter).connect(gain)
 }else{
   voice=ctx.createOscillator();rate=voice.frequency;voice.connect(gain)
 }
 gain.connect(p).connect(mixBus)
 rate.setValueAtTime(f1,start);rate.exponentialRampToValueAtTime(f2,start+duration)
 gain.gain.setValueAtTime(.00001,start)
 gain.gain.exponentialRampToValueAtTime(max(.00002,vol),start+attack)
 gain.gain.exponentialRampToValueAtTime(.00001,start+duration)
 voice.start(start);voice.stop(start+duration+.025)
}
function thunderRoll(){
 for(let j=0;j<5;j++)fxNote(1.11+j*.285,3.1,.68-j*.087,-.56+j*.23,412/(1+j*.69),43,true,j?.19:.012)
}
function purr(){
 let [r,p]=relativeSound(kitten.root.position.x,kitten.root.position.z)
 for(let j=0;j<33;j++){
   let v=(.033+.008*cos(j*.45))/max(1,r*.5)
   fxNote(j*.041,.094,v,p,136,63,false,.013)
   fxNote(j*.041,.067,v*1.07,p,741,180,true)
 }
}
function footSound(wood,sand,side=trackSide){
 fxNote(0,.175,wood?.049:.021,side*.098,wood?142:99,52)
 fxNote(0,.206,sand?.204:.147,side*.177,wood?517:sand?1693:1003,221,true,.025)
 if(sand)fxNote(.041,.306,.051,-.1,2882,500,true,.042)
}
function ambient(dt){
 let t=ctx.currentTime,under=submerged,inner=U.indoors.value,night=U.night.value,a=U.surge.value
 let {filter,gain,scale}=surfMix
 let water=clamp((hypot(camera.position.x,camera.position.z)-5.)/14.,.27,1.)
 filter.frequency.setTargetAtTime(under?155:mix(437+738*a,312,inner),t,.157)
 gain.gain.setTargetAtTime(under?.164:(.063+.144*a)*(.5+.68*water)*(1-inner*.55),t,.228)
 scale.gain.setTargetAtTime(under?.019:.037*(1-.65*inner)+.05*a,t,.29)
 function set(track,v,p){track.vol.gain.setTargetAtTime(under?0:v,t,.225);track.pan.pan.setTargetAtTime(p,t,.164)}
 set(rainTrack,U.wet.value*(weather===5?.087:.053)*(1-.47*inner),.165*sin(.26*now))
 const [range,side]=relativeSound(-2.24,-15.11)
 set(brookTrack,.247*(1.-smooth(1.73,14,range))*(1-.66*inner),side)
 set(windTrack,(.053+.157*U.gust.value)*(1-.71*inner),.51*sin(.414*now))
 let [d,pan]=relativeSound(stove,-3.324)
 set(fireTrack,U.torch.value*.081/max(1,d*.75),pan)
 set(eveningTrack,(season===1?.00126:.00021)*(.46+.54*night)*(.63+.37*sin(now*5.6))*(1.-inner*.6),-.32)
 audioDelay-=dt;bellDelay-=dt
 if(under)return
 if(bellDelay<=0){
   bellDelay=rand(3.8,10)
   let [r,p]=relativeSound(-2.265,.78)
   if(r<13){
     let v=.024/max(1,r*.32)
     for(let j of [0,1])fxNote(j*.116,1.38,v*(1-j*.53),p,j?1976:1318,j?1969:1316)
   }
 }
 if(audioDelay<=0){
   audioDelay=rand(2.4,6.58)
   if(season!==3&&weather!==5&&night<.5){
     let sea=water>.7,p=rand(-.79,.79),f=sea?966:1991
     for(let j=0;j<(sea?2:3);j++)fxNote(j*(sea?.34:.159),sea?.46:.196,.017*(1-.62*inner),p,f*rand(.91,1.21),f*(sea?.73:1.66),false,.048)
   }else if(d<5&&U.torch.value)fxNote(0,.123,.12,pan,4681,371,true)
 }
}

