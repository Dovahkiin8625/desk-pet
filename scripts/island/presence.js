// Sample once per visible avatar update. All pose deltas are applied to
// the freshly sampled normalized skeleton, before VRM updates the raw bones.
function residentPresence(model,library){
 const {humanoid,lookAt,expressionManager:face}=model.vrm
 const bone=name=>humanoid.getNormalizedBoneNode(name)
 const gesture=idleMotion(bone)
 const head=bone('head'),neck=bone('neck'),chest=bone('chest')
 const direction=V(),eye=V(),rotation=new T.Quaternion()
 // Blend the entire parent chain together. A discontinuity at the pelvis
 // or upper chest reaches the head even if its own rotation is unchanged.
 const hips=bone('hips'),lastHip=hips.position.clone(),fromHip=V()
 const joints=Object.keys(model.clips.idle.tracks).map(bone).filter(Boolean)
  .map(node=>({node,from:new T.Quaternion()}))
 let blendDuration=0
 let selectedFace=''
 const names=face.expressions.map(e=>e.expressionName)
 const directions={lookLeft:[18,0],lookRight:[-18,0],lookUp:[0,-14],lookDown:[0,14]}
 let time=0,dt=0,action='',lastAction='',transition=0,near=0
 let nextBlink=2.3,blinkStart=-1,second=false,nextFocus=1.8,focusX=0,focusY=0
 let yaw=0,pitch=0,eyeYaw=0,eyePitch=0,smile=0,blue=0,rest=0,blink=0
 let frustration=0,response=0,duration=0,thinking=false,attention=0
 const damp=(v,to,rate)=>mix(v,to,1-exp(-rate*dt))
 function event(kind,length=0){
  if(gesture.play(kind))return
  frustration=kind==='error'?1.7:0
  thinking=kind==='pending'
  response=duration=kind==='reply'?clamp(length*.115,1.1,6):0
  attention=kind==='tap'?2.1:0
 }
 function prepare(step,key,distance){
  dt=step;time+=dt
  action=key
  near=1-smooth(6,12,distance)
  if(action!==lastAction){
   const locomotion=['idle','walk','run']
   blendDuration=action==='idle'?.34:.23
   transition=locomotion.includes(lastAction)&&locomotion.includes(action)?blendDuration:0
   if(transition){
    fromHip.copy(lastHip)
    for(const {node,from} of joints)from.copy(node.quaternion)
   }
   lastAction=action
  }
  const breeze=model.strands.breeze
  // The guide solver uses world axes, so turning the avatar leaves the
  // direction of the sea breeze fixed. Sheltered rooms damp the gusts.
  const wind=U.gust.value*(1-clamp(U.indoors.value))*(miya.fitting||miya.station?0:near)
  breeze.set(wind*(2.2+.65*sin(2.6*time)),.12*wind*sin(3*time),-.85*wind)
 }
 function pose(){
  const st=miya.station,fit=miya.fitting
  const sleep=st?.recline||0,tea=st?.lift||0
  const moving=action==='walk'||action==='run'||action==='jump'
  const calm=!!st||phase===3
  const greeting=routine.behavior==='wave'
  const engaged=chatShown||attention>0||response>0||thinking
  const mood=clamp(routine.mood/40,-1,1)
  const quiet=fit||sleep>.02
  if(fit){
   yaw=pitch=eyeYaw=eyePitch=smile=blue=rest=response=attention=0
   thinking=false;nextBlink=time+1.75;blinkStart=-1
  }
  if(time>=nextBlink){
   blinkStart=time
   const double=!second&&Math.random()<.13
   nextBlink=time+(double ? .34 :2.6+Math.random()*3.2)
   second=double
  }
  const age=time-blinkStart
  const lid=smooth(0,.075,age)*(1-smooth(.13,.24,age))
  blink=fit?0:max(lid,smooth(.46,.93,sleep))
  // Alternate eye contact and brief glances. Eyes lead the slower head.
  if(time>=nextFocus){
   nextFocus=time+1.15+Math.random()*2.2
   focusX=Math.random()<.45?0:(Math.random()-.5)*11
   focusY=(Math.random()-.5)*5
  }
  gesture.sample(dt,(gesture.name||library.base&&!library.selection)&&action==='idle'&&!quiet&&!st&&!engaged&&!routine.active&&near>.45&&!swingSeat&&!meal&&miya.mode==='stay',near,false)
  let pan=0,tilt=0,interest=0
  if((!gesture.name||gesture.name==='turn'&&gesture.age>1.25)&&!quiet&&!moving&&near>0&&!st){
   head.getWorldPosition(eye)
   direction.copy(camera.position).sub(eye).applyQuaternion(head.getWorldQuaternion(rotation).invert())
   pan=Math.atan2(direction.x,direction.z)
   tilt=-Math.atan2(direction.y,hypot(direction.x,direction.z))
   interest=near*(1-smooth(.85,1.6,abs(pan)))*(engaged ? .94 :miya.photo ? .84 :routine.active ? .08 :.54)
  }
  const nod=response>0 ? .055 *sin((duration-response)*5.6)*min(1,response*3):0
  yaw=damp(yaw,clamp(pan,-.50,.50)*interest*.73,4.6)
  pitch=damp(pitch,clamp(tilt,-.28,.28)*interest*.7+nod,5.2)
  const breath=quiet||moving?0:sin(time*1.76)*.008
  if(!quiet){
   if(neck){neck.rotation.y+=yaw*.34;neck.rotation.x+=pitch*.32}
   head.rotation.y+=yaw*(neck ? .66 :1)
   head.rotation.x+=pitch*(neck ? .68 :1)-breath
   head.rotation.z+=interest*(chatShown ? .069 :.023)*sin(time*1.45)
   if(!st)chest.rotation.x+=breath
  }
  gesture.hands()
  const weight=quiet||moving?0:near*(1-.82*blink)
  const glance=engaged ? .2 :1
  eyeYaw=damp(eyeYaw,weight*clamp((pan*interest-yaw)*140+(thinking?-11:focusX*glance),-22,22),17)
  eyePitch=damp(eyePitch,weight*clamp((tilt*interest-pitch)*138+(thinking?-8:focusY*glance)+tea*13,-18,20),15)
  if(lookAt){lookAt.yaw=eyeYaw;lookAt.pitch=eyePitch}
  // Preset happy/sad expressions suppress blinking on this avatar. Use
  // separate mouth and brow morphs so lids and smiles can move together.
  const amount=quiet?0:near*(moving ? .48 :1)
  smile=damp(smile,amount*clamp(.12+.29*mood+(greeting ? .36 :engaged ? .22 :miya.photo ? .13 :0),0,.62),5)
  blue=damp(blue,amount*max(0,-mood)*.38,4)
  rest=damp(rest,fit?0:calm ? .24 :.07,4)
  const talking=response>0&&!quiet&&!moving&&!tea
  face.resetValues()
  const openMouth=talking ? .075 *(1+sin(response*14))*min(1,response*4):0
  const cheerful=smooth(.28,.58,smile)*(quiet?0:1)
  face.setValue('blink',blink*(1-cheerful))
  face.setValue('blink_smile',blink*cheerful)
  const frown=quiet?0:smooth(0,1,frustration)
  frustration=max(0,frustration-dt)
  face.setValue('brow_angry',frown*.46)
  face.setValue('angry_eye',frown*.29*(1-blink))
  face.setValue('angry_mouth',frown*.35)
  face.setValue('happy_mouth',smile*(1-openMouth*3)*(1-frown))
  face.setValue('brow_happy',smile*.64*(1-frown))
  face.setValue('sad_mouth',blue*.65)
  face.setValue('brow_sad',blue)
  face.setValue('brow_relaxed',rest)
  face.setValue('happy_eye',smile*.45*(1-blink)*(1-frown))
  face.setValue('sad_eye',blue*.55*(1-blink))
  face.setValue('relaxed_eye',rest*.55*(1-blink))
  face.setValue('relaxed_mouth',rest*.35)
  const surprise=quiet||moving?0:smooth(1.25,1.92,attention)*.48
  face.setValue('surprised_eye',surprise*(1-blink))
  face.setValue('brow_surprised',surprise)
  face.setValue('surprised_mouth',surprise*.45)
  const vowel=['aa','ih','ou','ee','oh'][Math.floor((duration-response)*7)%5]
  face.setValue(vowel,openMouth)
  // Manual portrait expressions are exact VRM weights. Bone look-at has
  // no morph binds, so steer the eyes through the VRM look-at controller.
  if(selectedFace&&!st&&!fit&&!moving&&!routine.active){
   face.resetValues()
   const [x,y]=directions[selectedFace]||[0,0]
   if(lookAt){lookAt.yaw=x;lookAt.pitch=y}
   face.setValue(selectedFace,1)
  }
  response=max(0,response-dt);attention=max(0,attention-dt)
  transition=max(0,transition-dt)
  if(transition){
   const weight=smooth(0,blendDuration,transition)
   hips.position.lerp(fromHip,weight)
   for(const {node,from} of joints)node.quaternion.slerp(from,weight)
  }
  // Save before editor.ground applies body-proportion compensation.
  lastHip.copy(hips.position)
 }
 function tryGesture(){
  return !miya.photo&&!chatShown&&!attention&&!response&&!thinking&&near>.45&&!swingSeat&&!meal&&miya.mode==='stay'&&gesture.playNext()
 }
 return {prepare,pose,event,tryGesture,names,selectFace(id){selectedFace=names.includes(id)?id:''},get gesture(){return gesture.name},get stretch(){return gesture.name==='reach'?smooth(0,.8,min(gesture.age,4.6-gesture.age)):0},get state(){return {idle:library.key,selected:library.selection,face:selectedFace,value:selectedFace?face.getValue(selectedFace):0,gesture:gesture.name,age:gesture.age,subject:gesture.subject,yaw,eyeYaw,eyePitch,smile,blue,blink,wind:model.strands.breeze.length(),talking:response>0}}}
}
