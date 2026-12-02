const api = window.am;

const state = {
  categories: [],
  dirs: {},
  port: 0,
  category: null,
  items: [],
  schema: null,
  manifestData: null,
  metrics: [],
  selection: new Set(),
  search: '',
  sort: 'name',
  view: 'grid',
  active: null,
  rendered: 60,
};

let moreObserver = null;

const $ = (id) => document.getElementById(id);

/* --------------------------------- 工具 --------------------------------- */

const STATUS_TEXT = {
  applied: '已应用',
  stale: '待更新',
  pending: '未应用',
};

function formatSize(bytes) {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

function formatTime(ms) {
  if (!ms) return '—';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function encodeRel(rel) {
  return rel.split('/').map(encodeURIComponent).join('/');
}

function url(scope, rel) {
  return `http://127.0.0.1:${state.port}/${scope}/${state.category.id}/${encodeRel(rel)}`;
}

function toast(message, kind = '') {
  const el = document.createElement('div');
  el.className = `toast${kind ? ` toast--${kind}` : ''}`;
  el.textContent = message;
  $('toasts').append(el);
  setTimeout(() => el.remove(), 3600);
}

function statusText(status) {
  return STATUS_TEXT[status] || status;
}

/* -------------------------------- 渲染 -------------------------------- */

function renderCategories() {
  const counts = new Map(state.counts || []);
  $('cats').innerHTML = state.categories
    .map((cat) => {
      const info = counts.get(cat.id) || { total: 0, pending: 0 };
      const pending = info.pending
        ? `<span class="cat__count cat__pending">${info.total} · 待${info.pending}</span>`
        : `<span class="cat__count">${info.total}</span>`;
      return `<div class="cat${cat.id === state.category?.id ? ' is-active' : ''}" data-cat="${cat.id}">
        <span class="cat__dot"></span>
        <span class="cat__name">${cat.label}</span>
        ${pending}
      </div>`;
    })
    .join('');
}

function visibleItems() {
  const keyword = state.search.trim().toLowerCase();
  let items = state.items.filter((item) => !keyword || item.rel.toLowerCase().includes(keyword));
  const order = { applied: 0, stale: 1, pending: 2 };
  items = [...items].sort((a, b) => {
    if (state.sort === 'size') return b.size - a.size;
    if (state.sort === 'mtime') return b.mtime - a.mtime;
    if (state.sort === 'status') return order[a.status] - order[b.status] || a.rel.localeCompare(b.rel);
    return a.rel.localeCompare(b.rel, 'zh-CN');
  });
  return items;
}

function thumbInner(item) {
  if (item.kind === 'image') {
    return `<img loading="lazy" src="${url('thumb', item.rel)}" alt="" />`;
  }
  const glyph = item.kind === 'video' ? '▶' : item.kind === 'text' ? '{ }' : '◆';
  return `<span class="thumb__glyph">${glyph}</span>`;
}

const CHUNK = 60;

function renderGrid() {
  const items = visibleItems();
  const grid = $('grid');
  grid.className = `grid${state.view === 'list' ? ' is-list' : ''}`;
  const shown = items.slice(0, state.rendered);
  grid.innerHTML =
    shown.map(cardHtml).join('') +
    (items.length > shown.length ? '<div class="more" id="more"></div>' : '');
  $('empty').hidden = items.length > 0;
  $('emptyText').textContent = state.search ? '没有匹配的素材' : '这个分类还没有素材';
  watchMore(items.length);
}

function cardHtml(item) {
  const selected = state.selection.has(item.rel) ? ' is-selected' : '';
  return `<div class="card${selected}" data-rel="${item.rel}">
    <div class="thumb">${thumbInner(item)}<span class="thumb__ext">${item.ext.replace('.', '')}</span></div>
    <div class="card__meta">
      <div class="card__name" title="${item.rel}">${item.name}</div>
      <div class="card__sub"><span class="status status--${item.status}">${statusText(item.status)}</span><span>${formatSize(item.size)}</span></div>
    </div>
  </div>`;
}

/** 列表长的时候往下滚再渲染下一批，DOM 里不留上千张卡片。 */
function watchMore(total) {
  const sentinel = $('more');
  if (!sentinel) return;
  moreObserver?.disconnect();
  moreObserver = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    state.rendered = Math.min(total, state.rendered + CHUNK);
    renderGrid();
  });
  moreObserver.observe(sentinel);
}

