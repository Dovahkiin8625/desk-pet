import { bindTheme } from '../ui/theme.js';
import { initPersonaName, personaText } from '../ui/persona.js';
import { hydrateIcons } from '../ui/icons.js';
import { createDrawer } from '../ui/drawer.js';
import { BADGE_TIERS, monthGrid, dateKey } from '../../shared/growth.js';
import { BADGE_IMG, BADGE_GROUPS } from './badges.js';

const el = (id) => document.getElementById(id);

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
const portraitBgEl = el('portrait-bg');
const portraitCardEl = el('portrait-card');
const nameEl = el('name');
const levelEl = el('level');
const ageEl = el('age');
const runtimeEl = el('runtime');
const quoteEl = el('quote');
const unlockedEl = el('unlocked-badges');
const checkinBtn = el('checkin');
const rewardsEl = el('rewards');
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
const houseEmptyEl = el('house-empty');
const houseRoomsEl = el('house-rooms');
const houseVariantsEl = el('house-variants');
const diaryListEl = el('diary-list');
const diaryWriteEl = el('diary-write');
const diaryStatusEl = el('diary-status');
const giftModalEl = el('gift-modal');
const giftVideoEl = el('gift-video');
const giftTitleEl = el('gift-title');
const giftLineEl = el('gift-line');

initPersonaName();
bindTheme(window.pet);
hydrateIcons();

/**
 * 换形象的抽屉：跟插件那边弹出的是同一种（右侧滑出，带一层蒙版）。
 *
 * 抽屉盖住的是窗口右边那块，形象在左边，预览一直看得见。
 */
const appearanceDrawer = createDrawer({
  button: el('appearance-toggle'),
  title: '更换形象',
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
  diary: el('panel-diary'),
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

/** 当前开着哪个页签。 */
let currentTab = 'overview';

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
  if (name === 'house') void houseVideoEl.play().catch(() => {});
  else houseVideoEl.pause();
}

tabsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (btn) switchTab(btn.dataset.tab);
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
function badgeCell(a) {
  const cell = document.createElement('div');
  cell.className = a.unlocked ? 'badge' : 'badge locked';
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
  cell.addEventListener('click', () => showBadgeDetail(a));
  return cell;
}

/** 头图下那条：只放已解锁的，一枚都没有就整条不出现。 */
function renderUnlockedBadges(view) {
  const list = (view.achievements || []).filter((a) => a.unlocked);
  const sig = list.map((a) => a.id).join(',');
  if (sig === stripSig) return;
  stripSig = sig;

  unlockedEl.replaceChildren();
  for (const a of list) {
    const src = BADGE_IMG[a.id];
    if (!src) {
      console.warn('[miya] 没有这枚徽章的素材：', a.id);
      continue;
    }
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    img.title = a.name;
    img.addEventListener('error', () => {
      img.remove();
      console.warn('[miya] 徽章素材缺失：', a.id);
    });
    img.addEventListener('click', () => {
      switchTab('badges');
      focusBadge(a.id);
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
  const list = Array.isArray(view.achievements) ? view.achievements : [];
  const sig = `${badgeGroupsOf(list).join('|')}#${list.map((a) => `${a.id}:${a.unlocked ? 1 : 0}`).join(',')}`;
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
    for (const a of items) grid.appendChild(badgeCell(a));
    box.appendChild(grid);
    badgeGroupsEl.appendChild(box);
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

function renderRewards(view) {
  const list = Array.isArray(view.nextRewards) ? view.nextRewards : [];
  rewardsEl.replaceChildren();
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '全部解锁了';
    rewardsEl.appendChild(empty);
    return;
  }
  for (const r of list) {
    const row = document.createElement('div');
    row.className = 'reward';
    const label = document.createElement('span');
    label.textContent = `${r.kind === 'theme' ? '主题' : '动作'}「${r.label}」`;
    const lv = document.createElement('span');
    lv.className = 'lv';
    lv.textContent = `Lv.${r.level}`;
    row.append(label, lv);
    rewardsEl.appendChild(row);
  }
}

/** 藏品 tab 当前看哪一组。 */
let collectTab = 'gifts';

/** 藏品里的动作：按分类折叠，每个动作带一张预览图。 */

/** 展开了哪些分类——重渲染后要还原用户自己撑开的那些。 */
const expandedMotionGroups = new Set();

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

/** 藏品里的主题：带配色预览，解锁了就能点一下切过去。 */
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
    row.className = t.unlocked ? 'theme-item unlocked' : 'theme-item';
    const swatch = themeSwatch(t.palette);
    const body = document.createElement('div');
    body.className = 'theme-body';
    const label = document.createElement('span');
    label.className = 'theme-name';
    label.textContent = t.label;
    const state = document.createElement('span');
    state.className = 'state';
    state.textContent = t.unlocked ? '已解锁' : `Lv.${t.unlockLevel} 解锁`;
    body.append(label, state);
    row.append(swatch, body);
    if (t.unlocked) {
      row.classList.add('switchable');
      row.title = '点一下切到这个主题';
      row.addEventListener('click', () => {
        window.pet?.growthSetTheme?.(t.id);
      });
    }
    list.appendChild(row);
  }
  return list;
}

/** 藏品里的礼物：Miya 送过的东西，点一下看她当时怎么送的。 */
function collectGifts(view) {
  const list = Array.isArray(view.gifts?.received) ? view.gifts.received : [];
  const box = document.createElement('div');
  box.className = 'gift-list';
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有收到礼物';
    box.appendChild(empty);
    return box;
  }
  for (const g of [...list].reverse()) {
    const item = document.createElement('div');
    item.className = 'gift-item';
    if (g.posterUrl) {
      const thumb = document.createElement('div');
      thumb.className = 'gift-thumb';
      const img = document.createElement('img');
      img.src = g.posterUrl;
      img.alt = '';
      img.addEventListener('error', () => thumb.remove());
      thumb.appendChild(img);
      item.appendChild(thumb);
    }
    const body = document.createElement('div');
    body.className = 'gift-body';
    const name = document.createElement('div');
    name.className = 'gift-name';
    name.textContent = g.label || '';
    const when = document.createElement('div');
    when.className = 'gift-when';
    when.textContent = giftWhen(g.at);
    body.append(name, when);
    item.appendChild(body);
    item.addEventListener('click', () => openGift(g));
    box.appendChild(item);
  }
  return box;
}

/** 礼物是什么时候送到的。 */
function giftWhen(ts) {
  const t = Number(ts) || 0;
  if (!t) return '';
  const d = new Date(t);
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

/** 藏品里的外观：只列解锁了的那几样。上传的头像不算藏品。 */
function collectAppearance(view, kind) {
  const items = (view.appearance?.[kind] || []).filter((i) => i.unlocked && !i.custom);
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
      appearanceCell(kind, item.id, item.label, item.image, true, item.unlockLevel, false, ''),
    );
  }
  return grid;
}

