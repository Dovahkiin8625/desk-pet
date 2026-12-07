// 模型管理工具的界面。
//
// 三个页签：服装候选图、动作管理、服装管理。
// 所有改动都写回工程里的文件，原始产物留在 .assets 下。

import { iconSvg } from '/src/renderer/ui/icons.js';

const $ = (id) => document.getElementById(id);

/** 候选图的两张基础底图：老形象与新形象。 */
const BASE_SOURCE_IDS = ['default', 'miya_new'];

let S = null;
let candRecords = {};

/**
 * 提示词的语言：每条提示词都有中文与英文两份。
 *
 * 编辑改哪一份、生成用哪一份，各有各的开关，两边可以不一样。
 */
const langs = {
  edit: localStorage.getItem('miya.tools.editLang') || 'zh',
  gen: localStorage.getItem('miya.tools.genLang') || 'en',
};

const sel = {
  candidate: null,
  candidateSel: new Set(),
  clip: null,
  outfitClip: null,
  outfit: null,
  outfitSel: new Set(),
  cats: new Set(),
  catsAll: true,
  outfitStatus: '',
  tab: { clip: 'prompt' },
};

/** 已经找过最新原片的服装：只找一次，别在渲染里打转。 */
let latestLooked = null;

/**
 * 没保存的改动。
 *
 * 键是草稿的键，值是一句话：切页签、换一条、关窗口之前先拿它提示一句。
 */
const unsaved = new Map();

/** 记一笔没保存的改动。 */
function markUnsaved(key, what) {
  unsaved.set(key, what);
}

/** 这笔改动已经存下去了。 */
function clearUnsaved(key) {
  unsaved.delete(key);
}

/**
 * 切走之前问一句。
 *
 * 只问要走掉的那几项：别的卡片有没有改过，跟这次切换没关系。
 * 确认切走就把这些改动丢掉，切回来还是保存时的样子。
 *
 * 返回丢掉的键；用户不确认就返回 null。
 */
function confirmLeave(keys) {
  const list = [...keys].filter((k) => unsaved.has(k));
  if (!list.length) return [];
  const what = list.map((k) => unsaved.get(k)).join('；');
  if (!window.confirm(`您有未保存的更改（${what}），确定切走吗？`)) return null;
  discardChanges(list);
  return list;
}

/**
 * 丢掉这些改动：草稿删掉，下次渲染回到保存时的样子。
 */
function discardChanges(keys) {
  for (const key of keys) {
    unsaved.delete(key);
    const [kind, ...rest] = key.split(':');
    const id = rest.join(':');
    if (kind === 'candidate') candDrafts.delete(id);
    else if (kind === 'clip') clipDrafts.delete(id);
    else if (kind === 'seed') seedDrafts.delete(id);
    else if (kind === 'outfit') outfitPrompts.delete(key);
  }
}

/** 一个页签的详情重新画一遍：丢掉改动之后，得让它回到保存时的样子。 */
function rerenderView(view) {
  if (view === 'candidates') renderCandidateDetail();
  else if (view === 'clips') renderClipDetail();
  else if (view === 'outfits') renderOutfitDetail();
}

/** 服装管理里某个动作的改动键：完整提示词和种子。 */
function outfitKeys(outfitId, clipId) {
  if (!outfitId || !clipId) return [];
  return [`outfit:${outfitId}/${clipId}`, `seed:${clipId}`];
}

/** 候选图某一条的改动键。 */
function candidateKeys(candId) {
  return candId ? [`candidate:${candId}`] : [];
}

/** 动作管理里某一条的改动键。 */
function clipKeys(clipId) {
  return clipId ? [`clip:${clipId}`] : [];
}

/** 各页签关心的改动键前缀：切页签只问这一页的。 */
const VIEW_KEYS = {
  candidates: ['candidate:'],
  clips: ['clip:'],
  outfits: ['outfit:', 'seed:'],
};

/** 这个页签上还没保存的改动。 */
function viewKeys(view) {
  const prefixes = VIEW_KEYS[view] || [];
  return [...unsaved.keys()].filter((k) => prefixes.some((p) => k.startsWith(p)));
}

/* --------------------------------- 工具 --------------------------------- */

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== null && value !== undefined) node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function field(label, input) {
  return el('label', { class: 'field' }, [el('span', { text: label }), input]);
}

/** 弹窗里的一行错误提示：就摆在按钮旁边，不塞到底下的日志里。 */
function errorLine() {
  const node = el('div', { class: 'form-err' });
  node.style.display = 'none';
  return {
    node,
    show(text) {
      node.textContent = text;
      node.style.display = '';
    },
    hide() {
      node.style.display = 'none';
    },
  };
}

/** 带语言开关的一栏：开关决定改的是中文那一份还是英文那一份。 */
function langField(label, kind, input) {
  return el('label', { class: 'field' }, [el('span', { text: label }), langToggle(kind), input]);
}

/** 取一份提示词：双语对象按语言取，纯字符串按英文取。 */
function pick(text, lang) {
  if (text == null) return '';
  if (typeof text === 'string') return text;
  return text[lang] ?? text.en ?? '';
}

/** 写回一份提示词：只改对应那一份。 */
function put(text, lang, value) {
  if (text && typeof text === 'object') return { ...text, [lang]: value };
  return { en: typeof text === 'string' ? text : '', zh: '', [lang]: value };
}

/**
 * 语言开关：一个按钮，按一下在中文与英文之间换。
 *
 * kind 是 'edit'（改哪一份）或 'gen'（生成用哪一份）。
 */
function langToggle(kind) {
  return el('span', { class: 'lang-toggle' }, [
    button(langs[kind] === 'zh' ? '中' : 'EN', () => {
      langs[kind] = langs[kind] === 'zh' ? 'en' : 'zh';
      localStorage.setItem(`miya.tools.${kind}Lang`, langs[kind]);
      renderAll();
    }, 'is-on'),
  ]);
}

/**
 * 种子：手动填一个数，或者每次生成都随机换一个。
 *
 * 手动时默认填上这一条自己的种子；随机时生成那一刻才定。
 */
function seedField(draft, onChange) {
  const wrap = el('div', { class: 'seed-row' });
  const box = el('input', { type: 'number', min: '0', step: '1' });
  box.value = draft.seed ?? '';
  box.addEventListener('input', () => {
    draft.seed = Number(box.value) || 0;
    onChange();
  });
  const mode = el('span', { class: 'lang-toggle' });
  const setMode = (key) => {
    draft.seedMode = key;
    for (const node of mode.children) node.classList.toggle('is-on', node.dataset.mode === key);
    box.style.display = key === 'random' ? 'none' : '';
  };
  for (const [key, text] of [['manual', '手动'], ['random', '随机']]) {
    const node = button(text, () => {
      setMode(key);
      onChange();
    }, draft.seedMode === key ? 'is-on' : '');
    node.dataset.mode = key;
    mode.append(node);
  }
  setMode(draft.seedMode);
  wrap.append(el('span', { class: 'field-label', text: '种子' }), mode, box);
  return wrap;
}

function input(value, onchange, attrs = {}) {
  const node = el('input', { type: 'text', value: value ?? '', ...attrs });
  node.addEventListener('change', () => onchange(node.value));
  return node;
}

function textarea(value, onchange, rows = 4) {
  const node = el('textarea', { rows });
  node.value = value ?? '';
  node.addEventListener('change', () => onchange(node.value));
  return node;
}

function select(options, value, onchange) {
  const node = el('select', {});
  for (const opt of options) {
    const o = el('option', { value: opt.value, text: opt.label });
    if (opt.value === value) o.selected = true;
    node.append(o);
  }
  node.addEventListener('change', () => onchange(node.value));
  return node;
}

function button(text, onclick, cls = '') {
  return el('button', { class: `dp-button ${cls}`, text, onclick });
}

/** 小图标按钮：图标跟 Miya 本体同一套。 */
function iconButton(name, title, onclick, cls = '') {
  const node = el('button', { class: `icon-btn ${cls}`, title, onclick });
  node.append(iconSvg(name));
  return node;
}

/** 卡片角上的勾选：只切换选中，不打开详情。 */
function cardCheck(on, onToggle) {
  const node = el('span', { class: `check${on ? ' is-on' : ''}` });
  if (on) node.append(iconSvg('check'));
  node.addEventListener('click', (ev) => {
    ev.stopPropagation();
    onToggle();
  });
  return node;
}

/**
 * 卡片右下角：这张卡下面生成了多少东西。
 *
 * count 为 null 就不写数字；sound 为真就多一个原声的小喇叭。
 */
function cardCorner(count, { icon = 'video', sound = false } = {}) {
  const node = el('span', { class: 'card-corner' });
  if (sound) {
    const mark = el('span', { class: 'sound-mark', title: '这个动作播放原声' });
    mark.append(iconSvg('volume'));
    node.append(mark);
  }
  if (count !== null && count !== undefined) {
    node.append(iconSvg(icon));
    node.append(el('span', { class: 'count', text: String(count) }));
  }
  return node;
}

/**
 * 卡片底部那一行：左边是名字与说明，右边是这张卡下面生成了多少东西。
 */
function cardFoot(name, sub, corner) {
  return el('div', { class: 'card-foot' }, [
    el('div', { class: 'card-text' }, [
      el('div', { class: 'name', text: name }),
      el('div', { class: 'sub', text: sub }),
    ]),
    corner,
  ]);
}

/** 原声开关：写的是清单里的 sound 字段，改完立刻生效。 */
function soundToggle(clip) {
  const node = el('input', { type: 'checkbox' });
  node.checked = clip.sound === true;
  node.addEventListener('change', async () => {
    S = await window.tool.updateClip(clip.id, { sound: node.checked });
    log(`${node.checked ? '已开启' : '已关闭'}原声：${clip.label}`, 'ok');
    renderClips();
  });
  return node;
}

function empty(text) {
  return el('div', { class: 'empty', text });
}

