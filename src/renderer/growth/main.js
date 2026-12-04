import { bindTheme } from '../ui/theme.js';
import { initPersonaName, personaText } from '../ui/persona.js';
import { hydrateIcons, iconSvg } from '../ui/icons.js';
import { createDrawer } from '../ui/drawer.js';
import { BADGE_TIERS, monthGrid, dateKey } from '../../shared/growth.js';
import { cardImageUrl } from '../../shared/cardImage.js';
import { preloadCardImage } from './cardImageCache.js';
import { nextHouseClip } from '../../shared/house.js';
import { BADGE_IMG, BADGE_GROUPS } from './badges.js';
import { BACKPACK_CATEGORIES, sortBackpackKeys } from '../../shared/backpack.js';

const el = (id) => document.getElementById(id);

/** 右下角壁纸提示 */
function showToast(message, isSuccess = true) {
  // 移除旧的 toast（如果存在）
  const oldToast = document.querySelector('.miya-toast');
  if (oldToast) oldToast.remove();

  // 创建新的 toast
  const toast = document.createElement('div');
  toast.className = 'miya-toast';
  toast.role = 'alert';
  toast.style.cssText = `
    position: fixed;
    right: 14px;
    bottom: 14px;
    z-index: 1000;
    padding: 8px 12px;
    border-radius: 20px;
    background: var(--dp-surface-2);
    border: 1px solid var(--dp-border);
    color: var(--dp-text);
    font-size: 13px;
    min-width: 200px;
    box-shadow: 0 4px 12px -4px var(--dp-shadow-strong);
    display: flex;
    align-items: center;
    gap: 6px;
    transform: translateY(100px);
    opacity: 0;
    transition: transform 0.3s ease, opacity 0.3s ease;
  `;

  const symbol = isSuccess ? '✅' : '❌';
  toast.innerHTML = `${symbol}<span class="toast-message" style="flex: 1;">${message}</span>`;

  document.body.appendChild(toast);

  // 显示动画
  requestAnimationFrame(() => {
    toast.style.transform = 'translateY(0)';
    toast.style.opacity = '1';
  });

  // 自动隐藏
  const timer = setTimeout(() => {
    toast.style.transform = 'translateY(100px)';
    toast.style.opacity = '0';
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
const portraitEl = el('portrait');
const portraitCardEl = el('portrait-card');
const wallpaperEl = el('wallpaper');
const nameEl = el('name');
const levelEl = el('level');
const ageEl = el('age');
const runtimeEl = el('runtime');
const quoteEl = el('quote');
const unlockedEl = el('unlocked-badges');
const checkinBtn = el('checkin');
const badgeDetailEl = el('badge-detail');
const badgeGroupsEl = el('badge-groups');
const collectionEl = el('collection-body');
const calGridEl = el('cal-grid');
const calTitleEl = el('cal-title');
const calStreakEl = el('cal-streak');
const calTotalEl = el('cal-total');
const modalEl = el('card-modal');
const cardImageEl = el('card-image');
const cardTextEl = el('card-text');
const cardSourceEl = el('card-source');
const houseVideoEl = el('house-video');
const houseVideoNextEl = el('house-video-next');
const houseEmptyEl = el('house-empty');
const houseRoomsEl = el('house-rooms');
const houseAwayEl = el('house-away');
const houseClipImageEl = el('house-clip-image');
const houseClipModeImageEl = el('house-clip-mode-image');
const houseClipModeVideoEl = el('house-clip-mode-video');
const houseClipSetWallpaperEl = el('house-clip-set-wallpaper');
const previewModalEl = el('preview-modal');
const previewWrapEl = el('preview-wrap');
const previewImageEl = el('preview-image');
const previewOverlayEl = el('preview-overlay');
const previewLabelEl = el('preview-label');
const previewActionsEl = el('preview-actions');
const overviewSetWallpaperEl = el('overview-set-wallpaper');
const houseSetWallpaperEl = el('house-set-wallpaper');
const houseClipModalEl = el('house-clip-modal');
const houseClipVideoEl = el('house-clip-video');
const houseClipLabelEl = el('house-clip-label');
const affectionTipStageEl = el('affection-tip-stage');
const affectionTipDetailEl = el('affection-tip-detail');
const affectionTipCountEl = el('affection-tip-count');
const backpackStageEl = el('backpack-stage');
const backpackCountEl = el('backpack-count');
const backpackEmptyEl = el('backpack-empty');
const trinketShelfEl = el('trinket-shelf');
const backpackTabsEl = el('backpack-tabs');
const backpackTidyEl = el('backpack-tidy');
const travelMapEl = el('travel-map');
const travelMapEmptyEl = el('travel-map-empty');
const travelTripEl = el('travel-trip');
const travelProvinceEl = el('travel-province');
const travelDestinationsEl = el('travel-destinations');
const travelCountEl = el('travel-count');
const itemModalEl = el('item-modal');
const itemCardEl = el('item-card');
const itemImageEl = el('item-image');
const itemVideoEl = el('item-video');
const itemVideoRevEl = el('item-video-rev');
const itemAudioEl = el('item-audio');
const itemNameEl = el('item-name');
const itemWordEl = el('item-word');
const itemDateEl = el('item-date');
const itemPhotoEl = el('item-photo');

initPersonaName();
bindTheme(window.pet);
hydrateIcons();

/** 总览页的壁纸：用户在「藏品 → 壁纸」里挑的那张。 */
function renderWallpaper(view) {
  if (!wallpaperEl) return;
  const image = view?.wallpaper?.image || '';
  wallpaperEl.style.backgroundImage = image ? `url("${image}")` : '';
}

// 标题栏那个 ✕：关掉这一扇窗。
el('win-close')?.addEventListener('click', () => {
  void window.pet?.closeWindow?.();
});

/**
 * 换形象的抽屉：跟插件那边弹出的是同一种（右侧滑出，带一层蒙版）。
 *
 * 抽屉盖住的是窗口右边那块，形象在左边，预览一直看得见。
 */
const appearanceDrawer = createDrawer({
  button: el('appearance-toggle'),
  title: '更换形象',
  // 让开标题栏那一行：抽屉开着的时候，标题栏的按钮照样点得着。
  top: () => el('page').querySelector('.dp-window-head')?.offsetHeight || 0,
});
const appearanceHolder = el('appearance-holder');
appearanceDrawer.body.append(appearanceHolder);
appearanceHolder.hidden = false;

const tabsEl = document.querySelector('.tabs');
const panels = {
  overview: el('panel-overview'),
  badges: el('panel-badges'),
  collection: el('panel-collection'),
  house: el('panel-house'),
  travel: el('panel-travel'),
  backpack: el('panel-backpack'),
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
let collectionSig = '';

/** 头图徽章带的名单：用户点的先后顺序。 */
let pickedIds = [];

/** 当前开着哪个页签。 */
let currentTab = 'overview';

/** 卡片图依次试哪几张。 */
let cardImages = [];
/** 现在试到第几张。 */
let cardImageIndex = 0;

function switchTab(name) {
  if (!panels[name]) return;
  currentTab = name;
  for (const btn of tabsEl.querySelectorAll('.tab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === name));
  }
  for (const [key, node] of Object.entries(panels)) {
    node.hidden = key !== name;
  }
  // 场景视频不看的时候得停：不然它一直占着解码。
  if (name === 'house') {
    resumeHouse();
  } else {
    houseVideoEl.pause();
    houseVideoNextEl.pause();
  }
}

tabsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (!btn) return;
  switchTab(btn.dataset.tab);
  // 来看她就是陪伴：好感度加一点，冷却由主进程管。
  if (btn.dataset.tab === 'house' || btn.dataset.tab === 'backpack') {
    void window.pet?.growthVisitHouse?.();
  }
});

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
  if (a.metric === 'themeDays') return '天';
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
      switchTab('badges');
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

/** 徽章 tab：按组分区，未解锁的灰章。 */
function renderBadges(view) {
  const list = Array.isArray(view?.achievements) ? view.achievements : [];
  const sig = `${badgeGroupsOf(list).join('|')}#${list.map((a) => `${a.id}:${a.unlocked ? 1 : 0}`).join(',')}#${pickedIds.join(',')}`;
  if (sig === badgesSig) return;
  badgesSig = sig;

  achievementById.clear();
  for (const a of list) achievementById.set(a.id, a);
  badgeGroupsEl.replaceChildren();

  for (const group of badgeGroupsOf(list)) {
    const items = list.filter((a) => a.group === group);
    if (!items.length) continue;

    const box = document.createElement('div');
    box.className = 'badge-group';

    const unlocked = items.filter((a) => a.unlocked).length;
    const title = document.createElement('div');
    title.className = 'badge-group-title';
    title.textContent = `${group}　${unlocked} / ${items.length}`;
    box.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'badge-grid';
    for (const a of items) grid.appendChild(badgeCell(a, pickedIds.includes(a.id)));
    box.appendChild(grid);
    badgeGroupsEl.appendChild(box);
  }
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

/** 藏品 tab 当前看哪一组。 */
let collectTab = 'motions';

/** 藏品里的动作：按分类折叠，每个动作带一张预览图。 */

/** 展开了哪些分类——重渲染后要还原用户自己撑开的那些。 */
const expandedMotionGroups = new Set();

/** 展开了哪些房间——重渲染后要还原用户自己撑开的那些。 */
const expandedHouseRooms = new Set();

function collectMotions(view) {
  const motions = Array.isArray(view.motions) ? view.motions : [];
  const box = document.createElement('div');
  box.className = 'collection-list';
  if (!motions.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有解锁的动作';
    box.appendChild(empty);
    return box;
  }
  const groups = new Map();
  for (const m of motions) {
    // 形象不上报分类时退回组名，不然几十个动作全堆在「其他」里。
    const key = m.category || m.group || '其他';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  for (const [key, items] of groups) {
    const details = document.createElement('details');
    details.className = 'collection-group';
    details.open = expandedMotionGroups.has(key);
    details.addEventListener('toggle', () => {
      if (details.open) expandedMotionGroups.add(key);
      else expandedMotionGroups.delete(key);
    });
    const title = document.createElement('summary');
    title.className = 'card-title';
    title.textContent = key;
    const list = document.createElement('div');
    list.className = 'action-grid';
    for (const m of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'action-card';
      btn.title = m.label;
      if (m.preview) {
        const img = document.createElement('img');
        img.src = m.preview;
        img.alt = '';
        img.addEventListener('error', () => {
          img.remove();
          btn.classList.add('no-preview');
        });
        btn.appendChild(img);
      } else {
        btn.classList.add('no-preview');
      }
      const label = document.createElement('span');
      label.className = 'action-name';
      label.textContent = m.label;
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        window.pet?.growthPlayMotion?.(m.group, m.index);
      });
      list.appendChild(btn);
    }
    details.append(title, list);
    box.appendChild(details);
  }
  return box;
}

/**
 * 主题的色板预览：明暗各画一小块。
 *
 * 颜色取自主进程解析出来的主题变量，画的是真实配色，不是示意图。
 */
function themeSwatch(palette) {
  const swatch = document.createElement('div');
  swatch.className = 'theme-swatch';
  const p = palette && typeof palette === 'object' ? palette : {};
  for (const scheme of ['light', 'dark']) {
    const pane = document.createElement('div');
    pane.className = 'swatch-pane';
    const bg = p.bg?.[scheme] || p.surface?.[scheme] || 'transparent';
    const border = p.border?.[scheme] || 'transparent';
    pane.style.background = bg;
    pane.style.borderColor = border;
    const card = document.createElement('div');
    card.className = 'swatch-card';
    card.style.background = p.surface?.[scheme] || 'transparent';
    card.style.borderColor = border;
    const bar = document.createElement('span');
    bar.className = 'swatch-bar';
    bar.style.background = p.text?.[scheme] || 'transparent';
    const bar2 = document.createElement('span');
    bar2.className = 'swatch-bar faint';
    bar2.style.background = p['text-soft']?.[scheme] || 'transparent';
    const pill = document.createElement('span');
    pill.className = 'swatch-pill';
    pill.style.background = p.accent?.[scheme] || 'transparent';
    card.append(bar, bar2, pill);
    pane.appendChild(card);
    swatch.appendChild(pane);
  }
  return swatch;
}

/** 藏品里的主题：带配色预览，点一下就切过去。 */
function collectThemes(view) {
  const themes = Array.isArray(view.themes) ? view.themes : [];
  const list = document.createElement('div');
  list.className = 'theme-list';
  if (!themes.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '暂无主题';
    list.appendChild(empty);
    return list;
  }
  for (const t of themes) {
    const row = document.createElement('div');
    row.className = 'theme-item unlocked switchable';
    row.title = '点一下切到这个主题';
    const swatch = themeSwatch(t.palette);
    const body = document.createElement('div');
    body.className = 'theme-body';
    const label = document.createElement('span');
    label.className = 'theme-name';
    label.textContent = t.label;
    body.append(label);
    row.append(swatch, body);
    row.addEventListener('click', () => {
      window.pet?.growthSetTheme?.(t.id);
    });
    list.appendChild(row);
  }
  return list;
}

/**
 * 壁纸格子：缩略图 + 名字，点一下就换成它。
 *
 * 正在用的那张描一圈边。用于「形象」抽屉里的壁纸列表：直接点即换。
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
  cell.addEventListener('click', async () => {
    await window.pet?.growthSetWallpaper?.(item.id);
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

/**
 * 藏品里的壁纸格子：点一下先放大看，大图里再决定「用作小窝壁纸」
 * 还是「设为桌面壁纸」。
 */
function collectionWallpaperCell(item, currentId) {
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
  return cell;
}

/**
 * 藏品里的壁纸：整份清单摆开，点一下看大图。
 */
function collectWallpapers(view) {
  const list = Array.isArray(view.wallpapers) ? view.wallpapers : [];
  const current = view.wallpaper?.id || '';
  const grid = document.createElement('div');
  grid.className = 'wallpaper-grid';
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有壁纸';
    grid.appendChild(empty);
    return grid;
  }
  for (const item of list) grid.appendChild(collectionWallpaperCell(item, current));
  return grid;
}

/** 藏品里的外观：只列解锁了的那几样。上传的头像不算藏品。 */
function collectAppearance(view, key) {
  const kind = { avatars: 'avatar', frames: 'frame' }[key] || key;
  const items = (view.appearance?.[key] || []).filter((i) => !i.custom);
  const grid = document.createElement('div');
  grid.className = 'collect-grid';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有解锁';
    grid.appendChild(empty);
    return grid;
  }
  for (const item of items) {
    grid.appendChild(
      appearanceCell(kind, item.id, item.label, item.image, false, '', false, () =>
        openPreview(kind, item),
      ),
    );
  }
  return grid;
}

/** 藏品里的家：按房间折叠，每间房里的场景画面一张卡片，点一下看那段视频。 */
function collectHouse(view) {
  const rooms = Array.isArray(view.house?.rooms) ? view.house.rooms : [];
  const box = document.createElement('div');
  box.className = 'collection-list';
  if (!rooms.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有解锁的房间';
    box.appendChild(empty);
    return box;
  }
  for (const room of rooms) {
    const details = document.createElement('details');
    details.className = 'collection-group house-group';
    details.open = expandedHouseRooms.has(room.id);
    details.addEventListener('toggle', () => {
      if (details.open) expandedHouseRooms.add(room.id);
      else expandedHouseRooms.delete(room.id);
    });

    const title = document.createElement('summary');
    title.className = 'card-title';
    title.textContent = room.label;

    const row = document.createElement('div');
    row.className = 'house-cards';
    for (const look of room.looks || []) {
      for (const clip of look.clips || []) {
        if (!clip.url) continue;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'house-card';
        const img = document.createElement('img');
        img.src = clip.thumbUrl || clip.posterUrl || '';
        img.alt = '';
        card.appendChild(img);
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = `${look.label} · ${clip.label || ''}`;
        card.appendChild(name);
        const clipTitle = `${room.label} · ${look.label} · ${clip.label || ''}`;
        card.title = clipTitle;
        card.addEventListener('click', () => openHouseClip(clip, clipTitle));
        row.appendChild(card);
      }
    }
    details.append(title, row);
    box.appendChild(details);
  }
  return box;
}

/** 藏品 tab：按小 tab 看解锁了的东西。 */
function renderCollection(view) {
  const motions = Array.isArray(view.motions) ? view.motions : [];
  const themes = Array.isArray(view.themes) ? view.themes : [];
  const appear = view.appearance || {};
  const rooms = Array.isArray(view.house?.rooms) ? view.house.rooms : [];
  const wallpapers = Array.isArray(view.wallpapers) ? view.wallpapers : [];
  const sig = `${collectTab}#${motions.map((m) => `${m.group}:${m.index}`).join(',')}#${themes
    .map((t) => t.id)
    .join(',')}#${['avatars', 'frames']
    .map((k) => (appear[k] || []).map((i) => i.id).join(','))
    .join('|')}#${rooms.map((r) => r.id).join(',')}#${view.wallpaper?.id || ''}#${wallpapers
    .map((w) => w.id)
    .join(',')}`;
  if (sig === collectionSig) return;
  collectionSig = sig;

  for (const btn of document.querySelectorAll('#collection-tabs .subtab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.collect === collectTab));
  }

  collectionEl.replaceChildren();
  if (collectTab === 'motions') collectionEl.appendChild(collectMotions(view));
  else if (collectTab === 'themes') collectionEl.appendChild(collectThemes(view));
  else if (collectTab === 'house') collectionEl.appendChild(collectHouse(view));
  else if (collectTab === 'avatars') collectionEl.appendChild(collectAppearance(view, 'avatars'));
  else if (collectTab === 'wallpapers') collectionEl.appendChild(collectWallpapers(view));
  else collectionEl.appendChild(collectAppearance(view, 'frames'));
}

document.getElementById('collection-tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.subtab');
  if (!btn) return;
  collectTab = btn.dataset.collect;
  collectionSig = '';
  if (lastView) renderCollection(lastView);
});

