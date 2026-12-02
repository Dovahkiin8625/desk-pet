import { bindSurface } from '/src/renderer/ui/pluginPage.js';
import { hydrateIcons, iconSvg } from '/src/renderer/ui/icons.js';
import { bindTheme } from '/src/renderer/ui/theme.js';
import {
  approvalOwner,
  countByStatus,
  currentTask,
  formatClock,
  formatDuration,
  formatElapsed,
  formatTokens,
  isActive,
  originText,
  partitionTasks,
  resultText,
  shortId,
  statusIcon,
  statusText,
  stepLabel,
  stepNodes,
  stepSummary,
  summaryStats,
} from './format.js';

/**
 * 后台任务板。
 *
 * 同一个页面文件当三处用：
 * - **独立窗口**：完整的板——概览、活动、已结束、详情；
 * - **面板**：一张状态卡（点开去独立窗口）；
 * - **桌面挂件**：一个状态灯（点开是浮层）。
 *
 * 靠 `surface.mode` 切（`body.dp-panel` / `body.dp-widget`）。
 *
 * ## 重画的方式
 *
 * **就地更新**：按 taskId 复用节点，只改变了的那几个字。
 * 整页重画会把用户正在输入的「追加要求」抹掉，
 * 也会把刚展开的那一步收起来。
 *
 * ## 数据的来路
 *
 * - 每秒一份**快照**（`tick`）：任务、审批、计数；
 * - **实时事件**（`data`）：agent 有动静就推一条过来——
 *   收到就去取一份新的快照（比等下一秒快）；
 * - **详情**（`act('detail')`）：点开某个任务时取那一份，
 *   步骤是全文（快照里的是预览）。
 */

const surface = bindSurface();

// 页面里的占位图标换成真的 SVG（图标只有一份，见 src/shared/icons.js）。
hydrateIcons();

// 主题：跟着主进程推来的那一套变（小部件是独立窗口，得自己接）。
bindTheme(surface);

const isWidget = surface.mode === 'widget';
const isPanel = Boolean(surface.inPanel);
document.body.classList.toggle('dp-panel', isPanel);
document.body.classList.toggle('dp-widget', isWidget);
document.body.classList.toggle('dp-page', !isWidget);

// 三种形态各画各的：完整的板、面板里的状态卡、挂件上的状态灯。
document.getElementById('board').hidden = isWidget || isPanel;
document.getElementById('panel-card').hidden = !isPanel;
document.getElementById('widget-card').hidden = !isWidget;

/** 现在看哪一层：总览还是详情。 */
let view = 'overview';
/** 详情页在看哪个任务。 */
let selectedId = '';
/** 列表的形态：卡片还是表格。 */
let listView = 'cards';
/** 最近一份快照。 */
let lastPayload = null;
/** taskId → 卡片节点（复用，不重画）。 */
const rows = new Map();
/** 审批 id → 卡片。 */
const cards = new Map();
/** 刚做过的本地状态：下一秒的快照会覆盖它。 */
const localStatus = new Map();
/** 详情页拿到的完整那一份。 */
let detailTask = null;

const countsEl = document.getElementById('counts');
const summaryEl = document.getElementById('summary');
const emptyEl = document.getElementById('empty');
const pendingSecEl = document.getElementById('pending-sec');
const pendingEl = document.getElementById('pending');
const activeSecEl = document.getElementById('active-sec');
const activeEl = document.getElementById('active');
const tableWrapEl = document.getElementById('table-wrap');
const tableEl = document.getElementById('table');
const doneSecEl = document.getElementById('done-sec');
const doneEl = document.getElementById('done');
const overviewEl = document.getElementById('overview');
const detailEl = document.getElementById('detail');
const messageEl = document.getElementById('message');
const viewToggleEl = document.getElementById('view-toggle');

const detailIdEl = document.getElementById('detail-id');
const detailTitleEl = document.getElementById('detail-title');
const detailMetaEl = document.getElementById('detail-meta');
const detailCancelEl = document.getElementById('detail-cancel');
const detailRemoveEl = document.getElementById('detail-remove');
const detailSteerEl = document.getElementById('detail-steer');
const detailNoteEl = document.getElementById('detail-note');
const detailPromptEl = document.getElementById('detail-prompt');
const detailResultEl = document.getElementById('detail-result');
const detailStepsEl = document.getElementById('detail-steps');
const detailStepCountEl = document.getElementById('detail-step-count');