function log(text, kind = '') {
  const box = $('status-log');
  box.append(
    el('div', { class: `log-line ${kind}` }, [
      el('span', { class: 'log-time', text: clockText() }),
      el('span', { class: 'log-dot' }),
      el('span', { class: 'log-text', text }),
    ]),
  );
  while (box.children.length > 500) box.firstElementChild.remove();
  box.scrollTop = box.scrollHeight;
}

/** 现在的时刻，只到秒。 */
function clockText(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

/* --------------------------------- 任务 --------------------------------- */

/** 任务状态在界面上的说法。 */
const JOB_STATUS = {
  queued: '排队中',
  running: '进行中',
  done: '完成',
  failed: '失败',
  cancelled: '已取消',
};

const JOB_STATUS_CLS = {
  queued: 'warn',
  running: 'run',
  done: 'ok',
  failed: 'err',
  cancelled: 'err',
};

/** 任务面板上的任务列表。 */
let jobRows = [];

/** 每一行任务在页面上的零件：进度来了只改这几处，不重画整张表。 */
const jobNodes = new Map();

/** 走过多久：跑着的按开始时间算，跑完的按记下来的算。 */
function jobElapsed(job) {
  if (job.status === 'running' && job.startedAt) return Date.now() - job.startedAt;
  return job.elapsed || 0;
}

/** 时长写成 03:12 这样。 */
function durationText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h ? `${h}:${p(m)}:${p(total % 60)}` : `${p(m)}:${p(total % 60)}`;
}

/** 任务底下那一行：跑到哪了、排在第几个，或者出错的话。 */
function jobNote(job) {
  if (job.status === 'failed') return job.error || '失败';
  if (job.status === 'cancelled') return '已取消';
  if (job.status === 'queued') return `第 ${job.index}/${job.total} 条 · 排队等待`;
  if (job.status === 'done') return job.total > 1 ? `第 ${job.index}/${job.total} 条` : '完成';
  const p = job.progress;
  if (!p || !p.label) return `第 ${job.index}/${job.total} 条 · 正在跑`;
  return p.total ? `${p.label} ${p.completed}/${p.total}` : p.label;
}

/** 这一类活大概要跑多久：同类跑完的平均值。 */
function jobEstimate(job) {
  const kind = job?.kind;
  if (!kind) return 0;
  let total = 0;
  let count = 0;
  for (const other of jobRows) {
    if (other.kind !== kind || other.status !== 'done') continue;
    total += other.elapsed || 0;
    count += 1;
  }
  return count ? Math.round(total / count) : 0;
}

/** 做完的图给个小缩略图，点开看大图。 */
function jobThumb(job) {
  const file = job.result?.file;
  if (!file || !/\.(png|jpg|jpeg|webp|gif)$/i.test(file)) return null;
  const img = el('img', { class: 'job-thumb', src: file, title: '看大图' });
  img.addEventListener('click', () => lightbox(file));
  img.addEventListener('error', () => img.remove());
  return img;
}

/** 画任务列表：名称、状态、开始时间、运行时长、预计时长。 */
function renderJobs() {
  const box = $('job-list');
  const top = box.scrollTop;
  box.replaceChildren();
  jobNodes.clear();
  if (!jobRows.length) {
    box.append(empty('还没有任务'));
    renderJobSummary();
    return;
  }
  for (const job of jobRows) {
    const note = el('span', { class: 'job-note', text: jobNote(job) });
    const name = el('div', { class: 'job-name' }, [
      el('span', { class: 'job-label', text: job.label }),
      note,
    ]);
    const nameCell = el('div', { class: 'job-cell job-namecell' });
    const thumb = jobThumb(job);
    if (thumb) nameCell.append(thumb);
    nameCell.append(name);
    const status = el('div', { class: 'job-cell' }, [
      el('span', { class: `pill ${JOB_STATUS_CLS[job.status] || ''}`, text: JOB_STATUS[job.status] || job.status }),
    ]);
    const start = el('div', {
      class: 'job-cell job-start',
      text: job.startedAt ? clockText(new Date(job.startedAt)) : '—',
    });
    const elapsed = el('div', {
      class: 'job-cell job-elapsed ta-r',
      text: job.status === 'queued' ? '—' : durationText(jobElapsed(job)),
    });
    const estimate = el('div', { class: 'job-cell job-est ta-r', text: estimateText(job) });
    const act = el('div', { class: 'job-cell job-act' });
    if (job.status === 'queued' || job.status === 'running') {
      act.append(
        iconButton('close', '取消这个任务', () => {
          window.tool.cancelJob(job.id);
        }),
      );
    }
    const row = el('div', { class: `job-row s-${job.status}` }, [nameCell, status, start, elapsed, estimate, act]);
    const fill = el('i');
    const bar = el('div', { class: 'job-bar' }, [fill]);
    const p = job.progress;
    const showBar = job.status === 'running' && p && p.total > 0;
    bar.classList.toggle('is-hidden', !showBar);
    if (showBar) fill.style.width = `${Math.min(100, Math.round((p.completed / p.total) * 100))}%`;
    row.append(bar);
    if (job.target) {
      row.title = '双击跳到这条任务对应的地方';
      row.addEventListener('dblclick', () => gotoJobTarget(job));
    }
    jobNodes.set(job.id, { elapsed, note, bar, fill });
    box.append(row);
  }
  box.scrollTop = top;
  renderJobSummary();
}

/** 预计时长那一列。 */
function estimateText(job) {
  const ms = jobEstimate(job);
  return ms ? `约 ${durationText(ms)}` : '—';
}

/** 进度来了就改那一行，别把整张表重画。 */
function updateJobProgress(job) {
  const nodes = jobNodes.get(job.id);
  if (!nodes) return;
  const note = jobNote(job);
  if (nodes.note.textContent !== note) nodes.note.textContent = note;
  const p = job.progress;
  const showBar = job.status === 'running' && p && p.total > 0;
  nodes.bar.classList.toggle('is-hidden', !showBar);
  if (showBar) nodes.fill.style.width = `${Math.min(100, Math.round((p.completed / p.total) * 100))}%`;
  nodes.elapsed.textContent = durationText(jobElapsed(job));
}

/** 双击任务：跳到它对应的地方去，并选中那张卡片。 */
function gotoJobTarget(job) {
  const target = job.target;
  if (!target) return;
  if (target.view === 'candidates') {
    if (!switchView('candidates')) return;
    sel.candidate = target.id;
    renderCandidates();
  } else if (target.view === 'outfits') {
    if (!switchView('outfits')) return;
    sel.outfit = target.outfitId;
    sel.outfitClip = target.clipId;
    sel.cats.clear();
    sel.catsAll = true;
    sel.outfitStatus = '';
    renderOutfits();
  }
}

/** 顶上那行小结：各有几条。 */
function renderJobSummary() {
  const count = (s) => jobRows.filter((j) => j.status === s).length;
  const running = count('running');
  const queued = count('queued');
  const parts = [];
  if (running) parts.push(`进行中 ${running}`);
  if (queued) parts.push(`排队 ${queued}`);
  if (count('done')) parts.push(`完成 ${count('done')}`);
  if (count('failed')) parts.push(`失败 ${count('failed')}`);
  $('status-summary').textContent = parts.join(' · ');
  const badge = $('tasks-badge');
  badge.textContent = running + queued || '';
  badge.classList.toggle('is-hidden', !(running + queued));
  $('jobs-clear').disabled = !(count('done') + count('failed') + count('cancelled'));
  $('jobs-cancel-all').disabled = !(running + queued);
}

/** 面板上的页签。 */
function panelTabs(box, tabs, active, onChange) {
  const strip = el('div', { class: 'tabs' });
  const content = el('div');
  const show = (id) => {
    for (const node of strip.children) node.classList.toggle('is-active', node.dataset.id === id);
    content.replaceChildren();
    const tab = tabs.find((t) => t.id === id) || tabs[0];
    tab.render(content);
  };
  for (const tab of tabs) {
    const node = button(tab.label, () => {
      onChange(tab.id);
      show(tab.id);
    });
    node.dataset.id = tab.id;
    strip.append(node);
  }
  box.append(strip, content);
  show(active);
}

/** 大图。 */
function lightbox(src) {
  const box = el('div', { class: 'lightbox' }, [el('img', { src })]);
  box.addEventListener('click', () => box.remove());
  document.body.append(box);
}

/**
 * 弹窗：遮罩上一个面板。
 *
 * Electron 里没有 window.prompt，弹窗自己做。
 */
function openModal(title, build) {
  const overlay = el('div', { class: 'modal' });
  const panel = el('div', { class: 'modal-panel' });
  const close = () => overlay.remove();
  panel.append(el('div', { class: 'modal-head' }, [el('h3', { text: title }), iconButton('close', '关闭', close)]));
  const body = el('div', { class: 'modal-body' });
  panel.append(body);
  overlay.append(panel);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) close();
  });
  document.body.append(overlay);
  build(body, close);
  return close;
}

/**
 * 表单弹窗。
 *
 * 字段：{ key, label, type: text|number|textarea|select, value, options, rows, attrs }。
 * 提交回调返回 false 就留在原地不关，出错的话用回调拿到的 showError 把话写在按钮旁边。
 */
function formModal(title, fields, onSubmit) {
  openModal(title, (body, close) => {
    const draft = {};
    for (const f of fields) {
      draft[f.key] = f.value;
      const onchange = (v) => {
        draft[f.key] = v;
      };
      let node;
      if (f.type === 'select') node = select(f.options, f.value, onchange);
      else if (f.type === 'textarea') node = textarea(f.value, onchange, f.rows || 4);
      else node = input(f.value, onchange, { ...(f.attrs || {}), ...(f.type ? { type: f.type } : {}) });
      body.append(field(f.label, node));
    }
    const err = errorLine();
    body.append(err.node);
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('确定', async () => {
          err.hide();
          let keep = false;
          try {
            keep = (await onSubmit(draft, err.show)) === false;
          } catch (e) {
            err.show(e.message);
            keep = true;
          }
          if (!keep) close();
        }, 'primary'),
      ]),
    );
  });
}