/**
 * 形象区里的一个格子。
 *
 * `defaultThumb` 是「默认」那一格要画的图：头像组指着形象自己那张，
 * 头像框没有默认图（画一个虚线空框）。
 */
function appearanceCell(kind, id, label, image, selected, defaultThumb, custom, onSelect) {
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
    if (onSelect) {
      onSelect();
      return;
    }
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
  box.appendChild(appearanceCell(kind, '', defaultLabel, '', !currentId, defaultThumb, false, null));
  for (const item of items) {
    box.appendChild(
      appearanceCell(kind, item.id, item.label, item.image, currentId === item.id, '', item.custom, null),
    );
  }
  if (kind === 'avatar') box.appendChild(appearanceUploadCell());
}

/** 抽屉里的形象区：头像、头像框、壁纸三组。 */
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

  const box = el('appearance-wallpapers');
  box.replaceChildren();
  const current = view.wallpaper?.id || '';
  for (const item of a.wallpapers || []) box.appendChild(wallpaperCell(item, current));
  box.appendChild(wallpaperUploadCell());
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

/** 头像大图：点顶栏头像放大看。 */
function openAvatarLarge() {
  const src = avatarEl.getAttribute('src') || '';
  if (!src) return;
  avatarLargeEl.src = src;
  const frame = avatarFrameEl.getAttribute('src') || '';
  avatarLargeFrameEl.src = frame;
  avatarLargeFrameEl.hidden = !frame;
  avatarModalEl.hidden = false;
}