const pcDotEl = document.getElementById('pc-dot');
const pcCountEl = document.getElementById('pc-count');
const pcTitleEl = document.getElementById('pc-title');
const pcStepEl = document.getElementById('pc-step');

const wgRingEl = document.getElementById('wg-ring');
const wgArcEl = document.getElementById('wg-arc');
const wgNameEl = document.getElementById('wg-name');
const wgStatusEl = document.getElementById('wg-status');
const wgPopEl = document.getElementById('wg-pop');

/** 一个元素。 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

/** 任务现在的状态（本地刚改过的优先）。 */
function statusOf(task) {
  return localStatus.get(task?.taskId) || task?.status || '';
}

/** —— 概览 —— */

/** 顶部那排计数。 */
function renderCounts(counts, interrupted) {
  const chips = [];
  const add = (n, label, tone) => {
    if (!n) return;
    const chip = el('span', 'chip', `${n} ${label}`);
    if (tone) chip.dataset.tone = tone;
    chips.push(chip);
  };
  add(counts.running, '在跑', 'accent');
  add(counts.queued, '排队');
  add(counts.done, '已完成');
  add(counts.failed, '失败', 'danger');
  add(counts.cancelled, '已取消');
  if (interrupted) add(interrupted, '上次被中断');
  countsEl.replaceChildren(...chips);
}

/** 概览上的几个数。 */
function renderSummary(tasks, maxConcurrent) {
  const stats = summaryStats(tasks, maxConcurrent);
  const blocks = [
    { label: '总耗时', value: formatDuration(stats.elapsedMs) },
    { label: '总 token', value: formatTokens(stats.tokens) || '0' },
    {
      label: '并发',
      value: `${stats.running}`,
      unit: `/ ${stats.maxConcurrent || 1}`,
    },
  ];
  const nodes = blocks.map((item) => {
    const box = el('div', 'stat');
    box.append(el('div', 'stat-label', item.label));
    const value = el('div', 'stat-value', item.value);
    if (item.unit) {
      const unit = el('small', '', item.unit);
      value.append(unit);
    }
    box.append(value);
    return box;
  });
  summaryEl.replaceChildren(...nodes);
}

/** 待答审批的一张卡片。 */
function createApproval() {
  const card = el('div', 'appr');
  const risk = el('span', 'appr-risk');
  const text = el('div', 'appr-text');
  const owner = el('div', 'appr-owner');
  const actions = el('div', 'appr-actions');
  for (const item of [
    { decision: 'allow', text: '允许' },
    { decision: 'deny', text: '拒绝' },
    { decision: 'always', text: '自动' },
    { decision: 'cancel', text: '取消任务' },
  ]) {
    const button = el('button', 'dp-button small', item.text);
    button.dataset.act = 'answer';
    button.dataset.decision = item.decision;
    actions.append(button);
  }
  card.append(risk, text, owner, actions);
  return { card, risk, text, owner };
}

/** 对齐审批卡片：来一张画一张，走了一张收走。 */
function syncApprovals(approvals, tasks) {
  const seen = new Set();
  for (const approval of approvals) {
    const id = String(approval?.id || '');
    if (!id) continue;
    seen.add(id);
    let item = cards.get(id);
    if (!item) {
      item = createApproval();
      cards.set(id, item);
      pendingEl.appendChild(item.card);
    }
    item.card.dataset.approval = id;
    const risk = String(approval?.risk || '');
    item.risk.textContent = risk ? `风险：${risk}` : '';
    item.risk.hidden = !risk;
    item.text.textContent = String(approval?.text || '');
    item.owner.textContent = approvalOwner(approval, tasks);
  }
  for (const [id, item] of [...cards]) {
    if (seen.has(id)) continue;
    cards.delete(id);
    item.card.remove();
  }
}

/** 一个任务卡。 */
function createRow() {
  const card = el('div', 'tcard');
  const head = el('div', 'tc-head');
  const icon = el('span', 'tc-icon');
  const title = el('span', 'tc-title');
  const tag = el('span', 'tc-tag');
  const time = el('span', 'tc-time');
  head.append(icon, title, tag, time);

  const bar = el('div', 'tc-bar');
  const fill = el('i');
  bar.append(fill);

  const sub = el('div', 'tc-sub');
  const step = el('span', 'tc-step');
  const token = el('span', 'tc-token');
  const cancel = el('button', 'dp-button small', '停掉');
  cancel.dataset.act = 'cancel';
  sub.append(step, token, cancel);

  card.append(head, bar, sub);
  return { card, icon, title, tag, time, bar, fill, step, token, cancel };
}

