import { bindSurface } from '/src/renderer/ui/pluginPage.js';
import { hydrateIcons } from '/src/renderer/ui/icons.js';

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

/** 造一个元素。 */
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = String(text);
  return node;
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

/** 画一份快照。 */
function render(snap) {
  snapshot = snap;
  renderStatusBar(snap || {});
  renderOverview(snap || {});
}

/** 重新拿一份快照。 */
async function refresh() {
  const snap = await surface.data();
  render(snap);
}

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
