// 系统页面：图形与音频设置、可保存的按键绑定、帮助。
const KEY_ACTIONS=[
 ['forward','前进'],['back','后退'],['left','左移'],['right','右移'],
 ['jump','跳跃 / 上升 / 确认'],['crouch','下蹲 / 下降'],['run','快跑'],
 ['view','全景 / 控制 Miya'],['resetView','恢复视角'],['map','展开 / 收起地图'],
 ['photo','摄影与画面'],['hideUI','隐藏 / 显示界面'],['toon','切换画风'],
 ['life','岛上生活'],['follow','与附近物品互动'],['chat','与 Miya 聊天'],['putAway','收回收藏 / 摆件归位'],['climate','隐藏 / 显示气候栏'],
 ['diary','日记'],['backpack','背包'],['badges','成就']
]
const DEFAULT_KEYMAP={forward:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',jump:'Space',crouch:'ControlLeft',run:'ShiftLeft',view:'KeyG',resetView:'KeyR',map:'KeyM',photo:'KeyP',hideUI:'KeyH',toon:'KeyT',life:'KeyL',follow:'KeyF',chat:'Enter',putAway:'Delete',climate:'KeyC',diary:'KeyJ',backpack:'KeyB',badges:'KeyK'}
const KEYMAP_KEY='miya.island.keys.v2',AUDIO_KEY='miya.island.audio.v1'
let keymap={...DEFAULT_KEYMAP},listeningAction=null,systemOpen=false,systemVolume=100
try{
 const saved=JSON.parse(localStorage.getItem(KEYMAP_KEY)||'{}')
 for(const [action] of KEY_ACTIONS)if(typeof saved[action]==='string'&&saved[action])keymap[action]=saved[action]
}catch{}
try{
 const saved=JSON.parse(localStorage.getItem(AUDIO_KEY)||'{}')
 if(Number.isFinite(saved.volume))systemVolume=clamp(saved.volume,0,100)
}catch{}

function keyCode(action){return keymap[action]||DEFAULT_KEYMAP[action]}
function keyIs(e,action){return e.code===keyCode(action)}
function isDown(action){
 const code=keyCode(action)
 if(keys.has(code))return true
 if(action==='run'&&code==='ShiftLeft'&&keys.has('ShiftRight'))return true
 if(action==='crouch'&&code==='ControlLeft'&&keys.has('ControlRight'))return true
 return false
}
const MOVE_ACTIONS=['forward','back','left','right','jump','crouch','run']
function isMoveCode(code){
 return MOVE_ACTIONS.some(a=>code===keyCode(a))||code==='ShiftRight'||code==='ControlRight'
}
function keyLabel(code){
 if(!code)return '未绑定'
 if(/^Key[A-Z]$/.test(code))return code.slice(3)
 if(/^Digit[0-9]$/.test(code))return code.slice(5)
 if(/^Numpad/.test(code))return '小键盘 '+code.slice(6)
 if(/^F\d{1,2}$/.test(code))return code
 return ({
  Space:'空格',Escape:'Esc',Enter:'Enter',Tab:'Tab',Backspace:'Backspace',Delete:'Delete',
  ShiftLeft:'左 Shift',ShiftRight:'右 Shift',ControlLeft:'左 Ctrl',ControlRight:'右 Ctrl',
  AltLeft:'左 Alt',AltRight:'右 Alt',MetaLeft:'左 Win',MetaRight:'右 Win',
  ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',
  Backquote:'`',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',
  Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',CapsLock:'CapsLock',
  Insert:'Insert',Home:'Home',End:'End',PageUp:'Page Up',PageDown:'Page Down'
 }[code]||code)
}
function systemIsOpen(){return systemOpen}
function systemListening(){return !!listeningAction}
function saveKeymap(){try{localStorage.setItem(KEYMAP_KEY,JSON.stringify(keymap))}catch{}}
function saveAudioPrefs(){try{localStorage.setItem(AUDIO_KEY,JSON.stringify({volume:systemVolume}))}catch{}}
function applySystemVolume(){if(typeof mixBus!=='undefined'&&mixBus)mixBus.gain.value=.78*systemVolume/100}
function toggleToon(){
 setToon(!toonOn)
 toast(toonOn?'三渲二 · 形象工厂':'写实风格')
 if(typeof studioSync==='function'&&$('studio'))studioSync()
 syncSystem()
}
function openSystem(){
 if(systemOpen)return
 if(lockedLook)aiming(false)
 systemOpen=true
 $('systemPanel').hidden=false
 closeMenu()
 setStudio(false)
 $('systemButton').classList.add('on')
 $('systemButton').setAttribute('aria-expanded','true')
 syncSystem()
}
function closeSystem(){
 if(!systemOpen)return
 systemOpen=false
 listeningAction=null
 $('systemPanel').hidden=true
 $('systemButton').classList.remove('on')
 $('systemButton').setAttribute('aria-expanded','false')
 canvas.focus()
}
function toggleSystem(){systemOpen?closeSystem():openSystem()}
let fpsStart=0,fpsFrames=0
function sampleFps(stamp){
 if(!islandPrefs.showFps)return
 if(!fpsStart){fpsStart=stamp;return}
 fpsFrames++
 const seconds=stamp-fpsStart
 if(seconds<.5)return
 $('fpsMeter').textContent=Math.round(fpsFrames/seconds)+' FPS'
 fpsStart=stamp;fpsFrames=0
}
function resetFps(){
 fpsFrames=fpsStart=0
 $('fpsMeter').textContent='— FPS'
}
function syncSystem(){
 const panel=$('systemPanel')
 if(!panel)return
 const toonButtons=panel.querySelectorAll('#sysToon button')
 toonButtons.forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.toon==='1')===toonOn)))
 $('sysLineRow').hidden=!toonOn
 $('sysLine').value=studioLine
 $('sysLineValue').textContent=studioLine+'%'
 const quality=$('sysQuality')
 if(quality){
  quality.selectedIndex=level
  quality.disabled=!!record
 }
 const fps=$('sysFps'),enabled=!!islandPrefs.showFps
 fps.setAttribute('aria-pressed',String(enabled))
 fps.textContent=enabled?'开启':'关闭'
 $('fpsMeter').hidden=!enabled
 const auto=$('sysAutoRes')
 if(auto){auto.setAttribute('aria-pressed',String(!!autoRes));auto.textContent=autoRes?'开启':'关闭'}
 const full=$('sysFullscreen')
 if(full){const on=!!document.fullscreenElement;full.setAttribute('aria-pressed',String(on));full.textContent=on?'退出全屏':'切换全屏'}
 const sound=$('sysSound')
 if(sound){sound.setAttribute('aria-pressed',String(!!audioOn));sound.textContent=audioOn?'开启':'关闭'}
 const melody=$('sysMelody')
 if(melody){melody.setAttribute('aria-pressed',String(!!backgroundMusic));melody.textContent=backgroundMusic?'开启':'关闭'}
 const volume=$('sysVolume'),out=$('sysVolumeOut')
 if(volume){volume.value=systemVolume;if(out)out.textContent=Math.round(systemVolume)+'%'}
}
function renderKeyList(){
 const list=$('keyList')
 if(!list)return
 list.replaceChildren()
 for(const [action,label] of KEY_ACTIONS){
  const row=document.createElement('div');row.className='keyRow'
  const name=document.createElement('span');name.textContent=label
  const button=document.createElement('button');button.type='button';button.dataset.keyAction=action
  button.textContent=listeningAction===action?'按下新按键…':keyLabel(keyCode(action))
  button.classList.toggle('listening',listeningAction===action)
  button.setAttribute('aria-label',label+'：'+keyLabel(keyCode(action)))
  button.onclick=()=>{
   listeningAction=action
   renderKeyList()
  }
  row.append(name,button);list.append(row)
 }
 if(typeof syncClimateToggle==='function')syncClimateToggle()
}
function bindKeyAction(action,code){
 if(code==='Backspace'||code==='Delete'){keymap[action]=DEFAULT_KEYMAP[action]}
 else{
  const previous=keyCode(action)
  for(const [other] of KEY_ACTIONS){
   if(other!==action&&keyCode(other)===code)keymap[other]=previous
  }
  keymap[action]=code
 }
 saveKeymap();renderKeyList()
}
function switchSystemTab(name){
 const panel=$('systemPanel')
 if(!panel)return
 panel.querySelectorAll('[data-system-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.systemTab===name)))
 panel.querySelectorAll('[data-system-panel]').forEach(section=>section.hidden=section.dataset.systemPanel!==name)
 panel.querySelector('.systemBody').scrollTop=0
}
function setupSystem(){
 const panel=$('systemPanel')
 if(!panel)return
 $('sysLine').oninput=e=>{
  studioLine=e.target.valueAsNumber
  $('sysLineValue').textContent=studioLine+'%'
  rememberIsland('studioLine',studioLine)
 }
 const button=$('systemButton')
 if(button)button.onclick=toggleSystem
 $('systemClose')?.addEventListener('click',closeSystem)
 panel.querySelectorAll('[data-system-tab]').forEach(b=>b.addEventListener('click',()=>switchSystemTab(b.dataset.systemTab)))
 panel.querySelectorAll('#sysToon button').forEach(b=>b.addEventListener('click',()=>{
  setToon(b.dataset.toon==='1')
  toast(toonOn?'三渲二 · 形象工厂':'写实风格')
  if(typeof studioSync==='function'&&$('studio'))studioSync()
  syncSystem()
 }))
 $('sysQuality')?.addEventListener('change',e=>{
  setQuality(e.target.selectedIndex)
  if(typeof studioSync==='function'&&$('studio'))studioSync()
  syncSystem()
 })
 document.addEventListener('visibilitychange',resetFps)
 $('sysFps').onclick=()=>{
  rememberIsland('showFps',!islandPrefs.showFps)
  resetFps()
  syncSystem()
 }
 $('sysAutoRes')?.addEventListener('click',()=>{
  autoRes=!autoRes;resScale=1;resize()
  if(typeof studioSync==='function'&&$('studio'))studioSync()
  syncSystem()
 })
 $('sysFullscreen')?.addEventListener('click',async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen()
   else await document.documentElement.requestFullscreen()
  }catch{toast('当前浏览器不支持全屏')}
  syncSystem()
 })
 $('sysResetView')?.addEventListener('click',()=>{pristine=true;reset();toast('已恢复默认视角')})
 $('sysSound')?.addEventListener('click',()=>{music();syncSystem()})
 $('sysMelody')?.addEventListener('click',()=>{
  backgroundMusic=!backgroundMusic
  if(typeof studioSync==='function'&&$('studio'))studioSync()
  syncSystem()
 })
 const volume=$('sysVolume'),out=$('sysVolumeOut')
 volume?.addEventListener('input',()=>{
  systemVolume=clamp(+volume.value,0,100)
  if(out)out.textContent=Math.round(systemVolume)+'%'
  applySystemVolume();saveAudioPrefs()
 })
 $('keyReset')?.addEventListener('click',()=>{
  keymap={...DEFAULT_KEYMAP};listeningAction=null;saveKeymap();renderKeyList()
  toast('已恢复默认按键')
 })
 panel.querySelectorAll('.helpChapters button').forEach((b,i,all)=>{
  b.addEventListener('click',()=>{
   all.forEach((other,j)=>other.setAttribute('aria-pressed',String(i===j)))
   panel.querySelectorAll('.helpBody>section').forEach((section,j)=>{section.hidden=i!==j})
   panel.querySelector('.systemBody').scrollTop=0
  })
 })
 // 日记 / 背包 / 成就按钮：通知外层窗口打开对应面板。
 for(const [id,key] of [['bookCalendar','calendar'],['bookBackpack','backpack'],['bookBadges','badges']]){
  $(id)?.addEventListener('click',()=>{
   if(lockedLook)aiming(false)
   hostActivity(key)
  })
 }
 addEventListener('island-book-checkin',e=>{
  const on=!!e.detail
  const diary=$('bookCalendar')
  if(!diary)return
  diary.classList.toggle('has-checkin',on)
  diary.title=on?'日记 · 今日待打卡':'日记'
  diary.setAttribute('aria-label',on?'日记（今日待打卡）':'日记')
 })
 document.addEventListener('fullscreenchange',syncSystem)
 document.addEventListener('pointerdown',e=>{
  if(systemOpen&&!e.target.closest('#systemPanel,#systemButton'))closeSystem()
 })
 addEventListener('keydown',e=>{
  if(listeningAction){
   e.preventDefault();e.stopImmediatePropagation()
   if(e.repeat)return
   const action=listeningAction
   listeningAction=null
   if(e.code==='Escape'){renderKeyList();return}
   bindKeyAction(action,e.code)
   return
  }
  if(!systemOpen)return
  if(e.code==='Escape'||e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeSystem()}
 },true)
 addEventListener('keydown',e=>{
  if(systemOpen||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,select,textarea'))return
  for(const [action,id] of [['diary','bookCalendar'],['backpack','bookBackpack'],['badges','bookBadges']]){
   if(keyIs(e,action)){e.preventDefault();$(id)?.click();return}
  }
 })
 renderKeyList()
 syncSystem()
}
