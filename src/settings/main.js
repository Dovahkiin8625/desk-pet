import { DEFAULT_VOLUME } from '../shared/volume.js';
import { parseTapLines } from '../shared/tapVoice.js';
import { resolveVoiceId, applyVoiceChoice } from '../shared/voiceChoice.js';
import {
  DISPATCH_MODES,
  dispatchModeInfo,
  APPROVAL_POLICIES,
  approvalPolicyInfo,
  THINK_LEVELS,
  ACK_DELAY_PRESETS,
  ACK_DELAY_OFF,
  ackPrefsFromValue,
  ackValueFromPrefs,
} from '../shared/assistant.js';
import {
  TOOL_APPROVAL,
  applyBatchEnabled,
  applyBatchApproval,
  selectAllState,
} from './toolBatch.js';
import { hydrateIcons, iconSvg } from '../renderer/ui/icons.js';
import { applyFields, bindFields, patchFromFields, setPath } from './fields.js';
import { bindTheme } from '../renderer/ui/theme.js';
import { initPersonaName } from '../renderer/ui/persona.js';
import { normalizeMode } from '../shared/theme.js';

const modelSelect = document.getElementById('model');
const importModelBtn = document.getElementById('importModel');
const importReport = document.getElementById('importReport');
const deleteModelBtn = document.getElementById('deleteModel');
const scaleInput = document.getElementById('scale');
const opacityInput = document.getElementById('opacity');
const scaleVal = document.getElementById('scaleVal');
const opacityVal = document.getElementById('opacityVal');
const status = document.getElementById('status');

// 外观
const themeButton = document.getElementById('themeButton');
const themeMenu = document.getElementById('themeMenu');
const modeRadios = Array.from(document.querySelectorAll('input[name="mode"]'));
// 成长系统的开关：关掉只是暂停，不收回已有的等级与解锁。
const growthEnabledBox = document.getElementById('growthEnabled');

// 页面里的占位图标换成真的 SVG（图标只有一份，见 src/shared/icons.js）。
hydrateIcons();

// 主题：跟着主进程推来的那一套变（用户在别处换了主题，这边也换）。
bindTheme(window.pet);
// 静态文案里的「{name}」统统换成人设名（默认「Miya」）。
initPersonaName();

// 标题栏那个 ✕：关掉这一扇窗（无边框窗口没有系统标题栏）。
document.getElementById('win-close')?.addEventListener('click', () => {
  void window.pet?.closeWindow?.();
});

// 桌面助理
//
// 剪贴板、天气、过热提醒的开关**不在这里**：它们是插件的配置，
// 归各自的插件页面管（面板里搜插件名就能打开）。
// 这里既不显示它们，也**不把它们写回去**——
// 补丁里带上一个旧值，用户在插件页面改过的设置就被这里悄悄覆盖了。
const chimeBox = document.getElementById('chime');
const greetingBox = document.getElementById('greeting');
const soundBox = document.getElementById('sound');

// 语音
const ttsEnabledBox = document.getElementById('ttsEnabled');
// 音色有两个控件：下拉框选常用音色，输入框填清单以外的 id。
// 哪个生效由 shared/voiceChoice.js 的 resolveVoiceId 说了算。
const voiceSelect = document.getElementById('voiceSelect');
const voiceInput = document.getElementById('voiceId');
const voiceList = document.getElementById('voiceList');
const voiceCurrent = document.getElementById('voiceCurrent');
const speedInput = document.getElementById('speed');
const speedVal = document.getElementById('speedVal');
const volumeInput = document.getElementById('volume');
const volumeVal = document.getElementById('volumeVal');
const apiKeyInput = document.getElementById('apiKey');
const saveKeyBtn = document.getElementById('saveKey');
const clearKeyBtn = document.getElementById('clearKey');
const keyStatus = document.getElementById('keyStatus');

// 点 Miya 时说的话
const tapTalkEnabledBox = document.getElementById('tapTalkEnabled');
const tapTalkModelSoundBox = document.getElementById('tapTalkModelSound');
const tapTalkLinesInput = document.getElementById('tapTalkLines');

// 对话
const llmEnabledBox = document.getElementById('llmEnabled');
const llmDispatchSelect = document.getElementById('llmDispatch');
const llmDispatchHint = document.getElementById('llmDispatchHint');
/** 派单模式的当前值：用户不点头切「只聊天」时，下拉框要退回这里。 */
let dispatchModeValue = 'auto';
const llmBaseUrlInput = document.getElementById('llmBaseUrl');
const llmModelInput = document.getElementById('llmModel');
const llmTemperatureInput = document.getElementById('llmTemperature');
const llmTemperatureVal = document.getElementById('llmTemperatureVal');
const llmMaxTokensSelect = document.getElementById('llmMaxTokens');
const llmTokensFieldSelect = document.getElementById('llmTokensField');
const llmThinkBox = document.getElementById('llmThink');
const llmThinkLevelSelect = document.getElementById('llmThinkLevel');
const llmApiKeyInput = document.getElementById('llmApiKey');
const saveLlmKeyBtn = document.getElementById('saveLlmKey');
const clearLlmKeyBtn = document.getElementById('clearLlmKey');
const llmKeyStatus = document.getElementById('llmKeyStatus');
const llmPersonaNameInput = document.getElementById('llmPersonaName');
const llmPersonaStyleInput = document.getElementById('llmPersonaStyle');
const llmPersonaBackstoryInput = document.getElementById('llmPersonaBackstory');
const llmProactiveBox = document.getElementById('llmProactive');
const llmProactiveIntervalSelect = document.getElementById('llmProactiveInterval');
const llmAmbientBox = document.getElementById('llmAmbient');
const llmAmbientIntervalSelect = document.getElementById('llmAmbientInterval');
const llmAckDelaySelect = document.getElementById('llmAckDelay');
const llmFactsList = document.getElementById('llmFacts');
const clearFactsBtn = document.getElementById('clearFacts');

// 后台任务
const agentMaxConcurrentInput = document.getElementById('agentMaxConcurrent');
const agentMaxStepsInput = document.getElementById('agentMaxSteps');
const agentTimeoutSelect = document.getElementById('agentTimeout');
const agentWorkspaceInput = document.getElementById('agentWorkspace');
const agentPolicySelect = document.getElementById('agentPolicy');
const agentPolicyHint = document.getElementById('agentPolicyHint');

// 工具
const toolGroupSelect = document.getElementById('toolGroup');
const toolGroupsBox = document.getElementById('toolGroups');
const toolSelectAll = document.getElementById('toolSelectAll');
const toolSelectedCount = document.getElementById('toolSelectedCount');
const toolBatchEnable = document.getElementById('toolBatchEnable');
const toolBatchDisable = document.getElementById('toolBatchDisable');
const toolBatchApproval = document.getElementById('toolBatchApproval');
const toolDrawer = document.getElementById('toolDrawer');
const toolDrawerBackdrop = document.getElementById('toolDrawerBackdrop');
const toolDrawerClose = document.getElementById('toolDrawerClose');
const toolDrawerName = document.getElementById('toolDrawerName');
const toolDrawerId = document.getElementById('toolDrawerId');
const toolDrawerDesc = document.getElementById('toolDrawerDesc');
const toolDrawerParams = document.getElementById('toolDrawerParams');
const toolDrawerEnabled = document.getElementById('toolDrawerEnabled');
const toolDrawerApproval = document.getElementById('toolDrawerApproval');
const toolDrawerApprovalHint = document.getElementById('toolDrawerApprovalHint');
const toolDrawerRisk = document.getElementById('toolDrawerRisk');

// 插件（清单与它的详情抽屉）
const pluginListEl = document.getElementById('pluginList');
const pluginDrawer = document.getElementById('pluginDrawer');
const pluginDrawerBackdrop = document.getElementById('pluginDrawerBackdrop');
const pluginDrawerClose = document.getElementById('pluginDrawerClose');
const pluginDrawerName = document.getElementById('pluginDrawerName');
const pluginDrawerId = document.getElementById('pluginDrawerId');
const pluginDrawerSource = document.getElementById('pluginDrawerSource');
const pluginDrawerDesc = document.getElementById('pluginDrawerDesc');
const pluginDrawerEnabled = document.getElementById('pluginDrawerEnabled');
const pluginDrawerAgentField = document.getElementById('pluginDrawerAgentField');
const pluginDrawerAgent = document.getElementById('pluginDrawerAgent');
const pluginDrawerAgentHint = document.getElementById('pluginDrawerAgentHint');
const pluginDrawerCaps = document.getElementById('pluginDrawerCaps');
const pluginDrawerTools = document.getElementById('pluginDrawerTools');
const pluginDrawerSkill = document.getElementById('pluginDrawerSkill');

// 系统
const autoLaunchBox = document.getElementById('autoLaunch');
const clickThroughBox = document.getElementById('clickThrough');
const edgeSnapBox = document.getElementById('edgeSnap');
const dockEnabledBox = document.getElementById('dockEnabled');
const desktop3dBox = document.getElementById('desktop3d');
const debugModeBox = document.getElementById('debugMode');
const devtoolsEnabledBox = document.getElementById('devtoolsEnabled');
const systemError = document.getElementById('systemError');
// 家：旅行时长的远近按它算。
const travelHomeValue = document.getElementById('travelHomeValue');
const travelHomeSave = document.getElementById('travelHomeSave');
const travelHomeAuto = document.getElementById('travelHomeAuto');
const travelHomeHint = document.getElementById('travelHomeHint');

/**
 * 两个全局快捷键在界面上的对应物。
 *
 * 键名与主进程的**槽位名**一一对应（见 src/shared/hotkeys.js）：
 * 主进程推来的状态带着槽位名，界面据此知道说的是哪一个快捷键。
 */
const HOTKEY_FIELDS = {
  hotkey: {
    input: document.getElementById('hotkeyValue'),
    button: document.getElementById('recordHotkey'),
    hint: document.getElementById('hotkeyHint'),
    setLabel: '重新录制',
    // 「呼出/隐藏 Miya」永远有值（默认 Control+Shift+D），
    // 所以未设置时也写着「重新录制」——按钮文案不会在加载时闪一下。
    unsetLabel: '重新录制',
    emptyHint: '呼出 / 隐藏{name}。被别的程序占用时这里会写明。',
  },
  panelHotkey: {
    input: document.getElementById('panelHotkeyValue'),
    button: document.getElementById('recordPanelHotkey'),
    clearButton: document.getElementById('clearPanelHotkey'),
    hint: document.getElementById('panelHotkeyHint'),
    setLabel: '重新录制',
    unsetLabel: '录制',
    emptyHint: '唤出输入框（面板的搜索框），可以直接打字。默认不设。',
  },
};

/**
 * 状态栏。
 *
 * 两条消息渠道，各管各的：
 * - `data-state` 是给自动化用的终态标记（'done' / 'pending'），
 *   `test/e2e/failure.spec.js` 靠它判断「切换中…」还是最终结论。
 * - `data-kind` 只管配色（'ok' / 'pending' / 'error'）。
 */
function show(msg, kind = 'ok') {
  status.dataset.state = 'done';
  status.dataset.kind = kind;
  status.textContent = msg;
  if (msg) setTimeout(() => { if (status.textContent === msg) status.textContent = ''; }, 2000);
}

/**
 * 显示「进行中」状态：不会自动消失，必须由后面的 show() 顶掉。
 *
 * 没有它时，渲染层迟迟不回执的那 12 秒里状态栏是空的——
 * 用户按下拉框后看不到任何反馈，只会觉得程序卡住了。
 */
function showPending(msg) {
  status.dataset.state = 'pending';
  status.dataset.kind = 'pending';
  status.textContent = msg;
}

/**
 * 导入结果的逐条明细（放得下，不自动消失）。
 *
 * 状态栏那一句只够说「导入了几个」；哪个模型没导进来、为什么，
 * 得有一处能一直看着的地方。
 */
function setImportReport(text) {
  if (!importReport) return;
  importReport.textContent = text || '';
  importReport.hidden = !text;
}

/** 导入失败的原因常常是多行的（逐条列问题）：摊成一行，读起来才连贯。 */
function flattenError(text) {
  const parts = String(text || '')
    .split('\n')
    .map((line) => line.trim().replace(/^[·•]\s*/, ''))
    .filter(Boolean);
  if (parts.length > 0) parts[0] = parts[0].replace(/：$/, '');
  return parts.join('；');
}

function formatScale(v) {
  return `${Number(v).toFixed(2)}x`;
}

function formatOpacity(v) {
  return `${Math.round(Number(v) * 100)}%`;
}

function formatVolume(v) {
  return `${Math.round(Number(v) * 100)}%`;
}

/**
 * 把滑块「已经走到哪儿」画出来。
 *
 * 滑块的填充是 CSS 渐变，用的是这个变量——
 * 浏览器自己画的填充画的是 accent-color，没走的那段是深炭灰，
 * 在米色底上太扎眼；自己画就能两头都用暖色。
 */
function setRangeFill(input) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const value = Number(input.value);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--pct', `${Math.min(100, Math.max(0, pct))}%`);
}

// ---------------------------------------------------------------------------
// 分区导航
//
// 设置项有三十来个，全平铺在一页上既难找又难读。
// 左边是目录，右边一次只显示一节。
// ---------------------------------------------------------------------------

/** 分区：目录项、面板、摘要都用同一个 key。 */
const SECTION_KEYS = ['appearance', 'voice', 'chat', 'agent', 'memory', 'plugins', 'system'];