function closeAvatarLarge() {
  avatarModalEl.hidden = true;
}

el('avatar-wrap')?.addEventListener('click', openAvatarLarge);
el('avatar-modal-close')?.addEventListener('click', closeAvatarLarge);
avatarModalEl?.addEventListener('click', (e) => {
  if (e.target === avatarModalEl) closeAvatarLarge();
});

/**
 * 藏品里的大图。
 *
 * 头像框是套在头像外面的环，所以看框的时候拿当前头像垫底。
 */
function openPreview(kind, item) {
  const a = lastView?.appearance || {};
  let src = item.image || '';
  let overlay = '';
  if (kind === 'frame') {
    const current = (a.avatars || []).find((x) => x.id === a.avatarId);
    src = current?.image || lastView?.modelAvatar || '';
    overlay = item.image || '';
  }
  previewImageEl.src = src;
  previewImageEl.hidden = !src;
  previewOverlayEl.src = overlay;
  previewOverlayEl.hidden = !overlay;
  previewWrapEl.classList.add('round');
  previewWrapEl.classList.toggle('framed', Boolean(overlay));
  previewLabelEl.textContent = item.label || '';
  previewActionsEl.replaceChildren();
  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'preview-btn primary';
  apply.textContent = '用这个';
  apply.addEventListener('click', async () => {
    await window.pet?.growthSetAppearance?.(kind, item.id);
    closePreview();
  });
  previewActionsEl.appendChild(apply);
  previewModalEl.hidden = false;
}