/** 只读的一段文本（弹窗里看提示词全文用）。 */
function readOnly(text) {
  const node = el('pre', { class: 'prompt', text: text || '' });
  node.style.maxHeight = '320px';
  return node;
}

/**
 * 改通用提示词模板：中英文两栏一起改。
 *
 * 模板在提示词库里（scripts/assets/models/prompts.json），所有候选或动作共用一份。
 */
function openTemplateModal(kind) {
  const current = (kind === 'candidate' ? S.prompts.candidate?.template : S.prompts.action?.template) || {};
  const draft = { zh: pick(current, 'zh'), en: pick(current, 'en') };
  const hole = kind === 'candidate' ? '{clothes}' : '{action} {sound}';
  openModal('提示词模板', (body, close) => {
    body.append(field(`中文（${hole} 是填空）`, textarea(draft.zh, (v) => { draft.zh = v; }, 10)));
    body.append(field(`English（${hole} 是填空）`, textarea(draft.en, (v) => { draft.en = v; }, 10)));
    const err = errorLine();
    body.append(err.node);
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('保存', async () => {
          err.hide();
          try {
            S = await window.tool.saveTemplate(kind, draft);
          } catch (e) {
            err.show(e.message);
            return;
          }
          log('提示词模板已保存', 'ok');
          close();
          renderAll();
        }, 'primary'),
      ]),
    );
  });
}

/* --------------------------------- 数据 --------------------------------- */

function outfitById(id) {
  return S.model.outfits.find((o) => o.id === id) || null;
}

/** 服装管理里筛选后的动作：勾了几个类目就只留这几个。 */
function filteredClips() {
  if (sel.catsAll) return S.model.clips;
  return S.model.clips.filter((c) => sel.cats.has(c.category));
}

/** 这个类目现在算不算勾上了。 */
function catChecked(name) {
  return sel.catsAll || sel.cats.has(name);
}

/** 勾掉或勾上一个类目：全选状态下取消一个，就变成「除了这个都留」。 */
function toggleCat(name, checked) {
  const all = S.categories.map((c) => c.name);
  if (checked) {
    if (sel.catsAll) return;
    sel.cats.add(name);
    if (sel.cats.size === all.length) {
      sel.cats.clear();
      sel.catsAll = true;
    }
    return;
  }
  if (sel.catsAll) {
    sel.catsAll = false;
    sel.cats = new Set(all.filter((n) => n !== name));
    return;
  }
  sel.cats.delete(name);
}

/** 类目多选的下拉：勾选与清空。 */
function renderCatPicker() {
  const menu = $('outfit-cats-menu');
  menu.replaceChildren();
  for (const cat of S.categories) {
    const input = el('input', { type: 'checkbox' });
    input.checked = catChecked(cat.name);
    input.addEventListener('change', () => {
      toggleCat(cat.name, input.checked);
      renderOutfits();
    });
    menu.append(el('label', { class: 'multi-item' }, [
      input,
      el('span', { text: `${cat.name}（${cat.count}）` }),
    ]));
  }
  menu.append(
    el('div', { class: 'multi-foot' }, [
      button('全选', () => {
        sel.cats.clear();
        sel.catsAll = true;
        renderOutfits();
      }),
      button('清空', () => {
        sel.cats.clear();
        sel.catsAll = false;
        renderOutfits();
      }),
    ]),
  );
  const label = $('outfit-cats-toggle');
  label.textContent = sel.catsAll
    ? '类目：全部'
    : sel.cats.size === 1
      ? `类目：${[...sel.cats][0]}`
      : sel.cats.size
        ? `类目：${sel.cats.size} 项`
        : '类目：一个都没选';
}

/** 预览图地址：工程内的相对路径。 */
function preview(rel) {
  return `${S.previewBase}${rel}`;
}

/** 这套服装有没有这个动作的预览图。 */
function hasGif(outfitId, clipId) {
  return S.assets?.[outfitId]?.[clipId]?.gif != null;
}

/** 这个动作在这套服装下生成过几条原片。 */
function rawCount(outfitId, clipId) {
  return S.assets?.[outfitId]?.[clipId]?.raw || 0;
}

/** 这个动作在所有服装下生成过多少条原片。 */
function clipRawTotal(clipId) {
  let total = 0;
  for (const outfit of S.model.outfits) total += rawCount(outfit.id, clipId);
  return total;
}

/** 动作状态：none 没生成过原片，pending 生成了但没应用，applied 已经应用进工程。 */
const STATUS_TEXT = { none: '未生成', pending: '未应用', applied: '已应用' };

function clipStatus(outfitId, clipId) {
  const row = S.assets?.[outfitId]?.[clipId];
  if (row?.webm) return 'applied';
  if (row?.raw) return 'pending';
  return 'none';
}

function gifUrl(outfit, clipId) {
  const url = preview(`assets/models/miya/${outfit.dir || outfit.id}/preview/${clipId}.gif`);
  const v = S.assets?.[outfit.id]?.[clipId]?.gif;
  return v ? `${url}?v=${v}` : url;
}

/** 候选图的底图：它指定的那套服装的绿幕全身像。 */
function candidateBase(cand) {
  const outfit = outfitById(cand.source);
  if (!outfit) return null;
  return preview(`assets/models/miya/${outfit.dir || outfit.id}/avatar.png`);
}

async function refresh() {
  S = await window.tool.state();
  candRecords = await window.tool.candidateRecords();
  $('side-note').textContent = [
    `${S.model.outfits.length} 套服装`,
    `${S.model.clips.length} 个动作`,
    `${S.categories.length} 个类目`,
    S.missingActions.length ? `缺提示词 ${S.missingActions.length} 个` : '提示词齐全',
  ].join('\n');
  renderAll();
}

function renderAll() {
  renderCandidates();
  renderClips();
  renderOutfits();
}

/* --------------------------------- 服装候选图 --------------------------------- */

async function renderCandidates() {
  const box = $('cand-list');
  box.replaceChildren();
  const list = S.candidates.candidates;
  const picked = list.filter((c) => sel.candidateSel.has(c.id));
  const missing = list.filter((c) => !(candRecords[c.id] || []).length);
  $('cand-gen-redo').textContent = `一键重做（${list.length}）`;
  $('cand-gen-fill').textContent = `一键补全（${missing.length}）`;
  $('cand-gen-picked').textContent = `生成选中（${picked.length}）`;
  $('cand-gen-redo').disabled = !list.length;
  $('cand-gen-fill').disabled = !missing.length;
  $('cand-gen-picked').disabled = !picked.length;
  if (!list.length) {
    box.append(empty('还没有候选服装'));
    renderCandidateDetail();
    return;
  }
  const grid = el('div', { class: 'cards' });
  for (const cand of list) {
    const records = candRecords[cand.id] || [];
    const src = records.length ? preview(records[0].rel) : candidateBase(cand);
    const on = sel.candidateSel.has(cand.id);
    const card = el('button', { class: `card${sel.candidate === cand.id ? ' is-sel' : ''}` }, [
      cardCheck(on, () => {
        if (on) sel.candidateSel.delete(cand.id);
        else sel.candidateSel.add(cand.id);
        renderCandidates();
      }),
      el('div', { class: 'thumb-wrap' }, [
        src ? el('img', { class: 'thumb', src }) : el('div', { class: 'thumb' }),
      ]),
      cardFoot(
        cand.name,
        `${records.length ? '' : '底图 · '}${cand.style || '—'} · ${cand.id}`,
        cardCorner(records.length, { icon: 'image' }),
      ),
    ]);
    card.addEventListener('click', () => {
      if (cand.id === sel.candidate) return;
      if (confirmLeave(candidateKeys(sel.candidate)) === null) return;
      sel.candidate = cand.id;
      renderCandidates();
    });
    grid.append(card);
  }
  box.append(grid);
  renderCandidateDetail();
}

function renderCandidateDetail() {
  const box = $('cand-detail');
  box.replaceChildren();
  const cand = S.candidates.candidates.find((c) => c.id === sel.candidate);
  if (!cand) {
    box.append(empty('选一个候选'));
    return;
  }
  renderCandidateForm(box, cand);
  renderCandidateRecords(box, cand);
}

/** 一条候选图上能做的三个动作。 */
function candidateRecordActions(cand, rec) {
  return [
    iconButton('external', '查看原图', () => lightbox(preview(rec.rel))),
    iconButton('plus', '以此图新建服装', () => {
      formModal(
        '以此图新建服装',
        [
          { key: 'outfitId', label: '服装 id（目录名）', value: cand.id },
          { key: 'name', label: '服装显示名', value: cand.name },
          { key: 'unlockLevel', label: '解锁等级', type: 'number', value: 1 },
          { key: 'style', label: '风格', value: cand.style },
          { key: 'clothes', label: '穿什么', type: 'textarea', value: pick(cand.clothes, langs.edit), rows: 3 },
        ],
        async (d, showError) => {
          if (!d.outfitId) {
            showError('服装 id 不能为空');
            return false;
          }
          if (!/^[a-z0-9_]+$/.test(d.outfitId)) {
            showError('服装 id 只能用小写字母、数字、下划线');
            return false;
          }
          if (S.model.outfits.some((o) => o.id === d.outfitId)) {
            showError(`已经有 id 为 ${d.outfitId} 的服装了`);
            return false;
          }
          const result = await window.tool.applyCandidate({
            candidateId: cand.id,
            rel: rec.rel,
            options: {
              outfitId: d.outfitId,
              name: d.name,
              unlockLevel: Number(d.unlockLevel) || 1,
              style: d.style,
              clothes: put(cand.clothes, langs.edit, d.clothes),
            },
          });
          S = result.state;
          candRecords = await window.tool.candidateRecords();
          log(`已应用为服装 ${d.outfitId}`, 'ok');
          renderAll();
        },
      );
    }),
    iconButton('trash', '删除这条记录', async () => {
      if (!window.confirm(`删掉这条候选图（${rec.name}）？删了就找不回来了。`)) return;
      S = await window.tool.deleteCandidateRecord({ id: cand.id, name: rec.name });
      candRecords = await window.tool.candidateRecords();
      log(`已删除记录 ${rec.name}`, 'ok');
      renderCandidates();
    }, 'danger'),
  ];
}

