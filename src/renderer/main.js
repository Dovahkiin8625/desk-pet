import { createStage } from './pet/stage.js';
import { createSpineStage } from './spine/stage.js';
import { loadSpineModel, deriveSpineMotions } from './spine/model.js';
import { loadVideoModel } from './video/model.js';
import { applyLive2DCoreCompat } from './live2dCoreCompat.js';
import { loadManifest, resolveMotionSpec } from './pet/manifest.js';
import { loadPetModel, disposePetModel } from './pet/model.js';
import { disposeTexturesUnderPath } from './pet/texture.js';
import { attachInteraction } from './pet/interaction.js';
import { inDoubleTapWindow } from './pet/doubleTap.js';
import { createTapVoiceGate } from './pet/tapVoiceGate.js';
import { createSilhouette } from './pet/silhouette.js';
import { idleReaction } from './pet/behavior.js';
import { playWeatherEffect } from './pet/weatherEffect.js';
import {
  EVENT,
  applyEvent,
  boredomLevel,
  clampMood,
  createEmotionState,
  decayMood,
  eventRule,
  expressionNameFor,
  touch,
} from './pet/emotion.js';
import {
  playTap,
  playSpeech,
  playSuccess,
  playAlarm,
  playError,
  setAudioEnabled,
  setMasterVolume,
  getMasterVolume,
  getSpeechOutput,
  getSpeechStats,
  setMusicPlaying,
} from './pet/audio.js';
import { attachLipSync } from './pet/lipSync.js';
import { SCALE_STEP, clampScale, stepScale } from '../shared/viewport.js';
import { DEFAULT_VOLUME } from '../shared/volume.js';
import { decideTapVoice, TAP_VOICE_COOLDOWN_MS } from '../shared/tapVoice.js';
import { motionListForMenu } from '../shared/motions.js';
import { parseClipDirs } from '../shared/video.js';
import { PET_STATE } from '../shared/assistant.js';

window.__pet = {
  ready: false,
  modelLoaded: false,
  modelId: null,
  expressions: [],
  hitAreas: [],
  naturalSize: null,
  // 最近一次切换释放掉的纹理数量。0 表示「一个都没释放」——
  // 那是显存泄漏的信号，必须能从诊断面读到。
  lastReleasedTextures: 0,
  switchError: null,
  // 最近一次启动/加载失败的错误文本。null 表示没有失败过。
  error: null,
  // 交互诊断面：最近一次点击命中的语义区域、触发的表情名与动作 spec，
  // 以及当前视线跟随的目标点。null 表示「还没有发生过」。
  lastZone: null,
  lastExpression: null,
  lastMotion: null,
  // 最近一次点击的声音决定：'voice'（念台词）/ 'model'（模型自己出声）/ 'none'。
  lastTapDecision: null,
  // 认出过几次双击。双击才弹输入框（插件面板），单击是摸头。
  // 诊断面：测试要能断言「单击没有弹面板、双击才弹」。
  doubleTaps: 0,
  // 主进程推来的「声音池子」成分。
  tapVoice: null,
  focusPoint: null,
  // 最近一次拖拽**送出的一段**增量（相对上一次移动事件）。
  // 注意它只是最后一段，不代表整段拖拽的总量——
  // 窗口与光标是否脱节，要看 e2e 里「窗口位移」与「光标位移」的比较。
  lastDragDelta: null,
  // 空闲计时器的间隔（毫秒）。暴露出来，测试不必真的等 20 秒。
  idleMs: null,
  // 当前生效的缩放与透明度。缩放由渲染层应用，透明度由主进程
  // setOpacity 施加——这里只是把「现在是多少」暴露出来供测试断言。
  scale: 1,
  opacity: 1,
  // 当前的心情值与语义情绪。诊断面：测试要能断言「被摸头之后心情变好了」。
  mood: 0,
  emotion: 'neutral',
  // agent 是不是在干活。诊断面：测试要能断言「任务跑着的时候 Miya 在忙」。
  busy: false,
  // Miya 当前的状态（idle / thinking / working）。
  // 诊断面：测试要能断言「它是在想还是在动手」。
  state: 'idle',
  // 最近一次由**系统光标**轮询得到的窗口内坐标（与 focusPoint 分开：
  // focusPoint 是指针事件驱动的，既有断言依赖它的语义，不能被光标覆盖）。
  cursorPoint: null,
  // 语音诊断：收到几段语音、最近一段多少字节。
  speechCount: 0,
  lastSpeechBytes: 0,
  // 语音播放的统计（同时在播几段、同时最多到过几段）。
  // 「两次回复的语音叠在一起」只有这个计数能证伪：maxConcurrent 该是 1。
  speechStats: { speaking: 0, started: 0, finished: 0, maxConcurrent: 0 },
  // 当前总音量（0..1）。诊断面：测试要能断言「音量真的传到了渲染层」。
  volume: DEFAULT_VOLUME,
  // 音乐插件在不在放歌（主进程推过来的）。
  // 诊断面：测试要能断言「宠物窗口真的收到了音乐状态」。
  musicPlaying: false,
  // 语音输出接到了哪个节点（'masterGain' / 'destination' / null）。
  // 「Miya 说话也受音量控制」只有这一个可断言的出口。
  speechOutput: null,
  // 最近一次的口型幅度（0..1）：证明 beforeModelUpdate 钩子真的在驱动参数，
  // 而不只是「播放了一个音频」。
  mouthAmplitude: 0,
  // 形象的**可见矩形**（窗口内坐标）：窗口里真正画着角色的那一块。
  //
  // Miya 窗口是固定大小的画布，Live2D 贴图四周有透明留白，
  // 于是小模型的上半截窗口是空的。可见矩形告诉主进程
  // 「Miya 本体在哪」——夹紧位置、贴边停靠、气泡摆位都按它算，
  // 而不是按整块窗口算：小模型按窗口算就永远拖不到屏幕顶。
  contentRect: null,
  // 轮廓是否已经量出来（false = 还没量，判定一律退回旧行为）。
  silhouetteReady: false,
  // 「透明处不吃鼠标」当前是否生效。
  clickThrough: false,
  // Miya 天气特效（偶尔随机 / 插件里点「预览效果」）：哪种、何时开始、播过几阵。
  weatherEffect: { active: false, name: null, startedAt: 0, plays: 0 },
  // 这个点在不在形象上（null = 还没量出轮廓）。
  // 既是诊断面，也是测试的探针：可点击区域完全由它决定。
  isOnFigure: (x, y) => {
    const sil = currentSilhouette();
    return sil ? sil.contains(x, y) : null;
  },
};

let stage = null;
// Spine 的舞台：Live2D 跑在 pixi 6 上，Spine 官方运行时要 pixi 7，
// 两套 pixi 不能共存于同一份代码，所以 Spine 走**第二块画布**。
// 它按需创建：没人用 Spine 模型时，这块画布根本不存在。
let spineStage = null;
// 每块画布各有一个轮廓测量器：量的是**自己那块画布**的渲染结果。
let desktop3d = false;
let silhouette = null;
let spineSilhouette = null;
let currentModel = null;
let currentManifest = null;
// 轮廓刷新已经排队（同一帧只排一次）。
let silhouetteRefreshQueued = false;
// 「透明处不吃鼠标」当前是否生效。
let clickThroughActive = false;
// 正在拖拽：拖拽期间不改穿透状态（改了会把拖拽断掉）。
let isDragging = false;
// 指针还按着：按下到松开之间同样不改穿透状态。
let isPointerDown = false;
// 最近一次已知的指针位置（画布坐标）：拖拽结束后据此恢复穿透状态。
let lastPointer = null;
let userScale = 1;
// 滚轮缩放的待落盘值与「已排队」标记。
//
// 每滚一格就发一次 IPC 会让连续滚动又卡又抖：
// 本地先改（手感立刻跟手），攒到下一帧再一次性落盘。
let pendingScale = null;
let scaleSaveQueued = false;

// 上一次拖拽事件里光标的**屏幕**坐标。见 onDragMove 的说明：
// 增量必须在屏幕坐标系里算，否则窗口追着光标跑会把增量吃掉一半。
let lastPointerScreen = null;
// 启动失败时画在画布上的占位提示（用户看得见的失败）。
let failurePlaceholder = null;

// 切换请求序号：并发切换时只有最后一次请求允许提交到舞台，
// 否则「谁先加载完谁上屏」，屏幕上可能不是用户最后选的那个。
let switchSeq = 0;