const nav = document.getElementById('nav');
const pane = document.getElementById('pane');
const navTabs = new Map();
const navPanels = new Map();
const navSummaries = new Map();
for (const key of SECTION_KEYS) {
  navTabs.set(key, document.getElementById(`tab-${key}`));
  navPanels.set(key, document.getElementById(`panel-${key}`));
  navSummaries.set(key, nav.querySelector(`[data-summary="${key}"]`));
}

let currentSection = 'appearance';

/**
 * 切到某个分区。
 *
 * 焦点**留在目录按钮上**，不自动跳进面板：跳焦点会让用户失去
 * 「我还在导航里」的位置感，还会把面板滚到顶上。
 * 非当前分区是 display:none，整体退出 Tab 顺序——
 * 所以从目录按一下 Tab，就正好落到当前面板的第一个控件。
 */
function activateSection(key, { focus = false } = {}) {
  if (!SECTION_KEYS.includes(key)) return;
  currentSection = key;
  for (const k of SECTION_KEYS) {
    const active = k === key;
    const tab = navTabs.get(k);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
    // roving tabindex：整个目录只占一个 Tab 停靠点。
    tab.tabIndex = active ? 0 : -1;
    navPanels.get(k).hidden = !active;
  }
  pane.scrollTop = 0;
  if (focus) navTabs.get(key).focus();
  // 事实列表会过期：在插件面板里聊一句，Miya 就可能多记住一条。
  if (key === 'memory') void refreshFacts();
  // 插件清单也会过期：用户可能刚装了插件，或者在别处关了哪个。
  if (key === 'plugins') void refreshPlugins();
  // 抽屉跟着它所在的分区走：切到别的分区就别留着它。
  else if (!pluginDrawer.hidden) closePluginDrawer();
  if (key !== 'agent' && !toolDrawer.hidden) closeToolDrawer();
  // 系统状态也会过期：开机自启可能写注册表失败了，快捷键可能被别人占了。
  if (key === 'system') void refreshSystemState();
}

for (const key of SECTION_KEYS) {
  navTabs.get(key).addEventListener('click', () => activateSection(key));
}

// 方向键在目录里移动并切换。竖排用 ↑↓、横排用 ←→，两个都支持更省心
// （窄窗口下目录会收成横向标签条）。
nav.addEventListener('keydown', (e) => {
  const idx = SECTION_KEYS.indexOf(currentSection);
  let next = -1;
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % SECTION_KEYS.length;
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (idx + SECTION_KEYS.length - 1) % SECTION_KEYS.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = SECTION_KEYS.length - 1;
  if (next < 0) return;
  e.preventDefault();
  activateSection(SECTION_KEYS[next], { focus: true });
});

// 窄窗口下目录变成横向标签条：aria-orientation 得跟着变，CSS 改不了属性。
const narrowQuery = window.matchMedia('(max-width: 560px)');
const syncOrientation = () => {
  nav.setAttribute('aria-orientation', narrowQuery.matches ? 'horizontal' : 'vertical');
};
narrowQuery.addEventListener('change', syncOrientation);
syncOrientation();

// ---------------------------------------------------------------------------
// 二级标签（对话的模型/人设/搭话、后台任务的上限与审批/工具）
//
// 分区里的设置项太多时，一组组摆开：标签条放在分区标题下面，一组一页。
// 两套二级标签的行为一致，所以抽成同一个接线函数。
// ---------------------------------------------------------------------------

/**
 * 给一条二级标签接线：点击切换、方向键移动并切换、roving tabindex。
 *
 * @param {HTMLElement} tabsEl 标签条（[role="tablist"]）
 */
function wireSubtabs(tabsEl) {
  const tabs = Array.from(tabsEl.querySelectorAll('[data-sub]'));
  const panels = new Map(
    tabs.map((t) => [t.dataset.sub, document.getElementById(t.getAttribute('aria-controls'))])
  );

  /** 切到某个分组。焦点留在标签上，与左边目录一个路数。 */
  function activate(key, { focus = false } = {}) {
    for (const t of tabs) {
      const active = t.dataset.sub === key;
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      // roving tabindex：整条标签只占一个 Tab 停靠点。
      t.tabIndex = active ? 0 : -1;
      panels.get(t.dataset.sub).hidden = !active;
    }
    const current = tabsEl.querySelector(`[data-sub="${key}"]`);
    if (focus) current?.focus();
    // 标签条放不下时是横向滚的：选中的那个得滚进视野。
    current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  for (const t of tabs) {
    t.addEventListener('click', () => activate(t.dataset.sub));
  }

  // 方向键在标签条里移动并切换。
  tabsEl.addEventListener('keydown', (e) => {
    const idx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx + tabs.length - 1) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    activate(tabs[next].dataset.sub, { focus: true });
  });

  return activate;
}

const chatTabs = document.getElementById('chatTabs');
wireSubtabs(chatTabs);

const agentTabs = document.getElementById('agentTabs');
wireSubtabs(agentTabs);

// ---------------------------------------------------------------------------
// 目录右侧的状态摘要
//
// 目录因此兼作一块仪表盘：不进每一节，也看得出整个应用现在是什么状态。
// ---------------------------------------------------------------------------

function setSummary(key, text) {
  const el = navSummaries.get(key);
  if (el && el.textContent !== text) el.textContent = text;
}

/**
 * 刷新目录上的状态摘要。
 *
 * 摘要**只从活的 DOM 推导**，不另存一份状态：
 * 控件才是唯一的事实来源，存第二份必然会漂。
 */
function refreshNavSummaries() {
  // 外观：Miya 现在跑的是谁——切换失败时它与下拉框选中的不是同一个。
  const modelName = modelOptionLabel(onScreenModelId) || modelSelect.selectedOptions?.[0]?.textContent?.trim();
  setSummary('appearance', modelName || '—');

  // 语音与对话是三态，不是两态：用户最常见的坑是「开关开了但没填 Key」，
  // 只报「已开」反而把这个坑盖住了。
  const ttsKey = keyStatus.dataset.configured === 'true';
  setSummary('voice', ttsEnabledBox.checked ? (ttsKey ? '已开' : '缺 Key') : '已关');

  const llmKey = llmKeyStatus.dataset.configured === 'true';
  // 摘要里带上派单模式：用户最常问的「它现在会自己干活吗」，
  // 不该靠切进分区去看下拉框。
  const dispatchName = dispatchModeInfo(llmDispatchSelect.value).label;
  setSummary(
    'chat',
    llmEnabledBox.checked ? (llmKey ? `已开 · ${dispatchName}` : '缺 Key') : '已关'
  );

  // 后台任务：能看见的工具里开着几个。
  if (agentToolList.length) {
    const enabledTools = agentToolList.filter((t) => !disabledToolNames.has(t.name)).length;
    setSummary('agent', `${enabledTools}/${agentToolList.length} 工具`);
  } else {
    setSummary('agent', '—');
  }

  setSummary('memory', `${llmFactsList.children.length} 条`);

  // 系统：这几项里开了几项（快捷键非空即算「开」）。
  const systemFlags = [
    autoLaunchBox.checked,
    Boolean(HOTKEY_FIELDS.hotkey.input.value.trim()),
    Boolean(HOTKEY_FIELDS.panelHotkey.input.value.trim()),
    clickThroughBox.checked,
    edgeSnapBox.checked,
    dockEnabledBox.checked,
    Boolean(debugModeBox?.checked),
    Boolean(devtoolsEnabledBox?.checked),
  ];
  setSummary('system', `${systemFlags.filter(Boolean).length}/${systemFlags.length}`);
}

// ---------------------------------------------------------------------------
// 主题
//
// 全局一套：面板、插件窗口、气泡、插件自己的页面都跟着换。
// 主进程那边把主题广播过来，渲染层据此给 <html> 标 data-theme 与 data-scheme。
//
// 主题是 themes 目录里的 css 文件：加一个文件就是一个新主题，
// 这里的下拉框按那个目录填。
// ---------------------------------------------------------------------------

/** 主题清单：[{ id, label }]。 */
let themeList = [];
/** 当前选中的主题 id。 */
let themeCurrent = '';

/**
 * 最近一次发出去的设置。
 *
 * 广播回来的那份不直接盖住用户刚点的——那会把刚选的又弹回去。
 * 认出「这是我自己刚改的那次广播」就跳过。
 */
let themeSent = '';
let modeSent = '';

/** 把主题定到控件上（并记住，免得广播把它弹回去）。 */
function setTheme(theme) {
  const ids = themeList.map((t) => t.id);
  const value = ids.includes(theme) ? theme : ids[0];
  if (value) {
    themeCurrent = value;
    renderThemeButton();
    markCurrentTheme();
  }
  themeSent = value;
}

/** 把明暗定到控件上。 */
function setMode(mode) {
  const value = normalizeMode(mode);
  for (const radio of modeRadios) radio.checked = radio.value === value;
  modeSent = value;
}

/** 按钮上显示当前主题的名字。 */
function renderThemeButton() {
  const theme = themeList.find((t) => t.id === themeCurrent);
  themeButton.replaceChildren(document.createTextNode(theme?.label || ''));
}

/** 菜单里标出当前选中的那一项。 */
function markCurrentTheme() {
  for (const item of themeMenu.querySelectorAll('.dropdown-item')) {
    item.classList.toggle('current', item.dataset.themeId === themeCurrent);
  }
}

/** 下拉框按主题清单填。 */
function fillThemeMenu() {
  themeMenu.replaceChildren();
  for (const t of themeList) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'dropdown-item';
    item.dataset.themeId = t.id;
    item.setAttribute('role', 'option');
    item.append(document.createTextNode(t.label));
    item.addEventListener('click', () => void chooseTheme(t.id));
    themeMenu.appendChild(item);
  }
  markCurrentTheme();
}

/** 展开 / 收起下拉。 */
function setThemeMenuOpen(open) {
  themeMenu.hidden = !open;
  themeButton.setAttribute('aria-expanded', String(open));
}

/** 选一个主题：切过去并存盘。 */
async function chooseTheme(id) {
  setThemeMenuOpen(false);
  themeButton.focus();
  if (id === themeCurrent) return;
  themeCurrent = id;
  themeSent = id;
  renderThemeButton();
  markCurrentTheme();
  refreshNavSummaries();
  try {
    // 只送被改的那一个字段：整份送回会把用户没碰过的设置一起写回去。
    await window.pet.saveSettings({ theme: id });
  } catch (err) {
    show(`保存失败：${err?.message || err}`, 'error');
  }
}

themeButton.addEventListener('click', () => {
  setThemeMenuOpen(themeMenu.hidden);
});

document.addEventListener('click', (e) => {
  if (!themeMenu.hidden && !e.target.closest('#themeDropdown')) setThemeMenuOpen(false);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || themeMenu.hidden) return;
  setThemeMenuOpen(false);
  themeButton.focus();
});

// 键盘选：菜单开着时上下键在可选项之间移动，Enter 选中。
themeMenu.addEventListener('keydown', (e) => {
  const items = Array.from(themeMenu.querySelectorAll('.dropdown-item:not(:disabled)'));
  if (!items.length) return;
  const at = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    items[(at + 1) % items.length].focus();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    items[(at - 1 + items.length) % items.length].focus();
  } else if (e.key === 'Enter' || e.key === ' ') {
    if (at >= 0) {
      e.preventDefault();
      void chooseTheme(items[at].dataset.themeId);
    }
  }
});

themeButton.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  setThemeMenuOpen(true);
  themeMenu.querySelector('.dropdown-item:not(:disabled)')?.focus();
});

for (const radio of modeRadios) {
  radio.addEventListener('change', async () => {
    const value = radio.value;
    modeSent = value;
    refreshNavSummaries();
    try {
      await window.pet.saveSettings({ mode: value });
    } catch (err) {
      show(`保存失败：${err?.message || err}`, 'error');
    }
  });
}

// init() 完成之前收到的广播：先记下来，等初始化结束时统一应用。
//
// 监听器是先于 Promise.all([getSettings(), listModels()]) 注册的，
// 两者之间到达的广播会撞上空的 options：setModel 只能把 value 置空，
// 随后 init() 结束时又用**更旧**的 getSettings 结果覆盖一次——
// 下拉框显示的就不是桌面上跑的那个，而且不会有下一次广播来纠正。
// 缩放与透明度同理：广播里的新值会被 init 的旧值盖回去。
let pending = null;

// 下拉框只认注册表里的 id：存着的 id 不在列表里（比如形象被删了），
// 就退回到列表第一项——那正是渲染层 loadManifest 的回退规则，
// 两边不一致的话，设置窗口显示的形象会和桌面上显示的对不上。
//
// 下拉框选中的**不一定是屏幕上那个**：切换失败时 Miya 仍然跑着上一个
// 能用的形象，但下拉框必须停在用户选的那个（加载失败的形象）——
// 「删除」按钮删的是下拉框选中的形象，拨回去它就永远选不中、也就永远删不掉。
function setModel(id) {
  if (typeof id !== 'string' || id === '') return;
  if (modelSelect.options.length === 0) {
    // 选项还没填好：先记下来，填充完再应用。
    pending = { ...(pending || {}), modelId: id };
    return;
  }
  const known = Array.from(modelSelect.options).some((o) => o.value === id);
  modelSelect.value = known ? id : modelSelect.options[0]?.value || '';
  updateDeleteEnabled();
}

// 屏幕上的形象：切换失败时它与下拉框选中的**不是同一个**。
let onScreenModelId = null;
// 切换失败的形象：广播不许把下拉框从它身上拨回去。
let failedModelId = null;

/** 下拉框里某个 id 的显示名。 */
function modelOptionLabel(id) {
  if (typeof id !== 'string' || id === '') return '';
  const opt = Array.from(modelSelect.options).find((o) => o.value === id);
  return opt?.textContent?.trim() || '';
}

