// Desktop and island share the outfit id. Prepare the new frames before asking
// the desktop renderer to switch. A failed acknowledgement leaves the island intact.
export function setupIsland({closeSheet,showToast,recent}) {
  const $=id=>document.getElementById(id);
  const frame=$('island'), closet=$('closet'), submit=$('wear');
  const scene=()=>frame.contentWindow?.island;
  let catalog=[], selected='', pending=false;
  const focus=()=>scene()?.focus();
  const follow=$('mEnter'), followMenu=$('follow-menu'), followLabel=$('mEnter-label');
  /** 现在处在哪种跟拍方式：跟拍（镜头跟着 Miya）、跟着我、离开。 */
  function followMode(){
    const status=scene()?.status;
    if(!status)return '';
    if(status.following)return 'camera';
    return status.mode==='follow'?'companion':'leave';
  }
  function closeFollowMenu(){
    followMenu.hidden=true;
    follow.setAttribute('aria-expanded','false');
  }
  function updateCamera(){
    closeFollowMenu();
    const mode=followMode();
    follow.dataset.mode=mode;
    followLabel.textContent=mode==='companion'?'跟着我':'跟拍';
    follow.title=mode==='camera'?'跟拍中：再选一次可以换方式 (M)':mode==='companion'?'Miya 正跟着你 (M)':'进入跟拍，控制 Miya (M)';
    for(const option of followMenu.querySelectorAll('[data-follow]')){
      option.setAttribute('aria-checked',String(option.dataset.follow===mode));
    }
  }
  window.addEventListener('island-camera',updateCamera);
  window.addEventListener('island-follow',updateCamera);
  follow.onclick=()=>{
    if(followMenu.hidden){
      updateCamera();
      followMenu.hidden=false;
      follow.setAttribute('aria-expanded','true');
      followMenu.querySelector('[aria-checked="true"]')?.focus();
    }else closeFollowMenu();
  };
  followMenu.onclick=e=>{
    const option=e.target.closest('[data-follow]');
    if(!option)return;
    closeFollowMenu();
    closeCloset();
    closeSheet();
    if(!scene()?.followMode(option.dataset.follow))showToast('请先结束当前活动或拍摄',false);
    focus();
  };
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#follow-switch'))closeFollowMenu();
  });
  const poses=['正面','右前','右侧','右后','背面','左后','左侧','左前'];
  let direction=0, moving=false, ticket=0, previewing='';
  function pose(){
    $('fit-facing').textContent=poses[direction];
    $('fit-walk').textContent=moving?'看站姿':'看走姿';
    $('fit-walk').setAttribute('aria-pressed',String(moving));
    scene()?.pose(direction,moving);
  }
  $('fit-prev').onclick=()=>{direction=(direction+7)%8;pose();};
  $('fit-next').onclick=()=>{direction=(direction+1)%8;pose();};
  $('fit-walk').onclick=()=>{moving=!moving;pose();};
  async function preview(item){
    if(closet.hidden||previewing===item.id)return;
    previewing=item.id;
    const current=++ticket;
    const allowed=item.ready&&(item.unlocked||item.equipped);
    $('fit-controls').hidden=!allowed;
    $('fit-info').textContent=!allowed?'当前装扮':item.id===scene().outfit?'当前装扮':'正在试穿…';
    try{
      const ok=await scene().preview(allowed?item:null);
      if(ticket!==current||!allowed)return;
      if(!ok)throw Error('无法试穿');
      $('fit-info').textContent=item.id===scene().outfit?'当前装扮':'试穿中 · 尚未保存';
      pose();
    }catch(e){
      if(ticket===current){$('fit-info').textContent='预览失败';submit.disabled=true;}
    }
  }

  function closeCloset(){
    if(closet.hidden)return;
    ticket++;previewing='';
    scene()?.fitting(false);
    closet.hidden=true;
    updateCamera();
    focus();
  }
  function select(id){
    selected=id;
    const item=catalog.find(o=>o.id===id);
    if(!item)return;
    for(const card of $('closet-rail').children)card.setAttribute('aria-pressed',String(card.dataset.id===id));
    void preview(item);
    $('fit-name').textContent=item.name;
    const count=item.clips?.filter(c=>!c.id.startsWith('move-')&&c.id!=='idle-1').length||0;
    $('fit-detail').textContent=item.ready?'八向步行  ·  '+count+' 个动作':'请在素材工具中处理并部署小岛步态';
    const active=id===scene()?.outfit && item.equipped;
    submit.disabled=pending||active||!item.unlocked||!item.ready;
    submit.textContent=pending?'正在换装…':!item.unlocked?'Lv.'+item.unlockLevel+' 解锁':!item.ready?'等待步态包':active?'已穿上':'穿上并同步到桌面';
  }
  function render(){
    $('fit-count').textContent=catalog.length+' 套';
    const cards=catalog.map(o=>{
      const card=document.createElement('button');
      card.dataset.id=o.id;
      card.title=o.name;
      const img=document.createElement('img');
      img.src=o.portrait;img.alt=o.name;
      const chip=document.createElement('span');
      chip.textContent=o.id===scene()?.outfit?'岛上穿着':!o.unlocked?'Lv.'+o.unlockLevel:!o.ready?'待处理':'';
      const title=document.createElement('b');
      title.textContent=o.name;
      card.append(img,chip,title);
      card.onclick=()=>{if(!pending)select(o.id);};
      return card;
    });
    $('closet-rail').replaceChildren(...cards);
    select(catalog.some(o=>o.id===selected)?selected:scene()?.outfit);
  }
  async function equip(id, external=false){
    if(pending||!scene())return {ok:false,error:'正在准备服装，请稍后再试'};
    pending=true;
    try{
      catalog=await window.pet.islandWardrobe();
      const o=catalog.find(o=>o.id===id);
      if(!o?.ready)throw Error('这套服装还没有步态包');
      if(!o.unlocked&&!o.equipped)throw Error('需要达到 Lv.'+o.unlockLevel);
      select(id);
      const ok=await scene().wear(o,async()=>{
        if(external||o.equipped)return true;
        const reply=await window.pet.switchOutfit(id);
        if(!reply?.ok||reply.outfitId!==id)throw Error(reply?.error||'桌宠换装未完成');
        return true;
      });
      if(!ok)throw Error('服装素材加载失败，已保留当前装扮');
      catalog.forEach(item=>item.equipped=item.id===id);
      return {ok:true};
    }catch(e){return {ok:false,error:e.message};}
    finally{pending=false;render();}
  }
  submit.onclick=async()=>{
    const result=await equip(selected);
    if(!result.ok)showToast(result.error,false);
    else {closeCloset();showToast('换好了，桌面也同步了');}
  };
  async function openCloset(outfitId){
    if(!closet.hidden){
      if(!outfitId){closeCloset();return;}
      if(catalog.some(o=>o.id===outfitId)){select(outfitId);$('closet-rail').querySelector(`[data-id="${outfitId}"]`)?.focus();return;}
      closeCloset();
    }
    hideChat();closeSheet();
    if(!scene().fitting(true)){showToast('请先结束当前活动或拍摄',false);return;}
    direction=0; moving=false; pose();
    closet.hidden=false;
    updateCamera();
    selected=outfitId||scene().outfit;
    render();
    $('closet-close').focus();
    document.querySelector('.miya-toast')?.remove();
    try{
      catalog=await window.pet.islandWardrobe();
      if(!closet.hidden){
        if(outfitId&&catalog.some(o=>o.id===outfitId))selected=outfitId;
        render();
        if(outfitId)$('closet-rail').querySelector(`[data-id="${outfitId}"]`)?.focus();
      }
    }catch{showToast('暂时无法刷新衣橱，请稍后再试',false);}
  };
  $('closet-close').onclick=closeCloset;
  let inputOpen=false;
  function hideChat(){
    if(inputOpen)void window.pet.closePanel();
    inputOpen=false;
  }
  window.addEventListener('island-camera',hideChat);
  window.addEventListener('island-chat',()=>{
    if(inputOpen)return hideChat();
    void window.pet.openPanel();
  });
  window.pet.onIslandInputOpen(()=>{
    if(!$('sheet').hidden)closeSheet();
    inputOpen=true;
  });
  window.pet.onIslandInputClosed(()=>{
    inputOpen=false;
    focus();
  });

  const bubble=$('island-bubble'), reply=$('island-reply');
  let latest=0, animation, expiry;
  function positionBubble(){
    const anchor=scene()?.replyAnchor;
    const overhead=anchor && anchor.y>58;
    bubble.dataset.position=overhead?'head':'corner';
    if(overhead){
      const half=bubble.offsetWidth/2;
      const x=Math.max(half+12,Math.min(frame.clientWidth-half-12,anchor.x));
      bubble.style.left=x+'px';
      bubble.style.top=(anchor.y-12)+'px';
      bubble.style.setProperty('--tip',(anchor.x-x)+'px');
      reply.style.maxHeight=Math.max(22,anchor.y-46)+'px';
    }else{
      bubble.style.left=bubble.style.top=reply.style.maxHeight='';
    }
    animation=requestAnimationFrame(positionBubble);
  }
  function showReply(text,kind){
    clearTimeout(expiry);
    cancelAnimationFrame(animation);
    bubble.dataset.kind=kind;
    reply.textContent=text;
    bubble.hidden=false;
    reply.scrollTop=0;
    positionBubble();
    if(kind!=='pending')expiry=setTimeout(()=>{
      cancelAnimationFrame(animation);
      bubble.hidden=true;
    },Math.min(60000,Math.max(6500,text.length*300)));
  }
  window.pet.onIslandSubmit(async (id,stop)=>{
    latest=id;
    showReply('Miya 正在想…','pending');
    try{
      const walking=stop>=0 && scene().walkTo(stop);
      const context=walking?null:scene().context+' · 今天的记录 '+recent();
      const result=await window.pet.islandChat(id,context);
      if(latest===id)showReply(result.message,result.ok?'reply':'error');
    }catch{
      if(latest===id)showReply('消息发送失败，请稍后重试','error');
    }
  });
  for(const id of ['minimize','maximize'])$(id).onclick=()=>window.pet.islandWindow(id);
  window.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(!followMenu.hidden)closeFollowMenu();
    if(!closet.hidden)closeCloset();
  });
  window.addEventListener('island-focus',()=>{
    closeFollowMenu();
    if(!closet.hidden)closeCloset();
    if(!$('sheet').hidden)closeSheet();
  });
  window.addEventListener('island-ready',()=>{
    $('landing').hidden=true;
    follow.disabled=false;
    updateCamera();
    void window.pet.islandWindow('ready');
    void window.pet.growthVisitHouse();
    frame.contentWindow.addEventListener('keydown',e=>{
      if(!closet.hidden){
        e.stopImmediatePropagation();
        if(e.key==='Escape')closeCloset();
      }
    },true);
  });
  window.pet.onSettingsChanged(async settings=>{
    const id=settings?.outfitId;
    if(!id||!scene()||pending||scene().outfit===id)return;
    const result=await equip(id,true);
    if(!result.ok)showToast(result.error,false);
  });
  async function boot(){
    catalog=await window.pet.islandWardrobe();
    const current=catalog.find(o=>o.equipped);
    window.islandStart=current?.ready?current:catalog.find(o=>o.ready&&o.unlocked);
    if(!window.islandStart)throw Error('还没有可上岛的服装，请先在 miya-assets 部署八向步态');
    if(current&&!current.ready)showToast('当前服装还没有步态，岛上暂用 '+window.islandStart.name);
    frame.src='/src/renderer/island/index.html';
  }
  boot().catch(e=>{$('landing').textContent=e.message;});
  return {scene,focus,openCloset,closeActivity:()=>{hideChat();scene()?.closeActivity()},perform:id=>scene()?.perform(id),equip,closeCloset};
}