/** 藏品 tab：奖励预告在上，下面按小 tab 看解锁了的东西。 */
function renderCollection(view) {
  const motions = Array.isArray(view.motions) ? view.motions : [];
  const themes = Array.isArray(view.themes) ? view.themes : [];
  const appear = view.appearance || {};
  const sig = `${collectTab}#${motions.map((m) => `${m.group}:${m.index}`).join(',')}#${themes
    .map((t) => `${t.id}:${t.unlocked ? 1 : 0}`)
    .join(',')}#${['avatars', 'frames', 'backgrounds']
    .map((k) => (appear[k] || []).map((i) => `${i.id}:${i.unlocked ? 1 : 0}`).join(','))
    .join('|')}#${(view.gifts?.received || []).map((g) => g.id).join(',')}`;
  if (sig === collectionSig) return;
  collectionSig = sig;

  for (const btn of document.querySelectorAll('#collection-tabs .subtab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.collect === collectTab));
  }

  collectionEl.replaceChildren();
  if (collectTab === 'gifts') collectionEl.appendChild(collectGifts(view));
  else if (collectTab === 'motions') collectionEl.appendChild(collectMotions(view));
  else if (collectTab === 'themes') collectionEl.appendChild(collectThemes(view));
  else if (collectTab === 'avatars') collectionEl.appendChild(collectAppearance(view, 'avatars'));
  else if (collectTab === 'frames') collectionEl.appendChild(collectAppearance(view, 'frames'));
  else collectionEl.appendChild(collectAppearance(view, 'backgrounds'));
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
 * 框与背景组没有默认图（画一个虚线空框）。
 */
function appearanceCell(kind, id, label, image, unlocked, unlockLevel, selected, defaultThumb, custom) {
  const cell = document.createElement('div');
  cell.className = 'appearance-item';
  if (kind !== 'avatar') cell.classList.add('square');
  if (!unlocked) cell.classList.add('locked');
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

  if (!unlocked) {
    pick.title = `Lv.${unlockLevel} 解锁`;
    const lv = document.createElement('span');
    lv.className = 'lv';
    lv.textContent = `Lv.${unlockLevel}`;
    pick.appendChild(lv);
    pick.disabled = true;
  } else {
    pick.title = label;
    pick.addEventListener('click', () => {
      void window.pet?.growthSetAppearance?.(kind, id);
    });
  }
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

/** 一组外观的格子：默认那一格 + 解锁表里的那些。 */
function appearanceGrid(box, kind, items, currentId, defaultLabel, defaultThumb) {
  box.replaceChildren();
  box.appendChild(
    appearanceCell(kind, '', defaultLabel, '', true, 1, !currentId, defaultThumb),
  );
  for (const item of items) {
    box.appendChild(
      appearanceCell(
        kind,
        item.id,
        item.label,
        item.image,
        item.unlocked,
        item.unlockLevel,
        currentId === item.id,
        '',
        item.custom,
      ),
    );
  }
  if (kind === 'avatar') box.appendChild(appearanceUploadCell());
}

/** 抽屉里的形象区：头像、头像框、形象背景三组。 */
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
  appearanceGrid(
    el('appearance-backgrounds'),
    'background',
    a.backgrounds || [],
    a.backgroundId,
    '无背景',
    '',
  );
}

/** 形象区里那排小 tab：头像 / 头像框 / 背景。 */
function switchAppearanceTab(kind) {
  for (const btn of document.querySelectorAll('#appearance-tabs .subtab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.appear === kind));
  }
  el('appearance-avatars').hidden = kind !== 'avatar';
  el('appearance-frames').hidden = kind !== 'frame';
  el('appearance-backgrounds').hidden = kind !== 'background';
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
    }
    calGridEl.appendChild(box);
  }
}

/** 打卡卡片：一张背景图配一句话。 */
function openCard(record) {
  if (!record) return;
  cardImageEl.src = record.image || '';
  cardImageEl.hidden = !record.image;
  cardTextEl.textContent = record.text || '';
  cardSourceEl.textContent = record.source || '';
  cardSourceEl.hidden = !record.source;
  modalEl.hidden = false;
}

function closeCard() {
  modalEl.hidden = true;
}

el('card-close')?.addEventListener('click', closeCard);
modalEl?.addEventListener('click', (e) => {
  if (e.target === modalEl) closeCard();
});

/** 礼物卡片：播 Miya 当初送礼的那一段。 */
function openGift(gift) {
  if (!gift) return;
  giftTitleEl.textContent = gift.label || '';
  giftLineEl.textContent = gift.line || '';
  if (gift.url) {
    giftVideoEl.poster = gift.posterUrl || '';
    giftVideoEl.src = gift.url;
    giftVideoEl.hidden = false;
    giftVideoEl.addEventListener('error', () => {
      giftVideoEl.hidden = true;
    });
    void giftVideoEl.play().catch(() => {});
  } else {
    giftVideoEl.removeAttribute('src');
    giftVideoEl.hidden = true;
  }
  giftModalEl.hidden = false;
}

function closeGift() {
  giftModalEl.hidden = true;
  giftVideoEl.pause();
  giftVideoEl.removeAttribute('src');
}

el('gift-close')?.addEventListener('click', closeGift);
giftModalEl?.addEventListener('click', (e) => {
  if (e.target === giftModalEl) closeGift();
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
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!giftModalEl.hidden) closeGift();
  else if (!avatarModalEl.hidden) closeAvatarLarge();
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

/** 「家」页：当前看着哪间房、哪条片子（用户手选则压过自动挑的）。 */
let houseRoomId = '';
let houseVariantId = '';
let houseSig = '';
/** 正在写日记：写的时候按钮不能点第二次。 */
let diaryWriting = false;

/**
 * 画「家」页。
 *
 * 房间按等级解锁；每间房里按季节·时段·天气备着若干条片子，
 * 默认播当前时间与天气最接近的那条，用户也可以点着换。
 */
function renderHouse(view) {
  const rooms = Array.isArray(view.house?.rooms) ? view.house.rooms : [];
  const unlocked = rooms.filter((r) => r.unlocked);
  const sig = `${rooms.map((r) => `${r.id}:${r.unlocked ? 1 : 0}:${r.current?.id || ''}`).join(',')}#${houseRoomId}#${houseVariantId}`;
  if (sig === houseSig) return;
  houseSig = sig;

  houseEmptyEl.hidden = unlocked.length > 0;
  houseVideoEl.hidden = unlocked.length === 0;

  // 手选的房间解锁了就用它，否则回到第一间能进的房。
  let room = unlocked.find((r) => r.id === houseRoomId) || unlocked[0];
  if (!room) {
    houseRoomsEl.replaceChildren();
    houseVariantsEl.replaceChildren();
    houseVideoEl.removeAttribute('src');
    return;
  }
  houseRoomId = room.id;

  houseRoomsEl.replaceChildren();
  for (const r of rooms) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = r.unlocked ? 'house-chip' : 'house-chip locked';
    chip.textContent = r.unlocked ? r.label : `${r.label} Lv.${r.level}`;
    chip.setAttribute('aria-pressed', String(r.id === room.id));
    if (r.unlocked) {
      chip.addEventListener('click', () => {
        houseRoomId = r.id;
        houseVariantId = '';
        houseSig = '';
        renderHouse(lastView);
      });
    }
    houseRoomsEl.appendChild(chip);
  }

  const variants = Array.isArray(room.variants) ? room.variants : [];
  const picked = variants.find((v) => v.id === houseVariantId) || room.current || variants[0];

  houseVariantsEl.replaceChildren();
  for (const v of variants) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'house-chip';
    chip.textContent = v.label;
    chip.setAttribute('aria-pressed', String(v.id === picked?.id));
    chip.addEventListener('click', () => {
      houseVariantId = v.id;
      houseSig = '';
      renderHouse(lastView);
    });
    houseVariantsEl.appendChild(chip);
  }

  const url = picked?.url || '';
  if (url && houseVideoEl.getAttribute('src') !== url) {
    houseVideoEl.src = url;
    houseVideoEl.poster = picked?.posterUrl || '';
    if (currentTab === 'house') void houseVideoEl.play().catch(() => {});
  }
}