/** 把一张卡画成任务现在的样子。 */
function updateRow(item, task, maxElapsed) {
  const status = statusOf(task);
  item.card.dataset.task = task.taskId;
  item.card.dataset.status = status;
  item.icon.replaceChildren(iconSvg(statusIcon(status)));
  item.title.textContent = task.title || task.taskId;
  item.title.title = task.title || '';
  item.tag.textContent = statusText(status);
  item.time.textContent = formatElapsed(task.elapsedMs);

  // 耗时条：跟这一堆里跑得最久的那个比。
  const elapsed = Number(task.elapsedMs) || 0;
  const ratio = isActive(task) && maxElapsed > 0 ? Math.min(1, elapsed / maxElapsed) : 0;
  item.bar.hidden = ratio <= 0;
  item.fill.style.width = `${Math.round(ratio * 100)}%`;

  const step = stepLabel(task);
  item.step.textContent = step;
  item.step.hidden = !step;
  // 看板里的 `lastStep` 是「工具名 出错」的时候，这一步就是失败的。
  item.step.dataset.failed = /出错$/.test(String(task.lastStep || '')) ? 'true' : 'false';

  const tokens = formatTokens(task.tokens);
  item.token.textContent = tokens ? `${tokens} token` : '';
  item.token.hidden = !tokens;

  item.cancel.hidden = !isActive(task);
}

/** 对齐任务卡：复用已有的节点，多的删掉，位置跟着分区走。 */
function syncRows(active, finished) {
  const maxElapsed = Math.max(
    0,
    ...active.map((task) => Number(task.elapsedMs) || 0),
  );
  const seen = new Set();
  let prev = null;
  const place = (task, container) => {
    const id = String(task?.taskId || '');
    if (!id) return;
    seen.add(id);
    let item = rows.get(id);
    if (!item) {
      item = createRow();
      rows.set(id, item);
    }
    updateRow(item, task, maxElapsed);
    const target = prev ? prev.card.nextSibling : container.firstChild;
    if (item.card !== target) container.insertBefore(item.card, target);
    prev = item;
  };
  for (const task of active) place(task, activeEl);
  prev = null;
  for (const task of finished) place(task, doneEl);
  for (const [id, item] of [...rows]) {
    if (seen.has(id)) continue;
    rows.delete(id);
    item.card.remove();
  }
}

/** 表格视图。 */
function renderTable(active, finished) {
  const table = el('table', 'dtable');
  const head = el('thead');
  const headRow = el('tr');
  for (const [label, cls] of [
    ['状态', ''],
    ['标题', ''],
    ['当前步骤', 'col-step'],
    ['已用', ''],
    ['token', 'col-token'],
    ['创建于', ''],
  ]) {
    const th = el('th', cls, label);
    headRow.append(th);
  }
  head.append(headRow);
  const body = el('tbody');
  for (const task of [...active, ...finished]) {
    const tr = el('tr');
    tr.dataset.task = task.taskId;
    const statusCell = el('td');
    const status = el('span', 't-status');
    const dot = el('span', 'dot');
    dot.dataset.status = statusOf(task);
    status.append(dot, document.createTextNode(statusText(statusOf(task))));
    statusCell.append(status);
    const titleCell = el('td', 't-title', task.title || task.taskId);
    titleCell.title = task.title || '';
    const stepCell = el('td', 'col-step', stepLabel(task));
    const timeCell = el('td', 'num', formatElapsed(task.elapsedMs));
    const tokenCell = el('td', 'num col-token', formatTokens(task.tokens) || '—');
    const createdCell = el('td', 'num', formatClock(task.createdAt) || '—');
    tr.append(statusCell, titleCell, stepCell, timeCell, tokenCell, createdCell);
    body.append(tr);
  }
  table.append(head, body);
  return table;
}

/** —— 详情 —— */

/** 一步的完整内容：结果、错误、原始输出、日志路径。 */
function stepFullText(node) {
  const parts = [];
  if (node.error) parts.push(node.error);
  if (node.result) parts.push(node.result);
  if (node.stdout) parts.push(node.stdout);
  if (node.stderr) parts.push(node.stderr);
  if (node.logPath) parts.push(`日志文件：${node.logPath}`);
  return parts.join('\n\n');
}

/** 展开了哪几步（重画时别把它们收起来）。 */
const expandedSteps = new Set();

