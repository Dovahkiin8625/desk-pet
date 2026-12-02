/**
 * 后台任务板的纯逻辑。
 *
 * 页面（board.js）与插件（main.js）都用这里的东西：
 * 状态的中文说法、耗时的说法、快照怎么分组。
 *
 * **不碰 DOM**：这样能单测（见 test/unit/tasks-format.test.js）。
 */

/** 任务状态的中文说法（人看的那份）。 */
export const STATUS_TEXT = Object.freeze({
  queued: '排队中',
  running: '进行中',
  waiting_approval: '等你点头',
  waiting_answer: '等你回答',
  done: '已完成',
  failed: '失败',
  cancelled: '已取消',
  interrupted: '被中断',
});

/** 还没结束的状态（等着点头的也算：它还占着任务的位置）。 */
const ACTIVE = new Set(['queued', 'running', 'waiting_approval', 'waiting_answer']);

/** 状态的中文说法。 */
export function statusText(status) {
  return STATUS_TEXT[status] || String(status || '');
}

/** 把毫秒说成「不到 1 秒」「12 秒」「3 分钟」。 */
export function formatElapsed(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '一会儿';
  if (n < 1000) return '不到 1 秒';
  if (n < 60_000) return `${Math.round(n / 1000)} 秒`;
  return `${Math.round(n / 60_000)} 分钟`;
}

/** 「第 3 步 · fs.list」（没走到那一步就只说工具名）。 */
export function stepLabel(task) {
  const index = Number(task?.stepIndex) || 0;
  const step = String(task?.lastStep || '');
  if (!index) return step;
  if (!step) return `第 ${index} 步`;
  return `第 ${index} 步 · ${step}`;
}

/**
 * 各状态有几个任务。
 *
 * **等着点头的算在跑里**：它还占着任务的位置。
 */
export function countByStatus(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const counts = { running: 0, queued: 0, done: 0, failed: 0, cancelled: 0 };
  for (const task of list) {
    const status = task?.status;
    if (status === 'queued') counts.queued += 1;
    else if (status === 'done') counts.done += 1;
    else if (status === 'failed') counts.failed += 1;
    else if (status === 'cancelled') counts.cancelled += 1;
    else if (ACTIVE.has(status)) counts.running += 1;
  }
  return counts;
}

/** 还没结束吗（排队与等着点头也算）。 */
export function isActive(task) {
  return ACTIVE.has(task?.status);
}

/** 还没结束的任务（排队与等着点头也算）。 */
export function activeTasks(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  return list.filter((task) => isActive(task));
}

/**
 * 列表的顺序：在跑的排前面（新的在前），完了的排后面（新的在前）。
 *
 * 在跑的排前面是有道理的：跑着的任务可能是十分钟前派的，
 * 压在下面就看不见了。
 */
export function sortTasks(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  return [...list].sort((a, b) => {
    const rank = (t) => (isActive(t) ? 0 : 1);
    return rank(a) - rank(b) || Number(b?.createdAt || 0) - Number(a?.createdAt || 0);
  });
}

/**
 * 当前任务：最近起跑的那个还没结束的。
 *
 * 没有在跑的就空着——总览上那一栏就不画。
 */
export function currentTask(tasks) {
  const list = activeTasks(tasks);
  if (!list.length) return null;
  // 起跑时刻晚的在前；都还没起跑就按原来的顺序（新的在前）。
  return [...list].sort((a, b) => Number(b?.startedAt || 0) - Number(a?.startedAt || 0))[0];
}

/** 「14:23:05」（详情页上那一刻是什么时候）。 */
export function formatClock(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = new Date(n);
  const pad = (v) => String(v).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 「12 秒」「3 分 5 秒」「1 小时 2 分」——详情页的耗时。 */
export function formatDuration(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '一会儿';
  const s = Math.floor(n / 1000);
  if (s < 1) return '不到 1 秒';
  if (s < 60) return `${s} 秒`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  if (m < 60) return rest ? `${m} 分 ${rest} 秒` : `${m} 分`;
  return `${Math.floor(m / 60)} 小时 ${m % 60} 分`;
}

/** 「1.2k」「34k」——token 数。 */
export function formatTokens(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1000) return String(Math.round(n));
  if (n < 10000) return `${(n / 1000).toFixed(1)}k`;
  return `${Math.round(n / 1000)}k`;
}

/** 任务号的前几位（完整号放悬停提示里）。 */
export function shortId(taskId) {
  const s = String(taskId || '');
  return s.length > 8 ? s.slice(0, 8) : s;
}

/**
 * 参数的一行预览。
 *
 * 只看前两个键、每个最多 60 字：一眼能看出「它动的是哪个文件」，
 * 又不会被一整屏的 JSON 淹掉。
 */
export function argsPreview(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return '';
  const parts = [];
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined || value === null || value === '') continue;
    const text = typeof value === 'string' ? value : safeJson(value);
    if (!text) continue;
    parts.push(`${key}: ${text.length > 60 ? `${text.slice(0, 60)}…` : text}`);
    if (parts.length >= 2) break;
  }
  return parts.join('  ');
}

/**
 * 最后一步：详情页上那一格。
 *
 * **只看最新的一步**：整条时间线在聊天记录那边（那边把步骤收起来了），
 * 看板这边只留「它现在做到哪了」。
 *
 * 一格说的是「这一刻做了什么」：什么工具、动了什么参数、结果是什么。
 */
