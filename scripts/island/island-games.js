// Single HUD for the island activities. Buttons also work with touch and keyboard.
const activityIcons={
 backpack:'<path d="M4 19v-8a8 7 0 0 1 16 0v8q0 2-2 2H6q-2 0-2-2ZM9 4V3q0-2 3-2t3 2v1M8 21v-6q0-2 2-2h4q2 0 2 2v6M9 8h6m-5 8h4"/>',
 wardrobe:'<path d="M10 6a2.6 2.6 0 1 1 4 2l-2 1.5V11L2 17q-1 2 2 2h16q3 0 2-2l-10-6"/>',
 echo:'<path d="M2 10v4m5-8v12M12 3v18m5-15v12m5-8v4"/>',
 peak:'<path d="m2 19 8-14 5 8 3-5 5 11H2Zm4.5-8 3 1.5 2.5-2 2.5 2.5"/>',
 vinyl:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M6 12a6 6 0 0 1 6-6m6 6a6 6 0 0 1-6 6"/>',
 mail:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
 basket:'<path d="m3 10 2 10h14l2-10M2 10h20M7 10l4-7m6 7-4-7M9 14v2m6-2v2"/>',
 boat:'<path d="M12 2v12M12 3 4 12h8m3-7 5 7h-5M2 15h20l-4 5H6z"/>',
 fish:'<path d="M3 12Q10 2 17 11l4-4v10l-4-4Q10 22 3 12zM9 8q3 4 0 8M7 11h.1"/>',
 food:'<path d="M4 10h16v7q0 3-3 3H7q-3 0-3-3zM2 13h2m16 0h2M3 7h18M10 5q2-4 4 0"/>',
 pet:'<path d="M4 11V4l5 3h6l5-3v7q3 10-8 10T4 11ZM8 12v1m8-1v1m-5 3 1 1 1-1"/>',
 moon:'<path d="M16 3a8 8 0 0 0 5 12A9 9 0 1 1 16 3Zm-1 6h4m-2-2v4"/>',
 sprout:'<path d="M12 21v-7Q2 15 3 6q9 0 9 8m0-3Q12 3 21 3q0 9-9 8Z"/>',
 shell:'<path d="M12 3C6.5 3 3 8 3 13q0 2 2 2h14q2 0 2-2c0-5-3.5-10-9-10Zm0 0v12M7.5 5.5 9 15M16.5 5.5 15 15M4.5 9.5 6 15M19.5 9.5 18 15"/>'
}
const activityIcon=k=>'<svg viewBox="0 0 24 24">'+activityIcons[k]+'</svg>'
function memory(detail){parent.dispatchEvent(new CustomEvent('island-memory',{detail}))}
function islandPanel(){
 let panel=$('islePanel')
 if(panel.classList.contains('shown')){closeMenu();return}
 // 岛上生活要用鼠标点：先把界面和鼠标一起叫回来。
 cleanUI(false)
 setStudio(false);closeMenu()
 const groups=[
  ['自主生活',[['wander',miya.mode==='auto'?'停下':'散步','自由漫步'],['daily','现在开始','由 Miya 安排行程'],['automatic',routine.enabled?'闲置托管 · 开':'闲置托管 · 关','静置 60 秒后接管']]],
  ['田园生活',[['sprout','去菜园','采摘食材'],['fish','海钓','南湾码头'],['shell','去赶海','珊瑚浅海'],['food','厨房烹饪','自由下锅']]],
  ['出门探索',[['boat','驾驶小船','海上漫游'],['mail','南湾邮局','旅行地图'],['moon','蓝眼泪','切换到晴夜']]],
  ['小屋时光',[['wardrobe','形象工厂','捏脸 · 换装'],['sofa','沙发坐坐','客厅'],['tea','品茶','客厅'],['bed','躺下休息','卧室']]],
  ['休闲时光',[['vinyl','唱片机',parlor.playing?'正在播放':'去客厅'],['echo','听泉挑战','记住旋律'],['pet',catTrip.follow?'小猫回家':'呼唤小猫',catTrip.follow?'同行中':'一起散步']]]
 ]
 panel.innerHTML='<header>岛上生活<button aria-label="关闭">×</button></header>'+groups.map(([name,items])=>
   '<h4>'+name+'</h4><div class="playTiles">'+items.map(([k,title,sub])=>'<button data-play="'+k+'">'+activityIcon(({wander:'pet',daily:'pet',automatic:'moon',sofa:'pet',tea:'food',bed:'moon'})[k]||k)+'<b>'+title+'</b><small>'+sub+'</small></button>').join('')+'</div>').join('')
 panel.querySelector('header button').onclick=closeMenu
 let actions={
  wander:()=>{
   if(!miya.active||miya.station||miya.fitting)return toast('请先回到 Miya 身边')
   endTrip(miya.mode==='auto'?'stay':'auto');canvas.focus()
  },
  wardrobe:()=>hostActivity('wardrobe'),
  daily:()=>{if(!startRoutine())toast('请先回到 Miya 身边并结束当前互动')},
  automatic:()=>{routine.enabled=!routine.enabled;rememberIsland('autonomy',routine.enabled);toast(routine.enabled?'静置 60 秒后开始自主生活':'已关闭闲置托管')},
  ...Object.fromEntries(Object.keys(stations).map(id=>[id,()=>useStation(id)])),
  echo:echoGame.start,
  vinyl:()=>{visitPlayer();hostActivity('music')},mail:()=>{switchPlace(6);hostActivity('travel')},boat:boardSkiff,fish:startFishing,food:openKitchen,sprout:()=>{switchPlace(10);startLook()},shell:()=>{switchPlace(7);pitch=.48;pristine=false;aim();startLook()},pet:callCat,moon:()=>{
   memory('看见蓝眼泪')
   overrides.add('time');overrides.add('weather')
   lightSlot=5;phase=3;weather=0;autoDay=false;manualLight=null;U.seaGlow.value=1
   $('plankton').classList.add('on')
   switchPlace(6);eyes.set(3.24,0,17.657);standing=walkFloor(eyes.x,eyes.z);yaw=3.53;pitch=.323;pristine=false;aim();startLook()
   toast('走进浅水或点击海面，惊起蓝色微光')
 }}
 panel.querySelectorAll('[data-play]').forEach(b=>b.onclick=()=>{closeMenu();actions[b.dataset.play]()})
 open=$('isleButton');panel.classList.add('shown');panel.scrollTop=0;$('isleButton').setAttribute('aria-expanded','true')
}
function activityStart(){
 if(lockedLook)aiming(false)
 clearTimeout(timer);$('toast').style.display='none'
 pristine=false;autoSwim=null;swingSeat=false;orbiting=false;keys.clear();resetMotion();clearPointer();setStudio(false)
}
function releaseActivity(){
 castState=null;tackle.visible=false;releaseBoat();leaveKitchen()
 $('playHud').innerHTML=''
 document.body.classList.remove('doing','sailing','angling','preparing')
 keys.clear()
}
function leaveActivity(){
 if(meal){switchPlace(5);return}
 if(castState&&voyage.active){
  castState=null;tackle.visible=false
  camera.fov=camera.aspect<1?76:56;camera.updateProjectionMatrix()
  activityBar();return
 }
 dockWalk()
}
function activityBar(){
 let bar=$('playHud'),c=castState,atSea=voyage.active
 document.body.classList.toggle('doing',!!(c||atSea||meal))
 document.body.classList.toggle('sailing',atSea&&!c)
 document.body.classList.toggle('angling',!!c)
 document.body.classList.toggle('preparing',!!meal)
 let act=(key,title,primary=false)=>'<button id="'+key+'" class="'+(primary?'playMain':'')+'">'+title+'</button>'
 let progress=id=>'<div class="barRail"><i id="'+id+'"></i></div>'
 const bind=(key,fn)=>{let b=$(key);if(b)b.onclick=fn}
 if(c){
  let phase=c.phase,bite=phase==='bite',land=phase==='land',over=['early','miss','land'].includes(phase)
  let text={cast:'抛竿入水',wait:'静候鱼漂下沉…',bite:'咬钩了！快收线',miss:c.note||'鱼脱钩了',early:'收得太早了',reel:'正在收线',land:'钓到了'+catchNames[c.species]+'（'+sizeById(c.size).name+'）'}[phase]
  bar.innerHTML='<div class="noticeBar '+(bite?'bite':'')+'"><strong aria-live="polite">'+text+'</strong>'+(bite?progress('strikeMeter'):'')+
    '<div class="playBtns">'+act('quitPlay',atSea?'继续驾驶':'收竿')+(land?act('cookNow','去厨房'):'')+act('reel',over?'再钓一次':bite?'收线 · 空格':'提竿 · 空格',true)+'</div></div>'
  $('reel').disabled=phase==='cast'||phase==='reel'
  bind('reel',strike);bind('cookNow',openKitchen)
 }else if(atSea){
  bar.innerHTML='<div class="noticeBar"><strong id="voyageText"></strong><small class="keysHint">W 前进　S 倒船　A / D 转向　空格刹船　拖动环顾</small><div class="playBtns">'+act('quitPlay','返回码头')+act('straight','回正视角')+act('castAboard','停船海钓',true)+'</div></div><div class="rudder">'+['左','前','后','右'].map((k,i)=>'<button aria-label="'+k+'" data-helm="'+i+'">'+['←','↑','↓','→'][i]+'</button>').join('')+'</div>'
  bind('straight',()=>{voyage.yaw=voyage.tilt=0})
  bind('castAboard',startFishing)
  for(let b of bar.querySelectorAll('[data-helm]')){
    let n=+b.dataset.helm,f=n===0||n===3?'side':'lift'
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);voyage[f]=n<2?1:-1}
    b.onlostpointercapture=()=>voyage[f]=0
  }
 }else if(meal){
  const m=meal
  if(m.phase==='pick'){
   const top=bar.querySelector('.recipeCard')?.scrollTop||0
   bar.innerHTML=kitchenCard(act)
   bar.querySelector('.recipeCard').scrollTop=top
   for(const b of bar.querySelectorAll('[data-part]'))b.onclick=()=>togglePart(pantryParts.get(b.dataset.part))
   const fire=$('lightFire')
   if(fire)fire.disabled=m.parts.length<POT_MIN
   bind('lightFire',beginMeal);bind('goVeg',()=>switchPlace(10));bind('goFish',startFishing);bind('goReef',()=>switchPlace(7))
  }else if(m.phase==='boil'){
   bar.innerHTML='<div class="noticeBar"><strong aria-live="polite">炖煮中…</strong>'+progress('stewMeter')+'<div class="playBtns">'+act('quitPlay','取消 · 保留食材')+act('stirPot','搅拌加速 · '+m.turns+'/3',true)+'</div></div>'
   bind('stirPot',stir)
  }else{
   const d=m.dish
   bar.innerHTML='<div class="noticeBar"><strong aria-live="polite">'+d.name+' · '+DISH_KINDS[d.kind]+'</strong><small>用了 '+partsText(d.parts)+' · 心意 '+d.heart+' · 已收进背包</small><div class="playBtns">'+act('quitPlay','收锅')+act('openPack','去背包')+act('moreDish','再做一道',true)+'</div></div>'
   bind('openPack',()=>hostActivity('backpack'));bind('moreDish',openKitchen)
  }
 }else bar.replaceChildren()
 bind('quitPlay',leaveActivity)
 canvas.focus()
}
function updateShortcuts(){
 let mode=!walking||route||busyView()||meal||submerged||swingSeat?'':place===3?'backpack':place===4?'wardrobe':place===5?'food':place===6&&abs(eyes.x-jetX)<5.5&&eyes.z>10.1&&eyes.z<23.5&&standing>.19?'boat':place===2&&inside(eyes.x,eyes.z)===2?'vinyl':place===8&&hypot(eyes.x+2.14,eyes.z+13.55)<6.4&&eyes.x<2.15?'echo':''
 let bar=$('quickPlay')
 if(bar.dataset.mode===mode)return
 bar.dataset.mode=mode
 bar.innerHTML=mode==='boat'?'<button id="quickBoat">'+activityIcon('boat')+'登船</button><button id="quickFish">'+activityIcon('fish')+'海钓</button>':mode?'<button id="quickMeal">'+activityIcon('food')+'烹饪</button>':''
 if(mode==='boat'){$('quickBoat').onclick=boardSkiff;$('quickFish').onclick=startFishing}
 if(mode==='backpack'||mode==='wardrobe'){
  const name=mode==='backpack'?'背包':'衣橱'
  bar.innerHTML='<button id="quickGear">'+activityIcon(mode)+name+'</button>'
  $('quickGear').onclick=()=>hostActivity(mode)
 }
 if(mode==='echo'){
  bar.innerHTML='<button id="quickEcho">'+activityIcon('echo')+'听泉挑战</button>'
  $('quickEcho').onclick=echoGame.start
 }
 if(mode==='vinyl'){
  bar.innerHTML='<button id="quickRecord">'+activityIcon('vinyl')+'唱片机</button>'
  $('quickRecord').onclick=()=>{visitPlayer();hostActivity('music')}
 }
 if(mode==='boat'){
  bar.insertAdjacentHTML('beforeend','<button id="quickPost">'+activityIcon('mail')+'出行</button>')
  $('quickPost').onclick=()=>hostActivity('travel')
 }
 if(mode==='food')$('quickMeal').onclick=openKitchen
}
function setupGames(){
 $('hud').insertAdjacentHTML('beforeend','<aside class="menu" id="islePanel"></aside><div id="playHud"></div><div id="quickPlay"></div>')
 $('isleButton').onclick=islandPanel
 hit('鱼篓 · 去海钓',5.66,.85,19.9,.594,.649,.579,startFishing)
 $('plankton').onclick=()=>{$('plankton').classList.toggle('on',!!(U.seaGlow.value=1-U.seaGlow.value))}
 window.addEventListener('keydown',e=>{
  if(systemIsOpen()||e.ctrlKey||e.altKey||e.metaKey||route||record||e.repeat||e.target.matches('input,select'))return
  if(keyIs(e,'life')&&!busyView()&&!meal)islandPanel()
 })
}