/**
 * 记下一个加载失败的形象：在列表里标出来。
 *
 * 不标出来的话，下拉框停在一个跑不起来的形象上、Miya 却还是老样子——
 * 用户会以为界面坏了，而不是「这个形象加载失败」。
 */
function markFailedModel(id) {
  failedModelId = id;
  const opt = Array.from(modelSelect.options).find((o) => o.value === id);
  const m = knownModels.find((x) => x.id === id);
  if (!opt || !m) return;
  const base = m.source === 'user' ? `${m.name}（导入）` : m.name;
  opt.textContent = `${base}（加载失败）`;
}

/** 失败标记撤销：形象删掉了，或者切换成功了。 */
function clearFailedModel() {
  if (!failedModelId) return;
  const id = failedModelId;
  failedModelId = null;
  const opt = Array.from(modelSelect.options).find((o) => o.value === id);
  const m = knownModels.find((x) => x.id === id);
  if (!opt || !m) return;
  opt.textContent = m.source === 'user' ? `${m.name}（导入）` : m.name;
}

// 形象注册表（内置 + 用户导入的）。用来判断选中的是不是「导入的」——
// 导入的模型删的是文件，内置的只从列表里移除；标了 removable: false 的
// （Miya）连移除都不行，它是程序的兜底形象。
let knownModels = [];

/**
 * 当前选中的形象能不能删。
 *
 * 导入的与预制的**都能删**，只是后果不同：导入的删模型文件，
 * 预制的只是从形象列表里移除（模型文件仍在程序目录中）。
 * 确认框（主进程弹的原生框）会把区别说清楚。
 *
 * 例外：注册表里 removable: false 的形象（Miya）不能删，按钮置灰。
 * 列表里只剩一个形象时也不能删：一个都没有的话 Miya 窗口里什么也画不出来。
 */
function updateDeleteEnabled() {
  const id = modelSelect.value;
  const entry = knownModels.find((m) => m.id === id);
  const locked = !!entry && entry.removable === false;
  const removable = !!entry && !locked && knownModels.length > 1;
  deleteModelBtn.disabled = !removable;
  if (!entry) {
    deleteModelBtn.title = '没有选中的形象。';
  } else if (locked) {
    deleteModelBtn.title = `「${entry.name}」是内置形象，不能删除。`;
  } else if (knownModels.length <= 1) {
    deleteModelBtn.title = '至少要保留一个形象。';
  } else if (entry.source === 'user') {
    deleteModelBtn.title = `删除「${entry.name}」（会删掉模型文件）`;
  } else {
    deleteModelBtn.title = `移除「${entry.name}」（从列表中去掉，模型文件仍保留）`;
  }
}

/**
 * 重建形象下拉框。
 *
 * 导入/删除之后必须重新拉注册表：新形象的 id 只有主进程知道，
 * 渲染层这边还拿着旧的列表。
 */
async function refreshModelOptions(preferredId) {
  let models = null;
  try {
    models = (await window.pet.listModels()) || [];
  } catch (err) {
    console.warn('[miya] 形象列表刷新失败：', err?.message);
    // 拉不到就别动下拉框：清空之后填不上，比继续显示旧列表糟得多。
    return;
  }
  knownModels = models;

  // 重建选项前先记住当前选中项：清空 select 会把 value 变成空串。
  const keep = preferredId || modelSelect.value;
  modelSelect.textContent = '';
  for (const m of models) {
    const opt = document.createElement('option');
    opt.value = m.id;
    // 导入的模型标一下：用户一眼能看出哪些是自己加的、哪些能删。
    const base = m.source === 'user' ? `${m.name}（导入）` : m.name;
    // 加载失败的形象继续带着标记：列表重建后它仍然选不中、仍然跑不起来。
    opt.textContent = m.id === failedModelId ? `${base}（加载失败）` : base;
    modelSelect.appendChild(opt);
  }
  if (models.length > 0) {
    const known = models.some((m) => m.id === keep);
    modelSelect.value = known ? keep : models[0].id;
  }
  updateDeleteEnabled();
}

/**
 * 三个滑块：缩放、不透明度、总音量。
 *
 * 样子一样、逻辑一样，只有存的地方不同：
 * 缩放与不透明度在 settings.json，总音量在 assistant.json 的 sound.volume。
 */
const rangeFields = {
  scale: {
    el: scaleInput,
    label: scaleVal,
    format: formatScale,
    save: (v) => window.pet.saveSettings({ scale: v }),
  },
  opacity: {
    el: opacityInput,
    label: opacityVal,
    format: formatOpacity,
    save: (v) => window.pet.saveSettings({ opacity: v }),
  },
  volume: {
    el: volumeInput,
    label: volumeVal,
    format: formatVolume,
    save: (v) => window.pet.saveAssistantPrefs({ sound: { volume: v } }),
  },
};

/** 把一个滑块拨到某个值：滑块本身、右边的字、填充的进度。 */
function setRangeValue(field, v) {
  field.el.value = String(v);
  field.label.textContent = field.format(v);
  setRangeFill(field.el);
}

// ---------------------------------------------------------------------------
// 助理偏好
// ---------------------------------------------------------------------------

/** 下拉框里那些常用音色的 id。 */
function knownVoiceIds() {
  return Array.from(voiceSelect.options).map((o) => o.value);
}

/** 「当前生效」那一行：显示真正会被发去接口的那个 id。 */
function updateVoiceCurrent() {
  const id = resolveVoiceId(voiceInput.value, voiceSelect.value);
  voiceCurrent.textContent = id || '—';
}

/**
 * 填「先应一声」的下拉框。
 *
 * 「关闭」不是时长，单独放第一项——它表示「一声不吭地等答案」。
 * 其余按 shared/assistant.js 的 ACK_DELAY_PRESETS 填，不在这里写死。
 */
function fillAckOptions() {
  llmAckDelaySelect.textContent = '';
  const off = document.createElement('option');
  off.value = ACK_DELAY_OFF;
  off.textContent = '关闭';
  llmAckDelaySelect.appendChild(off);
  for (const preset of ACK_DELAY_PRESETS) {
    const opt = document.createElement('option');
    opt.value = String(preset.value);
    opt.textContent = preset.label;
    llmAckDelaySelect.appendChild(opt);
  }
}
fillAckOptions();

/**
 * 填「Miya 能做什么」的下拉框。
 *
 * 选项按 shared/assistant.js 的 DISPATCH_MODES 填，不在这里写死：
 * 写死一份的话，加了第三个模式，设置页上还是那两个。
 *
 * 模块加载时就填好：init() 要拉一堆数据，万一哪步失败，
 * 设置页至少还能看见下拉框。
 */
function fillDispatchOptions() {
  llmDispatchSelect.textContent = '';
  for (const id of DISPATCH_MODES) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = dispatchModeInfo(id).label;
    llmDispatchSelect.appendChild(opt);
  }
}
fillDispatchOptions();

/** 把当前派单模式的说明写在下面——用户切过去时得当场看见差别。 */
function updateDispatchHint() {
  const info = dispatchModeInfo(llmDispatchSelect.value);
  llmDispatchHint.textContent = info.hint || `{name} 能做什么：${info.label}`;
}

/**
 * 把当前值补进下拉框（如果预设里没有它）。
 *
 * 磁盘上的值可能是手改的，也可能是旧版本留下的——
 * 下拉框里没有对应选项时它会显示成空的，
 * 那等于骗用户说「没设置」，还会在下一次保存时把它改掉。
 */
function ensureAckOption(value) {
  const str = String(value);
  if (Array.from(llmAckDelaySelect.options).some((o) => o.value === str)) return;
  const opt = document.createElement('option');
  opt.value = str;
  opt.textContent = `${(Number(str) / 1000).toFixed(1)} 秒`;
  llmAckDelaySelect.appendChild(opt);
}

/**
 * 填「动我的东西要不要问」的下拉框。
 *
 * 选项按 shared/assistant.js 的 APPROVAL_POLICIES 填：
 * 档位增删时设置页跟着走，不在这里写死一份。
 */
function fillApprovalOptions() {
  agentPolicySelect.textContent = '';
  for (const id of APPROVAL_POLICIES) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = approvalPolicyInfo(id).label;
    agentPolicySelect.appendChild(opt);
  }
}
fillApprovalOptions();

/** 把当前档位的后果写在下面——用户切过去时得当场看见差别。 */
function updateApprovalHint() {
  const info = approvalPolicyInfo(agentPolicySelect.value);
  agentPolicyHint.textContent = info.hint || '';
}

/**
 * 把当前超时值补进下拉框（如果预设里没有它）。
 *
 * 磁盘上的值可能是手改的，也可能是旧版本留下的——
 * 下拉框里没有对应选项时它会显示成空的，
 * 那等于骗用户说「没设置」，还会在下一次保存时把它改掉。
 */
function ensureTimeoutOption(value) {
  const str = String(value);
  if (Array.from(agentTimeoutSelect.options).some((o) => o.value === str)) return;
  const opt = document.createElement('option');
  opt.value = str;
  const ms = Number(str);
  opt.textContent = ms % 60000 === 0 ? `${ms / 60000} 分钟` : `${ms / 1000} 秒`;
  agentTimeoutSelect.appendChild(opt);
}

/**
 * 读一个「有几个」的输入框，并把读到的值夹回合法范围。
 *
 * 越界的值主进程也会夹，但界面上得显示夹完的值——
 * 不然用户填 999，磁盘上存着 100，界面还写着 999。
 */
function readClampedInt(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const n = Math.round(Number(input.value));
  const v = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  input.value = String(v);
  return v;
}

/** 工具清单：主进程给的工具与它们的来源。 */
let agentToolList = [];

/** 永久放行（以后不问）的工具名。 */
let allowAlwaysNames = new Set();

/** 被关掉的工具名。 */
let disabledToolNames = new Set();

/**
 * 选中的工具名（批量操作的对象）。
 *
 * 选中状态**记在名字上**，不记在 DOM 上：清单会重画
 * （插件开关一拨就重画），记在 DOM 上的选中会跟着一起没。
 */
let selectedToolNames = new Set();

/** 插件 id → 插件名（分组标题用）。 */
let pluginNames = new Map();

/** 工具按来源分组：内置的一组，每个接给 agent 的插件各一组。 */
function toolGroups() {
  const groups = new Map();
  const push = (key, title) => {
    if (!groups.has(key)) groups.set(key, { key, title, tools: [] });
    return groups.get(key);
  };
  for (const t of agentToolList) {
    const owner = String(t.owner || '');
    const key = owner ? `plugin:${owner}` : 'builtin';
    const title = owner ? pluginNames.get(owner) || owner : '内置';
    push(key, title).tools.push(t);
  }
  return [...groups.values()];
}

/** 画「工具」这一页：按来源分组，每组一个下拉框能筛。 */
function renderTools() {
  toolGroupsBox.textContent = '';

  // 工具没了（插件被卸了），选中的那个也就没意义了——从选中里剔掉。
  const alive = new Set(agentToolList.map((t) => t.name));
  for (const name of [...selectedToolNames]) {
    if (!alive.has(name)) selectedToolNames.delete(name);
  }

  // 分组下拉框：全部 / 内置 / 每个插件。
  const groups = toolGroups();
  const keep = toolGroupSelect.value;
  toolGroupSelect.textContent = '';
  const all = document.createElement('option');
  all.value = '';
  all.textContent = '全部分组';
  toolGroupSelect.appendChild(all);
  for (const g of groups) {
    const opt = document.createElement('option');
    opt.value = g.key;
    opt.textContent = g.title;
    toolGroupSelect.appendChild(opt);
  }
  toolGroupSelect.value = groups.some((g) => g.key === keep) ? keep : '';

  const shown = groups.filter((g) => !toolGroupSelect.value || g.key === toolGroupSelect.value);
  for (const g of shown) {
    const section = document.createElement('section');
    section.className = 'tool-group';

    const title = document.createElement('h2');
    title.className = 'tool-group-title';
    title.textContent = g.title;
    section.appendChild(title);

    const ul = document.createElement('ul');
    ul.className = 'tool-list';
    for (const t of g.tools) ul.appendChild(toolRow(t));
    section.appendChild(ul);

    toolGroupsBox.appendChild(section);
  }

  // 名单里有的、工具表里没有的（插件被卸了）：也列出来，
  // 否则用户看不见它，也没法把它从「以后不问」里去掉。
  const orphans = [...allowAlwaysNames].filter(
    (name) => !agentToolList.some((t) => t.name === name)
  );
  if (orphans.length) {
    const section = document.createElement('section');
    section.className = 'tool-group';
    const title = document.createElement('h2');
    title.className = 'tool-group-title';
    title.textContent = '已不存在的工具';
    section.appendChild(title);
    const ul = document.createElement('ul');
    ul.className = 'tool-list';
    for (const name of orphans) {
      const li = document.createElement('li');
      li.className = 'tool-row unavailable';
      const text = document.createElement('span');
      text.className = 'tool-text';
      const label = document.createElement('span');
      label.className = 'tool-name';
      label.textContent = name;
      const id = document.createElement('span');
      id.className = 'tool-id';
      id.textContent = '（插件已经不在了）';
      text.append(label, id);
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = true;
      box.title = '从「以后不问」的名单里去掉';
      box.addEventListener('change', () => {
        if (!box.checked) {
          allowAlwaysNames.delete(name);
          persistAssistantPrefs();
        }
      });
      li.append(box, text);
      ul.appendChild(li);
    }
    section.appendChild(ul);
    toolGroupsBox.appendChild(section);
  }

  updateToolBatchBar();
  refreshNavSummaries();
}