/**
 * 藏品里的壁纸大图：看大图，并可「用作小窝壁纸」或「设为桌面壁纸」。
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
  useBtn.className = 'preview-btn icon-btn';
  useBtn.title = '用作小窝壁纸';
  useBtn.appendChild(iconSvg('image'));
  useBtn.addEventListener('click', async () => {
    await window.pet?.growthSetWallpaper?.(item.id);
    showToast('设为壁纸成功', true);
    closePreview();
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

  previewActionsEl.append(useBtn, desktopBtn);
  previewModalEl.hidden = false;
}

function closePreview() {
  previewModalEl.hidden = true;
}

el('preview-close')?.addEventListener('click', closePreview);
previewModalEl?.addEventListener('click', (e) => {
  if (e.target === previewModalEl) closePreview();
});

/** 藏品里的家：点一张卡片，放那段画面。图片与视频可切换，也能设为壁纸。 */
function openHouseClip(clip, label) {
  if (!clip) return;
  housePreviewClip = clip;
  houseClipImageEl.src = clip.previewUrl || clip.posterUrl || '';
  houseClipImageEl.hidden = true;
  houseClipVideoEl.src = clip.url;
  houseClipVideoEl.poster = clip.thumbUrl || clip.posterUrl || '';
  houseClipVideoEl.hidden = false;
  houseClipLabelEl.textContent = label || '';
  houseClipModalEl.hidden = false;
  houseClipModeImageEl.classList.remove('active');
  houseClipModeVideoEl.classList.add('active');
  void houseClipVideoEl.play().catch(() => {});
}

