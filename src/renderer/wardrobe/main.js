const grid=document.querySelector('main'),info=document.querySelector('small')
const submit=document.querySelector('#wear'),sync=document.querySelector('#sync')
let items=[],selected,busy=false
function choose(item){
 selected=item
 sync.checked=false
 sync.parentElement.hidden=!item.ready
 for(const card of grid.children)card.setAttribute('aria-pressed',String(card.dataset.id===item.id))
 info.textContent=item.name+(item.ready?'':' · 仅限桌宠')
 submit.disabled=false
}
async function refresh(){
 items=await window.wardrobe.list()
 document.querySelector('#count').textContent=items.filter(o=>o.unlocked).length+' / '+items.length+' 已解锁'
 grid.replaceChildren(...items.map(o=>{
  const card=document.createElement('button'),pic=new Image()
  card.dataset.id=o.id;card.disabled=!o.unlocked&&!o.equipped
  pic.alt='';pic.src=o.thumbnail||o.avatar
  pic.onerror=()=>{pic.onerror=null;pic.src=o.avatar}
  card.append(pic,o.name)
  if(o.equipped||card.disabled){
   const badge=document.createElement('b')
   badge.textContent=o.equipped?'穿戴中':'Lv.'+o.unlockLevel
   card.append(badge)
  }
  card.onclick=()=>choose(o)
  return card
 }))
 const initial=items.find(o=>o.equipped)||items.find(o=>o.unlocked)
 if(initial)choose(initial)
 else{info.textContent='暂无可穿戴服装';submit.disabled=true}
}
submit.onclick=async()=>{
 if(!selected||busy)return
 const link=sync.checked&&selected.ready
 busy=true;grid.inert=true;submit.disabled=sync.disabled=true
 try{
  const result=await window.wardrobe.wear(selected.id,link)
  if(!result?.ok)throw Error(result?.error||'换装失败，请重试')
  await refresh()
  info.textContent=link?'已同步到小岛':'桌宠已换装'
 }catch(e){info.textContent=e.message}
 finally{busy=false;grid.inert=false;sync.disabled=false;submit.disabled=!selected}
}
addEventListener('keydown',e=>{if(e.key==='Escape'&&!busy)window.close()})
refresh().catch(e=>{info.textContent=e.message})