// 切换串行化：同一时刻只允许一次加载在进行。
//
// pixi 的纹理缓存以 URL 为键，两次**并发**加载同一形象会拿到同一批
// Texture 实例（Texture.from 命中缓存就直接返回那个对象）。
// 先完成的那次一旦销毁自己的模型，就会把另一次正在用的纹理一起销毁——
// 胜出的模型变成「没有绑定纹理的空壳」，而 switchModel 仍然报告成功。
// 串行化之后任何时刻只有一个模型在被加载，不存在共享纹理。
let switchChain = Promise.resolve();

// ---------------------------------------------------------------------------
// 情绪系统
//
// 心情值与语义情绪都住在渲染层：表情与动作都在这边表演，
// 主进程只负责把「发生了什么」转成事件发过来。
// ---------------------------------------------------------------------------

let emotionState = createEmotionState();

// 最近几次点击的时间戳：用来判断「被连续猛点」。
//
// 只保留窗口内的点击：时间戳太老的直接丢掉，
// 否则数组会随着使用一直增长。
const tapTimes = [];

// 连续猛点的判定：2 秒内 3 次。
const SPAM_WINDOW_MS = 2000;
const SPAM_THRESHOLD = 3;

// 双击判定器住在**指针层**（pet/interaction.js）：它要看每一次抬手，
// 包括「已经不在形象上」的那些——摸头之后头会动，
// 刚才点中的像素可能已经不是形象了，判定留在这一层就会被丢掉。
//
// 这里只管双击**之后**做什么：弹出输入框（插件面板）。

// 刚点过 Miya 的一小段时间：窗口**保持可点**，别急着变成「不吃鼠标事件」。
//
// 摸头之后头会动，刚才点的那个像素可能已经不是形象了。
// Miya 窗口随即变成「不吃鼠标事件」，双击的第二下就丢了——
// 用户明明双击了，面板却永远不弹。
//
// 代价是这段时间里形象的透明处会挡住桌面的点击。宁可多挡一下，
// 也别把双击吃掉。
let lastTapAt = 0;

// 上一次落到的「无聊程度」（null / idle-long / timeout）。
// 只在**等级变化**时才换表情：否则每 30 秒检查一次就会把
// 同一张「难过脸」反复重播一遍。
let boredomEvent = null;

// 上一次做心情衰减的时间点。
let lastDecayAt = Date.now();

// 拖拽摇摆的 ticker 回调（null 表示当前没有在摇摆）。
let dragWobble = null;
/** 摇摆回调挂在哪块舞台上（摘的时候要摘对地方）。 */
let dragWobbleStage = null;

// 口型驱动的句柄（null 表示当前模型没有口型参数）。
let lipSync = null;

// ---------------------------------------------------------------------------
// 点 Miya 时的声音
//
// 池子里有两种东西：生成台词（设置里的音色念的）与模型自带的声音。
// **抽签在渲染层做**：静音模型声音的决定必须赶在动作启动之前——
// 第三方库是在 startMotion() 里同步读 config.sound 的，
// 而动作是点击那一刻同步触发的，主进程来不及回话。
//
// 主进程只负责把「池子里有什么」推过来（见 pet:tapVoice）。
// ---------------------------------------------------------------------------

/** 池子的成分。主进程没推过来之前按「什么都不出声」处理。 */
const tapVoice = {
  voiceEnabled: false,
  modelSound: false,
  lineCount: 0,
  cooldownMs: TAP_VOICE_COOLDOWN_MS,
};

/** 上一次念台词的时刻（null = 从来没念过）。用来做冷却。 */
let lastVoiceAt = null;

/**
 * 台词的闸门：押后一个双击窗口，双击来了就作废。
 *
 * 双击的第二下由指针层拦下（不进 onTap），所以作废只能在这儿做。
 */
const tapVoiceGate = createTapVoiceGate();

/**
 * 临时静音模型自带的声音。
 *
 * 第三方库（pixi-live2d-display）在 `startMotion()` 里**同步**读
 * `config.sound`——那行代码在第一个 await 之前，所以只要在触发动作
 * 前把它关掉、触发完立刻打开，这一次动作就没有声音。
 *
 * 只静音这一次，不动全局：用户模型挂在 idle 动作上的声音照旧。
 *
 * Cubism 2 与 Cubism 4 是两个互不共享的 bundle，各有各的 config
 * （见 live2dRuntime.js）——两个都要管。
 */
function withModelSoundMuted(fn) {
  const configs = [window.PIXI?.live2d?.config, window.__live2dCubism2?.config].filter(Boolean);
  const saved = configs.map((c) => c.sound);
  for (const c of configs) c.sound = false;
  try {
    fn();
  } finally {
    configs.forEach((c, i) => {
      c.sound = saved[i];
    });
  }
}

/**
 * 施加一个情绪事件：更新心情，必要时换上对应表情。
 *
 * 表情名一律走清单解析（expressionNameFor）：清单里没这个语义就返回 null，
 * 此时**不套表情**（spec §4.4 的降级规则），只保留动作与心情变化。
 */
function applyEmotion(event) {
  const rule = eventRule(event);
  emotionState = applyEvent(emotionState, event);
  window.pet.reportMood?.(emotionState.mood);
  window.__pet.mood = emotionState.mood;
  window.__pet.emotion = emotionState.emotion;
  if (!rule?.express) return;
  showEmotion(emotionState.emotion);
}

// ---------------------------------------------------------------------------
// **Miya 的状态机**
//
// 状态只有一个来源：它在做什么。
// 主进程说「在想」还是「在动手」，这边把它演成动作。
//
// **为什么不是一个「忙/不忙」的开关**：托腮沉思与搓手干活是两种样子，
// 混成一个开关，Miya 就只会一直做同一个动作——用户看两遍就麻木了。
// ---------------------------------------------------------------------------

/**
 * 每个状态配哪些动作（按 id / 名字 / 标签匹配）。
 *
 * **按名字找，不写死 id**：不同形象的编号不一样
 * （有的是 idle-think，有的是别的），但「思考/沉思」这一类都有。
 */
const STATE_CLIPS = {
  [PET_STATE.THINKING]: [/think/i, /思考|沉思|琢磨/, /thinking/i],
  [PET_STATE.WORKING]: [/busy/i, /忙碌|在忙|干活|工作/, /搓手|rub-hands/i],
};

/**
 * 状态动作的重播间隔（毫秒）。
 *
 * **为什么要重播**：动作是一次性的（播完就回待机），
 * 而任务可能跑几十秒——只播一次的话，后面又是一张干等着的脸。
 */
const STATE_MOTION_MS = 4000;

/** 现在是哪个状态。 */
let petState = PET_STATE.IDLE;

/** 正在重播状态动作的计时器。 */
let stateTimer = null;

/**
 * 找一个配得上这个状态的动作。
 *
 * **视频形象**有带名字的 clip（托腮沉思、搓手…），
 * **Live2D 与 Spine**只有动作组名——能对上就播，对不上就算了。
 *
 * 找不到就算了——没有这个动作的 Miya 照样有表情可看。
 */
function findStateClip(state) {
  const patterns = STATE_CLIPS[state] || [];
  const clips = Array.isArray(currentManifest?.clips) ? currentManifest.clips : [];
  for (const pattern of patterns) {
    const hit = clips.find((c) =>
      pattern.test(`${c?.id || ''} ${c?.label || ''} ${c?.semantic || ''}`)
    );
    if (hit) return hit;
  }
  // 动作组名也看一眼（Live2D / Spine）。
  const groups = Object.keys(currentManifest?.motionGroups || {});
  for (const pattern of patterns) {
    const hit = groups.find((g) => pattern.test(g));
    if (hit) return { id: hit };
  }
  // 「在动手」找不到就退到「在想」：有个动作总比没有强。
  if (state === PET_STATE.WORKING) return findStateClip(PET_STATE.THINKING);
  return null;
}

/** 播一次这个状态的动作。 */
function playStateMotion() {
  const clip = findStateClip(petState);
  if (!clip) return;
  playActionClip(clip.id);
}

/**
 * Miya 的状态变了（idle / thinking / working）。
 *
 * **状态是持续的**：agent 干活的这几十秒里，Miya 一直有个样子，
 * 用户才不会以为程序卡死。
 */
function setPetState(next) {
  const wanted = String(next || '').toLowerCase();
  const state = Object.values(PET_STATE).includes(wanted) ? wanted : PET_STATE.IDLE;
  if (state === petState) return;
  petState = state;
  window.__pet.state = state;
  window.__pet.busy = state !== PET_STATE.IDLE;
  if (stateTimer) {
    clearInterval(stateTimer);
    stateTimer = null;
  }
  if (state === PET_STATE.IDLE) return;
  playStateMotion();
  stateTimer = setInterval(playStateMotion, STATE_MOTION_MS);
}