function closeHouseClip() {
  houseClipModalEl.hidden = true;
  houseClipVideoEl.pause();
  houseClipVideoEl.removeAttribute('src');
  houseClipImageEl.removeAttribute('src');
  houseClipImageEl.hidden = true;
  houseClipVideoEl.hidden = false;
  houseClipModeImageEl.classList.remove('active');
  houseClipModeVideoEl.classList.add('active');
}

el('house-clip-close')?.addEventListener('click', closeHouseClip);
houseClipModalEl?.addEventListener('click', (e) => {
  if (e.target === houseClipModalEl) closeHouseClip();
});

/* 场景预览：图片与视频切换。 */
houseClipModeImageEl?.addEventListener('click', () => {
  houseClipVideoEl.pause();
  houseClipVideoEl.hidden = true;
  houseClipImageEl.hidden = !houseClipImageEl.src;
  if (!houseClipImageEl.hidden) {
    houseClipModeImageEl.classList.add('active');
    houseClipModeVideoEl.classList.remove('active');
  } else {
    houseClipVideoEl.hidden = false;
    houseClipModeVideoEl.classList.add('active');
    houseClipModeImageEl.classList.remove('active');
  }
});

houseClipModeVideoEl?.addEventListener('click', () => {
  houseClipImageEl.hidden = true;
  houseClipVideoEl.hidden = false;
  void houseClipVideoEl.play().catch(() => {});
  houseClipModeVideoEl.classList.add('active');
  houseClipModeImageEl.classList.remove('active');
});

