// The pond is playable even with ambience muted. Timers and input belong
// to the dialog and are cleared on exit, including host navigation.
const echoGame=(()=>{
 const panel=document.createElement('dialog')
 panel.id='echoGame';panel.setAttribute('aria-label','听泉')
 panel.innerHTML=`<header><b>听泉</b><span id="echoBest"></span><button aria-label="退出听泉" id="echoExit">×</button></header>
  <div class="notes">${['宫','商','角','徵','羽'].map((name,i)=>'<button style="--h:'+[337,29,84,174,213][i]+'" data-note="'+i+'">'+name+'<small>'+(i+1)+'</small></button>').join('')}</div>
  <footer><div><strong id="echoLine" aria-live="polite"></strong><small id="echoHelp"></small></div><button id="echoNext"></button></footer>`
 document.body.append(panel)
 const notes=[...panel.querySelectorAll('[data-note]')],next=$('echoNext')
 let timer,blink,phrase,pos,mode,audio,best=0
 try{best=clamp(parseInt(localStorage.getItem('island.echo.best'))||0,0,8)}catch{}
 function score(){ $('echoBest').textContent='最佳  '+best+' / 8 音' }
 function status(state,line,help,label){
  mode=state;panel.dataset.mode=state
  $('echoLine').textContent=line;$('echoHelp').textContent=help
  next.textContent=label;next.disabled=state==='demo'
  for(const note of notes)note.disabled=state==='demo'
 }
 function clearNotes(){panel.querySelector('.notes .lit')?.classList.remove('lit')}
 function ping(i){
  clearTimeout(blink);clearNotes()
  notes[i].classList.add('lit');blink=setTimeout(clearNotes,322)
  if(!audio)return
  const t=audio.currentTime
  for(let h of [1,2,4]){
   const o=audio.createOscillator(),g=audio.createGain()
   o.frequency.value=[392,440,493.88,587.33,659.25][i]*h
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.12/(h*h),t+.012)
   g.gain.exponentialRampToValueAtTime(.0001,t+1.21/h)
   o.connect(g).connect(audio.destination);o.start(t);o.stop(t+1.25)
  }
 }
 function listen(){
  clearTimeout(timer);clearTimeout(blink);clearNotes()
  pos=0
  status('demo','听一听，记住亮起的顺序',phrase.length+' 音 · 可以用数字键 1 – 5','示范中')
  let step=0
  function play(){
   if(step<phrase.length){
    ping(phrase[step++]);timer=setTimeout(play,635)
   }else status('answer','轮到你了','按顺序点击音符或按数字键 1 – 5','再听一次')
  }
  timer=setTimeout(play,400)
 }
 function tap(i){
  if(mode==='demo')return
  ping(i)
  if(mode!=='answer')return
  if(phrase[pos]!==i){
   status('retry','差一点，再听一遍吧','第 '+(pos+1)+' 个音是「'+notes[phrase[pos]].firstChild.data+'」','重试')
   return
  }
  pos++
  if(pos<phrase.length){$('echoHelp').textContent='已弹对 '+pos+' / '+phrase.length+' 音';return}
  best=max(best,pos);score();memory('听泉 · 弹对了'+pos+'个音')
  try{localStorage.setItem('island.echo.best',String(best))}catch{}
  feedUntil=now+9;feedX=0;feedZ=.75
  status(pos===8?'done':'win',pos===8?'八音全对，听泉通关':'锦鲤听到了，游过来啦',pos===8?'可以继续自由演奏':'已弹对 '+pos+' 音，下一段会多一个音',pos===8?'再来一局':'下一段')
 }
 const another=()=>floor(Math.random()*5)
 next.onclick=()=>{
  if(mode==='done'||mode==='start')phrase=[another(),another(),another()]
  else if(mode==='win')phrase.push(another())
  listen()
 }
 notes.forEach((note,i)=>note.onclick=()=>tap(i))
 function stop(){
  if(!panel.open)return
  clearTimeout(timer);clearTimeout(blink);clearNotes()
  panel.close();document.body.classList.remove('echoing')
  parent.dispatchEvent(new CustomEvent('island-echo',{detail:false}))
  if(audio){void audio.close();audio=null}
  canvas.focus()
 }
 $('echoExit').onclick=stop
 panel.oncancel=e=>{e.preventDefault();stop()}
 addEventListener('keydown',e=>{
  if(systemIsOpen()||!panel.open)return
  e.stopImmediatePropagation()
  if(e.key==='Escape'){e.preventDefault();stop()}
  if(!e.repeat&&/^[1-5]$/.test(e.key)){e.preventDefault();tap(+e.key-1)}
 },true)
 function start(){
  if(route||record||panel.open)return
  if(lockedLook)aiming(false)
  switchPlace(8);closeMenu();keys.clear();swingSeat=false
  try{audio??=new AudioContext();void audio.resume()}catch{}
  score()
  status('start','跟着泉声弹一段旋律','先试试五个音，或开始挑战','开始挑战')
  document.body.classList.add('echoing');panel.showModal();next.focus()
  parent.dispatchEvent(new CustomEvent('island-echo',{detail:true}))
 }
 hit('听泉 · 复奏瀑布的旋律',-2.35,5.73,-16.02,1.56,4.92,2.32,start)
 return {start,stop,get active(){return panel.open}}
})()