function renderInspector() {
  const item = state.active;
  $('inspectorBody').hidden = !item;
  document.querySelector('.inspector__empty').hidden = !!item;
  if (!item) return;

  $('nameInput').value = item.name;
  const badge = $('statusBadge');
  badge.textContent = statusText(item.status);
  badge.className = `badge status--${item.status}`;

  const preview = $('preview');
  if (item.kind === 'image') {
    const src = item.status === 'applied' ? url('out', item.outRel) : url('raw', item.rel);
    preview.innerHTML = `<img src="${src}" alt="" />`;
  } else if (item.kind === 'video') {
    preview.innerHTML = `<video src="${url('raw', item.rel)}" controls loop></video>`;
  } else if (item.kind === 'text') {
    fetch(url('raw', item.rel))
      .then((res) => res.text())
      .then((text) => {
        preview.innerHTML = `<pre class="preview__text">${escapeHtml(text.slice(0, 4000))}</pre>`;
      })
      .catch(() => {
        preview.innerHTML = '';
      });
  } else {
    preview.innerHTML = '';
  }

  const facts = [
    ['路径', item.rel],
    ['原始大小', formatSize(item.size)],
    ['修改时间', formatTime(item.mtime)],
    ['产物', item.status === 'pending' ? '尚未生成' : `${item.outRel}（${formatSize(item.outSize)}）`],
  ];
  $('facts').innerHTML = facts
    .map(([k, v]) => `<b>${k}</b><span>${escapeHtml(String(v))}</span>`)
    .join('');

  $('applyBtn').disabled = item.status === 'applied';
  $('revertBtn').disabled = item.status === 'pending';

  renderConfig();
}

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function renderBatch() {
  const count = state.selection.size;
  $('batchbar').hidden = count === 0;
  $('batchCount').textContent = `已选 ${count} 个素材`;
}

function renderStatus() {
  const pending = state.items.filter((i) => i.status !== 'applied').length;
  $('statusLeft').textContent = `${state.category?.label || ''} · 共 ${state.items.length} 个原始素材 · ${pending} 个待应用`;
  $('statusRight').textContent = `原始 ${formatSize(state.usage?.[state.category?.id]?.raw)} → 产物 ${formatSize(state.usage?.[state.category?.id]?.out)}`;
}

/* -------------------------------- 数据 -------------------------------- */

async function loadCategory(categoryId) {
  const data = await api.list(categoryId);
  state.category = state.categories.find((c) => c.id === categoryId);
  state.items = data.items;
  if (state.category.manifest) {
    const config = await api.manifestConfig(categoryId);
    state.schema = config.schema;
    state.manifestData = config.data;
    state.metrics = config.metrics;
  } else {
    state.schema = null;
    state.manifestData = null;
    state.metrics = [];
  }
  state.selection.clear();
  state.active = null;
  state.rendered = CHUNK;
  $('catTitle').textContent = state.category.label;
  $('catDesc').textContent = state.category.desc || '';
  $('pathLabel').textContent = `${state.dirs.raw} → ${state.dirs.out}`;
  renderCategories();
  renderGrid();
  renderInspector();
  renderBatch();
  renderStatus();
  refreshCounts();
}

async function refreshCounts() {
  const counts = new Map();
  for (const cat of state.categories) {
    const data = await api.list(cat.id);
    counts.set(cat.id, {
      total: data.items.length,
      pending: data.items.filter((i) => i.status !== 'applied').length,
    });
  }
  state.counts = counts;
  renderCategories();
  renderStatus();
}

async function refreshUsage() {
  state.usage = await api.usage();
  const total = Object.values(state.usage).reduce(
    (acc, v) => ({ raw: acc.raw + v.raw, out: acc.out + v.out }),
    { raw: 0, out: 0 },
  );
  $('usage').innerHTML = `原始素材 ${formatSize(total.raw)}<br/>项目产物 ${formatSize(total.out)}`;
  renderStatus();
}