/* 把当前场景设为桌面壁纸。 */
houseClipSetWallpaperEl?.addEventListener('click', async () => {
  if (!housePreviewClip?.posterUrl) return;
  try {
    await window.pet?.setDesktopWallpaper?.(housePreviewClip.posterUrl);
    showToast('设为壁纸成功', true);
  } catch (err) {
    console.warn('[miya] 设为桌面壁纸失败：', err?.message || err);
    showToast('设为壁纸失败', false);
  }
  closeHouseClip();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  else if (!avatarModalEl.hidden) closeAvatarLarge();
  else if (!previewModalEl.hidden) closePreview();
  else if (!houseClipModalEl.hidden) closeHouseClip();
  else if (!itemModalEl.hidden) closeItem();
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

/** 总览：把当前壁纸设为桌面壁纸。 */
overviewSetWallpaperEl?.addEventListener('click', async () => {
  const wp = lastView?.wallpaper;
  if (!wp?.image) return;
  try {
    await window.pet?.setDesktopWallpaper?.(wp.image);
    showToast('设为壁纸成功', true);
  } catch (err) {
    console.warn('[miya] 设为桌面壁纸失败：', err?.message || err);
    showToast('设为壁纸失败', false);
  }
});

/** 最近一次拿到的成长数据（翻月时要用）。 */
let lastView = null;

/** 每间房一个图标。 */
const HOUSE_ROOM_ICON = {
  living: 'sofa',
  bedroom: 'bed',
  study: 'book',
  kitchen: 'pot',
  garden: 'leaf',
  studio: 'brush',
  balcony: 'balcony',
};

/** 「家」页：当前看着哪间房、哪档画面、哪个动作（用户手选则压过自动挑的）。 */
let houseRoomId = '';
let houseClipId = '';
let houseSig = '';
/** 现在放着的画面是哪一间房、哪一档。 */
let houseShowing = '';
/** 当前这档画面下的动作片。 */
let houseClips = [];
/** 现在放在前面的是哪一段画面。 */
let houseFrontIsNext = false;
/** 换片的序号：换了片，上一次还没落地的淡入就作废。 */
let houseSwapSeq = 0;
/** 窗口里正在预览的那一段（独立于家页自动播放的当前片）。 */
let housePreviewClip = null;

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
 * 运行时只读它。去过的省点亮着，正在去的那一个描边。
 */

/** 地图数据：省份边界。 */
let travelMap = null;
/** 地图画过了没有。 */
let travelMapDrawn = false;
/** 省份的路径元素：省名 → 元素。 */
const travelProvincePaths = new Map();
/** 正在看哪个省。 */
let travelProvince = '';
/** 目的地清单。 */
let travelDestinations = [];
/** 正在进行的行程。 */
let travelTrip = null;
/** 点亮了的省：省名 → 去过的次数。 */
let travelVisited = {};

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

/** 画地图：路径只建一次，之后只改状态。 */
function drawTravelMap() {
  if (!travelMapEl || !travelMap) return;
  if (!travelMapDrawn) {
    const ns = 'http://www.w3.org/2000/svg';
    for (const province of travelMap.provinces || []) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', (province.paths || []).join(' '));
      path.setAttribute('class', 'travel-prov');
      path.dataset.name = province.name;
      path.addEventListener('click', () => {
        travelProvince = province.name;
        renderTravelSide();
        drawTravelMap();
      });
      travelMapEl.appendChild(path);
      travelProvincePaths.set(province.name, path);

      // 省名写在省的重心上：没有名字就不知道哪个是哪块。
      if (province.center) {
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', String(province.center[0]));
        text.setAttribute('y', String(province.center[1]));
        text.setAttribute('class', 'travel-prov-label');
        text.textContent = province.name;
        travelMapEl.appendChild(text);
      }
    }
    travelMapDrawn = true;
  }
  for (const [name, path] of travelProvincePaths) {
    path.classList.toggle('visited', Boolean(travelVisited?.[name]));
    path.classList.toggle('current', travelTrip?.province === name);
    path.classList.toggle('selected', travelProvince === name);
  }
  if (travelMapEmptyEl) travelMapEmptyEl.hidden = Boolean(travelMap);
  if (travelCountEl) {
    const lit = Object.keys(travelVisited || {}).length;
    travelCountEl.textContent = `点亮 ${lit} / ${travelProvincePaths.size || 34}`;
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

/** 画旅游页：行程卡、省份、目的地。 */
function renderTravelSide() {
  // 行程卡。
  if (travelTripEl) {
    travelTripEl.replaceChildren();
    if (travelTrip) {
      const card = document.createElement('div');
      card.className = 'travel-trip-card';

      const img = document.createElement('img');
      img.src = travelTrip.image || '';
      img.alt = '';
      card.appendChild(img);

      const body = document.createElement('div');
      body.className = 'travel-trip-body';

      const title = document.createElement('div');
      title.className = 'travel-trip-title';
      title.textContent = `${travelTrip.province} · ${travelTrip.name}`;
      body.appendChild(title);

      const left = document.createElement('div');
      left.className = 'travel-trip-left';
      left.textContent = `还有 ${travelRemainingText(travelTrip.remaining)}`;
      body.appendChild(left);

      const bar = document.createElement('div');
      bar.className = 'travel-trip-bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.round((travelTrip.ratio || 0) * 100)}%`;
      bar.appendChild(fill);
      body.appendChild(bar);

      card.appendChild(body);
      travelTripEl.appendChild(card);
    } else {
      const hint = document.createElement('div');
      hint.className = 'muted travel-hint';
      hint.textContent = '在地图上点一个省，再选一个地方出发。';
      travelTripEl.appendChild(hint);
    }
  }

  // 省份标题。
  if (travelProvinceEl) {
    travelProvinceEl.replaceChildren();
    if (travelProvince) {
      const count = travelVisited?.[travelProvince]?.count || 0;
      const title = document.createElement('div');
      title.className = 'travel-province-title';
      title.textContent = count ? `${travelProvince} · 去过 ${count} 次` : travelProvince;
      travelProvinceEl.appendChild(title);
    }
  }

  // 目的地。
  if (!travelDestinationsEl) return;
  travelDestinationsEl.replaceChildren();
  if (!travelProvince) return;
  const list = travelDestinations.filter((d) => d.province === travelProvince);
  const visited = travelVisited?.[travelProvince]?.destinations || [];
  for (const dest of list) {
    const card = document.createElement('div');
    card.className = 'travel-card';

    const img = document.createElement('img');
    img.src = dest.image || '';
    img.alt = '';
    card.appendChild(img);

    const body = document.createElement('div');
    body.className = 'travel-card-body';

    const title = document.createElement('div');
    title.className = 'travel-card-title';
    title.textContent = dest.name;
    body.appendChild(title);

    const brief = document.createElement('div');
    brief.className = 'travel-card-brief';
    brief.textContent = dest.brief || '';
    body.appendChild(brief);

    const foot = document.createElement('div');
    foot.className = 'travel-card-foot';

    if (visited.includes(dest.id)) {
      const tag = document.createElement('span');
      tag.className = 'travel-tag';
      tag.textContent = '去过';
      foot.appendChild(tag);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'travel-go';
    btn.textContent = travelTrip ? '在路上了' : '出发';
    btn.disabled = Boolean(travelTrip);
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const res = await window.pet?.travelStart?.(dest.id);
      if (res?.ok) showToast(`出发去${dest.name}`);
      else if (res?.reason === 'busy') showToast('已经在路上了', false);
      else showToast('出发失败', false);
      btn.disabled = false;
    });
    foot.appendChild(btn);
    body.appendChild(foot);

    card.appendChild(body);
    travelDestinationsEl.appendChild(card);
  }
}

/** 画旅游页。 */
function renderTravel(view) {
  const tv = view?.travel;
  if (!tv) return;
  travelDestinations = Array.isArray(tv.destinations) ? tv.destinations : [];
  travelTrip = tv.trip || null;
  travelVisited = tv.visited || {};
  void loadTravelMap().then(() => drawTravelMap());
  renderTravelSide();
}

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
    const got = backpackItems.filter((it) => it.unlocked).length;
    backpackCountEl.textContent = `${got} / ${backpackItems.length}`;
  }
  renderBackpackTabs();
  const sig = backpackVisibleItems().map((it) => it.key).join(',');
  if (sig === backpackSig) return;
  renderBackpackShelf();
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

/** 分类页签。 */
function renderBackpackTabs() {
  if (!backpackTabsEl) return;
  backpackTabsEl.replaceChildren();
  for (const cat of BACKPACK_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'backpack-tab';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(cat.id === backpackCategory));
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      backpackCategory = cat.id;
      renderBackpackTabs();
      renderBackpackShelf();
    });
    backpackTabsEl.appendChild(btn);
  }
}

/** 当前分类下已经解锁的东西，按玩家排的顺序。 */
function backpackVisibleItems() {
  const pos = new Map(backpackOrder.map((key, i) => [key, i]));
  return backpackItems
    .filter((it) => it.unlocked && (backpackCategory === 'all' || it.category === backpackCategory))
    .sort((a, b) => {
      const pa = pos.has(a.key) ? pos.get(a.key) : Infinity;
      const pb = pos.has(b.key) ? pos.get(b.key) : Infinity;
      if (pa !== pb) return pa - pb;
      return backpackOrder.indexOf(a.key) - backpackOrder.indexOf(b.key);
    });
}

