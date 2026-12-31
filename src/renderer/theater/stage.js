const $=id=>document.getElementById(id), video=$('screen'), group=$('group'), outfit=$('outfit')
let all=[],visible=[],current=null
function saved(name){
 try{return new Set(JSON.parse(localStorage.getItem('theater.'+name)||'[]'))}catch{return new Set()}
}
const favorites=saved('favorites'),queue=saved('queue')
function toggle(set,name,key){
 if(set.has(key))set.delete(key);else set.add(key)
 localStorage.setItem('theater.'+name,JSON.stringify([...set]))
 draw()
}
function button(text,title,run){
 const b=document.createElement('button')
 b.textContent=text;b.title=title;b.onclick=run
 return b
}
function draw(){
 const list=$('list')
 list.replaceChildren()
 visible=all.filter(c=>(!outfit.value||c.outfit===outfit.value)&&
  (!group.selectedIndex||group.value===c.kind||group.selectedIndex===3&&favorites.has(c.key)||group.selectedIndex===4&&queue.has(c.key)))
 if(group.selectedIndex===4){
  const order=[...queue]
  visible.sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key))
 }
 for(const c of visible){
  const row=document.createElement('div')
  row.className='row'+(current?.key===c.key?' active':'')
  const item=button('',c.label,()=>play(c))
  item.className='item';item.disabled=!c.url
  const img=new Image();img.loading='lazy';img.src=c.image;img.alt=''
  const info=document.createElement('div'),label=document.createElement('b'),detail=document.createElement('small')
  label.textContent=c.label;detail.textContent=c.lock||c.name
  info.append(label,detail);item.append(img,info);row.append(item)
  if(c.url)for(const [set,name,on,off,title] of [[favorites,'favorites','♥','♡','收藏'],[queue,'queue','✓','＋','播放列表']]){
   const yes=set.has(c.key),b=button(yes?on:off,(yes?'移出':'加入')+title,()=>toggle(set,name,c.key))
   b.setAttribute('aria-pressed',yes);row.append(b)
  }
  list.append(row)
 }
 if(!visible.length)list.textContent=group.selectedIndex===4?'在演出旁点 ＋ 加入列表':'这里暂时没有演出'
}
function play(c){
 if(!c?.url)return
 current=c
 $('title').textContent=c.label;$('costume').textContent=c.name
 $('message').textContent=''
 video.src=c.url
 video.play().catch(e=>{if(e.name!=='AbortError')$('message').textContent='未能播放，请刷新后重试'})
 draw()
}
function step(dir){
 const pool=visible.filter(c=>c.url)
 if(!pool.length)return
 const i=pool.findIndex(c=>c.key===current?.key)
 if($('mode').selectedIndex===1&&pool.length>1)dir=1+Math.floor(Math.random()*(pool.length-1))
 play(pool[i<0?0:(i+dir+pool.length)%pool.length])
}
async function load(){
 try{
  all=await window.stage.list()
  const old=outfit.value
  outfit.length=1
  for(const [id,name] of new Map(all.map(c=>[c.outfit,c.name])))outfit.add(new Option(name,id))
  outfit.value=old
  if(!outfit.value)outfit.selectedIndex=0
  if(!current||!all.some(c=>c.key===current.key&&c.url===current.url)){
   current=null;video.removeAttribute('src');video.load()
   $('title').textContent='选择一场演出';$('costume').textContent=''
   $('message').textContent=all.some(c=>c.url)?'从右侧选择演出':'还没有解锁的演出'
  }
  draw()
 }catch{$('message').textContent='读取失败，请刷新'}
}
group.onchange=outfit.onchange=draw
$('refresh').onclick=load
$('mode').onchange=()=>video.loop=$('mode').selectedIndex===2
video.onplaying=()=>{
 if(video.currentTime<.12&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  video.animate([{opacity:.25},{opacity:1}],{duration:340})
}
video.onended=()=>step(1)
$('next').onclick=()=>step(1)
$('prev').onclick=()=>step(-1)
$('close').onclick=()=>window.stage.control('close')
$('min').onclick=()=>window.stage.control('minimize')
document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause()})
document.addEventListener('keydown',e=>{
 if(e.code==='Escape'&&document.body.classList.contains('mini'))$('mini').click()
})
$('mini').onclick=async()=>{
 const mini=await window.stage.control('mini')
 document.body.classList.toggle('mini',mini)
 $('mini').textContent=mini?'返回剧场':'透明小窗'
}
load()