/* -------------------------------- 操作 -------------------------------- */

async function applyRels(rels) {
  if (!rels.length) return;
  const results = await api.apply(state.category.id, rels);
  const failed = results.filter((r) => !r.ok);
  if (failed.length) {
    toast(`${failed.length} 个素材处理失败：${failed[0].message}`, 'error');
  } else {
    toast(`已应用 ${results.length} 个素材到项目`, 'ok');
  }
  await loadCategory(state.category.id);
  await refreshUsage();
}

async function revertRels(rels) {
  const results = await api.revert(state.category.id, rels);
  const ok = results.filter((r) => r.ok).length;
  toast(`已撤销 ${ok} 个素材的产物`, 'ok');
  await loadCategory(state.category.id);
  await refreshUsage();
}

async function uploadFiles(files) {
  if (!files?.length) return;
  const payload = [];
  for (const file of files) {
    const buffer = await file.arrayBuffer();
    payload.push({ name: file.name, data: new Uint8Array(buffer) });
  }
  const saved = await api.upload(state.category.id, payload);
  toast(`已上传 ${saved.length} 个原始素材`, 'ok');
  await loadCategory(state.category.id);
}

/* -------------------------------- 事件 -------------------------------- */

function bind() {
  $('cats').addEventListener('click', (event) => {
    const el = event.target.closest('.cat');
    if (el) loadCategory(el.dataset.cat);
  });

  $('search').addEventListener('input', (event) => {
    state.search = event.target.value;
    state.rendered = CHUNK;
    renderGrid();
  });

  $('sort').addEventListener('change', (event) => {
    state.sort = event.target.value;
    state.rendered = CHUNK;
    renderGrid();
  });

  $('viewToggle').addEventListener('click', () => {
    state.view = state.view === 'grid' ? 'list' : 'grid';
    state.rendered = CHUNK;
    renderGrid();
  });

  $('grid').addEventListener('click', (event) => {
    const card = event.target.closest('.card');
    if (!card) return;
    const rel = card.dataset.rel;
    if (event.ctrlKey || event.metaKey) {
      if (state.selection.has(rel)) state.selection.delete(rel);
      else state.selection.add(rel);
    } else {
      state.selection.clear();
      state.selection.add(rel);
      state.active = state.items.find((i) => i.rel === rel) || null;
    }
    renderGrid();
    renderBatch();
    renderInspector();
  });

  $('grid').addEventListener('dblclick', (event) => {
    const card = event.target.closest('.card');
    if (!card) return;
    const item = state.items.find((i) => i.rel === card.dataset.rel);
    if (item && item.kind === 'image') window.open(url('raw', item.rel));
  });

  $('applyBtn').addEventListener('click', () => {
    if (state.active) applyRels([state.active.rel]);
  });

  $('revertBtn').addEventListener('click', () => {
    if (state.active) revertRels([state.active.rel]);
  });

  $('batchApply').addEventListener('click', () => applyRels([...state.selection]));
  $('batchRevert').addEventListener('click', () => revertRels([...state.selection]));
  $('batchClear').addEventListener('click', () => {
    state.selection.clear();
    renderGrid();
    renderBatch();
  });

  $('batchRemove').addEventListener('click', async () => {
    const rels = [...state.selection];
    if (!confirm(`删除 ${rels.length} 个原始素材？产物也会一起删除。`)) return;
    await api.remove(state.category.id, rels, true);
    toast(`已删除 ${rels.length} 个素材`, 'ok');
    await loadCategory(state.category.id);
    await refreshUsage();
  });

  $('removeBtn').addEventListener('click', async () => {
    if (!state.active) return;
    if (!confirm(`删除 ${state.active.name}？产物也会一起删除。`)) return;
    await api.remove(state.category.id, [state.active.rel], true);
    toast('已删除', 'ok');
    await loadCategory(state.category.id);
    await refreshUsage();
  });

  $('nameInput').addEventListener('change', async (event) => {
    if (!state.active) return;
    const next = event.target.value.trim();
    if (!next || next === state.active.name) {
      event.target.value = state.active.name;
      return;
    }
    const rel = await api.rename(state.category.id, state.active.rel, next);
    toast('已重命名', 'ok');
    await loadCategory(state.category.id);
    state.active = state.items.find((i) => i.rel === rel) || null;
    renderInspector();
  });

  $('replaceBtn').addEventListener('click', async () => {
    if (!state.active) return;
    const files = await api.pickFiles();
    if (!files.length) return;
    const payload = new Uint8Array(files[0].data);
    await api.replace(state.category.id, state.active.rel, payload);
    toast('已替换原始素材，记得重新应用', 'ok');
    await loadCategory(state.category.id);
    await refreshUsage();
  });

  $('uploadBtn').addEventListener('click', async () => {
    const files = await api.pickFiles();
    if (files.length) await uploadFiles(files);
  });

  $('emptyUpload').addEventListener('click', async () => {
    const files = await api.pickFiles();
    if (files.length) await uploadFiles(files);
  });

  $('openRaw').addEventListener('click', () => api.openPath(`${state.dirs.raw}/${state.category.id}`));
  $('openOut').addEventListener('click', () => api.openPath(`${state.dirs.out}/${state.category.id}`));

  $('auditBtn').addEventListener('click', openAudit);
  $('auditClose').addEventListener('click', closeAudit);
  $('auditDone').addEventListener('click', closeAudit);

  document.querySelectorAll('[data-window]').forEach((btn) => {
    btn.addEventListener('click', () => api.window(btn.dataset.window));
  });

  $('assetConfig').addEventListener('change', onConfigChange);
  $('assetConfig').addEventListener('click', onConfigClick);

  bindDrop();
  bindKeys();
}

