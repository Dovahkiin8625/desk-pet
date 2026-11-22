import { bindTheme } from '../ui/theme.js';
import { initPersonaName, personaText } from '../ui/persona.js';
import { iconSvg } from '../ui/icons.js';
import { levelIconName, levelTier } from '../../shared/growth.js';
import { BADGE_IMG, BADGE_GROUPS } from './badges.js';

const el = (id) => document.getElementById(id);

/** 等级档位图标（图标 + 文字，数字不省）。 */
function levelIcon(level) {
  const span = document.createElement('span');
  span.className = 'lv-icon';
  span.append(iconSvg(levelIconName(level), { title: `等级 ${levelTier(level).label}` }));
  return span;
}

const avatarEl = el('avatar');
const nameEl = el('name');
const metaEl = el('meta');
const unlockedEl = el('unlocked-badges');
const expFillEl = el('exp-fill');
const expTextEl = el('exp-text');
const streakEl = el('streak');
const checkinBtn = el('checkin');
const rewardsEl = el('rewards');
const badgeDetailEl = el('badge-detail');
const badgeGroupsEl = el('badge-groups');
const collectionEl = el('panel-collection');
const footEl = el('foot');

initPersonaName();
bindTheme(window.pet);

const tabsEl = document.querySelector('.tabs');
const panels = {
  overview: el('panel-overview'),
  badges: el('panel-badges'),
  collection: el('panel-collection'),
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

function switchTab(name) {
  if (!panels[name]) return;
  for (const btn of tabsEl.querySelectorAll('.tab')) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === name));
  }
  for (const [key, node] of Object.entries(panels)) {
    node.hidden = key !== name;
  }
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
  if (a.group === '签到') return '天';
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
  if (g === 80) return `正确率 ${Math.round(p)}%，目标 ${g}%`;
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
    lv.append(levelIcon(r.level), document.createTextNode(`Lv.${r.level}`));
    row.append(label, lv);
    rewardsEl.appendChild(row);
  }
}

/** 收藏 tab：已解锁的动作 + 主题。 */
function renderCollection(view) {
  const motions = Array.isArray(view.motions) ? view.motions : [];
  const themes = Array.isArray(view.themes) ? view.themes : [];
  const sig = `${motions.map((m) => `${m.group}:${m.index}:${m.label}`).join(',')}#${themes
    .map((t) => `${t.id}:${t.unlocked ? 1 : 0}`)
    .join(',')}`;
  if (sig === collectionSig) return;
  collectionSig = sig;

  collectionEl.replaceChildren();

  const actionCard = document.createElement('div');
  actionCard.className = 'card';
  const actionTitle = document.createElement('div');
  actionTitle.className = 'card-title';
  actionTitle.textContent = '已解锁的动作';
  actionCard.appendChild(actionTitle);

  if (!motions.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '还没有解锁的动作';
    actionCard.appendChild(empty);
  } else {
    const groups = new Map();
    for (const m of motions) {
      // 形象不上报分类时退回组名，不然几十个动作全堆在「其他」里。
      const key = m.category || m.group || '其他';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(m);
    }
    for (const [key, items] of groups) {
      const box = document.createElement('div');
      box.className = 'collection-group';
      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = key;
      const list = document.createElement('div');
      list.className = 'action-list';
      for (const m of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'action-item';
        btn.textContent = m.label;
        btn.addEventListener('click', () => {
          window.pet?.growthPlayMotion?.(m.group, m.index);
        });
        list.appendChild(btn);
      }
      box.append(title, list);
      actionCard.appendChild(box);
    }
  }
  collectionEl.appendChild(actionCard);

  const themeCard = document.createElement('div');
  themeCard.className = 'card';
  const themeTitle = document.createElement('div');
  themeTitle.className = 'card-title';
  themeTitle.textContent = '主题';
  themeCard.appendChild(themeTitle);
  const themeList = document.createElement('div');
  themeList.className = 'theme-list';
  if (!themes.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = '暂无主题';
    themeList.appendChild(empty);
  }
  for (const t of themes) {
    const row = document.createElement('div');
    row.className = t.unlocked ? 'theme-item unlocked' : 'theme-item';
    const label = document.createElement('span');
    label.textContent = t.label;
    const state = document.createElement('span');
    state.className = 'state';
    state.append(
      levelIcon(t.unlockLevel),
      document.createTextNode(t.unlocked ? '已解锁' : `Lv.${t.unlockLevel} 解锁`)
    );
    if (t.unlocked) {
      row.classList.add('switchable');
      row.title = '点一下切到这个主题';
      row.addEventListener('click', () => {
        window.pet?.growthSetTheme?.(t.id);
      });
    }
    row.append(label, state);
    themeList.appendChild(row);
  }
  themeCard.appendChild(themeList);
  collectionEl.appendChild(themeCard);
}

/** 把一份成长数据画到页面上。 */
function render(view) {
  if (!view) return;
  const name = view.personaName || personaText('{name}');
  nameEl.textContent = name;
  if (view.avatar) avatarEl.src = view.avatar;
  metaEl.replaceChildren(
    document.createTextNode(`${view.age || 18} 岁 · `),
    levelIcon(view.level),
    document.createTextNode(` Lv.${view.level} · 陪伴 ${formatDuration(view.runtimeMs)}`)
  );

  const ratio = Math.max(0, Math.min(1, Number(view.ratio) || 0));
  expFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
  const need = Math.max(0, Math.round(Number(view.need) || 0));
  const into = Math.max(0, Math.round(Number(view.into) || 0));
  expTextEl.textContent = `经验 ${into} / ${need}　再 ${Math.max(0, need - into)} 点升到 Lv.${view.level + 1}`;

  const streak = view.checkin?.streak || 0;
  streakEl.textContent = `连续签到 ${streak} 天　累计 ${view.checkin?.total || 0} 天`;
  const canCheckin = Boolean(view.checkin?.canCheckin);
  checkinBtn.disabled = !canCheckin;
  checkinBtn.textContent = canCheckin ? '签到' : '今天已签到 ✓';

  renderUnlockedBadges(view);
  renderBadges(view);
  renderRewards(view);
  renderCollection(view);

  const q = view.quiz || {};
  const answered = q.answered || 0;
  const rate = answered ? Math.round(((q.correct || 0) / answered) * 100) : 0;
  footEl.textContent = `答题 ${answered} 题　正确率 ${rate}%`;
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

checkinBtn.addEventListener('click', async () => {
  checkinBtn.disabled = true;
  try {
    const res = await window.pet?.growthCheckin?.();
    if (res?.view) render(res.view);
    else await load();
  } catch (err) {
    console.warn('[miya] 签到失败：', err?.message);
  }
});