/**
 * 模型点名的动作 clip（「你能做出的动作」表里的那个编号）。
 *
 * 视频形象：按 id 找到 clip，显式播（播完自动回待机）。
 * 其它类型：按组名试播一次，认不出来就算了——绝不报错。
 */
function playActionClip(actionId) {
  const id = typeof actionId === 'string' ? actionId.trim() : '';
  if (!id) return;
  if (currentManifest?.type === 'video') {
    const clip = Array.isArray(currentManifest?.clips)
      ? currentManifest.clips.find((c) => c.id === id)
      : null;
    if (!clip) return;
    window.__pet.lastClip = clip.id;
    try {
      currentModel?.motion(clip.id, 0)?.catch?.(() => {});
    } catch {
      /* 播不出来就算了 */
    }
    return;
  }
  window.__pet.lastClip = id;
  try {
    currentModel?.motion?.(id, 0)?.catch?.(() => {});
  } catch {
    /* ignore */
  }
}

/**
 * 直接换上某个语义情绪的表情。
 *
 * 与 applyEmotion 分开：助理那边来的事件已经带着**语义情绪**
 * （「惊讶」「开心」），不需要再走一遍「事件 → 情绪」的映射，
 * 也不该改动心情值——心情反映的是用户怎么对待 Miya。
 */
function showEmotion(emotion) {
  if (!emotion) return;
  emotionState = { ...emotionState, emotion };
  window.__pet.emotion = emotion;
  const name = expressionNameFor(currentManifest, emotion);
  // 视频形象没有脸：情绪只调心情值，不播任何 clip——
  // 想播「笑 / 拍手 / 跳舞」由模型自己按 id=label 点名（playActionClip）。
  if (!name || !currentModel?.expression) return;
  try {
    currentModel.expression(name)?.catch?.(() => {});
  } catch {
    /* 表情缺失时静默跳过 */
  }
}

/** 记录一次用户互动：重置「多久没人理」的计时。 */
function markInteraction() {
  emotionState = touch(emotionState);
}

/**
 * 右键菜单点了「动作」里的某一项。
 *
 * 菜单可能是按旧形象建的（切换形象期间）：不在当前清单里的组直接忽略；
 * index 按清单夹紧，越界的动作静默跳过。
 */
function playMenuMotion(group, index) {
  const model = currentModel;
  if (!model || model.destroyed || !model.motion) return;
  if (typeof group !== 'string' || !group) return;
  const count = currentManifest?.motionGroups?.[group];
  if (typeof count !== 'number' || count <= 0) return;
  const i = Math.min(Math.max(0, Number.isInteger(index) ? index : 0), count - 1);
  window.__pet.lastMenuMotion = { group, index: i };
  try {
    model.motion(group, i)?.catch?.(() => {});
  } catch {
    /* 动作缺失时静默跳过 */
  }
}

/**
 * 当前**可见**的那块画布。
 *
 * 两块画布都铺满窗口，坐标空间一致；但只有一块是可见的：
 * 隐藏的那块 getBoundingClientRect() 全是 0，偏移会算错。
 */
function activeCanvas() {
  if (currentModel?.__kind === 'miya3d') return currentModel.canvas;
  if (currentManifest?.type === 'spine') return spineStage?.canvas || stage?.app?.view;
  return stage?.app?.view;
}

/** 当前形象所在的那块画布的轮廓测量器。 */
function currentSilhouette() {
  return currentManifest?.type === 'spine' ? spineSilhouette : silhouette;
}

/** 当前形象所在的那块画布的舞台。 */
function activeStage() {
  return currentManifest?.type === 'spine' ? spineStage : stage;
}

/**
 * 让一块画布可见，另一块藏起来。
 *
 * 同一时刻只有一个形象在上屏：两个画布都可见的话，
 * 上层那块会挡住下层的模型，而下层的模型还在占着轮廓与命中区。
 */
function showStage(target) {
  const live2dCanvas = stage?.app?.view;
  const spineCanvas = spineStage?.canvas;
  if (live2dCanvas) live2dCanvas.style.display = target === spineStage ? 'none' : 'block';
  if (spineCanvas) spineCanvas.style.display = target === spineStage ? 'block' : 'none';
  // 轮廓的定时刷新只跑**可见**的那块：
  // 另一块还在离屏渲染 + 整块读像素（getImageData），纯浪费。
  if (target === spineStage) {
    silhouette?.stopAutoRefresh();
    spineSilhouette?.startAutoRefresh();
  } else {
    spineSilhouette?.stopAutoRefresh();
    silhouette?.startAutoRefresh();
  }
}

/**
 * 按需创建 Spine 的舞台（pixi 7 的第二块画布）。
 *
 * 没人用 Spine 模型时，这块画布根本不会被创建——
 * pixi 7 的运行时是几百 KB 的 bundle，不该让只用 Live2D 的用户下载。
 */
async function ensureSpineStage() {
  if (spineStage) return spineStage;
  const container = document.getElementById('stage');
  spineStage = await createSpineStage(container, {
    onFit: () => scheduleSilhouetteRefresh(),
  });
  window.__pet.spineStage = spineStage;
  spineSilhouette = createSilhouette({
    app: spineStage.app,
    onRefresh: (rect) => {
      if (currentSilhouette() !== spineSilhouette) return;
      refreshSilhouette(rect, spineSilhouette);
    },
  });
  spineSilhouette.startAutoRefresh();
  return spineStage;
}

/**
 * 画布在窗口里的偏移（CSS 像素）。
 *
 * 画布铺满窗口时它是 (0,0)，但不假设这一点：
 * 可见矩形要报给主进程，主进程拿它当**窗口内**坐标用。
 */
function canvasOffset() {
  const canvas = activeCanvas();
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left || 0, y: rect.top || 0 };
}

/**
 * 重新量一次可见轮廓，并把结果报给主进程。
 *
 * 量的是**渲染结果**里不透明的像素范围（见 pet/silhouette.js）：
 * 模型的自然包围盒把贴图四周的透明留白也算进去了，
 * 拿它当「Miya 有多大」就会一直差一截。
 */
function refreshSilhouette(rect = null, sil = currentSilhouette()) {
  if (!sil) return null;
  const measured = rect || sil.refresh();
  if (!measured) return null;
  const offset = canvasOffset();
  const visible = {
    x: measured.x + offset.x,
    y: measured.y + offset.y,
    width: measured.width,
    height: measured.height,
  };
  const prev = window.__pet.contentRect;
  window.__pet.contentRect = visible;
  window.__pet.silhouetteReady = true;
  // 只在**真的变了**的时候报给主进程：轮廓是定时刷新的，
  // 每次都报的话主进程会跟着反复落盘。
  //
  // 阈值取 2px：待机动画会让轮廓抖一两个像素，
  // 按亚像素报等于每三秒写一次磁盘。
  const changed =
    !prev ||
    Math.abs(prev.x - visible.x) > 2 ||
    Math.abs(prev.y - visible.y) > 2 ||
    Math.abs(prev.width - visible.width) > 2 ||
    Math.abs(prev.height - visible.height) > 2;
  if (changed) {
    // 报给主进程：它要拿这个矩形夹紧位置、贴边停靠、给气泡找位置。
    window.pet.reportVisibleRect?.(visible)?.catch?.(() => {});
  }
  return visible;
}

/**
 * 排一次轮廓刷新。
 *
 * 排到下一帧：离屏渲染不能插在 PIXI 自己的渲染循环中间，
 * 否则那一帧会花掉两次。
 */
function scheduleSilhouetteRefresh() {
  if (silhouetteRefreshQueued) return;
  silhouetteRefreshQueued = true;
  requestAnimationFrame(() => {
    silhouetteRefreshQueued = false;
    refreshSilhouette();
  });
  scheduleSettleRefreshes();
}

/**
 * 模型刚挂上时，参数还在从**静止姿势**淡入（Cubism 的淡入约一秒），
 * 那段时间量出来的轮廓是静止姿势的——比真正显示出来的宽得多
 * （ Haru 的静止姿势双手是张开的，比抱臂的显示姿势宽一倍）。
 *
 * 所以挂载后连着量几次，让轮廓跟上真正的姿势；
 * 之后交给定时刷新（模型待机时会小幅呼吸，轮廓会跟着挪）。
 */
const SETTLE_DELAYS_MS = [150, 400, 900, 1600];

let settleTimers = [];

function scheduleSettleRefreshes() {
  for (const timer of settleTimers) clearTimeout(timer);
  settleTimers = SETTLE_DELAYS_MS.map((delay) =>
    setTimeout(() => {
      refreshSilhouette();
    }, delay)
  );
}

