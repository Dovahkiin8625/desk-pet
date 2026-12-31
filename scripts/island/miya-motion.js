// Gameplay contacts are independent of the character artwork. The stance
// foot stays fixed at the strike point, the trailing foot swings past it.
function gaitContacts(){
 const feet=[V(),V()],weights=[0,0]
 const fixed=[null,null]
 function update(p,heading,phase,stride,moving,landed,grade){
  const ca=cos(heading),sa=sin(heading)
  for(let j=0;j<2;j++){
   const u=(phase+.5*j)%1
   const side=(j?1:-1)*(moving?.049:.063)
   const f=moving?stride*(.247-(u<.51?u:.51*(1-smooth(.51,1,u)))):.025
   let x=p.x+ca*side+sa*f,z=p.z-sa*side+ca*f
   if(!moving||u>.52)fixed[j]=null
   else{
    if(!fixed[j]||landed===j)fixed[j]={x,z}
    const q=fixed[j]
    if(hypot(q.x-x,q.z-z)<.19){x=q.x;z=q.z}
    else fixed[j]={x,z}
   }
   const lift=moving&&u>.52?(.105+.1*grade)*sin((u-.52)*PI/.48):0
   feet[j].set(x,residentY(x,z)+lift,z)
   weights[j]=moving?1-smooth(.44,.59,u)+smooth(.91,1,u):.65
  }
 }
 return {feet,weights,update}
}