/**
 * 一个工具的一行。
 *
 * 行里只有名字：开关与介绍都在**抽屉**里。
 * 左边的勾选框只做一件事：把这个工具选进批量操作的范围。
 */
function toolRow(t) {
  const selected = selectedToolNames.has(t.name);
  const li = document.createElement('li');
  li.className = `tool-row${disabledToolNames.has(t.name) ? ' off' : ''}${selected ? ' selected' : ''}`;
  li.dataset.toolName = t.name;

  const select = document.createElement('input');
  select.type = 'checkbox';
  select.className = 'tool-select';
  select.checked = selected;
  select.title = '选中它，好批量改';
  select.setAttribute('aria-label', `选中 ${t.label || t.name}`);
  // 勾选框**不打开抽屉**：整行才是抽屉的入口，勾选框是另一件事。
  select.addEventListener('click', (e) => e.stopPropagation());
  select.addEventListener('change', () => {
    if (select.checked) selectedToolNames.add(t.name);
    else selectedToolNames.delete(t.name);
    li.classList.toggle('selected', select.checked);
    updateToolBatchBar();
  });

  const text = document.createElement('span');
  text.className = 'tool-text';
  const name = document.createElement('span');
  name.className = 'tool-name';
  name.textContent = t.label || t.name;
  const id = document.createElement('span');
  id.className = 'tool-id';
  id.textContent = t.name;
  text.append(name, id);

  const arrow = document.createElement('span');
  arrow.className = 'tool-arrow';
  arrow.append(iconSvg('forward'));

  li.append(select, text, arrow);
  li.addEventListener('click', () => openToolDrawer(t));
  return li;
}

/**
 * 当前**看得见**的工具名（受「只看」那个筛选影响）。
 *
 * 「全选」选的就是这些：用户看不见的工具不该被顺手改掉。
 */
function visibleToolNames() {
  const key = toolGroupSelect.value;
  return toolGroups()
    .filter((g) => !key || g.key === key)
    .flatMap((g) => g.tools.map((t) => t.name));
}

/**
 * 刷新批量操作那一条：选中几个、按钮能不能点、「全选」是什么状态。
 *
 * **两个数不是一回事**：选中的是**所有**选中的工具（哪怕它现在被筛选藏起来了），
 * 而「全选」那个勾选框只管**当前看得见的**那些。
 */
function updateToolBatchBar() {
  const names = visibleToolNames();
  const state = selectAllState(names, selectedToolNames);
  const picked = selectedToolNames.size;

  toolSelectAll.checked = state.all;
  // 选了一部分时打半勾：只显示成「没勾」的话，
  // 用户不知道自己已经选了几个。
  toolSelectAll.indeterminate = state.some;

  toolSelectedCount.textContent = picked ? `已选 ${picked} 个` : '还没选工具';

  const has = picked > 0;
  toolBatchEnable.disabled = !has;
  toolBatchDisable.disabled = !has;
  toolBatchApproval.disabled = !has;
}

/** 风险等级给人看的说法（工具抽屉里的详细说明）。 */
const RISK_TEXT = {
  read: '只读——它只是看，不会动你的东西。',
  write: '写入——它会改东西，改之前要你点头。',
  exec: '执行——它会跑命令或启动程序，动手之前要你点头。',
};
/** 插件「给 agent 的」区域里只显示短标签。 */
const RISK_SHORT = { read: '只读', write: '写入', exec: '执行' };

/**
 * 抽屉里「审批等级」那一栏底下的话。
 *
 * 只读的工具在「问一声」档位下直接做，但档位改成「每件事都问」
 * 时它也会问——所以这句话得看**当前档位**怎么说，不能写死。
 */
function toolApprovalHint(readOnly) {
  if (!readOnly) return '「以后不问」= 用它的时候不再弹确认。';
  if (agentPolicySelect.value === 'manual') return '现在是「每件事都问」：只读的工具也会问一声。';
  return '只读的工具不改这一栏：「问一声」档位下它直接做，不会弹确认。';
}

/**
 * 打开工具抽屉。
 *
 * 左边滑出来的那一张卡：介绍、入参、启用开关与审批等级。
 */
function openToolDrawer(t) {
  // 两个抽屉不同时开着。
  closePluginDrawer();
  toolDrawerName.textContent = t.label || t.name;
  toolDrawerId.textContent = t.name;
  toolDrawerDesc.textContent = t.description || '（这个工具没有写介绍。）';
  renderToolParams(t);

  const enabled = !disabledToolNames.has(t.name);
  toolDrawerEnabled.checked = enabled;
  // 显示的是**真存下来的那份名单**：在「以后不问」里就是「以后不问」。
  toolDrawerApproval.value = allowAlwaysNames.has(t.name) ? 'always' : 'ask';
  // 只读的工具：审批等级改不了——它在「问一声」档位下本来就不会问你。
  const readOnly = t.risk === 'read';
  toolDrawerApproval.disabled = !enabled || readOnly;
  toolDrawerApprovalHint.textContent = toolApprovalHint(readOnly);
  toolDrawerRisk.textContent = RISK_TEXT[t.risk] || '这个工具没声明风险等级，按最严格的来。';

  toolDrawer.dataset.toolName = t.name;
  toolDrawer.dataset.risk = String(t.risk || '');
  toolDrawerBackdrop.hidden = false;
  toolDrawer.hidden = false;
}

/** 把 JSON Schema 的参数表渲染进一个容器里。 */
function renderParamSchema(container, schema) {
  container.textContent = '';
  const props = schema?.properties && typeof schema.properties === 'object' ? schema.properties : {};
  const required = new Set(Array.isArray(schema?.required) ? schema.required : []);
  const entries = Object.entries(props);

  if (!entries.length) {
    const li = document.createElement('li');
    li.className = 'drawer-empty';
    li.textContent = '无';
    container.appendChild(li);
    return;
  }

  for (const [key, spec] of entries) {
    const li = document.createElement('li');
    li.className = 'param-item';

    const name = document.createElement('span');
    name.className = 'param-name';
    name.textContent = key;
    li.appendChild(name);

    const type = document.createElement('span');
    type.className = 'param-type';
    type.textContent = String(spec?.type || 'any');
    li.appendChild(type);

    if (required.has(key)) {
      const req = document.createElement('span');
      req.className = 'param-req';
      req.textContent = '必填';
      li.appendChild(req);
    }

    if (spec?.description) {
      const desc = document.createElement('span');
      desc.className = 'param-desc';
      desc.textContent = String(spec.description);
      li.appendChild(desc);
    }

    container.appendChild(li);
  }
}

/** 抽屉里的入参表：从 JSON Schema 里读出参数名、类型与说明。 */
function renderToolParams(t) {
  const schema = t.parameters && typeof t.parameters === 'object' ? t.parameters : null;
  renderParamSchema(toolDrawerParams, schema);
  if (!Object.keys(schema?.properties || {}).length) {
    toolDrawerParams.textContent = '';
    const li = document.createElement('li');
    li.className = 'drawer-empty';
    li.textContent = '这个工具不用参数。';
    toolDrawerParams.appendChild(li);
  }
}

/** 关抽屉。 */
function closeToolDrawer() {
  toolDrawer.hidden = true;
  toolDrawerBackdrop.hidden = true;
}

/**
 * think 没打开时，深度那一栏是**用不上的**——灰掉它。
 *
 * 不灰掉的话，用户会以为「中」正在生效。
 */
function updateThinkLevelEnabled() {
  llmThinkLevelSelect.disabled = !llmThinkBox.checked;
}

/**
 * 桌面助理这一区的控件表。
 *
 * 每个控件在两件事上各出现一次：读（收成补丁存盘）与写（状态填回控件），
 * 还有一件事（变了要做什么）。三件事写在同一行，加一个设置项只改这一处。
 */
const assistantFields = [
  { el: chimeBox, path: 'chime.enabled', type: 'bool' },
  { el: greetingBox, path: 'greeting.enabled', type: 'bool' },
  { el: soundBox, path: 'sound.enabled', type: 'bool' },
  { el: ttsEnabledBox, path: 'tts.enabled', type: 'bool' },
  {
    // 音色：清单里的走下拉框，清单外的填进自定义框。
    el: voiceSelect,
    path: 'tts.voiceId',
    read: () => resolveVoiceId(voiceInput.value, voiceSelect.value),
    write: (root) => {
      const voice = applyVoiceChoice(root.tts?.voiceId || '', knownVoiceIds());
      voiceSelect.value = voice.select;
      voiceInput.value = voice.custom;
      updateVoiceCurrent();
    },
    // 选了清单里的音色，自定义框就该让位——
    // 两个控件同时指着一个东西，用户会以为自己填的那串才是生效的。
    onChange: () => {
      voiceInput.value = '';
      updateVoiceCurrent();
    },
  },
  {
    // 自定义音色框：值由上面那个下拉框那一行一起收、回填。
    el: voiceInput,
    patch: false,
    write: () => {},
    onChange: () => updateVoiceCurrent(),
  },
  {
    el: speedInput,
    path: 'tts.speed',
    event: 'input',
    read: () => Number(speedInput.value),
    write: (root) => {
      const v = root.tts?.speed ?? 1;
      speedInput.value = String(v);
      speedVal.textContent = Number(v).toFixed(2);
      setRangeFill(speedInput);
    },
  },
  { el: tapTalkEnabledBox, path: 'tapTalk.enabled', type: 'bool' },
  { el: tapTalkModelSoundBox, path: 'tapTalk.modelSound', type: 'bool' },
  {
    // 台词：一行一句。解析规则与主进程一致（见 shared/tapVoice.js）。
    el: tapTalkLinesInput,
    path: 'tapTalk.lines',
    read: () => parseTapLines(tapTalkLinesInput.value),
    write: (root) => {
      tapTalkLinesInput.value = (root.tapTalk?.lines || []).join('\n');
    },
  },
  { el: llmEnabledBox, path: 'llm.enabled', type: 'bool' },
  { el: llmBaseUrlInput, path: 'llm.baseUrl', type: 'text' },
  { el: llmModelInput, path: 'llm.model', type: 'text' },
  {
    el: llmTemperatureInput,
    path: 'llm.temperature',
    event: 'input',
    read: () => Number(llmTemperatureInput.value),
    write: (root) => {
      const v = root.llm?.temperature ?? 0.7;
      llmTemperatureInput.value = String(v);
      llmTemperatureVal.textContent = Number(v).toFixed(1);
      setRangeFill(llmTemperatureInput);
    },
  },
  { el: llmMaxTokensSelect, path: 'llm.maxTokens', type: 'number', fallback: 800 },
  { el: llmTokensFieldSelect, path: 'llm.maxTokensField', type: 'select', fallback: 'max_tokens' },
  {
    // think 的开关：先把深度那栏灰掉。
    el: llmThinkBox,
    path: 'llm.think',
    type: 'bool',
    onChange: () => updateThinkLevelEnabled(),
  },
  {
    // 深度只认三个档位，认不出来当「中」。
    el: llmThinkLevelSelect,
    path: 'llm.thinkLevel',
    write: (root) => {
      const v = root.llm?.thinkLevel;
      llmThinkLevelSelect.value = THINK_LEVELS.includes(v) ? v : 'medium';
    },
  },
  { el: llmPersonaNameInput, path: 'llm.persona.name', type: 'text' },
  { el: llmPersonaStyleInput, path: 'llm.persona.style', type: 'text' },
  { el: llmPersonaBackstoryInput, path: 'llm.persona.backstory', type: 'text' },
  { el: llmProactiveBox, path: 'llm.proactive.enabled', type: 'bool' },
  {
    el: llmProactiveIntervalSelect,
    path: 'llm.proactive.minIntervalMs',
    type: 'number',
    fallback: 1800000,
  },
  {
    // 「自发反应」默认是开的：字段缺了（老版本写的文件）就当开着。
    el: llmAmbientBox,
    path: 'llm.ambient.enabled',
    write: (root) => {
      llmAmbientBox.checked = root.llm?.ambient?.enabled !== false;
    },
  },
  {
    el: llmAmbientIntervalSelect,
    path: 'llm.ambient.minIntervalMs',
    type: 'number',
    fallback: 240000,
  },
  {
    // 「先应一声」：下拉框一个控件管两件事——关不关、等多久。
    el: llmAckDelaySelect,
    readMany: () => {
      const { ackEnabled, ackDelayMs } = ackPrefsFromValue(llmAckDelaySelect.value);
      return { 'llm.ackEnabled': ackEnabled, 'llm.ackDelayMs': ackDelayMs };
    },
    write: (root) => {
      const value = ackValueFromPrefs(root.llm?.ackEnabled, root.llm?.ackDelayMs);
      ensureAckOption(value);
      llmAckDelaySelect.value = value;
    },
  },
  {
    // 派单模式：磁盘上的值可能是手改的——认不出来就退回默认。
    el: llmDispatchSelect,
    path: 'agent.dispatch',
    write: (root) => {
      llmDispatchSelect.value = DISPATCH_MODES.includes(root.agent?.dispatch)
        ? root.agent.dispatch
        : 'auto';
      dispatchModeValue = llmDispatchSelect.value;
    },
    // 切到「只聊天」之前问一句：正在做的事会被停掉，停掉了就回不来了。
    // 这条自己管落盘（用户不点头时什么都不能存）。
    persist: false,
    onChange: async () => {
      const next = llmDispatchSelect.value;
      if (next === 'off') {
        const res = await window.pet.confirmDispatchOff?.();
        if (!res?.confirmed) {
          // 用户不点头：下拉框退回原来的值，什么都不改。
          llmDispatchSelect.value = dispatchModeValue;
          updateDispatchHint();
          return;
        }
      }
      dispatchModeValue = next;
      updateDispatchHint();
      persistAssistantPrefs();
    },
  },
  {
    el: agentMaxConcurrentInput,
    path: 'agent.maxConcurrent',
    type: 'number',
    fallback: 1,
    read: () => readClampedInt(agentMaxConcurrentInput),
    onChange: () => readClampedInt(agentMaxConcurrentInput),
  },
  {
    el: agentMaxStepsInput,
    path: 'agent.maxSteps',
    type: 'number',
    fallback: 20,
    read: () => readClampedInt(agentMaxStepsInput),
    onChange: () => readClampedInt(agentMaxStepsInput),
  },
  {
    el: agentTimeoutSelect,
    path: 'agent.timeoutMs',
    type: 'number',
    fallback: 120000,
    write: (root) => {
      const v = root.agent?.timeoutMs ?? 120000;
      ensureTimeoutOption(v);
      agentTimeoutSelect.value = String(v);
    },
  },
  { el: agentWorkspaceInput, path: 'agent.workspace', type: 'text' },
  {
    // 审批档位：切过去当场看见后果。
    el: agentPolicySelect,
    path: 'agent.approval.policy',
    write: (root) => {
      const v = root.agent?.approval?.policy;
      agentPolicySelect.value = APPROVAL_POLICIES.includes(v) ? v : 'graded';
    },
    onChange: () => {
      updateApprovalHint();
      // 抽屉开着的话，它那一句也得跟着换——只读的工具问不问，取决于档位。
      if (!toolDrawer.hidden) {
        toolDrawerApprovalHint.textContent = toolApprovalHint(toolDrawer.dataset.risk === 'read');
      }
    },
  },
];

