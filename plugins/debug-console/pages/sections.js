import { bindSurface } from '/src/renderer/ui/pluginPage.js';
import { filterEvents, sortEventsDesc, collectTypes, toExportJson, makeSearchIndex, searchText } from '../lib/events.js';
import { fieldsFromSchema, argsFromInputs } from '../lib/schema.js';

/**
 * Agent、插件、事件三个域的页面逻辑。
 *
 * 数据都来自快照；动作走 surface.act，动作之后重新拿一份快照再画。
 */

/** 造一个元素。 */
export function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = String(text);
  return node;
}

/** 一行「名字 — 值」。 */
export function line(name, value) {
  const row = el('div', 'ov-line');
  row.appendChild(el('span', null, name));
  row.appendChild(el('span', null, value));
  return row;
}

/** 一个条目盒子。 */
export function item(title) {
  const box = el('div', 'item');
  if (title) box.appendChild(el('div', 'ov-title', title));
  return box;
}

/** 一个按钮。 */
export function button(text, cls, onClick) {
  const btn = el('button', cls || 'dp-button', text);
  btn.type = 'button';
  if (onClick) btn.addEventListener('click', onClick);
  return btn;
}

/* ---------------- Agent ---------------- */

/**
 * Agent 域。
 *
 * 任务看板、审批队列、聊天历史、工具与技能：
 * 全都从快照里读；动作做完重新拿一份快照再画。
 */
