import { applyThemeToFrame, bindTheme } from '../ui/theme.js';
import { initPersonaName, personaText } from '../ui/persona.js';
import { hydrateIcons, iconSvg, setIcon } from '../ui/icons.js';
import { retiredBadge, BADGE_TIERS, monthGrid, dateKey } from '../../shared/growth.js';
import { cardImageUrl } from '../../shared/cardImage.js';
import { preloadCardImage } from './cardImageCache.js';
import { BADGE_IMG, BADGE_GROUPS } from './badges.js';
import { BACKPACK_CATEGORIES, sortBackpackKeys } from '../../shared/backpack.js';
import { INGREDIENTS, RECIPES } from '../../shared/food.js';
import { setupTurntable } from './turntable.js';
import { setupIsland } from './island.js';

const photosKey='miya.island.photos';
let photos=[];
try{photos=JSON.parse(localStorage.getItem(photosKey)||'[]').filter(p=>typeof p.image==='string')}catch{}
window.addEventListener('island-photo',({detail:image})=>{
  const at=Date.now();
  photos=[{image,at},...photos].slice(0,20);
  try{localStorage.setItem(photosKey,JSON.stringify(photos))}catch{showToast('相册空间不足，原图仍会下载',false)}
});
function showPhotos(node,items){
  for(const {image,at} of items){
    const button=document.createElement('button'),thumb=document.createElement('img');
    thumb.src=image;
    thumb.alt=dateKey(at)+' · 岛上留影';
    button.append(thumb);
    button.onclick=()=>openItem({category:'photo',image,label:'岛上留影',unlockedAt:at});
    node.append(button);
  }
}
const journalKey='miya.island.days.v1';
let journalDays={};
try{
  const data=JSON.parse(localStorage.getItem(journalKey));
  if(data && typeof data==='object'&&!Array.isArray(data))journalDays=data;
}catch{}
/** 记一笔今天的小岛回忆。 */
function remember(detail){
  const day=dateKey(Date.now());
  const list=journalDays[day]??=[];
  if(list.includes(detail))return;
  list.push(detail);
  try{localStorage.setItem(journalKey,JSON.stringify(journalDays));}catch{showToast('日记暂时只能保存在本次小岛里',false)}
  if(lastView)renderBadges(lastView);
}
window.addEventListener('island-memory',({detail})=>remember(detail));
function journalRow(parent,label,hint='',click){
  const row=document.createElement(click?'button':'div');
  row.className='journal-row';
  row.textContent=label;
  const sub=document.createElement('small');
  sub.textContent=hint;
  row.append(sub);
  if(click)row.onclick=click;
  parent.append(row);
  return row;
}
function showDay(day){
  const node=el('daily-log');
  node.replaceChildren();
  journalRow(node,day===dateKey(Date.now())?'今天':day);
  const notes=backpackItems.filter(i=>i.category==='note'&&i.unlocked&&!i.trashed&&dateKey(i.unlockedAt)===day);
  const entries=[...(journalDays[day]||[]),...notes.map(i=>'旅行归来 · '+i.label)];
  const text=document.createElement('p');
  text.className='daily-note';
  text.textContent=entries.join('　·　')||'去海钓、采摘或听一首歌，留下今天的回忆。';
  node.append(text);
  const gallery=document.createElement('div');
  gallery.className='day-photos';
  showPhotos(gallery,photos.filter(p=>dateKey(p.at)===day));
  node.append(gallery);
}

/** 日记小 tab：打卡日历 / 旅行笔记。 */
let diaryTab = 'calendar';
let diaryNotesSig = '';

function renderDiaryNotes() {
  const node = el('diary-notes');
  if (!node) return;
  const notes = backpackItems.filter((i) => i.category === 'note' && i.unlocked && !i.trashed);
  const sig = notes.map((n) => `${n.key}:${n.unlockedAt || 0}`).join('|');
  if (sig === diaryNotesSig) return;
  diaryNotesSig = sig;
  node.replaceChildren();
  if (!notes.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '去南湾邮局选个目的地，旅行结束后回来读笔记。';
    node.appendChild(empty);
    return;
  }
  const list = document.createElement('div');
  list.className = 'diary-note-list';
  for (const it of [...notes].sort((a, b) => (b.unlockedAt || 0) - (a.unlockedAt || 0))) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'diary-note';
    card.title = it.label || '';
    const img = document.createElement('img');
    img.src = it.image || '';
    img.alt = '';
    const body = document.createElement('span');
    body.className = 'diary-note-body';
    const title = document.createElement('b');
    title.textContent = it.label || '';
    const meta = document.createElement('small');
    meta.textContent = it.unlockedAt ? `${dateKey(it.unlockedAt)} · 旅行笔记` : '旅行笔记';
    body.append(title, meta);
    if (it.word) {
      const word = document.createElement('p');
      word.textContent = it.word;
      body.appendChild(word);
    }
    card.append(img, body);
    card.addEventListener('click', () => openNote(it));
    list.appendChild(card);
  }
  node.appendChild(list);
}

function switchDiaryTab(tab) {
  diaryTab = tab === 'notes' ? 'notes' : 'calendar';
  for (const btn of document.querySelectorAll('#diary-tabs .subtab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.diary === diaryTab));
  }
  el('diary-calendar').hidden = diaryTab !== 'calendar';
  el('diary-notes').hidden = diaryTab !== 'notes';
  if (diaryTab === 'notes') renderDiaryNotes();
}

document.getElementById('diary-tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.subtab');
  if (btn) switchDiaryTab(btn.dataset.diary);
});

/** 今天的打卡卡片：左栏里摆出来，点一下放大看。 */
let todayCardSig='';
function renderTodayCard(view){
  const node=el('today-card');
  if(!node)return;
  const today=dateKey(Date.now());
  const record=(view?.checkin?.records||[]).find(r=>r.date===today);
  const wallpapers=Array.isArray(view?.wallpapers)?view.wallpapers:[];
  const sig=`${today}#${record?`${record.image||''}|${record.text||''}|${record.source||''}`:'none'}#${wallpapers.length}`;
  if(sig===todayCardSig)return;
  todayCardSig=sig;
  node.replaceChildren();
  if(!record){
    const empty=document.createElement('button');
    empty.type='button';
    empty.className='checkin-card empty';
    const title=document.createElement('strong');
    title.textContent='今天还没有打卡';
    const hint=document.createElement('small');
    hint.textContent='点这里打卡，收下今天的卡片与一句话 ›';
    empty.append(title,hint);
    empty.addEventListener('click',()=>void checkinToday());
    node.appendChild(empty);
    return;
  }
  const card=document.createElement('button');
  card.type='button';
  card.className='checkin-card';
  card.title='查看今天的打卡卡片';
  const media=document.createElement('div');
  media.className='checkin-card-media';
  const images=[...new Set([record.image,cardImageUrl(record.date),randomWallpaperImage(view)].filter(Boolean))];
  let imageIndex=0;
  if(images.length){
    const img=document.createElement('img');
    img.alt='';
    img.src=images[0];
    img.addEventListener('error',()=>{
      imageIndex+=1;
      if(imageIndex<images.length)img.src=images[imageIndex];
      else media.remove();
    });
    media.appendChild(img);
  }else{
    media.hidden=true;
  }
  const body=document.createElement('div');
  body.className='checkin-card-body';
  const label=document.createElement('span');
  label.className='checkin-card-label';
  label.textContent='今日打卡 · '+today;
  const text=document.createElement('p');
  text.className='checkin-card-text';
  text.textContent=record.text||'';
  body.append(label,text);
  if(record.source){
    const source=document.createElement('cite');
    source.className='checkin-card-source';
    source.textContent='—— '+record.source;
    body.appendChild(source);
  }
  card.append(media,body);
  card.addEventListener('click',()=>openCard(record));
  node.appendChild(card);
}
function refreshJournal(name){
  if(name==='calendar'){
    showDay(dateKey(Date.now()));
    if(lastView)renderCalendar(lastView);
    if(diaryTab==='notes')renderDiaryNotes();
  }
  // 听泉八音的成绩记在小岛自己的存储里：打开成就时再算一次。
  if(name==='badges'&&lastView)renderBadges(lastView);
}
const el = (id) => document.getElementById(id);