/** 把助理状态填进桌面助理/语音那一区的控件。 */
function applyAssistantState(state) {
  if (!state) return;
  applyFields(assistantFields, state);
  updateThinkLevelEnabled();
  updateDispatchHint();
  updateApprovalHint();
  // 总音量：存在 assistant.json 的 sound.volume 里，不在 settings.json。
  setRangeValue(rangeFields.volume, state.sound?.volume ?? DEFAULT_VOLUME);
  // 审批与工具开关记的是「名单」，不是控件上的值。
  allowAlwaysNames = new Set(state.agent?.approval?.allowAlways || []);
  disabledToolNames = new Set(state.agent?.tools?.disabled || []);
  renderTools();
  // 「它记住的事」：用户有权知道 Miya 记住了什么。
  renderFacts(state.chat?.facts || []);
}
/** 当前显示着的事实（删一条时要从它算出剩下哪些）。 */
let currentFacts = [];

/**
 * 画「它记住的事」。
 *
 * 每条右边一个删除按钮：整页记住的东西一起清掉太粗，
 * 想忘掉一句时用不着把别的也搭进去。
 */
function renderFacts(facts) {
  currentFacts = Array.isArray(facts) ? [...facts] : [];
  llmFactsList.textContent = '';
  for (const fact of currentFacts) {
    const li = document.createElement('li');

    const text = document.createElement('span');
    text.className = 'fact-text';
    text.textContent = fact;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'fact-del';
    del.append(iconSvg('close'));
    del.title = '忘掉这一条';
    del.setAttribute('aria-label', `忘掉这一条：${fact}`);
    del.addEventListener('click', () => {
      void deleteFact(fact);
    });

    li.append(text, del);
    llmFactsList.appendChild(li);
  }
  refreshNavSummaries();
}

/** 把控件上的值收集成一份助理偏好补丁。 */
function assistantPatchFromControls() {
  // 剪贴板 / 天气 / 过热提醒**故意不在这里**：
  // 它们是插件的配置，由插件页面自己管。
  // 这里写回一份旧值，用户在插件页面改过的设置就被覆盖了。
  const patch = patchFromFields(assistantFields);
  // 审批与工具开关记的是「名单」，不是控件上的值。
  setPath(patch, 'agent.approval.allowAlways', [...allowAlwaysNames]);
  setPath(patch, 'agent.tools.disabled', [...disabledToolNames]);
  return patch;
}

/** 存助理偏好；失败要说出来，不能静默。 */
async function saveAssistantPrefs(patch) {
  try {
    await window.pet.saveAssistantPrefs(patch);
  } catch (err) {
    show(`保存失败：${err?.message || err}`, 'error');
  }
}

/**
 * 改一个助理控件就落一次盘，同时刷新目录摘要。
 *
 * 摘要从 DOM 读，而 DOM 已经是改过的了——所以先刷摘要再存盘，
 * 顺序反了就会出现「摘要慢半拍」。
 */
function persistAssistantPrefs() {
  refreshNavSummaries();
  void saveAssistantPrefs(assistantPatchFromControls());
}

/**
 * 助理的每个控件：改了就落盘。
 *
 * 各控件自己要做的事（改提示、弹确认）在表里写着；
 * 落盘是共同的。
 */
bindFields(assistantFields, () => persistAssistantPrefs());

// 「工具」页的分组筛选：只看某一组。
toolGroupSelect.addEventListener('change', () => {
  renderTools();
});

// —— 「工具」页的批量操作 ——

/**
 * 把一次批量改动落到界面上：重画清单（开关状态变了）并存盘。
 *
 * @param {'enabled'|'approval'} kind 改哪一项
 * @param {boolean|string} value 开关用布尔，审批等级用 'always' / 'ask'
 */
function applyToolBatch(kind, value) {
  const selected = [...selectedToolNames];
  if (!selected.length) return 0;
  if (kind === 'enabled') {
    disabledToolNames = applyBatchEnabled(selected, value, disabledToolNames);
  } else {
    allowAlwaysNames = applyBatchApproval(selected, value, allowAlwaysNames);
  }
  renderTools();
  persistAssistantPrefs();
  return selected.length;
}

// 「全选」：勾上就是选中当前筛选下看得见的那些，取消勾就是取消选中。
toolSelectAll.addEventListener('change', () => {
  const names = visibleToolNames();
  if (toolSelectAll.checked) for (const n of names) selectedToolNames.add(n);
  else for (const n of names) selectedToolNames.delete(n);
  // 行里的勾选框得跟着变，所以清单要重画一遍。
  renderTools();
  show(
    toolSelectAll.checked
      ? `已选中看得见的 ${names.length} 个工具`
      : `已取消选中看得见的 ${names.length} 个工具`
  );
});

// 批量开启：选中的工具重新回到 agent 的工具表里。
toolBatchEnable.addEventListener('click', () => {
  const n = applyToolBatch('enabled', true);
  if (n) show(`已开启 ${n} 个工具`);
});

// 批量关闭：关掉的工具 Miya 看不见，也不会去调。
toolBatchDisable.addEventListener('click', () => {
  const n = applyToolBatch('enabled', false);
  if (n) show(`已关闭 ${n} 个工具`);
});

// 批量审批等级：选中的工具要么进「以后不问」的名单，要么从名单里去掉。
toolBatchApproval.addEventListener('change', () => {
  const value = toolBatchApproval.value;
  if (!value) return;
  const n = applyToolBatch('approval', value);
  // 下拉框回到「批量设等级…」：不然同一个选项没法再选第二次。
  toolBatchApproval.value = '';
  if (!n) return;
  show(
    value === TOOL_APPROVAL.ALWAYS
      ? `已把 ${n} 个工具设成「以后不问」`
      : `已把 ${n} 个工具设成「每次询问」`
  );
});

// 抽屉：关掉它的三种方式——按钮、点遮罩、按 Esc。
toolDrawerClose.addEventListener('click', closeToolDrawer);
toolDrawerBackdrop.addEventListener('click', closeToolDrawer);
pluginDrawerClose.addEventListener('click', closePluginDrawer);
pluginDrawerBackdrop.addEventListener('click', closePluginDrawer);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!pluginDrawer.hidden) closePluginDrawer();
  else if (!toolDrawer.hidden) closeToolDrawer();
});

// 抽屉里的「启用」：关掉的工具 Miya 看不见，也不会去调。
toolDrawerEnabled.addEventListener('change', () => {
  const name = toolDrawer.dataset.toolName;
  if (!name) return;
  if (toolDrawerEnabled.checked) disabledToolNames.delete(name);
  else disabledToolNames.add(name);
  toolDrawerApproval.disabled = !toolDrawerEnabled.checked || toolDrawer.dataset.risk === 'read';
  const row = toolGroupsBox.querySelector(`li[data-tool-name="${name}"]`);
  row?.classList.toggle('off', !toolDrawerEnabled.checked);
  persistAssistantPrefs();
});

// 抽屉里的「审批等级」：以后不问的工具，用它的时候不再弹确认。
toolDrawerApproval.addEventListener('change', () => {
  const name = toolDrawer.dataset.toolName;
  if (!name) return;
  if (toolDrawerApproval.value === 'always') allowAlwaysNames.add(name);
  else allowAlwaysNames.delete(name);
  persistAssistantPrefs();
});

// ---------------------------------------------------------------------------
// API Key
// ---------------------------------------------------------------------------

/** 显示 key 的状态：只显示掩码，**永远不回显明文**。 */
function showKeyStatus(status_) {
  const configured = Boolean(status_?.configured);
  keyStatus.textContent = configured ? `已配置 ${status_.mask}` : '未配置';
  // data-configured 供目录摘要读：它要判断「有没有可用的 key」。
  keyStatus.dataset.configured = String(configured);
  refreshNavSummaries();
}

saveKeyBtn.addEventListener('click', async () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    show('请先填入 API Key');
    return;
  }
  showPending('保存中…');
  try {
    const result = await window.pet.setTtsApiKey(key);
    apiKeyInput.value = '';
    showKeyStatus({ configured: true, mask: result?.mask || '' });
    show('API Key 已保存');
  } catch (err) {
    show(`保存失败：${err?.message || err}`, 'error');
  }
});

clearKeyBtn.addEventListener('click', async () => {
  showPending('清除中…');
  try {
    await window.pet.setTtsApiKey('');
    apiKeyInput.value = '';
    showKeyStatus({ configured: false, mask: '' });
    show('API Key 已清除');
  } catch (err) {
    show(`清除失败：${err?.message || err}`, 'error');
  }
});

// ---------------------------------------------------------------------------
// 对话的 Key 与「它记住的事」
// ---------------------------------------------------------------------------

/**
 * 显示对话 key 的状态。
 *
 * `dedicated` 说明它是**单独配的**——没单独配就是沿用 MiniMax 的那个，
 * 这时要写清楚，否则用户以为「没配」就找不到地方填。
 */
function showLlmKeyStatus(status_) {
  const configured = Boolean(status_?.configured);
  llmKeyStatus.textContent = !configured
    ? '未配置'
    : (status_.dedicated ? `已配置 ${status_.mask}` : `沿用 MiniMax Key（${status_.mask}）`);
  llmKeyStatus.dataset.configured = String(configured);
  refreshNavSummaries();
}

saveLlmKeyBtn.addEventListener('click', async () => {
  const key = llmApiKeyInput.value.trim();
  if (!key) {
    show('请先填入对话用的 Key');
    return;
  }
  showPending('保存中…');
  try {
    const result = await window.pet.setLlmApiKey(key);
    llmApiKeyInput.value = '';
    showLlmKeyStatus({ configured: true, dedicated: true, mask: result?.mask || '' });
    show('对话 Key 已保存');
  } catch (err) {
    show(`保存失败：${err?.message || err}`, 'error');
  }
});

clearLlmKeyBtn.addEventListener('click', async () => {
  showPending('清除中…');
  try {
    await window.pet.setLlmApiKey('');
    llmApiKeyInput.value = '';
    showLlmKeyStatus({ configured: false, dedicated: false, mask: '' });
    show('对话 Key 已清除');
  } catch (err) {
    show(`清除失败：${err?.message || err}`, 'error');
  }
});

// ---------------------------------------------------------------------------
// 「它记住的事」
//
// 世代号：刷新与「删掉/清空」并发时，别把已经删掉的事实写回去。
// ---------------------------------------------------------------------------

let factsEpoch = 0;
// 写入进行中：这段时间里发起的刷新一律作废——
// 那时候主进程里的事实还没删完，拉回来的是旧的。
let factsWritePending = false;

/**
 * 重拉「它记住的事」。
 *
 * 用户在插件面板里聊天时，主进程会追加事实，而设置窗口收不到任何广播——
 * 不重拉的话，列表和计数都是陈的。
 */
async function refreshFacts() {
  if (factsWritePending) return;
  const epoch = factsEpoch;
  try {
    const state = await window.pet.getAssistantState();
    // 期间用户删掉了事实：这次拉回来的是旧事实，丢掉。
    if (epoch !== factsEpoch || factsWritePending) return;
    renderFacts(state?.chat?.facts || []);
  } catch {
    // 拉不到就先用页面上已有的，别把列表清空。
  }
}

/**
 * 忘掉一条。
 *
 * 先改界面再存盘：等磁盘写完才动界面，用户会以为按钮没反应。
 * 存盘失败就把真的那份拉回来——不能界面说没了、磁盘上还在。
 */
async function deleteFact(fact) {
  const next = currentFacts.filter((f) => f !== fact);
  factsEpoch += 1;
  factsWritePending = true;
  renderFacts(next);
  let failed = false;
  try {
    // 只写 facts：聊天记录（chat.messages）不受影响。
    await window.pet.saveAssistantPrefs({ chat: { facts: next } });
    show('忘掉了一条');
  } catch (err) {
    failed = true;
    show(`删除失败：${err?.message || err}`, 'error');
  } finally {
    factsWritePending = false;
    factsEpoch += 1;
  }
  // 存盘失败：把真的那份拉回来——不能界面说没了、磁盘上还在。
  // 必须在解除「写入进行中」之后拉：刷新会被正在进行的写入挡住。
  if (failed) void refreshFacts();
}