/** 画一条步骤。 */
function renderStep(node, key) {
  const box = el('div', 'step');
  box.dataset.failed = node.failed ? 'true' : 'false';

  const head = el('div', 'sp-head');
  head.append(el('span', 'sp-time', node.time));
  const tool = el('span', 'sp-tool', node.tool || node.label || '工具');
  // 人话标签放悬停提示里：看板是排查用的，工具名要认得出来。
  tool.title = String(node.label || '');
  head.append(tool);
  if (node.durationMs > 0) head.append(el('span', 'sp-dur', `用了 ${formatDuration(node.durationMs)}`));
  box.append(head);

  if (node.args) box.append(el('div', 'sp-line', node.args));

  const summary = stepSummary(node);
  const summaryEl = el('div', 'sp-line', summary);
  summaryEl.dataset.failed = node.failed ? 'true' : 'false';
  box.append(summaryEl);

  const full = stepFullText(node);
  if (full && full !== summary) {
    const toggle = el('button', 'sp-toggle');
    const pre = el('pre', 'sp-full', full);
    const open = expandedSteps.has(key);
    pre.hidden = !open;
    toggle.textContent = open ? '收起' : '展开全文';
    toggle.addEventListener('click', () => {
      const next = pre.hidden;
      pre.hidden = !next;
      toggle.textContent = next ? '收起' : '展开全文';
      if (next) expandedSteps.add(key);
      else expandedSteps.delete(key);
    });
    box.append(toggle, pre);
  }
  return box;
}

/** 详情层。 */
function renderDetail(task) {
  const status = statusOf(task);
  const active = isActive(task);

  detailTitleEl.textContent = task.title || task.taskId;
  detailIdEl.textContent = `#${shortId(task.taskId)}`;
  detailIdEl.title = task.taskId;

  const parts = [statusText(status)];
  const created = formatClock(task.createdAt);
  if (created) parts.push(`创建于 ${created}`);
  parts.push(active ? `已用 ${formatDuration(task.elapsedMs)}` : `耗时 ${formatDuration(task.elapsedMs)}`);
  const tokens = formatTokens(task.tokens);
  if (tokens) parts.push(`${tokens} token`);
  parts.push(originText(task.origin));
  detailMetaEl.textContent = parts.join(' · ');

  detailCancelEl.hidden = !active;
  detailRemoveEl.hidden = active;
  detailSteerEl.hidden = !active;

  const prompt = String(task.prompt || '');
  detailPromptEl.textContent = prompt || '（没有记下原始指令）';
  detailPromptEl.hidden = !prompt;

  const result = resultText(task);
  detailResultEl.textContent = result;
  detailResultEl.hidden = !result;
  detailResultEl.classList.toggle('is-error', Boolean(task.error));

  const steps = stepNodes(task.steps);
  detailStepCountEl.textContent = steps.length ? `（${steps.length}）` : '';
  const taskId = String(task.taskId || '');
  detailStepsEl.replaceChildren(...steps.map((node) => renderStep(node, `${taskId}:${node.index}`)));
}

/** 取一份详情（步骤是全文的那一份）。 */
async function loadDetail(taskId) {
  const res = await surface.act('detail', { taskId });
  if (res?.ok && res.task) return res.task;
  return null;
}

/** —— 三种形态的渲染 —— */

function renderOverview(payload) {
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const counts = countByStatus(tasks);
  const interrupted = Number(payload.interrupted) || 0;
  renderCounts(counts, interrupted);
  renderSummary(tasks, payload.maxConcurrent);

  const approvals = Array.isArray(payload.approvals) ? payload.approvals : [];
  syncApprovals(approvals, tasks);
  pendingSecEl.hidden = !approvals.length;

  const { active, finished } = partitionTasks(tasks);
  const isTable = listView === 'table';
  // 卡片与表格换着来：旧的那些别留在里面。
  activeEl.replaceChildren();
  doneEl.replaceChildren();
  tableEl.replaceChildren();
  tableWrapEl.hidden = !isTable;
  activeSecEl.hidden = isTable || !active.length;
  doneSecEl.hidden = isTable || !finished.length;
  if (isTable) {
    tableEl.append(renderTable(active, finished));
  } else {
    syncRows(active, finished);
  }

  emptyEl.hidden = Boolean(tasks.length || approvals.length);
  emptyEl.textContent = '现在没有后台任务';
}