/** 生成记录：最新的一张摊开，旧的平铺成格子。 */
function renderCandidateRecords(box, cand) {
  const records = candRecords[cand.id] || [];
  const sect = el('div', { class: 'sect' }, [el('h3', { text: '生成记录' })]);
  box.append(sect);
  if (!records.length) {
    sect.append(el('span', { class: 'hint', text: '还没生成过' }));
    return;
  }
  const [latest, ...older] = records;
  const big = el('img', { src: preview(latest.rel) });
  big.addEventListener('click', () => lightbox(preview(latest.rel)));
  sect.append(
    el('div', { class: 'rec-latest' }, [
      el('div', { class: 'record-head' }, [
        el('span', { class: 'pill is-new', text: '最新' }),
        el('span', {
          class: 'meta',
          text: `${latest.name} · seed ${latest.meta?.seed ?? '—'} · 步数 ${latest.meta?.params?.steps ?? '—'}`,
        }),
        ...candidateRecordActions(cand, latest),
      ]),
      big,
      el('details', {}, [
        el('summary', { text: '当时的提示词' }),
        el('pre', { class: 'prompt', text: latest.meta?.prompt || '（没有记录）' }),
      ]),
    ]),
  );
  if (!older.length) return;
  const grid = el('div', { class: 'rec-grid' });
  for (const rec of older) {
    const img = el('img', { src: preview(rec.rel) });
    img.addEventListener('click', () => lightbox(preview(rec.rel)));
    grid.append(
      el('div', { class: 'rec-item' }, [
        el('div', { class: 'record-head' }, [
          el('span', { class: 'meta', text: rec.name }),
          ...candidateRecordActions(cand, rec),
        ]),
        img,
      ]),
    );
  }
  sect.append(grid);
}

/**
 * 候选的草稿：改了没保存之前，切换到别的候选再回来也得留着。
 */
const candDrafts = new Map();

function candidateDraft(cand) {
  let draft = candDrafts.get(cand.id);
  if (!draft) {
    draft = {
      id: cand.id,
      name: cand.name,
      style: cand.style,
      source: cand.source,
      clothes: { ...(cand.clothes || {}) },
      lang: cand.lang || 'en',
      seed: cand.seed,
      seedMode: cand.seedMode || 'manual',
    };
    candDrafts.set(cand.id, draft);
  }
  return draft;
}

/** 候选的语言开关：一个按钮，按一下在中文与英文之间换。 */
function candidateLangToggle(draft) {
  return el('span', { class: 'lang-toggle' }, [
    button(draft.lang === 'zh' ? '中' : 'EN', () => {
      draft.lang = draft.lang === 'zh' ? 'en' : 'zh';
      markUnsaved(`candidate:${draft.id}`, `候选「${draft.name || draft.id}」`);
      renderCandidates();
    }, 'is-on'),
  ]);
}

/** 提示词：这一条候选的描述，改完就能出图。 */
function renderCandidateForm(box, cand) {
  const draft = candidateDraft(cand);
  const key = `candidate:${cand.id}`;
  const mark = () => markUnsaved(key, `候选「${draft.name || cand.id}」`);

  const save = async (snapshot = true) => {
    S = await window.tool.updateCandidate(cand.id, {
      name: draft.name,
      style: draft.style,
      source: draft.source,
      clothes: draft.clothes,
      lang: draft.lang,
      seed: draft.seed,
      seedMode: draft.seedMode,
      snapshot,
    });
    candDrafts.delete(cand.id);
    clearUnsaved(key);
    log(`已保存候选 ${cand.id}`, 'ok');
    renderCandidates();
  };

  const showPrompt = async () => {
    const text = await window.tool.candidatePrompt(draft, draft.lang);
    openModal('完整提示词', (body, close) => {
      body.append(field('改图模型收到的那一整段', readOnly(text)));
      body.append(el('div', { class: 'row-actions' }, [button('关闭', close)]));
    });
  };

  box.append(
    field('名称', input(draft.name, (v) => { draft.name = v; mark(); })),
    field('风格', input(draft.style, (v) => { draft.style = v; mark(); })),
    field(
      '底图（服装 id，决定人物年龄感）',
      select(
        S.model.outfits.map((o) => ({ value: o.id, label: o.name })),
        draft.source,
        (v) => { draft.source = v; mark(); },
      ),
    ),
  );

  const desc = el('div', { class: 'desc-block' });
  desc.append(
    el('div', { class: 'field-head' }, [
      el('span', { class: 'field-label', text: '服装描述' }),
      candidateLangToggle(draft),
      iconButton('file', '查看完整提示词', showPrompt),
      iconButton('history', '提示词版本', () => openCandidateVersions(cand)),
    ]),
    el('div', { class: 'rule' }),
  );
  // 边打字边记在草稿里：保存按钮按下时拿到的就是最新的一段。
  const descBox = el('textarea', { rows: '6' });
  descBox.value = pick(draft.clothes, draft.lang);
  descBox.addEventListener('input', () => {
    draft.clothes = put(draft.clothes, draft.lang, descBox.value);
    mark();
  });
  desc.append(descBox);
  box.append(desc);

  box.append(seedField(draft, mark));

  box.append(
    el('div', { class: 'row-actions' }, [
      button('保存', save),
      button('生成', async () => {
        await save(false);
        await window.tool.generateCandidates([cand.id]);
      }, 'primary'),
      button('删除', async () => {
        if (!window.confirm(`删掉候选「${cand.name}」？删了就找不回来了。`)) return;
        S = await window.tool.removeCandidate(cand.id);
        candDrafts.delete(cand.id);
        clearUnsaved(key);
        sel.candidate = null;
        sel.candidateSel.delete(cand.id);
        log(`已删除候选 ${cand.id}`, 'ok');
        renderAll();
      }, 'danger'),
    ]),
  );
}

/** 提示词版本：点那个小图标看。 */
async function openCandidateVersions(cand) {
  const versions = await window.tool.candidateVersions(cand.id);
  openModal('提示词版本', (body) => {
    if (!versions.length) {
      body.append(el('span', { class: 'hint', text: '还没有存过版本' }));
      return;
    }
    for (const version of versions.slice(0, 30)) {
      body.append(
        el('div', { class: 'record-head' }, [
          el('span', { class: 'meta', text: version.id, style: 'flex:1' }),
          button('查看', () => showCandidateVersion(cand, version)),
          button('恢复', async () => {
            S = await window.tool.restoreCandidateVersion({ id: cand.id, versionId: version.id });
            log(`已恢复候选 ${cand.id} 的版本 ${version.id}`, 'ok');
            renderCandidates();
          }),
          iconButton('trash', '删除这一版', async () => {
            if (!window.confirm(`删掉版本 ${version.id}？删了就找不回来了。`)) return;
            S = await window.tool.deleteCandidateVersion({ id: cand.id, versionId: version.id });
            log(`已删除版本 ${version.id}`, 'ok');
            renderCandidates();
          }, 'danger'),
        ]),
      );
    }
  });
}

/** 看某一版候选提示词：字段与全文都能看，也能把这一版恢复回去。 */
function showCandidateVersion(cand, version) {
  openModal(`提示词版本 ${version.id}`, (body, close) => {
    const data = version.data || {};
    const row = data.candidate || {};
    const lang = row.lang || 'en';
    const label = lang === 'zh' ? '中文' : 'English';
    const prompt = typeof data.prompt === 'string' ? data.prompt : pick(data.prompt, lang);
    body.append(
      field('语言', el('div', { class: 'meta', text: label })),
      field('名称', el('div', { class: 'meta', text: row.name || '—' })),
      field('风格', el('div', { class: 'meta', text: row.style || '—' })),
      field('底图', el('div', { class: 'meta', text: row.source || '—' })),
      field('服装描述', el('div', { class: 'meta', text: pick(row.clothes, lang) || '—' })),
      field(`完整提示词（${label}）`, readOnly(prompt)),
    );
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('恢复这一版', async () => {
          S = await window.tool.restoreCandidateVersion({ id: cand.id, versionId: version.id });
          log(`已恢复候选 ${cand.id} 的版本 ${version.id}`, 'ok');
          close();
          renderCandidates();
        }, 'primary'),
      ]),
    );
  });
}

/* --------------------------------- 动作管理 --------------------------------- */

async function renderClips() {
  const box = $('clip-list');
  box.replaceChildren();

  const chips = el('div', { class: 'chips' });
  for (const cat of S.categories) {
    const chip = el('span', { class: 'chip' }, [
      el('span', { text: `${cat.name}（${cat.count}）` }),
      iconButton('close', '删除类目', async () => {
        if (!window.confirm(`删除类目「${cat.name}」？该类目下的动作会一起删掉。`)) return;
        S = await window.tool.removeCategory(cat.name);
        log(`已删除类目 ${cat.name}`, 'ok');
        renderAll();
      }, 'danger'),
    ]);
    chips.append(chip);
  }
  box.append(chips);

  const base = outfitById('default') || S.model.outfits[0];
  for (const cat of S.categories) {
    const clips = S.model.clips.filter((c) => c.category === cat.name);
    if (!clips.length) continue;
    box.append(el('div', { class: 'group', text: cat.name }));
    const grid = el('div', { class: 'cards' });
    for (const clip of clips) {
      const action = S.prompts.actions[clip.id];
      const card = el('button', { class: `card${sel.clip === clip.id ? ' is-sel' : ''}` }, [
        el('div', { class: 'thumb-wrap' }, [
          base && hasGif(base.id, clip.id)
            ? el('img', { class: 'thumb', src: gifUrl(base, clip.id) })
            : el('div', { class: 'thumb' }),
        ]),
        cardFoot(
          clip.label,
          `${action ? `v${action.version || 1} · ` : '缺提示词 · '}${clip.id}`,
          cardCorner(clipRawTotal(clip.id), { sound: clip.sound === true }),
        ),
      ]);
      card.addEventListener('click', () => {
        if (clip.id === sel.clip) return;
        if (confirmLeave(clipKeys(sel.clip)) === null) return;
        sel.clip = clip.id;
        renderClips();
      });
      grid.append(card);
    }
    box.append(grid);
  }
  renderClipDetail();
}