clearFactsBtn.addEventListener('click', async () => {
  showPending('清除中…');
  factsWritePending = true;
  factsEpoch += 1;
  try {
    await window.pet.saveAssistantPrefs({ chat: { messages: [], facts: [] } });
    renderFacts([]);
    show('它记住的事已经清空了');
  } catch (err) {
    show(`清除失败：${err?.message || err}`, 'error');
  } finally {
    factsWritePending = false;
    factsEpoch += 1;
  }
});

// ---------------------------------------------------------------------------
// 插件分区
//
// 「装了什么、开着哪些」是**应用级别**的开关，所以归设置窗口管。
// 插件**自己**的偏好（剪贴板助手的开关、天气的城市……）在插件页面里——
// 各管各的，这里不重复一份。
// ---------------------------------------------------------------------------

/** 最近一次拉到的插件清单（抽屉要按它对最新状态）。 */
let pluginList = [];

/**
 * 开/关一个插件。
 *
 * 抽屉里的开关与插件主进程走的是一条路：
 * 主进程说了算，界面只是把结果重画一遍。
 */
async function setPluginEnabled(id, enabled) {
  const result = await window.pet.setPluginEnabled(id, enabled);
  if (!result || result.ok !== true) {
    throw new Error(result?.message || '主进程拒绝了这次开关');
  }
  await refreshPlugins();
  await refreshAgentTools();
  syncPluginDrawer();
}

/** 开/关「这个插件接给 agent」。 */
async function setPluginAgentEnabled(id, enabled) {
  const result = await window.pet.setPluginAgentEnabled(id, enabled);
  if (!result || result.ok !== true) {
    throw new Error(result?.message || '主进程拒绝了这次开关');
  }
  // 清单也得跟上：抽屉按它重画，拿旧值会把刚拨的开关弹回去。
  pluginList = pluginList.map((p) => (p.id === id ? { ...p, agentEnabled: enabled } : p));
  await refreshAgentTools();
  syncPluginDrawer();
}

/**
 * 画插件清单。
 *
 * 行上**没有控件**：整行只负责「打开抽屉」——
 * 启用与「注册到 agent」都在抽屉里拨（插件行里塞开关，
 * 用户分不清「这里能直接开」和「这里只是看详情」）。
 */
function renderPlugins(list) {
  pluginListEl.textContent = '';
  pluginList = list;
  let on = 0;
  for (const p of list) {
    if (p.enabled) on += 1;

    const li = document.createElement('li');
    li.className = p.enabled ? 'plugin-row' : 'plugin-row off';
    // 整行是一个（键盘也能按的）按钮：它只有一个去处——抽屉。
    li.setAttribute('role', 'button');
    li.tabIndex = 0;
    // 带上 id：自动化要能指着某个插件点（它也方便用户用开发者工具查）。
    li.dataset.pluginId = p.id;

    const icon = document.createElement('span');
    icon.className = 'p-icon';
    icon.append(iconSvg(p.icon || 'plugin'));

    const text = document.createElement('span');
    text.className = 'p-text';
    const name = document.createElement('span');
    name.className = 'p-name';
    name.textContent = p.name || p.id;
    const desc = document.createElement('span');
    desc.className = 'p-desc';
    desc.textContent = p.description || '';
    text.append(name, desc);

    // 「内置 / 用户」：用户得一眼看出哪个是自己装的。
    const src = document.createElement('span');
    src.className = 'p-src';
    src.textContent = p.source === 'user' ? '用户' : '内置';

    li.append(icon, text, src);

    // 关掉的插件：行上标一下，不用点进去才知道。
    if (!p.enabled) {
      const state = document.createElement('span');
      state.className = 'p-state';
      state.textContent = '已关闭';
      li.append(state);
    }

    // 行尾的箭头：提示这行能点开（点开是看详情，不是开关）。
    const arrow = document.createElement('span');
    arrow.className = 'p-arrow';
    arrow.append(iconSvg('forward'));

    li.append(arrow);
    // 整行点开抽屉：看这个插件的详情。
    li.addEventListener('click', () => openPluginDrawer(p));
    li.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      openPluginDrawer(p);
    });
    pluginListEl.append(li);
  }
  setSummary('plugins', `${on}/${list.length}`);
}

/** 重新拉一次插件清单。 */
async function refreshPlugins() {
  let list = null;
  try {
    list = (await window.pet.listPlugins?.()) || [];
  } catch (err) {
    console.warn('[miya] 插件清单拉取失败：', err?.message);
    return;
  }
  // 插件名用来给「工具」页分组取标题。
  pluginNames = new Map(list.map((p) => [p.id, p.name || p.id]));
  renderPlugins(list);
  // 插件名变了，工具的分组标题也要跟着重画。
  renderTools();
}

/**
 * 重新拉一次工具清单。
 *
 * 插件的开关一拨，它提供的工具就进出 agent 的工具表——
 * 「工具」页得跟着重画，不然用户看的是一份过期清单。
 */
async function refreshAgentTools() {
  try {
    agentToolList = ((await window.pet.listAgentTools?.()) || []).filter((t) => t?.name);
  } catch (err) {
    console.warn('[miya] 工具清单拉取失败：', err?.message);
    return;
  }
  renderTools();
}

/**
 * 把插件的详情填进抽屉。
 *
 * 抽屉里的开关与插件自身的状态是**同一件事**：
 * 填进去的值必须是清单里的那份（插件可能刚被别处改过）。
 */
function fillPluginDrawer(p) {
  pluginDrawerName.textContent = p.name || p.id;
  pluginDrawerId.textContent = p.id;
  pluginDrawerSource.textContent = p.source === 'user' ? '用户' : '内置';
  pluginDrawerDesc.textContent = p.description || '（这个插件没有写介绍。）';

  pluginDrawerEnabled.checked = Boolean(p.enabled);
  // 没有工具也没有技能的插件没什么可接的——不给这个开关。
  pluginDrawerAgentField.hidden = !p.hasAgent;
  pluginDrawerAgent.checked = Boolean(p.agentEnabled);
  // 关掉的插件永远不接给 agent——这一格得是灰的。
  pluginDrawerAgent.disabled = !p.enabled;
  pluginDrawerAgentHint.textContent = p.enabled
    ? '接给 agent 之后，它的工具与技能才进 agent 的表。'
    : '插件关着时不接给 agent。';

  renderPluginCaps(p);
  void renderPluginAgentBits(p);
}

/** 抽屉里的「能力」表：这个插件能变成什么形态。 */
function renderPluginCaps(p) {
  pluginDrawerCaps.textContent = '';
  const caps = [
    ['自带页面', p.hasPage ? '有' : '没有'],
    ['桌面小部件', p.hasWidget ? '有' : '没有'],
  ];
  const keywords = Array.isArray(p.keywords) ? p.keywords.filter(Boolean) : [];
  if (keywords.length) caps.push(['搜索关键词', keywords.join('、')]);

  for (const [label, value] of caps) {
    const row = document.createElement('div');
    row.className = 'cap-item';
    const l = document.createElement('span');
    l.className = 'cap-label';
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'cap-value';
    v.textContent = value;
    row.append(l, v);
    pluginDrawerCaps.appendChild(row);
  }
}

/** 抽屉里「给 agent 的」那一段：它给了哪些工具、有没有技能说明。 */
async function renderPluginAgentBits(p) {
  pluginDrawerTools.textContent = '';
  const tools = Array.isArray(p.tools) ? p.tools : [];
  if (!tools.length) {
    const li = document.createElement('li');
    li.className = 'drawer-empty';
    li.textContent = '它没有给 agent 提供工具。';
    pluginDrawerTools.appendChild(li);
  } else {
    for (const t of tools) {
      const li = document.createElement('li');
      li.className = 'plugin-tool';

      const head = document.createElement('div');
      head.className = 'plugin-tool-head';
      const name = document.createElement('span');
      name.className = 'param-name';
      name.textContent = t.name;
      head.appendChild(name);
      if (t.label && t.label !== t.name) {
        const label = document.createElement('span');
        label.className = 'plugin-tool-label';
        label.textContent = t.label;
        head.appendChild(label);
      }
      const risk = document.createElement('span');
      risk.className = 'plugin-tool-risk';
      risk.textContent = RISK_SHORT[t.risk] || (t.risk ? String(t.risk) : '未知');
      head.appendChild(risk);
      li.appendChild(head);

      if (t.description) {
        const desc = document.createElement('p');
        desc.className = 'plugin-tool-desc';
        desc.textContent = String(t.description);
        li.appendChild(desc);
      }

      const inBlock = document.createElement('div');
      inBlock.className = 'plugin-tool-block';
      const inTitle = document.createElement('p');
      inTitle.className = 'plugin-tool-block-title';
      inTitle.textContent = '入参变量';
      inBlock.appendChild(inTitle);
      const inList = document.createElement('ul');
      inList.className = 'param-list';
      renderParamSchema(inList, t.parameters && typeof t.parameters === 'object' ? t.parameters : null);
      inBlock.appendChild(inList);
      li.appendChild(inBlock);

      const outBlock = document.createElement('div');
      outBlock.className = 'plugin-tool-block';
      const outTitle = document.createElement('p');
      outTitle.className = 'plugin-tool-block-title';
      outTitle.textContent = '出参说明';
      outBlock.appendChild(outTitle);
      const outText = document.createElement('p');
      outText.className = 'plugin-tool-output';
      const returns = String(t.returns || '').trim();
      outText.textContent = returns || '无';
      outBlock.appendChild(outText);
      li.appendChild(outBlock);

      pluginDrawerTools.appendChild(li);
    }
  }

  // 技能内容：读插件目录里的 skill.md 并显示。
  pluginDrawerSkill.textContent = '';
  const loading = document.createElement('p');
  loading.className = 'drawer-empty';
  loading.textContent = p.skill ? '正在读取 skill.md…' : '它没有技能说明。';
  pluginDrawerSkill.appendChild(loading);

  if (!p.skill) return;
  const currentId = p.id;
  let result = null;
  try {
    result = await window.pet.readPluginSkill?.(currentId);
  } catch (err) {
    result = { ok: false, error: String(err?.message || err) };
  }
  // 异步回来后如果抽屉已经切到别的插件了，就别覆盖。
  if (pluginDrawer.dataset.pluginId !== currentId) return;

  pluginDrawerSkill.textContent = '';
  const meta = document.createElement('p');
  meta.className = 'plugin-skill-meta';
  const name = result?.name || p.skill.name || '';
  const file = result?.file || p.skill.file || 'skill.md';
  meta.textContent = name ? `${name}（${file}）` : file;
  pluginDrawerSkill.appendChild(meta);

  if (p.skill.description) {
    const desc = document.createElement('p');
    desc.className = 'drawer-desc';
    desc.textContent = String(p.skill.description);
    pluginDrawerSkill.appendChild(desc);
  }

  const pre = document.createElement('pre');
  pre.className = 'plugin-skill-content';
  if (result?.ok) {
    pre.textContent = String(result.content || '');
  } else if (result?.error) {
    pre.textContent = `读取失败：${result.error}`;
  } else {
    pre.textContent = '没有可显示的内容。';
  }
  pluginDrawerSkill.appendChild(pre);
}

/** 打开插件抽屉：右边滑出来的那一张卡。 */
function openPluginDrawer(p) {
  // 两个抽屉不同时开着。
  closeToolDrawer();
  pluginDrawer.dataset.pluginId = p.id;
  fillPluginDrawer(p);
  pluginDrawerBackdrop.hidden = false;
  pluginDrawer.hidden = false;
}

/** 关抽屉。 */
function closePluginDrawer() {
  pluginDrawer.hidden = true;
  pluginDrawerBackdrop.hidden = true;
  pluginDrawer.dataset.pluginId = '';
}

/**
 * 抽屉开着的时候插件的状态变了：抽屉里的内容也得跟上。
 *
 * 不跟上的话，用户会看着一个没发生的状态（比如插件已经关了，
 * 抽屉里的「注册到 agent」还亮着）。
 */
function syncPluginDrawer() {
  const id = pluginDrawer.dataset.pluginId;
  if (!id || pluginDrawer.hidden) return;
  const p = pluginList.find((x) => x.id === id);
  if (p) fillPluginDrawer(p);
}

// 抽屉里的「启用」：关掉的插件不出现在面板的搜索结果里。
pluginDrawerEnabled.addEventListener('change', async () => {
  const id = pluginDrawer.dataset.pluginId;
  if (!id) return;
  const name = pluginDrawerName.textContent || id;
  const want = pluginDrawerEnabled.checked;
  try {
    await setPluginEnabled(id, want);
    show(want ? `「${name}」开起来了` : `「${name}」关掉了`);
  } catch (err) {
    pluginDrawerEnabled.checked = !want;
    show(`开关失败：${err?.message || err}`, 'error');
  }
});

// 抽屉里的「注册到 agent」：它的工具与技能接不接给 agent。
pluginDrawerAgent.addEventListener('change', async () => {
  const id = pluginDrawer.dataset.pluginId;
  if (!id) return;
  const name = pluginDrawerName.textContent || id;
  const want = pluginDrawerAgent.checked;
  try {
    await setPluginAgentEnabled(id, want);
    show(want ? `「${name}」接给 agent 了` : `「${name}」不再接给 agent`);
  } catch (err) {
    pluginDrawerAgent.checked = !want;
    show(`开关失败：${err?.message || err}`, 'error');
  }
});