/** 面板里那张状态卡。 */
function renderPanel(payload) {
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const counts = countByStatus(tasks);
  const current = currentTask(tasks);
  pcDotEl.dataset.status = current ? statusOf(current) : 'idle';
  const parts = [];
  if (counts.running) parts.push(`${counts.running} 在跑`);
  if (counts.queued) parts.push(`${counts.queued} 排队`);
  if (counts.failed) parts.push(`${counts.failed} 失败`);
  pcCountEl.textContent = parts.join(' · ') || '没有在跑的任务';
  pcTitleEl.textContent = current ? current.title || current.taskId : '';
  pcTitleEl.hidden = !current;
  const step = current ? stepLabel(current) : '';
  pcStepEl.textContent = step;
  pcStepEl.hidden = !step;
}

/** 挂件上那个状态灯。 */
function renderWidget(payload) {
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const counts = countByStatus(tasks);
  const current = currentTask(tasks);
  const max = Number(payload.maxConcurrent) || 1;
  const ratio = Math.min(1, counts.running / max);

  const circumference = 2 * Math.PI * 20;
  wgArcEl.setAttribute('stroke-dasharray', String(circumference));
  wgArcEl.setAttribute('stroke-dashoffset', String(circumference * (1 - ratio)));
  wgRingEl.dataset.tone = counts.running ? (counts.failed ? 'danger' : 'busy') : 'idle';

  wgNameEl.textContent = current ? current.title || current.taskId : '现在没有在跑的任务';
  const parts = [];
  if (counts.running) parts.push(`${counts.running} 在跑`);
  if (counts.queued) parts.push(`${counts.queued} 排队`);
  wgStatusEl.textContent = parts.join(' · ') || '空闲';

  // 浮层里列在跑的任务。
  const active = tasks.filter((task) => isActive(task));
  const items = active.map((task) => {
    const row = el('div', 'wg-row');
    const dot = el('span', 'dot');
    dot.dataset.status = statusOf(task);
    const name = el('span', 'wg-name', task.title || task.taskId);
    row.append(dot, name, el('span', 'tc-time', formatElapsed(task.elapsedMs)));
    return row;
  });
  if (!items.length) items.push(el('div', 'wg-row', '现在没有在跑的任务'));
  const open = el('button', 'dp-button small', '打开后台任务');
  open.addEventListener('click', () => void act('open-window'));
  items.push(open);
  wgPopEl.replaceChildren(...items);
}

/** 一份快照画上去。 */
function render(payload) {
  if (!payload) return;
  lastPayload = payload;
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];

  // 详情页看的那个任务没了（被移走了）：回总览。
  if (view === 'detail' && !tasks.some((task) => String(task?.taskId || '') === selectedId)) {
    view = 'overview';
    selectedId = '';
    detailTask = null;
  }

  if (isWidget) {
    renderWidget(payload);
    reportHeight();
    return;
  }
  if (isPanel) {
    renderPanel(payload);
    reportHeight();
    return;
  }

  overviewEl.hidden = view !== 'overview';
  detailEl.hidden = view !== 'detail';
  if (view === 'detail') {
    const task = detailTask || tasks.find((t) => String(t?.taskId || '') === selectedId);
    if (task) renderDetail(task);
  } else {
    renderOverview(payload);
  }

  // 本地刚改的状态这一轮用完了：作废，下一秒听快照的。
  localStatus.clear();
  reportHeight();
}

/**
 * 面板里插件页面的固定高度。
 *
 * 面板里那张卡就那么高：页面报一个定值，
 * 任务再多面板也不跟着变长。
 */
const PANEL_HEIGHT = 172;
/** 面板里只报一次。 */
let panelHeightReported = false;

/** 报高度。 */
function reportHeight() {
  if (isPanel) {
    if (panelHeightReported) return;
    panelHeightReported = true;
    surface.setHeight(PANEL_HEIGHT);
    return;
  }
  requestAnimationFrame(() => {
    const rect = document.body.getBoundingClientRect();
    surface.setHeight(Math.ceil(Math.max(rect.height, document.body.scrollHeight)));
  });
}

/** 做一件事，把结果说出来。 */
async function act(actionId, payload) {
  const res = await surface.act(actionId, payload);
  const ok = Boolean(res?.ok);
  if (ok && actionId === 'cancel') localStatus.set(payload.taskId, 'cancelled');
  if (ok && actionId === 'archive') {
    const item = rows.get(payload.taskId);
    item?.card.remove();
    rows.delete(payload.taskId);
    if (selectedId === payload.taskId) {
      view = 'overview';
      selectedId = '';
      detailTask = null;
    }
  }
  if (ok && actionId === 'answer') {
    const item = cards.get(payload.id);
    item?.card.remove();
    cards.delete(payload.id);
  }
  messageEl.textContent = String(res?.message || '');
  return res;
}

