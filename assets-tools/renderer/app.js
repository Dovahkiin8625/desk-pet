// 模型管理工具的界面。
//
// 三个页签：服装候选图、动作管理、服装管理。
// 所有改动都写回工程里的文件，原始产物留在 .assets 下。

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
  clip: null,
  outfitClip: null,
  outfit: null,
  category: '',
  tab: { candidate: 'records', clip: 'prompt' },
};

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
 * 语言开关。
 *
 * kind 是 'edit'（改哪一份）或 'gen'（生成用哪一份）。
 */
function langToggle(kind) {
  const wrap = el('span', { class: 'lang-toggle' });
  for (const code of ['zh', 'en']) {
    wrap.append(
      button(code === 'zh' ? '中' : 'EN', () => {
        langs[kind] = code;
        localStorage.setItem(`miya.tools.${kind}Lang`, code);
        renderAll();
        refreshHeaderToggles();
      }, langs[kind] === code ? 'is-on' : ''),
    );
  }
  return wrap;
}

/** 页头上的生成语言开关：页头是静态的，得单独刷。 */
function refreshHeaderToggles() {
  $('cand-gen-lang').replaceChildren(langToggle('gen'));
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
  return el('button', { class: cls, text, onclick });
}

/** 小图标按钮。 */
function iconButton(text, title, onclick, cls = '') {
  return el('button', { class: `icon-btn ${cls}`, text, title, onclick });
}

function empty(text) {
  return el('div', { class: 'empty', text });
}

