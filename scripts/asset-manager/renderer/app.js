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
  activeCard: '',
  cards: [],
  rendered: 60,
  mode: 'assets',
  scope: '',
  rooms: [],
  models: [],
  model: null,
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

function renderSidebar() {
  const counts = state.counts || new Map();
  $('cats').innerHTML = state.categories
    .map((cat) => {
      const info = counts.get(cat.id) || { total: 0, pending: 0 };
      const active = state.category?.id === cat.id && !state.scope;
      const count =
        cat.id === 'models'
          ? `<span class="cat__count">${state.models.length}</span>`
          : info.pending
            ? `<span class="cat__count cat__pending">${info.total} · 待${info.pending}</span>`
            : `<span class="cat__count">${info.total}</span>`;
      const head = `<div class="cat${active ? ' is-active' : ''}" data-cat="${cat.id}">
        <span class="cat__dot"></span>
        <span class="cat__name">${cat.label}</span>
        ${count}
      </div>`;
      let kids = '';
      if (cat.id === 'house') {
        kids = state.rooms
          .map(
            (room) => `<div class="cat cat--child${
              state.category?.id === 'house' && state.scope === room.id ? ' is-active' : ''
            }" data-cat="house" data-scope="${room.id}">
              <span class="cat__name">${escapeHtml(room.label)}</span>
              <span class="cat__count">${room.count}</span>
            </div>`,
          )
          .join('');
      }
      if (cat.id === 'models') {
        kids = state.models
          .map(
            (model) => `<div class="cat cat--child${
              state.category?.id === 'models' && state.scope === model.id ? ' is-active' : ''
            }" data-cat="models" data-scope="${model.id}">
              <span class="cat__name">${escapeHtml(model.name || model.id)}</span>
              <span class="cat__count">${model.items.length}</span>
            </div>`,
          )
          .join('');
      }
      return head + (kids ? `<div class="cat__kids">${kids}</div>` : '');
    })
    .join('');
}

function visibleCards() {
  const keyword = state.search.trim().toLowerCase();
  const cards = state.cards.filter(
    (card) =>
      !keyword ||
      card.title.toLowerCase().includes(keyword) ||
      card.variants.some((variant) => variant.rel.toLowerCase().includes(keyword)),
  );
  const order = { applied: 0, stale: 1, pending: 2 };
  return [...cards].sort((a, b) => {
    const group = String(a.groupOrder || '').localeCompare(String(b.groupOrder || ''), 'zh-CN');
    if (group) return group;
    if (state.sort === 'size') return cardSize(b) - cardSize(a);
    if (state.sort === 'mtime') return cardMtime(b) - cardMtime(a);
    if (state.sort === 'status') return order[cardStatus(a)] - order[cardStatus(b)];
    return a.title.localeCompare(b.title, 'zh-CN');
  });
}

function cardSize(card) {
  return card.variants.reduce((sum, variant) => sum + variant.size, 0);
}

function cardMtime(card) {
  return Math.max(...card.variants.map((variant) => variant.mtime));
}

function cardStatus(card) {
  if (card.variants.every((variant) => variant.status === 'applied')) return 'applied';
  if (card.variants.some((variant) => variant.status === 'pending')) return 'pending';
  return 'stale';
}

/** 卡片缺哪几种文件。 */
function missingLabels(card) {
  const present = new Set(card.variants.map((variant) => variant.role));
  const names = { video: '视频', image: '图片', mp4: 'MP4', gif: 'GIF', webm: 'WEBM' };
  return (card.expect || []).filter((role) => !present.has(role)).map((role) => names[role] || role);
}

/** 卡片上显示哪个文件。 */
function primaryVariant(card) {
  const order = ['image', 'gif', 'avatar', 'video', 'webm', 'mp4', 'preview', 'thumb', 'file'];
  for (const role of order) {
    const found = card.variants.find((variant) => variant.role === role);
    if (found) return found;
  }
  return card.variants[0] || null;
}

function variantThumb(variant) {
  if (!variant) return '<span class="thumb__glyph">◇</span>';
  if (variant.ext === '.gif') {
    return `<img src="${url('raw', variant.rel)}" alt="" />`;
  }
  if (variant.kind === 'image') {
    return `<img src="${url('thumb', variant.rel)}" alt="" />`;
  }
  const glyph = variant.kind === 'video' ? '▶' : variant.kind === 'text' ? '{ }' : '◆';
  return `<span class="thumb__glyph">${glyph}</span>`;
}

const CHUNK = 60;