/** 日记：按日期倒着排，一天一条。 */
function renderDiary(view) {
  const entries = Array.isArray(view.diary?.entries) ? view.diary.entries : [];
  const hasToday = Boolean(view.diary?.hasToday);
  diaryWriteEl.disabled = hasToday || diaryWriting;
  diaryWriteEl.textContent = hasToday ? '今天已经写过了' : '写今天的日记';

  diaryListEl.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有日记';
    diaryListEl.appendChild(empty);
    return;
  }
  for (const e of [...entries].reverse()) {
    const card = document.createElement('div');
    card.className = 'diary-entry';
    const date = document.createElement('div');
    date.className = 'diary-date';
    date.textContent = e.date;
    const text = document.createElement('div');
    text.className = 'diary-text';
    text.textContent = e.text;
    card.append(date, text);
    diaryListEl.appendChild(card);
  }
}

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
    const bg = view.appearance?.background || '';
    portraitBgEl.src = bg;
    portraitBgEl.hidden = !bg;
    portraitCardEl.hidden = false;
  } else {
    portraitCardEl.hidden = true;
  }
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

  renderUnlockedBadges(view);
  renderBadges(view);
  renderAppearance(view);
  renderRewards(view);
  renderCollection(view);
  renderCalendar(view);
  renderHouse(view);
  renderDiary(view);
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

// 送来了礼物：当场播给她看。
window.pet?.onGrowthGift?.((gift) => {
  openGift(gift);
  collectionSig = '';
  if (lastView) renderCollection(lastView);
});

diaryWriteEl.addEventListener('click', async () => {
  if (diaryWriting) return;
  diaryWriting = true;
  diaryStatusEl.textContent = '正在写…';
  diaryWriteEl.disabled = true;
  try {
    const res = await window.pet?.growthDiary?.();
    if (res?.view) render(res.view);
    else await load();
    diaryStatusEl.textContent = res?.ok ? '' : res?.message || '没写成';
  } catch (err) {
    console.warn('[miya] 写日记失败：', err?.message);
    diaryStatusEl.textContent = '没写成';
  } finally {
    diaryWriting = false;
    if (lastView) renderDiary(lastView);
  }
});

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