async function renderClipDetail() {
  const box = $('clip-detail');
  box.replaceChildren();
  const clip = S.model.clips.find((c) => c.id === sel.clip);
  if (!clip) {
    box.append(el('div', { class: 'hint', text: '选一个动作来改它的提示词。' }));
    return;
  }
  panelTabs(
    box,
    [
      { id: 'prompt', label: '编辑提示词', render: (node) => renderClipPrompt(node, clip) },
      { id: 'raw', label: '原视频', render: (node) => renderClipRaw(node, clip) },
    ],
    sel.tab.clip,
    (id) => { sel.tab.clip = id; },
  );
}

/**
 * 动作的草稿：改了没保存之前，切换到别的动作再回来也得留着。
 */
const clipDrafts = new Map();

function clipDraft(clip) {
  let draft = clipDrafts.get(clip.id);
  if (!draft) {
    const action = S.prompts.actions[clip.id] || { action: '', sound: '' };
    draft = {
      label: clip.label,
      category: clip.category,
      action: action.action || '',
      sound: action.sound || '',
      version: action.version || 1,
    };
    clipDrafts.set(clip.id, draft);
  }
  return draft;
}

/** 动作提示词：全局一份，所有服装共用。 */
async function renderClipPrompt(box, clip) {
  const draft = clipDraft(clip);
  const key = `clip:${clip.id}`;
  const mark = () => markUnsaved(key, `动作「${draft.label || clip.id}」`);

  const save = async (snapshot = true) => {
    S = await window.tool.updateClip(clip.id, { label: draft.label });
    if (draft.category !== clip.category) {
      S = await window.tool.setClipCategory(clip.id, draft.category);
    }
    S = await window.tool.saveAction(clip.id, draft.action, draft.sound, snapshot);
    clipDrafts.delete(clip.id);
    clearUnsaved(key);
    log(`已保存提示词 ${clip.id}`, 'ok');
    renderClips();
  };

  const showPrompt = async () => {
    const text = await window.tool.actionPrompt({
      action: draft.action,
      sound: draft.sound,
      lang: langs.gen,
    });
    openModal('完整提示词', (body, close) => {
      body.append(field('这条动作片收到的那一整段', readOnly(text)));
      body.append(el('div', { class: 'row-actions' }, [button('关闭', close)]));
    });
  };

  box.append(
    field('名称', input(draft.label, (v) => { draft.label = v; mark(); })),
    field('播放原声', soundToggle(clip)),
    field('类目（改一处，所有服装一起变）', select(
      S.categories.map((c) => ({ value: c.name, label: `${c.name}（${c.count}）` })),
      draft.category,
      (v) => { draft.category = v; mark(); },
    )),
    field('版本', el('div', { class: 'meta', text: `v${draft.version || 1}` })),
  );

  box.append(promptBlock('动作提示词', draft, 'action', 8, mark, showPrompt));
  box.append(promptBlock('声音提示词', draft, 'sound', 3, mark));

  box.append(
    el('div', { class: 'row-actions' }, [
      button('保存', () => save(true)),
      button('生成', async () => {
        await save(false);
        await window.tool.generateClipAllOutfits({ clipId: clip.id, lang: langs.gen });
      }, 'primary'),
      button('删除', async () => {
        if (!window.confirm(`删掉动作「${clip.label}」？所有服装都会少这个动作。`)) return;
        S = await window.tool.removeClip(clip.id);
        clipDrafts.delete(clip.id);
        clearUnsaved(key);
        sel.clip = null;
        log(`已删除动作 ${clip.id}`, 'ok');
        renderAll();
      }, 'danger'),
    ]),
  );

  await renderPromptVersions(box, clip);
}

/** 这个动作的版本历史：查看、恢复、删除。 */
async function renderPromptVersions(box, clip) {
  const sect = el('div', { class: 'sect' }, [el('h3', { text: '提示词版本' })]);
  box.append(sect);
  const versions = await window.tool.actionVersions(clip.id);
  if (!versions.length) {
    sect.append(el('span', { class: 'hint', text: '还没有存过版本' }));
    return;
  }
  for (const version of versions.slice(0, 30)) {
    sect.append(
      el('div', { class: 'record-head' }, [
        el('span', { class: 'meta', text: version.id, style: 'flex:1' }),
        button('查看', () => showActionVersion(clip, version)),
        button('恢复', async () => {
          S = await window.tool.restoreActionVersion({ id: clip.id, versionId: version.id });
          log(`已恢复动作 ${clip.id} 的版本 ${version.id}`, 'ok');
          renderClips();
        }),
        iconButton('trash', '删除这一版', async () => {
          if (!window.confirm(`删掉提示词版本 ${version.id}？删了就找不回来了。`)) return;
          S = await window.tool.deleteActionVersion({ id: clip.id, versionId: version.id });
          log(`已删除提示词版本 ${version.id}`, 'ok');
          renderClips();
        }, 'danger'),
      ]),
    );
  }
}

/** 看某一版动作提示词：只有这一个动作的提示词。 */
async function showActionVersion(clip, version) {
  const row = (version.data || {}).action || {};
  const prompt = await window.tool.actionPrompt({
    action: row.action,
    sound: row.sound,
    lang: langs.gen,
  });
  openModal(`提示词版本 ${version.id}`, (body, close) => {
    body.append(
      field('动作提示词（中文）', el('div', { class: 'meta', text: pick(row.action, 'zh') || '—' })),
      field('动作提示词（English）', el('div', { class: 'meta', text: pick(row.action, 'en') || '—' })),
      field('声音提示词（中文）', el('div', { class: 'meta', text: pick(row.sound, 'zh') || '—' })),
      field('声音提示词（English）', el('div', { class: 'meta', text: pick(row.sound, 'en') || '—' })),
      field('完整提示词', readOnly(prompt)),
    );
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('恢复这一版', async () => {
          S = await window.tool.restoreActionVersion({ id: clip.id, versionId: version.id });
          log(`已恢复动作 ${clip.id} 的版本 ${version.id}`, 'ok');
          close();
          renderClips();
        }, 'primary'),
      ]),
    );
  });
}

/** 一栏提示词：标题行（标签 + 语言开关 + 眼睛）下面一条横线，再是文本框。 */
function promptBlock(label, draft, key, rows, onChange, onEye) {
  const block = el('div', { class: 'desc-block' });
  block.append(
    el('div', { class: 'field-head' }, [
      el('span', { class: 'field-label', text: label }),
      langToggle('edit'),
      ...(onEye ? [iconButton('file', '查看完整提示词', onEye)] : []),
    ]),
    el('div', { class: 'rule' }),
  );
  const box = el('textarea', { rows: String(rows) });
  box.value = pick(draft[key], langs.edit);
  box.addEventListener('input', () => {
    draft[key] = put(draft[key], langs.edit, box.value);
    onChange();
  });
  block.append(box);
  return block;
}

/** 这个动作在各个服装下生成过的原片。 */
async function renderClipRaw(box, clip) {
  const records = await window.tool.clipRecords({ clipId: clip.id });
  if (!records.length) {
    box.append(empty('还没有原片'));
    return;
  }
  for (const rec of records) {
    const outfit = outfitById(rec.outfitId);
    const head = el('div', { class: 'record-head' }, [
      el('span', { class: 'pill', text: outfit ? outfit.name : rec.outfitId }),
      el('span', { class: 'meta', text: rec.name }),
      iconButton('trash', '删除这条记录', async () => {
        if (!window.confirm(`删掉这条原片（${rec.name}）？删了就找不回来了。`)) return;
        S = await window.tool.deleteClipRecord({ outfitId: rec.outfitId, clipId: clip.id, name: rec.name });
        log(`已删除记录 ${rec.name}`, 'ok');
        renderClipDetail();
      }, 'danger'),
    ]);
    const info = el('div', { class: 'record-info' }, [
      head,
      el('video', { src: preview(rec.rel), controls: 'controls', loop: 'loop' }),
      el('details', {}, [
        el('summary', { text: '当时的提示词与参数' }),
        el('pre', { class: 'prompt', text: rec.meta?.prompt || '（没有记录）' }),
        el('pre', { class: 'prompt', text: JSON.stringify(rec.meta?.params || {}, null, 2) }),
      ]),
    ]);
    box.append(el('div', { class: 'record' }, [info]));
  }
}

/* --------------------------------- 服装管理 --------------------------------- */

/** 把一批动作的原片应用成素材：没有原片的由主进程跳过。 */
async function applyClipSet(outfit, clips) {
  const result = await window.tool.applyClips({ outfitId: outfit.id, clipIds: clips.map((c) => c.id) });
  const skipped = result.skipped.length ? `，跳过 ${result.skipped.length} 个没有原片的` : '';
  log(`已排队应用 ${result.queued} 个动作${skipped}`, 'ok');
}