export function createAgentSection({ act, refresh }) {
  const tasksEl = document.getElementById('agent-tasks');
  const approvalsEl = document.getElementById('agent-approvals');
  const historyEl = document.getElementById('agent-history');
  const toolsEl = document.getElementById('agent-tools');
  const skillsEl = document.getElementById('agent-skills');
  const argsEl = document.getElementById('tool-args');

  /** 画任务看板。 */
  function renderTasks(tasks) {
    tasksEl.replaceChildren();
    if (!tasks.length) {
      tasksEl.appendChild(el('div', 'not-ready', '没有任务'));
      return;
    }
    for (const task of tasks) {
      const box = item();
      const id = String(task.taskId || task.id || '');
      box.appendChild(line('任务', task.title || id || '—'));
      box.appendChild(line('状态', String(task.status || '—')));
      if (task.lastStepLabel) box.appendChild(line('当前步骤', task.lastStepLabel));
      if (task.elapsedMs != null) box.appendChild(line('耗时', `${task.elapsedMs} ms`));
      const steps = Array.isArray(task.steps) ? task.steps : [];
      if (steps.length) {
        const timeline = el('div', 'timeline');
        for (const step of steps) {
          timeline.appendChild(el('div', 'step', String(step?.label || step?.tool || step?.title || '')));
        }
        box.appendChild(timeline);
      }
      if (task.result) box.appendChild(el('pre', 'json', String(task.result)));
      if (task.error) box.appendChild(el('div', 'err-title', String(task.error)));
      const bar = el('div', 'toolbar');
      const note = el('input', 'dp-input note');
      note.placeholder = '追加一句要求';
      bar.appendChild(note);
      bar.appendChild(button('追加要求', 'dp-button', async () => {
        await act('agent:steer', { taskId: id, note: note.value });
        await refresh();
      }));
      bar.appendChild(button('归档', 'dp-button', async () => {
        await act('agent:archive', { taskId: id });
        await refresh();
      }));
      bar.appendChild(button('取消', 'dp-button danger', async () => {
        await act('agent:cancel', { taskId: id });
        await refresh();
      }));
      for (const btn of bar.querySelectorAll('button')) {
        btn.dataset.taskid = id;
        btn.classList.add('agent-task-btn');
      }
      box.appendChild(bar);
      tasksEl.appendChild(box);
    }
  }

  /** 画审批队列。 */
  function renderApprovals(list) {
    approvalsEl.replaceChildren();
    if (!list.length) {
      approvalsEl.appendChild(el('div', 'not-ready', '没有等着点头的事'));
      return;
    }
    const labels = { allow: '允许', deny: '拒绝', always: '总是允许', cancel: '取消' };
    for (const one of list) {
      const box = item();
      box.appendChild(el('div', 'item-title', one.title || one.text || '待答复'));
      if (one.text && one.title) box.appendChild(el('div', 'not-ready', String(one.text)));
      box.appendChild(line('风险', String(one.risk || '—')));
      const bar = el('div', 'toolbar');
      for (const decision of Object.keys(labels)) {
        const btn = button(labels[decision], decision === 'allow' ? 'dp-button primary' : 'dp-button', async () => {
          await act('agent:approval', { id: String(one.id || ''), decision });
          await refresh();
        });
        btn.dataset.id = String(one.id || '');
        btn.dataset.decision = decision;
        btn.classList.add('agent-approval-btn');
        bar.appendChild(btn);
      }
      box.appendChild(bar);
      approvalsEl.appendChild(box);
    }
  }

  /** 画聊天历史。 */
  function renderHistory(list) {
    historyEl.replaceChildren();
    if (!list.length) {
      historyEl.appendChild(el('div', 'not-ready', '还没有聊天'));
      return;
    }
    for (const entry of list.slice(-50)) {
      const box = item();
      box.appendChild(el('div', 'item-title', String(entry?.kind || '消息')));
      box.appendChild(el('div', 'item-text', String(entry?.text || '')));
      historyEl.appendChild(box);
    }
  }

  /** 画技能清单。 */
  function renderSkills(list) {
    skillsEl.replaceChildren();
    if (!list.length) {
      skillsEl.appendChild(el('div', 'not-ready', '没有技能'));
      return;
    }
    for (const skill of list) {
      const box = item();
      box.appendChild(el('div', 'item-title', String(skill?.name || '')));
      box.appendChild(el('div', 'not-ready', String(skill?.description || '')));
      skillsEl.appendChild(box);
    }
  }

  /** 画工具清单。 */
  function renderTools(tools) {
    toolsEl.replaceChildren();
    if (!tools.length) {
      toolsEl.appendChild(el('div', 'not-ready', '没有工具'));
      return;
    }
    for (const tool of tools) {
      const box = item();
      box.appendChild(el('div', 'item-title', `${tool.label || tool.name}`));
      box.appendChild(el('div', 'not-ready', tool.name));
      if (tool.description) box.appendChild(el('div', 'item-text', tool.description));
      box.appendChild(line('风险', String(tool.risk || '—')));
      box.appendChild(line('归属', String(tool.owner || '—')));
      if (tool.parameters) {
        const details = el('details', 'schema');
        details.appendChild(el('summary', null, '参数'));
        details.appendChild(el('pre', 'json', JSON.stringify(tool.parameters, null, 2)));
        box.appendChild(details);
      }
      const bar = el('div', 'toolbar');
      const run = button('准备调用', 'dp-button danger', () => {
        buildForm(tool);
      });
      run.classList.add('tool-run');
      run.dataset.tool = String(tool.name || '');
      bar.appendChild(run);
      box.appendChild(bar);
      toolsEl.appendChild(box);
    }
  }

  /** 按 schema 生成参数表单。 */
  function buildForm(tool) {
    argsEl.replaceChildren();
    const fields = fieldsFromSchema(tool?.parameters);
    for (const field of fields) {
      const wrap = el('label', 'field');
      wrap.appendChild(el('span', null, `${field.key}${field.required ? ' *' : ''}`));
      let input;
      if (field.type === 'boolean') {
        input = el('input', null);
        input.type = 'checkbox';
        input.checked = Boolean(field.default);
      } else if (field.type === 'enum') {
        input = el('select', 'dp-input');
        for (const value of field.enumValues || []) {
          const option = el('option', null, String(value));
          option.value = String(value);
          input.appendChild(option);
        }
      } else if (field.type === 'number') {
        input = el('input', 'dp-input');
        input.type = 'number';
        if (field.default != null) input.value = String(field.default);
      } else if (field.type === 'json') {
        input = el('textarea', 'dp-input');
        input.rows = 3;
      } else {
        input = el('input', 'dp-input');
        input.type = 'text';
        if (field.default != null) input.value = String(field.default);
      }
      input.dataset.argkey = field.key;
      input.dataset.argtype = field.type;
      wrap.appendChild(input);
      argsEl.appendChild(wrap);
    }
    const extra = el('label', 'field');
    extra.appendChild(el('span', null, '补充参数（JSON）'));
    const extraInput = el('textarea', 'dp-input');
    extraInput.rows = 3;
    extraInput.dataset.argkey = '__extra';
    extra.appendChild(extraInput);
    argsEl.appendChild(extra);
    argsEl.appendChild(button(`执行 ${tool?.name || ''}（会产生副作用）`, 'dp-button primary', async () => {
      await runTool(tool);
    }));
  }

  /** 收参数表单里的值。 */
  function collectArgs() {
    const inputs = [];
    for (const input of argsEl.querySelectorAll('[data-argkey]')) {
      const key = input.dataset.argkey;
      if (key === '__extra') continue;
      inputs.push({
        key,
        type: input.dataset.argtype,
        value: input.value,
        checked: input.checked,
      });
    }
    const args = argsFromInputs(inputs);
    const extra = argsEl.querySelector('[data-argkey="__extra"]');
    if (extra?.value.trim()) {
      try {
        Object.assign(args, JSON.parse(extra.value));
      } catch {
        /* 不是合法 JSON：就不带进去 */
      }
    }
    return args;
  }

  /** 直接跑一个工具。 */
  async function runTool(tool) {
    const result = await act('tool:run', { name: String(tool?.name || ''), args: collectArgs() });
    argsEl.appendChild(el('div', 'ov-title', '结果'));
    argsEl.appendChild(el('pre', 'json', JSON.stringify(result, null, 2)));
  }

  /** 画一遍 Agent 域。 */
  function render(snap) {
    if (!snap?.ok) return;
    renderTasks(snap.agentTasks || []);
    renderApprovals(snap.agentApprovals || []);
    renderHistory(snap.agentHistory || []);
    renderTools(snap.tools || []);
    renderSkills(snap.skills || []);
  }

  document.getElementById('agent-run')?.addEventListener('click', async () => {
    const prompt = document.getElementById('agent-prompt')?.value || '';
    await act('agent:run', { prompt });
    await refresh();
  });

  return { render };
}