/** 画背包的格子。 */
function renderBackpackShelf() {
  const list = backpackVisibleItems();
  backpackSig = list.map((it) => it.key).join(',');
  if (backpackEmptyEl) backpackEmptyEl.hidden = list.length > 0;
  if (!trinketShelfEl) return;
  trinketShelfEl.replaceChildren();
  for (const it of list) {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'trinket-slot';
    slot.title = it.label;
    slot.draggable = true;
    slot.dataset.key = it.key;

    const img = document.createElement('img');
    img.src = it.image;
    img.alt = '';
    img.draggable = false;
    slot.appendChild(img);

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

    trinketShelfEl.appendChild(slot);
  }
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
  const isRecord = it.category === 'record';
  itemCardEl?.classList.toggle('item-card--wide', it.category === 'photo');
  itemCardEl?.classList.toggle('item-card--record', isRecord);
  itemImageEl.src = isRecord ? (it.cover || it.image) : it.image;
  itemImageEl.hidden = false;
  itemVideoEl?.pause();
  itemVideoEl?.removeAttribute('src');
  itemVideoRevEl?.pause();
  itemVideoRevEl?.removeAttribute('src');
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
  itemAudioEl.hidden = true;
  if (it.mediaType === 'audio') {
    itemAudioEl.src = it.media;
    itemAudioEl.hidden = false;
  }
  itemNameEl.textContent = it.label;
  itemWordEl.textContent = it.word || '';
  // 旅行笔记还有一张联网抓来的当地照片。
  if (itemPhotoEl) {
    itemPhotoEl.src = it.photo || '';
    itemPhotoEl.hidden = !it.photo;
  }
  itemDateEl.textContent = it.unlockedAt ? `${dateKey(it.unlockedAt)} 得到` : '';
  itemModalEl.hidden = false;
}

function closeItem() {
  if (!itemModalEl) return;
  itemAudioEl.pause();
  itemVideoEl?.pause();
  itemVideoRevEl?.pause();
  itemModalEl.hidden = true;
}

el('item-close')?.addEventListener('click', closeItem);
itemModalEl?.addEventListener('click', (e) => {
  if (e.target === itemModalEl) closeItem();
});
backpackTidyEl?.addEventListener('click', () => void tidyBackpack());

/**
 * 唱片的背景片：正放完接倒放，倒放完再接正放。
 *
 * 循环播放会在片尾跳回首帧，画面闪一下；倒放片的首帧就是正放片的尾帧，
 * 接起来没有那个断点。
 */
function showItemVideo(active) {
  if (itemVideoEl) itemVideoEl.style.zIndex = active === itemVideoEl ? '1' : '0';
  if (itemVideoRevEl) itemVideoRevEl.style.zIndex = active === itemVideoRevEl ? '1' : '0';
}

function onItemVideoEnded(e) {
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

/**
 * 画「家」页。
 *
 * 房间里只有房间按钮：白天还是夜晚由时间说了算，播哪个动作是随机的，
 * 一个动作放完就淡出换下一个，不突兀。
 */
function renderHouse(view) {
  const rooms = Array.isArray(view.house?.rooms) ? view.house.rooms : [];

  // 在路上的时候，家就是空的：告诉人她去哪了。
  const trip = view.travel?.trip || null;
  if (houseAwayEl) {
    houseAwayEl.hidden = !trip;
    if (trip) {
      houseAwayEl.textContent = `${trip.province} · ${trip.name}　还有 ${travelRemainingText(trip.remaining)}`;
    }
  }

  const sig = `${rooms.map((r) => `${r.id}:${r.current?.lookId || ''}`).join(',')}#${houseRoomId}`;
  if (sig === houseSig) return;
  houseSig = sig;

  houseEmptyEl.hidden = rooms.length > 0;

  // 手选的房间还在就用它，否则回到第一间能进的房。
  const room = rooms.find((r) => r.id === houseRoomId) || rooms[0];
  if (!room) {
    houseRoomsEl.replaceChildren();
    clearHouseVideo();
    return;
  }
  houseRoomId = room.id;

  houseRoomsEl.replaceChildren();
  for (const r of rooms) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'house-chip';
    chip.title = r.label;
    chip.setAttribute('aria-pressed', String(r.id === room.id));
    chip.setAttribute('aria-label', chip.title);
    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.dataset.icon = HOUSE_ROOM_ICON[r.id] || 'plugin';
    chip.append(icon);
    chip.addEventListener('click', () => {
      houseRoomId = r.id;
      houseSig = '';
      renderHouse(lastView);
    });
    houseRoomsEl.appendChild(chip);
  }
  hydrateIcons(houseRoomsEl);

  // 白天还是夜晚，跟着当前时间走。
  const looks = Array.isArray(room.looks) ? room.looks : [];
  const look = looks.find((l) => l.id === room.current?.lookId) || looks[0];
  houseClips = (look?.clips || []).filter((c) => c.url);
  if (!houseClips.length) {
    clearHouseVideo();
    return;
  }

  // 换了房间或换了时段：立刻换成那一档里的片子，不接着放上一间房的。
  const showing = `${room.id}:${look?.id || ''}`;
  if (showing !== houseShowing) {
    houseShowing = showing;
    const first = nextHouseClip(houseClips, '');
    houseClipId = first.id;
    showHouseClip(first, false);
  }
}

/** 现在正在前面放的是哪一段。 */
function houseFrontEl() {
  return houseFrontIsNext ? houseVideoNextEl : houseVideoEl;
}

/**
 * 放一段片子。
 *
 * 淡入时新片子先在底下起播，起来之后再浮上来、把旧的淡下去，
 * 两段画面交叠着换，中间不会有黑屏。
 */
