import { hydrateIcons } from '/src/renderer/ui/icons.js';
import { createDrawer } from '/src/renderer/ui/drawer.js';
import { bindTheme } from '/src/renderer/ui/theme.js';
import { initPersonaName } from '/src/renderer/ui/persona.js';
import { collectTypes, filterEvents, sortEventsDesc, toExportJson } from '/src/shared/debug/events.js';
import { argsFromInputs, fieldsFromSchema } from '/src/shared/debug/schema.js';
import { initGrowth, renderGrowth } from './growth.js';
import {
  callSourceLabel,
  extractDetail,
  formatDuration,
  formatTime,
  isLongText,
  messageText,
  stringifyJson,
} from '/src/shared/debug/page.js';

/**
 * 调试控制台页面。
 *
 * 它是**顶层页面**（自己的窗口），不是插件页面：
 * 与主进程之间的通道就是 preload 上那一份 `window.debug`。
 */

const surface = {
  /** 打开时的第一份快照。 */
  data: () => window.debug?.snapshot?.() ?? Promise.resolve(null),
  /** 执行一个动作。 */
  act: (actionId, payload) => window.debug?.act?.(actionId, payload) ?? Promise.resolve(null),
  /** 主进程推来的东西。 */
  onData: (cb) => window.debug?.onData?.(cb) || (() => {}),
};
let snapshot = null;
let currentNav = 'overview';

const shellEl = document.getElementById('shell');
const overviewEl = document.getElementById('overview');

function $(id) {
  return document.getElementById(id);
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = String(text);
  return node;
}

function line(name, value) {
  const row = el('div', 'ov-line');
  row.appendChild(el('span', null, name));
  row.appendChild(el('span', null, value));
  return row;
}

function card(title, value) {
  const box = el('div', 'ov-card');
  box.appendChild(el('div', 'ov-title', title));
  box.appendChild(el('div', 'ov-value', value));
  return box;
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInline(md) {
  let s = escHtml(md);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  s = s.replace(/_([^_\n]+)_/g, '<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return s;
}

function renderMarkdown(src) {
  const text = String(src ?? '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const out = [];
  let i = 0;
  let inCode = false;
  let code = [];
  let listType = '';
  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = '';
    }
  };
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      if (inCode) {
        out.push(`<pre><code>${escHtml(code.join('\n'))}</code></pre>`);
        code = [];
        inCode = false;
      } else {
        closeList();
        inCode = true;
      }
      i += 1;
      continue;
    }
    if (inCode) {
      code.push(line);
      i += 1;
      continue;
    }
    if (/^\s*$/.test(line)) {
      closeList();
      i += 1;
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeList();
      const level = h[1].length;
      out.push(`<h${level}>${renderInline(h[2])}</h${level}>`);
      i += 1;
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      closeList();
      out.push('<hr />');
      i += 1;
      continue;
    }
    const bq = line.match(/^>\s?(.*)$/);
    if (bq) {
      closeList();
      out.push(`<blockquote><p>${renderInline(bq[1])}</p></blockquote>`);
      i += 1;
      continue;
    }
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    if (ul) {
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        out.push('<ul>');
      }
      out.push(`<li>${renderInline(ul[1])}</li>`);
      i += 1;
      continue;
    }
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ol) {
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        out.push('<ol>');
      }
      out.push(`<li>${renderInline(ol[1])}</li>`);
      i += 1;
      continue;
    }
    closeList();
    const para = [line];
    i += 1;
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !lines[i].startsWith('```') && !/^(#{1,4})\s+/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i]) && !/^>\s?/.test(lines[i])) {
      para.push(lines[i]);
      i += 1;
    }
    out.push(`<p>${para.map(renderInline).join('<br />')}</p>`);
  }
  if (inCode) out.push(`<pre><code>${escHtml(code.join('\n'))}</code></pre>`);
  closeList();
  return out.join('\n');
}

/* ---------- 导航 ---------- */

function nav(sectionId) {
  currentNav = String(sectionId || 'overview');
  for (const btn of document.querySelectorAll('#nav .nav-item')) {
    btn.classList.toggle('active', btn.dataset.nav === currentNav);
  }
  for (const section of document.querySelectorAll('#main .section')) {
    section.hidden = section.id !== `sec-${currentNav}`;
  }
  if (currentNav === 'llm' && !llmLoaded && !llmLoading) {
    void loadLlmRecords();
  }
  if (currentNav === 'plugins') {
    void ensurePluginSelection();
  }
  if (currentNav === 'prompts') {
    void loadPrompts();
  }
}

/* ---------- 总览 ---------- */

function renderStatusBar(snap) {
  const debug = $('status-debug');
  const llmKey = $('status-llm-key');
  const model = $('status-model');
  if (debug) debug.textContent = snap.debugMode ? '调试模式 开' : '调试模式 关';
  if (llmKey) llmKey.textContent = `LLM Key: ${snap.keys?.llm?.mask || '未配置'}`;
  if (model) model.textContent = `模型 ${snap.llm?.model || '未配置'}`;
}