function renderGrid() {
  const cards = visibleCards();
  const grid = $('grid');
  grid.className = `grid${state.view === 'list' ? ' is-list' : ''}`;
  const shown = cards.slice(0, state.rendered);
  let html = '';
  let lastGroup = null;
  for (const card of shown) {
    if (card.group && card.group !== lastGroup) {
      html += `<div class="grid__group">${escapeHtml(card.group)}</div>`;
      lastGroup = card.group;
    }
    html += cardHtml(card);
  }
  if (cards.length > shown.length) html += '<div class="more" id="more"></div>';
  grid.innerHTML = html;
  $('empty').hidden = cards.length > 0;
  $('emptyText').textContent = state.search ? '没有匹配的素材' : '这个分类还没有素材';
  watchMore(cards.length);
}

function cardHtml(card) {
  const selected = state.selection.has(card.key) ? ' is-selected' : '';
  const primary = primaryVariant(card);
  const missing = missingLabels(card);
  const status = cardStatus(card);
  return `<div class="card${selected}" data-key="${card.key}">
    <div class="thumb">${variantThumb(primary)}<span class="thumb__ext">${primary?.ext.replace('.', '') || ''}</span></div>
    <div class="card__meta">
      <div class="card__name" title="${card.key}">${escapeHtml(card.title)}</div>
      <div class="card__sub">
        <span class="status status--${status}">${statusText(status)}</span>
        <span>${formatSize(cardSize(card))}</span>
        ${missing.length ? `<span class="tag tag--warn">缺${missing.join('、')}</span>` : ''}
      </div>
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

/* ------------------------------- 模型卡片 ------------------------------- */

function modelPreviewHtml(model) {
  const rel = model.avatar || model.portrait;
  if (!rel) return '<span class="thumb__glyph">◇</span>';
  const full = rel.includes('/') ? rel : `${model.id}/${rel}`;
  return `<img src="${url('raw', full)}" alt="" />`;
}

function renderModels() {
  const keyword = state.search.trim().toLowerCase();
  const list = state.models.filter((model) => {
    if (!keyword) return true;
    return (
      model.id.toLowerCase().includes(keyword) ||
      String(model.name || '').toLowerCase().includes(keyword)
    );
  });
  const box = $('modelsView');
  box.innerHTML = list.length
    ? list.map(modelCardHtml).join('')
    : '<div class="models__empty">还没有形象，点右上角「新建形象」开始</div>';
  box.querySelectorAll('img').forEach((img) => {
    img.addEventListener('error', () => {
      const glyph = document.createElement('span');
      glyph.className = 'thumb__glyph';
      glyph.textContent = '◇';
      img.replaceWith(glyph);
    });
  });
}

function modelCardHtml(model) {
  const selected = state.model === model.id ? ' is-selected' : '';
  return `<div class="card mcard${selected}" data-model="${model.id}">
    <div class="thumb">${modelPreviewHtml(model)}</div>
    <div class="card__meta">
      <div class="card__name">${escapeHtml(model.name || model.id)}</div>
      <div class="card__sub">
        <span class="status status--${model.items.length ? 'applied' : 'pending'}">${model.items.length} 个素材</span>
        <span>${escapeHtml(model.type || 'video')}</span>
      </div>
    </div>
    <div class="mcard__actions">
      <button class="btn btn--sm btn--ghost" data-mact="enter">进入</button>
      <button class="btn btn--sm btn--danger" data-mact="delete">删除</button>
    </div>
  </div>`;
}

function renderModelInspector() {
  const model = state.models.find((item) => item.id === state.model);
  if (!model) {
    $('modelPreview').innerHTML = '<span class="thumb__glyph">◇</span>';
    $('modelNameInput').value = '';
    $('modelTypeBadge').textContent = '';
    $('modelFacts').innerHTML = '';
    $('modelConfig').innerHTML = '';
    return;
  }
  $('modelPreview').innerHTML = modelPreviewHtml(model);
  $('modelNameInput').value = model.name || model.id;
  $('modelTypeBadge').textContent = model.type || 'video';
  const facts = [
    ['标识', model.id],
    ['类型', model.type || 'video'],
    ['素材', `${model.items.length} 个`],
    ['清单', model.manifest || '—'],
  ];
  $('modelFacts').innerHTML = facts
    .map(([k, v]) => `<b>${k}</b><span>${escapeHtml(String(v))}</span>`)
    .join('');
  $('modelConfig').innerHTML = modelFieldsHtml(model);
}

function modelFieldsHtml(model) {
  const images = model.items.filter((item) => item.kind === 'image').map((item) => item.rel);
  const manifests = model.manifests || [];
  const pick = (label, key, options, value) => `<div class="config__row">
      <span class="config__label">${label}</span>
      <select class="input" data-mfield="${key}">
        <option value=""${value ? '' : ' selected'}>（无）</option>
        ${options
          .map(
            (option) =>
              `<option value="${escapeAttr(option)}"${option === value ? ' selected' : ''}>${escapeHtml(option.split('/').pop())}</option>`,
          )
          .join('')}
      </select>
    </div>`;
  return `<div class="config__head"><span class="config__title">形象信息</span></div>
    <div class="config__fields">
      <div class="config__row">
        <span class="config__label">类型</span>
        <select class="input" data-mfield="type">
          <option value="video"${model.type === 'spine' ? '' : ' selected'}>视频</option>
          <option value="spine"${model.type === 'spine' ? ' selected' : ''}>Spine</option>
        </select>
      </div>
      ${pick('头像', 'avatar', images, model.avatar)}
      ${pick('全身像', 'portrait', images, model.portrait)}
      ${pick('清单', 'manifest', manifests, model.manifest)}
    </div>`;
}

/** 改动模型卡片：注册表跟着改。 */
async function updateModel(patch) {
  if (!state.model) return;
  try {
    await api.updateModel(state.model, patch);
    await loadTree();
    renderSidebar();
    renderModels();
    renderModelInspector();
    toast('已保存', 'ok');
  } catch (err) {
    toast(`没能保存：${err.message}`, 'error');
  }
}

function renderInspector() {
  const item = state.active;
  const isModels = state.mode === 'models';
  $('inspectorBody').hidden = isModels || !item;
  $('modelInspector').hidden = !isModels;
  document.querySelector('.inspector__empty').hidden = isModels || !!item;
  if (isModels) {
    renderModelInspector();
    return;
  }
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

  renderVariants();
  renderConfig();
}

/** 卡片里的几个文件，右侧切换。 */
function renderVariants() {
  const card = state.cards.find((item) => item.key === state.activeCard);
  const box = $('variants');
  if (!card || card.variants.length < 2) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  box.innerHTML = card.variants
    .map(
      (variant) => `<button class="variant${variant.rel === state.active?.rel ? ' is-active' : ''}" data-rel="${variant.rel}">
        <span class="variant__label">${escapeHtml(variant.label || variant.ext.replace('.', ''))}</span>
        <span class="status status--${variant.status}"></span>
      </button>`,
    )
    .join('');
}

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function renderBatch() {
  const count = state.selection.size;
  $('batchbar').hidden = count === 0;
  $('batchCount').textContent = `已选 ${count} 张卡片`;
}

/** 选中的卡片里所有的文件。 */
function selectedRels() {
  return state.cards
    .filter((card) => state.selection.has(card.key))
    .flatMap((card) => card.variants.map((variant) => variant.rel));
}

/** 某个文件属于哪张卡片。 */
function cardKeyOf(rel) {
  const card = state.cards.find((item) => item.variants.some((variant) => variant.rel === rel));
  return card?.key || '';
}

function renderStatus() {
  const pending = state.items.filter((i) => i.status !== 'applied').length;
  const scope = scopeLabel();
  $('statusLeft').textContent =
    state.mode === 'models'
      ? `形象 · ${state.models.length} 个`
      : `${state.category?.label || ''}${scope ? ` · ${scope}` : ''} · 共 ${state.cards.length} 张卡片 · ${pending} 个文件待应用`;
  $('statusRight').textContent = `原始 ${formatSize(state.usage?.[state.category?.id]?.raw)} → 产物 ${formatSize(state.usage?.[state.category?.id]?.out)}`;
}

/* -------------------------------- 数据 -------------------------------- */

async function loadCategory(categoryId, scope = '') {
  const data = await api.cards(categoryId, scope);
  const activeRel = state.active?.rel;
  state.category = state.categories.find((c) => c.id === categoryId);
  state.cards = data.cards;
  state.items = data.cards.flatMap((card) => card.variants);
  state.scope = scope;
  state.mode = categoryId === 'models' && !scope ? 'models' : 'assets';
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
  state.active = activeRel ? state.items.find((item) => item.rel === activeRel) || null : null;
  state.activeCard = state.active ? cardKeyOf(state.active.rel) : '';
  if (state.mode === 'models') {
    state.model = state.models[0]?.id || null;
  } else {
    state.model = null;
  }
  state.rendered = CHUNK;
  $('catTitle').textContent = state.mode === 'models' ? '形象' : scopeLabel() || state.category.label;
  $('catDesc').textContent =
    state.mode === 'models' ? '每个形象是一套素材：清单、动作片与预览图' : state.category.desc || '';
  $('pathLabel').textContent = `${state.dirs.raw} → ${state.dirs.out}`;
  renderSidebar();
  renderStage();
  renderInspector();
  renderBatch();
  renderStatus();
  refreshCounts();
}

/** 当前范围的名字：房间名或形象名。 */
function scopeLabel() {
  if (!state.scope) return '';
  if (state.category?.id === 'house') {
    return state.rooms.find((room) => room.id === state.scope)?.label || state.scope;
  }
  return state.models.find((model) => model.id === state.scope)?.name || state.scope;
}

/** 中间区域：素材网格或模型卡片。 */
function renderStage() {
  const isModels = state.mode === 'models';
  $('grid').hidden = isModels;
  $('modelsView').hidden = !isModels;
  $('empty').hidden = isModels;
  $('uploadBtn').hidden = isModels;
  $('newModelBtn').hidden = !isModels;
  $('viewToggle').hidden = isModels;
  $('sort').hidden = isModels;
  if (isModels) {
    renderModels();
    return;
  }
  renderGrid();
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
  renderSidebar();
  renderStatus();
}

/** 侧边树里的房间与形象。 */
async function loadTree() {
  state.rooms = await api.houseRooms();
  state.models = (await api.modelCards()).models;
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
  await loadCategory(state.category.id, state.scope);
  await refreshUsage();
}

async function revertRels(rels) {
  const results = await api.revert(state.category.id, rels);
  const ok = results.filter((r) => r.ok).length;
  toast(`已撤销 ${ok} 个素材的产物`, 'ok');
  await loadCategory(state.category.id, state.scope);
  await refreshUsage();
}

async function uploadFiles(files) {
  if (!files?.length) return;
  if (state.mode === 'models' && !state.scope) {
    toast('先进入一个形象再上传', 'error');
    return;
  }
  const payload = [];
  for (const file of files) {
    const buffer = await file.arrayBuffer();
    payload.push({ name: file.name, data: new Uint8Array(buffer) });
  }
  const saved = await api.upload(state.category.id, payload, state.scope);
  toast(`已上传 ${saved.length} 个原始素材`, 'ok');
  await loadCategory(state.category.id, state.scope);
}

/* -------------------------------- 事件 -------------------------------- */

function bind() {
  $('cats').addEventListener('click', (event) => {
    const el = event.target.closest('.cat');
    if (el) loadCategory(el.dataset.cat, el.dataset.scope || '');
  });

  $('search').addEventListener('input', (event) => {
    state.search = event.target.value;
    state.rendered = CHUNK;
    renderStage();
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
    const key = card.dataset.key;
    const target = state.cards.find((item) => item.key === key);
    if (event.ctrlKey || event.metaKey) {
      if (state.selection.has(key)) state.selection.delete(key);
      else state.selection.add(key);
    } else {
      state.selection.clear();
      state.selection.add(key);
      state.activeCard = key;
      const keep = state.active && target?.variants.some((variant) => variant.rel === state.active.rel);
      state.active = keep ? state.active : primaryVariant(target);
    }
    renderGrid();
    renderBatch();
    renderInspector();
  });

  $('grid').addEventListener('dblclick', (event) => {
    const card = event.target.closest('.card');
    if (!card) return;
    const target = state.cards.find((item) => item.key === card.dataset.key);
    const primary = primaryVariant(target);
    if (primary && (primary.kind === 'image' || primary.ext === '.gif')) {
      window.open(url('raw', primary.rel));
    }
  });

  $('variants').addEventListener('click', (event) => {
    const tab = event.target.closest('.variant');
    if (!tab) return;
    state.active = state.items.find((item) => item.rel === tab.dataset.rel) || null;
    renderInspector();
  });

  $('modelsView').addEventListener('click', async (event) => {
    const action = event.target.closest('[data-mact]')?.dataset.mact;
    const card = event.target.closest('.mcard');
    if (!card) return;
    const id = card.dataset.model;
    if (action === 'enter') {
      await loadCategory('models', id);
      return;
    }
    if (action === 'delete') {
      if (!confirm(`删除形象 ${id}？它的原始素材与产物都会删掉。`)) return;
      await api.deleteModel(id);
      toast('已删除形象', 'ok');
      await loadTree();
      state.model = state.models[0]?.id || null;
      renderSidebar();
      renderModels();
      renderModelInspector();
      renderStatus();
      return;
    }
    state.model = id;
    renderModels();
    renderModelInspector();
  });

  $('modelNameInput').addEventListener('change', (event) => {
    const next = event.target.value.trim();
    const model = state.models.find((item) => item.id === state.model);
    if (!model || !next || next === model.name) {
      event.target.value = model?.name || '';
      return;
    }
    updateModel({ name: next });
  });

  $('modelConfig').addEventListener('change', (event) => {
    const field = event.target.dataset.mfield;
    if (!field) return;
    updateModel({ [field]: event.target.value });
  });

  $('modelEnterBtn').addEventListener('click', () => {
    if (state.model) loadCategory('models', state.model);
  });

  $('modelApplyManifest').addEventListener('click', async () => {
    const model = state.models.find((item) => item.id === state.model);
    if (!model?.manifest) return;
    const results = await api.apply('models', [model.manifest]);
    const failed = results.filter((result) => !result.ok);
    toast(failed.length ? `清单没应用上：${failed[0].message}` : '清单已应用到项目', failed.length ? 'error' : 'ok');
    await loadTree();
    renderSidebar();
  });

  $('modelDeleteBtn').addEventListener('click', async () => {
    if (!state.model) return;
    if (!confirm(`删除形象 ${state.model}？它的原始素材与产物都会删掉。`)) return;
    await api.deleteModel(state.model);
    toast('已删除形象', 'ok');
    await loadTree();
    state.model = state.models[0]?.id || null;
    renderSidebar();
    renderModels();
    renderModelInspector();
    renderStatus();
  });

  $('newModelBtn').addEventListener('click', () => {
    $('newModelId').value = '';
    $('newModelName').value = '';
    $('newModelType').value = 'video';
    $('modelModalHint').textContent = '';
    $('modelModal').hidden = false;
    $('newModelId').focus();
  });

  $('modelModalClose').addEventListener('click', () => {
    $('modelModal').hidden = true;
  });

  $('modelModalCancel').addEventListener('click', () => {
    $('modelModal').hidden = true;
  });

  $('modelModalOk').addEventListener('click', async () => {
    const id = $('newModelId').value.trim();
    if (!id) {
      $('modelModalHint').textContent = '先给形象起个标识';
      return;
    }
    try {
      const model = await api.createModel({
        id,
        name: $('newModelName').value.trim(),
        type: $('newModelType').value,
      });
      $('modelModal').hidden = true;
      await loadTree();
      state.model = model.id;
      renderSidebar();
      renderModels();
      renderModelInspector();
      renderStatus();
      toast(`已新建形象 ${model.name}`, 'ok');
    } catch (err) {
      $('modelModalHint').textContent = err.message;
    }
  });

  $('applyBtn').addEventListener('click', () => {
    if (state.active) applyRels([state.active.rel]);
  });

  $('revertBtn').addEventListener('click', () => {
    if (state.active) revertRels([state.active.rel]);
  });

  $('batchApply').addEventListener('click', () => applyRels(selectedRels()));
  $('batchRevert').addEventListener('click', () => revertRels(selectedRels()));
  $('batchClear').addEventListener('click', () => {
    state.selection.clear();
    renderGrid();
    renderBatch();
  });

  $('batchRemove').addEventListener('click', async () => {
    const rels = selectedRels();
    if (!confirm(`删除 ${rels.length} 个原始素材？产物也会一起删除。`)) return;
    await api.remove(state.category.id, rels, true);
    toast(`已删除 ${rels.length} 个素材`, 'ok');
    await loadCategory(state.category.id, state.scope);
    await refreshUsage();
  });

  $('removeBtn').addEventListener('click', async () => {
    if (!state.active) return;
    if (!confirm(`删除 ${state.active.name}？产物也会一起删除。`)) return;
    await api.remove(state.category.id, [state.active.rel], true);
    toast('已删除', 'ok');
    await loadCategory(state.category.id, state.scope);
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
    await loadCategory(state.category.id, state.scope);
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
    await loadCategory(state.category.id, state.scope);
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

  $('openRaw').addEventListener('click', () => api.openPath(scopeDir(state.dirs.raw)));
  $('openOut').addEventListener('click', () => api.openPath(scopeDir(state.dirs.out)));

  function scopeDir(base) {
    return `${base}/${state.category.id}${state.scope ? `/${state.scope}` : ''}`;
  }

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
    $('dropTarget').textContent = `.assets/${state.category?.id || ''}${state.scope ? `/${state.scope}` : ''}`;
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
    await loadTree();
    await loadCategory(state.categories[0].id);
  } catch (err) {
    toast(`启动失败：${err.message}`, 'error');
    console.error(err);
  }
})();