/** 追加要求：把那句话送出去。 */
async function sendSteer(taskId) {
  const note = String(detailNoteEl.value || '').trim();
  if (!note || !taskId) return;
  detailNoteEl.value = '';
  await act('steer', { taskId, note });
}

/** 进详情。 */
async function openDetail(taskId) {
  if (!taskId || !lastPayload) return;
  if (selectedId !== taskId) detailNoteEl.value = '';
  selectedId = taskId;
  detailTask = null;
  view = 'detail';
  render(lastPayload);
  const full = await loadDetail(taskId);
  if (full && selectedId === taskId) {
    detailTask = full;
    render(lastPayload);
  }
}

/** 回总览。 */
function backToOverview() {
  view = 'overview';
  selectedId = '';
  detailTask = null;
  if (lastPayload) render(lastPayload);
}

/** 实时事件到了：去取一份新的快照（比等下一秒快）。 */
let refreshTimer = null;
function scheduleRefresh() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(async () => {
    refreshTimer = null;
    const payload = await surface.data();
    if (payload) render(payload);
  }, 180);
}

/** 详情页里的那一个任务有动静：重新取一次详情。 */
let detailTimer = null;
function scheduleDetailRefresh(taskId) {
  if (detailTimer || view !== 'detail' || selectedId !== taskId) return;
  detailTimer = setTimeout(async () => {
    detailTimer = null;
    const full = await loadDetail(taskId);
    if (full && selectedId === taskId && view === 'detail') {
      detailTask = full;
      render(lastPayload);
    }
  }, 220);
}

document.getElementById('detail-back').addEventListener('click', () => {
  backToOverview();
});

viewToggleEl.addEventListener('click', (event) => {
  const button = event.target.closest?.('button[data-view]');
  if (!button) return;
  listView = button.dataset.view === 'table' ? 'table' : 'cards';
  for (const item of viewToggleEl.querySelectorAll('button[data-view]')) {
    item.setAttribute('aria-pressed', String(item === button));
  }
  if (lastPayload) render(lastPayload);
});

document.getElementById('pc-open').addEventListener('click', () => {
  void act('open-window');
});

document.getElementById('wg-expand').addEventListener('click', () => {
  surface.window.setMode('window');
});
document.getElementById('wg-close').addEventListener('click', () => {
  surface.window.close();
});

const wrapEl = document.getElementById('wrap');

wrapEl.addEventListener('click', (event) => {
  const button = event.target.closest?.('button[data-act]');
  if (button) {
    const actionId = button.dataset.act;
    if (actionId === 'answer') {
      const card = button.closest('[data-approval]');
      void act('answer', { id: card?.dataset.approval || '', decision: button.dataset.decision || '' });
      return;
    }
    if (actionId === 'steer-send') {
      void sendSteer(selectedId);
      return;
    }
    // 停掉与从列表移除：列表的行上有点，详情层里也有。
    const holder = button.closest('[data-task]');
    const taskId = holder?.dataset.task || selectedId;
    if (actionId === 'cancel') {
      void act('cancel', { taskId });
      return;
    }
    if (actionId === 'archive') {
      void act('archive', { taskId });
    }
    return;
  }
  // 点一行：进详情（挂件与面板太小，只看状态）。
  const holder = event.target.closest?.('[data-task]');
  if (!holder || isWidget || isPanel) return;
  void openDetail(holder.dataset.task || '');
});

wrapEl.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  if (event.target !== detailNoteEl) return;
  event.preventDefault();
  void sendSteer(selectedId);
});

// 挂件：点一下弹浮层。
wgRingEl.addEventListener('click', () => {
  wgPopEl.hidden = !wgPopEl.hidden;
});

// 首份快照：打开时给一次。
void surface.data().then((payload) => render(payload));

// 每秒一份快照。
surface.onTick((payload) => render(payload));

// 实时事件：agent 有动静就推一条过来。
surface.onData((payload) => {
  const entry = payload?.entry;
  const meta = entry?.meta;
  const taskId = String(meta?.taskId || '');
  if (!taskId) return;
  if (entry.kind === 'task' && meta.status) localStatus.set(taskId, String(meta.status));
  scheduleRefresh();
  scheduleDetailRefresh(taskId);
});