/* ------------------------------- 体检 ------------------------------- */

async function openAudit() {
  const report = await api.audit();
  const rows = report
    .map((row) => {
      const bad = row.broken.length + row.orphans.length;
      const detail = [
        row.broken.length ? `坏引用 ${row.broken.length}` : '',
        row.orphans.length ? `孤儿 ${row.orphans.length}` : '',
        row.pending.length ? `未应用 ${row.pending.length}` : '',
      ]
        .filter(Boolean)
        .join(' · ') || '干净';
      const files = [
        ...row.broken.map((f) => `<div class="audit__file audit__file--broken">坏引用 ${escapeHtml(f)}</div>`),
        ...row.orphans.map((f) => `<div class="audit__file audit__file--orphan">孤儿 ${escapeHtml(f)}</div>`),
      ].join('');
      return `<div class="audit__row${bad ? ' is-bad' : ''}">
          <span class="audit__name">${escapeHtml(row.label)}</span>
          <span class="audit__detail">${detail}</span>
        </div>
        ${files ? `<div class="audit__files">${files}</div>` : ''}`;
    })
    .join('');
  const bad = report.reduce((n, r) => n + r.broken.length + r.orphans.length, 0);
  $('auditBody').innerHTML = rows;
  $('auditHint').textContent = bad ? `发现 ${bad} 个问题` : '没发现问题';
  $('auditModal').hidden = false;
}

function closeAudit() {
  $('auditModal').hidden = true;
}

/* ------------------------------ 素材信息 ------------------------------ */

/** 素材的标识：文件名去掉扩展名。 */
function entryId(item) {
  return item.rel.replace(/\.[^.]+$/, '');
}

function findEntry(item) {
  const list = state.manifestData?.[state.schema?.list];
  if (!Array.isArray(list)) return null;
  return list.find((entry) => entry.id === entryId(item)) || null;
}

