// Same-origin scene API. Only the outer window has access to desktop IPC.
if(!await rig.frames.ready)throw Error('Miya 的站姿或待机片段不可用');
let previewRevision=0,trial=null;
function clearTrial(){
  if(miya.fitting)miya.fitting.frames=rig.frames;
  if(trial){
    trial.frames.dispose();trial.look.release();trial=null;
  }
}
window.island={
  get outfit(){return rig.look.id},
  get status(){return {
    position:walking?{x:eyes.x,y:standing,z:eyes.z}:null,
    following:miya.fitting?!miya.fitting.returnToView:miya.active,mode:miya.mode,action:rig.action,direction:rig.direction,
    show:rig.show,frame:rig.frames.sample,fitting:miya.fitting?.frames.sample,season,weather,phase,decor:U.scheme.value}},
  focus(){canvas.focus()},
  closeActivity(){
    echoGame.stop();closeMenu();keys.clear();
    if(lockedLook)aiming(false);
  },
  toggleFollow(){
    if(miya.fitting||busyView()||meal||route||record)return false;
    echoGame.stop();
    if(miya.active)leaveResident();else watchResident();
    return true;
  },
  musicPlaying(active){parlor.playing=active},
  dance(){
    const choices=Array.from(rig.look.clips.keys()).filter(id=>id.startsWith('dance-'))
    if(!choices.length||miya.fitting||route||record||meal||busyView())return false
    return this.perform(pick(choices))
  },
  // The fitting room only borrows the figure material. The equipped costume,
  // desktop and game position remain intact until a switch is acknowledged.
  async preview(outfit){
    const ticket=++previewRevision;
    clearTrial();
    if(!outfit)return false;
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
      if(!miya.fitting)return;
      document.body.classList.remove('is-fitting');
      camera.clearViewOffset();
      const {returnToView}=miya.fitting;
      miya.fitting=null;
      if(returnToView)leaveResident();
      return;
    }
    if(busyView()||meal||route||record)return false;
    const returnToView=!miya.active;
    watchResident(true);
    if(!miya.active)return false;
    closeMenu();
    document.body.classList.add('is-fitting');
    keys.clear();
    miya.fitting={returnToView,frames:rig.frames,dir:0,moving:false,phase:0};
    return true;
  },
  pose(dir,moving){
    if(miya.fitting)Object.assign(miya.fitting,{dir,moving});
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
    const next=await loadCostume(outfit);
    let ok=false;
    try{
      if(!validGait(next))throw Error('步态数据不完整');
      ok=await rig.wear(next,confirm);
      if(ok){closeMenu();miya.category=0;miya.greet='wave';}
      return ok;
    }finally{ if(!ok)next.release(); }
  },
};
addEventListener('pagehide',()=>{clearTrial();rig.look.release();rig.frames.dispose();});
canvas.addEventListener('pointerdown',e=>{
  // A click outside the closet dismisses it without also sending Miya there.
  if(miya.fitting)e.stopImmediatePropagation();
  parent.dispatchEvent(new Event('island-focus'));
},true);
parent.dispatchEvent(new Event('island-ready'));
canvas.focus();

