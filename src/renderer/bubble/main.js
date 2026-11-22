import { bindTheme } from '../ui/theme.js';
import { initPersonaName } from '../ui/persona.js';
import { iconSvg } from '../ui/icons.js';
import { levelIconName } from '../../shared/growth.js';

const bubble = document.getElementById('bubble');
const titleEl = document.getElementById('title');
const textEl = document.getElementById('text');
const actionsEl = document.getElementById('actions');

/**
 * Miya 的说话气泡。
 *
 * 气泡上画的东西分四类（主进程按 `kind` 送过来）：
 * - 一句完整的话（`onShow`）；
 * - **流式**的聊天回复（`onStreamOpen` → 一串 `onDelta` → `onStreamEnd`），
 *   文字一个字一个字冒出来；
 * - **审批卡**（`onCard`）：要用户点头，四个按钮；
 * - **选择卡**（`onCard`）：要用户挑一个，一串选项按钮。
 *
 * 后两种是**卡片**：不自动消失，而且能点。
 *
 * 这里只负责「显示什么」，不关心消息从哪来。
 */

/** 正在进行的流：null 表示没有。 */
let streamId = null;
/** 当前挂着的卡片 id：null 表示没有卡片在等。 */
let cardId = null;
/** 流式文本的追加节点：用文本节点比 `textContent +=` 快得多。 */
let streamNode = null;

// —— 尺寸上报 ——
//
// 流式时每个字都会来一次尺寸测量：每次都报的话，
// 窗口会被缩放几百次（又闪又卡）。所以要**节流**：
// 尺寸变化小于 2px 不报，距上次不足 80ms 也不报（攒着一起报）。

const MIN_SIZE_DELTA = 2;
const MIN_REPORT_INTERVAL_MS = 80;

let lastReported = { width: 0, height: 0 };
let lastReportAt = 0;
let pendingSize = null;
let reportTimer = null;

/** 把量出来的尺寸报给主进程。 */
function sendSize(size) {
  lastReported = size;
  lastReportAt = Date.now();
  // 攒着的那一档要作废：它比现在这档旧，
  // 迟一点发出去会让窗口**缩回去**（回复的尾巴被裁掉）。
  pendingSize = null;
  if (reportTimer) {
    clearTimeout(reportTimer);
    reportTimer = null;
  }
  window.bubble?.reportSize?.(size);
}

/**
 * 把内容尺寸报给主进程：窗口要按内容撑开。
 *
 * 必须等一帧再量：改完 DOM 立刻量，浏览器可能还没算完布局，
 * 量出来的是旧尺寸（窗口就会比内容小，文字被裁掉）。
 */
function reportSize(force = false) {
  requestAnimationFrame(() => {
    const rect = bubble.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    // body 的内边距是「影子与小尾巴的留白」：它在窗口**里面**，
    // 不是气泡的一部分——所以报尺寸时要分开报：
    // 主进程拿本体去摆位（留白不算「离 Miya 多远」），再把窗口撑大一圈。
    //
    // 数值从样式里读，别写死——改了 CSS 忘了改这里，气泡就会被切。
    const style = getComputedStyle(document.body);
    const size = {
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
      paddingLeft: parseFloat(style.paddingLeft) || 0,
      paddingRight: parseFloat(style.paddingRight) || 0,
      paddingTop: parseFloat(style.paddingTop) || 0,
      paddingBottom: parseFloat(style.paddingBottom) || 0,
    };
    const changed =
      Math.abs(size.width - lastReported.width) >= MIN_SIZE_DELTA ||
      Math.abs(size.height - lastReported.height) >= MIN_SIZE_DELTA;
    if (!changed) return;
    const now = Date.now();
    if (!force && now - lastReportAt < MIN_REPORT_INTERVAL_MS) {
      // 太快了：攒着，等一会儿一起报。
      pendingSize = size;
      if (!reportTimer) {
        reportTimer = setTimeout(() => {
          reportTimer = null;
          const next = pendingSize;
          pendingSize = null;
          if (next) sendSize(next);
        }, MIN_REPORT_INTERVAL_MS + 10);
      }
      return;
    }
    sendSize(size);
  });
}

/** 渲染一条完整的消息。 */
function render(message) {
  if (!message) {
    bubble.classList.add('hidden');
    return;
  }
  resetCard();
  bubble.classList.remove('hidden');
  bubble.classList.remove('streaming');
  bubble.dataset.kind = message.kind || 'say';
  titleEl.textContent = message.title || '';
  if (message.level) {
    const icon = document.createElement('span');
    icon.className = 'lv-icon';
    icon.append(iconSvg(levelIconName(message.level)));
    textEl.replaceChildren(icon, document.createTextNode(message.text || ''));
  } else {
    textEl.textContent = message.text || '';
  }
  reportSize(true);
}

/**
 * 渲染一张卡片（审批 / 选择）。
 *
 * 两种卡片都占同样的位置：标题 + 正文 + 一排按钮。
 * 差别只在按钮：审批是四个固定的决议，选择是模型给的几个选项。
 */
function renderCard(card) {
  resetCard();
  cardId = card?.id ?? null;
  const kind = card?.kind || 'say';
  bubble.classList.remove('hidden');
  bubble.dataset.kind = kind;
  titleEl.textContent = card?.title || '';
  if (kind === 'choice') {
    textEl.textContent = card?.question || '';
    renderOptions(card);
  } else {
    textEl.textContent = card?.text || '';
    renderApprovalButtons(card);
  }
  reportSize(true);
}

