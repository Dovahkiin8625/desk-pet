import { bindSurface } from '/src/renderer/ui/pluginPage.js';
import { hydrateIcons } from '/src/renderer/ui/icons.js';
import { resetDraft, diffDraft } from '../lib/drafts.js';
import { sortEventsDesc } from '../lib/events.js';
import {
  llmBase,
  ttsBase,
  toNumber,
  effectiveVoiceId,
  decodeAudioBytes,
  llmResultView,
  ttsResultView,
  errorText,
} from '../lib/page.js';

/**
 * 调试控制台的页面。
 *
 * 页面这一侧只做两件事：把快照画出来、把用户的动作发回主进程。
 * 参数是**草稿**：草稿只跟着调试请求走，桌宠的生效设置不动。
 */

const surface = bindSurface();
let snapshot = null;

const shellEl = document.getElementById('shell');
const hintEl = document.getElementById('panel-hint');
const openWindowBtn = document.getElementById('open-window');
const overviewEl = document.getElementById('overview');

/** 当前生效值（底稿）。 */
const bases = { llm: null, tts: null };
/** 上一次试听：参数与音频地址。 */
let lastPreview = null;

/** 造一个元素。 */
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = String(text);
  return node;
}

/** 取元素。 */
function $(id) {
  return document.getElementById(id);
}

/** 切到某个分区。 */
function nav(sectionId) {
  const id = String(sectionId || 'overview');
  for (const btn of document.querySelectorAll('#nav .nav-item')) {
    btn.classList.toggle('active', btn.dataset.nav === id);
  }
  for (const section of document.querySelectorAll('#main .section')) {
    section.hidden = section.id !== `sec-${id}`;
  }
}

/** 状态条。 */
function renderStatusBar(snap) {
  const debug = document.getElementById('status-debug');
  const llmKey = document.getElementById('status-llm-key');
  const ttsKey = document.getElementById('status-tts-key');
  const model = document.getElementById('status-model');
  const voice = document.getElementById('status-voice');
  if (debug) debug.textContent = snap.debugMode ? '调试模式 开' : '调试模式 关';
  if (llmKey) llmKey.textContent = `LLM Key: ${snap.keys?.llm?.mask || '未配置'}`;
  if (ttsKey) ttsKey.textContent = `TTS Key: ${snap.keys?.tts?.mask || '未配置'}`;
  if (model) model.textContent = `模型 ${snap.llm?.model || '未配置'}`;
  const label =
    snap.voices?.find((v) => v.id === snap.tts?.voiceId)?.label || snap.tts?.voiceId || '';
  if (voice) voice.textContent = `音色 ${label}`;
}

/** 一张卡片。 */
function card(title, value) {
  const box = el('div', 'ov-card');
  box.appendChild(el('div', 'ov-title', title));
  box.appendChild(el('div', 'ov-value', value));
  return box;
}

/** 一行「名字 — 值」。 */
function line(name, value) {
  const row = el('div', 'ov-line');
  row.appendChild(el('span', null, name));
  row.appendChild(el('span', null, value));
  return row;
}

/** 一行差异。 */
function diffRow(text) {
  return el('div', 'ov-line', text);
}
/** 总览。 */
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

  const ttsCard = el('div', 'ov-card');
  ttsCard.appendChild(el('div', 'ov-title', '语音（当前生效）'));
  ttsCard.appendChild(line('音色', snap.tts?.voiceId || '未配置'));
  ttsCard.appendChild(line('模型', snap.tts?.model || '未配置'));
  ttsCard.appendChild(line('语速', String(snap.tts?.speed ?? '—')));
  ttsCard.appendChild(line('音量', String(snap.tts?.vol ?? '—')));
  ttsCard.appendChild(line('音高', String(snap.tts?.pitch ?? '—')));
  ttsCard.appendChild(line('Key', snap.keys?.tts?.mask || '未配置'));
  overviewEl.appendChild(ttsCard);

  const agentCard = el('div', 'ov-card');
  agentCard.appendChild(el('div', 'ov-title', 'Agent'));
  agentCard.appendChild(line('派单模式', snap.agent?.dispatch || '—'));
  agentCard.appendChild(line('审批档位', snap.agent?.approvalPolicy || '—'));
  overviewEl.appendChild(agentCard);

  // 宿主接口缺了就明说，别让界面看着像坏了。
  const missing = Object.entries(snap.capabilities || {})
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (missing.length) {
    const cardEl = el('div', 'ov-card');
    cardEl.appendChild(el('div', 'ov-title', '未就绪'));
    cardEl.appendChild(el('div', 'ov-value not-ready', missing.join('、')));
    overviewEl.appendChild(cardEl);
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
    await refresh();
  });
  actions.appendChild(clearBtn);
  overviewEl.appendChild(actions);
}