/** 右下角壁纸提示 */
function showToast(message, isSuccess = true) {
  // 移除旧的 toast（如果存在）
  document.querySelector('.miya-toast')?.remove();

  const toast = document.createElement('div');
  toast.className = `miya-toast${isSuccess ? '' : ' error'}`;
  toast.setAttribute('role', 'alert');
  toast.textContent = message;
  // 挂在 #page 里：面板的玻璃色来自那一层的变量。
  (document.getElementById('page') || document.body).appendChild(toast);

  // 显示动画
  requestAnimationFrame(() => toast.classList.add('visible'));

  // 自动隐藏
  setTimeout(() => {
    toast.classList.remove('visible');
    // 完成动画后移除元素
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

/** 档位键 → 档位名。 */
function tierLabel(tier) {
  return BADGE_TIERS.find((t) => t.key === tier)?.label || BADGE_TIERS[0].label;
}

const avatarEl = el('avatar');
const avatarFrameEl = el('avatar-frame');
const avatarModalEl = el('avatar-modal');
const avatarLargeEl = el('avatar-large');
const avatarLargeFrameEl = el('avatar-large-frame');
const nameEl = el('name');
const levelEl = el('level');
const unlockedEl = el('unlocked-badges');
const islandFrameEl = el('island');
const badgeDetailEl = el('badge-detail');
const badgeGroupsEl = el('badge-groups');
const calGridEl = el('cal-grid');
const calTitleEl = el('cal-title');
const calStreakEl = el('cal-streak');
const calTotalEl = el('cal-total');
const modalEl = el('card-modal');
const cardImageEl = el('card-image');
const cardTextEl = el('card-text');
const cardSourceEl = el('card-source');

const previewModalEl = el('preview-modal');
const previewWrapEl = el('preview-wrap');
const previewImageEl = el('preview-image');
const previewOverlayEl = el('preview-overlay');
const previewLabelEl = el('preview-label');
const previewActionsEl = el('preview-actions');
const affectionTipStageEl = el('affection-tip-stage');
const affectionTipDetailEl = el('affection-tip-detail');
const affectionTipCountEl = el('affection-tip-count');
const affectionTipRuntimeEl = el('affection-tip-runtime');
const backpackStageEl = el('backpack-stage');
const backpackCountEl = el('backpack-count');
const backpackEmptyEl = el('backpack-empty');
const trinketShelfEl = el('trinket-shelf');
const trashListEl = el('trash-list');
const backpackTabsEl = el('backpack-tabs');
const backpackTidyEl = el('backpack-tidy');
const travelMapEl = el('travel-map');
const travelMapWrapEl = document.querySelector('.travel-map-wrap');
const travelStageBgEl = el('travel-stage-bg');
const travelMapEmptyEl = el('travel-map-empty');
const travelHoverEl = el('travel-hover');
const travelTripEl = el('travel-trip');
const travelBlindboxEl = el('travel-blindbox');
const travelStatProvinceEl = el('travel-stat-province');
const travelStatTripEl = el('travel-stat-trip');
const travelStatNoteEl = el('travel-stat-note');
const noteModalEl = el('note-modal');
const noteCoverImageEl = el('note-cover-image');
const noteTitleEl = el('note-title');
const noteMetaEl = el('note-meta');
const notePhotosEl = el('note-photos');
const notePhotoWallEl = el('note-photo-wall');
const noteQuotesEl = el('note-quotes');
const noteQuoteListEl = el('note-quote-list');
const noteBodyEl = el('note-body');
const noteTextEl = el('note-text');
const noteLinesEl = el('note-lines');
const noteLineListEl = el('note-line-list');
const noteTrinketsEl = el('note-trinkets');
const noteTrinketListEl = el('note-trinket-list');
const itemModalEl = el('item-modal');
const itemCardEl = el('item-card');
const itemImageEl = el('item-image');
const itemVideoEl = el('item-video');
const itemVideoRevEl = el('item-video-rev');
const itemAudioEl = el('item-audio');
const itemNameEl = el('item-name');
const itemWordEl = el('item-word');
const itemDateEl = el('item-date');
const itemWearEl = el('item-wear');
const foodActionsEl = el('food-actions');
const serveMiyaEl = el('serve-miya');
const serveCatEl = el('serve-cat');
const discardFoodEl = el('discard-food');
const itemToolsEl = el('item-tools');
const itemCoverToggleEl = el('item-cover-toggle');
const itemPlaylistEl = el('item-playlist');
const itemPlayerEl = el('item-player');
const itemPlayerToggleEl = el('item-player-toggle');
const itemPlayerTrackEl = el('item-player-track');
const itemPlayerFillEl = el('item-player-fill');
const itemPlayerTimeEl = el('item-player-time');
const sheetEl = el('sheet');
const sheetTitleEl = el('sheet-title');
const sheetCloseEl = el('sheet-close');

/** 现在开着的是哪一件东西（加歌单、切换背景都要用它）。 */
let openedItem = null;

initPersonaName();
bindTheme(window.pet, () => applyThemeToFrame(islandFrameEl));
hydrateIcons();

// 标题栏那个 ✕：关掉这一扇窗。
el('win-close')?.addEventListener('click', () => {
  void window.pet?.closeWindow?.();
});

const tabsEl = document.querySelector('.tabs');
const panels = {
  badges: el('panel-badges'),
  music: el('panel-music'),
  travel: el('panel-travel'),
  backpack: el('panel-backpack'),
  calendar: el('panel-calendar'),
};

/** 浮层上的标题。 */
const SHEET_TITLE = {
  music: '海风唱片机',
  badges: '成就',
  travel: '出行',
  backpack: '背包',
  calendar: '日记',
};

/** 最近一次数据里的成就，按 id 查。 */
const achievementById = new Map();

/**
 * 各块的「内容签名」。
 *
 * 内容没变就不重建 DOM：成长心跳每分钟推一次数据，
 * 重建会把键盘焦点、悬停态与头图徽章条的横向滚动位置全弄丢。
 */
let stripSig = '';
let badgesSig = '';
let travelClipsSig = '';
/** 现在放着第几片。 */
let travelClipIndex = 0;
/** 换片的定时器。 */
let travelClipTimer = 0;

/** 头图徽章带的名单：用户点的先后顺序。 */
let pickedIds = [];

/** 现在开着哪块浮层（空串是都没开）。 */
let currentSheet = '';

/** 打卡请求正在路上：避免同一天重复提交。 */
let checkinBusy = false;

/** 卡片图依次试哪几张。 */
let cardImages = [];
/** 现在试到第几张。 */
let cardImageIndex = 0;

/**
 * 打开一块浮层面板。
 *
 * 场景不切走，面板从底部升起来：同一时刻只开一块。
 */
function openSheet(name) {
  if (!panels[name]) return;
  islandHome.closeActivity();
  islandHome.closeCloset();
  currentSheet = name;
  const section = name;
  const book = !['music', 'travel'].includes(name);
  sheetEl.dataset.bookPage = String(book);
  syncDockPressed(book ? section : '');
  if (book) refreshJournal(name);
  for (const btn of tabsEl.querySelectorAll('.tab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === name));
  }
  for (const [key, node] of Object.entries(panels)) {
    node.hidden = key !== name;
  }
  sheetTitleEl.textContent = book ? SHEET_TITLE[section] : SHEET_TITLE[name];
  sheetEl.dataset.sheet = name;
  const symbol = { music: 'music', travel: 'globe', backpack: 'bag', calendar: 'calendar', badges: 'trophy' }[name] || section;
  el('sheet-stamp').replaceChildren(iconSvg(symbol));
  el('sheet-caption').textContent = book ? '小岛手账' : (name === 'travel' ? '南湾邮局' : '');
  sheetEl.hidden = false;
  el('sheet-body').scrollTop = 0;
  sheetCloseEl.focus({ preventScroll: true });
  // 场景视频被浮层盖住时不播：省掉一段解码。
  if (name !== 'travel') pauseTravelClips();
  else { playTravelClips(); fitTravelMap(); }
  // 来看她就是陪伴：好感度加一点，冷却由主进程管。
  void window.pet?.growthVisitHouse?.();
  // 打开日记就算今天来过：还没打卡的话自动补上，并弹今天的卡片。
  if (name === 'calendar') void checkinToday();
}

/** 岛屿 iframe 里的日记 / 背包 / 成就按钮跟着浮层状态按下或抬起。 */
function syncDockPressed(section) {
  const doc = islandFrameEl?.contentDocument;
  if (!doc) return;
  for (const b of doc.querySelectorAll('#dock [data-book]')) {
    b.setAttribute('aria-pressed', String(b.dataset.book === section));
  }
}

function closeSheet() {
  syncDockPressed('');
  currentSheet = '';
  for (const btn of tabsEl.querySelectorAll('.tab')) {
    btn.setAttribute('aria-selected', 'false');
  }
  for (const node of Object.values(panels)) node.hidden = true;
  sheetEl.hidden = true;
  pauseTravelClips();
  islandHome.focus();
}


function showShelf(category){
  backpackCategory=category;
  renderBackpackTabs();
  renderBackpackShelf();
  openSheet('backpack');
}

sheetCloseEl?.addEventListener('click', closeSheet);
el('sheet-shade').addEventListener('click', closeSheet);

/** 陪伴时长：「3 天 2 小时」。 */
function formatDuration(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
  return `${minutes} 分钟`;
}

/** 进度数值的单位：时长类的按目标换算，其余按分组给个量词。 */
function unitOf(a) {
  if (a.metric === 'nightCount') return '次';
  if (a.metric === 'quizStreak') return '题';
  if (a.group === '打卡') return '天';
  if (a.group === '答题') return '题';
  if (a.group === '等级') return '级';
  if (a.group === '收集') return '个';
  return '';
}

/** 一枚徽章的进度文案。 */
function progressText(a) {
  if (a.unlocked) return '已解锁';
  const p = Number(a.progress) || 0;
  const g = Number(a.goal) || 0;
  if (a.metric === 'quizRate') return `正确率 ${Math.round(p)}%，目标 ${g}%`;
  if (g >= 86400000) return `${(p / 86400000).toFixed(1)} 天 / ${(g / 86400000).toFixed(1)} 天`;
  if (g >= 3600000) return `${(p / 3600000).toFixed(1)} 小时 / ${(g / 3600000).toFixed(1)} 小时`;
  if (g >= 60000) return `${Math.floor(p / 60000)} 分钟 / ${Math.floor(g / 60000)} 分钟`;
  const unit = unitOf(a);
  return unit ? `${p} ${unit} / ${g} ${unit}` : `${p} / ${g}`;
}

/**
 * 一枚徽章的格子。
 *
 * 素材缺失时留一个占位圆，不画裂图——用户该看到「没画出来」，
 * 而不是一堆碎图标。
 */
function badgeCell(a, picked) {
  const cell = document.createElement('div');
  cell.className = a.unlocked ? 'badge' : 'badge locked';
  if (picked) cell.classList.add('picked');
  cell.dataset.badge = a.id;
  cell.dataset.tier = a.tier || 'iron';
  cell.title = a.unlocked ? a.name : `${a.name} · ${a.hint}`;
  const src = BADGE_IMG[a.id];
  if (!src) {
    cell.classList.add('missing');
    console.warn('[miya] 没有这枚徽章的素材：', a.id);
    return cell;
  }
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.addEventListener('error', () => {
    img.remove();
    cell.classList.add('missing');
    console.warn('[miya] 徽章素材缺失：', a.id);
  });
  cell.appendChild(img);
  cell.addEventListener('click', () => {
    showBadgeDetail(a);
    // 没解锁的徽章只看得，不进头图那条带子。
    if (a.unlocked) void togglePick(a.id);
  });
  return cell;
}

/** 头图下那条：只放用户挑中的那几枚，顺序就是他点的先后。 */
function renderUnlockedBadges(view) {
  const sig = pickedIds.join(',');
  if (sig === stripSig) return;
  stripSig = sig;

  const names = new Map((view?.achievements || []).map((a) => [a.id, a.name]));
  unlockedEl.replaceChildren();
  for (const id of pickedIds) {
    const src = BADGE_IMG[id];
    if (!src) {
      console.warn('[miya] 没有这枚徽章的素材：', id);
      continue;
    }
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    img.title = names.get(id) || id;
    img.addEventListener('error', () => {
      img.remove();
      console.warn('[miya] 徽章素材缺失：', id);
    });
    img.addEventListener('click', () => {
      openSheet('badges');
      focusBadge(id);
    });
    unlockedEl.appendChild(img);
  }
}

/**
 * 徽章的分组顺序。
 *
 * 常见的五组按 BADGE_GROUPS 排；**新加的分组排到最后**——
 * 成就目录里多出一个分组时，它得露出来，不能被悄悄丢掉。
 */
function badgeGroupsOf(list) {
  const out = [];
  for (const g of BADGE_GROUPS) {
    if (list.some((a) => a.group === g)) out.push(g);
  }
  for (const a of list) {
    const g = a.group || '其他';
    if (!out.includes(g)) out.push(g);
  }
  return out;
}

/** 小岛成就的进度：钓到几种鱼、学会几道菜、岛上留下过哪些回忆。 */
function islandGoals(view) {
  const food = view?.food || {};
  const caught = food.caught || {};
  const cooked = food.recipes || {};
  const fishes = INGREDIENTS.filter((i) => i.kind === 'fish');
  const memories = new Set(Object.values(journalDays).flat());
  return [
    ['南湾钓手', 'island-0', fishes.filter((i) => caught[i.id] > 0).length, fishes.length],
    ['海风大厨', 'island-1', RECIPES.filter((r) => cooked[r.id] > 0).length, RECIPES.length],
    ['听泉八音', 'island-2', Number(localStorage.getItem('island.echo.best')) || 0, 8],
    ['四季同行', 'island-3', ['春日','盛夏','金秋','冬雪'].filter(n => memories.has('岛上 · ' + n)).length, 4],
    ['山海之间', 'island-4', ['登上望海山顶','驾驶小船','看见蓝眼泪'].filter(n => memories.has(n)).length, 3],
    ['一起生活', 'island-5', ['和小猫散步','一起听歌','给 Miya 端菜','分菜给小猫'].filter(n => memories.has(n)).length, 4],
  ];
}

/** 徽章 tab：按组分区，未解锁的灰章。 */
function renderBadges(view) {
  const goals = islandGoals(view);
  const list = (view?.achievements||[]).filter(a=>!retiredBadge(a)||a.unlocked)
    .map(a=>retiredBadge(a)?{...a,group:'往日纪念'}:a);
  const sig = `${badgeGroupsOf(list).join('|')}#${list.map((a) => `${a.id}:${a.unlocked ? 1 : 0}`).join(',')}#${pickedIds.join(',')}#${goals.map((g) => g[2]).join(',')}`;
  if (sig === badgesSig) return;
  badgesSig = sig;

  achievementById.clear();
  for (const a of list) achievementById.set(a.id, a);
  // 分组默认展开；只记住用户手动收起过的组，刷新后保持收起。
  const collapsed = new Set(
    [...badgeGroupsEl.querySelectorAll('details.badge-group:not([open])')].map(box => box.dataset.group)
  );
  badgeGroupsEl.replaceChildren();

  for (const group of badgeGroupsOf(list)) {
    const items = list.filter((a) => a.group === group);
    if (!items.length) continue;

    const box = document.createElement('details');
    box.className = 'badge-group';
    box.dataset.group=group;
    box.open = !collapsed.has(group);

    const unlocked = items.filter((a) => a.unlocked).length;
    const title = document.createElement('summary');
    title.className = 'badge-group-title';
    title.textContent = `${group==="答题"?"小游戏 · 答题":group}　${unlocked} / ${items.length}`;
    box.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'badge-grid';
    for(const metric of new Set(items.map(a=>a.metric))){
      const steps=items.filter(a=>a.metric===metric);
      for(const a of steps)grid.appendChild(badgeCell(a,pickedIds.includes(a.id)));
    }
    box.appendChild(grid);
    badgeGroupsEl.appendChild(box);
  }

  /** 小岛成就：并入成就目录，作为「小岛」分组排在最后。 */
  const box = document.createElement('details');
  box.className = 'badge-group';
  box.dataset.group = '小岛';
  box.open = !collapsed.has('小岛');

  const unlocked = goals.filter(g => g[2] >= g[3]).length;
  const title = document.createElement('summary');
  title.className = 'badge-group-title';
  title.textContent = `小岛　${unlocked} / ${goals.length}`;
  box.appendChild(title);

  const grid = document.createElement('div');
  grid.className = 'badge-grid';
  for (const [index, [titleText, imgId, count, total]] of goals.entries()) {
    const cell = document.createElement('div');
    cell.className = count >= total ? 'badge' : 'badge locked';
    cell.dataset.badge = imgId;
    cell.title = titleText + ' · ' + (count >= total ? '已达成' : count + ' / ' + total);
    const img = document.createElement('img');
    img.src = '/assets/badges/' + imgId + '.png';
    img.alt = titleText;
    cell.appendChild(img);
    grid.appendChild(cell);
  }
  box.appendChild(grid);
  badgeGroupsEl.appendChild(box);
}

/**
 * 点一枚已解锁的徽章：挑中或取消挑中。
 *
 * 名单按点的先后排，主进程只留最后十个。
 */
async function togglePick(id) {
  pickedIds = pickedIds.includes(id)
    ? pickedIds.filter((x) => x !== id)
    : [...pickedIds, id];
  stripSig = '';
  badgesSig = '';
  renderUnlockedBadges(lastView);
  renderBadges(lastView);
  try {
    await window.pet?.growthSetBadgePicks?.(pickedIds);
  } catch (err) {
    console.warn('[miya] 徽章名单没存上：', err?.message || err);
  }
}

/** 点一枚徽章：上面显示它的条件与进度。 */
function showBadgeDetail(a) {
  badgeDetailEl.replaceChildren();
  const name = document.createElement('div');
  name.className = 'detail-name';
  name.textContent = a.name;
  const tier = document.createElement('span');
  tier.className = `tier-chip tier-${a.tier || 'iron'}`;
  tier.textContent = tierLabel(a.tier);
  name.append(tier);
  const hint = document.createElement('div');
  hint.className = 'detail-hint';
  hint.textContent = a.hint;
  const state = document.createElement('div');
  state.className = 'detail-hint';
  state.textContent = progressText(a);
  badgeDetailEl.append(name, hint, state);
}

/** 从头图那条点进来：滚到那一枚并闪一下。 */
function focusBadge(id) {
  const cell = badgeGroupsEl.querySelector(`[data-badge="${id}"]`);
  if (!cell) return;
  cell.scrollIntoView({ block: 'center' });
  cell.classList.add('flash');
  setTimeout(() => cell.classList.remove('flash'), 1700);
  const a = achievementById.get(id);
  if (a) showBadgeDetail(a);
}


/**
 * 壁纸格子：点一下先放大看，大图里再选「设为书房电脑壁纸」或「设为桌面壁纸」。
 *
 * 用户自己上传的那张带一个删除按钮。
 */
function wallpaperCell(item, currentId) {
  const wrap = document.createElement('div');
  wrap.className = 'wallpaper-item';

  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = item.id === currentId ? 'wallpaper-cell on' : 'wallpaper-cell';
  cell.dataset.wallpaper = item.id;
  cell.title = item.label;
  const img = document.createElement('img');
  img.src = item.thumb || item.image || '';
  img.alt = '';
  img.addEventListener('error', () => {
    img.remove();
  });
  cell.appendChild(img);
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = item.label;
  cell.appendChild(name);
  cell.addEventListener('click', () => {
    openWallpaperPreview(item);
  });
  wrap.appendChild(cell);

  if (item.custom) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'appearance-del';
    del.textContent = '×';
    del.title = '删掉这个上传的壁纸';
    del.addEventListener('click', async () => {
      try {
        await window.pet?.growthDeleteWallpaper?.(item.id);
      } catch (err) {
        console.warn('[miya] 壁纸删除失败：', err?.message);
      }
    });
    wrap.appendChild(del);
  }
  return wrap;
}

/** 壁纸区末尾那个加号：挑一张本地图片。 */
function wallpaperUploadCell() {
  const wrap = document.createElement('div');
  wrap.className = 'wallpaper-item';

  const pick = document.createElement('button');
  pick.type = 'button';
  pick.className = 'wallpaper-upload';
  pick.title = '用本地图片当壁纸';

  const plus = document.createElement('span');
  plus.className = 'plus';
  plus.textContent = '+';
  pick.appendChild(plus);

  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = '上传';
  pick.appendChild(name);

  pick.addEventListener('click', async () => {
    try {
      await window.pet?.growthPickWallpaper?.();
    } catch (err) {
      console.warn('[miya] 壁纸上传失败：', err?.message);
    }
  });
  wrap.appendChild(pick);
  return wrap;
}

/** 壁纸：整份清单摆开，点一下看大图。 */
let wallpaperSig = '';
function wallpaperGrid(view) {
  const box = el('appearance-wallpapers');
  if (!box) return;
  const list = Array.isArray(view.appearance?.wallpapers) ? view.appearance.wallpapers : [];
  const current = view.wallpaper?.id || '';
  const sig = `${current}#${list.map((w) => w.id).join(',')}`;
  if (sig === wallpaperSig) return;
  wallpaperSig = sig;
  box.replaceChildren();
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有壁纸';
    box.appendChild(empty);
  }
  for (const item of list) box.appendChild(wallpaperCell(item, current));
  box.appendChild(wallpaperUploadCell());
}

/**
 * 形象区里的一个格子。
 *
 * `defaultThumb` 是「默认」那一格要画的图：头像组指着形象自己那张，
 * 头像框没有默认图（画一个虚线空框）。
 */
function appearanceCell(kind, id, label, image, selected, defaultThumb, custom) {
  const cell = document.createElement('div');
  cell.className = 'appearance-item square';
  if (selected) cell.classList.add('selected');

  const pick = document.createElement('button');
  pick.type = 'button';
  pick.className = 'appearance-pick';

  const thumb = document.createElement('span');
  thumb.className = 'thumb';
  const src = image || defaultThumb || '';
  if (src) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    thumb.appendChild(img);
  } else {
    thumb.classList.add('empty');
    thumb.textContent = '无';
  }
  pick.append(thumb);

  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = label;
  pick.append(name);

  pick.title = label;
  pick.addEventListener('click', () => {
    void window.pet?.growthSetAppearance?.(kind, id);
  });
  cell.appendChild(pick);

  if (custom) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'appearance-del';
    del.textContent = '×';
    del.title = '删掉这个上传的头像';
    del.addEventListener('click', async () => {
      try {
        await window.pet?.growthDeleteAvatar?.(id);
      } catch (err) {
        console.warn('[miya] 头像删除失败：', err?.message);
      }
    });
    cell.appendChild(del);
  }
  return cell;
}

