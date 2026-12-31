function buildResident(){
 const base=new T.Group(),sockets={head:V(),handR:V(),handL:V(),footR:V(),footL:V()}
 scene.add(base)
 const actor3d=resident3D(base,sockets),contacts=gaitContacts()
 const shadow=shadeSpot(.93,.46,base)
 shadow.position.y=.009
 let look=initialLook,revision=0,heading=miya.angle,foot=.25,run=0,grade=0
 void actor3d.select(look)
 async function wear(next,confirm){
  const ticket=++revision
  if(!next.runtime3d||!await actor3d.select(next,true)||ticket!==revision)return false
  if(confirm&&(!await confirm()||ticket!==revision))return false
  look=next
  return true
 }
 function pose(dt,distance,dx,dz,pace=1){
  const p=base.position,moving=distance>.00001&&dt>0
  let landed=-1
  if(moving){
   heading=Math.atan2(dx,dz)
   const u=dx/distance*.26,v=dz/distance*.26
   const slope=abs(walkFloor(p.x+u,p.z+v)-walkFloor(p.x-u,p.z-v))/.52
   grade=mix(grade,smooth(.162,.594,slope),1-exp(-dt*13))
  }
  run=mix(run,moving?smooth(1.54,2.95,distance/(dt*pace)):0,1-exp(-dt*10))
  // The same distance per full clip as Studio. Slopes and collisions
  // reduce the phase advance through actual travel, not a faster cadence.
  const stride=run>.48?3.35*(actor3d.runDuration||22/30):1.28*1.5
  const next=foot+distance/stride
  if(!miya.jump&&floor(next*2)!==floor(foot*2))landed=next>=1?0:1
  foot=next%1
  contacts.update(p,heading,foot,stride,moving,landed,grade)
  sockets.footR.copy(contacts.feet[0]);sockets.footL.copy(contacts.feet[1])
  if(landed>=0)base.dispatchEvent({type:'footfall',foot:landed?'left':'right',point:contacts.feet[landed].clone(),heading,run})
  shadow.position.y=.009-(miya.flight?max(0,p.y-residentY(p.x,p.z)):0)
  shadow.material.opacity=miya.flight?.21:.39
  actor3d.pose(dt,moving,run,heading,foot)
 }
 return {base,sockets,actor3d,wear,pose,get look(){return look},get heading(){return heading}}
}