/* ---------- LLM 域 ---------- */

/** 读 LLM 表单。 */
function llmDraft() {
  const base = bases.llm || llmBase(snapshot);
  return {
    model: ($('llm-model')?.value || '').trim(),
    baseUrl: ($('llm-baseurl')?.value || '').trim(),
    temperature: toNumber($('llm-temperature')?.value, base.temperature),
    maxTokens: toNumber($('llm-maxtokens')?.value, base.maxTokens),
    system: $('llm-system')?.value || '',
    prompt: $('llm-prompt')?.value || '',
  };
}

/** 把底稿填进 LLM 表单。 */
function fillLlmForm(base) {
  if (!base) return;
  if ($('llm-model')) $('llm-model').value = base.model;
  if ($('llm-baseurl')) $('llm-baseurl').value = base.baseUrl;
  if ($('llm-temperature')) $('llm-temperature').value = String(base.temperature);
  if ($('llm-maxtokens')) $('llm-maxtokens').value = String(base.maxTokens);
  if ($('llm-system')) $('llm-system').value = base.system || '';
  if ($('llm-prompt')) $('llm-prompt').value = base.prompt || '';
}

/** LLM 草稿相对底稿改了没有。 */
function llmDirty() {
  if (!bases.llm) return false;
  return diffDraft(bases.llm, llmDraft()).length > 0;
}

/** 画一次试跑结果。 */
function renderLlmResult(view) {
  const box = $('llm-result');
  if (!box) return;
  box.replaceChildren();
  if (!view) {
    box.appendChild(el('div', 'not-ready', '还没试过'));
    return;
  }
  if (!view.ok) {
    const err = view.error || {};
    box.appendChild(el('div', 'err-title', err.message || '失败'));
    if (err.code) box.appendChild(line('code', err.code));
    if (err.status) box.appendChild(line('status', String(err.status)));
    if (err.body) {
      box.appendChild(el('div', 'ov-title', 'body'));
      box.appendChild(el('pre', 'json', err.body));
    }
    return;
  }
  box.appendChild(line('耗时', `${view.durationMs} ms`));
  if (view.model) box.appendChild(line('模型', view.model));
  box.appendChild(el('div', 'ov-title', 'request'));
  box.appendChild(el('pre', 'json', JSON.stringify(view.request, null, 2)));
  box.appendChild(el('div', 'ov-title', 'response'));
  box.appendChild(el('pre', 'json', JSON.stringify(view.response, null, 2)));
}

/** 画真实对话记录。 */
function renderLlmHistory(snap) {
  const box = $('llm-history');
  if (!box) return;
  box.replaceChildren();
  const items = sortEventsDesc(
    (snap?.events?.items || []).filter((item) => String(item?.type || '').startsWith('llm.call'))
  );
  if (!items.length) {
    box.appendChild(el('div', 'not-ready', '还没有 LLM 调用'));
    return;
  }
  for (const item of items.slice(0, 50)) {
    const btn = el(
      'button',
      'dp-button ev-btn',
      `${item.ok === false ? '失败' : '成功'} ${item.durationMs ?? '?'}ms · ${new Date(item.ts || Date.now()).toLocaleTimeString()}`
    );
    btn.addEventListener('click', () => {
      renderLlmResult(
        llmResultView({
          ok: item.ok !== false,
          durationMs: item.durationMs,
          request: item.request,
          response: item.response,
          error: item.error,
        })
      );
    });
    box.appendChild(btn);
  }
}

/* ---------- 语音域 ---------- */

/** 读语音表单。 */
function ttsDraft() {
  const base = bases.tts || ttsBase(snapshot);
  const select = $('tts-voice');
  return {
    text: $('tts-text')?.value || '',
    voiceId: select?.value || base.voiceId,
    voiceCustom: $('tts-voice-custom')?.value || '',
    speed: toNumber($('tts-speed')?.value, base.speed),
    vol: toNumber($('tts-vol')?.value, base.vol),
    pitch: toNumber($('tts-pitch')?.value, base.pitch),
    model: base.model,
  };
}

/** 把底稿填进语音表单。 */
function fillTtsForm(base, voices) {
  if (!base) return;
  const select = $('tts-voice');
  if (select) {
    select.replaceChildren();
    for (const voice of voices || []) {
      const option = el('option', null, voice.label);
      option.value = voice.id;
      select.appendChild(option);
    }
    if (base.voiceId && !(voices || []).some((v) => v.id === base.voiceId)) {
      const option = el('option', null, base.voiceId);
      option.value = base.voiceId;
      select.appendChild(option);
    }
    select.value = base.voiceId || '';
  }
  if ($('tts-text')) $('tts-text').value = base.text || '';
  if ($('tts-speed')) $('tts-speed').value = String(base.speed);
  if ($('tts-vol')) $('tts-vol').value = String(base.vol);
  if ($('tts-pitch')) $('tts-pitch').value = String(base.pitch);
  if ($('tts-model')) $('tts-model').textContent = base.model || '—';
}