export function lastStepNode(steps) {
  const list = Array.isArray(steps) ? steps : [];
  const step = list[list.length - 1];
  if (!step) return null;
  return {
    index: Number(step?.index) || 0,
    tool: String(step?.tool || ''),
    // 有人话就用它（外部 harness 的步骤说「claude code 调了 Read」）。
    label: String(step?.label || ''),
    time: formatClock(step?.at),
    args: argsPreview(step?.args),
    result: String(step?.result || ''),
    error: String(step?.error || ''),
    failed: Boolean(step?.error),
  };
}

/** 前台这一轮的审批不属于任何后台任务——归属得写清楚。 */
const FOREGROUND_OWNER = '当前对话';

/**
 * 审批卡上的归属：这件事是谁要做的。
 *
 * **前台的审批在任务列表里找不到自己**（它不是后台任务）——
 * 那就说是「当前对话」，不能留空白。
 */
export function approvalOwner(approval, tasks) {
  const taskId = String(approval?.taskId || '');
  const list = Array.isArray(tasks) ? tasks : [];
  const task = list.find((t) => String(t?.taskId || '') === taskId);
  if (task) return String(task?.title || '') || shortId(task?.taskId);
  return FOREGROUND_OWNER;
}

/** 结果或失败的那句话。 */
export function resultText(task) {
  const error = String(task?.error || '');
  if (error) return `失败：${error}`;
  return String(task?.result || '');
}

/** 每个状态配一个图标（图标名见 src/shared/icons.js）。 */
const STATUS_ICON = Object.freeze({
  queued: 'clock',
  running: 'activity',
  waiting_approval: 'bell',
  waiting_answer: 'chat',
  done: 'check',
  failed: 'close',
  cancelled: 'close',
  interrupted: 'clock',
});

/** 状态对应的图标名。 */
export function statusIcon(status) {
  return STATUS_ICON[status] || 'dot';
}

/** 任务从哪儿来。 */
const ORIGIN_TEXT = Object.freeze({
  chat: '前台派的',
  plugin: '插件派的',
});

/** 任务来源的说法。 */
export function originText(origin) {
  return ORIGIN_TEXT[origin] || '插件派的';
}

/**
 * 任务分成两堆：还在动的、已经结束的。
 *
 * **活动区按起跑时刻排**（刚起的在前），**已结束区按结束时刻排**。
 */
export function partitionTasks(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const active = list.filter((task) => isActive(task));
  const finished = list.filter((task) => !isActive(task));
  active.sort((a, b) => Number(b?.startedAt || b?.createdAt || 0) - Number(a?.startedAt || a?.createdAt || 0));
  finished.sort(
    (a, b) => Number(b?.finishedAt || b?.createdAt || 0) - Number(a?.finishedAt || a?.createdAt || 0),
  );
  return { active, finished };
}

/**
 * 概览上的那几个数。
 *
 * **总耗时只算已经结束的**：跑着的任务随时会变，算进去只会让数字乱跳。
 * **总 token 算所有还在列表里的**：额度花在哪了，用户要看得见。
 */
export function summaryStats(tasks, maxConcurrent) {
  const list = Array.isArray(tasks) ? tasks : [];
  let elapsedMs = 0;
  let tokens = 0;
  let running = 0;
  for (const task of list) {
    tokens += Number(task?.tokens) || 0;
    if (isActive(task)) {
      running += 1;
      continue;
    }
    elapsedMs += Number(task?.elapsedMs) || 0;
  }
  const max = Number(maxConcurrent) || 0;
  return { elapsedMs, tokens, running, max, maxConcurrent: max };
}

/** 步骤：一格一格看下去的样子。 */
export function stepNodes(steps) {
  const list = Array.isArray(steps) ? steps : [];
  return list.map((step) => ({
    index: Number(step?.index) || 0,
    tool: String(step?.tool || ''),
    label: String(step?.label || ''),
    time: formatClock(step?.at),
    durationMs: Number(step?.durationMs) || 0,
    args: argsText(step?.args),
    result: String(step?.result || ''),
    error: String(step?.error || ''),
    stdout: String(step?.stdout || ''),
    stderr: String(step?.stderr || ''),
    logPath: String(step?.logPath || ''),
    failed: Boolean(step?.error),
  }));
}

/**
 * 一步的摘要：一行话说清「哪一步、做了什么、成了没」。
 *
 * 失败时先说哪一步失败——排查是从这里开始的。
 */
export function stepSummary(node) {
  const tool = node?.tool || node?.label || '工具';
  if (node?.failed) return `${tool} 失败：${firstLine(node.error, 80)}`;
  const body = firstLine(node?.result || '', 80);
  return body ? `${tool}：${body}` : tool;
}

/** 取出第一行（超长的截一段）。 */
export function firstLine(text, limit = 120) {
  const s = String(text ?? '').trim();
  if (!s) return '';
  const line = s.split('\n')[0].trim();
  return line.length > limit ? `${line.slice(0, limit)}…` : line;
}

/** 参数摊成一行（详情页里看的是完整参数）。 */
export function argsText(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return '';
  const parts = [];
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined || value === null || value === '') continue;
    const text = typeof value === 'string' ? value : safeJson(value);
    if (!text) continue;
    parts.push(`${key}: ${text}`);
  }
  return parts.join('\n');
}

/** 上次退出时中断了几个任务（从聊天记录里数）。 */
export function countInterrupted(records) {
  const list = Array.isArray(records) ? records : [];
  return list.filter((r) => r?.kind === 'task' && r?.meta?.status === 'interrupted').length;
}

/** JSON.stringify 不炸的那一版。 */
function safeJson(value) {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}