/** 右侧的素材信息，按分类的字段表渲染，改完直接写回项目配置。 */
function renderConfig() {
  const box = $('assetConfig');
  const item = state.active;
  if (!item || !state.schema) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const title = `${state.category.label}信息`;
  const entry = findEntry(item);
  if (!entry) {
    box.innerHTML = `<div class="config__head"><span class="config__title">${title}</span></div>
      <div class="config__empty">这个素材还没登记</div>
      <button class="btn btn--sm btn--ghost" data-action="add-entry">登记</button>`;
    return;
  }
  const fields = state.schema.fields.map((field) => configField(field, entry)).join('');
  box.innerHTML = `<div class="config__head">
      <span class="config__title">${title}</span>
      <button class="linkbtn linkbtn--danger" data-action="remove-entry">取消登记</button>
    </div>
    <div class="config__fields">${fields}</div>
    ${sharedSection()}`;
}

function configField(field, entry) {
  const value = entry[field.key] ?? '';
  if (field.readonly) {
    return `<div class="config__row">
      <span class="config__label">${field.label}</span>
      <span class="config__value">${escapeHtml(String(value))}</span>
    </div>`;
  }
  let control;
  if (field.type === 'select') {
    const body = optionsFor(field)
      .map(
        (option) =>
          `<option value="${escapeAttr(option.value)}"${option.value === value ? ' selected' : ''}>${escapeHtml(option.label)}</option>`,
      )
      .join('');
    control = `<select class="input" data-field="${field.key}">${body}</select>`;
  } else if (field.type === 'number') {
    control = `<input class="input" type="number" data-field="${field.key}" value="${escapeAttr(String(value))}" />`;
  } else {
    control = `<input class="input" data-field="${field.key}" value="${escapeAttr(String(value))}" />`;
  }
  return `<div class="config__row">
    <span class="config__label">${field.label}</span>
    ${control}
  </div>`;
}

function optionsFor(field) {
  const data = state.manifestData || {};
  if (field.options === 'groups') return (data.groups || []).map((name) => ({ value: name, label: name }));
  if (field.options === 'tiers') return (data.tiers || []).map((tier) => ({ value: tier.key, label: tier.label }));
  if (field.options === 'metrics') return state.metrics.map((metric) => ({ value: metric.value, label: metric.label }));
  return [];
}

/** 徽章这类素材共用的分组与档位。 */
function sharedSection() {
  const data = state.manifestData || {};
  const parts = [];
  if (state.schema.groups) {
    const rows = (data.groups || [])
      .map(
        (name, index) => `<div class="config__row config__row--inline">
          <input class="input" data-group="${index}" value="${escapeAttr(name)}" />
          <button class="iconbtn" data-del-group="${index}" title="删除分组">✕</button>
        </div>`,
      )
      .join('');
    parts.push(`<details class="config__set">
      <summary>分组</summary>
      ${rows || '<div class="config__empty">还没有分组</div>'}
      <button class="btn btn--sm btn--ghost" data-add-group>＋ 添加分组</button>
    </details>`);
  }
  if (state.schema.tiers) {
    const rows = (data.tiers || [])
      .map(
        (tier, index) => `<div class="config__row config__row--tier">
          <input class="input input--key" data-tier-key="${index}" value="${escapeAttr(tier.key || '')}" placeholder="标识" />
          <input class="input" data-tier-label="${index}" value="${escapeAttr(tier.label || '')}" placeholder="名称" />
          <button class="iconbtn" data-del-tier="${index}" title="删除档位">✕</button>
        </div>`,
      )
      .join('');
    parts.push(`<details class="config__set">
      <summary>档位</summary>
      ${rows || '<div class="config__empty">还没有档位</div>'}
      <button class="btn btn--sm btn--ghost" data-add-tier>＋ 添加档位</button>
    </details>`);
  }
  return parts.join('');
}

async function onConfigChange(event) {
  const target = event.target;
  const data = state.manifestData;
  const list = data?.[state.schema.list];
  const entry = findEntry(state.active);

  if (target.dataset.field !== undefined && entry) {
    const field = state.schema.fields.find((item) => item.key === target.dataset.field);
    entry[target.dataset.field] = field?.type === 'number' ? Number(target.value) : target.value;
    await saveConfig();
    return;
  }
  if (target.dataset.group !== undefined) {
    const index = Number(target.dataset.group);
    const before = data.groups[index];
    data.groups[index] = target.value;
    for (const item of list) if (item.group === before) item.group = target.value;
    await saveConfig();
    return;
  }
  if (target.dataset.tierKey !== undefined) {
    const index = Number(target.dataset.tierKey);
    const before = data.tiers[index].key;
    data.tiers[index].key = target.value;
    for (const item of list) if (item.tier === before) item.tier = target.value;
    await saveConfig();
    return;
  }
  if (target.dataset.tierLabel !== undefined) {
    data.tiers[Number(target.dataset.tierLabel)].label = target.value;
    await saveConfig();
  }
}

