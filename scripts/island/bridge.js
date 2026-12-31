// Same-origin scene API. Only the outer window has access to desktop IPC.
let previewRevision=0
function beginFitting(){
  leaveStation()
  watchResident()
  endTrip()
  cancelJump()
  miya.angle=wardrobeFit.angle;miya.turnTo=null;miya.steerUntil=performance.now()+1200;miya.pitch=.2
  closeMenu();aiming(false);keys.clear()
  document.body.classList.add('is-fitting')
  miya.fitting={dir:0,moving:false,phase:0}
  return true
}
window.island={
  get settled(){return miya.station?.progress===1},
  get station(){return miya.station?.id||null},
  setMood(value){if(Number.isFinite(value))routine.mood=value},
  get daily(){return {active:routine.active,enabled:routine.enabled,task:routine.task,behavior:routine.behavior,mood:routine.mood}},
  react(kind,length){rig.actor3d.react(kind,length)},
  get expression(){return rig.actor3d.expression},
  get character3d(){return {shading:rig.actor3d.shading,visible:rig.actor3d.active,action:rig.actor3d.action,outfit:rig.actor3d.outfit,angle:miya.fitting?.angle}},
  get replyAnchor(){
    // 跟拍时镜头就是以 Miya 为中心。自由行走时按玩家和她的实际距离判断。
    if(!walking || !rig.base.visible || !rig.actor3d.active)return null;
    if(!miya.active && Math.hypot(eyes.x-resident.x,standing+lift-resident.y,eyes.z-resident.z)>5)return null;
    const head=rig.sockets.head.clone();
    head.y+=.21;
    head.project(camera);
    if(head.z< -1 || head.z>1 || abs(head.x)>1 || abs(head.y)>1)return null;
    const rect=canvas.getBoundingClientRect();
    return {x:rect.left+rect.width*(1+head.x)/2,y:rect.top+rect.height*(1-head.y)/2};
  },
  walkTo(index){cancelRoutine();return miya.active&&visitStop(index)},
  // 外层窗口（成长页）在焦点离开小岛时要按同一套按键开关面板。
  keyCode(action){return keyCode(action)},
  beginPlacement, isPlaced, removePlacement, studyWallpaper,
  // 输入框开没开：外面告诉场景，场景才知道该不该收掉它。
  setChatShown(open){chatShown=!!open},
  // 摆好的物件在屏幕上的位置：外面点得到才算真的摆好了。
  placedScreen(src){
    const o=placedItems.get(src)
    if(!o)return null
    const v=o.move.getWorldPosition(new T.Vector3())
    v.y+=.3
    v.project(camera)
    if(v.z< -1||v.z>1||abs(v.x)>1||abs(v.y)>1)return null
    const rect=canvas.getBoundingClientRect()
    return {x:rect.left+rect.width*(1+v.x)/2,y:rect.top+rect.height*(1-v.y)/2}
  },
  async openDecor(index){
    const pane=$('decor');
    if(!pane)return;
    // 从岛上别处过来时先进木屋：装饰是木屋里的东西，站在海边看不见。
    if(place<2||place>5)switchPlace(2);
    if(!pane.classList.contains('shown'))$('decorButton').click();
    await refreshDecorRules();
    // 等级不足的风格不能直接打开，退回已解锁的第一套并说明原因。
    if(!decorAllowed(index)){
      toast('达到 Lv.'+(decorRuleOf(index)?.unlockLevel??0)+' 后解锁这套木屋装饰');
      index=decorFallback();
    }
    const suite=pane.querySelector(`[data-suite="${index}"]`);
    if(suite){suite.scrollIntoView({block:'nearest'});suite.focus();}
  },
  get furnishings(){
    return {
      screen:studyScreen.visible?studyScreen.userData.src:null,
      objects:[...placedItems.values()].filter(o=>o.ready).length,
      walls:framesOnWall.filter(f=>f.mesh.visible).length
    }
  },
  get context(){return [names[miya.active?islandLocation(resident.x,resident.z,resident.y):place],choices[0][season],choices[1][weather],choices[2][lightSlot]].join(' · ')},
  editMode(group){
    const actor=rig.actor3d
    if(group==='face')actor.studio.editor.open()
    else {actor.studio.editor.leave();actor.frameEditor('body')}
  },
  snapshot(){return rig.actor3d.studio.exportAppearance()},
  async finishEdit(){await rig.actor3d.studio.ready();return this.snapshot()},
  get outfit(){return rig.look.id},
  get status(){return {
    position:walking?{x:eyes.x,y:standing,z:eyes.z}:null,
    following:miya.active,mode:miya.mode,action:rig.actor3d.action,fitting:miya.fitting?[miya.fitting.dir,Math.floor(miya.fitting.phase*32)]:null,season,weather,phase,lightSlot,decor:U.scheme.value,toon:toonOn}},
  focus(){canvas.focus()},
  closeActivity(){
    if(placing)cancelPlacement();
    echoGame.stop();closeMenu();keys.clear();
    if(lockedLook)aiming(false);
  },
  goToPlayer(){visitPlayer()},
  resetCamera(){
    if(miya.fitting||busyView()||meal||route||record||placing)return false
    leaveStation();watchResident();resetMiyaCamera();canvas.focus();return true
  },
  musicPlaying(active){parlor.playing=active;if(active)memory('一起听歌')},
  async preview(outfit){
    const ticket=++previewRevision
    if(!miya.fitting)return false
    const allowed=outfit?.runtime3d&&(outfit.unlocked||outfit.equipped)
    const ok=await rig.actor3d.select(allowed?outfit:rig.look,true)
    return !!(allowed&&ok&&ticket===previewRevision&&miya.fitting)
  },
  fitting(open){
    if(open){
      echoGame.stop()
      if(!rig.actor3d.studio)return false
      rig.actor3d.studio.editor.beginSession()
    }
    previewRevision++;

    if(!open){

      if(!miya.fitting)return;
      rig.actor3d.studio.editor.leave()
      void rig.actor3d.select(rig.look,true);
      document.body.classList.remove('is-fitting');
      camera.clearViewOffset();

      miya.fitting=null;
      resetMiyaCamera();
      return;
    }
    if(busyView()||meal||route||record)return false;
    if(miya.fitting)return true;
    if(hypot(resident.x-wardrobeFit.x,resident.z-wardrobeFit.z)>1.2){
      summonToWardrobe();
      return true;
    }
    return beginFitting();
  },
  pose(dir,moving,angle=dir*45){
    if(miya.fitting)Object.assign(miya.fitting,{dir,moving,angle});
  },
  async wear(outfit,confirm){
    if(!outfit?.runtime3d||(!outfit.unlocked&&!outfit.equipped))return false
    const ticket=++previewRevision
    let ok=false
    try{return ok=await rig.wear(outfit,confirm)}
    finally{if(!ok&&ticket===previewRevision)await rig.actor3d.select(rig.look,true)}
  },
}
canvas.addEventListener('pointerdown',e=>{
  // A click outside the closet dismisses it without also sending Miya there.
  if(miya.fitting)e.stopImmediatePropagation();
  parent.dispatchEvent(new Event('island-focus'));
},true);
restoreFurnishings()
let lastSummit=false
function rememberVisit(){
 memory('岛上 · '+choices[0][season])
 if(place===6&&phase===3&&U.seaGlow.value)memory('看见蓝眼泪')
 if(place===9&&phase===2)memory('看山顶日落')
 if(place===10&&weather===2)memory('雨中采摘之旅')
 if(place===11&&season===0)memory('春日赏花')
 if(place===5&&season===3&&meal?.phase==='served')memory('冬日热汤')
 const summit=place===9||miya.active&&resident.y>7.7&&resident.z< -7.29
 if(summit&&!lastSummit)memory('登上望海山顶')
 lastSummit=summit
}
rememberVisit()
setInterval(rememberVisit,5000)
parent.dispatchEvent(new Event('island-ready'));
canvas.focus();
// Chromium may require a user gesture on first entry. In that case the
// first scene click captures the pointer without interacting or walking.
function beginExploration(){
 if(!document.hasFocus()||!miya.active||open||systemIsOpen()||chatShown||actionMode()||$('studio').classList.contains('active'))return
 if(navigator.userActivation?.isActive){startLook();return}
 // No activation yet. Follow motion only over the canvas until the first
 // click or movement key grants a real pointer lock. Esc always opts out.
 entryLook=true
 canvas.style.cursor='none'
 toast('点击场景锁定视角 · '+keyLabel(keyCode('chat'))+' 聊天 · Esc 解锁鼠标')
}
if(document.hasFocus())beginExploration()
else window.addEventListener('focus',beginExploration,{once:true})