/** 头像区末尾那个加号：挑一张本地图片。 */
function appearanceUploadCell() {
  const cell = document.createElement('div');
  cell.className = 'appearance-item';

  const pick = document.createElement('button');
  pick.type = 'button';
  pick.className = 'appearance-pick';
  pick.title = '用本地图片当头像';

  const thumb = document.createElement('span');
  thumb.className = 'thumb add';
  thumb.textContent = '+';
  pick.appendChild(thumb);

  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = '上传';
  pick.appendChild(name);

  pick.addEventListener('click', async () => {
    try {
      await window.pet?.growthPickAvatar?.();
    } catch (err) {
      console.warn('[miya] 头像上传失败：', err?.message);
    }
  });
  cell.appendChild(pick);
  return cell;
}

/** 一组外观的格子：默认那一格 + 已解锁的那些。 */
function appearanceGrid(box, kind, items, currentId, defaultLabel, defaultThumb) {
  box.replaceChildren();
  box.appendChild(appearanceCell(kind, '', defaultLabel, '', !currentId, defaultThumb, false));
  for (const item of items) {
    box.appendChild(
      appearanceCell(kind, item.id, item.label, item.image, currentId === item.id, '', item.custom),
    );
  }
  if (kind === 'avatar') box.appendChild(appearanceUploadCell());
}

/** 身份卡下面的形象区：头像、头像框、壁纸三组。 */
function renderAppearance(view) {
  const a = view.appearance || {};
  appearanceGrid(
    el('appearance-avatars'),
    'avatar',
    a.avatars || [],
    a.avatarId,
    '原头像',
    view.modelAvatar || '',
  );
  appearanceGrid(el('appearance-frames'), 'frame', a.frames || [], a.frameId, '无框', '');
  wallpaperGrid(view);
}

/** 形象区里那排小 tab：头像 / 头像框 / 壁纸。 */
function switchAppearanceTab(kind) {
  for (const btn of document.querySelectorAll('#appearance-tabs .subtab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.appear === kind));
  }
  el('appearance-avatars').hidden = kind !== 'avatar';
  el('appearance-frames').hidden = kind !== 'frame';
  el('appearance-wallpapers').hidden = kind !== 'wallpaper';
}

document.getElementById('appearance-tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.subtab');
  if (btn) switchAppearanceTab(btn.dataset.appear);
});

/** 日历当前显示哪个月。 */
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();

