// Desktop and island share the outfit id. Prepare the new frames before asking
// the desktop renderer to switch. A failed acknowledgement leaves the island intact.
export function setupIsland({closeSheet,showToast,recent}) {
  const $=id=>document.getElementById(id);
  const frame=$('island'), closet=$('closet'), submit=$('wear');
  const scene=()=>frame.contentWindow?.island;
  let catalog=[], selected='', pending=false;
  const focus=()=>scene()?.focus();
  const follow=$('mEnter');
  function updateCamera(){
    const active=!!scene()?.status.following;
    follow.setAttribute('aria-pressed',String(active));
    follow.querySelector('span').textContent=active?'退出跟拍':'跟拍';
    follow.title=active?'回到原来的视角 (M)':'进入跟拍，控制 Miya (M)';
  }
  window.addEventListener('island-camera',updateCamera);
  follow.onclick=()=>{
    closeCloset();
    closeSheet();
    if(!scene()?.toggleFollow())showToast('请先结束当前活动或拍摄',false);
    focus();
  };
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
  async function openCloset(){
    if(!closet.hidden){closeCloset();return;}
    hideChat();closeSheet();
    if(!scene().fitting(true)){showToast('请先结束当前活动或拍摄',false);return;}
    direction=0; moving=false; pose();
    closet.hidden=false;
    updateCamera();
    selected=scene().outfit;
    render();
    $('closet-close').focus();
    document.querySelector('.miya-toast')?.remove();
    try{
      catalog=await window.pet.islandWardrobe();
      if(!closet.hidden)render();
    }catch{showToast('暂时无法刷新衣橱，请稍后再试',false);}
  };
  $('closet-close').onclick=closeCloset;
  const chat=$('conversation'), form=$('compose'), input=$('say'), log=$('dialogue');
  function hideChat(){chat.hidden=true;}
  function closeChat(){hideChat();focus();}
  $('chat-close').onclick=closeChat;
  window.addEventListener('island-camera',hideChat);
  window.addEventListener('island-chat',()=>{
    if(!chat.hidden)return closeChat();
    closeSheet();
    chat.hidden=false;
    $('chat-place').textContent=scene().context;
    input.focus();
    log.scrollTop=log.scrollHeight;
  });
  chat.onkeydown=e=>{
    e.stopPropagation();
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Escape')closeChat();
  };
  function line(text,kind){
    const p=document.createElement('p');
    p.className=kind;
    p.textContent=text;
    log.append(p);
    while(log.children.length>80)log.firstChild.remove();
    log.scrollTop=log.scrollHeight;
    return p;
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const text=input.value.trim(),send=form.querySelector('button');
    if(!text||send.disabled)return;
    input.value='';
    input.focus();
    send.disabled=true;
    line(text,'mine');
    const reply=line('Miya 正在想…','pending');
    try{
      const destinations=['庭院','客厅','樱花树','沙滩','码头','厨房','书房','卧室','池塘','菜园','山顶','花房','秋千'];
      const trip=text.match(/^(?:我们|咱们|一起|带我|走|Miya|，|\s)*(?:去|到)(庭院|客厅|樱花树|沙滩|码头|厨房|书房|卧室|池塘|菜园|山顶|花房|秋千)(?:看日落|看海|吧|走走|玩|散步|[。！!])*$/i);
      if(trip&&scene().walkTo(destinations.indexOf(trip[1]))){
        reply.textContent='走吧，我们一起去'+trip[1]+'！';
        reply.className='reply';
        return;
      }
      const result=await window.pet.islandChat(text,scene().context+' · 今天的记录 '+recent());
      reply.textContent=result.message;
      reply.className=result.ok?'reply':'error';
    }catch{
      reply.textContent='消息发送失败，请稍后重试';
      reply.className='error';
    }finally{
      send.disabled=false;
      log.scrollTop=log.scrollHeight;
    }
  };
  for(const id of ['minimize','maximize'])$(id).onclick=()=>window.pet.islandWindow(id);
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!closet.hidden)closeCloset();});
  window.addEventListener('island-focus',()=>{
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