async function renderOutfits() {
  const pick = $('outfit-pick');
  pick.replaceChildren();
  for (const outfit of S.model.outfits) {
    const opt = el('option', { value: outfit.id, text: `${outfit.name}（${outfit.id}）` });
    if (outfit.id === sel.outfit) opt.selected = true;
    pick.append(opt);
  }
  if (!sel.outfit && S.model.outfits.length) sel.outfit = S.model.outfits[0].id;
  pick.value = sel.outfit || '';
  const box = $('outfit-list');
  box.replaceChildren();
  const tools = $('outfit-tools');
  tools.replaceChildren();
  const outfit = outfitById(sel.outfit);
  if (!outfit) {
    $('outfit-scope').textContent = '';
    box.append(empty('还没有服装'));
    renderOutfitDetail();
    return;
  }
  $('outfit-status').value = sel.outfitStatus;
  const filtered = filteredClips().filter(
    (c) => !sel.outfitStatus || clipStatus(outfit.id, c.id) === sel.outfitStatus,
  );
  $('outfit-scope').textContent = `${filtered.length}${!sel.catsAll || sel.outfitStatus ? ` / ${S.model.clips.length}` : ''} 个动作`;
  renderCatPicker();
  if (!sel.outfitClip && latestLooked !== outfit.id) {
    latestLooked = outfit.id;
    pickLatestClip(outfit.id).then(() => renderOutfits());
  }

  const picked = S.model.clips.filter((c) => sel.outfitSel.has(c.id));
  const missing = S.model.clips.filter((c) => !rawCount(outfit.id, c.id));
  const pickedRaw = picked.filter((c) => rawCount(outfit.id, c.id));
  const allRaw = S.model.clips.filter((c) => rawCount(outfit.id, c.id));
  const batchButton = (label, enabled, onclick) => {
    const node = button(label, onclick);
    node.disabled = !enabled;
    return node;
  };
  tools.append(
    el('div', { class: 'batch-bar' }, [
      el('span', { class: 'hint', text: `已选 ${picked.length}` }),
      batchButton('全选', filtered.length > 0, () => {
        for (const clip of filtered) sel.outfitSel.add(clip.id);
        renderOutfits();
      }),
      batchButton('清空', picked.length > 0, () => {
        sel.outfitSel.clear();
        renderOutfits();
      }),
      batchButton(`一键重做（${S.model.clips.length}）`, S.model.clips.length > 0, async () => {
        if (!window.confirm(`重做 ${outfit.name} 的全部 ${S.model.clips.length} 个动作原片？`)) return;
        await window.tool.generateClips({
          outfitId: outfit.id,
          clipIds: S.model.clips.map((c) => c.id),
          lang: langs.gen,
        });
      }),
      batchButton(`一键补全（${missing.length}）`, missing.length > 0, async () => {
        await window.tool.generateClips({
          outfitId: outfit.id,
          clipIds: missing.map((c) => c.id),
          lang: langs.gen,
        });
      }),
      batchButton(`生成选中（${picked.length}）`, picked.length > 0, async () => {
        await window.tool.generateClips({
          outfitId: outfit.id,
          clipIds: picked.map((c) => c.id),
          lang: langs.gen,
        });
      }),
      batchButton(`选中应用（${pickedRaw.length}）`, pickedRaw.length > 0, () => applyClipSet(outfit, picked)),
      batchButton(`一键应用（${allRaw.length}）`, allRaw.length > 0, () => {
        if (!window.confirm(`应用 ${allRaw.length} 个动作到工程？`)) return;
        applyClipSet(outfit, allRaw);
      }),
    ]),
  );

  for (const cat of S.categories) {
    if (!catChecked(cat.name)) continue;
    const clips = filtered.filter((c) => c.category === cat.name);
    if (!clips.length) continue;
    box.append(el('div', { class: 'group', text: cat.name }));
    const grid = el('div', { class: 'cards' });
    for (const clip of clips) {
      const on = sel.outfitSel.has(clip.id);
      const status = clipStatus(outfit.id, clip.id);
      const card = el('button', { class: `card${sel.outfitClip === clip.id ? ' is-sel' : ''}` }, [
        cardCheck(on, () => {
          if (on) sel.outfitSel.delete(clip.id);
          else sel.outfitSel.add(clip.id);
          renderOutfits();
        }),
        el('span', { class: `badge s-${status}`, text: STATUS_TEXT[status] }),
        el('div', { class: 'thumb-wrap' }, [
          hasGif(outfit.id, clip.id)
            ? el('img', { class: 'thumb', src: gifUrl(outfit, clip.id) })
            : el('div', { class: 'thumb' }),
        ]),
        cardFoot(
          clip.label,
          clip.id,
          cardCorner(rawCount(outfit.id, clip.id), { sound: clip.sound === true }),
        ),
      ]);
      card.addEventListener('click', () => {
        if (clip.id === sel.outfitClip) return;
        if (confirmLeave(outfitKeys(sel.outfit, sel.outfitClip)) === null) return;
        sel.outfitClip = clip.id;
        renderOutfits();
      });
      grid.append(card);
    }
    box.append(grid);
  }
  renderOutfitDetail();
}

/** 详情面板重画的记号：晚到的旧画直接丢掉，别把面板画两遍。 */
let outfitRender = 0;

function renderOutfitDetail() {
  const box = $('outfit-detail');
  box.replaceChildren();
  const token = ++outfitRender;
  const outfit = outfitById(sel.outfit);
  if (!outfit) {
    box.append(empty('选一套服装'));
    return;
  }
  renderOutfitAction(box, outfit, token);
}

/** 切到最新生成过原片的那个动作。 */
async function pickLatestClip(outfitId) {
  const index = await window.tool.outfitRawIndex({ outfitId });
  sel.outfitClip = index.length ? index[0].clipId : null;
}

/**
 * 完整提示词的草稿：每套服装下每条动作各一份，只在下次生成时用。
 */
const outfitPrompts = new Map();

/**
 * 种子的草稿：种子是动作自己的，所有服装共用一份。
 */
const seedDrafts = new Map();

/** 这套服装下某个动作的提示词与原片。 */
async function renderOutfitAction(box, outfit, token) {
  const clip = S.model.clips.find((c) => c.id === sel.outfitClip);
  if (!clip) {
    box.append(empty('选一个动作'));
    return;
  }
  const records = await window.tool.clipRecords({ outfitId: outfit.id, clipId: clip.id });
  const built = await window.tool.clipPrompt({ outfitId: outfit.id, clipId: clip.id, lang: langs.gen });

  const promptKey = `outfit:${outfit.id}/${clip.id}`;
  if (!outfitPrompts.has(promptKey)) outfitPrompts.set(promptKey, built.prompt);

  const seedKey = `seed:${clip.id}`;
  let seed = seedDrafts.get(clip.id);
  if (!seed) {
    seed = {
      seed: clip.seed ?? (await window.tool.clipSeed({ outfitId: outfit.id, clipId: clip.id })),
      seedMode: clip.seedMode || 'manual',
    };
    seedDrafts.set(clip.id, seed);
  }

  if (token !== outfitRender) return;

  box.append(langField('完整提示词（改了就是按这份生成）', 'gen', textarea(outfitPrompts.get(promptKey), (v) => {
    outfitPrompts.set(promptKey, v);
    markUnsaved(promptKey, `服装「${outfit.name}」里动作「${clip.label}」的完整提示词`);
  }, 14)));

  // 种子是这个动作自己的：手动填一个数，或者每次生成都随机。
  const seedRow = seedField(seed, () => markUnsaved(seedKey, `动作「${clip.label}」的种子`));
  box.append(seedRow);

  box.append(
    el('div', { class: 'row-actions' }, [
      button('生成', async () => {
        S = await window.tool.updateClip(clip.id, { seed: seed.seed, seedMode: seed.seedMode });
        seedDrafts.delete(clip.id);
        clearUnsaved(seedKey);
        await window.tool.generateClipOne({
          outfitId: outfit.id,
          clipId: clip.id,
          prompt: outfitPrompts.get(promptKey),
          lang: langs.gen,
          seed: seed.seed,
        });
        clearUnsaved(promptKey);
      }, 'primary'),
    ]),
  );

  const sect = el('div', { class: 'sect' }, [el('h3', { text: '生成过的原片' })]);
  box.append(sect);
  if (!records.length) {
    sect.append(el('span', { class: 'hint', text: '还没有原片' }));
    return;
  }

  const applyBtn = (rec) => iconButton('check', '应用到工程', async () => {
    const result = await window.tool.applyClipRecord({ outfitId: outfit.id, clipId: clip.id, name: rec.name });
    S = result.state;
    log(`已应用 ${outfit.name} · ${clip.label} · ${rec.name}`, 'ok');
    renderAll();
  });
  const delBtn = (rec) => iconButton('trash', '删除这条记录', async () => {
    if (!window.confirm(`删掉这条原片（${rec.name}）？删了就找不回来了。`)) return;
    S = await window.tool.deleteClipRecord({ outfitId: outfit.id, clipId: clip.id, name: rec.name });
    log(`已删除记录 ${rec.name}`, 'ok');
    renderOutfitDetail();
  }, 'danger');

  const [latest, ...older] = records;
  sect.append(
    el('div', { class: 'raw-latest' }, [
      el('div', { class: 'record-head' }, [
        el('span', { class: 'pill is-new', text: '最新' }),
        el('span', { class: 'meta', text: latest.name }),
        applyBtn(latest),
        delBtn(latest),
      ]),
      rawVideo(latest, true),
      el('div', { class: 'meta', text: `seed ${latest.meta?.seed ?? '—'}` }),
      el('details', {}, [
        el('summary', { text: '当时的提示词与参数' }),
        el('pre', { class: 'prompt', text: latest.meta?.prompt || '（没有记录）' }),
      ]),
    ]),
  );

  if (!older.length) return;
  const grid = el('div', { class: 'raw-grid' });
  for (const rec of older) {
    grid.append(
      el('div', { class: 'raw-item' }, [
        el('div', { class: 'record-head' }, [
          el('span', { class: 'meta', text: rec.name }),
          applyBtn(rec),
          delBtn(rec),
        ]),
        rawVideo(rec, false),
      ]),
    );
  }
  sect.append(grid);
}

/** 原片播放器：最新的一条自动播放。 */
function rawVideo(rec, autoplay) {
  const video = el('video', { src: preview(rec.rel), controls: 'controls', loop: 'loop' });
  if (autoplay) {
    video.muted = true;
    video.autoplay = true;
    video.setAttribute('playsinline', 'playsinline');
    video.play().catch(() => {});
  }
  return video;
}

