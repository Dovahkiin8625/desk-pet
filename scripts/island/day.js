import {lights as factoryLights} from '../../src/renderer/miya3d/studioLights.js'
// Keep the four gameplay periods for schedules and weather.
const dayPositions=[0,.64,1,1.27,2,3],slotPhase=[0,0,1,1,2,3]
let lightSlot=2
function studioSun(dir,hour){
 const angle=(hour-(hour>18?24:12))*PI/12,lat=35*PI/180
 return dir.set(-sin(angle),cos(angle)*cos(lat),cos(angle)*sin(lat))
}
// Four authored light keys remain selectable even when automatic time is off.
let timeOfDay=1,autoDay=false,skyTimer=0,manualLight=null,wetness=0,drizzle=0,thunderTime=0,nextThunder=9
const sunlight=[
 // angle, elevation, sun, ambient, sky, mist, sunlight power, sky power, sea tint
 [.997,.156,0xffd79d,0xffeee2,0x769cd3,0xfcded9,1.94,1.46,[.89,.945,1]],
 [.53,.87,0xffedd3,0xfff5e7,0x277cd3,0xc0eaff,2.877,1.54,[1,1,1]],
 [-.39,.104,0xffa359,0xffc6be,0x715596,0xffb17c,2.67,1.11,[1,.698,.699]],
 [-.33,.154,0xa0bbff,0x94afff,0x0b1036,0x3e5079,.886,.832,[.19,.381,.542]]
]
const dayColor=C()
function setDayLight(){
 const hour=floor(timeOfDay)%4,j=(hour+1)%4,f=smooth(0,1,timeOfDay-hour),a=sunlight[hour],b=sunlight[j]
 const val=k=>mix(a[k],b[k],f),rgb=(c,k)=>c.set(a[k]).lerp(dayColor.set(b[k]),f)
 const weight=i=>+(hour===i)*(1-f)+(j===i?f:0)
 let az=val(0),el=val(1)
 U.realSun.value.set(sin(az)*cos(el),sin(el),cos(az)*cos(el))
 sun.position.set(sin(az),max(.331,Math.tan(el)),cos(az)).normalize().multiplyScalar(48)
 if(!autoDay){
  studioSun(U.realSun.value,factoryLights[lightSlot][1])
  sun.position.copy(U.realSun.value).multiplyScalar(48)
 }
 U.sunDir.value.copy(sun.position).normalize()
 let night=weight(3)
 U.night.value=night;U.sunrise.value=weight(0);U.evening.value=weight(2)
 const cloud=[0,.61,.89,.57,.66,.978][weather]
 U.overcast.value=cloud
 rgb(sun.color,2);rgb(hemi.color,3)
 hemi.groundColor.set(0xb7a395).lerp(dayColor.set(0x505775),night)
 sun.intensity=val(6)*[1,.49,.208,.39,.27,.159][weather]
 hemi.intensity=val(7)*(1.+cloud*.24)
 rgb(U.skyColor.value,4).convertLinearToSRGB();rgb(U.haze.value,5).convertLinearToSRGB()
 U.tint.value.setRGB(...a[8].map((s,i)=>mix(s,b[8][i],f)))
 U.sunColor.value.setRGB(1.,1.-.346*weight(2)-.092*weight(0),1.-.58*weight(2)-.234*weight(0)).lerp(dayColor.setRGB(.46,.642,.88),night)
 if(weather){
   U.haze.value.lerp(dayColor.setRGB(.692,.781,.852).multiplyScalar(1.-night*.59),cloud*.76)
   U.skyColor.value.lerp(U.haze.value,cloud*.67)
   U.tint.value.multiplyScalar(1.-.24*cloud-(weather===5?.25:0))
 }
 U.month.value=season;U.winter.value=season===3?1:0
 U.wet.value=weather===2||weather===5?1:0
 U.fogginess.value=[0,.137,.52,.35,.98,.64][weather]
 scene.fog.color.copy(U.haze.value).convertSRGBToLinear()
 scene.fog.density=fogDensity()
 U.lit.value=manualLight===null?max(smooth(.21,.7,weight(2)+night),U.wet.value):+manualLight
 lights=U.lit.value>.05
 renderer.shadowMap.needsUpdate=true
}
function fogDensity(){
 const aerial=smooth(9.,31.,camera.position.y)
 return mix([.0041,.0054,.009,.007,.024,.014][weather],[.0039,.0052,.0078,.0065,.0112,.0097][weather],aerial)
}
function tickWorld(dt){
 scene.fog.density=fogDensity()
 skyTimer+=dt
 if(autoDay){
   timeOfDay=(timeOfDay+dt/53)%4
   if(skyTimer>.146){
     skyTimer=0
     const slot=timeOfDay<.32||timeOfDay>=3.5?0:timeOfDay<.82?1:timeOfDay<1.135?2:timeOfDay<1.635?3:timeOfDay<2.5?4:5
     if(slot!==lightSlot){lightSlot=slot;phase=slotPhase[slot];redraw()}
     setDayLight()
   }
 }
 if(weather===5){
    nextThunder-=dt
    if(nextThunder<0){thunderTime=.68;nextThunder=rand(11,24);if(audioOn)thunderRoll()}
    thunderTime=max(0,thunderTime-dt)
 }else thunderTime=0
 U.flash.value=smooth(.12,.68,thunderTime)*(.53+.46*sin(thunderTime*39.))
 if(U.wet.value)drizzle=min(1,drizzle+.29*dt)
 else drizzle=max(0,drizzle-.024*dt)
 wetness=mix(wetness,U.wet.value,1-exp(-(U.wet.value?.8:.03)*dt))
 U.puddle.value=wetness;U.afterRain.value=drizzle
 U.rainbow.value=(!weather&&phase!==3)?drizzle:0
 U.gust.value=(.46+.168*sin(now*.745)+.12*sin(now*.316+1.))*(weather===5?2.91:1.+U.wet.value*.55)
 U.windTime.value+=dt*(.596+.712*U.gust.value)
 U.tide.value=.105*sin(now*.059)+.047*sin(now*.17)
 U.flurry.value=season===0?.83*smooth(.844,1,sin(now*.162-1.14)):0
 U.indoors.value=mix(U.indoors.value,walking&&inside(eyes.x,eyes.z)&&camera.position.y<7.55?1:0,1-exp(-dt*2.37))
}