// ---------------------------------------------------------------------------
// 系统分区
//
// 这一区的五项（开机自启、全局快捷键、鼠标穿透、边缘吸附、贴边隐藏）
// 全部由**主进程**说了算：界面不另存一份状态，只把主进程报上来的
// 状态显示出来，改动也只是转发过去。
// ---------------------------------------------------------------------------

/** 每个槽位一份状态：{ state, accelerator, error }。 */
const hotkeyStatus = {
  hotkey: { state: 'idle', accelerator: '', error: '' },
  panelHotkey: { state: 'idle', accelerator: '', error: '' },
};

/**
 * 每个槽位有没有收到过主进程推来的**带组合**的快捷键状态。
 *
 * 快捷键状态有两个来源：主进程的推送（实时）与 getState() 的快照（初始读数）。
 * 快照是**发起拉取那一刻**的值，可能比刚到的推送旧——
 * 收到过推送之后，快照就不再覆盖它。
 *
 * 只有**带组合**的推送才算数：那条推送才真的在更新快捷键状态。
 * 不带组合的推送若也置位，首个快照就再也写不进只读框了。
 */
const hotkeyStatusFromPush = { hotkey: false, panelHotkey: false };

/**
 * 用户改动开关的时刻。
 *
 * 用来保护「用户刚点的勾选框」：拉取回来的状态可能是**改动之前**的，
 * 套上去会把用户的选择闪回旧值。
 */
let systemEditEpoch = 0;

/**
 * 把主进程报上来的系统状态填进控件。
 *
 * `keepToggles` 表示「这次拉取是用户改动之前发起的」——
 * 那时四个开关的值是旧的，不能盖掉用户刚点的勾选框；
 * 快捷键状态与失败原因照常应用（它们不受本地改动影响）。
 */
function applySystemState(state, { keepToggles = false } = {}) {
  if (!state) return;
  if (!keepToggles) {
    autoLaunchBox.checked = Boolean(state.autoLaunch);
    clickThroughBox.checked = Boolean(state.clickThrough);
    edgeSnapBox.checked = state.edgeSnap !== false;
    dockEnabledBox.checked = Boolean(state.dockEnabled);
  }
  // 还没收到过推送时，快照是快捷键的唯一来源；
  // 收到过之后，快照里的值可能比推送旧，就不再用它了。
  if (!hotkeyStatusFromPush.hotkey) {
    if (typeof state.hotkey === 'string' && state.hotkey) {
      HOTKEY_FIELDS.hotkey.input.value = state.hotkey;
    }
    if (state.hotkeyStatus?.hotkey) hotkeyStatus.hotkey = state.hotkeyStatus.hotkey;
  }
  // 「唤醒输入框」那个**可以是空的**（空 = 不设），
  // 所以空串也要照写进去——否则清除之后框里还留着旧组合。
  if (!hotkeyStatusFromPush.panelHotkey) {
    if (typeof state.panelHotkey === 'string') {
      HOTKEY_FIELDS.panelHotkey.input.value = state.panelHotkey;
    }
    if (state.hotkeyStatus?.panelHotkey) {
      hotkeyStatus.panelHotkey = state.hotkeyStatus.panelHotkey;
    }
  }
  applyHotkeyStatus('hotkey');
  applyHotkeyStatus('panelHotkey');
  // 系统级失败的原因（开机自启写注册表失败之类）。
  // 「失败必须留痕 + 在界面上说得出来」那半的载体——只有终端日志用户看不见。
  if (state.lastError) {
    systemError.textContent = state.lastError;
    systemError.hidden = false;
  } else {
    systemError.textContent = '';
    systemError.hidden = true;
  }
  refreshNavSummaries();
}

/**
 * 重新拉一次主进程的系统状态。
 *
 * 切到「系统」分区、以及任何设置广播到达时都要拉：
 * 勾选框可能是在**别的窗口**里改的（托盘菜单里切穿透），
 * 而失败原因（lastError）只在主进程的状态里。
 */
async function refreshSystemState() {
  const epoch = systemEditEpoch;
  try {
    const state = await window.pet.getSystemState?.();
    // 拉取期间用户改了开关：这次拉回来的四个开关是旧值，
    // 别盖掉用户刚点的勾选框；其余（快捷键、失败原因）照常应用。
    applySystemState(state, { keepToggles: epoch !== systemEditEpoch });
  } catch {
    // 拉不到就保留页面上已有的值，别把界面清空。
  }
}

/**
 * 快捷键那一行的文字：按钮文案 + 说明行。
 *
 * 按槽位分别渲染：两个快捷键各说各的，状态也是各存各的。
 */
function applyHotkeyStatus(slotKey) {
  const field = HOTKEY_FIELDS[slotKey];
  const status = hotkeyStatus[slotKey];
  if (!field || !status) return;
  if (status.state === 'recording') {
    field.button.textContent = '请按下组合键…（Esc 取消）';
    field.hint.textContent = '按下 Ctrl / Alt / Shift 加一个键。';
    return;
  }
  field.button.textContent = status.accelerator ? field.setLabel : field.unsetLabel;
  if (status.state === 'error') {
    const reason = status.error || '这个组合不能用了';
    // 失败时要把「现在用的是哪个」一起写出来：
    // 只说失败不说保留了什么，用户得自己往上面那个框里找。
    //
    // 但**不能**说它「仍然有效」：主进程在**启动时**注册失败也会推来
    // state:'error' + 同一个组合，而那个组合根本没注册上——
    // 那样宣称「仍然有效」就是在骗人。
    // 「当前设置的组合」两种情形都成立（上面那个只读框显示的也是它）。
    field.hint.textContent = status.accelerator
      ? `${reason}。当前设置的组合：${status.accelerator}`
      : `${reason}。`;
    return;
  }
  if (status.state === 'ok' && status.accelerator) {
    field.hint.textContent = `已生效：${status.accelerator}`;
    return;
  }
  field.hint.textContent = field.emptyHint;
}

/**
 * 录快捷键：主进程接管按键捕获（before-input-event）。
 *
 * 两个快捷键共用这一个入口——一次只能录一个，
 * 主进程那边靠槽位名区分（按键捕获是全局的，不能同时录两个）。
 */
for (const [slotKey, field] of Object.entries(HOTKEY_FIELDS)) {
  field.button.addEventListener('click', async () => {
    if (hotkeyStatus[slotKey].state === 'recording') {
      try {
        const cancelled = await window.pet.cancelHotkeyRecording?.();
        // 主进程在系统控制器缺失时返回 false（**不抛**）：静默失败同样要说话。
        if (!cancelled) show('取消失败：系统还没准备好', 'error');
      } catch (err) {
        show(`取消失败：${err?.message || err}`, 'error');
      }
      return;
    }
    try {
      const started = await window.pet.recordHotkey?.(slotKey);
      // 主进程在系统控制器缺失时返回 false（**不抛**）——
      // 只在抛错时提示的话，点了没反应就是一次静默失败。
      if (!started) show('录制失败：系统还没准备好', 'error');
    } catch (err) {
      show(`录制失败：${err?.message || err}`, 'error');
    }
  });
}

/**
 * 清除「唤醒输入框」的快捷键（= 不设它）。
 *
 * 注销要由主进程做（渲染层碰不到全局快捷键），
 * 所以这里只递一个「请清除」的意图过去。
 */
HOTKEY_FIELDS.panelHotkey.clearButton.addEventListener('click', async () => {
  try {
    const ok = await window.pet.clearHotkey?.('panelHotkey');
    if (!ok) {
      show('清除失败：主进程拒绝了这次清除', 'error');
      return;
    }
    show('已清除输入框快捷键');
  } catch (err) {
    show(`清除失败：${err?.message || err}`, 'error');
  }
});

/**
 * 四个系统开关与它们的设置字段名。
 *
 * **一次只送被改的那一个字段**：全量送回会把用户没碰过的开关一起写回去。
 * 那不只是多余——它会真的把设置改坏：
 *
 * 1. 设置窗口刚打开、状态还没从主进程拉回来时，四个框全是 HTML 默认值；
 *    用户此刻点一下「鼠标穿透」，`edgeSnap` 的默认值就跟着被写回磁盘，
 *    边缘吸附被**静默**关掉。
 * 2. 托盘菜单改了穿透 → 广播 → 设置窗口的异步 `refreshSystemState()`
 *    还没回来之前，用户在设置窗口动另一个开关 → 全量写回会把托盘那次改动
 *    覆盖回旧值。
 *
 * 主进程是唯一的状态来源：这里只转发「用户改了什么」。
 */
const SYSTEM_TOGGLES = [
  [autoLaunchBox, 'autoLaunch'],
  [clickThroughBox, 'clickThrough'],
  [edgeSnapBox, 'edgeSnap'],
  [dockEnabledBox, 'dockEnabled'],
  [desktop3dBox, 'desktop3d'],
  [debugModeBox, 'debugMode'],
  [devtoolsEnabledBox, 'devtoolsEnabled'],
].filter(([box]) => box);

for (const [box, key] of SYSTEM_TOGGLES) {
  box.addEventListener('change', async () => {
    systemEditEpoch += 1;
    refreshNavSummaries();
    try {
      // 只送被改的那一个字段。
      await window.pet.saveSettings({ [key]: box.checked });
    } catch (err) {
      show(`保存失败：${err?.message || err}`, 'error');
    }
  });
}

growthEnabledBox?.addEventListener('change', async () => {
  try {
    await window.pet.saveSettings({ growthEnabled: growthEnabledBox.checked });
  } catch (err) {
    show(`保存失败：${err?.message || err}`, 'error');
  }
});

/** 把当前记着的家显示出来：地名、来源、查没查着。 */
async function refreshTravelHome() {
  if (!travelHomeValue) return;
  const home = (await window.pet?.travelGetHome?.()) || { mode: 'auto', name: '' };
  if (document.activeElement !== travelHomeValue) {
    travelHomeValue.value = home.mode === 'manual' ? home.name || '' : '';
  }
  if (!travelHomeHint) return;
  if (home.mode === 'manual') {
    travelHomeHint.textContent = home.name
      ? `家：${home.name}`
      : '还没查到，手动写一个地名。';
  } else {
    travelHomeHint.textContent = home.name
      ? `家：${home.name}（自动定位）`
      : '出门远近决定这一趟待多久：近的短，远的久。';
  }
}

travelHomeSave?.addEventListener('click', async () => {
  const name = (travelHomeValue?.value || '').trim();
  if (!name) {
    show('先写一个地名。', 'error');
    return;
  }
  try {
    await window.pet.travelSetHome({ mode: 'manual', name });
    await refreshTravelHome();
    show('家设置好了。');
  } catch (err) {
    show(`设置失败：${err?.message || err}`, 'error');
  }
});

travelHomeAuto?.addEventListener('click', async () => {
  try {
    await window.pet.travelSetHome({ mode: 'auto' });
    await refreshTravelHome();
    show('自动定位好了。');
  } catch (err) {
    show(`定位失败：${err?.message || err}`, 'error');
  }
});