function renderOverview(snap) {
  overviewEl.replaceChildren();
  if (!snap?.ok) {
    overviewEl.appendChild(el('div', 'ov-value not-ready', snap?.error || '调试接口未就绪'));
    return;
  }

  const grid = el('div', 'ov-grid');
  grid.appendChild(card('调试模式', snap.debugMode ? '开' : '关'));
  grid.appendChild(card('事件缓冲', String(snap.events?.total ?? 0)));
  grid.appendChild(card('插件', String(snap.plugins?.length ?? 0)));
  grid.appendChild(card('已注册工具', String(snap.tools?.length ?? 0)));
  const statusCard = card('系统状态', snap.status?.text || '—');
  statusCard.classList.add('wide');
  grid.appendChild(statusCard);
  overviewEl.appendChild(grid);

  const llmCard = el('div', 'ov-card');
  llmCard.appendChild(el('div', 'ov-title', 'LLM（当前生效）'));
  llmCard.appendChild(line('模型', snap.llm?.model || '未配置'));
  llmCard.appendChild(line('接口地址', snap.llm?.baseUrl || '未配置'));
  llmCard.appendChild(line('温度', String(snap.llm?.temperature ?? '—')));
  llmCard.appendChild(line('最大长度', String(snap.llm?.maxTokens ?? '—')));
  llmCard.appendChild(line('Key', snap.keys?.llm?.mask || '未配置'));
  overviewEl.appendChild(llmCard);

  const agentCard = el('div', 'ov-card');
  agentCard.appendChild(el('div', 'ov-title', 'Agent'));
  agentCard.appendChild(line('派单模式', snap.agent?.dispatch || '—'));
  agentCard.appendChild(line('审批档位', snap.agent?.approvalPolicy || '—'));
  overviewEl.appendChild(agentCard);

  const missing = Object.entries(snap.capabilities || {})
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (missing.length) {
    const c = el('div', 'ov-card');
    c.appendChild(el('div', 'ov-title', '未就绪'));
    c.appendChild(el('div', 'ov-value not-ready', missing.join('、')));
    overviewEl.appendChild(c);
  }

  const actions = el('div', 'toolbar');
  const clearBtn = el('button', 'dp-button danger', '清空事件缓冲');
  let armed = false;
  clearBtn.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      clearBtn.textContent = '再点一次确认清空';
      setTimeout(() => {
        armed = false;
        clearBtn.textContent = '清空事件缓冲';
      }, 4000);
      return;
    }
    armed = false;
    clearBtn.textContent = '清空事件缓冲';
    await surface.act('events:clear', {});
    llmRecords = [];
    llmSelectedId = '';
    llmLoaded = false;
    renderLlmRecords();
    await refresh();
  });
  actions.appendChild(clearBtn);
  overviewEl.appendChild(actions);
}

/* ---------- LLM 调用记录（复用原逻辑） ---------- */

let llmRecords = [];
let llmSelectedId = '';
let llmLoaded = false;
let llmLoading = null;

function isLlmCallEvent(event) {
  return String(event?.type || '').startsWith('llm.call');
}

async function loadLlmRecords() {
  if (llmLoading) return llmLoading;
  llmLoading = (async () => {
    try {
      const result = await surface.act('events:list', { limit: 2000, type: 'llm.call' });
      const items = result?.ok && Array.isArray(result.events?.items) ? result.events.items : [];
      llmRecords = sortEventsDesc(items.filter(isLlmCallEvent));
      llmLoaded = true;
      if (llmSelectedId && !llmRecords.some((item) => String(item.id) === llmSelectedId)) {
        llmSelectedId = '';
      }
      if (!llmSelectedId && llmRecords[0]) llmSelectedId = String(llmRecords[0].id || '');
      renderLlmRecords();
    } finally {
      llmLoading = null;
    }
  })();
  return llmLoading;
}

function pushLlmRecord(event) {
  if (!isLlmCallEvent(event)) return;
  const id = String(event?.id ?? '');
  const existed = llmRecords.some((item) => String(item.id) === id);
  llmRecords = [event, ...llmRecords.filter((item) => String(item.id) !== id)];
  if (llmRecords.length > 2000) llmRecords = llmRecords.slice(0, 2000);
  if (!llmSelectedId) llmSelectedId = id;
  if (currentNav === 'llm') {
    if (!existed) {
      const key = recordGroupKey(event);
      const selected = llmRecords.find((item) => String(item.id) === llmSelectedId);
      if (selected && recordGroupKey(selected) === key) {
        llmSelectedId = id;
      }
    }
    renderLlmRecords();
  }
}

function recordGroupKey(item) {
  const taskId = String(item?.taskId || '');
  if (taskId) return `task:${taskId}`;
  const groupId = String(item?.callGroupId || '');
  if (groupId) return `call:${groupId}`;
  return `id:${String(item?.id || '')}`;
}

function usageTotal(item) {
  const usage = item?.response?.usage || item?.usage || null;
  if (!usage || typeof usage !== 'object') return null;
  const n = Number(usage.total_tokens ?? usage.totalTokens);
  return Number.isFinite(n) ? n : null;
}

function buildTriggerGroups(records) {
  const map = new Map();
  for (const item of Array.isArray(records) ? records : []) {
    const key = recordGroupKey(item);
    let group = map.get(key);
    if (!group) {
      group = { key, items: [] };
      map.set(key, group);
    }
    group.items.push(item);
  }
  const groups = [...map.values()].map((group) => {
    const items = group.items.slice().sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
    const latest = items[items.length - 1] || items[0] || null;
    const durationTotal = items.reduce((sum, item) => sum + (Number(item.durationMs) || 0), 0);
    let tokenTotal = 0;
    let hasToken = false;
    for (const item of items) {
      const t = usageTotal(item);
      if (t != null) {
        tokenTotal += t;
        hasToken = true;
      }
    }
    const models = [...new Set(items.map((item) => String(item?.request?.model || '')).filter(Boolean))];
    const failed = items.some((item) => item.ok === false);
    return { key: group.key, items, latest, durationTotal, tokenTotal: hasToken ? tokenTotal : null, models, failed };
  });
  groups.sort((a, b) => Number(b.latest?.ts || 0) - Number(a.latest?.ts || 0));
  return groups;
}