/** 服装基本信息：这套服装自己的配置，改在弹窗里。 */
function openOutfitBasic(outfit) {
  openModal(`编辑服装 ${outfit.id}`, (body, close) => {
    const draft = { ...outfit };
    body.append(
      field('显示名', input(draft.name, (v) => { draft.name = v; })),
      field('解锁等级', input(draft.unlockLevel, (v) => { draft.unlockLevel = Number(v) || 1; }, { type: 'number' })),
      field('风格', input(draft.style, (v) => { draft.style = v; })),
      langField('穿什么（动作片提示词里用）', 'edit', textarea(pick(draft.clothes, langs.edit), (v) => {
        draft.clothes = put(draft.clothes, langs.edit, v);
      }, 3)),
    );
    body.append(
      el('div', { class: 'sect' }, [
        el('h3', { text: '全身像' }),
        el('img', {
          src: preview(`assets/models/miya/${outfit.dir || outfit.id}/avatar-full.png`),
          style: 'max-width:100%;background:#101216;border-radius:6px',
        }),
      ]),
    );
    const err = errorLine();
    body.append(err.node);
    body.append(
      el('div', { class: 'row-actions' }, [
        button('删除服装', async () => {
          if (!window.confirm(`删掉服装「${outfit.name}」？它目录里的素材也会一起删掉。`)) return;
          S = await window.tool.removeOutfit(outfit.id);
          sel.outfit = null;
          sel.outfitSel.clear();
          log(`已删除服装 ${outfit.id}`, 'ok');
          close();
          renderAll();
        }, 'danger'),
        button('取消', close),
        button('保存', async () => {
          err.hide();
          try {
            S = await window.tool.upsertOutfit(draft);
          } catch (e) {
            err.show(e.message);
            return;
          }
          log(`已保存服装 ${draft.id}`, 'ok');
          close();
          renderOutfits();
        }, 'primary'),
      ]),
    );
  });
}

/** 视图参数：整个模型共用一份。 */
function openViewport() {
  openModal('视图参数', (body, close) => {
    const vp = { ...S.model.viewport };
    const fit = { ...S.model.fit };
    body.append(
      field('视口宽', input(vp.width, (v) => { vp.width = Number(v) || 300; }, { type: 'number' })),
      field('视口高', input(vp.height, (v) => { vp.height = Number(v) || 560; }, { type: 'number' })),
      field('缩放', input(fit.scale, (v) => { fit.scale = Number(v) || 1; }, { type: 'number' })),
    );
    const err = errorLine();
    body.append(err.node);
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('保存', async () => {
          err.hide();
          S.model.viewport = vp;
          S.model.fit = fit;
          try {
            S = await window.tool.saveModel(S.model);
          } catch (e) {
            err.show(e.message);
            return;
          }
          log('视图参数已保存', 'ok');
          close();
        }, 'primary'),
      ]),
    );
  });
}

/** 新建服装：清单里加一条，形象来自候选图或上传的图片。 */
function openOutfitCreate() {
  const picks = [];
  for (const cand of S.candidates.candidates) {
    for (const rec of candRecords[cand.id] || []) {
      picks.push({ value: `${cand.id}|${rec.name}`, label: `${cand.name} · ${rec.name}`, rec, cand });
    }
  }
  openModal('新增服装', (body, close) => {
    const draft = {
      id: '',
      name: '',
      style: '',
      clothes: { zh: '', en: '' },
      unlockLevel: 1,
      source: 'candidate',
      pick: picks.length ? picks[0].value : '',
    };
    let pickField = null;
    body.append(
      field('服装 id（目录名）', input('', (v) => { draft.id = v; })),
      field('显示名', input('', (v) => { draft.name = v; })),
      field('解锁等级', input(1, (v) => { draft.unlockLevel = Number(v) || 1; }, { type: 'number' })),
      field('风格', input('', (v) => { draft.style = v; })),
      langField('穿什么（动作片提示词里用）', 'edit', textarea(pick(draft.clothes, langs.edit), (v) => {
        draft.clothes = put(draft.clothes, langs.edit, v);
      }, 3)),
      field(
        '形象来源',
        select(
          [
            { value: 'candidate', label: '从候选图里选一张' },
            { value: 'file', label: '上传一张图片' },
          ],
          draft.source,
          (v) => {
            draft.source = v;
            if (pickField) pickField.style.display = v === 'candidate' ? '' : 'none';
          },
        ),
      ),
    );
    if (picks.length) {
      pickField = field(
        '候选图',
        select(picks.map((p) => ({ value: p.value, label: p.label })), draft.pick, (v) => { draft.pick = v; }),
      );
      body.append(pickField);
    } else {
      body.append(el('div', { class: 'hint', text: '还没有候选图，先去「服装候选图」出一张，或直接上传图片。' }));
    }
    const err = errorLine();
    body.append(err.node);
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('新建', async () => {
          err.hide();
          if (!/^[a-z0-9_]+$/.test(draft.id)) {
            err.show('服装 id 只能用小写字母、数字、下划线');
            return;
          }
          if (S.model.outfits.some((o) => o.id === draft.id)) {
            err.show(`已经有 id 为 ${draft.id} 的服装了`);
            return;
          }
          const source =
            draft.source === 'file'
              ? { type: 'file' }
              : { type: 'candidate', candidateId: '', rel: '' };
          if (draft.source === 'candidate') {
            const pick = picks.find((p) => p.value === draft.pick);
            if (!pick) {
              err.show('先选一张候选图，或者改用上传图片');
              return;
            }
            source.candidateId = pick.cand.id;
            source.rel = pick.rec.rel;
          }
          try {
            const result = await window.tool.createOutfit({
              id: draft.id,
              name: draft.name || draft.id,
              style: draft.style,
              clothes: draft.clothes,
              unlockLevel: draft.unlockLevel,
              source,
            });
            if (result.canceled) return;
            S = result.state;
            sel.outfit = draft.id;
            sel.outfitSel.clear();
            log(`已新增服装 ${draft.id}`, 'ok');
            close();
            renderAll();
          } catch (e) {
            err.show(e.message);
          }
        }, 'primary'),
      ]),
    );
  });
}

/* --------------------------------- 事件 --------------------------------- */

$('cand-add').addEventListener('click', () => {
  const bases = BASE_SOURCE_IDS.map((id) => outfitById(id)).filter(Boolean);
  formModal(
    '新增候选',
    [
      { key: 'id', label: '候选 id（小写字母、数字、下划线）' },
      { key: 'name', label: '候选名称' },
      {
        key: 'source',
        label: '基础底图',
        type: 'select',
        value: bases[0]?.id || S.model.outfits[0]?.id || 'default',
        options: bases.map((o) => ({ value: o.id, label: `${o.name}（${o.id}）` })),
      },
    ],
    async (d, showError) => {
      if (!/^[a-z0-9_]+$/.test(d.id)) {
        showError('候选 id 只能用小写字母、数字、下划线');
        return false;
      }
      if (S.candidates.candidates.some((c) => c.id === d.id)) {
        showError('已经有这个候选了');
        return false;
      }
      S = await window.tool.addCandidate({
        id: d.id,
        name: d.name || d.id,
        style: '',
        source: d.source,
        clothes: '',
      });
      sel.candidate = d.id;
      log(`已新增候选 ${d.id}`, 'ok');
      renderAll();
    },
  );
});

$('cand-gen-redo').addEventListener('click', async () => {
  const ids = S.candidates.candidates.map((c) => c.id);
  if (!ids.length) return;
  if (!window.confirm(`重出全部 ${ids.length} 张候选图？`)) return;
  await window.tool.generateCandidates(ids);
});

$('cand-gen-fill').addEventListener('click', async () => {
  const ids = S.candidates.candidates.filter((c) => !(candRecords[c.id] || []).length).map((c) => c.id);
  if (!ids.length) {
    log('没有缺图的候选', 'err');
    return;
  }
  await window.tool.generateCandidates(ids);
});

$('cand-gen-picked').addEventListener('click', async () => {
  const ids = S.candidates.candidates.filter((c) => sel.candidateSel.has(c.id)).map((c) => c.id);
  if (!ids.length) {
    log('先勾选候选', 'err');
    return;
  }
  await window.tool.generateCandidates(ids);
});

$('cand-template').addEventListener('click', () => openTemplateModal('candidate'));

$('clip-template').addEventListener('click', () => openTemplateModal('action'));

$('clip-add').addEventListener('click', () => {
  formModal(
    '新增动作',
    [
      { key: 'id', label: '动作 id（小写字母、数字、下划线、连字符）' },
      { key: 'label', label: '动作名称' },
      {
        key: 'category',
        label: '类目',
        type: 'select',
        value: S.categories[0]?.name || '',
        options: S.categories.map((c) => ({ value: c.name, label: c.name })),
      },
    ],
    async (d, showError) => {
      if (!/^[a-z0-9_-]+$/.test(d.id)) {
        showError('动作 id 只能用小写字母、数字、下划线、连字符');
        return false;
      }
      if (S.model.clips.some((c) => c.id === d.id)) {
        showError('已经有这个动作了');
        return false;
      }
      S = await window.tool.addClip({ id: d.id, label: d.label || d.id, category: d.category });
      sel.clip = d.id;
      log(`已新增动作 ${d.id}`, 'ok');
      renderAll();
    },
  );
});

$('cat-add').addEventListener('click', () => {
  formModal('新增类目', [{ key: 'name', label: '类目名' }], async (d, showError) => {
    if (!d.name) {
      showError('类目名不能为空');
      return false;
    }
    if (S.categories.some((c) => c.name === d.name)) {
      showError('已经有这个类目了');
      return false;
    }
    S = await window.tool.addCategory(d.name);
    log(`已新增类目 ${d.name}`, 'ok');
    renderAll();
  });
});

