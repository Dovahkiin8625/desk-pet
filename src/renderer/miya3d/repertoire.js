// One live clip and at most one queued clip in addition to the default.
// Both hosts already have a frame clock. Swap only before a sampled frame.
const REST_SECONDS=15,END_SECONDS=2
export function repertoire(actor,onError=console.warn){
 const list=actor.variants,base=list[0].key,original=actor.clips.idle
 const bones=Object.keys(original.tracks).map(k=>actor.vrm.humanoid.getNormalizedBoneNode(k))
  .filter(Boolean).map(node=>({node,rotation:node.quaternion.clone(),position:node.position.clone()}))
 let tail=0,round=0
 let current=base,selected='',bag=[],ticket=0,queued=null,pending='',fade=0,elapsed=0
 async function load(key){
  if(key===base)return original
  const response=await fetch(new URL(key+'.json.gz',actor.base),{signal:actor.controller.signal})
  if(!response.ok)throw Error('待机载入失败 '+key)
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
 }
 function queue(key){
  const id=++ticket
  pending=key;queued=null
  load(key).then(clip=>{
   if(ticket===id&&actor.clips)queued={key,clip}
  }).catch(e=>{
   if(ticket!==id||actor.controller.signal.aborted)return
   select('');onError(e)
  })
 }
 function select(key){
  if(key&&!list.some(item=>item.key===key))return
  selected=key;ticket++;pending='';queued=null;elapsed=tail=0
  if(key)queue(key)
  else if(current!==base)swap(base,original,actor.action==='idle')
 }
 function next(){
  if(!bag.length){
   bag=list.map(v=>v.key).filter(key=>key!==base)
   for(let i=bag.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[bag[i],bag[j]]=[bag[j],bag[i]]
   }
  }
  return bag.pop()
 }
 function swap(key,clip,blend){
  if(blend)for(const b of bones){
   b.rotation.copy(b.node.quaternion);b.position.copy(b.node.position)
  }
  current=key;actor.clips.idle=clip
  if(actor.action==='idle'){actor.duration=clip.duration;actor.time=0}
  tail=0
  fade=blend ? .36 : 0;elapsed=0
 }
 // The caller samples the final pose while tick returns true. Keep advancing
 // face, hair and breathing on the avatar clock, even during that pause.
 function tick(dt,hold=false,tryGesture){
  fade=Math.max(0,fade-dt)
  if(actor.action!=='idle'||hold){
   if(current!==base||pending||selected)select('')
   elapsed=tail=0
   if(actor.action!=='idle')fade=0
   return false
  }
  if(queued){
   swap(queued.key,queued.clip,true);queued=null;pending=''
  }
  if(selected)return false
  if(current!==base){
   if(actor.time+dt<actor.duration&&!tail)return false
   tail+=dt
   if(tail<END_SECONDS)return true
   swap(base,original,true)
   return false
  }
  elapsed+=dt
  if(!pending&&elapsed>=REST_SECONDS){
   elapsed=0
   // Occasional contextual gestures share the same quiet interval.
   if(++round%3===0&&tryGesture?.())return false
   const key=next()
   if(key)queue(key)
  }
  return false
 }
 function blend(){
  if(!fade)return
  const t=fade/.36,k=t*t*(3-2*t)
  for(const b of bones){
   b.node.quaternion.slerp(b.rotation,k)
   if(b.node===bones[0].node)b.node.position.lerp(b.position,k)
  }
 }
 return {list,select,tick,blend,get key(){return current},get selection(){return selected},get base(){return current===base}}
}