function renderLlmRecords() {
  const listEl = $('llm-records');
  const detailEl = $('llm-detail');
  if (!listEl || !detailEl) return;
  listEl.replaceChildren();
  detailEl.replaceChildren();

  if (!llmRecords.length) {
    listEl.appendChild(el('div', 'llm-empty', '还没有 LLM 调用记录'));
    detailEl.appendChild(el('div', 'llm-empty', '暂无可展示的调用信息'));
    return;
  }

  const groups = buildTriggerGroups(llmRecords);
  let selectedGroup = groups.find((group) => group.items.some((item) => String(item.id) === llmSelectedId)) || null;
  if (!selectedGroup) selectedGroup = groups[0];
  if (!selectedGroup) {
    listEl.appendChild(el('div', 'llm-empty', '还没有 LLM 调用记录'));
    detailEl.appendChild(el('div', 'llm-empty', '暂无可展示的调用信息'));
    return;
  }

  let selected = selectedGroup.items.find((item) => String(item.id) === llmSelectedId) || null;
  if (!selected) selected = selectedGroup.latest || selectedGroup.items[selectedGroup.items.length - 1];
  llmSelectedId = String(selected?.id || '');

  for (const group of groups) {
    const representative = group.latest || group.items[group.items.length - 1];
    const active = group.key === selectedGroup.key;
    const btn = el('button', `llm-record${active ? ' active' : ''}`);
    btn.type = 'button';
    const top = el('div', 'llm-record-top');
    top.appendChild(el('span', `llm-badge ${group.failed ? 'fail' : 'ok'}`, group.failed ? '失败' : '成功'));
    top.appendChild(el('span', null, callSourceLabel(representative)));
    top.appendChild(el('span', null, formatTime(representative?.ts)));
    btn.appendChild(top);
    const meta = el('div', 'llm-record-meta');
    if (group.models.length === 1) meta.appendChild(el('span', null, `模型 ${group.models[0]}`));
    else if (group.models.length > 1) meta.appendChild(el('span', null, `模型 ${group.models.length} 个`));
    meta.appendChild(el('span', null, `调用 ${group.items.length} 次`));
    meta.appendChild(el('span', null, `Token ${group.tokenTotal != null ? `共 ${group.tokenTotal}` : '—'}`));
    meta.appendChild(el('span', null, `耗时 ${formatDuration(group.durationTotal)}`));
    btn.appendChild(meta);
    btn.addEventListener('click', () => {
      const latest = group.latest || group.items[group.items.length - 1];
      llmSelectedId = String(latest?.id || '');
      renderLlmRecords();
    });
    listEl.appendChild(btn);
  }

  selected = selectedGroup.items.find((item) => String(item.id) === llmSelectedId) || selectedGroup.latest || selected;
  renderLlmDetail(selected, detailEl, selectedGroup.items);
}

function block(title, contentNode) {
  const box = el('div', 'llm-block');
  box.appendChild(el('div', 'llm-block-title', title));
  box.appendChild(contentNode);
  return box;
}

function pre(text) {
  return el('pre', 'llm-pre', String(text ?? ''));
}

function kvBlock(obj) {
  const entries = Object.entries(obj || {});
  const grid = el('div', 'llm-kv');
  if (!entries.length) {
    grid.appendChild(el('div', 'v', '—'));
    return grid;
  }
  for (const [k, v] of entries) {
    grid.appendChild(el('div', 'k', k));
    const value = v == null ? '—' : typeof v === 'string' ? v : stringifyJson(v);
    grid.appendChild(el('div', 'v', value));
  }
  return grid;
}

function collapse(title, contentNode, open = false) {
  const details = el('details', 'llm-collapse');
  if (open) details.open = true;
  details.appendChild(el('summary', null, title));
  details.appendChild(contentNode);
  return details;
}

function renderMessageList(messages) {
  const wrap = el('div', 'llm-msg-list');
  const list = Array.isArray(messages) ? messages : [];
  if (!list.length) {
    wrap.appendChild(el('div', 'llm-empty', '无'));
    return wrap;
  }
  for (const msg of list) {
    const item = el('div', 'llm-msg');
    item.appendChild(el('div', 'llm-msg-role', String(msg?.role || 'unknown')));
    const text = messageText(msg);
    if (String(msg?.role || '') === 'user' && isLongText(text)) {
      item.appendChild(collapse(`内容（${text.length} 字）`, pre(text)));
    } else {
      item.appendChild(pre(text));
    }
    wrap.appendChild(item);
  }
  return wrap;
}

function renderToolsList(tools, labelPrefix = '工具') {
  const list = Array.isArray(tools) ? tools : [];
  const wrap = el('div', 'llm-tool-list');
  if (!list.length) {
    wrap.appendChild(el('div', 'llm-empty', '无'));
    return collapse(`${labelPrefix}（0）`, wrap);
  }
  for (const tool of list) {
    const name = String(tool?.function?.name || tool?.name || tool?.id || tool?.type || 'tool');
    const item = el('div', 'llm-msg');
    item.appendChild(el('div', 'llm-tool-name', name));
    item.appendChild(pre(stringifyJson(tool)));
    wrap.appendChild(item);
  }
  return collapse(`${labelPrefix}（${list.length}）`, wrap);
}