/**
 * 审批卡片的四个按钮。
 *
 * **四个按钮的语义不对称**：允许（这次放行）、拒绝（这次不给）、
 * 自动（本任务内同风险的后续操作都放行）、取消任务（整个任务停掉）。
 */
function renderApprovalButtons(card) {
  clearActions();
  const id = card?.id ?? null;
  if (!id) return;
  const buttons = [
    { decision: 'allow', text: '允许', title: '这一次放行' },
    { decision: 'deny', text: '拒绝', title: '这一次不给（模型会换条路）' },
    { decision: 'always', text: '自动', title: '本任务内，同风险的操作都自动放行' },
    { decision: 'cancel', text: '取消任务', title: '把这个任务停掉' },
  ];
  for (const item of buttons) {
    const button = document.createElement('button');
    button.textContent = item.text;
    button.title = item.title;
    button.dataset.decision = item.decision;
    button.addEventListener('click', () => {
      window.bubble?.respondCard?.({ id, answer: item.decision });
      cardId = null;
      clearActions();
    });
    actionsEl.append(button);
  }
}

/**
 * 选择卡片的选项按钮：一个选项一个按钮。
 *
 * 选项是模型给的原话：用户看到什么，回给后台的就是什么。
 */
function renderOptions(card) {
  clearActions();
  const id = card?.id ?? null;
  if (!id) return;
  for (const option of card?.options || []) {
    const button = document.createElement('button');
    button.textContent = option;
    button.dataset.choice = option;
    button.addEventListener('click', () => {
      window.bubble?.respondCard?.({ id, answer: option });
      cardId = null;
      clearActions();
    });
    actionsEl.append(button);
  }
}

/** 收走按钮行。 */
function clearActions() {
  actionsEl.textContent = '';
}

/** 把气泡恢复到「什么都没有」的状态。 */
function resetCard() {
  cardId = null;
  clearActions();
  streamId = null;
  streamNode = null;
}

/** 开一个流式消息（先是个空壳）。 */
function openStream(payload) {
  streamId = payload?.streamId ?? null;
  titleEl.textContent = payload?.title || '';
  textEl.textContent = '';
  // 流的正文会把卡片的正文顶掉：按钮要跟着收走。
  // 不然用户点的是「允许」，看到的却是另一段话——
  // 等于让用户批准一个他没看过的东西。
  cardId = null;
  clearActions();
  // 用文本节点追加：每次 `textContent +=` 都会把整段重新解析一遍。
  streamNode = document.createTextNode('');
  textEl.append(streamNode);
  bubble.classList.remove('hidden');
  bubble.classList.add('streaming');
  bubble.dataset.kind = payload?.kind || 'chat';
  reportSize(true);
}

/** 追加一段增量。 */
function appendDelta(payload) {
  if (payload?.streamId !== streamId) return; // 迟到的旧流
  if (!streamNode) return;
  streamNode.append(document.createTextNode(payload.delta || ''));
  reportSize();
}

/** 定稿。 */
function endStream(payload) {
  if (payload?.streamId !== streamId) return;
  if (typeof payload.text === 'string' && payload.text) textEl.textContent = payload.text;
  bubble.classList.remove('streaming');
  streamId = null;
  streamNode = null;
  reportSize(true);
}

/** 流被作废：把气泡收起来（半句话不该留在桌面上）。 */
function cancelStream(payload) {
  if (payload?.streamId !== streamId) return;
  bubble.classList.remove('streaming');
  bubble.classList.add('hidden');
  textEl.textContent = '';
  streamId = null;
  streamNode = null;
}

// 主题：跟着主进程推来的那一套变。
bindTheme(window.bubble);
// 静态文案里的「{name}」统统换成人设名（默认「Miya」）。
initPersonaName();

window.bubble?.onShow?.((message) => render(message));

window.bubble?.onStreamOpen?.((payload) => openStream(payload));
window.bubble?.onDelta?.((payload) => appendDelta(payload));
window.bubble?.onStreamEnd?.((payload) => endStream(payload));
window.bubble?.onStreamCancel?.((payload) => cancelStream(payload));

// 卡片：主进程说「有张卡片等你回话」（审批 / 选择）。
window.bubble?.onCard?.((payload) => renderCard(payload));

// 卡片办完了（无论点了哪个按钮）：按钮收走。
window.bubble?.onCardDone?.(() => {
  cardId = null;
  clearActions();
});

window.bubble?.onHide?.(() => {
  titleEl.textContent = '';
  textEl.textContent = '';
  bubble.classList.remove('streaming');
  bubble.classList.add('hidden');
  streamId = null;
  streamNode = null;
  cardId = null;
  clearActions();
  // 攒着的那一档尺寸要扔掉：气泡已经收起来了，再把它报出去
  // 会把窗口撑回收起前的大小（窗口比内容大一块）。
  pendingSize = null;
  if (reportTimer) {
    clearTimeout(reportTimer);
    reportTimer = null;
  }
});

// 气泡摆在 Miya 的哪一侧：小尾巴要朝那边指。
window.bubble?.onPlacement?.((placement) => {
  if (placement) bubble.dataset.placement = placement;
});

// 先注册监听器再报到：反过来主进程发来的消息会被丢弃。
window.bubble?.reportReady?.();

// 初始是空的：别让一个空壳泡留在桌面上。
bubble.classList.add('hidden');
