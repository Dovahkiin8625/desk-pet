// Edit the mounted island VRM. Only an explicit matching-outfit sync changes the desktop.
export function setupIsland({closeSheet,showToast,recent}) {
  const $=id=>document.getElementById(id);
  const frame=$('island'), closet=$('closet'), submit=$('wear');
  const scene=()=>frame.contentWindow?.island;
  let catalog=[],pending=false,queuedLook=null;
  const focus=()=>scene()?.focus();
  window.addEventListener('island-retry',e=>{
    const button=document.createElement('button')
    button.textContent='3D 形象加载失败，点击重试'
    button.onclick=()=>{button.disabled=true;button.textContent='正在重试…';e.detail()}
    $('landing').replaceChildren(button)
  })
  const host=$('factory'), sync=$('sync-look'), profile='miya.island.appearance.v1'
  let angle=0,moving=false,doc,faceTab,wearTab,matchId=''
  const slots=['top','bottom','full']
  const owned=o=>!!(o.unlocked||o.equipped)
  function matching(values){
    const matches=catalog.filter(o=>o.ready&&owned(o)&&slots.every(k=>(values[k]||'')===(o.runtime3d.values[k]||'')))
    return matches.find(o=>o.equipped)||matches[0]
  }
  function blocked(values){
    for(const slot of slots){
      if(!values[slot])continue
      const items=catalog.filter(o=>o.ready&&o.runtime3d.values[slot]===values[slot])
      if(items.length&&!items.some(owned))return items[0]
    }
  }
  function lookItem(look){
    const pair=matching(look.values)
    return {id:pair?.id||'miya-custom',name:pair?.name||'自定义形象',runtime3d:look,unlocked:true,ready:true}
  }
  function pose(){
    $('fit-angle').value=angle
    $('fit-walk').setAttribute('aria-pressed',String(moving))
    $('fit-walk').textContent=moving?'看站姿':'看走姿'
    scene()?.pose(Math.round(angle/45)%8,moving,angle)
  }
  $('fit-angle').oninput=e=>{angle=e.target.valueAsNumber;pose()}
  $('fit-prev').onclick=()=>{angle=(angle+315)%360;pose()}
  $('fit-next').onclick=()=>{angle=(angle+45)%360;pose()}
  $('fit-walk').onclick=()=>{moving=!moving;pose()}
  function closeCloset(){
    if(closet.hidden||pending)return
    closet.hidden=true
    scene().fitting(false)
    flushLook()
    focus()
  }
  function refresh(){
    if(closet.hidden||!scene())return
    const values=scene().snapshot().values
    const item=matching(values)
    const lock=blocked(values)
    const key=item?.ready&&!lock?item.id:''
    if(key!==matchId)sync.checked=false
    matchId=key
    $('sync-row').hidden=!key
    $('sync-row').querySelector('span').textContent='同步更换桌宠服装'
    $('fit-info').textContent=lock?'服装未解锁 · Lv.'+(lock.unlockLevel||item?.unlockLevel||1):
      (item?'同款 · '+item.name:'自定义搭配 · 仅用于小岛')
    submit.disabled=pending||!!lock
    submit.textContent=pending?'正在保存…':'保存小岛形象'
  }
  function editorTab(face){
    faceTab.classList.toggle('on',face);wearTab.classList.toggle('on',!face)
    const [sculpt,wardrobe]=doc.querySelectorAll('aside>article')
    sculpt.hidden=!face;wardrobe.hidden=face
    doc.querySelector('aside').scrollTop=0
    if(face){moving=false;angle=0;pose()}
    scene().editMode(face?'face':'wear')
  }
  function bindEditor(){
    doc=host.contentDocument
    ;[faceTab,wearTab]=doc.querySelectorAll('aside>nav button')
    faceTab.onclick=()=>editorTab(true)
    wearTab.onclick=()=>editorTab(false)
    doc.addEventListener('keydown',e=>{if(e.key==='Escape')closeCloset()})
    for(const name of ['click','input','change'])doc.addEventListener(name,refresh)
  }
  $('closet-close').onclick=closeCloset
  async function openCloset(outfitId){
    if(pending)return
    if(!closet.hidden){closeCloset();return}
    hideChat();closeSheet()
    if(!scene()?.fitting(true)){showToast('请先结束当前活动或拍摄',false);return}
    closet.hidden=false
    angle=0;moving=false;pose()
    editorTab(false)
    try{
      catalog=await window.pet.islandWardrobe()
      if(closet.hidden)return
      for(const b of doc.querySelectorAll('#clothes button')){
        const lock=blocked({[b.dataset.slot]:b.dataset.key})
        b.disabled=!!lock;b.classList.toggle('cs-lock',!!lock)
        b.dataset.level=lock?'Lv.'+lock.unlockLevel:''
      }
      sync.checked=false
      const outfit=catalog.find(o=>o.id===outfitId)
      if(outfit?.ready&&owned(outfit)){
        const current=scene().snapshot()
        current.values={...current.values,top:'',bottom:'',full:'',...outfit.runtime3d.values}
        await scene().preview({...outfit,runtime3d:current})
      }else if(outfit)showToast('此服装仅供桌宠使用，请右键桌宠换装',false)
      refresh()
      $('closet-close').focus()
    }catch(e){closeCloset();showToast('衣柜刷新失败，请重试',false)}
  }
  submit.onclick=async()=>{
    if(pending||submit.disabled)return
    const link=!!matchId&&sync.checked
    pending=true;refresh();closet.inert=true
    let saved=false
    try{
      const look=await scene().finishEdit()
      if(blocked(look.values))throw Error('请先解锁这件服装')
      const next=lookItem(look)
      const ok=await scene().wear(next,async()=>{
        const result=await window.pet.saveIslandLook(look,link?matchId:'')
        if(!result?.ok)throw Error(result?.error||'无法保存形象')
        return true
      })
      if(!ok)throw Error('小岛形象保存失败')
      window.islandStart=next
      queuedLook=null
      saved=true
    }catch(e){showToast(e.message,false)}
    finally{pending=false;closet.inert=false;refresh()}
    if(saved){closeCloset();showToast(link?'两端已换上同款':'已保存小岛形象')}
  }
  async function receiveLook(look){
    if(!scene()||!closet.hidden){queuedLook=look;return}
    const next=lookItem(look)
    if(await scene().wear(next))window.islandStart=next
  }
  window.pet.onIslandLook(receiveLook)
  function flushLook(){
    if(queuedLook){const look=queuedLook;queuedLook=null;void receiveLook(look)}
  }
  let inputOpen=false;
  function hideChat(){
    if(inputOpen)void window.pet.closePanel();
    inputOpen=false;
    scene()?.setChatShown?.(false);
  }
  window.addEventListener('island-camera',hideChat);
  window.addEventListener('island-chat',()=>{
    if(inputOpen)return hideChat();
    void window.pet.openPanel();
  });
  // 岛上点了别的地方，就把输入框收掉。
  window.addEventListener('island-chat-close',hideChat);
  window.pet.onIslandInputOpen(()=>{
    if(!$('sheet').hidden)closeSheet();
    inputOpen=true;
    scene()?.setChatShown?.(true);
  });
  window.pet.onIslandInputClosed(()=>{
    inputOpen=false;
    scene()?.setChatShown?.(false);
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
    scene()?.react(kind,text.length);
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
    if(!closet.hidden)closeCloset();
  });
  window.addEventListener('island-focus',()=>{
    if(!closet.hidden)closeCloset();
    if(!$('sheet').hidden)closeSheet();
  });
  window.addEventListener('island-ready',()=>{
    $('landing').hidden=true;
    flushLook()
    void window.pet.islandWindow('ready');
    void window.pet.growthVisitHouse();
    frame.contentWindow.addEventListener('keydown',e=>{
      if(!closet.hidden){
        e.stopImmediatePropagation();
        if(e.key==='Escape')closeCloset();
      }
    },true);
  });
  async function boot(){
    catalog=await window.pet.islandWardrobe()
    let look
    try{look=JSON.parse(localStorage.getItem(profile))}catch{}
    look=await window.pet.islandLook(look)
    if(!look?.values)throw Error(look?.error||'无法读取小岛形象')
    localStorage.removeItem(profile)
    window.islandStart=lookItem(look)
    await new Promise((resolve,reject)=>{
      host.onload=resolve;host.onerror=reject
      host.src='/src/renderer/miya3d/editor.html'
    })
    bindEditor()
    frame.src='/src/renderer/island/index.html'
  }
  boot().catch(e=>{$('landing').textContent=e.message;});
  return {scene,focus,openCloset,closeActivity:()=>{hideChat();scene()?.closeActivity()},closeCloset};
}