/**
 * 「透明处不吃鼠标」的开关。
 *
 * Miya 窗口是一整块矩形，而 Windows 没有逐像素命中测试：
 * 形象上方那片透明留白照样把桌面的点击吃了。
 * 光标在透明处时把窗口设成「不吃鼠标事件」；
 * forward: true 让 mousemove 继续送进来，Miya 仍然能跟着光标转头，
 * 光标移回形象上时又能立刻恢复。
 */
function setClickThrough(next) {
  if (clickThroughActive === next) return;
  clickThroughActive = next;
  window.__pet.clickThrough = next;
  window.pet.setClickThrough?.(next)?.catch?.(() => {});
}

/**
 * 按指针位置更新穿透状态。
 *
 * @param {number} x 画布坐标
 * @param {number} y 画布坐标
 */
function updateClickThrough(x, y) {
  // 按着/拖拽期间不改：中途把窗口变成不吃鼠标事件的窗口，
  // 这一趟交互（点击与拖拽）会当场断掉。
  if (isDragging || isPointerDown) return;
  // 量不出轮廓就别乱来——宁可保持旧行为，也不要把 Miya 变成点不动。
  const sil = currentSilhouette();
  if (!sil?.isReady()) return;
  const onFigure = sil.contains(x, y);
  if (onFigure === null) return;
  // **刚点过**：先别把窗口变成「不吃鼠标事件」。
  //
  // 双击的第二下要是丢了，面板就永远弹不出来（见 lastTapAt 的说明）。
  // 只挡「变穿透」这一边：变回「可点」随时都可以。
  if (!onFigure && inDoubleTapWindow(lastTapAt)) return;
  setClickThrough(!onFigure);
}

/**
 * 记录一次点击，并判断是不是「被连续猛点」。
 *
 * 触发过一次就把计数清空：否则用户继续点的话每一下都会再气一次，
 * 那不是生气，那是卡死。
 */
function recordTap() {
  const now = Date.now();
  tapTimes.push(now);
  while (tapTimes.length > 0 && now - tapTimes[0] > SPAM_WINDOW_MS) tapTimes.shift();
  if (tapTimes.length >= SPAM_THRESHOLD) {
    tapTimes.length = 0;
    applyEmotion(EVENT.SPAM);
  }
}

/**
 * 拖拽时的钟摆摇摆：被拎在半空的挣扎感。
 *
 * 绕**脚下的锚点**转（模型的 anchor 是 [0.5, 1.0]），
 * 所以是「站着晃」而不是「整个人转圈」。
 */
function startDragWobble() {
  const target = activeStage();
  if (dragWobble || !target?.app?.ticker) return;
  const tick = () => {
    const model = currentModel;
    if (!model || model.destroyed) return;
    model.rotation = Math.sin((performance.now() / 1000) * 9) * 0.05;
  };
  target.app.ticker.add(tick);
  dragWobble = tick;
  // 摇摆挂在**开始拖拽时的那块舞台**上。拖拽途中换了形象，
  // 停止时再按「当前舞台」去摘就摘不掉了——那个回调会一直写着
  // 新形象的 rotation，模型被永久钉在摇摆上。
  dragWobbleStage = target;
}

/** 停止摇摆并把模型摆正。 */
function stopDragWobble() {
  if (!dragWobble) return;
  dragWobbleStage?.app?.ticker?.remove(dragWobble);
  dragWobble = null;
  dragWobbleStage = null;
  if (currentModel && !currentModel.destroyed) currentModel.rotation = 0;
}

/**
 * 设定用户缩放。
 *
 * 缩放**不直接作用在模型上**：主进程拿到新缩放后把窗口放大，
 * 画布随之变大，渲染层按画布重新适配模型。
 * 「模型永远在画布里」因此是构造上的保证——放多大都不会被切掉上半身。
 */
function setUserScale(next) {
  // 对齐到刻度再夹进区间：两份规则都在 shared/viewport.js 里，
  // 渲染层与设置窗口共用——漂移的后果是「滚到底了却不再变」。
  const clamped = clampScale(stepScale(next));
  if (clamped === userScale) return;
  userScale = clamped;
  window.__pet.scale = clamped;
  pendingScale = clamped;
  if (scaleSaveQueued) return;
  scaleSaveQueued = true;
  requestAnimationFrame(() => {
    scaleSaveQueued = false;
    const value = pendingScale;
    pendingScale = null;
    // invoke 返回 promise：窗口在滚动途中被拆掉时它会拒绝，
    // 渲染层没有全局 unhandledrejection 兜底——拒绝必须吃掉。
    window.pet.saveSettings?.({ scale: value })?.catch?.((err) => {
      console.warn('[miya] 缩放保存失败：', err?.message || err);
    });
  });
}

/**
 * 排队一次形象切换。
 *
 * 请求序号在**调用时**就取好：并发请求里只有最后取到序号的那个允许提交，
 * 先到的那些直接作废，连模型都不加载。
 *
 * `initial: true` 用于**启动时的首次挂载**：它的序号固定为 0，
 * 因此不会顶掉任何用户请求（用户请求的序号从 1 开始），
 * 但仍会被任何后来的用户请求顶掉——启动期间用户切了形象，
 * 该由用户的请求说了算。
 */