$('outfit-pick').addEventListener('change', (ev) => {
  if (ev.target.value === sel.outfit) return;
  if (confirmLeave(outfitKeys(sel.outfit, sel.outfitClip)) === null) {
    renderOutfits();
    return;
  }
  sel.outfit = ev.target.value;
  sel.outfitClip = null;
  latestLooked = null;
  sel.outfitSel.clear();
  renderOutfits();
});

$('outfit-status').addEventListener('change', (ev) => {
  sel.outfitStatus = ev.target.value;
  renderOutfits();
});

$('outfit-cats-toggle').addEventListener('click', (ev) => {
  ev.stopPropagation();
  const menu = $('outfit-cats-menu');
  menu.hidden = !menu.hidden;
  ev.currentTarget.setAttribute('aria-expanded', String(!menu.hidden));
});

$('outfit-cats-menu').addEventListener('click', (ev) => {
  ev.stopPropagation();
});

document.addEventListener('click', () => {
  const menu = $('outfit-cats-menu');
  if (menu.hidden) return;
  menu.hidden = true;
  $('outfit-cats-toggle').setAttribute('aria-expanded', 'false');
});

$('outfit-add').addEventListener('click', () => {
  openOutfitCreate();
});

$('outfit-edit').addEventListener('click', () => {
  const outfit = outfitById(sel.outfit);
  if (!outfit) {
    log('先选一套服装', 'err');
    return;
  }
  openOutfitBasic(outfit);
});

$('outfit-view').addEventListener('click', () => {
  openViewport();
});

/** 换页签：没保存的改动先问一句。 */
function switchView(name) {
  const from = document.querySelector('.tab.is-active')?.dataset.view;
  if (from === name) return true;
  const dropped = confirmLeave(viewKeys(from));
  if (dropped === null) return false;
  for (const other of document.querySelectorAll('.tab')) {
    other.classList.toggle('is-active', other.dataset.view === name);
  }
  for (const view of document.querySelectorAll('.view')) {
    view.classList.toggle('is-hidden', view.id !== `view-${name}`);
  }
  if (dropped.length) rerenderView(from);
  return true;
}

for (const node of document.querySelectorAll('.tab')) {
  node.addEventListener('click', () => switchView(node.dataset.view));
}

// 关窗口之前问一句：还有没保存的就别关。
window.tool.onBeforeClose(() => {
  if (!unsaved.size) {
    window.tool.allowClose();
    return;
  }
  if (window.confirm('您有未保存的更改，关闭就丢了。确定要关吗？')) window.tool.allowClose();
});

window.tool.onJob((event) => {
  jobRows = event.jobs;
  if (event.kind === 'progress') {
    if (event.job) updateJobProgress(event.job);
    renderJobSummary();
    return;
  }
  renderJobs();
  if (event.kind === 'queued') {
    log(`已排队 ${event.count} 个任务`, 'run');
  } else if (event.kind === 'running') {
    log(`[${event.job.index}/${event.job.total}] ${event.job.label} 开始`, 'run');
  } else if (event.kind === 'done') {
    log(`[${event.job.index}/${event.job.total}] ${event.job.label} 完成`, 'ok');
    refresh();
  } else if (event.kind === 'failed') {
    log(`[${event.job.index}/${event.job.total}] ${event.job.label} 失败：${event.job.error}`, 'err');
  } else if (event.kind === 'cancelled') {
    log(`[${event.job.index}/${event.job.total}] ${event.job.label} 已取消`, 'warn');
  }
});

window.tool.onLog((entry) => log(entry.text, entry.kind));

/** 底下那块面板换页签。 */
function showPanel(name) {
  for (const node of document.querySelectorAll('.status-tab')) {
    node.classList.toggle('is-active', node.dataset.panel === name);
  }
  for (const panel of document.querySelectorAll('.status-panel')) {
    panel.classList.toggle('is-hidden', panel.id !== `panel-${name}`);
  }
  $('tasks-actions').classList.toggle('is-hidden', name !== 'tasks');
  $('logs-actions').classList.toggle('is-hidden', name !== 'logs');
  $('status-summary').classList.toggle('is-hidden', name !== 'tasks');
}

for (const node of document.querySelectorAll('.status-tab')) {
  node.addEventListener('click', () => showPanel(node.dataset.panel));
}

$('status-toggle').append(iconSvg('back'));
$('status-toggle').addEventListener('click', () => {
  $('status').classList.toggle('is-collapsed');
});

$('jobs-clear').addEventListener('click', () => {
  window.tool.clearJobs();
});

$('jobs-cancel-all').addEventListener('click', () => {
  window.tool.cancelAllJobs();
});

$('logs-clear').addEventListener('click', () => {
  $('status-log').replaceChildren();
});

// 跑着的任务，每秒把时间往上走一格。
setInterval(() => {
  for (const job of jobRows) {
    if (job.status !== 'running') continue;
    const nodes = jobNodes.get(job.id);
    if (nodes) nodes.elapsed.textContent = durationText(jobElapsed(job));
  }
}, 1000);

/* --------------------------------- 面板大小 --------------------------------- */

/** 拖着一条边改大小：按下的位置记下来，一路跟着指针走。 */
function draggable(handle, onMove, onEnd) {
  handle.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    handle.setPointerCapture(ev.pointerId);
    const move = (e) => onMove(e);
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      onEnd?.();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  });
}

const SIDE_W = 176;
const STATUS_H = 208;
let sideW = Number(localStorage.getItem('miya.tools.sideW')) || SIDE_W;
let statusH = Number(localStorage.getItem('miya.tools.statusH')) || STATUS_H;

function applySideW(w) {
  sideW = Math.min(420, Math.max(140, Math.round(w)));
  document.documentElement.style.setProperty('--side-w', `${sideW}px`);
}

function applyStatusH(h) {
  statusH = Math.min(Math.round(window.innerHeight * 0.7), Math.max(120, Math.round(h)));
  document.documentElement.style.setProperty('--status-h', `${statusH}px`);
}

const sideEl = document.querySelector('.side');
const statusEl = $('status');

draggable(
  $('side-resize'),
  (ev) => applySideW(ev.clientX - sideEl.getBoundingClientRect().left),
  () => localStorage.setItem('miya.tools.sideW', String(sideW)),
);

draggable(
  $('status-resize'),
  (ev) => applyStatusH(statusEl.getBoundingClientRect().bottom - ev.clientY),
  () => localStorage.setItem('miya.tools.statusH', String(statusH)),
);

// 双击那条边：还原成默认大小。
$('side-resize').addEventListener('dblclick', () => {
  applySideW(SIDE_W);
  localStorage.setItem('miya.tools.sideW', String(SIDE_W));
});

$('status-resize').addEventListener('dblclick', () => {
  applyStatusH(STATUS_H);
  localStorage.setItem('miya.tools.statusH', String(STATUS_H));
});

applySideW(sideW);
applyStatusH(statusH);

/* --------------------------------- 右边那块面板 --------------------------------- */

/** 每个页签右边那块面板的默认宽度。 */
const DETAIL_W = { candidates: 420, clips: 420, outfits: 560 };

const detailEls = {
  candidates: $('cand-detail'),
  clips: $('clip-detail'),
  outfits: $('outfit-detail'),
};

const detailW = {};

for (const [view, node] of Object.entries(detailEls)) {
  detailW[view] = Number(localStorage.getItem(`miya.tools.detailW.${view}`)) || DETAIL_W[view];
  node.style.setProperty('--detail-w', `${detailW[view]}px`);
}

/** 拖左边那条边改宽度。 */
function detailResize(view) {
  const node = detailEls[view];
  const handle = $(`${view}-resize`);
  const split = node.parentElement;
  const place = () => {
    handle.style.left = `${split.clientWidth - detailW[view] - 3}px`;
  };
  draggable(
    handle,
    (ev) => {
      const w = split.getBoundingClientRect().right - ev.clientX;
      detailW[view] = Math.min(900, Math.max(320, Math.round(w)));
      node.style.setProperty('--detail-w', `${detailW[view]}px`);
      place();
    },
    () => localStorage.setItem(`miya.tools.detailW.${view}`, String(detailW[view])),
  );
  handle.addEventListener('dblclick', () => {
    detailW[view] = DETAIL_W[view];
    node.style.setProperty('--detail-w', `${detailW[view]}px`);
    localStorage.setItem(`miya.tools.detailW.${view}`, String(detailW[view]));
    place();
  });
  place();
  window.addEventListener('resize', place);
}

for (const view of Object.keys(detailEls)) detailResize(view);

/* --------------------------------- 主题 --------------------------------- */

/** 配色与明暗：跟 Miya 本体共用一套主题文件。 */
const themePref = {
  theme: localStorage.getItem('miya.tools.theme') || 'warm',
  scheme: localStorage.getItem('miya.tools.scheme') || 'dark',
};

function applyTheme() {
  document.documentElement.dataset.theme = themePref.theme;
  document.documentElement.dataset.scheme = themePref.scheme;
}

async function initTheme() {
  applyTheme();
  const themes = await window.tool.themes();
  const pick = $('theme-pick');
  pick.replaceChildren();
  for (const item of themes) {
    pick.append(el('option', { value: item.id, text: item.label }));
  }
  if (!themes.some((t) => t.id === themePref.theme)) themePref.theme = themes[0]?.id || 'warm';
  pick.value = themePref.theme;
  pick.addEventListener('change', () => {
    themePref.theme = pick.value;
    localStorage.setItem('miya.tools.theme', themePref.theme);
    applyTheme();
  });
  const schemeButtons = [...document.querySelectorAll('#scheme-toggle button')];
  for (const btn of schemeButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.scheme === themePref.scheme));
    btn.addEventListener('click', () => {
      themePref.scheme = btn.dataset.scheme;
      localStorage.setItem('miya.tools.scheme', themePref.scheme);
      applyTheme();
      for (const other of schemeButtons) {
        other.setAttribute('aria-pressed', String(other.dataset.scheme === themePref.scheme));
      }
    });
  }
}

window.tool.jobs().then((list) => {
  jobRows = list;
  renderJobs();
});

initTheme();
refresh();