/** 总览里的打卡日历。打卡过的日子点一下，翻出那张卡片。 */
function renderCalendar(view) {
  const c = view.checkin || {};
  const records = Array.isArray(c.records) ? c.records : [];
  calStreakEl.textContent = String(c.streak || 0);
  calTotalEl.textContent = String(c.total || 0);
  renderTodayCard(view);
  calTitleEl.textContent = `${calYear} 年 ${calMonth + 1} 月`;

  const byDate = new Map(records.map((r) => [r.date, r]));
  const today = dateKey(Date.now());
  calGridEl.replaceChildren();
  for (const cell of monthGrid(calYear, calMonth, records.map((r) => r.date))) {
    const box = document.createElement('div');
    box.className = 'cal-cell';
    if (!cell.inMonth) box.classList.add('out');
    if (cell.checked) box.classList.add('on');
    if (cell.date === today) box.classList.add('today');
    const num = document.createElement('span');
    num.textContent = String(cell.day);
    const mark = document.createElement('i');
    mark.className = 'mark';
    box.append(num, mark);

    const events=journalDays[cell.date];
    if(events?.length||photos.some(p=>dateKey(p.at)===cell.date))box.classList.add('has-memory');
    box.addEventListener('click',()=>showDay(cell.date));
    const record = byDate.get(cell.date);
    if (record) {
      box.title = record.text;
      box.addEventListener('click', () => openCard(record));
      // 鼠标停在格子上就把那张图拉进缓存：接着点开就是立刻出图。
      box.addEventListener('mouseenter', () => preloadCardImage(cardImageUrl(cell.date)));
    }
    calGridEl.appendChild(box);
  }
}

/** 在线图拿不到时，从壁纸里随机抽一张。 */
function randomWallpaperImage(view) {
  const list = Array.isArray(view?.wallpapers) ? view.wallpapers : [];
  if (!list.length) return '';
  return list[Math.floor(Math.random() * list.length)].image || '';
}

/**
 * 今天的打卡卡片用的那张图。
 *
 * 图片地址只跟日期有关，所以此刻就能拉进缓存——
 * 用户点「打卡」时图早就躺在浏览器缓存里，立刻就出。
 */
function preloadTodayCardImage() {
  preloadCardImage(cardImageUrl(dateKey(Date.now())));
}

/** 打卡卡片：一张图配一句话。 */
function openCard(record) {
  if (!record) return;
  // 依次尝试：记录里那张 → 那天的在线图 → 随机一张壁纸。
  // 老存档里的图指向已经删掉的背景图，离线时在线图也拿不到。
  cardImages = [
    ...new Set(
      [record.image, cardImageUrl(record.date), randomWallpaperImage(lastView)].filter(Boolean),
    ),
  ];
  cardImageIndex = 0;
  if (cardImages.length) {
    cardImageEl.hidden = false;
    cardImageEl.src = cardImages[0];
  } else {
    cardImageEl.hidden = true;
  }
  cardTextEl.textContent = record.text || '';
  cardSourceEl.textContent = record.source || '';
  cardSourceEl.hidden = !record.source;
  modalEl.hidden = false;
}

// 这张裂了就换下一张；都裂了就只留那句话。
cardImageEl.addEventListener('error', () => {
  cardImageIndex += 1;
  if (cardImageIndex < cardImages.length) {
    cardImageEl.src = cardImages[cardImageIndex];
    return;
  }
  cardImageEl.hidden = true;
});

function closeCard() {
  modalEl.hidden = true;
}

el('card-close')?.addEventListener('click', closeCard);
modalEl?.addEventListener('click', (e) => {
  if (e.target === modalEl) closeCard();
});

/** 头像大图 + 换形象：点左上角头像打开。 */
function openAvatarLarge() {
  islandHome.closeActivity();
  islandHome.closeCloset();
  const src = avatarEl.getAttribute('src') || '';
  avatarLargeEl.src = src;
  avatarLargeEl.hidden = !src;
  const frame = avatarFrameEl.getAttribute('src') || '';
  avatarLargeFrameEl.src = frame;
  avatarLargeFrameEl.hidden = !frame;
  avatarModalEl.hidden = false;
  el('avatar-modal-close').focus();
}

function closeAvatarLarge() {
  avatarModalEl.hidden = true;
  if (currentSheet) sheetCloseEl.focus();
  else islandHome.focus();
}

el('avatar-wrap')?.addEventListener('click', openAvatarLarge);
el('avatar-modal-close')?.addEventListener('click', closeAvatarLarge);
avatarModalEl?.addEventListener('click', (e) => {
  if (e.target === avatarModalEl) closeAvatarLarge();
});

/**
 * 壁纸大图：看大图，并可「使用这张壁纸」「设为书房电脑壁纸」或「设为桌面壁纸」。
 */
function openWallpaperPreview(item) {
  if (!item) return;
  previewImageEl.src = item.image || '';
  previewImageEl.hidden = !item.image;
  previewOverlayEl.hidden = true;
  previewWrapEl.classList.remove('round', 'framed');
  previewLabelEl.textContent = item.label || '';
  previewActionsEl.replaceChildren();

  const useBtn = document.createElement('button');
  useBtn.type = 'button';
  useBtn.className = 'preview-btn use-wallpaper';
  useBtn.textContent = '使用这张壁纸';
  useBtn.addEventListener('click', async () => {
    const ok = await window.pet?.growthSetWallpaper?.(item.id);
    showToast(ok ? '壁纸换好了' : '换壁纸失败', Boolean(ok));
    if (ok) closePreview();
  });

  const desktopBtn = document.createElement('button');
  desktopBtn.type = 'button';
  desktopBtn.className = 'preview-btn icon-btn';
  desktopBtn.title = '设为桌面壁纸';
  desktopBtn.appendChild(iconSvg('monitor'));
  desktopBtn.addEventListener('click', async () => {
    try {
      await window.pet?.setDesktopWallpaper?.(item.image);
      showToast('设为壁纸成功', true);
    } catch (err) {
      console.warn('[miya] 设为桌面壁纸失败：', err?.message || err);
      showToast('设为壁纸失败', false);
    }
    closePreview();
  });

  const study=document.createElement('button');
  study.className='preview-btn study-wallpaper';
  study.textContent='设为书房电脑壁纸';
  study.onclick=async()=>{
    try{
      await islandHome.scene().studyWallpaper(item.image);
      closePreview();showToast('已更新书房电脑壁纸');
    }catch{showToast('书房电脑壁纸设置失败',false)}
  };
  previewActionsEl.append(useBtn,study,desktopBtn);
  previewModalEl.hidden = false;
}

function closePreview() {
  previewModalEl.hidden = true;
}

el('preview-close')?.addEventListener('click', closePreview);
previewModalEl?.addEventListener('click', (e) => {
  if (e.target === previewModalEl) closePreview();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  else if (document.querySelector('.miya-confirm')) document.querySelector('.miya-confirm button')?.click();
  else if (!modalEl.hidden) closeCard();
  else if (!noteModalEl.hidden) closeNote();
  else if (!avatarModalEl.hidden) closeAvatarLarge();
  else if (!previewModalEl.hidden) closePreview();
  else if (!itemModalEl.hidden) closeItem();
  else if (!sheetEl.hidden) closeSheet();
});

el('cal-prev')?.addEventListener('click', () => {
  calMonth -= 1;
  if (calMonth < 0) {
    calMonth = 11;
    calYear -= 1;
  }
  renderCalendar(lastView);
});

el('cal-next')?.addEventListener('click', () => {
  calMonth += 1;
  if (calMonth > 11) {
    calMonth = 0;
    calYear += 1;
  }
  renderCalendar(lastView);
});

/** 最近一次拿到的成长数据（翻月时要用）。 */
let lastView = null;


const openTheater = () => { closeSheet(); void window.pet.openTheater(); };
el('theater').onclick = openTheater;
el('stagePause').onclick=()=>window.pet.returnToIsland();
let theaterVisible = false, resumeDeck = false;
function syncTheater(){
  islandFrameEl.contentWindow?.island?.pauseTheater(theaterVisible);
}
window.pet.onTheater(on=>{
  if(on===theaterVisible)return;
  theaterVisible=on;
  el('stagePause').hidden=!on;
  const deck=el('deck');
  if(on){resumeDeck=!deck.paused;deck.pause();}
  else if(resumeDeck)void deck.play().catch(()=>{});
  syncTheater();
});
window.addEventListener('island-ready',syncTheater);
window.pet.onIslandMood(value=>islandFrameEl.contentWindow?.island?.setMood(value));
const islandHome = setupIsland({closeSheet, showToast, recent:()=> (journalDays[dateKey(Date.now())]||[]).slice(-3).join('、')});
window.addEventListener('island-activity', ({detail}) => {
  if (detail === 'theater') return openTheater();
  if (detail === 'wardrobe') void islandHome.openCloset();
  else if (detail === 'backpack') { if (currentSheet === 'backpack') closeSheet(); else showShelf('all'); }
  else if (detail === 'calendar' || detail === 'badges') { if (currentSheet === detail) closeSheet(); else openSheet(detail); }
  else if (['music','travel'].includes(detail)) openSheet(detail);
});
// 面板打开后焦点在小岛外层窗口，快捷键仍要能再次按下关闭（或切换）面板。
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.target instanceof Element && e.target.matches('input,select,textarea,[contenteditable]')) return;
  const scene = islandHome.scene();
  if (!scene?.keyCode) return;
  for (const [action, id] of [['diary', 'bookCalendar'], ['backpack', 'bookBackpack'], ['badges', 'bookBadges']]) {
    if (e.code !== scene.keyCode(action)) continue;
    const button = islandFrameEl?.contentDocument?.getElementById(id);
    if (!button) return;
    e.preventDefault();
    button.click();
    return;
  }
});
const turntable = setupTurntable({openSheet, closeSheet, closeItem, showToast, formatSeconds});

/** 已经见过的小玩意：用来判断哪一件是刚翻出来的。 */
let knownTrinkets = null;

/**
 * 画好感度与小玩意。
 *
 * 顶部那颗心悬停看亲密度；背包里只摆已经翻出来的那些。
 */
function renderAffection(view) {
  const aff = view?.affection;
  if (!aff) return;

  if (affectionTipStageEl) affectionTipStageEl.textContent = aff.stageName || '';
  if (affectionTipDetailEl) {
    affectionTipDetailEl.textContent = aff.max
      ? '已经是最亲近的时候了'
      : `离「${aff.nextName}」还差 ${Math.max(0, (aff.need || 0) - (aff.into || 0))} 点`;
  }
  if (affectionTipCountEl) {
    affectionTipCountEl.textContent = `小玩意 ${aff.foundCount || 0} / ${aff.total || 0}`;
  }
  if (affectionTipRuntimeEl) {
    affectionTipRuntimeEl.textContent = `陪伴 ${formatDuration(view.runtimeMs)}`;
  }

  if (backpackStageEl) backpackStageEl.textContent = aff.stageName || '';

  const trinkets = (Array.isArray(aff.trinkets) ? aff.trinkets : []).filter((t) => t.found);
  const foundIds = new Set(trinkets.map((t) => t.id));
  if (knownTrinkets) {
    for (const t of trinkets) {
      if (!knownTrinkets.has(t.id)) {
        showToast(`她在${t.place}翻出了「${t.label}」`);
      }
    }
  }
  knownTrinkets = foundIds;
}

/**
 * 旅游：全国地图、目的地与行程。
 *
 * 地图的省份边界是一份构建期做好的 SVG 路径（assets/travel/map.json），
 * 运行时只读它。点省份直接出发，悬停看去过哪儿了，盲盒替人挑地方。
 */

