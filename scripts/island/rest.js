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
  b.onclick=()=>key==='exit'?leaveStation():useStation(key)
  bar.append(b)
 }
 $('hud').append(bar)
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
function useStation(id){
 const station=stations[id]
 if(!station||miya.fitting||busyView()||route||meal||placing||record)return false
 if(!miya.active||station.room!==place)switchPlace(station.room)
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
 miya.station={id,exit,target,lying,time:0}
 resident.copy(target);resident.y=F
 const bar=$('restBar');bar.hidden=false
 for(const b of bar.children)b.hidden=b.dataset.rest!=='exit'&&(lying||b.dataset.rest===id)
 canvas.focus()
 if(id==='theater')hostActivity('theater')
 return true
}
function updateStation(dt){
 const st=miya.station
 if(!st)return false
 if(['left','right','forward','back'].some(k=>isDown(k))||abs(stickX)+abs(stickZ)>.12){
  const held=[...keys];leaveStation();held.forEach(k=>keys.add(k));return false
 }
 st.time+=dt
 eyes.copy(resident);eyes.y=0;standing=F
 const p=st.target
 camera.fov=st.lying?51:43;camera.updateProjectionMatrix()
 if(st.lying)setCam(.68,F+2.48,-.61,p.x,p.y,p.z)
 else setCam(-2.99,F+1.63,-3.02,p.x,p.y+.19,p.z)
 rig.pose(dt,0,0,0)
 miyaTarget.p.copy(p)
 return true
}
// Solve shoulder and elbow with the current arm lengths. Keep the elbow
// outside the torso and guide the cup from the lap to the face.
function holdTea(bone,lift){
 const arm=bone('rightUpperArm'),fore=bone('rightLowerArm'),hand=bone('rightHand')
 const pos=node=>node.getWorldPosition(V())
 const a=pos(arm),b=pos(fore),c=pos(hand)
 const upper=a.distanceTo(b),lower=b.distanceTo(c)
 const target=pos(bone('hips')).add(V(-.19,.21,.32))
 target.lerp(pos(bone('head')).add(V(-.065,-.092,.145)),lift)
 const axis=target.clone().sub(a)
 const distance=clamp(axis.length(),abs(upper-lower)+.001,upper+lower-.002)
 axis.normalize()
 const along=(upper*upper+distance*distance-lower*lower)/(2*distance)
 const pole=V(-.46,-1,.05)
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
 const breath=.018*sin(st.time*2.1)
 bone('chest').rotation.x=breath
 bone('head').rotation.x=st.lying?.12:.08+breath
 for(const side of ['left','right']){
  const s=side==='left'?1:-1,tea=st.id==='tea'&&s<0
  const lift=tea?smooth(.04,.91,.5-.5*cos(st.time*1.6)):0
  bone(side+'UpperLeg').rotation.set(st.lying?-.11:-1.44,0,.06*s)
  bone(side+'LowerLeg').rotation.x=st.lying?.18:1.48
  bone(side+'Foot').rotation.x=st.lying?.29:.08
  bone(side+'UpperArm').rotation.set(0,-s*(st.lying?.13:tea?.48+lift*.23:.32),-s*1.39)
  bone(side+'LowerArm').rotation.y=-s*(st.lying?.11:.89)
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
