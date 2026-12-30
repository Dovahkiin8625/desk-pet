// 采到的东西在原地冒出来，飘一下再收走。
import { DISH_KINDS, INGREDIENTS, POT_MAX, POT_MIN, ingredientById, partsText, recipeBook, sizeById } from '../../src/shared/food.js'

const pops=[]
function popFood(id,x,y,z,size=.36){
  foodMesh(id).then(mesh=>{mesh.position.set(x,y,z);scene.add(mesh);pops.push({mesh,y,size,time:0})}).catch(()=>{})
}
function updateFood(dt){
  for(let i=pops.length-1;i>=0;i--){
    const p=pops[i];p.time+=dt
    const u=p.time/1.6
    if(u>=1){scene.remove(p.mesh);pops.splice(i,1);continue}
    const t=min(1,u/.25)-1
    p.mesh.scale.setScalar(p.size*(1+2.70158*t*t*t+1.70158*t*t)*clamp((1-u)/.18))
    p.mesh.position.y=p.y+.6*u
    p.mesh.rotation.y=p.time*2.2
  }
}
// 采到一样食材：进成长存档的背包。
async function gatherFood(id,verb,x,y,z){
  const name=ingredientById(id).name
  let res=null
  try{res=await parent.pet.growthFoodGather(id)}catch{}
  if(res?.ok){popFood(id,x,y,z);chime(659);chime(988);toast(name+' +1 · 已放进背包');memory(verb+name)}
  else toast(res?.reason==='full'?name+'已经带不下了':'背包暂时打不开')
  return !!res?.ok
}