/** 语音草稿相对底稿改了没有。 */
function ttsDirty() {
  if (!bases.tts) return false;
  const draft = ttsDraft();
  return (
    diffDraft(bases.tts, { voiceId: effectiveVoiceId(draft), speed: draft.speed, vol: draft.vol, pitch: draft.pitch })
      .length > 0
  );
}

/** 把音频字节变成能播的地址。 */
function audioUrl(base64, mime) {
  const bytes = decodeAudioBytes(base64);
  if (!bytes.length) return '';
  const blob = new Blob([bytes], { type: mime || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

/** 画试听信息。 */
function renderTtsMeta(view) {
  const box = $('tts-meta');
  if (!box) return;
  box.replaceChildren();
  if (!view) {
    box.appendChild(el('div', 'not-ready', '还没试听'));
    return;
  }
  if (!view.ok) {
    box.appendChild(el('div', 'err-title', view.error?.message || '失败'));
    return;
  }
  box.appendChild(line('音频时长', `${view.durationMs} ms`));
  box.appendChild(line('合成耗时', `${view.elapsedMs} ms`));
  if (view.host) box.appendChild(line('合成通道', view.host));
  if (view.traceId) box.appendChild(line('traceId', view.traceId));
}

/** 画 A/B 对比。 */
function renderTtsCompare() {
  const box = $('tts-compare');
  if (!box) return;
  box.replaceChildren();
  const current = ttsDraft();
  const now = el('div', 'ab-item');
  now.appendChild(el('div', 'ov-title', '当前草稿'));
  now.appendChild(line('音色', effectiveVoiceId(current) || '—'));
  now.appendChild(line('语速', String(current.speed)));
  now.appendChild(line('音量', String(current.vol)));
  now.appendChild(line('音高', String(current.pitch)));
  box.appendChild(now);

  const prev = el('div', 'ab-item');
  if (lastPreview) {
    prev.appendChild(el('div', 'ov-title', '上一次试听'));
    prev.appendChild(line('音色', lastPreview.voiceId || '—'));
    prev.appendChild(line('语速', String(lastPreview.speed)));
    prev.appendChild(line('音量', String(lastPreview.vol)));
    prev.appendChild(line('音高', String(lastPreview.pitch)));
    const audio = el('audio', null, null);
    audio.controls = true;
    audio.src = lastPreview.url;
    prev.appendChild(audio);
  } else {
    prev.appendChild(el('div', 'ov-title', '上一次试听'));
    prev.appendChild(el('div', 'not-ready', '还没有'));
  }
  box.appendChild(prev);
}

/* ---------- 画一份快照 ---------- */

function render(snap) {
  snapshot = snap;
  renderStatusBar(snap || {});
  renderOverview(snap || {});

  if (snap?.ok) {
    const llm = llmBase(snap);
    const tts = ttsBase(snap);
    const keepLlm = llmDirty();
    const keepTts = ttsDirty();
    bases.llm = llm;
    bases.tts = tts;
    if (!keepLlm) fillLlmForm(llm);
    if (!keepTts) fillTtsForm(tts, snap.voices);
    renderLlmHistory(snap);
    renderTtsCompare();
  }
}

/** 重新拿一份快照。 */
async function refresh() {
  const snap = await surface.data();
  render(snap);
}

/* ---------- 动作 ---------- */

$('llm-run')?.addEventListener('click', async () => {
  const draft = llmDraft();
  const result = await surface.act('llm:chat', {
    prompt: draft.prompt,
    system: draft.system,
    model: draft.model,
    baseUrl: draft.baseUrl,
    temperature: draft.temperature,
    maxTokens: draft.maxTokens,
  });
  renderLlmResult(llmResultView(result));
});

$('llm-use-current')?.addEventListener('click', () => {
  if ($('llm-model') && bases.llm) $('llm-model').value = bases.llm.model;
});

$('llm-reset')?.addEventListener('click', () => {
  if (!bases.llm) return;
  fillLlmForm(resetDraft(bases.llm));
  $('llm-diff').hidden = true;
  $('llm-save-confirm').hidden = true;
});

$('llm-save')?.addEventListener('click', () => {
  const draft = llmDraft();
  const saveDraft = {
    model: draft.model,
    baseUrl: draft.baseUrl,
    temperature: draft.temperature,
    maxTokens: draft.maxTokens,
  };
  const diff = diffDraft(bases.llm || {}, saveDraft);
  const box = $('llm-diff');
  box.replaceChildren();
  box.hidden = false;
  if (!diff.length) {
    box.appendChild(el('div', 'not-ready', '和当前生效值一样'));
  } else {
    for (const item of diff) {
      box.appendChild(diffRow(`${item.label}：${item.from || '空'} → ${item.to || '空'}`));
    }
  }
  $('llm-save-confirm').hidden = diff.length === 0;
  $('llm-save-confirm').onclick = async () => {
    const result = await surface.act('llm:save', saveDraft);
    if (result?.ok) {
      bases.llm = { ...(bases.llm || {}), ...saveDraft };
      fillLlmForm(bases.llm);
      box.replaceChildren();
      box.appendChild(el('div', 'not-ready', '已写入桌宠设置'));
    } else {
      box.appendChild(el('div', 'err-title', errorText(result?.error) || '写入失败'));
    }
    $('llm-save-confirm').hidden = result?.ok === true;
    await refresh();
  };
});

$('tts-preview')?.addEventListener('click', async () => {
  const draft = ttsDraft();
  const result = await surface.act('tts:preview', {
    text: draft.text,
    voiceId: effectiveVoiceId(draft),
    speed: draft.speed,
    vol: draft.vol,
    pitch: draft.pitch,
    model: draft.model,
  });
  const view = ttsResultView(result);
  renderTtsMeta(view);
  const audio = $('tts-audio');
  if (audio) {
    if (lastPreview?.url) URL.revokeObjectURL(lastPreview.url);
    if (view.ok && view.audioBase64) {
      const url = audioUrl(view.audioBase64, view.mime);
      audio.src = url;
      lastPreview = { url, ...draft, voiceId: effectiveVoiceId(draft) };
    } else {
      audio.removeAttribute('src');
      lastPreview = null;
    }
  }
  renderTtsCompare();
});

$('tts-say')?.addEventListener('click', async () => {
  const draft = ttsDraft();
  await surface.act('tts:say', { text: draft.text });
});

$('tts-reset')?.addEventListener('click', () => {
  if (!bases.tts) return;
  fillTtsForm(resetDraft(bases.tts), snapshot?.voices);
  if ($('tts-voice-custom')) $('tts-voice-custom').value = '';
  $('tts-diff').hidden = true;
  $('tts-save-confirm').hidden = true;
});

$('tts-save')?.addEventListener('click', () => {
  const draft = ttsDraft();
  const saveDraft = {
    voiceId: effectiveVoiceId(draft),
    speed: draft.speed,
    vol: draft.vol,
    pitch: draft.pitch,
  };
  const diff = diffDraft(bases.tts || {}, saveDraft);
  const box = $('tts-diff');
  box.replaceChildren();
  box.hidden = false;
  if (!diff.length) {
    box.appendChild(el('div', 'not-ready', '和当前生效值一样'));
  } else {
    for (const item of diff) {
      box.appendChild(diffRow(`${item.label}：${item.from || '空'} → ${item.to || '空'}`));
    }
  }
  $('tts-save-confirm').hidden = diff.length === 0;
  $('tts-save-confirm').onclick = async () => {
    const result = await surface.act('tts:save', saveDraft);
    if (result?.ok) {
      bases.tts = { ...(bases.tts || {}), ...saveDraft };
      fillTtsForm(bases.tts, snapshot?.voices);
      box.replaceChildren();
      box.appendChild(el('div', 'not-ready', '已写入桌宠设置'));
    } else {
      box.appendChild(el('div', 'err-title', errorText(result?.error) || '写入失败'));
    }
    $('tts-save-confirm').hidden = result?.ok === true;
    await refresh();
  };
});

for (const btn of document.querySelectorAll('#nav .nav-item')) {
  btn.addEventListener('click', () => nav(btn.dataset.nav));
}

if (surface.inPanel) {
  hintEl.hidden = false;
  shellEl.hidden = true;
  openWindowBtn?.addEventListener('click', async () => {
    await surface.act('plugin:openWindow', { id: 'debug-console', mode: 'window' });
  });
} else {
  shellEl.hidden = false;
  nav('overview');
  void refresh();
}

surface.onData((payload) => {
  if (!payload) return;
  if (payload.kind === 'event' || payload.kind === 'agent') return;
  if (payload.capabilities || payload.tools) render(payload);
});

hydrateIcons();
window.__debugConsole = { nav, refresh, get snapshot() { return snapshot; } };
