// Same-origin scene API. Only the outer window has access to desktop IPC.
if(!await rig.frames.ready)throw Error('Miya 的站姿或待机片段不可用');
let previewRevision=0,trial=null,fittingWait=null;
function clearTrial(){
  if(miya.fitting)miya.fitting.frames=rig.frames;
  if(trial){
    trial.frames.dispose();trial.look.release();trial=null;
  }
}
// Start the try-on camera once Miya is at the armoire. The view saved by the
// summoning side is restored when she was not being followed before.
function beginFitting(keepMiya,view){
  const returnToView=!miya.active&&!keepMiya;
  watchResident(true);
  if(!miya.active)return false;
  if(!keepMiya&&view)oldCamera=view;
  miya.angle=wardrobeFit.angle;miya.turnTo=null;miya.steerUntil=performance.now()+1200;miya.pitch=.2;
  closeMenu();
  document.body.classList.add('is-fitting');
  keys.clear();
  const wait=fittingWait;
  fittingWait=null;
  miya.fitting={returnToView,frames:rig.frames,dir:wait?.dir||0,moving:!!wait?.moving,phase:0};
  if(wait?.outfit)void window.island.preview(wait.outfit);
  return true;
}
window.island={
  get character3d(){return {billboard:rig.figure.visible,visible:rig.actor3d.active,action:rig.actor3d.action,outfit:rig.actor3d.outfit,angle:miya.fitting?.angle}},
  get replyAnchor(){
    // 跟拍时镜头就是以 Miya 为中心。自由行走时按玩家和她的实际距离判断。
    if(!walking || !rig.base.visible || (!rig.figure.visible&&!rig.actor3d.active))return null;
    if(!miya.active && Math.hypot(eyes.x-resident.x,standing+lift-resident.y,eyes.z-resident.z)>5)return null;
    const head=rig.sockets.head.clone();
    head.y+=.21;
    head.project(camera);
    if(head.z< -1 || head.z>1 || abs(head.x)>1 || abs(head.y)>1)return null;
    const rect=canvas.getBoundingClientRect();
    return {x:rect.left+rect.width*(1+head.x)/2,y:rect.top+rect.height*(1-head.y)/2};
  },
  walkTo(index){return miya.active&&visitStop(index)},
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
  get context(){return [names[miya.active?islandLocation(resident.x,resident.z,resident.y):place],choices[0][season],choices[1][weather],choices[2][phase]].join(' · ')},
  get outfit(){return rig.look.id},
  get status(){return {
    position:walking?{x:eyes.x,y:standing,z:eyes.z}:null,
    following:miya.fitting?!miya.fitting.returnToView:miya.active,mode:miya.mode,action:rig.action,direction:rig.direction,
    show:rig.show,frame:rig.frames.sample,fitting:miya.fitting&&rig.actor3d.active?[miya.fitting.dir,Math.floor(miya.fitting.phase*32)]:miya.fitting?.frames.sample,season,weather,phase,decor:U.scheme.value,toon:toonOn}},
  focus(){canvas.focus()},
  closeActivity(){
    if(placing)cancelPlacement();
    echoGame.stop();closeMenu();keys.clear();
    if(lockedLook)aiming(false);
  },
  goToPlayer(){visitPlayer()},
  toggleFollow(){
    if(placing)cancelPlacement();
    if(miya.fitting||busyView()||meal||route||record)return false;
    echoGame.stop();
    if(miya.active)leaveResident();else watchResident();
    return true;
  },
  // The header switch: camera follows Miya, Miya follows the explorer, or part.
  followMode(mode){
    if(placing)cancelPlacement();
    if(miya.fitting||busyView()||meal||route||record)return false;
    echoGame.stop();
    if(mode==='companion')callMiya();
    else if(mode==='leave'){
      if(miya.mode==='follow')endTrip();
      if(miya.active)leaveResident();
      else {closeMenu();keys.clear();}
    }else if(!miya.active)watchResident();
    parent.dispatchEvent(new Event('island-follow'));
    return true;
  },
  musicPlaying(active){parlor.playing=active;if(active)memory('一起听歌')},
  dance(){
    if(miya.fitting||route||record||meal||busyView())return false
    return summonToPlayerDance()
  },
  // The fitting room only borrows the figure material. The equipped costume,
  // desktop and game position remain intact until a switch is acknowledged.
  async preview(outfit){
    const ticket=++previewRevision;
    clearTrial();
    if(!outfit||(!outfit.unlocked&&!outfit.equipped)){
      await rig.actor3d.select(rig.look)
      return false
    }
    if(!miya.fitting){fittingWait={...(fittingWait||{}),outfit};return true}
    const fitted=await rig.actor3d.select(outfit)
    if(ticket!==previewRevision||!miya.fitting)return false
    if(fitted)return true
    if(outfit.id===rig.look.id){miya.fitting.frames=rig.frames;return true;}
    const look=await loadCostume(outfit);
    if(ticket!==previewRevision){look.release();return false;}
    const frames=localMiyaFrames(look);
    const ready=await frames.ready;
    if(ticket!==previewRevision||!ready||!miya.fitting){
      frames.dispose();look.release();return false;
    }
    trial={frames,look};
    miya.fitting.frames=frames;
    return true;
  },
  fitting(open){
    if(open)echoGame.stop();
    previewRevision++;
    clearTrial();
    if(!open){
      fittingWait=null;
      void rig.actor3d.select(rig.look);
      if(!miya.fitting)return;
      document.body.classList.remove('is-fitting');
      camera.clearViewOffset();
      const {returnToView}=miya.fitting;
      miya.fitting=null;
      if(returnToView)leaveResident();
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
    else if(fittingWait)Object.assign(fittingWait,{dir,moving});
  },

  perform(id){
    const key=rig.look.clips.get(id);
    if(!key||!rig.look.acts[key])return false;
    watchResident();
    if(!miya.active)return false;
    choosePerformance(key);
    return true;
  },
  async wear(outfit,confirm){
    if(!outfit?.ready||(!outfit.unlocked&&!outfit.equipped))return false;
    let ok=false,next;
    try{
      next=await loadCostume(outfit);
      if(!validGait(next))throw Error('步态数据不完整');
      ok=await rig.wear(next,confirm);
      if(ok){closeMenu();miya.category=0;miya.greet='wave';}
      return ok;
    }finally{
      if(!ok){
        next?.release();
        previewRevision++;
        clearTrial();
        await rig.actor3d.select(rig.look);
      }
    }
  },
};
addEventListener('pagehide',()=>{clearTrial();rig.look.release();rig.frames.dispose();});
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