/* ---------------- 插件 ---------------- */

/**
 * 插件域。
 *
 * 表格里能开关插件、能看配置（只读）与技能正文。
 */
export function createPluginSection({ act, refresh }) {
  const tableEl = document.getElementById('plugins-table');
  const detailEl = document.getElementById('plugin-detail');

  /** 详情区。 */
  function showDetail(title, text) {
    detailEl.replaceChildren();
    detailEl.appendChild(el('div', 'ov-title', title));
    detailEl.appendChild(el('pre', 'json', String(text)));
  }

  /** 一个开关。 */
  function toggle(cls, id, checked, onChange) {
    const input = el('input', cls);
    input.type = 'checkbox';
    input.checked = Boolean(checked);
    input.dataset.id = String(id || '');
    input.addEventListener('change', onChange);
    return input;
  }

  function render(snap) {
    if (!snap?.ok) return;
    tableEl.replaceChildren();
    const head = el('tr');
    for (const title of ['插件', 'id', '启用', '接给 agent', '工具', '技能', '来源', '']) {
      head.appendChild(el('th', null, title));
    }
    tableEl.appendChild(head);
    for (const plugin of snap.plugins || []) {
      const row = el('tr', 'plugin-row');
      row.dataset.id = String(plugin.id || '');
      row.appendChild(el('td', null, plugin.name || plugin.id));
      row.appendChild(el('td', null, plugin.id));
      const enabledCell = el('td');
      enabledCell.appendChild(
        toggle('plugin-enabled', plugin.id, plugin.enabled, async () => {
          await act('plugin:setEnabled', { id: plugin.id, enabled: enabledCell.firstChild.checked });
          await refresh();
        })
      );
      row.appendChild(enabledCell);
      const agentCell = el('td');
      agentCell.appendChild(
        toggle('plugin-agent', plugin.id, plugin.agentEnabled, async () => {
          await act('plugin:setAgentEnabled', { id: plugin.id, enabled: agentCell.firstChild.checked });
          await refresh();
        })
      );
      row.appendChild(agentCell);
      row.appendChild(el('td', null, String((plugin.tools || []).length)));
      row.appendChild(el('td', null, plugin.skill ? plugin.skill.name || '有' : '—'));
      row.appendChild(el('td', null, plugin.source || '—'));
      const actions = el('td');
      actions.appendChild(button('看配置', 'dp-button', async () => {
        const result = await act('plugin:config', { id: plugin.id });
        if (!result?.ok) {
          showDetail(plugin.id, result?.error || '读不到配置');
          return;
        }
        showDetail(`${plugin.id} 的配置`, JSON.stringify(result.config, null, 2));
      }));
      actions.appendChild(button('看技能', 'dp-button', async () => {
        const result = await act('plugin:skill', { id: plugin.id });
        if (!result?.ok) {
          showDetail(plugin.id, result?.error || '读不到技能');
          return;
        }
        showDetail(`${plugin.id} 的技能`, result.skill?.content || '');
      }));
      row.appendChild(actions);
      tableEl.appendChild(row);
    }
  }

  return { render };
}

/* ---------------- 事件 ---------------- */

/**
 * 事件域。
 *
 * 类型过滤、搜索、导出、清空；新来的事件插到最上面。
 */