async function init() {
  // 先挂监听再取数据：设置可能在读取期间就变了，漏掉的那次广播
  // 会让界面停在旧值上。
  window.pet.onSettingsChanged((s) => {
    if (!s) return;
    // 记下最近一次广播：init() 结束时要用它，而不是更旧的 getSettings 结果。
    pending = { ...(pending || {}), ...s };
    if (typeof s.modelId === 'string') {
      // 广播里的 modelId 是**屏幕上那个**形象。切换失败时它是回滚后的那个，
      // 与用户刚点的那个不是一回事——这时不能把下拉框拨回去，
      // 否则加载失败的形象永远选不中，也就永远删不掉。
      onScreenModelId = s.modelId;
      if (!failedModelId) setModel(s.modelId);
    }
    if (typeof s.scale === 'number') setRangeValue(rangeFields.scale, s.scale);
    if (typeof s.opacity === 'number') setRangeValue(rangeFields.opacity, s.opacity);
    // 主题：只认**不是自己刚改的那次**广播——否则用户点完就被弹回去。
    if (typeof s.theme === 'string' && s.theme !== themeSent) setTheme(s.theme);
    if (typeof s.mode === 'string' && s.mode !== modeSent) setMode(s.mode);
    if (typeof s.desktop3d === 'boolean') desktop3dBox.checked = s.desktop3d;
    if (typeof s.debugMode === 'boolean' && debugModeBox) debugModeBox.checked = s.debugMode;
    if (typeof s.devtoolsEnabled === 'boolean' && devtoolsEnabledBox) {
      devtoolsEnabledBox.checked = s.devtoolsEnabled;
    }
    if (typeof s.growthEnabled === 'boolean' && growthEnabledBox) {
      growthEnabledBox.checked = s.growthEnabled;
    }
    // 系统状态可能变了（比如开机自启写注册表失败、开关被回退）：
    // 广播里带的是**设置**，不是系统状态——重新拉一次才能拿到 lastError。
    //
    // 广播**不直接写勾选框**：那样一次早于用户点击的广播会把刚勾上的框闪回旧值。
    // 勾选框只有一处真相——主进程的状态（refreshSystemState 里带 epoch 保护）。
    void refreshSystemState();
    refreshNavSummaries();
  });

  // 快捷键状态：录制中 / 成功 / 失败。
  //
  // 推送带着**槽位名**：两个快捷键的状态从同一条通道上来，
  // 不知道说的是哪一个就会张冠李戴。
  window.pet.onHotkeyStatus?.((status) => {
    if (!status) return;
    const slotKey = status.slot;
    const field = HOTKEY_FIELDS[slotKey];
    if (!field) return;
    hotkeyStatus[slotKey] = {
      state: status.state,
      accelerator: status.accelerator || '',
      error: status.error || '',
    };
    if (status.accelerator) {
      // 闩**只在推送带着组合时**才置位：
      // 推送是快捷键状态的实时通道，收到过之后 getState() 的快照
      // 就不再覆盖它了（快照可能是发起拉取那一刻的旧值）。
      //
      // 但一条**不带组合**的推送（比如刚进录制态、还没录出组合）
      // 并没有在更新快捷键状态——它若也把闩置位，
      // 首个快照就永远写不进只读框，框会一直停在占位符「未设置」。
      hotkeyStatusFromPush[slotKey] = true;
      // 上面那个只读框显示的是「当前生效的组合」。
      // 推送里的 accelerator 就是当前生效的那一个——
      // 录制成功时旧的此刻已经被注销了，框里还留着它就是骗人。
      field.input.value = status.accelerator;
    } else if (status.state === 'idle') {
      // 「空闲」且没有组合 = 这个快捷键被清除了。
      // 这时框里的旧组合必须抹掉：它已经不生效了。
      hotkeyStatusFromPush[slotKey] = false;
      field.input.value = '';
    }
    applyHotkeyStatus(slotKey);
    refreshNavSummaries();
  });

  const [settings, models, assistantState, tts, llm, systemState, agentTools] = await Promise.all([
    window.pet.getSettings(),
    window.pet.listModels(),
    window.pet.getAssistantState(),
    window.pet.getTtsStatus(),
    window.pet.getLlmStatus(),
    // 系统状态拉不到不能拖垮整个初始化：拉不到就当没有系统状态，
    // 其余分区照常显示（Promise.all 一挂，设置窗口就停在半初始化状态）。
    //
    // 可选调用：preload 日后少了这个 API 时也不能**同步**抛
    // （`undefined.catch` 是 TypeError，正好抵消这里想要的容错）。
    Promise.resolve(window.pet.getSystemState?.()).catch(() => null),
    // 工具清单：拉不到就当没有可放行的工具，那一栏空着。
    Promise.resolve(window.pet.listAgentTools?.()).catch(() => []),
  ]);
  // 下拉框照填不误——它所在的分区是不是当前分区，与填充无关。
  // （改成「切到外观分区才填」会让 setModel 的竞态兜底失效，
  //   也会让 e2e 里那条「广播先于下拉框填充到达」的用例失守。）
  knownModels = models || [];
  for (const m of knownModels) {
    const opt = document.createElement('option');
    opt.value = m.id;
    // 导入的模型标一下：用户一眼能看出哪些是自己加的、哪些能删。
    const base = m.source === 'user' ? `${m.name}（导入）` : m.name;
    opt.textContent = m.id === failedModelId ? `${base}（加载失败）` : base;
    modelSelect.appendChild(opt);
  }
  // 音色：下拉框选常用音色（中文名），datalist 让自定义框里能查到 id。
  //
  // 下拉框**不能**用 datalist 代替：datalist 的候选弹层会按输入框当前的
  // 内容过滤，字段预填着当前音色 id 时，几十条里只显示前缀匹配的那几条——
  // 看着就像「音色没加上」。
  for (const v of tts?.voices || []) {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = v.label;
    voiceSelect.appendChild(opt);

    const item = document.createElement('option');
    item.value = v.id;
    item.label = v.label;
    voiceList.appendChild(item);
  }
  // 选项填好了：广播里的值比 getSettings 的结果新，优先用它。
  const latest = { ...settings, ...(pending || {}) };
  pending = null;
  setModel(latest.modelId);
  onScreenModelId = latest.modelId;
  setRangeValue(rangeFields.scale, latest.scale);
  setRangeValue(rangeFields.opacity, latest.opacity);
  desktop3dBox.checked = Boolean(latest.desktop3d);
  if (debugModeBox) debugModeBox.checked = Boolean(latest.debugMode);
  if (devtoolsEnabledBox) devtoolsEnabledBox.checked = Boolean(latest.devtoolsEnabled);
  if (growthEnabledBox) growthEnabledBox.checked = latest.growthEnabled !== false;
  // 主题清单要先到，下拉框才知道有哪些可选。
  themeList = (await window.pet.themes?.()) || [];
  fillThemeMenu();
  setTheme(latest.theme);
  setMode(latest.mode);
  // 工具清单要先到，「工具」页才能按来源分组画出来。
  agentToolList = (agentTools || []).filter((t) => t?.name);
  applyAssistantState(assistantState);
  // 助理状态拉不到时 applyAssistantState 会直接返回，
  // 音色那一栏就还是初始的样子——「当前生效」得照常显示。
  updateVoiceCurrent();
  applySystemState(systemState);
  showKeyStatus(tts);
  showLlmKeyStatus(llm);
  // 插件清单：目录上的「N/M」摘要要一开始就对。
  await refreshPlugins();
  await refreshTravelHome();
  refreshNavSummaries();
  // 落在默认分区（外观）。roving tabindex 也在这一步定下来。
  activateSection('appearance');
}

modelSelect.addEventListener('change', async () => {
  const requested = modelSelect.value;
  // 先给一个「进行中」的反馈：切换要等渲染层回执（最长 12 秒），
  // 期间状态栏不能是空的。
  showPending('切换中…');
  // 选中项变了：「删除」能不能点取决于它是不是导入的模型。
  updateDeleteEnabled();
  // 下拉框已经变了，摘要要跟着变。
  refreshNavSummaries();
  let result;
  try {
    // switchModel 现在**等渲染层的回执**：主进程拿到「模型真的上屏了」
    // 才算成功。加载失败时主进程会把磁盘上的 modelId 回滚到屏幕上
    // 那个形象，并在这里报告失败——不能先显示「已切换到 …」。
    result = await window.pet.switchModel(requested);
  } catch (err) {
    show(`切换失败：${err?.message || err}`, 'error');
    return;
  }
  if (!result || result.ok !== true) {
    // 被**更新的**请求顶掉：这不是失败，不该弹一条「切换失败」——
    // 后面那次请求的结论才是用户该看到的。
    // 也不能动下拉框：它已经停在用户最后选的那一项上，
    // 拨回去反而会让下拉框与屏幕上跑的形象对不上。
    if (result?.superseded) return;
    // 失败：**下拉框停在用户点的那个**，不拨回屏幕上的那个。
    //
    // 拨回去的代价是致命的：这个形象加载失败（模型文件坏了、格式不对），
    // 用户想删掉它，可它一旦被拨走就再也选不中——「删除」按钮删的是
    // 下拉框选中的形象，于是它永远删不掉。
    // Miya 仍然跑着上一个能用的形象，这一点由摘要和状态栏说清楚。
    if (result?.modelId) onScreenModelId = result.modelId;
    markFailedModel(requested);
    // 主进程回滚时会广播一次设置，而广播与这次 IPC 的回执谁先到**不保证**：
    // 广播先到的话下拉框已经被拨回屏幕上的那个形象了，这里拨回用户点的那个。
    setModel(requested);
    refreshNavSummaries();
    const onScreen = modelOptionLabel(onScreenModelId);
    show(
      `切换失败：${result?.error || '模型加载失败'}` +
        (onScreen ? `——{name} 仍是「${onScreen}」` : ''),
      'error'
    );
    return;
  }
  // 成功：请求了未知 id 时主进程会按注册表回退，
  // 这里必须把下拉框也拨回实际生效的那个。
  if (typeof result.modelId === 'string' && result.modelId !== requested) setModel(result.modelId);
  clearFailedModel();
  onScreenModelId = result.modelId || requested;
  const label = modelSelect.options[modelSelect.selectedIndex]?.text || requested;
  refreshNavSummaries();
  show(`已切换到 ${label}`);
});

/**
 * 导入一个 Live2D 模型。
 *
 * 复制模型文件是 IO 密集的（几十 MB 的贴图），期间必须有反馈：
 * 没有进度提示的话，界面看起来就像卡死了。
 */
importModelBtn.addEventListener('click', async () => {
  importModelBtn.disabled = true;
  showPending('导入中…');
  let result;
  try {
    result = await window.pet.importModel();
  } catch (err) {
    show(`导入失败：${err?.message || err}`, 'error');
    importModelBtn.disabled = false;
    return;
  }
  importModelBtn.disabled = false;

  // 上一次的逐个结果没有意义了，清掉。
  setImportReport('');

  // 用户在文件夹选择器里点了取消：不是错误，别弹红色提示。
  if (result?.canceled) {
    show('');
    return;
  }
  if (!result || result.ok !== true) {
    show(`导入失败：${result?.error || '未知原因'}`, 'error');
    setImportReport(flattenError(result?.error || '未知原因'));
    return;
  }
  // 批量导入（选了一个装着若干个模型的父文件夹）：
  // 一半成功一半失败是常态，把两件事分开说。
  if (result.batch) {
    await refreshModelOptions(result.models?.[0]?.id);
    refreshNavSummaries();
    const failed = result.failures || [];
    if (result.switched === false) {
      // 导入成功但没切过去：跟单个导入一样，把它留在选中项上，
      // 否则这个加载失败的形象就选不中、也删不掉了。
      markFailedModel(result.models?.[0]?.id);
      refreshNavSummaries();
    } else {
      clearFailedModel();
      onScreenModelId = result.models?.[0]?.id;
    }
    if (failed.length === 0) {
      show(`已导入 ${result.models.length} 个模型，并切换到 ${result.models[0]?.name || ''}`);
      return;
    }
    setImportReport(
      `${failed.length} 个模型没能导入：\n` +
        failed.map((f) => `· ${f.name}：${flattenError(f.error)}`).join('\n')
    );
    show(`已导入 ${result.models.length} 个模型，${failed.length} 个失败`);
    return;
  }
  // 注册表变了：重新拉一次，下拉框里才有新形象。
  await refreshModelOptions(result.model?.id);
  refreshNavSummaries();
  if (result.switched === false) {
    // 模型已经在库里，只是没切过去——这与「导入失败」是两件事，
    // 说混了会让用户去重复导入一遍。
    //
    // 切换失败的形象必须**留在下拉框选中项上**：用户多半正是想删掉它
    //（文件坏了、格式不对），拨走它就再也选不中、也就删不掉。
    markFailedModel(result.model?.id);
    refreshNavSummaries();
    show(`已导入 ${result.model?.name || ''}，但切换失败：${result.error || '未知原因'}`, 'error');
    return;
  }
  clearFailedModel();
  onScreenModelId = result.model?.id;
  show(`已导入并切换到 ${result.model?.name || ''}`);
});

/**
 * 删除一个导入的模型。
 *
 * 确认框在主进程弹（原生）：模型文件从用户数据目录里消失之后没法撤销，
 * 一次点击不该就删掉。
 */
deleteModelBtn.addEventListener('click', async () => {
  const id = modelSelect.value;
  const entry = knownModels.find((m) => m.id === id);
  if (!entry) {
    show('没有选中的形象。', 'error');
    return;
  }
  deleteModelBtn.disabled = true;
  let result;
  try {
    result = await window.pet.deleteModel(id);
  } catch (err) {
    show(`删除失败：${err?.message || err}`, 'error');
    updateDeleteEnabled();
    return;
  }
  if (result?.canceled) {
    updateDeleteEnabled();
    return;
  }
  if (!result || result.ok !== true) {
    show(`删除失败：${result?.error || '未知原因'}`, 'error');
    updateDeleteEnabled();
    return;
  }
  // 列表变了：重新拉。删掉的形象可能正是当前在用的那个，
  // 主进程已经把它切走了——它把现在该选哪个一并带回来了。
  //
  // 失败标记只在删掉的正是那个失败形象时撤销：别的形象被删掉，
  // 不该把它身上的「加载失败」标记也抹了。
  if (id === failedModelId) clearFailedModel();
  await refreshModelOptions(result.modelId);
  onScreenModelId = result.modelId;
  refreshNavSummaries();
  show(entry.source === 'user' ? `已删除 ${result.name || ''}` : `已移除 ${result.name || ''}`);
});

// 主进程导入/删除之后会通知：设置窗口据此刷新下拉框。
// 少了这一步，新导入的形象不会出现在列表里——
// 而主进程已经切过去了，用户看到的是「Miya 换了，列表里没有它」。
//
// 通知里带着「刷新后该选哪个」：刷新是异步的，而设置广播可能先到
// 也可能后到，把该选哪个一并告诉它，两条消息到达的先后就无所谓了。
window.pet.onModelsChanged?.((modelId) => {
  refreshModelOptions(modelId).catch(() => {});
});

// 导入进度：复制几十 MB 的贴图要一会儿，没有进度就像卡死了。
window.pet.onImportProgress?.((p) => {
  if (!p || p.phase !== 'copy') return;
  const pct = p.total > 0 ? Math.round((p.copied / p.total) * 100) : 0;
  showPending(`导入中… ${pct}%（${p.copied}/${p.total}）`);
});

// 三个滑块：拨一下就存。
//
// 总音量存在 assistant.json 的 sound.volume 里，不在 settings.json——
// 它是**助理**的偏好（提示音与 Miya 说话共用一个值）。
// 补丁只送 {sound:{volume}} 一层：mergePatch 会把 sound 里的字段
// 深一层合并，所以 sound.enabled 不会被这行抹掉。
for (const field of Object.values(rangeFields)) {
  field.el.addEventListener('input', () => {
    const v = Number(field.el.value);
    field.label.textContent = field.format(v);
    setRangeFill(field.el);
    void field.save(v).catch((err) => {
      show(`保存失败：${err?.message || err}`, 'error');
    });
  });
}

init().catch((e) => show(`加载失败：${e.message}`, 'error'));