function mountModel(modelId, opts = {}) {
  const token = opts.initial ? 0 : ++switchSeq;
  const run = switchChain.then(
    () => doMountModel(modelId, token, opts.outfitId),
    () => doMountModel(modelId, token, opts.outfitId),
  );
  // 链条本身不能被拒绝打断：某一次切换失败不能卡死后面的切换。
  switchChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * 已解锁的动作 id（成长系统给的门禁集合）。
 *
 * null = 主进程还没送来（集合没到之前一律放行，别把 Miya 锁死）。
 */
let unlockedActions = null;

/** 某个动作现在能不能播。 */
function isActionUnlocked(id) {
  if (!unlockedActions) return true;
  return unlockedActions.includes(id);
}

/**
 * 加载并挂载一个形象（串行化后的实际执行体）。
 *
 * 顺序很重要：**先加载新模型，再销毁旧模型**。反过来的话中间会出现
 * 一帧空舞台，而且一旦新模型加载失败，旧模型也已经被销毁了——
 * 用户的 Miya 就彻底没了。
 */
async function doMountModel(modelId, token, outfitId) {
  // 还没开始就已经被更新的请求顶掉了：什么都不用做。
  if (token !== switchSeq) return null;

  // 注册表每次挂载都重读（loadManifest 内部做的事）：用户可能刚导入了一个新模型。
  let manifest = await loadManifest(modelId, undefined, { outfitId });
  const look = desktop3d && manifest.type === 'video' ? manifest.runtime3d ?? null : null;
  const signature = JSON.stringify(look);

  // 切换到**当前已挂载的同一个形象**时直接返回。
  // pixi 对已缓存的 URL 会返回同一个 Texture 实例，新旧模型因此共享同一批
  // 纹理对象；紧接着调用 disposeTextures 会把新模型自己的纹理销毁掉——
  // Miya 变成「没有绑定纹理的空壳」，而 switchModel 仍然报告成功。
  //
  // 服装不同就不是同一个形象：clip 是另一批文件，必须重新挂载。
  if (currentModel && signature === currentManifest?.characterSignature && manifest.id === currentManifest?.id && manifest.outfit === currentManifest?.outfit) {
    return currentModel;
  }

  if (look && currentModel?.__kind === 'miya3d') {
    try {
      if (!await currentModel.changeOutfit(look, () => token === switchSeq)) return null;
      Object.assign(currentManifest, {
        outfit: manifest.outfit, dir: manifest.dir, clipBase: manifest.clipBase,
        clips: manifest.clips, runtime3d: look, characterSignature: signature,
      });
      scheduleSilhouetteRefresh();
      return currentModel;
    } catch (error) {
      console.warn('[miya] 3D 换装失败，尝试同款视频', error);
    }
  }
  const isSpine = manifest.type === 'spine';
  const isVideo = manifest.type === 'video';
  // Spine 的舞台按需创建：只有真的要挂 Spine 模型时才建第二块画布。
  // 视频形象走 Live2D 那块画布（普通 Sprite，零额外运行时）。
  const target = isSpine ? await ensureSpineStage() : stage;

  let model;
  try {
    if (look && currentModel?.__kind !== 'miya3d') {
      const next = { ...manifest };
      try {
        const { createDesktop } = await import('./miya3d/desktop.js');
        model = await createDesktop(next, target.app, look);
        manifest = next;
      } catch (error) {
        console.error('[miya desktop]', error);
      }
    }
    manifest.characterSignature = model ? signature : 'null';
    model ??= isSpine
      ? await loadSpineModel(manifest, target)
      : isVideo
        ? await loadVideoModel(manifest, { isUnlocked: isActionUnlocked })
        : await loadPetModel(manifest);
  } catch (err) {
    // 加载失败时旧模型仍挂在舞台上，用户不会看到 Miya 凭空消失。
    // 但失败的加载可能已经把纹理塞进了全局缓存，必须清掉，
    // 否则反复失败的切换会不断堆积显存。
    if (!isSpine && !isVideo) {
      disposeTexturesUnderPath(`${manifest.base || '/assets/models'}/${manifest.id}/`);
    }
    throw err;
  }

  // Spine 的动作是**具名**的，语义键按名字映射到动画（清单里没写死）。
  if (isSpine) {
    const derived = deriveSpineMotions(model.__animations || []);
    manifest.motions = { ...derived.motions, ...(manifest.motions || {}) };
    manifest.motionGroups = { ...derived.motionGroups, ...(manifest.motionGroups || {}) };
  }

  // 缩放每次挂载时重读：userScale 是启动时抓的，
  // 用户在设置里改过缩放后再切换形象，新模型必须用新缩放。
  //
  // 这一句必须放在**提交之前**：提交段（销毁旧模型 → 挂载新模型 → 更新状态）
  // 要保持整体同步，中途 await 会让并发请求插进来，导致舞台上同时挂着两个模型。
  const settings = await window.pet.getSettings();
  if (typeof settings?.scale === 'number') userScale = settings.scale;

  // 加载期间可能又发起了新的切换——过期请求直接放弃，不要动舞台。
  if (token !== switchSeq) {
    disposePetModel(model);
    return null;
  }

  let released = 0;
  if (currentModel) {
    // 先把旧模型摘出舞台：它马上要被销毁，留在渲染列表里只会
    // 让渲染循环去访问已经释放的纹理。
    if (currentModel.parent) currentModel.parent.removeChild(currentModel);
    // 口型驱动也要拆：它闭包引用着旧模型的 coreModel，
    // 不拆的话旧模型销毁后仍会被每帧回调碰到。
    lipSync?.detach();
    lipSync = null;
    released = disposePetModel(currentModel);
    currentModel = null;
  }
  window.__pet.lastReleasedTextures = released;

  target.app.stage.addChild(model);
  // 同一时刻只有一块画布可见：模型所在的画布显示，另一块藏起来。
  showStage(target);
  if (model.__kind === 'miya3d') model.activate();
  // 口型驱动挂在**新模型**上：模型没有口型参数时 attachLipSync 返回 null，
  // 整个功能静默关闭。
  lipSync = attachLipSync(model);
  const fit = target.fitModel(model, manifest);
  currentModel = model;
  currentManifest = manifest;
  // 模型上屏了：启动失败时画的那块占位提示该撤掉了。
  removeFailurePlaceholder();

  // manifest.id 是注册表里的 id：未知的 modelId 会在 loadManifest 里
  // 回退到注册表首个形象，这里直接把回退后的 id 呈现出来。
  window.__pet.modelId = manifest.id;
  window.__pet.modelLoaded = true;
  // window.__pet.expressions = 模型**原始**表情名列表（如 Haru 的 F01..F08）
  // 语义映射（happy/angry/...）在 window.__pet.manifest.expressions 里。
  // 两者不要混淆：交互层要语义，测试与诊断要原始名。
  window.__pet.expressions = manifest.availableExpressions || [];
  // 命中区同样要跟着新模型重读——沿用旧模型的命中区会让点击落在
  // 新模型身上却不触发任何反应。
  window.__pet.hitAreas = Object.keys(model.internalModel?.hitAreas || {});
  window.__pet.naturalSize = { w: fit.naturalWidth, h: fit.naturalHeight };
  window.__pet.model = model;
  window.__pet.manifest = manifest;
  // 把这个形象有哪些动作报给主进程：右键菜单的「动作」子菜单按它填
  window.pet?.reportMotions?.(motionListForMenu(manifest));
  // 把这个形象有哪些 clip 报给主进程：提示词「你能做出的动作」按它列——
  // 模型点名的编号只认这张表，报空 = 这份提示词里不列任何动作。
  window.pet?.reportClips?.(
    manifest.type === 'video' && Array.isArray(manifest.clips)
      ? manifest.clips.map((c) => ({
          id: c.id,
          label: c.label,
          dirs: parseClipDirs(c.file),
          semantic: c.semantic || '',
          loop: c.loop === true,
        }))
      : []
  );
  return model;
}

/**
 * 启动失败时画在画布上的占位提示。
 *
 * 失败必须**看得见**：渲染层的 console.* 不进终端，用户在 `npm start` 里
 * 只看到一份干净的日志和一个全透明的空窗口——完全不可见的失败。
 * 除了报告给主进程（终端里有痕迹），画一块占位提示，
 * 让「Miya 没出来」这件事在桌面上也有个解释。
 */
function showFailurePlaceholder(message) {
  removeFailurePlaceholder();
  try {
    const PIXI = window.PIXI;
    if (!PIXI || !stage?.app) return;
    // 占位提示画在 Live2D 那块画布上：那块画布得是可见的。
    showStage(stage);
    const box = new PIXI.Graphics();
    box.beginFill(0x2a2a36, 0.92).drawRoundedRect(24, 150, 252, 180, 12).endFill();
    box.lineStyle(2, 0xd06a6a).drawRoundedRect(24, 150, 252, 180, 12);
    const title = new PIXI.Text('模型加载失败', { fontSize: 20, fill: 0xffd7d7, align: 'center' });
    title.anchor.set(0.5, 0);
    title.position.set(150, 176);
    const detail = new PIXI.Text(String(message || '').slice(0, 120), {
      fontSize: 12,
      fill: 0xcfcfd8,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: 220,
    });
    detail.anchor.set(0.5, 0);
    detail.position.set(150, 212);
    stage.app.stage.addChild(box, title, detail);
    failurePlaceholder = [box, title, detail];
  } catch (err) {
    // 占位图画不出来也不能让启动崩掉：失败已经报告给主进程了。
    console.warn('[miya] 失败占位绘制失败：', err?.message || err);
  }
}

function removeFailurePlaceholder() {
  if (!failurePlaceholder) return;
  for (const node of failurePlaceholder) {
    try {
      node.parent?.removeChild(node);
      node.destroy?.({ children: true });
    } catch {
      /* ignore */
    }
  }
  failurePlaceholder = null;
}

/**
 * 注册渲染层的推送频道监听器。
 *
 * 必须在第一次 mountModel **之前**调用：Electron 的 webContents.send
 * 对尚未注册监听器的渲染层是**丢弃**而不是排队。启动期间
 * （首次 mountModel 要加载 model3.json + moc3 + 2048² 贴图，约 0.5~2 秒）
 * 发出的切换请求与设置广播会凭空消失：磁盘写着 Natori、
 * 下拉框显示 Natori，桌面上跑的还是 Haru。
 */
function registerChannels() {
  // 主进程请求切换形象（pet:modelSwitchRequest）。
  // 这是既有的唯一切换入口，不另开 IPC 通道。
  window.pet.onModelSwitchRequest(async (modelId, requestId, outfitId) => {
    try {
      const mounted = await mountModel(modelId, { outfitId });
      if (mounted === null) {
        // 被**更新的**请求顶掉了：这一次没有上屏，交给那一次请求回报结果。
        window.pet?.reportModelSwitchResult?.({
          requestId,
          ok: false,
          superseded: true,
          modelId: currentManifest?.id || null,
          outfitId: currentManifest?.outfit || '',
        });
        return;
      }
      window.__pet.switchError = null;
      // 回报主进程：**必须**让它知道模型真的上屏了。
      // 没有回执的话，主进程无法知道该落盘哪个 id——
      // 磁盘上的 modelId 会指向一个没上屏的形象，
      // 而设置窗口还会若无其事地显示「已切换到 …」。
      window.pet?.reportModelSwitchResult?.({
        requestId,
        ok: true,
        modelId: currentManifest?.id || modelId,
        outfitId: currentManifest?.outfit || '',
      });
    } catch (err) {
      const message = String(err?.message || err);
      window.__pet.switchError = message;
      // 屏幕上**一个模型都没有**时，必须画一块占位提示：
      // 启动期的用户请求可能顶掉了首次挂载，若它又失败，窗口就是一个
      // 全透明的空矩形——用户看不到任何解释。
      if (!currentModel) showFailurePlaceholder(message);
      // 失败也要回报：主进程要把磁盘上的 modelId 回滚到**屏幕上那个**形象，
      // 设置窗口要显示失败而不是「已切换到 …」（spec §4.5 第 4 步）。
      window.pet?.reportModelSwitchResult?.({
        requestId,
        ok: false,
        modelId: currentManifest?.id || null,
        outfitId: currentManifest?.outfit || '',
        error: message,
      });
    }
  });

  // 设置窗口改了缩放/透明度，主进程会把新设置广播过来。
  // 缩放要在这里立刻重新适配：切换形象走的是 mountModel，
  // 而只改缩放时并没有换模型，不重新适配的话画面不会变。
  window.pet.onSettingsChanged((s) => {
    if (!s) return;
    if (typeof s.desktop3d === 'boolean' && desktop3d !== s.desktop3d) {
      desktop3d = s.desktop3d;
      if (currentManifest?.id === 'miya') {
        mountModel('miya', { outfitId: currentManifest.outfit }).catch(error => console.error('[miya desktop]', error));
      }
    }
    if (typeof s.scale === 'number' && s.scale !== userScale) {
      // 只有缩放**真的变了**才重新适配：广播带的是完整设置对象，
      // 拖动**透明度**滑块时 scale 也在里面，不比较就会每次都白白 fit 一次。
      //
      // 滚轮缩放时本地已经先改过 userScale（见 setUserScale），
      // 所以这里只在**外部**（设置窗口）改了缩放时才会走到。
      userScale = s.scale;
      window.__pet.scale = userScale;
      if (currentModel && currentManifest) {
        activeStage()?.fitModel(currentModel, currentManifest);
      }
    }
    if (typeof s.opacity === 'number') {
      // 透明度实际由主进程 setOpacity 施加在宠物窗口上，
      // 这里只是把生效值记到诊断面上。
      window.__pet.opacity = s.opacity;
    }
  });

  // —— 桌面助理的事件 ——
  // 情绪：主进程那边发生了「提醒到了」「太热了」之类的事。
  window.pet.onEmotion?.((emotion, moodDelta, action) => {
    // 心情值可以跟着动一点（比如任务完成让 Miya 也开心）。
    if (typeof moodDelta === 'number' && moodDelta !== 0) {
      emotionState = { ...emotionState, mood: clampMood(emotionState.mood + moodDelta) };
      window.__pet.mood = emotionState.mood;
      window.pet.reportMood?.(emotionState.mood);
    }
    if (emotion) showEmotion(emotion);
    // 模型点名的动作放在最后播：它盖过情绪 clip，正是「模型自主决定」该有的优先级。
    if (action) playActionClip(action);
  });

  // Miya 的忙闲状态：agent 干活的时候演一个「在想」或「在动手」的样子。
  window.pet.onState?.((state) => {
    setPetState(state);
  });

  // 右键菜单点了「动作」里的某一项：播放它。
  window.pet.onPlayMotion?.((group, index) => {
    playMenuMotion(group, index);
  });

  // 送礼：播 Miya 送东西的那一段。
  window.pet.onPlayClip?.((id) => {
    playActionClip(id);
  });

  // 成长系统解锁了新的动作：记住集合，待机池与播放门禁都按它来。
  window.pet.onGrowthActions?.((ids) => {
    unlockedActions = Array.isArray(ids) ? ids : null;
  });

  // 合成好的语音：播放它，并用响度包络驱动口型。
  window.pet.onSpeak?.((audio, mime, id) => {
    if (!audio) {
      // 没有音频可播：**也得回报**——主进程在等这个信号，
      // 不回报的话它会一直等到兜底超时才放答案。
      window.pet.reportSpeechEnded?.(id);
      return;
    }
    // IPC 传过来的是 Uint8Array；字节序由 StructuredClone 保证。
    const bytes = audio instanceof Uint8Array ? audio : new Uint8Array(audio);
    window.__pet.speechCount += 1;
    window.__pet.lastSpeechBytes = bytes.length;
    void playSpeech(bytes, (amplitude) => {
      lipSync?.setAmplitude(amplitude);
      window.__pet.mouthAmplitude = amplitude;
    })
      .then(() => {
        // 播完之后才拿得到：连接是在 decodeAudioData 之后才做的。
        window.__pet.speechOutput = getSpeechOutput();
      })
      .catch((err) => {
        console.warn('[miya] 语音播放失败：', err?.message || err);
      })
      .finally(() => {
        // 播完了（或者压根没播成）：回报主进程。
        // **失败也要回报**——不然主进程会一直等到兜底超时才放答案。
        window.__pet.speechStats = getSpeechStats();
        window.pet.reportSpeechEnded?.(id);
      });
  });

  // 提示音：待办完成、提醒响起之类的界面反馈。
  window.pet.onSound?.((name) => {
    if (name === 'success') playSuccess();
    else if (name === 'alarm') playAlarm();
    else if (name === 'error') playError();
    else if (name === 'tap') playTap();
  });

  // 音效总开关（设置窗口改的）。
  window.pet.onSoundEnabled?.((enabled) => setAudioEnabled(enabled));

  // 「点 Miya 时的声音」池子的成分：主进程推过来，渲染层照着抽签。
  window.pet.onTapVoice?.((payload) => {
    if (!payload) return;
    tapVoice.voiceEnabled = Boolean(payload.voiceEnabled);
    tapVoice.modelSound = Boolean(payload.modelSound);
    tapVoice.lineCount = Number(payload.lineCount) || 0;
    if (Number.isFinite(payload.cooldownMs)) tapVoice.cooldownMs = payload.cooldownMs;
    window.__pet.tapVoice = { ...tapVoice };
  });

  // 总音量：主进程把它推过来。
  window.pet.onVolume?.((v) => {
    if (typeof v !== 'number') return;
    window.__pet.volume = setMasterVolume(v);
  });

  // 音乐插件在不在放歌：切 clip 时按它折半原声。
  window.pet.onMusicPlaying?.((playing) => {
    window.__pet.musicPlaying = setMusicPlaying(playing);
  });

  // Miya 天气特效：偶尔随机 / 天气插件里点了「预览效果」。
  window.pet.onWeatherEffect?.((effect) => {
    if (!effect) return;
    playWeatherEffect(effect);
  });

  // 系统光标位置：主进程以 10Hz 轮询发过来（窗口内坐标）。
  //
  // 只在光标**不在 Miya 窗口里**时才驱动视线：
  // 光标在窗口内时，指针事件（pointermove）已经在管这件事了，
  // 两边同时驱动会让视线在两个目标之间来回跳。
  window.pet.onCursorPoint?.((p) => {
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return;
    window.__pet.cursorPoint = { x: p.x, y: p.y };
    const canvas = activeCanvas();
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    // 主进程发的是**窗口内**坐标；画布未必铺满窗口（rect.left/top 不为 0）。
    // 换算成画布坐标再判断「光标在不在 Miya 身上」——
    // 与指针事件那条路径（interaction.js 的 local()）保持同一套坐标。
    const x = p.x - rect.left;
    const y = p.y - rect.top;
    const inside = x >= 0 && x <= rect.width && y >= 0 && y <= rect.height;
    if (inside) {
      // 光标在窗口里：按它落在形象上还是透明处，决定窗口吃不吃鼠标事件。
      //
      // 这条路径是「透明处穿透」的**兜底**：窗口不吃鼠标事件时，
      // 指针事件可能收不到，但主进程的光标轮询照样在跑，
      // 于是 Miya 不会出现「点不动」。
      updateClickThrough(x, y);
      return;
    }
    if (!currentModel?.focus) return;
    try {
      // model.focus 吃的是画布/世界坐标，与指针路径传的是同一个空间。
      currentModel.focus(x, y);
    } catch {
      /* ignore */
    }
  });
}

async function boot() {
  // 显示层是 Cubism 4 时代的、Core 是 Cubism 6 的：先把它们对上话，
  // 否则模型加载得到、渲染时却炸（见 live2dCoreCompat.js）。
  applyLive2DCoreCompat();
  const container = document.getElementById('stage');
  // 每次重新适配模型都要重新量可见轮廓：形象在画布里的位置变了，
  // 「哪里点得到 Miya」「Miya 能拖到哪」也跟着变。
  stage = createStage(container, { onFit: () => scheduleSilhouetteRefresh() });
  window.__pet.stage = stage;
  // 可见轮廓测量器：量出形象真正占的范围（贴图四周的透明留白不算）。
  // 定时刷新之后要把新结果报给主进程——轮廓变了，夹紧位置也得跟着变。
  silhouette = createSilhouette({
    app: stage.app,
    snapshot: () => currentModel?.__kind === 'miya3d' ? currentModel.snapshot() : null,
    onRefresh: (rect) => {
      if (currentSilhouette() !== silhouette) return;
      refreshSilhouette(rect, silhouette);
    },
  });
  // 轮廓会随待机动画微微变化，定期刷新一次。
  silhouette.startAutoRefresh();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && currentModel?.__kind === 'miya3d') scheduleSilhouetteRefresh();
  });

  // 监听器先注册、ready 信号先发：启动期间主进程推过来的东西不能丢。
  registerChannels();
  window.pet?.reportRendererReady?.();

  const settings = await window.pet.getSettings();
  desktop3d = settings?.desktop3d === true;
  userScale = settings?.scale ?? 1;
  window.__pet.scale = userScale;
  window.__pet.opacity = typeof settings?.opacity === 'number' ? settings.opacity : 1;
  // 音量：启动时先按默认值摆好，主进程随后会推真值过来。
  window.__pet.volume = getMasterVolume();
  try {
    // 不在这里写死任何形象 id：loadManifest 对未知/缺失的 id 会回退到注册表首个形象。
    // initial: true —— 首次挂载不顶掉用户请求，但会被用户请求顶掉。
    await mountModel(settings?.modelId, { initial: true, outfitId: settings?.outfitId });
  } catch (err) {
    // 模型加载失败必须让主进程知道（spec §4.5 第 4 步的「提示」）。
    // 渲染层的 console.* 不进终端：只写 window.__pet.error 的话，
    // 用户在 npm start 里只看到一份干净的日志和一个全透明的空窗口。
    window.__pet.error = String(err?.stack ? err.stack : err);
    window.pet?.reportModelError?.({
      // kind 必须区分开：「模型加载失败」与「渲染层自己崩了」是两件事。
      // 主进程只在**真的**模型加载失败时才回退磁盘上的 modelId——
      // 否则一次与模型无关的崩溃会把用户选好的形象悄悄丢掉。
      kind: 'model-load',
      message: String(err?.message || err),
      stack: window.__pet.error,
    });
    showFailurePlaceholder(err?.message || err);
  }

  // 指针事件挂在**容器**上，而不是某一块画布：
  // Live2D 与 Spine 各有一块画布，事件挂在容器上，两块画布的事件都能收到。
  const canvas = container;

  /**
   * 文件拖放：把文件拖到 Miya 身上。
   *
   * 路径要用 `webUtils.getPathForFile` 取：Electron 32 起 `File.path` 已被移除，
   * 而 webUtils 只能在 preload 里调，所以由 preload 代劳（window.pet.pathForFile）。
   *
   * dragover **必须** preventDefault：不 preventDefault 浏览器就不会触发 drop。
   */
  canvas.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });
  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const path = window.pet.pathForFile?.(file) || '';
    if (!path) return;
    window.pet.reportDroppedFile?.(path);
  });

  // 空闲计时：20 秒无交互则播一次 idle 动作（spec §5.1）
  const DEFAULT_IDLE_MS = 20000;
  let idleMs = DEFAULT_IDLE_MS;
  let idleTimer = null;
  function resetIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (!currentModel || !currentManifest) {
        resetIdleTimer();
        return;
      }
      const r = idleReaction(currentManifest);
      // 「随机待机动作」：motion 只给组名、不给索引，库会随机挑该组里的一个动作。
      // 给固定索引就不是随机的了。
      if (r.motionSpec && currentModel?.motion) {
        try {
          currentModel.motion(r.motionSpec.group)?.catch?.(() => {});
        } catch {
          /* ignore */
        }
      }
      // 同时把表情换成**当前情绪**对应的那个。
      //
      // 表情由情绪系统决定：默认情绪是 neutral → normal，
      // 犯困/难过时就会一直保持那张脸。
      //
      // 当前情绪在清单里没映射时**退回 normal**：
      // 降级模型（没有 pet.json）只按名字认得 normal，
      // 若这里什么都不套，那张脸就一直停在上一个表情上——
      // 而 spec §4.3 的降级规则是「按名字套上 Normal」。
      const emotionName =
        expressionNameFor(currentManifest, emotionState.emotion) || r.expressionName;
      if (emotionName && currentModel?.expression) {
        try {
          currentModel.expression(emotionName)?.catch?.(() => {});
        } catch {
          /* ignore */
        }
      }
      // 视频形象：没有脸，情绪只调心情值——想换动作由模型自己点名。
      // 重新武装：独处一会的 Miya 不该只动一次就再也不动了。
      resetIdleTimer();
    }, idleMs);
  }
  resetIdleTimer();
  // 暴露出来，测试不必真的等 20 秒。
  window.__pet.idleMs = idleMs;
  // 测试缝：允许把空闲间隔调短以验证「重新武装」——
  // 没有它，重新武装只能靠代码审读确认。
  window.__pet.setIdleMs = (ms) => {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return idleMs;
    idleMs = ms;
    window.__pet.idleMs = idleMs;
    resetIdleTimer();
    return idleMs;
  };

  // 心情的后台维护：心情自然回落，久没人理会露出难过/困倦的脸。
  //
  // 30 秒一次足够：这些状态的变化本来就慢，
  // 而「心情回落」这种每分钟才动几个点的效果没必要更频繁。
  setInterval(() => {
    const now = Date.now();
    const elapsed = now - lastDecayAt;
    lastDecayAt = now;
    const mood = decayMood(emotionState.mood, elapsed);
    if (mood !== emotionState.mood) {
      emotionState = { ...emotionState, mood };
      window.__pet.mood = mood;
      window.pet.reportMood?.(mood);
    }
    // 只在**等级变化**时换表情：否则每 30 秒就把同一张难过脸重播一遍。
    const level = boredomLevel(emotionState, now);
    if (level !== boredomEvent) {
      boredomEvent = level;
      if (level) applyEmotion(level);
      return;
    }
    // 心情淡到接近 0 时，情绪回到中性。
    //
    // 不然的话：摸一次头（心情 +12）之后，开心脸会一直挂着——
    // 心情在淡，脸却不会自己回去。
    if (!level && emotionState.mood <= 3 && emotionState.emotion !== 'neutral') {
      showEmotion('neutral');
    }
  }, 30000);

  // 画布上唯一的指针事件入口。模型与清单都在**回调里实时读取**：
  // 切换形象后拿到的必须是当前模型，不能是上一个形象的引用。
  attachInteraction({
    canvas,
    getModel: () => currentModel,
    getManifest: () => currentManifest,
    // 可点击区域由形象决定：点在透明留白上不算点到 Miya。
    // 量不出来时返回 null，交互层会退回旧行为。
    isOnFigure: (x, y) => {
      const sil = currentSilhouette();
      return sil ? sil.contains(x, y) : null;
    },
    // 拖拽状态：按下与拖拽期间不能改「透明处穿透」，
    // 松手后按指针位置恢复。
    onDragStateChange: (dragging, pressed) => {
      isDragging = dragging;
      isPointerDown = pressed;
      if (!dragging && !pressed && lastPointer) updateClickThrough(lastPointer.x, lastPointer.y);
    },
    onInteract: () => {
      // 空闲计时（spec §5.1）与「多久没人理」是两件事：
      // 前者决定什么时候播 idle 动作，后者决定什么时候露出无聊/困倦的脸。
      resetIdleTimer();
      markInteraction();
    },
    onTap: ({ zone, reaction }) => {
      window.__pet.lastZone = zone;
      window.__pet.lastExpression = reaction.expressionName;
      window.__pet.lastMotion = reaction.motionSpec;

      // 记下「刚刚点过」：双击的第二下必须还能落在 Miya 身上，
      // 透明处别急着把窗口变成「不吃鼠标事件」（见 lastTapAt 的说明）。
      lastTapAt = Date.now();

      // 视频形象没有表情：表情语义这条路不存在，
      // 点身体/摸头走下面的 motionSpec（tapBody/tapHead 的语义 clip，没绑就静默跳过）。
      if (reaction.expressionName && currentModel?.expression) {
        try {
          // expression() / motion() 返回 promise，try/catch 抓不到异步拒绝——
          // 被拒绝的 promise 会变成未处理拒绝，违反「渲染进程不得产生未捕获错误」。
          currentModel.expression(reaction.expressionName)?.catch?.(() => {});
        } catch {
          /* 表情缺失时静默跳过 */
        }
      }

      // 这一次点击该出什么声。
      //
      // 'voice' = 念一句生成的台词（模型自带的声音让位），
      // 'model' = 让模型自己出声（它自带的声音在随机池里），
      // 'none' = 不出声（两样都没有）。
      //
      // 冷却看「上一次念台词的时刻」：押着的那句马上就要念，
      // 也算刚念过——不然连点两下会排两句，叠在一起听不清。
      const decision = decideTapVoice({
        voiceEnabled: tapVoice.voiceEnabled,
        modelSound: tapVoice.modelSound,
        lineCount: tapVoice.lineCount,
        cooldownMs: tapVoice.cooldownMs,
        now: Date.now(),
        lastVoiceAt: tapVoiceGate.pendingSince() ?? lastVoiceAt,
      });
      window.__pet.lastTapDecision = decision;

      const playMotion = () => {
        if (!reaction.motionSpec || !currentModel?.motion) return;
        try {
          currentModel.motion(reaction.motionSpec.group, reaction.motionSpec.index)?.catch?.(() => {});
        } catch {
          /* 动作缺失时静默跳过 */
        }
      };
      // 模型自带的声音在动作启动的那一刻播（config.sound 是同步读的），
      // 所以要静音就得**在触发动作前**静音。
      if (decision === 'model') playMotion();
      else withModelSoundMuted(playMotion);

      if (decision === 'voice') {
        // 念台词：音频是主进程**预先**合成好的，报告一声即可，
        // 主进程读缓存播放——不调接口。
        //
        // 报告**押后一个双击窗口**：第一下落下时还不知道后面有没有第二下，
        // 双击（打开面板）不该顺带念一句。
        tapVoiceGate.schedule(() => {
          lastVoiceAt = Date.now();
          window.pet.reportTap?.();
        });
      } else {
        // 触摸反馈音效：角色的台词由模型自带，这里只是「碰了一下」的界面反馈。
        // 念台词的时候不播它——两声叠在一起，台词就听不清了。
        playTap();
      }
      // 左键点 Miya → 摸头（表情、动作、声音）。
      // 输入框（插件面板）是**双击**才弹的，见下面 onDoubleTap 那一段。
      // 情绪：点击只改心情，**不换表情**——
      // spec §5.1 已经给摸头/点击身体指定了表情（happy / smile），
      // 情绪系统不该把它覆盖掉。
      //
      // 顺序要紧：先记这次点击的普通情绪，**再**判猛点——
      // 反过来的话「生气」会被紧接着的普通情绪盖掉，生气永远显示不出来。
      applyEmotion(zone === 'head' ? EVENT.TAP_HEAD : EVENT.TAP_BODY);
      recordTap();
    },
    // **双击**才弹输入框（插件面板）；单击留给摸头。
    //
    // 判定在指针层做（见 pet/interaction.js）：它看得见每一次抬手，
    // 包括「已经不在形象上」的那些——摸头之后头会动，
    // 刚才点的像素可能已经不是形象了，判定留在反应层就会被丢掉。
    onDoubleTap: () => {
      window.__pet.doubleTaps += 1;
      // 双击不算「点一下」：押着的那句台词作废。
      tapVoiceGate.cancel();
      // invoke 返回 promise：窗口在点击后被拆掉时它会拒绝，
      // 而渲染层没有全局 unhandledrejection 兜底——拒绝必须吃掉。
      window.pet.openPanel?.()?.catch?.(() => {});
    },
    onHover: (x, y) => {
      window.__pet.focusPoint = { x, y };
      lastPointer = { x, y };
      // 光标在形象的透明处时，让窗口不吃鼠标事件（桌面照常点得到）。
      updateClickThrough(x, y);
      // 悬停在可点击区域（形象本体）上时，光标改成手，提示「可以点」。
      // 量不出轮廓（null）时不冒充可点：退回默认光标。
      const sil = currentSilhouette();
      const onFigure = sil?.isReady?.() ? sil.contains(x, y) : null;
      canvas.style.cursor = onFigure === true ? 'pointer' : '';
      if (currentModel?.focus) {
        try {
          currentModel.focus(x, y);
        } catch {
          /* ignore */
        }
      }
    },
    onDragStart: () => {
      // 告诉主进程「新一次拖拽开始」，让它把期望位置重新对齐当前窗口位置。
      // ipcRenderer.invoke 返回 promise：主进程抛错或帧被拆除时会拒绝，
      // 而渲染层没有全局 unhandledrejection 兜底——拒绝会变成未处理错误。
      window.pet.dragStart?.()?.catch?.(() => {});
      // 每次拖拽重新开始：屏幕坐标的累计基准要清零，
      // 否则上一次拖拽的终点会被当成本次的起点。
      lastPointerScreen = null;
      const r = currentManifest ? resolveMotionSpec(currentManifest, 'drag') : null;
      if (r && currentModel?.motion) {
        try {
          currentModel.motion(r.group, r.index)?.catch?.(() => {});
        } catch {
          /* ignore */
        }
      }
      // 被拎起来：惊讶脸 + 钟摆摇摆（悬空挣扎的观感）。
      applyEmotion(EVENT.DRAG_START);
      startDragWobble();
    },
    onDragMove: ({ deltaX, deltaY, clientX, clientY }) => {
      // 增量必须换算到**屏幕**坐标再累加。
      //
      // clientX/clientY 是窗口内的坐标：窗口追着光标跑，窗口每移动 1px，
      // 下一个事件的 clientX 就少 1px。于是「所有 clientX 增量之和」
      // = 光标的屏幕位移 − 窗口自己的位移，角色只走到光标位移的一半
      // （实测拖 120px 只走了 60px，角色落在光标后面）。
      //
      // window.screenX + clientX 才是光标在**屏幕**上的位置，
      // 它的增量就是光标真实的屏幕位移：累加起来正好等于光标走过的距离，
      // 角色才会严丝合缝地跟着光标走。
      // 传给主进程的仍然是增量，主进程照旧累加、夹紧、持久化。
      const pointer = { x: window.screenX + clientX, y: window.screenY + clientY };
      let dx = deltaX;
      let dy = deltaY;
      if (lastPointerScreen) {
        dx = pointer.x - lastPointerScreen.x;
        dy = pointer.y - lastPointerScreen.y;
      }
      // 第一次移动时窗口还没动过，clientX 的增量本身就是屏幕位移，
      // 直接用；之后一律用屏幕坐标的增量。
      lastPointerScreen = pointer;
      window.__pet.lastDragDelta = { deltaX: dx, deltaY: dy };
      // invoke 返回 promise：窗口在拖拽途中被拆掉时它会拒绝。
      // 这是最热的路径（每个 pointermove 一次），但拒绝必须吃掉——
      // 渲染层没有全局 unhandledrejection 兜底。
      window.pet.moveWindowBy?.(dx, dy)?.catch?.(() => {});
    },
    onDragEnd: () => {
      // 拖拽结束同样通知主进程清掉累加器：
      // 累加器的正确性不该依赖 pet:dragStart 这个信号一定送达。
      // （主进程已在每次 moveWindowBy 时持久化位置，这里无需额外持久化。）
      window.pet.dragEnd?.()?.catch?.(() => {});
      // 落地：停止摇摆，把脸从惊讶换回平常。
      stopDragWobble();
      applyEmotion(EVENT.DRAG_END);
    },
    onContextMenu: () => {
      // 同上：invoke 的 promise 必须处理掉，不能变成未处理拒绝。
      window.pet.showContextMenu?.()?.catch?.(() => {});
    },
    onZoom: (deltaY) => {
      // 滚轮向上（deltaY < 0）放大。
      //
      // 一个滚轮刻度记作 100：Windows 鼠标一格是 100~120，
      // 触控板的小增量按比例换算，滚起来才跟手。
      setUserScale(userScale - (deltaY / 100) * SCALE_STEP);
    },
  });

  // 诊断钩子：**直接**挂载模型，绕过主进程——
  // 不落盘、不广播，也不走主进程的 resolveModelId 解析。
  //
  // 与 window.pet.switchModel（走 IPC、会持久化并广播）是两套语义：
  // 别把这个当设置路径用，它只服务于「在测试里直接换个模型跑一下」。
  window.__pet.switchModel = async (modelId) => {
    try {
      await mountModel(modelId);
      window.__pet.switchError = null;
      return true;
    } catch (err) {
      window.__pet.switchError = String(err && err.message ? err.message : err);
      return false;
    }
  };

  window.__pet.ready = true;
}

boot().catch((err) => {
  // 启动过程本身崩了（不只是模型加载失败）：同样必须让主进程知道。
  // 只写 window.__pet.error 的话，用户在终端里看不到任何线索。
  //
  // kind 是 'renderer-error' 而不是 'model-load'：模型可能好好的，
  // 崩的是渲染层。这时主进程**不应该**回退磁盘上的 modelId——
  // 否则一次与模型无关的崩溃会把用户选好的形象悄悄丢掉。
  window.__pet.error = String(err && err.stack ? err.stack : err);
  window.pet?.reportModelError?.({
    kind: 'renderer-error',
    message: String(err?.message || err),
    stack: window.__pet.error,
  });
  showFailurePlaceholder(err?.message || err);
  window.__pet.ready = true;
});
