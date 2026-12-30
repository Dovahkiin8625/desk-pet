// The scene owns blob URLs and releases them after a successful costume change.
const escapeLabel = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const gestureKeys = new Map(Object.entries({
  'idle-1':'rest', 'playful-peace':'wave', 'laugh-stifled':'shy', 'heart-wink':'love',
  'idle-tilt':'look', 'idle-weight-shift':'weight', 'idle-listen':'listen', 'sleepy-yawn':'yawn',
}));
function actionGroup(id){
  if(id.startsWith('dance-'))return 0;
  if(id.startsWith('sing'))return 1;
  if(/^(idle|daily|sleepy|stretch|eye-)/.test(id))return 2;
  if(/^(greet|thank|gift|travel)/.test(id))return 3;
  if(/^(playful|heart|please|cute|shy|love|smug|hair)/.test(id))return 4;
  return 5;
}
async function loadCostume(outfit){
  const urls=[];
  const release=()=>urls.forEach(url=>URL.revokeObjectURL(url));
  try{
    const response=await fetch(outfit.root+'/island.gait',{cache:'no-store'});
    if(!response.ok)throw Error('服装缺少八向步态包');
    const bytes=await response.arrayBuffer();
    let pos=new DataView(bytes).getUint32(0,true)+4;
    const {version,dirs}=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,pos-4)));
    if(version!==1 || dirs.length!==8)throw Error('不支持的步态包版本');
    const media=Object.create(null), acts=Object.create(null), clips=new Map();
    media['portrait.webp']=outfit.avatar;
    dirs.forEach(({sizes},dir)=>{
      if(!sizes.length||sizes.length>33)throw Error('步态帧数异常');
      sizes.forEach((length,i)=>{
        const frame=new Uint8Array(bytes,pos,length);
        const url=URL.createObjectURL(new Blob([frame],{type:'image/webp'}));
        urls.push(url);
        media['g'+dir+'-'+String(i).padStart(2,'0')+'.webp']=url;
        pos+=length;
      });
    });
    const groups=['舞蹈','演奏','日常','问候','表情','心情'].map(name=>[name,[]]);
    const semantics={};
    for(const c of outfit.clips){
      if(c.id.startsWith('move-'))continue;
      const key=gestureKeys.get(c.id)||'act-'+encodeURIComponent(c.id);
      clips.set(c.id,key);
      media[key+'.webm']=outfit.root+'/'+c.file.split('/').map(encodeURIComponent).join('/');
      if(key==='rest')continue;
      const label=c.label.replace(/^.*?（(.+)）$/,'$1');
      acts[key]={label,id:c.id};
      if(c.semantic&&!semantics[c.semantic])semantics[c.semantic]=key;
      groups[actionGroup(c.id)][1].push([key,label]);
    }
    return {id:outfit.id,runtime3d:outfit.runtime3d,media,acts,clips,semantics,release,groups:groups.filter(g=>g[1].length),
      strides:[1.13,1.11,1.035,1.042,1.12,1.02,1.02,1.17],
      gait:dirs.map(d=>d.gait), gestures:['rest',...Object.keys(acts)]};
  }catch(e){ release();throw e; }
}
const initialLook=await loadCostume(window.entryLook);

