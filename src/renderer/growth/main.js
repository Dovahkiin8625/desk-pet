import { bindTheme } from '../ui/theme.js';
import { initPersonaName, personaText } from '../ui/persona.js';
import { BADGE_SVG } from './badges.js';

const el = (id) => document.getElementById(id);

const avatarEl = el('avatar');
const nameEl = el('name');
const metaEl = el('meta');
const expFillEl = el('exp-fill');
const expTextEl = el('exp-text');
const streakEl = el('streak');
const checkinBtn = el('checkin');
const rewardsEl = el('rewards');
const badgesEl = el('badges');
const footEl = el('foot');

initPersonaName();
bindTheme(window.pet);

/** 徽章格子只建一次，之后只改状态——重画会把滚动位置与悬停态弄丢。 */
const badgeCells = new Map();
function buildBadges() {
  badgesEl.replaceChildren();
  for (const [id, svg] of Object.entries(BADGE_SVG)) {
    const cell = document.createElement('div');
    cell.className = 'badge locked';
    cell.innerHTML = svg;
    cell.dataset.id = id;
    badgesEl.appendChild(cell);
    badgeCells.set(id, cell);
  }
}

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

function renderBadges(view) {
  const list = Array.isArray(view.achievements) ? view.achievements : [];
  for (const a of list) {
    const cell = badgeCells.get(a.id);
    if (!cell) continue;
    cell.classList.toggle('locked', !a.unlocked);
    cell.title = a.unlocked ? a.name : `${a.name} · ${a.hint}`;
  }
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

  renderBadges(view);
  renderRewards(view);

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

buildBadges();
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