function showHouseClip(clip, fade) {
  const seq = ++houseSwapSeq;
  const front = houseFrontEl();
  const back = houseFrontIsNext ? houseVideoEl : houseVideoNextEl;
  if (!fade) {
    back.pause();
    back.classList.remove('on');
    back.removeAttribute('src');
    front.src = clip.url;
    front.poster = clip.thumbUrl || clip.posterUrl || '';
    front.classList.add('on');
    if (currentTab === 'house') void front.play().catch(() => {});
    return;
  }

  back.src = clip.url;
  back.classList.remove('on');
  let started = false;
  const go = () => {
    // 已经有更新的换片了：这一段作废，不然会把没内容的画面换到前面。
    if (started || seq !== houseSwapSeq) return;
    started = true;
    back.classList.add('on');
    front.classList.remove('on');
    if (currentTab === 'house') void back.play().catch(() => {});
    houseFrontIsNext = !houseFrontIsNext;
    setTimeout(() => {
      if (seq !== houseSwapSeq) return;
      front.pause();
      front.removeAttribute('src');
      front.classList.remove('on');
    }, 1400);
  };
  if (back.readyState >= 2) {
    go();
  } else {
    back.addEventListener('loadeddata', go, { once: true });
    // 片子实在起不来，也要换下一段。
    setTimeout(go, 5000);
  }
}

/** 换下一段放。 */
function advanceHouseClip() {
  const next = nextHouseClip(houseClips, houseClipId);
  if (!next) return;
  houseClipId = next.id;
  showHouseClip(next, true);
}

/** 一个动作放完，换下一个。 */
function onHouseClipEnded(e) {
  if (e.currentTarget !== houseFrontEl()) return;
  advanceHouseClip();
}

/**
 * 片子坏了：从候选里去掉，换下一段。
 *
 * 不去掉的话，坏片会被一遍遍挑中，画面就定在坏掉的那一帧上不动了。
 */
function onHouseClipError() {
  houseClips = houseClips.filter((c) => c.id !== houseClipId);
  advanceHouseClip();
}

/**
 * 回到「家」页：把画面接着放起来。
 *
 * 离开这页时画面是停的，回来时如果那一段正好放完了，
 * 直接播会停在最后一帧——所以放完的重新挑一段接着放。
 */
function resumeHouse() {
  if (!houseClips.length) return;
  const front = houseFrontEl();
  if (!front.getAttribute('src')) {
    const next = nextHouseClip(houseClips, houseClipId);
    if (!next) return;
    houseClipId = next.id;
    showHouseClip(next, false);
    return;
  }
  if (front.ended) {
    advanceHouseClip();
    return;
  }
  void front.play().catch(() => {});
}

/** 什么片子都没有时把画面清空。 */
function clearHouseVideo() {
  houseSwapSeq++;
  houseClips = [];
  houseClipId = '';
  houseShowing = '';
  houseVideoEl.classList.remove('on');
  houseVideoNextEl.classList.remove('on');
  houseVideoEl.removeAttribute('src');
  houseVideoNextEl.removeAttribute('src');
}

houseVideoEl.addEventListener('ended', onHouseClipEnded);
houseVideoNextEl.addEventListener('ended', onHouseClipEnded);
houseVideoEl.addEventListener('error', onHouseClipError);
houseVideoNextEl.addEventListener('error', onHouseClipError);

/** 家：把当前场景的画面设为桌面壁纸。 */
houseSetWallpaperEl?.addEventListener('click', async () => {
  const clip = houseClips.find((c) => c.id === houseClipId);
  if (!clip?.posterUrl) return;
  try {
    await window.pet?.setDesktopWallpaper?.(clip.posterUrl);
    showToast('设为壁纸成功', true);
  } catch (err) {
    console.warn('[miya] 设为桌面壁纸失败：', err?.message || err);
    showToast('设为壁纸失败', false);
  }
});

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
  if (view.portrait) {
    portraitEl.src = view.portrait;
    portraitCardEl.hidden = false;
  } else {
    portraitCardEl.hidden = true;
  }
  renderWallpaper(view);
  levelEl.textContent = `Lv.${view.level || 1}`;
  ageEl.textContent = `${view.age || 18} 岁`;
  runtimeEl.textContent = `陪伴 ${formatDuration(view.runtimeMs)}`;

  // 最近一次打卡抽到的那句话。
  const records = Array.isArray(view.checkin?.records) ? view.checkin.records : [];
  const latest = records[records.length - 1];
  quoteEl.textContent = latest ? latest.text : '';
  quoteEl.title = latest ? `${latest.text}${latest.source ? ` —— ${latest.source}` : ''}` : '';

  const canCheckin = Boolean(view.checkin?.canCheckin);
  checkinBtn.disabled = !canCheckin;
  checkinBtn.textContent = canCheckin ? '打卡' : '已打卡';
  preloadTodayCardImage();

  pickedIds = Array.isArray(view.badgePicks) ? [...view.badgePicks] : [];
  renderUnlockedBadges(view);
  renderBadges(view);
  renderAppearance(view);
  renderCollection(view);
  renderCalendar(view);
  renderHouse(view);
  renderTravel(view);
  renderAffection(view);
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

checkinBtn.addEventListener('mouseenter', preloadTodayCardImage);

checkinBtn.addEventListener('click', async () => {
  checkinBtn.disabled = true;
  try {
    const res = await window.pet?.growthCheckin?.();
    if (res?.view) render(res.view);
    else await load();
    const today = dateKey(Date.now());
    const record = (lastView?.checkin?.records || []).find((r) => r.date === today);
    if (record) openCard(record);
  } catch (err) {
    console.warn('[miya] 打卡失败：', err?.message);
  }
});