export function createEventSection({ act, refresh }) {
  const typesEl = document.getElementById('event-types');
  const searchEl = document.getElementById('event-search');
  const listEl = document.getElementById('event-list');
  const detailEl = document.getElementById('event-detail');

  /** 页面侧最多留这么多条。 */
  const MAX_ITEMS = 2000;
  /** 列表最多画这么多行。 */
  const MAX_ROWS = 300;

  /** 全部事件。 */
  let items = [];
  /** 搜索索引：id → 小写文本。 */
  let texts = new Map();
  /** 缓冲里一共多少条。 */
  let total = 0;
  /** 选中的类型前缀。 */
  let picked = [];
  /** 全量已经拉过了。 */
  let loaded = false;

  /** 过滤后的结果。 */
  function filtered() {
    return sortEventsDesc(
      filterEvents(items, { types: picked, search: searchEl?.value || '', texts })
    );
  }

  /** 画类型过滤器。 */
  function renderTypes() {
    typesEl.replaceChildren();
    const types = collectTypes(items);
    if (!types.length) {
      typesEl.appendChild(el('div', 'not-ready', '还没有事件'));
      return;
    }
    for (const type of types) {
      const label = el('label', 'chip');
      const box = el('input', 'event-type');
      box.type = 'checkbox';
      box.dataset.type = type;
      box.checked = picked.includes(type);
      box.addEventListener('change', () => {
        picked = box.checked ? [...new Set([...picked, type])] : picked.filter((t) => t !== type);
        renderList();
      });
      label.appendChild(box);
      label.appendChild(el('span', null, type));
      typesEl.appendChild(label);
    }
  }

  /** 一条事件的摘要。 */
  function summary(event) {
    const parts = [];
    if (event?.durationMs != null) parts.push(`${event.durationMs}ms`);
    if (event?.ok === false) parts.push('失败');
    const text = event?.request?.messages?.at?.(-1)?.content || event?.text || event?.title || '';
    if (text) parts.push(String(text).slice(0, 60));
    return parts.join(' · ');
  }

  /** 画事件列表。 */
  function renderList() {
    listEl.replaceChildren();
    const rows = filtered();
    const shown = rows.slice(0, MAX_ROWS);
    listEl.appendChild(
      el(
        'div',
        'ov-line',
        `符合 ${rows.length} 条，缓冲里共 ${total} 条${rows.length > shown.length ? `，显示最新 ${shown.length} 条` : ''}`
      )
    );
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
      row.appendChild(el('span', 'ev-sum', summary(event)));
      row.addEventListener('click', () => {
        detailEl.replaceChildren();
        detailEl.appendChild(el('pre', 'json', JSON.stringify(event, null, 2)));
      });
      listEl.appendChild(row);
    }
  }

  /** 拉一次全量事件。 */
  async function loadAll() {
    const result = await act('events:list', { limit: MAX_ITEMS });
    if (!result?.ok) return;
    const list = Array.isArray(result.events?.items) ? result.events.items : [];
    items = sortEventsDesc(list);
    total = Number(result.events?.total || items.length);
    texts = makeSearchIndex(items);
    loaded = true;
    renderTypes();
    renderList();
  }

  /** 画一遍事件域。 */
  function render(snap) {
    if (!snap?.ok) return;
    if (!loaded) {
      const list = Array.isArray(snap.events?.items) ? snap.events.items : [];
      items = sortEventsDesc(list);
      texts = makeSearchIndex(items);
      total = Number(snap.events?.total || items.length);
      renderTypes();
      renderList();
      void loadAll();
      return;
    }
    total = Number(snap.events?.total || total);
  }

  searchEl?.addEventListener('input', () => renderList());

  document.getElementById('event-export')?.addEventListener('click', () => {
    const rows = filtered();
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

  document.getElementById('event-clear')?.addEventListener('click', async () => {
    await act('events:clear', {});
    items = [];
    texts = new Map();
    total = 0;
    picked = [];
    loaded = false;
    renderTypes();
    renderList();
    await refresh();
  });

  /** 新来的事件：插到最上面，不动滚动位置。 */
  function pushEvent(event) {
    if (!event) return;
    items = [event, ...items];
    if (items.length > MAX_ITEMS) items = items.slice(0, MAX_ITEMS);
    texts.set(String(event?.id ?? ''), searchText(event));
    total += 1;
    renderTypes();
    renderList();
  }

  return { render, pushEvent };
}

/* ---------------- 接上宿主 ---------------- */

const surface = bindSurface();

/** 发一个动作。 */
const act = (actionId, payload) => surface.act(actionId, payload);

const agentSection = createAgentSection({ act, refresh });
const pluginSection = createPluginSection({ act, refresh });
const eventSection = createEventSection({ act, refresh });

/** 重新拿一份快照，三个域一起画。 */
async function refresh() {
  const snap = await surface.data();
  agentSection.render(snap || {});
  pluginSection.render(snap || {});
  eventSection.render(snap || {});
}

surface.onData((payload) => {
  if (!payload) return;
  if (payload.kind === 'event') {
    eventSection.pushEvent(payload.event);
    return;
  }
  if (payload.kind === 'agent') {
    void refresh();
    return;
  }
  if (payload.capabilities || payload.tools) {
    agentSection.render(payload);
    pluginSection.render(payload);
    eventSection.render(payload);
  }
});

void refresh();