async function onConfigClick(event) {
  const target = event.target.closest('button');
  if (!target) return;
  const data = state.manifestData;
  const list = data[state.schema.list];

  if (target.getAttribute('data-action') === 'add-entry') {
    const entry = await api.entryDraft(state.category.id, state.active.rel);
    list.push(entry);
    await saveConfig();
    renderConfig();
    return;
  }
  if (target.getAttribute('data-action') === 'remove-entry') {
    const entry = findEntry(state.active);
    const index = list.indexOf(entry);
    if (index >= 0) list.splice(index, 1);
    await saveConfig();
    renderConfig();
    return;
  }
  if (target.hasAttribute('data-add-group')) {
    data.groups.push('新分组');
    await saveConfig();
    renderConfig();
    return;
  }
  if (target.hasAttribute('data-del-group')) {
    const index = Number(target.getAttribute('data-del-group'));
    const name = data.groups[index];
    data.groups.splice(index, 1);
    for (const item of list) if (item.group === name) item.group = '';
    await saveConfig();
    renderConfig();
    return;
  }
  if (target.hasAttribute('data-add-tier')) {
    data.tiers.push({ key: `tier${data.tiers.length + 1}`, label: '新档位' });
    await saveConfig();
    renderConfig();
    return;
  }
  if (target.hasAttribute('data-del-tier')) {
    const index = Number(target.getAttribute('data-del-tier'));
    const key = data.tiers[index].key;
    data.tiers.splice(index, 1);
    for (const item of list) if (item.tier === key) item.tier = '';
    await saveConfig();
    renderConfig();
  }
}

async function saveConfig() {
  try {
    await api.saveManifestConfig(state.category.id, state.manifestData);
    toast('已保存', 'ok');
  } catch (err) {
    toast(`没能保存：${err.message}`, 'error');
  }
}

function escapeAttr(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function bindDrop() {
  const zone = $('dropzone');
  let depth = 0;
  const show = (visible) => {
    zone.hidden = !visible;
    $('dropTarget').textContent = `.assets/${state.category?.id || ''}`;
  };
  window.addEventListener('dragenter', (event) => {
    event.preventDefault();
    depth += 1;
    show(true);
  });
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('dragleave', () => {
    depth -= 1;
    if (depth <= 0) show(false);
  });
  window.addEventListener('drop', async (event) => {
    event.preventDefault();
    depth = 0;
    show(false);
    const files = [...event.dataTransfer.files];
    if (files.length) await uploadFiles(files);
  });
}

function bindKeys() {
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!$('auditModal').hidden) closeAudit();
      else {
        state.selection.clear();
        state.active = null;
        renderGrid();
        renderBatch();
        renderInspector();
      }
      return;
    }
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      $('search').focus();
      $('search').select();
    }
    if (ctrl && event.key === 'Enter' && state.selection.size) {
      event.preventDefault();
      applyRels([...state.selection]);
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && state.selection.size && !isTyping(event)) {
      event.preventDefault();
      $('batchRemove').click();
    }
  });
}

function isTyping(event) {
  const tag = document.activeElement?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/* -------------------------------- 启动 -------------------------------- */

(async function boot() {
  try {
    const catalog = await api.catalog();
    state.categories = catalog.categories;
    state.dirs = catalog.dirs;
    state.port = catalog.port;
    bind();
    await refreshUsage();
    await loadCategory(state.categories[0].id);
  } catch (err) {
    toast(`启动失败：${err.message}`, 'error');
    console.error(err);
  }
})();
