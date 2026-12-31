// Floor coordinates and furniture contacts are distinct. Restore the walkable
// approach point before turning movement back over to the navigation grid.
const stations={
 sofa:{room:2,label:'沙发 · 坐下',hit:[-4.08,.73,-5.45,2.4,.89,.81],exit:[-2.68,-4.71]},
 tea:{room:2,label:'茶桌 · 品茶',hit:[-4.07,.64,-3.99,.88,.45,.66],exit:[-2.68,-4.71]},
 bed:{room:4,label:'床 · 躺下',hit:[2.06,.66,-1.9,2.06,.71,1.41],exit:[.51,-2.92]},
 theater:{room:2,label:'投影仪 · 打开剧场',hit:[-4.87,.68,-4.07,.44,.4,.42],exit:[-2.68,-4.71]}
}
function setupStations(){
 for(const [id,station] of Object.entries(stations)){
  const [x,y,z,w,h,d]=station.hit
  hit(station.label,x,F+y,z,w,h,d,()=>useStation(id)).station=id
 }
 const projector=new T.Group()
 projector.position.set(-4.87,F+.607,-4.07)
 const shell=new T.Mesh(new T.BoxGeometry(.32,.16,.215),new T.MeshStandardMaterial({color:0xead9c0}))
 const lens=new T.Mesh(new T.CylinderGeometry(.057,.057,.041,24),new T.MeshBasicMaterial({color:0x88ccff}))
 lens.rotation.x=PI/2;lens.position.set(.066,0,.113)
 projector.add(shell,lens);room.add(projector)
 const bar=document.createElement('div')
 bar.id='restBar';bar.hidden=true
 for(const [key,label] of [['tea','品茶'],['theater','打开剧场'],['exit','起身']]){
  const b=document.createElement('button');b.textContent=label;b.dataset.rest=key
  b.onclick=()=>key==='exit'?riseFromStation():useStation(key)
  bar.append(b)
 }
 $('hud').append(bar)
}
function riseFromStation(){
 const st=miya.station
 if(!st||st.leaving)return
 st.leaving=true
 $('restBar').hidden=true
}
function leaveStation(){
 const state=miya.station
 if(!state)return
 miya.station=null
 $('restBar').hidden=true
 resident.copy(state.exit)
 keys.clear();resetMiyaCamera()
 rig.actor3d.release()
 canvas.focus()
}
function useStation(id,autonomous=false){
 const station=stations[id]
 if(!station||miya.fitting||busyView()||route||meal||placing||record)return false
 if(!autonomous&&(!miya.active||station.room!==place))switchPlace(station.room)
 if(!miya.active)return false
 const [x,z]=station.exit
 const grid=walkingMap()
 let exit=miya.station?.exit
 if(!exit){
  for(let ring=0;ring<=12&&!exit;ring++)for(let i=0;i<16;i++){
   const u=x+.09*ring*cos(i*PI/8),v=z+.09*ring*sin(i*PI/8)
   if(grid.valid(u,v)){exit=V(u,residentY(u,v),v);break}
  }
  if(!exit){toast('家具旁没有足够的空间');return false}
 }
 endTrip();miya.jump=0;keys.clear();aiming(false);cleanUI(false);closeMenu()
 const lying=id==='bed'
 const target=lying?V(2.06,F+.934,-1.9):V(-4.08,F+([.735,.785,.834][U.roomSchemes.value.x]??.735),-5.32)
 const progress=miya.station?.lying===lying?miya.station.progress:0
 miya.station={id,exit,target,lying,autonomous,time:0,progress,anchor:target.clone(),sit:0,recline:0}
 miya.photo=null
 resident.copy(target);resident.y=F
 const bar=$('restBar');bar.hidden=false
 for(const b of bar.children)b.hidden=b.dataset.rest!=='exit'&&(lying||b.dataset.rest===id)
 canvas.focus()

 return true
}
function updateStation(dt){
 const st=miya.station
 if(!st)return false
 if(['left','right','forward','back'].some(k=>isDown(k))||abs(stickX)+abs(stickZ)>.12){
  const held=[...keys];leaveStation();held.forEach(k=>keys.add(k));return false
 }
 st.progress=clamp(st.progress+(st.leaving?-dt:dt)/(st.lying?1.85:1.05),0,1)
 if(st.leaving&&!st.progress){leaveStation();return false}
 st.sit=smooth(0,st.lying?.43:1,st.progress)
 st.recline=st.lying?smooth(.41,1,st.progress):0
 const weight=st.lying?st.recline:st.sit
 st.anchor.copy(st.target)
 st.anchor.z+=st.lying?.83*(1-st.recline)+.19*(1-st.sit):.39*(1-st.sit)
 st.anchor.y+=.23*(1-st.sit)+.045*sin(PI*st.recline)
 if(st.progress===1){
  st.time+=dt
  if(st.id==='theater'&&!st.opened){st.opened=true;hostActivity('theater')}
 }
 eyes.copy(resident);eyes.y=0;standing=F
 const p=st.target
 camera.fov=st.lying?54-3*weight:46-3*weight;camera.updateProjectionMatrix()
 if(st.lying)setCam(.68,F+2.48,-.61,p.x,p.y+.45*(1-weight),p.z+.48*(1-weight))
 else setCam(-2.99+.22*(1-weight),F+1.63,-3.02,p.x,p.y+.19+.24*(1-weight),p.z)
 rig.pose(dt,0,0,0)
 miyaTarget.p.copy(p)
 return true
}
// Solve shoulder and elbow with the current arm lengths. Keep the elbow
// outside the torso and guide the cup from the lap to the face.
function holdTea(bone,lift){
 const arm=bone('rightUpperArm'),fore=bone('rightLowerArm'),hand=bone('rightHand')
 const pos=node=>node.getWorldPosition(V())
 const target=pos(bone('hips')).add(V(-.19,.21,.32))
 target.lerp(pos(bone('head')).add(V(-.065,-.092,.145)),lift)
 solveArm(arm,fore,hand,target,V(-.46,-1,.05))
}
function solveArm(arm,fore,hand,target,pole){
 const pos=node=>node.getWorldPosition(V())
 const a=pos(arm),b=pos(fore),c=pos(hand)
 const upper=a.distanceTo(b),lower=b.distanceTo(c)
 const axis=target.clone().sub(a)
 const distance=clamp(axis.length(),abs(upper-lower)+.001,upper+lower-.002)
 axis.normalize()
 const along=(upper*upper+distance*distance-lower*lower)/(2*distance)
 pole.addScaledVector(axis,-pole.dot(axis)).normalize()
 const elbow=a.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(max(0,upper*upper-along*along)))
 function aimBone(joint,end,goal){
  const origin=pos(joint)
  const rot=new T.Quaternion().setFromUnitVectors(pos(end).sub(origin).normalize(),goal.clone().sub(origin).normalize())
  rot.multiply(joint.getWorldQuaternion(new T.Quaternion()))
  joint.quaternion.copy(joint.parent.getWorldQuaternion(new T.Quaternion()).invert()).multiply(rot)
 }
 aimBone(arm,fore,elbow)
 aimBone(fore,hand,target)
}
function stationPose(h){
 const st=miya.station
 if(!st)return
 const bone=id=>h.getNormalizedBoneNode(id)
 const {sit,recline}=st
 const seated=sit-recline
 const breath=.018*sin(st.time*2.1)
 bone('spine').rotation.x=.26*sin(PI*sit)+.15*sin(PI*recline)
 bone('chest').rotation.x=breath
 bone('head').rotation.x=.08*seated+.12*recline+breath
 for(const side of ['left','right']){
  const s=side==='left'?1:-1,tea=st.id==='tea'&&s<0&&sit===1
  const lift=tea?smooth(.04,.91,.5-.5*cos(st.time*1.6)):0
  bone(side+'UpperLeg').rotation.set(-.055-1.385*seated-.055*recline,0,.06*s)
  bone(side+'LowerLeg').rotation.x=.1+1.38*seated+.08*recline
  bone(side+'Foot').rotation.x=.08*sit+.21*recline
  bone(side+'UpperArm').rotation.set(0,-s*(tea?.48+lift*.23:.13+.19*seated),-s*1.39)
  bone(side+'LowerArm').rotation.y=-s*(.11+.78*seated)
  if(tea){
   bone('head').rotation.x+=.09*lift
   holdTea(bone,lift)
   st.lift=lift
  }
 }
}
function teaCup(){
 const cup=new T.Group()
 const ceramic=new T.MeshStandardMaterial({color:0xf4eadb,roughness:.31})
 const body=new T.Mesh(new T.CylinderGeometry(.048,.034,.081,24),ceramic)
 const tea=new T.Mesh(new T.CircleGeometry(.043,24),new T.MeshStandardMaterial({color:0x93532d}))
 tea.rotation.x=-PI/2;tea.position.y=.041
 const handle=new T.Mesh(new T.TorusGeometry(.027,.006,8,20),ceramic)
 handle.position.x=-.046
 cup.add(body,tea,handle);cup.visible=false
 return cup
}