function renderCalledTools(calledTools) {
  const list = Array.isArray(calledTools) ? calledTools : [];
  if (!list.length) return block('调用的工具', pre('无'));
  const wrap = el('div', 'llm-tool-list');
  for (const call of list) {
    const name = String(call?.function?.name || call?.name || 'tool');
    const item = el('div', 'llm-msg');
    item.appendChild(el('div', 'llm-tool-name', name));
    const args = call?.function?.arguments ?? call?.arguments ?? null;
    const text = typeof args === 'string' ? args : stringifyJson(args);
    item.appendChild(pre(text || stringifyJson(call)));
    wrap.appendChild(item);
  }
  return block('调用的工具', wrap);
}

function renderLlmDetail(event, container, group = []) {
  const detail = extractDetail(event);
  container.replaceChildren();
  const calls = Array.isArray(group) && group.length ? group : [event];
  if (calls.length > 1) {
    const picker = el('div', 'llm-block');
    picker.appendChild(el('div', 'llm-block-title', '同一次触发的调用'));
    const row = el('div', 'llm-call-picker');
    row.appendChild(el('span', null, `共 ${calls.length} 次`));
    const select = el('select', 'dp-input');
    calls.forEach((item, index) => {
      const opt = el('option');
      opt.value = String(item.id || '');
      const model = String(item?.request?.model || '');
      const ok = item.ok === false ? '失败' : '成功';
      opt.textContent = `第 ${index + 1} 次 · ${formatTime(item.ts)} · ${formatDuration(item.durationMs)} · ${ok}${model ? ` · ${model}` : ''}`;
      if (String(item.id || '') === String(event.id || '')) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener('change', () => {
      llmSelectedId = String(select.value || '');
      renderLlmRecords();
    });
    row.appendChild(select);
    picker.appendChild(row);
    container.appendChild(picker);
  }
  const summary = el('div', 'llm-block');
  summary.appendChild(el('div', 'llm-block-title', '调用信息'));
  summary.appendChild(kvBlock({
    状态: detail.ok ? '成功' : '失败',
    调用源: detail.source,
    调用时间: detail.time,
    耗时: detail.duration,
    Token: detail.tokens,
    模型: detail.model || '—',
    ID: detail.id || '—',
  }));
  container.appendChild(summary);
  if (detail.error) {
    const errObj = typeof detail.error === 'object' && detail.error ? detail.error : { message: String(detail.error) };
    container.appendChild(block('错误', kvBlock(errObj)));
  }
  container.appendChild(block('系统提示词', pre(detail.systemPrompt || '—')));
  container.appendChild(collapse(`messages（${detail.messages.length}）`, renderMessageList(detail.messages)));
  container.appendChild(renderToolsList(detail.tools, '传入的工具列表'));
  container.appendChild(block('其他入参', kvBlock(detail.otherParams)));
  container.appendChild(block('模型回复', pre(detail.reply || '—')));
  container.appendChild(renderCalledTools(detail.calledTools));
  container.appendChild(block('触发的动作', detail.triggeredActions ? pre(stringifyJson(detail.triggeredActions)) : pre('无')));
  container.appendChild(collapse('查看原始报文', pre(stringifyJson(detail.raw))));
}

/* ---------- Agent 页面 ---------- */

let agentRefreshQueued = false;

async function refreshAgentOnly() {
  if (agentRefreshQueued) return;
  agentRefreshQueued = true;
  try {
    const snap = await surface.data();
    if (snap && (snap.capabilities || snap.tools)) {
      snapshot = snap;
      renderAgent(snap);
    }
  } finally {
    agentRefreshQueued = false;
  }
}

function formatElapsed(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1000) return `${Math.round(n)} ms`;
  return `${(n / 1000).toFixed(1)} s`;
}

function renderAgent(snap) {
  const box = $('agent-process');
  if (!box) return;
  box.replaceChildren();
  if (!snap?.ok) {
    box.appendChild(el('div', 'not-ready', snap?.error || '调试接口未就绪'));
    return;
  }
  if (!snap.capabilities?.agent) {
    box.appendChild(el('div', 'not-ready', 'Agent 未就绪'));
    return;
  }
  const tasks = Array.isArray(snap.agentTasks) ? snap.agentTasks : [];
  if (!tasks.length) {
    box.appendChild(el('div', 'not-ready', '还没有任务'));
    return;
  }
  for (const task of tasks) {
    const cardEl = el('div', 'task-card');
    const head = el('div', 'task-head');
    head.appendChild(el('span', 'task-title', task.title || task.taskId || '任务'));
    head.appendChild(el('span', `task-status ${String(task.status || '')}`, String(task.status || '—')));
    cardEl.appendChild(head);

    const meta = el('div', 'task-meta');
    meta.appendChild(line('任务ID', String(task.taskId || '—')));
    if (task.createdAt) meta.appendChild(line('创建时间', formatTime(task.createdAt)));
    if (task.startedAt) meta.appendChild(line('开始时间', formatTime(task.startedAt)));
    meta.appendChild(line('耗时', formatElapsed(task.elapsedMs)));
    if (task.lastStepLabel) meta.appendChild(line('当前步骤', task.lastStepLabel));
    else if (task.lastStep) meta.appendChild(line('最近步骤', task.lastStep));
    cardEl.appendChild(meta);

    const steps = Array.isArray(task.steps) ? task.steps : [];
    if (steps.length) {
      cardEl.appendChild(el('div', 'ov-title', `步骤（${steps.length}）`));
      const stepsBox = el('div', 'task-steps');
      for (const step of steps) {
        const s = el('div', 'task-step');
        const sh = el('div', 'task-step-head');
        sh.appendChild(el('span', null, `#${step.index ?? ''}`));
        sh.appendChild(el('span', null, String(step.tool || '')));
        if (step.label) sh.appendChild(el('span', 'muted-text', String(step.label)));
        if (step.error) sh.appendChild(el('span', 'err-title', '失败'));
        s.appendChild(sh);
        const bodyParts = [];
        if (step.args && Object.keys(step.args).length) bodyParts.push(`参数: ${JSON.stringify(step.args)}`);
        if (step.result) bodyParts.push(`结果: ${step.result}`);
        if (step.error) bodyParts.push(`错误: ${step.error}`);
        if (bodyParts.length) s.appendChild(el('div', 'task-step-body', bodyParts.join('\n')));
        stepsBox.appendChild(s);
      }
      cardEl.appendChild(stepsBox);
    } else if (
      task.status === 'running' ||
      task.status === 'queued' ||
      task.status === 'waiting_approval' ||
      task.status === 'waiting_answer'
    ) {
      cardEl.appendChild(el('div', 'muted-text', '等待步骤...'));
    }

    if (task.result) {
      cardEl.appendChild(el('div', 'ov-title', '结果'));
      cardEl.appendChild(el('pre', 'task-result', String(task.result)));
    }
    if (task.error) {
      cardEl.appendChild(el('div', 'ov-title', '错误'));
      cardEl.appendChild(el('div', 'err-title', String(task.error)));
    }
    box.appendChild(cardEl);
  }
}

function initAgent() {
  $('agent-run')?.addEventListener('click', async () => {
    const prompt = String($('agent-prompt')?.value || '').trim();
    const status = $('agent-run-status');
    if (!prompt) {
      if (status) status.textContent = '请输入任务内容';
      return;
    }
    if (status) status.textContent = '提交中...';
    try {
      const result = await surface.act('agent:run', { prompt });
      if (result?.ok) {
        if (status) status.textContent = result.taskId ? `已提交：${result.taskId}` : '已提交';
        $('agent-prompt').value = '';
      } else {
        if (status) status.textContent = result?.message || result?.error || '提交失败';
      }
    } catch (err) {
      if (status) status.textContent = String(err?.message || err);
    }
    await refreshAgentOnly();
  });
}

/* ---------- 插件页面 ---------- */

let selectedPluginId = '';
let currentSkill = null;
let skillMode = 'edit';

const toolDrawer = createDrawer({
  container: document.body,
  title: '工具调试',
  top: () => $('statusbar')?.offsetHeight || 0,
});

function getSelectedPlugin() {
  const list = Array.isArray(snapshot?.plugins) ? snapshot.plugins : [];
  return list.find((p) => String(p.id) === String(selectedPluginId)) || null;
}

function toolsForPlugin(pluginId) {
  const tools = Array.isArray(snapshot?.tools) ? snapshot.tools : [];
  return tools.filter((t) => String(t.owner || '') === String(pluginId));
}

function renderPluginSelect() {
  const select = $('plugin-select');
  const empty = $('plugin-empty');
  const content = $('plugin-content');
  if (!select || !empty || !content) return;
  const plugins = Array.isArray(snapshot?.plugins) ? snapshot.plugins : [];
  select.replaceChildren();
  if (!plugins.length) {
    empty.hidden = false;
    content.hidden = true;
    selectedPluginId = '';
    return;
  }
  empty.hidden = true;
  content.hidden = false;
  for (const p of plugins) {
    const opt = el('option');
    opt.value = String(p.id);
    opt.textContent = `${p.name || p.id}${p.id ? ` (${p.id})` : ''}`;
    select.appendChild(opt);
  }
  if (!selectedPluginId || !plugins.some((p) => String(p.id) === selectedPluginId)) {
    selectedPluginId = String(plugins[0].id);
  }
  select.value = selectedPluginId;
}

/** 插件信息里的一项：上面是名字，下面是值。 */
function infoItem(label, value, wide = false) {
  const item = el('div', `plugin-info-item${wide ? ' wide' : ''}`);
  item.appendChild(el('div', 'plugin-info-label', label));
  item.appendChild(el('div', 'plugin-info-value', value));
  return item;
}

function renderPluginInfo(plugin) {
  const box = $('plugin-info');
  if (!box) return;
  box.replaceChildren();
  if (!plugin) return;
  const manifestTools = Array.isArray(plugin.tools) ? plugin.tools : [];
  box.appendChild(infoItem('名称', plugin.name || '—'));
  box.appendChild(infoItem('ID', plugin.id || '—'));
  box.appendChild(infoItem('来源', plugin.source || '—'));
  box.appendChild(infoItem('启用', plugin.enabled ? '是' : '否'));
  box.appendChild(infoItem('接入 Agent', plugin.agentEnabled ? '是' : '否'));
  box.appendChild(infoItem('工具数', String(manifestTools.length)));
  box.appendChild(infoItem('技能', plugin.skill ? (plugin.skill.name || '有') : '无'));
  if (plugin.description) box.appendChild(infoItem('描述', plugin.description, true));
}

function renderSkill(plugin) {
  const empty = $('plugin-skill-empty');
  const body = $('plugin-skill-body');
  const tabs = $('skill-tabs');
  const meta = $('skill-meta');
  const editor = $('skill-editor');
  const preview = $('skill-preview');
  const status = $('skill-status');
  if (!empty || !body || !tabs || !meta || !editor || !preview) return;
  if (status) status.textContent = '';
  if (!plugin?.skill) {
    empty.hidden = false;
    body.hidden = true;
    tabs.hidden = true;
    currentSkill = null;
    return;
  }
  empty.hidden = true;
  body.hidden = false;
  tabs.hidden = false;
  const name = currentSkill?.name || plugin.skill?.name || '';
  const file = currentSkill?.file || '';
  meta.textContent = [name, file].filter(Boolean).join(' · ');
  editor.value = String(currentSkill?.content ?? '');
  preview.innerHTML = renderMarkdown(editor.value);
  applySkillMode();
}

function applySkillMode() {
  const editor = $('skill-editor');
  const preview = $('skill-preview');
  const editBtn = $('skill-tab-edit');
  const prevBtn = $('skill-tab-preview');
  if (!editor || !preview) return;
  const editing = skillMode === 'edit';
  editor.hidden = !editing;
  preview.hidden = editing;
  if (!editing) preview.innerHTML = renderMarkdown(editor.value);
  editBtn?.classList.toggle('active', editing);
  prevBtn?.classList.toggle('active', !editing);
}

async function loadSkill(pluginId) {
  currentSkill = null;
  if (!pluginId) {
    renderSkill(null);
    return;
  }
  const result = await surface.act('plugin:skill', { id: pluginId });
  if (result?.ok && result.skill) {
    currentSkill = result.skill;
  } else {
    // 无技能或读取失败时，按 manifest 状态展示
    const plugin = getSelectedPlugin();
    if (!plugin?.skill) {
      currentSkill = null;
    } else {
      currentSkill = { ...plugin.skill, content: '', file: '', error: result?.error || '' };
    }
  }
  renderSkill(getSelectedPlugin());
}

function renderPluginTools(plugin) {
  const empty = $('plugin-tools-empty');
  const listEl = $('plugin-tools');
  if (!empty || !listEl) return;
  listEl.replaceChildren();
  if (!plugin) {
    empty.hidden = false;
    listEl.hidden = true;
    return;
  }
  const tools = toolsForPlugin(plugin.id);
  if (!tools.length) {
    empty.hidden = false;
    listEl.hidden = true;
    return;
  }
  empty.hidden = true;
  listEl.hidden = false;
  for (const tool of tools) {
    const row = el('button', 'tool-row');
    row.type = 'button';
    const main = el('div', 'tool-main');
    main.appendChild(el('div', 'tool-name', tool.label || tool.name));
    if (tool.description) main.appendChild(el('div', 'tool-desc', tool.description));
    row.appendChild(main);
    row.appendChild(el('div', 'tool-meta', [tool.name, tool.risk].filter(Boolean).join(' · ')));
    row.addEventListener('click', () => openToolDrawer(tool));
    listEl.appendChild(row);
  }
}

function openToolDrawer(tool) {
  toolDrawer.body.replaceChildren();
  const head = el('div', 'drawer-tool-head');
  head.appendChild(el('div', 'drawer-tool-name', tool.label || tool.name));
  head.appendChild(el('div', 'muted-text', String(tool.name || '')));
  if (tool.description) head.appendChild(el('div', 'drawer-tool-desc', tool.description));
  toolDrawer.body.appendChild(head);

  const form = el('div', 'drawer-form');
  const fields = fieldsFromSchema(tool.parameters);
  for (const field of fields) {
    const wrap = el('label', 'field');
    wrap.appendChild(el('span', null, `${field.key}${field.required ? ' *' : ''}`));
    let input;
    if (field.type === 'boolean') {
      input = el('input');
      input.type = 'checkbox';
      input.checked = Boolean(field.default);
    } else if (field.type === 'enum') {
      input = el('select', 'dp-input');
      for (const value of field.enumValues || []) {
        const opt = el('option', null, String(value));
        opt.value = String(value);
        input.appendChild(opt);
      }
      if (field.default != null) input.value = String(field.default);
    } else if (field.type === 'number') {
      input = el('input', 'dp-input');
      input.type = 'number';
      if (field.default != null) input.value = String(field.default);
    } else if (field.type === 'json') {
      input = el('textarea', 'dp-input');
      input.rows = 4;
      if (field.default != null) input.value = typeof field.default === 'string' ? field.default : stringifyJson(field.default);
    } else {
      input = el('input', 'dp-input');
      input.type = 'text';
      if (field.default != null) input.value = String(field.default);
    }
    input.dataset.argkey = field.key;
    input.dataset.argtype = field.type;
    wrap.appendChild(input);
    form.appendChild(wrap);
  }
  const extraWrap = el('label', 'field');
  extraWrap.appendChild(el('span', null, '补充参数（JSON）'));
  const extra = el('textarea', 'dp-input');
  extra.rows = 4;
  extra.dataset.argkey = '__extra';
  extraWrap.appendChild(extra);
  form.appendChild(extraWrap);
  toolDrawer.body.appendChild(form);

  const actions = el('div', 'drawer-actions');
  const runBtn = el('button', 'dp-button primary', '调用');
  const resultBox = el('div', 'drawer-result');
  runBtn.addEventListener('click', async () => {
    resultBox.replaceChildren();
    resultBox.appendChild(el('div', 'muted-text', '执行中...'));
    const args = collectToolArgs(form);
    const result = await surface.act('tool:run', { name: tool.name, args });
    resultBox.replaceChildren();
    resultBox.appendChild(el('div', 'ov-title', '结果'));
    resultBox.appendChild(el('pre', null, stringifyJson(result)));
  });
  actions.appendChild(runBtn);
  toolDrawer.body.appendChild(actions);
  toolDrawer.body.appendChild(resultBox);
  toolDrawer.open();
}

function collectToolArgs(form) {
  const inputs = [];
  for (const input of form.querySelectorAll('[data-argkey]')) {
    const key = input.dataset.argkey;
    if (key === '__extra') continue;
    inputs.push({ key, type: input.dataset.argtype, value: input.value, checked: input.checked });
  }
  const args = argsFromInputs(inputs);
  const extra = form.querySelector('[data-argkey="__extra"]');
  if (extra?.value.trim()) {
    try {
      Object.assign(args, JSON.parse(extra.value));
    } catch {
      /* ignore */
    }
  }
  return args;
}

async function ensurePluginSelection() {
  renderPluginSelect();
  const plugin = getSelectedPlugin();
  renderPluginInfo(plugin);
  renderPluginTools(plugin);
  if (plugin) {
    if (currentSkill == null || String(currentSkill?.pluginId || '') !== String(plugin.id)) {
      await loadSkill(plugin.id);
    } else {
      renderSkill(plugin);
    }
  } else {
    renderSkill(null);
  }
}

function initPlugins() {
  $('plugin-select')?.addEventListener('change', async (e) => {
    selectedPluginId = String(e.target.value || '');
    currentSkill = null;
    await loadSkill(selectedPluginId);
    renderPluginInfo(getSelectedPlugin());
    renderPluginTools(getSelectedPlugin());
  });
  $('skill-tab-edit')?.addEventListener('click', () => {
    skillMode = 'edit';
    applySkillMode();
  });
  $('skill-tab-preview')?.addEventListener('click', () => {
    skillMode = 'preview';
    applySkillMode();
  });
  $('skill-save')?.addEventListener('click', async () => {
    const plugin = getSelectedPlugin();
    if (!plugin?.skill) return;
    const status = $('skill-status');
    const content = String($('skill-editor')?.value ?? '');
    if (status) status.textContent = '保存中...';
    const result = await surface.act('plugin:writeSkill', { id: plugin.id, content });
    if (result?.ok) {
      currentSkill = result.skill || result;
      if (status) status.textContent = '已保存';
    } else {
      if (status) status.textContent = result?.error || '保存失败';
    }
  });
  $('skill-editor')?.addEventListener('input', () => {
    if (skillMode === 'preview') $('skill-preview').innerHTML = renderMarkdown($('skill-editor').value);
  });
}

/* ---------- 提示词 ---------- */

let promptItems = [];
let promptKey = '';

function currentPrompt() {
  return promptItems.find((item) => String(item.key) === String(promptKey)) || null;
}

function renderPromptSelect() {
  const select = $('prompt-select');
  if (!select) return;
  select.replaceChildren();
  for (const item of promptItems) {
    const opt = el('option');
    opt.value = String(item.key);
    opt.textContent = item.overridden ? `${item.label}（已改）` : item.label;
    select.appendChild(opt);
  }
  if (currentPrompt()) select.value = promptKey;
}

function renderPrompt() {
  const editor = $('prompt-editor');
  const meta = $('prompt-meta');
  const placeholders = $('prompt-placeholders');
  const item = currentPrompt();
  if (!editor || !meta || !placeholders) return;
  if (!item) {
    editor.value = '';
    meta.textContent = '没有可编辑的提示词';
    placeholders.replaceChildren();
    return;
  }
  editor.value = String(item.text ?? '');
  meta.textContent = [item.description, item.overridden ? '已改过' : '默认'].filter(Boolean).join(' · ');
  placeholders.replaceChildren();
  for (const ph of Array.isArray(item.placeholders) ? item.placeholders : []) {
    placeholders.appendChild(el('span', 'chip', `{${ph.name}} ${ph.desc}`));
  }
}

async function loadPrompts() {
  const result = await surface.act('prompt:list', {});
  promptItems = result?.ok && Array.isArray(result.prompts) ? result.prompts : [];
  if (!currentPrompt() && promptItems.length) promptKey = String(promptItems[0].key || '');
  renderPromptSelect();
  renderPrompt();
}

function initPrompts() {
  $('prompt-select')?.addEventListener('change', (e) => {
    promptKey = String(e.target.value || '');
    renderPrompt();
  });
  $('prompt-save')?.addEventListener('click', async () => {
    const item = currentPrompt();
    if (!item) return;
    const status = $('prompt-status');
    if (status) status.textContent = '保存中...';
    const result = await surface.act('prompt:save', {
      key: item.key,
      text: String($('prompt-editor')?.value ?? ''),
    });
    if (result?.ok) {
      if (status) status.textContent = '已保存';
      await loadPrompts();
    } else if (status) {
      status.textContent = result?.error || '保存失败';
    }
  });
  $('prompt-reset')?.addEventListener('click', async () => {
    const item = currentPrompt();
    if (!item) return;
    const status = $('prompt-status');
    if (status) status.textContent = '恢复中...';
    const result = await surface.act('prompt:reset', { key: item.key });
    if (result?.ok) {
      if (status) status.textContent = '已恢复默认';
      await loadPrompts();
    } else if (status) {
      status.textContent = result?.error || '恢复失败';
    }
  });
}

/* ---------- 事件 ---------- */
const eventState = {
  items: [],
  total: 0,
  loaded: false,
  picked: [],
};

function eventSummary(event) {
  const parts = [];
  if (event?.durationMs != null) parts.push(`${event.durationMs}ms`);
  if (event?.ok === false) parts.push('失败');
  const text = event?.request?.messages?.at?.(-1)?.content || event?.text || event?.title || '';
  if (text) parts.push(String(text).slice(0, 60));
  return parts.join(' · ');
}

function renderEventTypes() {
  const box = $('event-types');
  if (!box) return;
  box.replaceChildren();
  const types = collectTypes(eventState.items);
  if (!types.length) {
    box.appendChild(el('div', 'not-ready', '还没有事件'));
    return;
  }
  for (const type of types) {
    const label = el('label', 'chip');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = eventState.picked.includes(type);
    input.addEventListener('change', () => {
      eventState.picked = input.checked
        ? [...new Set([...eventState.picked, type])]
        : eventState.picked.filter((t) => t !== type);
      renderEventList();
    });
    label.appendChild(input);
    label.appendChild(el('span', null, type));
    box.appendChild(label);
  }
}

function filteredEvents() {
  return sortEventsDesc(filterEvents(eventState.items, { types: eventState.picked, search: $('event-search')?.value || '' }));
}

function renderEventList() {
  const listEl = $('event-list');
  if (!listEl) return;
  listEl.replaceChildren();
  const rows = filteredEvents();
  const shown = rows.slice(0, 300);
  listEl.appendChild(el('div', 'ov-line', `符合 ${rows.length} 条，缓冲里共 ${eventState.total} 条${rows.length > shown.length ? `，显示最新 ${shown.length} 条` : ''}`));
  if (!rows.length) {
    listEl.appendChild(el('div', 'not-ready', '没有符合条件的事件'));
    return;
  }
  for (const event of shown) {
    const row = el('button', 'event-row');
    row.type = 'button';
    row.dataset.ts = String(event?.ts || '');
    row.appendChild(el('span', 'ev-time', new Date(event?.ts || Date.now()).toLocaleTimeString()));
    row.appendChild(el('span', 'ev-type', String(event?.type || '')));
    row.appendChild(el('span', 'ev-sum', eventSummary(event)));
    row.addEventListener('click', () => {
      const detail = $('event-detail');
      if (!detail) return;
      detail.replaceChildren();
      detail.appendChild(el('pre', 'json', stringifyJson(event)));
    });
    listEl.appendChild(row);
  }
}

async function loadEventsAll() {
  const result = await surface.act('events:list', { limit: 2000 });
  if (!result?.ok) return;
  const list = Array.isArray(result.events?.items) ? result.events.items : [];
  eventState.items = sortEventsDesc(list);
  eventState.total = Number(result.events?.total || eventState.items.length);
  eventState.loaded = true;
  renderEventTypes();
  renderEventList();
}

function renderEvents(snap) {
  if (!snap?.ok) return;
  if (!eventState.loaded) {
    const list = Array.isArray(snap.events?.items) ? snap.events.items : [];
    eventState.items = sortEventsDesc(list);
    eventState.total = Number(snap.events?.total || eventState.items.length);
    renderEventTypes();
    renderEventList();
    void loadEventsAll();
    return;
  }
  eventState.total = Number(snap.events?.total || eventState.total);
}

function pushEvent(event) {
  if (!event) return;
  eventState.items = [event, ...eventState.items];
  if (eventState.items.length > 2000) eventState.items = eventState.items.slice(0, 2000);
  eventState.total += 1;
  renderEventTypes();
  renderEventList();
}

function initEvents() {
  $('event-search')?.addEventListener('input', () => renderEventList());
  $('event-export')?.addEventListener('click', () => {
    const rows = filteredEvents();
    const text = toExportJson(rows, { pretty: rows.length <= 200 });
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'debug-events.json';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      link.remove();
      URL.revokeObjectURL(url);
    }, 1000);
  });
  $('event-clear')?.addEventListener('click', async () => {
    await surface.act('events:clear', {});
    eventState.items = [];
    eventState.total = 0;
    eventState.picked = [];
    eventState.loaded = false;
    llmRecords = [];
    llmSelectedId = '';
    llmLoaded = false;
    renderEventTypes();
    renderEventList();
    renderLlmRecords();
    await refresh();
  });
}

