import { bindTheme } from '../ui/theme.js';
import { initPersonaName, personaText } from '../ui/persona.js';
import { BADGE_IMG, BADGE_GROUPS } from './badges.js';

const el = (id) => document.getElementById(id);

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

/** 成就进度里的时长类数值，按目标单位换算成好读的。 */
function formatMetric(value, goal) {
  const v = Math.max(0, Number(value) || 0);
  if (goal >= 86400000) return `${(v / 86400000).toFixed(1)} 天`;
  if (goal >= 3600000) return `${(v / 3600000).toFixed(1)} 小时`;
  if (goal >= 60000) return `${Math.floor(v / 60000)} 分钟`;
  return `${Math.round(v)}`;
}

/** 一枚徽章的图（图片缺失时给一个占位圆，不画裂图）。 */
function badgeImg(id, className) {
  const img = document.createElement('img');
  img.src = BADGE_IMG[id] || '';
  img.alt = '';
  if (className) img.className = className;
  img.addEventListener('error', () => {
    img.remove();
    console.warn('[miya] 徽章素材缺失：', id);
  });
  return img;
}

/** 头图下那条：只放已解锁的，一枚都没有就整条不出现。 */
function renderUnlockedBadges(view) {
  unlockedEl.replaceChildren();
  for (const a of view.achievements || []) {
    if (!a.unlocked) continue;
    const img = badgeImg(a.id);
    img.title = a.name;
    img.addEventListener('click', () => {
      switchTab('badges');
      focusBadge(a.id);
    });
    unlockedEl.appendChild(img);
  }
}

/** 徽章 tab：五组分区，未解锁的灰章。 */
function renderBadges(view) {
  const list = Array.isArray(view.achievements) ? view.achievements : [];
  achievementById.clear();
  for (const a of list) achievementById.set(a.id, a);
  badgeGroupsEl.replaceChildren();
  for (const group of BADGE_GROUPS) {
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
    for (const a of items) {
      const cell = document.createElement('div');
      cell.className = a.unlocked ? 'badge' : 'badge locked';
      cell.dataset.badge = a.id;
      cell.title = a.unlocked ? a.name : `${a.name} · ${a.hint}`;
      cell.appendChild(badgeImg(a.id));
      cell.addEventListener('click', () => showBadgeDetail(a));
      grid.appendChild(cell);
    }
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
  if (a.unlocked) {
    state.textContent = '已解锁';
  } else if (Number(a.goal) === 80) {
    state.textContent = `正确率 ${Math.round(Number(a.progress) || 0)}%，目标 ${a.goal}%`;
  } else {
    state.textContent = `${formatMetric(a.progress, a.goal)} / ${formatMetric(a.goal, a.goal)}`;
  }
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

/** 收藏 tab：已解锁的动作 + 主题的解锁状态。 */
function renderCollection(view) {
  collectionEl.replaceChildren();

  const motions = Array.isArray(view.motions) ? view.motions : [];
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
      const key = m.category || '其他';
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

  const themes = Array.isArray(view.themes) ? view.themes : [];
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
    state.textContent = t.unlocked ? '已解锁' : `Lv.${t.unlockLevel} 解锁`;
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
  metaEl.textContent = `${view.age || 18} 岁 · Lv.${view.level} · 陪伴 ${formatDuration(view.runtimeMs)}`;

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