function log(text, kind = '') {
  const line = el('div', { class: kind, text });
  $('status-log').append(line);
  $('status-log').scrollTop = $('status-log').scrollHeight;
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
  panel.append(el('div', { class: 'modal-head' }, [el('h3', { text: title }), iconButton('✕', '关闭', close)]));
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
 * 提交回调返回 false 就留在原地不关。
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
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('确定', async () => {
          let keep = false;
          try {
            keep = (await onSubmit(draft)) === false;
          } catch (err) {
            log(`没保存成：${err.message}`, 'err');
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
  const hole = kind === 'candidate' ? '{clothes}' : '{action} {sound} {character} {duration}';
  openModal('提示词模板', (body, close) => {
    body.append(field(`中文（${hole} 是填空）`, textarea(draft.zh, (v) => { draft.zh = v; }, 10)));
    body.append(field(`English（${hole} 是填空）`, textarea(draft.en, (v) => { draft.en = v; }, 10)));
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('保存', async () => {
          S = await window.tool.saveTemplate(kind, draft);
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

/** 预览图地址：工程内的相对路径。 */
function preview(rel) {
  return `${S.previewBase}${rel}`;
}

/** 这套服装有没有这个动作的预览图。 */
function hasGif(outfitId, clipId) {
  return S.assets?.[outfitId]?.[clipId]?.gif != null;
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
  if (!list.length) {
    box.append(empty('还没有候选服装'));
    renderCandidateDetail();
    return;
  }
  const grid = el('div', { class: 'cards' });
  for (const cand of list) {
    const records = candRecords[cand.id] || [];
    const src = records.length ? preview(records[0].rel) : candidateBase(cand);
    const card = el('button', { class: `card${sel.candidate === cand.id ? ' is-sel' : ''}` }, [
      src ? el('img', { class: 'thumb', src }) : el('div', { class: 'thumb' }),
      el('div', { class: 'name', text: cand.name }),
      el('div', { class: 'sub', text: `${records.length ? '' : '底图 · '}${cand.style || '—'} · ${cand.id}` }),
    ]);
    card.addEventListener('click', () => {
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
  panelTabs(
    box,
    [
      { id: 'records', label: '生成记录', render: (node) => renderCandidateRecords(node, cand) },
      { id: 'prompt', label: '提示词', render: (node) => renderCandidatePrompt(node, cand) },
    ],
    sel.tab.candidate,
    (id) => { sel.tab.candidate = id; },
  );
}

/** 生成记录：每次出图都留着当时的提示词与参数。 */
function renderCandidateRecords(box, cand) {
  const records = candRecords[cand.id] || [];
  if (!records.length) {
    box.append(empty('还没生成过'));
    return;
  }
  for (const rec of records) {
    const img = el('img', { class: 'thumb big', src: preview(rec.rel) });
    img.addEventListener('click', () => lightbox(preview(rec.rel)));
    const acts = el('div', { class: 'card-acts' }, [
      iconButton('⤢', '查看原图', () => lightbox(preview(rec.rel))),
      iconButton('＋', '以此图新建服装', () => {
        formModal(
          '以此图新建服装',
          [
            { key: 'outfitId', label: '服装 id（目录名）', value: cand.id },
            { key: 'name', label: '服装显示名', value: cand.name },
            { key: 'unlockLevel', label: '解锁等级', type: 'number', value: 1 },
            { key: 'style', label: '风格', value: cand.style },
            { key: 'clothes', label: '穿什么', type: 'textarea', value: pick(cand.clothes, langs.edit), rows: 3 },
          ],
          async (d) => {
            if (!d.outfitId) return false;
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
      iconButton('✕', '删除这条记录', async () => {
        S = await window.tool.deleteCandidateRecord({ id: cand.id, name: rec.name });
        candRecords = await window.tool.candidateRecords();
        log(`已删除记录 ${rec.name}`, 'ok');
        renderCandidates();
      }, 'danger'),
    ]);
    const info = el('div', { class: 'record-info' }, [
      el('div', { class: 'meta', text: `${rec.name} · seed ${rec.meta?.seed ?? '—'}` }),
      el('div', { class: 'meta', text: `步数 ${rec.meta?.params?.steps ?? '—'}` }),
      acts,
      el('details', {}, [
        el('summary', { text: '当时的提示词' }),
        el('pre', { class: 'prompt', text: rec.meta?.prompt || '（没有记录）' }),
      ]),
    ]);
    box.append(el('div', { class: 'record' }, [img, info]));
  }
}

/** 提示词：这一条候选的描述，改完就能出图。 */
async function renderCandidatePrompt(box, cand) {
  const draft = { ...cand };
  const save = async () => {
    S = await window.tool.updateCandidate(cand.id, {
      name: draft.name,
      style: draft.style,
      source: draft.source,
      clothes: draft.clothes,
    });
    log(`已保存候选 ${cand.id}`, 'ok');
    renderCandidates();
  };

  box.append(
    field('名称', input(draft.name, (v) => { draft.name = v; save(); })),
    field('风格', input(draft.style, (v) => { draft.style = v; save(); })),
    field(
      '底图（服装 id，决定人物年龄感）',
      select(
        S.model.outfits.map((o) => ({ value: o.id, label: o.name })),
        draft.source,
        (v) => { draft.source = v; save(); },
      ),
    ),
    langField('服装描述（喂给改图模型）', 'edit', textarea(pick(draft.clothes, langs.edit), (v) => {
      draft.clothes = put(draft.clothes, langs.edit, v);
      save();
    }, 6)),
    langField('负面提示词（这张底图通用）', 'edit', textarea(
      pick(S.candidates.negatives?.[draft.source], langs.edit),
      async (v) => {
        S = await window.tool.updateNegatives({
          source: draft.source,
          text: put(S.candidates.negatives?.[draft.source], langs.edit, v),
        });
        log(`已保存 ${draft.source} 的负面提示词`, 'ok');
      },
      3,
    )),
  );

  box.append(
    el('div', { class: 'row-actions' }, [
      button('查看完整提示词', async () => {
        const text = await window.tool.candidatePrompt(draft, langs.gen);
        openModal('完整提示词', (body, close) => {
          body.append(field('改图模型收到的那一整段', readOnly(text)));
          body.append(el('div', { class: 'row-actions' }, [button('关闭', close)]));
        });
      }),
      el('span', { class: 'meta', text: '生成语言' }),
      langToggle('gen'),
      button('生成这张候选图', async () => {
        await window.tool.generateCandidates([cand.id], langs.gen);
      }, 'primary'),
      button('删除候选', async () => {
        S = await window.tool.removeCandidate(cand.id);
        sel.candidate = null;
        log(`已删除候选 ${cand.id}`, 'ok');
        renderAll();
      }, 'danger'),
    ]),
  );

  const sect = el('div', { class: 'sect' }, [el('h3', { text: '提示词版本' })]);
  box.append(sect);
  const versions = await window.tool.candidateVersions(cand.id);
  if (!versions.length) {
    sect.append(el('span', { class: 'hint', text: '还没有存过版本' }));
    return;
  }
  for (const version of versions.slice(0, 30)) {
    sect.append(
      el('div', { class: 'record-head' }, [
        el('span', { class: 'meta', text: version.id, style: 'flex:1' }),
        button('查看', () => showCandidateVersion(cand, version)),
        button('恢复', async () => {
          S = await window.tool.restoreCandidateVersion({ id: cand.id, versionId: version.id });
          log(`已恢复候选 ${cand.id} 的版本 ${version.id}`, 'ok');
          renderCandidates();
        }),
        iconButton('✕', '删除这一版', async () => {
          if (!window.confirm(`删掉版本 ${version.id}？删了就找不回来了。`)) return;
          S = await window.tool.deleteCandidateVersion({ id: cand.id, versionId: version.id });
          log(`已删除版本 ${version.id}`, 'ok');
          renderCandidates();
        }, 'danger'),
      ]),
    );
  }
}

/** 看某一版候选提示词：字段与全文都能看，也能把这一版恢复回去。 */
function showCandidateVersion(cand, version) {
  openModal(`提示词版本 ${version.id}`, (body, close) => {
    const data = version.data || {};
    const row = data.candidate || {};
    body.append(
      field('名称', el('div', { class: 'meta', text: row.name || '—' })),
      field('风格', el('div', { class: 'meta', text: row.style || '—' })),
      field('底图', el('div', { class: 'meta', text: row.source || '—' })),
      field('服装描述', el('div', { class: 'meta', text: pick(row.clothes, langs.edit) || '—' })),
      field('完整提示词（中文）', readOnly(pick(data.prompt, 'zh'))),
      field('完整提示词（English）', readOnly(pick(data.prompt, 'en'))),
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
      iconButton('✕', '删除类目', async () => {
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
        base && hasGif(base.id, clip.id)
          ? el('img', { class: 'thumb', src: gifUrl(base, clip.id) })
          : el('div', { class: 'thumb' }),
        el('div', { class: 'name', text: clip.label }),
        el('div', { class: 'sub', text: `${action ? '' : '缺提示词 · '}${clip.id}` }),
      ]);
      card.addEventListener('click', () => {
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
    await renderPromptVersions(box);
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

/** 动作提示词：全局一份，所有服装共用。 */
async function renderClipPrompt(box, clip) {
  const action = { ...(S.prompts.actions[clip.id] || { action: '', sound: '' }) };
  box.append(
    field('名称', input(clip.label, async (v) => {
      S = await window.tool.updateClip(clip.id, { label: v });
      log(`已改名称 ${clip.id}`, 'ok');
      renderClips();
    })),
    field('类目（改一处，所有服装一起变）', select(
      S.categories.map((c) => ({ value: c.name, label: `${c.name}（${c.count}）` })),
      clip.category,
      async (v) => {
        S = await window.tool.setClipCategory(clip.id, v);
        log(`已改类目 ${clip.id} → ${v}`, 'ok');
        renderAll();
      },
    )),
    langField('动作提示词', 'edit', textarea(pick(action.action, langs.edit), (v) => {
      action.action = put(action.action, langs.edit, v);
    }, 8)),
    langField('声音提示词', 'edit', textarea(pick(action.sound, langs.edit), (v) => {
      action.sound = put(action.sound, langs.edit, v);
    }, 3)),
  );
  box.append(
    el('div', { class: 'row-actions' }, [
      button('保存提示词', async () => {
        S = await window.tool.saveAction(clip.id, action.action, action.sound);
        log(`已保存提示词 ${clip.id}`, 'ok');
        renderClips();
      }, 'primary'),
      button('查看完整提示词', async () => {
        const outfit = outfitById('default') || S.model.outfits[0];
        const built = await window.tool.clipPrompt({ outfitId: outfit.id, clipId: clip.id, lang: langs.gen });
        openModal('完整提示词', (body, close) => {
          body.append(field('这条动作片收到的那一整段', readOnly(built.prompt)));
          body.append(el('div', { class: 'row-actions' }, [button('关闭', close)]));
        });
      }),
      button('删除动作', async () => {
        S = await window.tool.removeClip(clip.id);
        sel.clip = null;
        log(`已删除动作 ${clip.id}`, 'ok');
        renderAll();
      }, 'danger'),
    ]),
  );

  await renderPromptVersions(box);
}

/** 提示词库的版本历史：查看、恢复、删除。 */
async function renderPromptVersions(box) {
  const sect = el('div', { class: 'sect' }, [el('h3', { text: '提示词版本' })]);
  box.append(sect);
  const versions = await window.tool.promptVersions();
  if (!versions.length) {
    sect.append(el('span', { class: 'hint', text: '还没有存过版本' }));
    return;
  }
  for (const version of versions.slice(0, 20)) {
    sect.append(
      el('div', { class: 'record-head' }, [
        el('span', { class: 'meta', text: version.id, style: 'flex:1' }),
        button('查看', () => showPromptVersion(version)),
        button('恢复', async () => {
          S = await window.tool.restorePromptVersion(version.id);
          log(`已恢复提示词版本 ${version.id}`, 'ok');
          renderAll();
        }),
        iconButton('✕', '删除这一版', async () => {
          if (!window.confirm(`删掉提示词版本 ${version.id}？删了就找不回来了。`)) return;
          S = await window.tool.deletePromptVersion(version.id);
          log(`已删除提示词版本 ${version.id}`, 'ok');
          renderAll();
        }, 'danger'),
      ]),
    );
  }
}

/** 看某一版提示词库：整份内容都在里面。 */
async function showPromptVersion(version) {
  const data = await window.tool.viewPromptVersion(version.id);
  openModal(`提示词版本 ${version.id}`, (body, close) => {
    body.append(
      field('动作条数', el('div', { class: 'meta', text: `${Object.keys(data.actions || {}).length} 条` })),
      field('角色描述', el('div', { class: 'meta', text: pick(data.character, 'zh') || '—' })),
      field('完整内容', readOnly(JSON.stringify(data, null, 2))),
    );
    body.append(el('div', { class: 'row-actions' }, [button('关闭', close)]));
  });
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
      iconButton('✕', '删除这条记录', async () => {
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
  $('outfit-scope').textContent = sel.outfit
    ? `${S.model.clips.length} 个动作`
    : '';

  const box = $('outfit-list');
  box.replaceChildren();
  const outfit = outfitById(sel.outfit);
  if (!outfit) {
    box.append(empty('还没有服装'));
    renderOutfitDetail();
    return;
  }

  const chips = el('div', { class: 'chips' });
  const all = el('span', { class: `chip${sel.category ? '' : ' is-active'}`, text: '全部' });
  all.addEventListener('click', () => {
    sel.category = '';
    renderOutfits();
  });
  chips.append(all);
  for (const cat of S.categories) {
    const chip = el('span', { class: `chip${sel.category === cat.name ? ' is-active' : ''}`, text: cat.name });
    chip.addEventListener('click', () => {
      sel.category = cat.name;
      renderOutfits();
    });
    chips.append(chip);
  }
  box.append(chips);

  for (const cat of S.categories) {
    if (sel.category && sel.category !== cat.name) continue;
    const clips = S.model.clips.filter((c) => c.category === cat.name);
    if (!clips.length) continue;
    box.append(el('div', { class: 'group', text: cat.name }));
    const grid = el('div', { class: 'cards' });
    for (const clip of clips) {
      const card = el('button', { class: `card${sel.outfitClip === clip.id ? ' is-sel' : ''}` }, [
        hasGif(outfit.id, clip.id)
          ? el('img', { class: 'thumb', src: gifUrl(outfit, clip.id) })
          : el('div', { class: 'thumb' }),
        el('div', { class: 'name', text: clip.label }),
        el('div', { class: 'sub', text: clip.id }),
      ]);
      card.addEventListener('click', () => {
        sel.outfitClip = clip.id;
        renderOutfits();
      });
      grid.append(card);
    }
    box.append(grid);
  }
  renderOutfitDetail();
}

function renderOutfitDetail() {
  const box = $('outfit-detail');
  box.replaceChildren();
  const outfit = outfitById(sel.outfit);
  if (!outfit) {
    box.append(empty('选一套服装'));
    return;
  }
  renderOutfitAction(box, outfit);
}

/** 这套服装下某个动作的提示词与原片。 */
async function renderOutfitAction(box, outfit) {
  const clip = S.model.clips.find((c) => c.id === sel.outfitClip);
  if (!clip) {
    box.append(empty('选一个动作'));
    return;
  }
  const records = await window.tool.clipRecords({ outfitId: outfit.id, clipId: clip.id });
  const built = await window.tool.clipPrompt({ outfitId: outfit.id, clipId: clip.id, lang: langs.gen });
  const draft = { prompt: built.prompt };

  box.append(langField('完整提示词（改了就是按这份生成）', 'gen', textarea(draft.prompt, (v) => { draft.prompt = v; }, 14)));

  box.append(
    el('div', { class: 'row-actions' }, [
      button('重新生成这一条', async () => {
        await window.tool.generateClipOne({
          outfitId: outfit.id,
          clipId: clip.id,
          prompt: draft.prompt,
          lang: langs.gen,
        });
      }, 'primary'),
      button('应用到工程', async () => {
        const result = await window.tool.applyClipOne({ outfitId: outfit.id, clipId: clip.id });
        S = result.state;
        log(`已应用 ${outfit.name} · ${clip.label}`, 'ok');
        renderAll();
      }),
    ]),
  );

  const sect = el('div', { class: 'sect' }, [el('h3', { text: '生成过的原片' })]);
  box.append(sect);
  if (!records.length) {
    sect.append(el('span', { class: 'hint', text: '还没有原片' }));
    return;
  }
  for (const rec of records) {
    const head = el('div', { class: 'record-head' }, [
      el('span', { class: 'meta', text: rec.name }),
      iconButton('✕', '删除这条记录', async () => {
        S = await window.tool.deleteClipRecord({ outfitId: outfit.id, clipId: clip.id, name: rec.name });
        log(`已删除记录 ${rec.name}`, 'ok');
        renderOutfitDetail();
      }, 'danger'),
    ]);
    sect.append(
      el('div', { class: 'record' }, [
        el('div', { class: 'record-info' }, [
          head,
          el('video', { src: preview(rec.rel), controls: 'controls', loop: 'loop' }),
          el('details', {}, [
            el('summary', { text: '当时的提示词与参数' }),
            el('pre', { class: 'prompt', text: rec.meta?.prompt || '（没有记录）' }),
          ]),
        ]),
      ]),
    );
  }
}

/** 服装基本信息：清单里的那一条，改在弹窗里。 */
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
    body.append(
      el('div', { class: 'row-actions' }, [
        button('删除服装', async () => {
          if (!window.confirm(`删掉服装「${outfit.name}」？它目录里的素材也会一起删掉。`)) return;
          S = await window.tool.removeOutfit(outfit.id);
          sel.outfit = null;
          log(`已删除服装 ${outfit.id}`, 'ok');
          close();
          renderAll();
        }, 'danger'),
        button('取消', close),
        button('保存', async () => {
          S = await window.tool.upsertOutfit(draft);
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
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('保存', async () => {
          S.model.viewport = vp;
          S.model.fit = fit;
          S = await window.tool.saveModel(S.model);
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
    body.append(
      el('div', { class: 'row-actions' }, [
        button('取消', close),
        button('新建', async () => {
          if (!/^[a-z0-9_]+$/.test(draft.id)) {
            log('服装 id 只能用小写字母、数字、下划线', 'err');
            return;
          }
          const source =
            draft.source === 'file'
              ? { type: 'file' }
              : { type: 'candidate', candidateId: '', rel: '' };
          if (draft.source === 'candidate') {
            const pick = picks.find((p) => p.value === draft.pick);
            if (!pick) {
              log('先选一张候选图，或者改用上传图片', 'err');
              return;
            }
            source.candidateId = pick.cand.id;
            source.rel = pick.rec.rel;
          }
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
          log(`已新增服装 ${draft.id}`, 'ok');
          close();
          renderAll();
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
    async (d) => {
      if (!/^[a-z0-9_]+$/.test(d.id)) {
        log('候选 id 只能用小写字母、数字、下划线', 'err');
        return false;
      }
      if (S.candidates.candidates.some((c) => c.id === d.id)) {
        log('已经有这个候选了', 'err');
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

$('cand-gen-all').addEventListener('click', async () => {
  await window.tool.generateCandidates(S.candidates.candidates.map((c) => c.id), langs.gen);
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
    async (d) => {
      if (!/^[a-z0-9_-]+$/.test(d.id)) {
        log('动作 id 只能用小写字母、数字、下划线、连字符', 'err');
        return false;
      }
      if (S.model.clips.some((c) => c.id === d.id)) {
        log('已经有这个动作了', 'err');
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
  formModal('新增类目', [{ key: 'name', label: '类目名' }], async (d) => {
    if (!d.name) return false;
    if (S.categories.some((c) => c.name === d.name)) {
      log('已经有这个类目了', 'err');
      return false;
    }
    S = await window.tool.addCategory(d.name);
    log(`已新增类目 ${d.name}`, 'ok');
    renderAll();
  });
});

$('outfit-pick').addEventListener('change', (ev) => {
  sel.outfit = ev.target.value;
  sel.outfitClip = null;
  renderOutfits();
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

for (const node of document.querySelectorAll('.tab')) {
  node.addEventListener('click', () => {
    for (const other of document.querySelectorAll('.tab')) other.classList.toggle('is-active', other === node);
    for (const view of document.querySelectorAll('.view')) {
      view.classList.toggle('is-hidden', view.id !== `view-${node.dataset.view}`);
    }
  });
}

window.tool.onJob((event) => {
  if (event.type === 'queued') {
    log(`已排队 ${event.total} 个任务`, 'run');
    return;
  }
  const prefix = `[${event.index}/${event.total}]`;
  if (event.status === 'running') log(`${prefix} ${event.label} 出图中…`, 'run');
  else if (event.status === 'done') {
    log(`${prefix} ${event.label} 完成`, 'ok');
    refresh();
  } else log(`${prefix} ${event.label} 失败：${event.error}`, 'err');
});

refresh();
refreshHeaderToggles();