/* ---------- 快照与启动 ---------- */

function render(snap) {
  snapshot = snap;
  renderStatusBar(snap || {});
  renderOverview(snap || {});
  renderAgent(snap || {});
  renderEvents(snap || {});
  renderGrowth(snap || {});
  if (snap?.ok && currentNav === 'llm' && !llmLoaded && !llmLoading) {
    void loadLlmRecords();
  }
  if (snap?.ok && currentNav === 'plugins') {
    void ensurePluginSelection();
  }
}

async function refresh() {
  const snap = await surface.data();
  render(snap);
  if (currentNav === 'llm') {
    llmLoaded = false;
    await loadLlmRecords();
  }
}

$('llm-refresh')?.addEventListener('click', async () => {
  llmLoaded = false;
  await loadLlmRecords();
});

for (const btn of document.querySelectorAll('#nav .nav-item')) {
  btn.addEventListener('click', () => nav(btn.dataset.nav));
}

initAgent();
initPlugins();
initPrompts();
initEvents();
initGrowth(surface);

shellEl.hidden = false;
nav('overview');
void refresh();

surface.onData((payload) => {
  if (!payload) return;
  if (payload.kind === 'event') {
    pushLlmRecord(payload.event);
    pushEvent(payload.event);
    return;
  }
  if (payload.kind === 'agent') {
    void refreshAgentOnly();
    return;
  }
  if (payload.capabilities || payload.tools || payload.agentTasks) {
    render(payload);
  }
});

hydrateIcons();
// 主题与人设名：这一页是顶层文档，得自己接（插件页面是壳接的）。
bindTheme(window.debug);
initPersonaName();
// 报到：主进程收到「准备好了」才会把第一份快照推过来。
window.debug?.reportReady?.();

window.__debugConsole = {
  nav,
  refresh,
  get snapshot() {
    return snapshot;
  },
  get llmRecords() {
    return llmRecords;
  },
};
