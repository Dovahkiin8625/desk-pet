// Full-body video samples in camera space. Index 0 faces the camera, 2
// walks right, 4 away and 6 left. A turn keeps the same supporting foot.
const walkKey=(d,i)=>'g'+d+'-'+String(i).padStart(2,'0')+'.webp'
function validGait(look){
 const a=look?.gait
 return !!look?.media&&a?.length===8&&a.every((group,d)=>
   group.length===33&&group.every(row=>row?.length>=4&&row.every(Number.isFinite)&&row[3]>0&&
    look.media[walkKey(d,row[0])]))
}
function gaitBank(look){
 // Keep decoded images for the active strides and a short lookahead.
 // Release old directions before they can pin hundreds of MB of RGBA.
 const cache=new Map(),idle=[]
 const size=32
 let disposed=false
 function queue(d,i){
  const row=look.gait[d][i],key=walkKey(d,row[0])
  let item=cache.get(key)
  if(item){
   cache.delete(key)
  }else{
   const img=new Image()
   img.decoding='async'
   img.src=look.media[key]
   item={img,row,d,i}
   item.ready=img.decode().then(()=>item.ok=!disposed,()=>false)
  }
  cache.set(key,item)
  if(cache.size>64)cache.delete(cache.keys().next().value)
  return item
 }
 for(let d=0;d<8;d++)idle.push(queue(d,size))
 const ready=Promise.all(idle.map(item=>item.ready)).then(values=>values.every(Boolean))
 function prime(){
  // Prepare the first weight transfer in each direction during idle time.
  // Interleave directions so even an immediate diagonal keypress has a frame.
  for(const i of [8,9,10,11,12]){
   for(let d=0;d<8;d++)queue(d,i)
  }
 }
 ready.then(ok=>{if(ok&&!disposed)prime()})
 function warm(d,i){
  for(let n=0;n<8;n++)queue(d,(i+n)%size)
 }
 function find(d,phase,stand){
  if(stand)return idle[d]
  const i=Math.round(phase*size)%size
  const item=queue(d,i)
  warm(d,i)
  if(item.ok)return item
  // Never substitute a different facing or an incomplete image on a cold turn.
  for(let k=1;k<5;k++){
   const j=(i+size-k)%size
   const near=cache.get(walkKey(d,look.gait[d][j][0]))
   if(near?.ok)return near
  }
  return idle[d]
 }
 return {find,ready,warm,prime,exact:(d,i)=>queue(d,i).ready,dispose(){disposed=true;cache.clear();idle.length=0}}
}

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