/** 地图数据：省份边界。 */
let travelMap = null;
/** 地图画过了没有。 */
let travelMapDrawn = false;
/** 省份的路径元素：省名 → 元素。 */
const travelProvincePaths = new Map();
/** 目的地清单。 */
let travelDestinations = [];
/** 路上的底图。 */
let travelRoads = [];
/** 正在进行的行程。 */
let travelTrip = null;
/** 点亮了的省：省名 → 去过的次数。 */
let travelVisited = {};
/** 现在悬停着的省。 */
let travelHovered = '';

/** 拉地图：一次就够。 */
async function loadTravelMap() {
  if (travelMap) return travelMap;
  try {
    const res = await fetch('/assets/travel/map.json');
    if (!res.ok) throw new Error(String(res.status));
    travelMap = await res.json();
  } catch {
    travelMap = null;
  }
  return travelMap;
}

/** 建一个 SVG 元素。 */
function svgEl(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/**
 * 地图缩放多少倍，字和线就跟着放大多少倍。
 *
 * SVG 会把整张图缩放到容器里，所以字号得按缩放比例换算，
 * 否则地图一小，省名就成了看不清的小字。
 */
function fitTravelMap() {
  if (!travelMapEl || !travelMap) return;
  const rect = travelMapEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const scale = Math.min(rect.width / travelMap.width, rect.height / travelMap.height);
  if (!scale) return;
  travelMapEl.style.setProperty('--travel-stroke', `${1.6 / scale}px`);
  travelMapEl.style.setProperty('--travel-label', `${Math.min(11.5, rect.width / 46) / scale}px`);
  travelMapEl.style.setProperty('--travel-halo', `${3.4 / scale}px`);
}

/** 画地图：路径只建一次，之后只改状态。 */
function drawTravelMap() {
  if (!travelMapEl || !travelMap) return;
  if (!travelMapDrawn) {
    travelMapEl.setAttribute('viewBox', `0 0 ${travelMap.width} ${travelMap.height}`);

    const land = svgEl('g', { class: 'travel-land' });
    travelMapEl.appendChild(land);

    for (const province of travelMap.provinces || []) {
      const path = svgEl('path', { d: (province.paths || []).join(' '), class: 'travel-prov' });
      path.dataset.name = province.name;
      path.addEventListener('mouseenter', () => {
        travelHovered = province.name;
        drawTravelMap();
      });
      path.addEventListener('mousemove', (e) => showTravelHover(province.name, e));
      path.addEventListener('mouseleave', () => {
        travelHovered = '';
        hideTravelHover();
        drawTravelMap();
      });
      path.addEventListener('click', () => void travelGo(province.name));
      land.appendChild(path);
      travelProvincePaths.set(province.name, path);
    }

    // Crowded labels use small offsets in the map's 1000 x 844 viewBox.
    const offsets = {
      北京: [-9,-9], 天津: [22,4], 河北: [9,0], 山西: [-18,2],
      上海: [15,-3], 江苏: [7,-13], 安徽: [-9,8], 浙江: [-3,11],
      甘肃: [11,5], 青海: [-20,-3], 广东: [0,-12], 澳门: [-17,19], 香港: [30,13],
    };
    for (const province of travelMap.provinces || []) {
      if (!province.center) continue;
      const [dx, dy] = offsets[province.name] || [0, 0];
      const text = svgEl('text', {
        x: province.center[0] + dx,
        y: province.center[1] + dy,
        class: 'travel-prov-label',
      });
      text.textContent = province.name;
      land.appendChild(text);
    }

    // 南海诸岛：右下角的小插图。
    const inset = travelMap.inset;
    if (inset) {
      const group = svgEl('g', { class: 'travel-inset' });
      group.appendChild(
        svgEl('rect', {
          x: inset.x,
          y: inset.y,
          width: inset.w,
          height: inset.h,
          rx: 4,
          class: 'travel-inset-frame',
        }),
      );
      for (const d of inset.islands || []) {
        group.appendChild(svgEl('path', { d, class: 'travel-inset-island' }));
      }
      for (const d of inset.lines || []) {
        group.appendChild(svgEl('path', { d, class: 'travel-inset-line' }));
      }
      travelMapEl.appendChild(group);
    }

    travelMapDrawn = true;
  }

  for (const [name, path] of travelProvincePaths) {
    const info = travelVisited?.[name];
    const spots = (info?.destinations || []).length;
    const total = travelDestinations.filter((d) => d.province === name).length;
    path.classList.toggle('visited', Boolean(info));
    path.classList.toggle('done', Boolean(total) && spots >= total);
    path.classList.toggle('current', travelTrip?.province === name);
    path.classList.toggle('hover', travelHovered === name);
  }
  if (travelMapEmptyEl) travelMapEmptyEl.hidden = Boolean(travelMap);
  fitTravelMap();
}

window.addEventListener('resize', fitTravelMap);

/** 悬停时浮在地图上的半透明卡片：去过几次、去过哪些景点。 */
function showTravelHover(name, e) {
  if (!travelHoverEl) return;
  const info = travelVisited?.[name];
  const count = info?.count || 0;
  const spots = (info?.destinations || [])
    .map((id) => travelDestinations.find((d) => d.id === id)?.name)
    .filter(Boolean);
  const total = travelDestinations.filter((d) => d.province === name).length;

  travelHoverEl.replaceChildren();

  const head = document.createElement('div');
  head.className = 'travel-hover-name';
  head.textContent = name;
  travelHoverEl.appendChild(head);

  const stat = document.createElement('div');
  stat.className = 'travel-hover-stat';
  stat.textContent = count
    ? `去过 ${count} 次 · ${spots.length}/${total} 个景点`
    : `还没去过 · ${total} 个景点`;
  travelHoverEl.appendChild(stat);

  if (spots.length) {
    const list = document.createElement('div');
    list.className = 'travel-hover-spots';
    list.textContent = spots.join(' · ');
    travelHoverEl.appendChild(list);
  }

  const hint = document.createElement('div');
  hint.className = 'travel-hover-hint';
  hint.textContent = travelTrip ? '已经在路上了' : '点这里出发';
  travelHoverEl.appendChild(hint);

  travelHoverEl.hidden = false;

  const wrap = travelMapEl?.parentElement;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const w = travelHoverEl.offsetWidth;
  const h = travelHoverEl.offsetHeight;
  const left = x + 16 + w > rect.width ? x - w - 16 : x + 16;
  const top = y + 16 + h > rect.height ? y - h - 16 : y + 16;
  travelHoverEl.style.left = `${Math.max(8, left)}px`;
  travelHoverEl.style.top = `${Math.max(8, top)}px`;
}

/** 收起悬停卡片。 */
function hideTravelHover() {
  if (travelHoverEl) travelHoverEl.hidden = true;
}

/** 问一句要不要：确定返回 true，取消返回 false。 */
function askConfirm(message, okText = '确定', cancelText = '再想想') {
  return new Promise((resolve) => {
    document.querySelector('.miya-confirm')?.remove();
    const mask = document.createElement('div');
    mask.className = 'miya-confirm';
    mask.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 1200;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--dp-scrim);
    `;
    const box = document.createElement('div');
    box.style.cssText = `
      max-width: 300px;
      padding: 16px 18px;
      border-radius: 14px;
      background: var(--dp-surface-2);
      border: 1px solid var(--dp-border);
      color: var(--dp-text);
      font-size: 14px;
      line-height: 1.6;
      box-shadow: var(--dp-shadow-strong);
    `;
    const text = document.createElement('div');
    text.textContent = message;
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 8px; justify-content: flex-end; margin-top: 14px;';

    const done = (value) => {
      mask.remove();
      resolve(value);
    };
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = cancelText;
    cancelBtn.style.cssText =
      'padding: 6px 14px; border-radius: 999px; border: 1px solid var(--dp-border); background: transparent; color: var(--dp-text); cursor: pointer;';
    cancelBtn.addEventListener('click', () => done(false));
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = okText;
    okBtn.style.cssText =
      'padding: 6px 14px; border-radius: 999px; border: none; background: var(--dp-accent); color: var(--dp-accent-ink); cursor: pointer;';
    okBtn.addEventListener('click', () => done(true));

    row.append(cancelBtn, okBtn);
    box.append(text, row);
    mask.appendChild(box);
    mask.addEventListener('click', (e) => {
      if (e.target === mask) done(false);
    });
    el('page').appendChild(mask);
    okBtn.focus();
  });
}

/** 出发去某个省：随机解锁那里的一个地点。 */
async function travelGo(province) {
  hideTravelHover();
  const ok = await askConfirm(`去${province}旅行？路上会给你发消息。`, '出发');
  if (!ok) return;
  const res = await window.pet?.travelStartProvince?.(province);
  if (res?.ok) {
    showToast(`出发去${res.destination?.province || province}的${res.destination?.name || ''}`);
  } else if (res?.reason === 'busy') {
    showToast('已经在路上了', false);
  } else {
    showToast('出发失败', false);
  }
}

/** 盲盒出行：随机一个省。 */
async function travelBlindBox() {
  const res = await window.pet?.travelStartBlindBox?.();
  if (res?.ok) {
    showToast(`盲盒出发：${res.destination?.province || ''}·${res.destination?.name || ''}`);
  } else if (res?.reason === 'busy') {
    showToast('已经在路上了', false);
  } else {
    showToast('盲盒没摇出来', false);
  }
}

/** 剩下多久：「1 小时 12 分钟」。 */
function travelRemainingText(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
  return `${minutes} 分钟`;
}

/** 画行程：在路上时显示进度、拍到的照片、记下的名句。 */
function renderTravelTrip() {
  // 地图后面的底图：当前去的那处景点的插画。
  const bg = travelTrip?.image ? `url("${travelTrip.image}")` : 'none';
  if (travelMapWrapEl) travelMapWrapEl.style.setProperty('--travel-bg', bg);
  // 人物脚下的底图：她正走在的那条路。
  const road = travelTrip?.road || travelRoads[0]?.image || '';
  if (travelStageBgEl) {
    travelStageBgEl.style.setProperty('--travel-stage-bg', road ? `url("${road}")` : 'none');
  }

  if (!travelTripEl) return;
  travelTripEl.replaceChildren();
  // 在路上就收起来：已经在路上了，不用再摇一次。
  if (travelBlindboxEl) travelBlindboxEl.hidden = Boolean(travelTrip);

  if (!travelTrip) {
    const idle = document.createElement('div');
    idle.className = 'travel-idle';
    const state = document.createElement('b');
    state.textContent = '还没出发';
    const hint = document.createElement('span');
    hint.textContent = '点地图上的一个省就出发；不想挑就用盲盒。';
    idle.append(state, hint);
    travelTripEl.appendChild(idle);
    return;
  }

  const card = document.createElement('div');
  card.className = 'travel-trip-card';

  const body = document.createElement('div');
  body.className = 'travel-trip-body';

  const title = document.createElement('div');
  title.className = 'travel-trip-title';
  title.textContent = `${travelTrip.province} · ${travelTrip.name}`;
  body.appendChild(title);

  const quotes = travelTrip.quotes || [];
  const left = document.createElement('div');
  left.className = 'travel-trip-left';
  left.textContent = quotes.length
    ? `还有 ${travelRemainingText(travelTrip.remaining)} · 「${quotes[quotes.length - 1].text}」`
    : `还有 ${travelRemainingText(travelTrip.remaining)}`;
  body.appendChild(left);

  const bar = document.createElement('div');
  bar.className = 'travel-trip-bar';
  const fill = document.createElement('i');
  fill.style.width = `${Math.round((travelTrip.ratio || 0) * 100)}%`;
  bar.appendChild(fill);
  body.appendChild(bar);

  const stop = document.createElement('button');
  stop.type = 'button';
  stop.className = 'travel-trip-stop';
  stop.textContent = '结束旅行';
  stop.addEventListener('click', async () => {
    const ok = await askConfirm('现在就回家？拍到的照片和说过的话会留成一篇笔记。', '回家');
    if (!ok) return;
    const res = await window.pet?.travelCancel?.();
    if (res?.ok) showToast('回来了');
    else showToast('结束失败', false);
  });
  const photos = travelTrip.photos || [];
  if (photos.length) {
    const wall = document.createElement('div');
    wall.className = 'travel-trip-photos';
    for (const p of photos.slice(-3)) {
      const thumb = document.createElement('img');
      thumb.src = p.url || '';
      thumb.alt = '';
      thumb.title = p.title || '';
      wall.appendChild(thumb);
    }
    body.appendChild(wall);
  }

  card.appendChild(body);
  card.appendChild(stop);
  travelTripEl.appendChild(card);
}

/** 画旅游页。 */
function renderTravel(view) {
  const tv = view?.travel;
  if (!tv) return;
  travelDestinations = Array.isArray(tv.destinations) ? tv.destinations : [];
  travelRoads = Array.isArray(tv.roads) ? tv.roads : [];
  travelTrip = tv.trip || null;
  travelVisited = tv.visited || {};
  if (travelStatProvinceEl) travelStatProvinceEl.textContent = String(tv.stats?.provinces ?? 0);
  if (travelStatTripEl) travelStatTripEl.textContent = String(tv.stats?.trips ?? 0);
  if (travelStatNoteEl) travelStatNoteEl.textContent = String(tv.stats?.notes ?? 0);
  void loadTravelMap().then(() => drawTravelMap());
  renderTravelTrip();
  renderTravelClips(view);
}

/** 左边那一栏：身上这套服装出门时的片，一次只放一片。 */
function renderTravelClips(view) {
  const box = el('travel-clips');
  if (!box) return;
  const list = Array.isArray(view?.travelClips) ? view.travelClips : [];
  // 内容没变就别重建：重建会把正在播的片从头再来一遍。
  const sig = list.map((c) => c.url).join('|');
  if (sig === travelClipsSig) return;
  travelClipsSig = sig;
  box.replaceChildren();
  for (const clip of list) {
    const item = document.createElement('figure');
    item.className = 'travel-clip';
    const video = document.createElement('video');
    video.src = clip.url || '';
    video.autoplay = true;
    video.loop = true;
    video.muted = true;
    video.setAttribute('playsinline', '');
    item.appendChild(video);
    box.appendChild(item);
  }
  showTravelClip(randomTravelClipIndex());
  startTravelClipTimer();
}

/** 随便挑一片：不跟刚放的那片重样。 */
function randomTravelClipIndex() {
  const items = travelClipItems();
  if (items.length < 2) return 0;
  const others = items.map((_, i) => i).filter((i) => i !== travelClipIndex);
  return others[Math.floor(Math.random() * others.length)];
}

/** 换一片：只有这片在放。 */
function showTravelClip(index) {
  const items = travelClipItems();
  if (!items.length) return;
  travelClipIndex = Math.max(0, Math.min(index, items.length - 1));
  items.forEach((item, i) => {
    const on = i === travelClipIndex;
    item.hidden = !on;
    const video = item.querySelector('video');
    if (!video) return;
    if (on && currentSheet === 'travel') void video.play().catch(() => {});
    else video.pause();
  });
}

/** 放完一片就换下一片，页面上一直在动。 */
function startTravelClipTimer() {
  clearInterval(travelClipTimer);
  travelClipTimer = setInterval(() => {
    if (currentSheet !== 'travel') return;
    if (travelClipItems().length < 2) return;
    showTravelClip(randomTravelClipIndex());
  }, 8000);
}

/** 旅游栏里那几段片。 */
function travelClipItems() {
  const box = el('travel-clips');
  return box ? Array.from(box.querySelectorAll('.travel-clip')) : [];
}

function travelClipVideos() {
  const box = el('travel-clips');
  return box ? Array.from(box.querySelectorAll('video')) : [];
}

function playTravelClips() {
  const items = travelClipItems();
  const video = items[travelClipIndex]?.querySelector('video');
  if (video) void video.play().catch(() => {});
}

function pauseTravelClips() {
  for (const video of travelClipVideos()) video.pause();
}

el('travel-blindbox')?.addEventListener('click', () => void travelBlindBox());

// 行程卡上的倒计时自己走：成长数据一分钟才推一次。
setInterval(() => {
  if (!travelTrip || !travelTripEl) return;
  const left = travelTripEl.querySelector('.travel-trip-left');
  if (!left) return;
  left.textContent = `还有 ${travelRemainingText(travelTrip.endsAt - Date.now())}`;
}, 30000);

/**
 * 背包：分类页签 + 可以拖着排的格子。
 *
 * 顺序存在存档里（`backpack.order`）：玩家拖出来的样子不会被重启冲掉。
 */

/** 背包里的东西：分类、名字、封面、音频或视频。 */
let backpackItems = [];
/** 玩家排的顺序：一串键。 */
let backpackOrder = [];
/** 现在看哪个分类。 */
let backpackCategory = 'all';
/** 垃圾桶不是一种东西，是丢进去的那些东西。 */
const TRASH_CATEGORY = 'trash';
/** 正在拖的那一件。 */
let draggingKey = '';
/** 上一次画出来的背包：内容没变就不重建格子。 */
let backpackSig = '';

/** 画背包。 */
function renderBackpack(view) {
  const bp = view?.backpack;
  if (!bp) return;
  backpackItems = Array.isArray(bp.items) ? bp.items : [];
  backpackOrder = Array.isArray(bp.order) ? [...bp.order] : [];
  syncBackpackOrder();
  if (backpackCountEl) {
    const available = backpackItems.filter((it) => it.category !== 'note' && it.category !== 'food' && it.category !== 'dish');
    const got = available.filter((it) => it.unlocked && !it.trashed).length;
    sheetEl.classList.toggle('small-pack', got <= 6);
    backpackCountEl.textContent = `${got} / ${available.length}`;
  }
  turntable.update(backpackItems);
  renderBackpackTabs();
  const sig = backpackSignature();
  if (sig === backpackSig) return;
  renderBackpackShelf();
  renderDiaryNotes();
}

/** 背包列表的标记：格子画出来的东西变了才重画。 */
function backpackSignature() {
  return backpackItems
    .map((it) => `${it.key}:${it.unlocked ? 1 : 0}:${it.trashed ? 1 : 0}:${it.equipped ? 1 : 0}:${it.count || 0}`)
    .join(',');
}

/** 还没排进顺序的东西（新解锁的）：补到末尾。 */
function syncBackpackOrder() {
  const known = new Set(backpackOrder);
  for (const it of backpackItems) {
    if (it.unlocked && !known.has(it.key)) {
      backpackOrder.push(it.key);
      known.add(it.key);
    }
  }
}

/** 分类页签：各类东西，外加垃圾桶。 */
function renderBackpackTabs() {
  if (!backpackTabsEl) return;
  const trashCount = backpackItems.filter((it) => it.trashed).length;
  const cats = [
    ...BACKPACK_CATEGORIES.filter((c) => c.id !== 'note'),
    ...(trashCount ? [{ id: TRASH_CATEGORY, label: '恢复旧藏品' }] : []),
  ];
  const activeId = backpackCategory;
  const bar = backpackTabsEl;
  bar.replaceChildren();
  for (const cat of cats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'backpack-tab';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(cat.id === activeId));
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      backpackCategory = cat.id;
      renderBackpackTabs();
      renderBackpackShelf();
      if (currentSheet !== 'backpack') openSheet('backpack');
    });
    bar.appendChild(btn);
  }
}

/** 当前分类下已经解锁的东西，按玩家排的顺序。 */
function backpackVisibleItems() {
  const pos = new Map(backpackOrder.map((key, i) => [key, i]));
  const list =
    backpackCategory === TRASH_CATEGORY
      ? backpackItems.filter((it) => it.trashed)
      : backpackItems.filter(
          (it) => it.unlocked && !it.trashed && (backpackCategory === 'all' ? it.category !== 'note' : it.category === backpackCategory),
        );
  return list.sort((a, b) => {
    const pa = pos.has(a.key) ? pos.get(a.key) : Infinity;
    const pb = pos.has(b.key) ? pos.get(b.key) : Infinity;
    if (pa !== pb) return pa - pb;
    return backpackOrder.indexOf(a.key) - backpackOrder.indexOf(b.key);
  });
}

/** 画背包：普通分类画格子，垃圾桶画一行一件的东西。 */
function renderBackpackShelf() {
  const list = backpackVisibleItems();
  backpackSig = backpackSignature();
  const gallery=el('snapshots');
  gallery.hidden=backpackCategory!=='photo'||!photos.length;
  gallery.replaceChildren();
  if(!gallery.hidden)showPhotos(gallery,photos);
  const inTrash = backpackCategory === TRASH_CATEGORY;
  el('pack-hint').textContent = inTrash ? '可还原到背包' : backpackCategory === 'record' ? '点击试听，可带去岛上听' : backpackCategory === 'dish' ? '点开一道菜，端给 Miya 或分给小猫' : '按住拖动可整理物品';
  if (backpackEmptyEl) {
    backpackEmptyEl.hidden = list.length > 0;
    const emptyHints = {
      food: '菜园、柑橘花房、南湾和潮池都能采到食材，带去厨房下锅。',
      dish: '去小岛的厨房挑两到三样食材下锅，做好的菜会收在这里。',
      record: '从 2 级开始收集唱片，先去听听《潮汐来信》吧。',
      photo: '从 2 级开始，升级就能收到 Miya 的照片。',
      trinket: '多陪陪 Miya，好感度提升时，她会发现新的小玩意。',
      outfit: '打开衣橱，看看下一套服装的解锁等级。',
      decor: '木屋装饰会随等级解锁，先在木屋里换上已解锁的风格吧。',
      trash: '垃圾桶里没有东西',
    };
    const recoverable = backpackItems.some(it => it.trashed && it.category === backpackCategory);
    backpackEmptyEl.textContent = recoverable
      ? '可以从垃圾桶还原已收集的物品。'
      : (emptyHints[backpackCategory] || '背包里还什么都没有');
    const shortcut = !recoverable && { record: ['music', '去听歌'] }[backpackCategory];
    if (!list.length && shortcut) {
      const button = document.createElement('button');
      button.textContent = shortcut[1];
      button.onclick = () => openSheet(shortcut[0]);
      backpackEmptyEl.append(button);
    }
    el('pack-hint').hidden = !list.length;
  }
  if (trinketShelfEl) {
    trinketShelfEl.hidden = inTrash;
    trinketShelfEl.replaceChildren();
  }
  if (trashListEl) {
    trashListEl.hidden = !inTrash;
    trashListEl.replaceChildren();
  }
  if (inTrash) {
    renderTrashList(list);
    return;
  }
  if (!trinketShelfEl) return;
  for (const it of list) {
    const cell = document.createElement('div');
    cell.className = 'trinket-cell';

    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'trinket-slot';
    slot.title = it.label;
    if (it.equipped) slot.classList.add('equipped');
    slot.draggable = true;
    slot.dataset.key = it.key;
    slot.dataset.kind = it.category;

    const img = document.createElement('img');
    img.src = it.image;
    img.alt = '';
    img.draggable = false;
    slot.appendChild(img);

    if (it.count) {
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = '×' + it.count;
      slot.appendChild(count);
    }

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = it.label;
    slot.appendChild(name);

    slot.addEventListener('click', () => openItem(it));
    slot.addEventListener('dragstart', (e) => {
      draggingKey = it.key;
      slot.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', it.key);
    });
    slot.addEventListener('dragend', () => {
      draggingKey = '';
      slot.classList.remove('dragging');
    });
    slot.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      slot.classList.add('drop');
    });
    slot.addEventListener('dragleave', () => slot.classList.remove('drop'));
    slot.addEventListener('drop', (e) => {
      e.preventDefault();
      slot.classList.remove('drop');
      moveBackpackItem(draggingKey, it.key);
    });
    cell.appendChild(slot);

    if (it.category !== 'food' && it.category !== 'dish') {
      const trash = document.createElement('button');
      trash.type = 'button';
      trash.className = 'trinket-trash';
      trash.title = '收进垃圾桶';
      trash.appendChild(iconSvg('trash'));
      trash.addEventListener('click', async () => {
        const res = await window.pet?.growthTrashItem?.(it.key);
        if (!res?.ok) showToast('收不进垃圾桶', false);
      });
      cell.appendChild(trash);
    }

    trinketShelfEl.appendChild(cell);
  }
}

/** 垃圾桶里的一行：拿回来，或者（不是内置的）彻底丢掉。 */
function renderTrashList(list) {
  if (!trashListEl) return;
  for (const it of list) {
    const row = document.createElement('div');
    row.className = 'trash-row';

    if (it.image) {
      const thumb = document.createElement('img');
      thumb.className = 'trash-thumb';
      thumb.src = it.image;
      thumb.alt = '';
      thumb.addEventListener('click', () => openItem(it));
      row.appendChild(thumb);
    }

    const name = document.createElement('span');
    name.className = 'trash-name';
    name.textContent = it.label;
    name.addEventListener('click', () => openItem(it));
    row.appendChild(name);

    const restore = document.createElement('button');
    restore.type = 'button';
    restore.className = 'trash-btn';
    restore.textContent = '拿回来';
    restore.addEventListener('click', () => void restoreFromTrash(it));
    row.appendChild(restore);

    if (!it.builtin) {
      const purge = document.createElement('button');
      purge.type = 'button';
      purge.className = 'trash-btn trash-btn--danger';
      purge.textContent = '彻底丢弃';
      purge.addEventListener('click', () => void purgeFromTrash(it));
      row.appendChild(purge);
    }

    trashListEl.appendChild(row);
  }
}

/** 从垃圾桶里拿回来。 */
async function restoreFromTrash(it) {
  const res = await window.pet?.growthRestoreItem?.(it.key);
  showToast(res?.ok ? '拿回来了' : '拿不回来', Boolean(res?.ok));
}

/** 彻底丢掉一件东西：连文件一起删。 */
async function purgeFromTrash(it) {
  const ok = await askConfirm(`彻底丢掉「${it.label}」？删掉就找不回来了。`, '丢掉');
  if (!ok) return;
  const res = await window.pet?.growthPurgeItem?.(it.key);
  showToast(res?.ok ? '彻底丢掉了' : '丢不掉', Boolean(res?.ok));
}

/** 把一件拖到另一件前面。 */
function moveBackpackItem(fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  const keys = backpackVisibleItems().map((it) => it.key);
  const from = keys.indexOf(fromKey);
  const to = keys.indexOf(toKey);
  if (from < 0 || to < 0) return;
  keys.splice(to, 0, keys.splice(from, 1)[0]);
  applyBackpackOrder(keys);
}

/** 把新的顺序写回存档。 */
async function applyBackpackOrder(visibleKeys) {
  const visible = new Set(visibleKeys);
  const slots = [];
  backpackOrder.forEach((key, i) => {
    if (visible.has(key)) slots.push(i);
  });
  visibleKeys.forEach((key, i) => {
    if (slots[i] !== undefined) backpackOrder[slots[i]] = key;
  });
  renderBackpackShelf();
  await window.pet?.growthSetBackpackOrder?.([...backpackOrder]);
}

/** 一键整理：按分类分组，同类按得到的时间。 */
async function tidyBackpack() {
  const unlocked = backpackItems.filter((it) => it.unlocked);
  const foundAt = new Map(unlocked.map((it) => [it.key, it.unlockedAt || 0]));
  backpackOrder = sortBackpackKeys(unlocked, foundAt);
  renderBackpackShelf();
  await window.pet?.growthSetBackpackOrder?.([...backpackOrder]);
  showToast('整理好了');
}

/** 打开一件东西。 */
function openItem(it) {
  if (!itemModalEl) return;
  if (it.category === 'note') {
    openNote(it);
    return;
  }
  openedItem = it;
  const display=el('display-item');
  display.hidden=!it.image||!['trinket','photo','record'].includes(it.category);
  const scene=islandHome.scene();
  const start=wall=>{
    if(!scene?.beginPlacement(it.image,wall,it.category)){showToast('请先结束当前活动或拍摄',false);return}
    closeItem();closeSheet();
  };
  display.onclick=()=>start(false);
  el('hang-item').hidden=it.category!=='photo';
  el('hang-item').onclick=()=>start(true);
  const isFood = it.category === 'food' || it.category === 'dish';
  el('remove-item').hidden=isFood||!scene?.isPlaced(it.image);
  el('remove-item').onclick=()=>{scene.removePlacement(it.image);closeItem();showToast('已收回收藏')};
  const isRecord = it.category === 'record';
  itemCardEl?.classList.toggle('item-card--wide', it.category === 'photo');
  itemCardEl?.classList.toggle('item-card--record', isRecord);
  itemCardEl?.classList.toggle('item-card--cover', false);
  itemCardEl?.style.setProperty('--item-cover', it.cover ? `url("${it.cover}")` : 'none');
  itemImageEl.src = isRecord ? (it.cover || it.image) : it.image;
  itemImageEl.hidden = false;
  clearItemVideo();
  if (isRecord && it.video) {
    itemVideoEl.src = it.video;
    itemVideoEl.poster = it.poster || '';
    if (it.reverseVideo) {
      itemVideoRevEl.src = it.reverseVideo;
      itemVideoRevEl.poster = it.poster || '';
    }
    showItemVideo(itemVideoEl);
    void itemVideoEl.play().catch(() => {});
  }
  itemAudioEl.pause();
  itemAudioEl.removeAttribute('src');
  itemPlayerEl.hidden = true;
  if (isRecord && it.mediaType === 'audio' && it.media) {
    itemAudioEl.src = it.media;
    itemPlayerEl.hidden = false;
    resetItemPlayer();
    // 打开就直接放起来：点一下才响太不像「挑一张唱片来听」。
    void itemAudioEl.play().then(() => updateItemPlayerIcon()).catch(() => {});
  }
  el('take-record').dataset.key = it.key;
  itemToolsEl.hidden = !isRecord;
  if (isRecord) {
    setIcon(itemCoverToggleEl, 'image');
    setIcon(itemPlaylistEl, 'list');
  }
  itemNameEl.textContent = it.label;
  itemWordEl.textContent = it.word || '';
  itemDateEl.textContent = it.unlockedAt ? `${dateKey(it.unlockedAt)} 得到` : '';
  const isOutfit = it.category === 'outfit';
  const isDecor = it.category === 'decor';
  if (itemWearEl) {
    itemWearEl.hidden = !(isOutfit || isDecor);
    itemWearEl.textContent = isDecor ? '前往木屋' : '前往衣柜';
    itemWearEl.disabled = false;
    itemWearEl.dataset.outfitId = isOutfit ? it.id : '';
    itemWearEl.dataset.styleIndex = isDecor ? String(it.styleIndex ?? 0) : '';
  }
  if (foodActionsEl) {
    foodActionsEl.hidden = !isFood;
    serveMiyaEl.hidden = it.category !== 'dish';
    serveCatEl.hidden = it.category !== 'dish';
    serveMiyaEl.textContent = '端给 ' + (lastView?.personaName || personaText('{name}'));
  }
  itemModalEl.hidden = false;
}

function clearItemVideo(){
  for(const video of [itemVideoEl,itemVideoRevEl]){
    if(!video)continue;
    video.hidden=true;
    video.pause();
    video.removeAttribute('poster');
    video.removeAttribute('src');
    video.load();
  }
}
function closeItem() {
  if (!itemModalEl) return;
  openedItem = null;
  itemAudioEl.pause();
  clearItemVideo();
  itemModalEl.hidden = true;
}

/** 把一道菜端出去：给 Miya，或者分给小猫。 */
async function serveFood(who) {
  const it = openedItem;
  if (!it) return;
  const res = await window.pet?.growthFoodServe?.(it.id, who);
  if (openedItem !== it) return;
  if (!res?.ok) {
    showToast(res?.reason === 'refused' ? '小猫闻了闻，走开了' : '端不出去', false);
    return;
  }
  const name = lastView?.personaName || personaText('{name}');
  closeItem();
  remember(who === 'cat' ? '分菜给小猫' : '给 Miya 端菜');
  if (who === 'cat') showToast(`小猫吃得很香 · 亲密度 +${res.heart}`);
  else showToast(res.heart > 0 ? `${name} 尝了「${it.label}」· 亲密度 +${res.heart}` : `${name} 尝了「${it.label}」· 一言难尽`);
}

/** 丢掉一份食材或一道菜。 */
async function discardFood() {
  const it = openedItem;
  if (!it) return;
  if (!(await askConfirm(`丢掉${it.count > 1 ? '一份' : ''}「${it.label}」？`, '丢掉'))) return;
  if (openedItem !== it) return;
  const res = await window.pet?.growthFoodDiscard?.(it.key);
  if (openedItem !== it) return;
  if (!res?.ok) {
    showToast('丢不掉', false);
    return;
  }
  closeItem();
  showToast(it.count > 1 ? '丢掉了一份' : '丢掉了');
}

serveMiyaEl?.addEventListener('click', () => void serveFood('miya'));
serveCatEl?.addEventListener('click', () => void serveFood('cat'));
discardFoodEl?.addEventListener('click', () => void discardFood());

/** 秒 → 分:秒。 */
function formatSeconds(value) {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 进度条归零、按钮回到「播放」。 */
function resetItemPlayer() {
  if (itemPlayerFillEl) itemPlayerFillEl.style.width = '0%';
  if (itemPlayerTimeEl) itemPlayerTimeEl.textContent = '0:00';
  updateItemPlayerIcon();
}

/** 播放键的图标跟着实际状态走。 */
function updateItemPlayerIcon() {
  const playing = itemAudioEl && !itemAudioEl.paused && !itemAudioEl.ended;
  setIcon(itemPlayerToggleEl, playing ? 'pause' : 'play');
  if (itemPlayerToggleEl) itemPlayerToggleEl.title = playing ? '暂停' : '播放';
}

/** 进度条与时间跟着播放头走。 */
function updateItemPlayerProgress() {
  const dur = Number(itemAudioEl?.duration) || 0;
  const at = Number(itemAudioEl?.currentTime) || 0;
  if (itemPlayerFillEl) {
    itemPlayerFillEl.style.width = dur > 0 ? `${Math.min(100, (at / dur) * 100)}%` : '0%';
  }
  if (itemPlayerTimeEl) {
    itemPlayerTimeEl.textContent = dur > 0 ? `${formatSeconds(at)} / ${formatSeconds(dur)}` : formatSeconds(at);
  }
}

/**
 * 旅行笔记：一本手账。
 *
 * 顶上是大图，下面是这一趟拍到的照片、摘下的名句、正文，
 * 最后是路上随口记下的那几句。
 */
function openNote(it) {
  if (!noteModalEl) return;
  if (noteCoverImageEl) noteCoverImageEl.src = it.image || '';
  if (noteTitleEl) noteTitleEl.textContent = it.label || '';
  if (noteMetaEl) {
    const parts = [it.place || '', it.unlockedAt ? dateKey(it.unlockedAt) : ''].filter(Boolean);
    noteMetaEl.textContent = parts.join(' · ');
  }

  const photos = Array.isArray(it.photos) ? it.photos : [];
  if (notePhotosEl) notePhotosEl.hidden = photos.length === 0;
  if (notePhotoWallEl) {
    notePhotoWallEl.replaceChildren();
    for (const p of photos) {
      const img = document.createElement('img');
      img.src = p.url || '';
      img.alt = '';
      img.title = p.title || '';
      notePhotoWallEl.appendChild(img);
    }
  }

  const quotes = Array.isArray(it.quotes) ? it.quotes : [];
  if (noteQuotesEl) noteQuotesEl.hidden = quotes.length === 0;
  if (noteQuoteListEl) {
    noteQuoteListEl.replaceChildren();
    for (const q of quotes) {
      const block = document.createElement('blockquote');
      block.className = 'note-quote';
      const text = document.createElement('p');
      text.textContent = q.text || '';
      block.appendChild(text);
      if (q.source) {
        const source = document.createElement('cite');
        source.textContent = `—— ${q.source}`;
        block.appendChild(source);
      }
      noteQuoteListEl.appendChild(block);
    }
  }

  if (noteTextEl) noteTextEl.textContent = it.word || '';
  if (noteBodyEl) noteBodyEl.hidden = !it.word;

  const lines = Array.isArray(it.lines) ? it.lines : [];
  if (noteLinesEl) noteLinesEl.hidden = lines.length === 0;
  if (noteLineListEl) {
    noteLineListEl.replaceChildren();
    for (const line of lines) {
      const p = document.createElement('p');
      p.textContent = line;
      noteLineListEl.appendChild(p);
    }
  }

  const trinkets = Array.isArray(it.trinkets) ? it.trinkets : [];
  if (noteTrinketsEl) noteTrinketsEl.hidden = trinkets.length === 0;
  if (noteTrinketListEl) {
    noteTrinketListEl.replaceChildren();
    for (const t of trinkets) {
      const row = document.createElement('div');
      row.className = 'note-trinket';
      const img = document.createElement('img');
      img.src = t.image || '';
      img.alt = '';
      row.appendChild(img);
      const text = document.createElement('div');
      text.className = 'note-trinket-text';
      const name = document.createElement('b');
      name.textContent = t.label || '';
      const where = document.createElement('i');
      where.textContent = t.place ? `在${t.place}捡到的` : '';
      text.append(name, where);
      row.appendChild(text);
      noteTrinketListEl.appendChild(row);
    }
  }

  noteModalEl.hidden = false;
}

function closeNote() {
  if (!noteModalEl) return;
  noteModalEl.hidden = true;
}

el('note-close')?.addEventListener('click', closeNote);
noteModalEl?.addEventListener('click', (e) => {
  if (e.target === noteModalEl) closeNote();
});

el('item-close')?.addEventListener('click', closeItem);
itemModalEl?.addEventListener('click', (e) => {
  if (e.target === itemModalEl) closeItem();
});

itemAudioEl?.addEventListener('timeupdate', updateItemPlayerProgress);
itemAudioEl?.addEventListener('loadedmetadata', updateItemPlayerProgress);
itemAudioEl?.addEventListener('play', updateItemPlayerIcon);
itemAudioEl?.addEventListener('pause', updateItemPlayerIcon);
itemAudioEl?.addEventListener('ended', updateItemPlayerIcon);

itemPlayerToggleEl?.addEventListener('click', () => {
  if (!itemAudioEl) return;
  if (itemAudioEl.paused) void itemAudioEl.play().catch(() => {});
  else itemAudioEl.pause();
});

itemPlayerTrackEl?.addEventListener('click', (e) => {
  const dur = Number(itemAudioEl?.duration) || 0;
  if (!dur) return;
  const rect = itemPlayerTrackEl.getBoundingClientRect();
  const ratio = (e.clientX - rect.left) / (rect.width || 1);
  itemAudioEl.currentTime = Math.min(dur, Math.max(0, ratio * dur));
});

/** 背景换成封面：片子收到左下角的小框里，封面铺满整张卡。 */
itemCoverToggleEl?.addEventListener('click', () => {
  const coverMode = !itemCardEl?.classList.contains('item-card--cover');
  itemCardEl?.classList.toggle('item-card--cover', coverMode);
  if (itemCoverToggleEl) {
    itemCoverToggleEl.title = coverMode ? '用背景片' : '用封面当背景';
    setIcon(itemCoverToggleEl, coverMode ? 'video' : 'image');
  }
});

/** 把这张唱片加进音乐播放器的歌单。 */
itemPlaylistEl?.addEventListener('click', async () => {
  const it = openedItem;
  if (!it) return;
  const res = await window.pet?.growthAddRecordToPlaylist?.(it.key);
  showToast(res?.ok ? '加到「Miya的唱片」了' : res?.message || '加不进去', Boolean(res?.ok));
});
itemWearEl?.addEventListener('click', () => {
  const outfitId = itemWearEl.dataset.outfitId || '';
  const styleIndex = itemWearEl.dataset.styleIndex;
  if (outfitId) {
    closeItem();
    islandHome.openCloset(outfitId);
    return;
  }
  if (styleIndex !== '' && styleIndex != null) {
    closeItem();
    closeSheet();
    islandHome.scene()?.openDecor(Number(styleIndex));
  }
});
backpackTidyEl?.addEventListener('click', () => void tidyBackpack());

/**
 * 唱片的背景片：正放完接倒放，倒放完再接正放。
 *
 * 循环播放会在片尾跳回首帧，画面闪一下；倒放片的首帧就是正放片的尾帧，
 * 接起来没有那个断点。
 */
function showItemVideo(active) {
  itemVideoEl.hidden=active!==itemVideoEl;
  itemVideoRevEl.hidden=active!==itemVideoRevEl;
  if (itemVideoEl) itemVideoEl.style.zIndex = active === itemVideoEl ? '1' : '0';
  if (itemVideoRevEl) itemVideoRevEl.style.zIndex = active === itemVideoRevEl ? '1' : '0';
}

function onItemVideoEnded(e) {
  if(openedItem?.category!=='record'||e.currentTarget.hidden)return;
  const v = e.currentTarget;
  if (v === itemVideoEl) {
    // 正放完了：接倒放片。
    if (itemVideoRevEl?.getAttribute('src')) {
      showItemVideo(itemVideoRevEl);
      itemVideoRevEl.currentTime = 0;
      void itemVideoRevEl.play().catch(() => {});
      return;
    }
    itemVideoEl.currentTime = 0;
    void itemVideoEl.play().catch(() => {});
    return;
  }
  // 倒放完了：回到正放片。
  itemVideoEl.currentTime = 0;
  showItemVideo(itemVideoEl);
  void itemVideoEl.play().catch(() => {});
}

itemVideoEl?.addEventListener('ended', onItemVideoEnded);
itemVideoRevEl?.addEventListener('ended', onItemVideoEnded);

/** 把一份成长数据画到页面上。 */
function render(view) {
  if (!view) return;
  lastView = view;
  const name = view.personaName || personaText('{name}');
  nameEl.textContent = name;
  if (view.avatar) avatarEl.src = view.avatar;
  const frame = view.appearance?.frame || '';
  avatarFrameEl.src = frame;
  avatarFrameEl.hidden = !frame;
  levelEl.textContent = `Lv.${view.level || 1}`;

  // 还没打卡时，日记按钮上亮一颗红点提示。
  syncDiaryDot();
  preloadTodayCardImage();

  pickedIds = Array.isArray(view.badgePicks) ? [...view.badgePicks] : [];
  renderUnlockedBadges(view);
  renderBadges(view);
  renderAppearance(view);
  renderCalendar(view);
  renderTravel(view);
  renderAffection(view);
  el('resident-name').textContent = name;
  el('resident-stage').textContent = levelEl.textContent + '  ·  ' + (view.affection?.stageName || '岛民');
  el('resident-time').textContent = '已陪伴 ' + formatDuration(view.runtimeMs);
  if (!avatarModalEl.hidden) {
    avatarLargeEl.src = avatarEl.src;
    avatarLargeFrameEl.src = frame;
    avatarLargeFrameEl.hidden = !frame;
  }
  renderBackpack(view);

}

async function load() {
  try {
    render(await window.pet?.growthView?.());
  } catch (err) {
    console.warn('[miya] 成长数据读取失败：', err?.message);
  }
}

load();
window.pet?.onGrowthData?.((view) => render(view));

/** 日记按钮在岛屿 iframe 里：悬停时预载今天的卡片图。 */
function bindDiaryHover() {
  const diary = islandFrameEl?.contentDocument?.getElementById('bookCalendar');
  if (!diary || diary.dataset.hoverBound) return;
  diary.dataset.hoverBound = '1';
  diary.addEventListener('mouseenter', preloadTodayCardImage);
}

/** 日记按钮的红点：今天还没打卡时亮着。 */
function syncDiaryDot() {
  const canCheckin = Boolean(lastView?.checkin?.canCheckin);
  const doc = islandFrameEl?.contentDocument;
  const diary = doc?.getElementById('bookCalendar');
  if (diary) {
    diary.classList.toggle('has-checkin', canCheckin);
    diary.title = canCheckin ? '日记 · 今日待打卡' : '日记';
    diary.setAttribute('aria-label', canCheckin ? '日记（今日待打卡）' : '日记');
  }
  try {
    islandFrameEl?.contentWindow?.dispatchEvent(new CustomEvent('island-book-checkin', { detail: canCheckin }));
  } catch {}
  bindDiaryHover();
}
window.addEventListener('island-ready', () => { bindDiaryHover(); syncDiaryDot(); });
islandFrameEl?.addEventListener('load', () => { applyThemeToFrame(islandFrameEl); bindDiaryHover(); syncDiaryDot(); });

/** 今天还没打卡就打一次，并把今天的卡片翻出来。 */
async function checkinToday() {
  if (checkinBusy) return;
  if (!lastView) await load();
  if (!lastView?.checkin?.canCheckin) return;
  checkinBusy = true;
  try {
    const res = await window.pet?.growthCheckin?.();
    if (res?.view) render(res.view);
    else await load();
    const today = dateKey(Date.now());
    const record = (lastView?.checkin?.records || []).find((r) => r.date === today);
    if (record) openCard(record);
  } catch (err) {
    console.warn('[miya] 打卡失败：', err?.message);
  } finally {
    checkinBusy = false;
    syncDiaryDot();
  }
}
