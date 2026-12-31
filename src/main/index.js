import { createTheater } from './theater.js';
import { miyaOutfit } from '../shared/miyaOutfits.js';
import { fetchWeather as islandWeather } from './assistant/weather.js';
import { app, screen, dialog, BrowserWindow, shell, globalShortcut, nativeTheme, Menu } from 'electron';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stat, copyFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { registerSchemePrivileges, registerAppProtocol, appUrl } from './protocol.js';
import { appIconPath } from './appIcon.js';
import {
  USER_MODELS_URL_PREFIX,
  userModelsDir,
  readMergedRegistry,
  importModelDir,
  scanModelDirs,
  deleteImportedModel,
  removeBundledModel,
} from './live2dModels.js';
import { USER_PLUGINS_URL_PREFIX, userPluginsDir } from './plugins/paths.js';
import { createPetWindow, applySettingsToWindow, applyScaleToWindow } from './window.js';
import { createTray } from './tray.js';
import { buildContextMenu, buildTrayMenu } from './menu.js';
import { registerIpc } from './ipc.js';
import { loadSettings, saveSettings, sanitizeSettings } from './settings.js';
import { readJson, writeJson } from './store.js';
import { createBubbleController } from './bubble.js';
import { createPanelController } from './panel.js';
import { createPluginHost } from './plugins/host.js';
import { createPluginWindowController } from './plugins/window.js';
import { createSurfaceController } from './plugins/surface.js';
import { createDebugConsole } from '../debug/console.js';
import { createDebugWindowController } from '../debug/window.js';
import { createAppIndex } from './apps.js';
import { createPsHost } from './psHost.js';
import { createSystemSearch } from './systemSearch.js';
import { createAssistant } from './assistant/index.js';
import { createGrowth, unlockedMotionList, canPlayMotion } from './growth.js';
import { createTravel } from './travel.js';
import { createGrowthWindowController } from './growthWindow.js';
import { createDesktopWallpaper } from './wallpaper.js';
import { resolveStaticFile } from './staticFiles.js';
import {
  QUIZ_CARD_TTL_MS,
  QUIZ_THROTTLE_MS,
  appearanceList,
  isAppearanceUnlocked,
  isBuiltinMiyaClip,
  isQuizCorrect,
} from '../shared/growth.js';
import { WALLPAPERS, resolveWallpaper, customWallpaperItem } from '../shared/wallpaper.js';
import { createSystemController } from './system.js';
import { visibleRectOnScreen } from '../shared/petRect.js';
import { normalizeMode, resolveMode, MODE_SYSTEM, DEFAULT_THEME } from '../shared/theme.js';
import { listThemes as loadThemeList } from './themes.js';
import { makeHotkeyCapture } from './hotkeyCapture.js';
import { apiKeyStatus, saveApiKey, llmKeyStatus, saveLlmApiKey } from './credentials.js';
import { loadLlmApiKey } from './credentials.js';
import { grantAffection as grantAffectionTo } from '../shared/affection.js';
import { DEFAULT_LLM, LLM_BASE_URLS } from '../shared/assistant.js';
import { SUGGESTED_VOICES } from './assistant/tts/voices.js';
import { buildTapVoicePayload } from '../shared/tapVoice.js';
import { sanitizeMotions } from '../shared/motions.js';
import { readOutfits, readOutfitClips, outfitAssetUrl } from './outfits.js';
import { isSystemAction, sanitizeReportedClips } from '../shared/video.js';
import { GIFT_CLIP_ID, giftLine } from '../shared/gifts.js';
import { SYSTEM_ACCELS, inputFromAccelerator } from '../shared/hotkeys.js';
import {
  personaName as personaNameOf,
  personaText,
  currentPersonaName,
  setCurrentPersonaName,
} from '../shared/personaName.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * 剪贴板插件的图片目录在 userData 里（`userData/clipboard-images/`），
 * 给它一个虚拟根：渲染层就能用和内置资源一样的 URL 形状去取它们
 * （`app://bundle/__clipboard-images__/img-xxx.png`）。
 */
const CLIPBOARD_IMAGES_URL_PREFIX = '/__clipboard-images__';

/**
 * 用户自己上传的头像放在 userData 里（`userData/avatars/avatar-<时间戳>.*`），
 * 同样给它一个虚拟根：渲染层用 `app://bundle/__avatars__/<文件名>` 去取。
 */
const USER_AVATARS_URL_PREFIX = '/__avatars__';

/**
 * 用户自己上传的壁纸放在 userData 里（`userData/wallpapers/wallpaper-<时间戳>.*`），
 * 同样给它一个虚拟根：渲染层用 `app://bundle/__wallpapers__/<文件名>` 去取。
 */
const USER_WALLPAPERS_URL_PREFIX = '/__wallpapers__';
/** 旅游笔记里联网抓来的照片。 */
const TRAVEL_PHOTOS_URL_PREFIX = '/__travel__';
/** 服装包（mod）：装在程序目录下的额外服装。 */
const MOD_OUTFITS_URL_PREFIX = '/__outfits__';

/**
 * 服装包目录：装在程序目录下。
 *
 * 打包后是 `<安装目录>/resources/outfits/`，开发态是工程里的 `outfits/`。
 * 服装包按 `<形象 id>/<服装 id>/` 分目录放进去就能被认出来。
 */
function modOutfitsDir() {
  return app.isPackaged ? join(process.resourcesPath, 'outfits') : join(ROOT, 'outfits');
}

/** 读服装要用的上下文。 */
function outfitCtx() {
  return {
    rootDir: ROOT,
    userDataDir: app.getPath('userData'),
    modRoot: modOutfitsDir(),
  };
}

/**
 * app:// 的虚拟根：URL 前缀 → 真实目录。
 *
 * 用户自己的东西都在 userData 里（安装目录可能没有写权限），
 * 渲染层用和内置资源一样的 URL 形状去取它们。
 */
function virtualRoots() {
  return {
    [USER_MODELS_URL_PREFIX]: userModelsDir(app.getPath('userData')),
    [USER_PLUGINS_URL_PREFIX]: userPluginsDir(app.getPath('userData')),
    [CLIPBOARD_IMAGES_URL_PREFIX]: join(app.getPath('userData'), 'clipboard-images'),
    [USER_AVATARS_URL_PREFIX]: join(app.getPath('userData'), 'avatars'),
    [USER_WALLPAPERS_URL_PREFIX]: join(app.getPath('userData'), 'wallpapers'),
    [TRAVEL_PHOTOS_URL_PREFIX]: join(app.getPath('userData'), 'travel-photos'),
    [MOD_OUTFITS_URL_PREFIX]: modOutfitsDir(),
  };
}

if (process.env.DESK_PET_USER_DATA) {
  // setPath 要求目标目录已存在，否则会抛错（Task 1 的 E2E 用例依赖这一点）。
  mkdirSync(process.env.DESK_PET_USER_DATA, { recursive: true });
  app.setPath('userData', process.env.DESK_PET_USER_DATA);
}
registerSchemePrivileges();

const IS_E2E = Boolean(process.env.DESK_PET_E2E);
if (!IS_E2E && !app.requestSingleInstanceLock()) {
  // 拿不到锁就直接退出，**不要**接着往下初始化：
  // 下面的模块级代码还会注册 IPC、建窗口，
  // 半初始化的状态只会出问题。
  app.exit(0);
}

let win = null;
let tray = null;
// 当前托盘菜单（重建时换掉）：E2E 要看它摆了什么。
let trayMenu = null;
let settings = null;
let saveTimer = null;
// 主题清单：themes 目录里的 css 文件——加一个文件就是一个新主题。
let themes = [];
// 最近一次广播出去的明暗：系统换了深浅色时，据此判断要不要再广播一次。
let lastScheme = null;
// 气泡窗口与桌面助理：第二、三部分（交互与动作系统 / 桌面助理功能）。
let bubble = null;
let growth = null;
// 旅游系统：出发、路上讲两句、回来写笔记。
let travel = null;
// 「{人设名} 的小岛」窗口的控制器（窗口本身由它管着）。
let growthWindow = null;

// 调试控制台：宿主自己的模块（不是插件），右键菜单里进。
let debugConsole = null;
let debugWindow = null;
let assistant = null;
// 桌面壁纸：把小窝里的壁纸或家的场景设成系统桌面壁纸。
let desktopWallpaper = null;
// 插件面板与插件注册表：双击 Miya 弹出来的那个搜索框。
let panel = null;
// 面板控制器还没建好时收到的「打开面板」请求：建好后补上。
let pendingPanelOpen = false;
let plugins = null;
// 插件的独立窗口与桌面小部件。
let pluginWindows = null;
// 界面路由：面板工作台与独立窗口都是「界面落点」。
let pluginSurfaces = null;
// 本机程序索引：搜索框里能搜到本机的程序，回车就启动。
let apps = null;
// 搜索助手（常驻的 PowerShell）与系统搜索（文件、图标、打开与定位）。
let psHost = null;
let systemSearch = null;
// 最后一次施加到窗口上的透明度：用来避免重复调用原生接口。
let appliedOpacity = null;
// 设置窗口全局只有一个：重复打开时聚焦已有的那个，而不是开一堆。
let settingsWin = null;
// 正在进行的写入。防抖计时器触发后 saveTimer 会被置空，
// 但写入可能还没落盘完成——只盯 saveTimer 会漏掉这个窗口。
let pendingWrite = null;
// 系统级开关的控制器（第六部分）。
let system = null;
// Miya**本体**的可见矩形（窗口内坐标）：渲染层量出来，主进程据此夹紧位置。
//
// Miya 窗口是一块固定大小的画布，Live2D 贴图四周有透明留白，
// 于是小模型的上半截窗口是空的。夹紧、吸附、停靠、气泡摆位
// 全部按本体算——否则小模型永远差一截才贴得到屏幕边。
let visibleRect = null;
// E2E 下的「Windows 登录项」替身：记住最后一次写进去的值。
// 真实实现读的是注册表，E2E 不碰注册表（见下面 loginItem 的注释），
// 但 `get()` 仍要有个东西可返回——否则「磁盘与系统登录项是否一致」
// 这条检查在 E2E 里会永远报不一致。
//
// 它是**进程内**的：重启后回到 false，而真实的注册项是持久的。
// 所以「磁盘写着 true、重启后登录项却是 false」在 E2E 里会出现——
// 那是替身不持久，不是缺陷。
let e2eLoginItem = { openAtLogin: false };

// E2E 下登记的全局快捷键：accelerator → 回调。
//
// 系统级的快捷键**按不了**（Playwright 的合成按键不经过系统层），
// 所以 E2E 不真的注册它们——但把回调记在这里，
// 测试就能「按一下」：globalThis.__e2eShortcuts.get('Control+Shift+F')()。
let e2eShortcuts = new Map();
if (IS_E2E) {
  globalThis.__e2eShortcuts = e2eShortcuts;
  // 托盘菜单是原生对象，测试要看它摆了什么：给它一个出口。
  globalThis.__e2eTrayMenu = () => trayMenu;
  // 成长系统：测试要触发解锁（进而送礼）时用。
  globalThis.__e2eGrowth = {
    view: () => growth?.debug?.view?.() || null,
    apply: (patch) => growth?.debug?.apply?.(patch) || null,
  };
  // 插件面板：测试要问它开着没有（快捷键的开关行为）。
  globalThis.__e2ePanel = {
    isOpen: () => Boolean(panel?.isOpen?.()),
  };
  // Miya 窗口与小窝窗口的边界：测试要看她是不是进了屋。
  globalThis.__e2ePetBounds = () => (win && !win.isDestroyed() ? win.getBounds() : null);
  globalThis.__e2eNestBounds = () => {
    const nest = growthWindow?.window;
    return nest && !nest.isDestroyed() ? nest.getBounds() : null;
  };
  globalThis.__e2ePetInside = () => Boolean(growthWindow?.isInside?.());
  globalThis.__e2ePetVisible = () => Boolean(win && !win.isDestroyed() && win.isVisible());
}

// —— 系统键 ——
//
// Alt+Space 这类组合 Windows 抢在应用之前处理：按下时弹的是系统自己的菜单，
// 应用自己拦不住——按键根本到不了应用手里。
//
// 唯一的办法是**把它握在手里**：注册成全局快捷键之后，
// Windows 再也收不到这个组合，那个菜单也就永远不出现。
//
// 握在手里不等于白握：按下时宿主把这个组合转回来，
// 正在录快捷键的设置页收下它，绑定了它的槽位执行它的动作。
function dispatchSystemAccel(accel) {
  // 正在录快捷键：这一下就是给它准备的。
  if (system?.isRecording?.()) {
    system.handleInput(inputFromAccelerator(accel));
    return;
  }
  // 绑了这个组合的槽位（呼出 / 隐藏 Miya 之类）。
  system?.triggerSystemAccel?.(accel);
}

/** 握不住的系统键（被别的程序占着了）。 */
const failedSystemAccels = new Set();

/** 把系统键握在手里：握着它们，Windows 那边就弹不出菜单。 */
function holdSystemAccels() {
  for (const accel of SYSTEM_ACCELS) {
    const cb = () => dispatchSystemAccel(accel);
    // E2E 不占系统级的键（同上），但把回调记下来，测试能按它。
    const ok = IS_E2E ? (e2eShortcuts.set(accel, cb), true) : globalShortcut.register(accel, cb);
    if (ok) continue;
    failedSystemAccels.add(accel);
    console.warn('[miya] 这个组合被别的程序占着了：', accel);
  }
}

// 显示器列表缓存：拖拽时每一帧都要用它夹紧窗口（60Hz），
// 而 getPrimaryDisplay()/getAllDisplays() 每次都是同步的跨进程查询——
// 每帧问一遍 Electron 既慢又没有意义。显示器拓扑变化时缓存失效即可。
let displayCache = null;

function currentDisplays() {
  if (displayCache) return displayCache;
  // 主显示器必须排在第一位：display.js 的 defaultPosition 依赖 displays[0] 是主显示器，
  // 而 Electron 的 getAllDisplays() 并不保证这一点。
  const primary = screen.getPrimaryDisplay();
  const all = screen.getAllDisplays();
  displayCache = [primary, ...all.filter((d) => d.id !== primary.id)].map((d) => ({
    id: d.id,
    bounds: d.bounds,
    workArea: d.workArea,
  }));
  return displayCache;
}

/** 显示器拓扑/尺寸变化：缓存的列表不再可信，丢掉让下次重新读取。 */
function invalidateDisplayCache() {
  displayCache = null;
}

// ---------------------------------------------------------------------------
// 光标跟踪：让 Miya 在鼠标不在它身上时也看着鼠标
//
// 之前只有指针**经过 Miya 窗口**时才会跟随（渲染层的 pointermove）。
// Miya 站在屏幕角落、鼠标在另一边时，它就「眼神空洞」地看着正前方——
// 这是 Miya 最该有的细节之一，值得单独做一个轮询。
//
// 10Hz 足够：Live2D 的 FocusController 自己会做平滑。
// ---------------------------------------------------------------------------

const CURSOR_POLL_MS = 100;
let cursorTimer = null;

function startCursorTracking() {
  if (cursorTimer) return;
  cursorTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    // 渲染进程可能已经被拆掉了（退出时就会这样）：
    // 往一个已销毁的 frame 发送会抛 "Render frame was disposed"。
    if (win.webContents.isDestroyed()) return;
    // getCursorScreenPoint() 与 win.getPosition() 都是 DIP，同一套坐标系。
    // 换算在主进程做：渲染层那边的 window.screenX 是 Chromium 的另一套 DIP，
    // 两套是否等价从未被验证过（拖拽路径是刻意只传增量的，见 decisions.md）。
    const point = screen.getCursorScreenPoint();
    const [wx, wy] = win.getPosition();
    win.webContents.send('pet:cursorPoint', { x: point.x - wx, y: point.y - wy });
  }, CURSOR_POLL_MS);
}

/**
 * 读取形象注册表（内置 + 用户导入），并把条目**规整**成可用形状。
 *
 * 实现在 src/main/live2dModels.js：内置的读 assets/models/index.json，
 * 导入的读 <userData>/models/registry.json，两边合成同一个形状
 * （都带 base / source），渲染层于是不必关心某个形象是哪来的。
 */
async function readModelRegistry() {
  const list = await readMergedRegistry(ROOT, app.getPath('userData'));
  // 缓存一份：头像的 URL 要同步取，注册表是异步读的。
  modelRegistry = list;
  return list;
}

/** 形象注册表的最近一份（启动时读过，导入新形象时也会刷新）。 */
let modelRegistry = [];

/**
 * 当前形象的服装表（同步取图要用，所以缓存一份）。
 *
 * 换装之后要重读：服装表跟着形象走，换了形象就是另一张表。
 */
let currentOutfits = [];

/**
 * 身上那套服装的动作清单（id + 文件）。
 *
 * 缓存一份：成长页的旅游栏要同步取素材地址。
 */
let currentOutfitClips = [];

/** 读当前形象的服装表，并缓存起来。 */
async function refreshOutfits() {
  const list = await readModelRegistry();
  const entry = list.find((m) => m.id === settings?.modelId) || list[0];
  currentOutfits = entry
    ? await readOutfits(entry, outfitCtx())
    : [];
  await loadEquippedClips(entry);
  return currentOutfits;
}

/** 读身上那套服装的动作清单。 */
async function loadEquippedClips(entry) {
  const outfit = equippedOutfit();
  if (!entry || !outfit) {
    currentOutfitClips = [];
    return;
  }
  currentOutfitClips = await readOutfitClips(entry, outfit, {
    rootDir: ROOT,
    userDataDir: app.getPath('userData'),
  });
}

/** 身上那套服装（没选就是第一套）。 */
function equippedOutfit() {
  const id = String(settings?.outfitId || '');
  return currentOutfits.find((o) => o.id === id) || currentOutfits[0] || null;
}

/**
 * 背包页的服装条目：当前形象的衣服。
 *
 * 同步取：成长页的背包要立刻列出来，不能等一次异步读盘。
 */
function backpackOutfits() {
  const list = Array.isArray(modelRegistry) ? modelRegistry : [];
  const entry = list.find((m) => m.id === settings?.modelId) || list[0];
  if (!entry) return [];
  const equipped = equippedOutfit()?.id || '';
  return currentOutfits.map((o) => ({
    id: o.id,
    name: o.name,
    image: outfitAssetUrl(entry, o, 'thumb') || outfitAssetUrl(entry, o, 'portrait'),
    unlockLevel: o.unlockLevel,
    equipped: o.id === equipped,
  }));
}

/**
 * 当前形象自己的头像 URL（没换过外观时用的那张）。
 *
 * 有服装时跟着身上那套走：换装之后 Miya 的头像也是那套衣服的。
 *
 * 注册表条目里没有 avatar 字段时退回形象根目录下的 avatar.png：
 * 内置的 Miya 有这张图，导入的形象则可能没有——那就没有头像，
 * 界面画一个占位圆，而不是画一张裂开的图。
 */
function currentModelAvatarUrl() {
  const list = Array.isArray(modelRegistry) ? modelRegistry : [];
  const entry = list.find((m) => m.id === settings?.modelId) || list[0];
  if (!entry) return '';
  const outfit = equippedOutfit();
  if (outfit?.avatar) return outfitAssetUrl(entry, outfit, 'avatar');
  const base = typeof entry.base === 'string' && entry.base ? entry.base : '/assets/models';
  const raw = typeof entry.avatar === 'string' ? entry.avatar.trim() : '';
  if (raw) {
    // avatar 可以带着形象 id（'miya/avatar-head.png'），也可以只写文件名。
    const rel = raw.startsWith(`${entry.id}/`) ? raw.slice(entry.id.length + 1) : raw;
    return `${base}/${entry.id}/${rel}`;
  }
  // 没有头像字段：内置形象退回它自己的 avatar.png，导入的形象没有就算了。
  return entry.source === 'bundled' ? `${base}/${entry.id}/avatar.png` : '';
}

/**
 * 用户上传的头像放在 `userData/avatars/` 下，可以上传多张。
 *
 * 只认 png 与 jpg——别的后缀 app:// 没有对应的 MIME。
 */
const CUSTOM_AVATAR_DIR = 'avatars';

/** 上传过的头像：[{ id, file, url, label }]。id 是文件名（不含扩展名）。 */
let customAvatars = [];

/** 上传头像的目录。 */
function customAvatarDir() {
  return join(app.getPath('userData'), CUSTOM_AVATAR_DIR);
}

/** 某张上传头像的 URL。 */
function customAvatarUrl(id) {
  const hit = customAvatars.find((a) => a.id === id);
  return hit ? hit.url : '';
}

/**
 * 上传头像的原文件名。
 *
 * 存的是拷贝过去的名字（`avatar-<时间戳>.png`），原名另记在
 * `avatars/index.json` 里——界面上要显示「这是哪个文件」。
 */
async function customAvatarLabels(dir) {
  const map = await readJson(dir, 'index.json', {});
  return map && typeof map === 'object' ? map : {};
}

/** 启动时把之前上传过的头像都找出来。 */
async function loadCustomAvatars() {
  const dir = customAvatarDir();
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return;
  }
  const labels = await customAvatarLabels(dir);
  customAvatars = names
    .filter((n) => /^avatar-\d+\.(png|jpg)$/.test(n))
    .sort()
    .map((n) => ({
      id: n.replace(/\.(png|jpg)$/, ''),
      file: n,
      url: `${USER_AVATARS_URL_PREFIX}/${n}`,
      label: typeof labels[n] === 'string' ? labels[n] : n.replace(/\.(png|jpg)$/, ''),
    }));
}

/**
 * 选一张本地图片当头像。
 *
 * 头像没有等级门槛（谁都能换），但换完要落盘、要广播。
 * 可以上传多张：每张存成自己的文件，一起列在头像那一格里。
 */
async function pickCustomAvatar() {
  const res = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg'] }],
  });
  const file = res?.filePaths?.[0];
  if (!file) return null;
  const ext = extname(file).toLowerCase() === '.png' ? 'png' : 'jpg';
  const id = `avatar-${Date.now()}`;
  const name = `${id}.${ext}`;
  const label = basename(file, extname(file));
  const dir = customAvatarDir();
  await mkdir(dir, { recursive: true });
  await copyFile(file, join(dir, name));
  customAvatars.push({ id, file: name, url: `${USER_AVATARS_URL_PREFIX}/${name}`, label });
  const labels = await customAvatarLabels(dir);
  labels[name] = label;
  await writeJson(dir, 'index.json', labels);
  const next = persist({ avatarId: id });
  broadcastSettings(next);
  broadcastGrowth();
  panel?.sendAvatar?.();
  return customAvatarUrl(id);
}

/** 删掉一张上传的头像：文件删掉，正在用的那头像回到默认。 */
async function deleteCustomAvatar(id) {
  const hit = customAvatars.find((a) => a.id === id);
  if (!hit) return false;
  const dir = customAvatarDir();
  await unlink(join(dir, hit.file)).catch(() => {});
  const labels = await customAvatarLabels(dir);
  delete labels[hit.file];
  await writeJson(dir, 'index.json', labels);
  customAvatars = customAvatars.filter((a) => a.id !== hit.id);
  if (String(settings?.avatarId || '') === hit.id) {
    const next = persist({ avatarId: '' });
    broadcastSettings(next);
  }
  broadcastGrowth();
  panel?.sendAvatar?.();
  return true;
}

/**
 * 用户上传的壁纸放在 `userData/wallpapers/` 下，可以上传多张。
 *
 * 只认 png 与 jpg——别的后缀 app:// 没有对应的 MIME。
 */
const CUSTOM_WALLPAPER_DIR = 'wallpapers';

/** 上传过的壁纸：[{ id, file, url, label }]。id 是文件名（不含扩展名）。 */
let customWallpapers = [];

/** 上传壁纸的目录。 */
function customWallpaperDir() {
  return join(app.getPath('userData'), CUSTOM_WALLPAPER_DIR);
}

/** 某张上传壁纸的 URL。 */
function customWallpaperUrl(id) {
  const hit = customWallpapers.find((w) => w.id === id);
  return hit ? hit.url : '';
}

/**
 * 上传壁纸的原文件名。
 *
 * 存的是拷贝过去的名字（`wallpaper-<时间戳>.png`），原名另记在
 * `wallpapers/index.json` 里——界面上要显示「这是哪个文件」。
 */
async function customWallpaperLabels(dir) {
  const map = await readJson(dir, 'index.json', {});
  return map && typeof map === 'object' ? map : {};
}

/** 启动时把之前上传过的壁纸都找出来。 */
async function loadCustomWallpapers() {
  const dir = customWallpaperDir();
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return;
  }
  const labels = await customWallpaperLabels(dir);
  customWallpapers = names
    .filter((n) => /^wallpaper-\d+\.(png|jpg)$/.test(n))
    .sort()
    .map((n) => ({
      id: n.replace(/\.(png|jpg)$/, ''),
      file: n,
      url: `${USER_WALLPAPERS_URL_PREFIX}/${n}`,
      label: typeof labels[n] === 'string' ? labels[n] : n.replace(/\.(png|jpg)$/, ''),
    }));
}

/**
 * 选一张本地图片当小窝的壁纸。
 *
 * 壁纸没有等级门槛（谁都能换），但换完要落盘、要广播。
 */
async function pickCustomWallpaper() {
  const res = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg'] }],
  });
  const file = res?.filePaths?.[0];
  if (!file) return null;
  const ext = extname(file).toLowerCase() === '.png' ? 'png' : 'jpg';
  const id = `wallpaper-${Date.now()}`;
  const name = `${id}.${ext}`;
  const label = basename(file, extname(file));
  const dir = customWallpaperDir();
  await mkdir(dir, { recursive: true });
  await copyFile(file, join(dir, name));
  customWallpapers.push({ id, file: name, url: `${USER_WALLPAPERS_URL_PREFIX}/${name}`, label });
  const labels = await customWallpaperLabels(dir);
  labels[name] = label;
  await writeJson(dir, 'index.json', labels);
  const next = persist({ wallpaperId: id });
  broadcastSettings(next);
  broadcastGrowth();
  return customWallpaperUrl(id);
}

/** 删掉一张上传的壁纸：文件删掉，正在用的那张壁纸回到清单里的第一张。 */
async function deleteCustomWallpaper(id) {
  const hit = customWallpapers.find((w) => w.id === id);
  if (!hit) return false;
  const dir = customWallpaperDir();
  await unlink(join(dir, hit.file)).catch(() => {});
  const labels = await customWallpaperLabels(dir);
  delete labels[hit.file];
  await writeJson(dir, 'index.json', labels);
  customWallpapers = customWallpapers.filter((w) => w.id !== hit.id);
  if (String(settings?.wallpaperId || '') === hit.id) {
    const next = persist({ wallpaperId: '' });
    broadcastSettings(next);
  }
  broadcastGrowth();
  return true;
}

/**
 * 当前生效的头像 URL（成长页与面板的圆形头像）。
 *
 * 用户在成长页换过头像就用换的那张（外观是全局的，跟形象无关）；
 * 没换过才用形象自己的头像。
 */
function currentAvatarUrl() {
  const picked = pickedAppearance('avatar');
  if (picked) return picked.image;
  return currentModelAvatarUrl();
}

/**
 * 用户选中的那一项外观（解锁表里的条目）。
 *
 * 没选、选中的 id 不在表里、或者等级不够，都当没选——
 * 界面与运行时看到的永远是「当前真的能用」的那一个。
 */
function pickedAppearance(kind) {
  const key = kind === 'avatar' ? 'avatarId' : kind === 'frame' ? 'avatarFrame' : '';
  const id = String(settings?.[key] || '');
  if (!id) return null;
  if (kind === 'avatar' && id.startsWith('avatar-')) {
    const hit = customAvatars.find((a) => a.id === id);
    return hit ? { id, label: hit.label, level: 1, image: hit.url } : null;
  }
  const item = appearanceList(kind).find((a) => a.id === id);
  if (!item) return null;
  if (!isAppearanceUnlocked(growth?.state?.(), kind, item)) return null;
  return item;
}

/** 选中的头像框 URL。没选就没有。 */
function currentFrameUrl() {
  return pickedAppearance('frame')?.image || '';
}

/**
 * 当前用的那张壁纸。
 *
 * 用户在「形象 → 壁纸」里挑的；没挑过就用清单里的第一张。
 */
function currentWallpaper() {
  return resolveWallpaper(String(settings?.wallpaperId || ''), customWallpapers);
}

/**
 * 当前形象的全身像 URL（成长页「总览」用）。
 *
 * 注册表条目里的 portrait 字段指向一张透明底的全身 PNG。
 * 没有这一项的形象就没有全身像——界面不画那张图，而不是画一张裂开的。
 */
function currentPortraitUrl() {
  const list = Array.isArray(modelRegistry) ? modelRegistry : [];
  const entry = list.find((m) => m.id === settings?.modelId) || list[0];
  if (!entry) return '';
  const outfit = equippedOutfit();
  if (outfit?.portrait) return outfitAssetUrl(entry, outfit, 'portrait');
  const base = typeof entry.base === 'string' && entry.base ? entry.base : '/assets/models';
  const raw = typeof entry.portrait === 'string' ? entry.portrait.trim() : '';
  if (!raw) return '';
  const rel = raw.startsWith(`${entry.id}/`) ? raw.slice(entry.id.length + 1) : raw;
  return `${base}/${entry.id}/${rel}`;
}

function persist(patch) {
  // 必须过一遍 sanitizeSettings：否则渲染层传来的越界值（例如 opacity=1.5）
  // 会留在内存里，而落盘时被夹紧——内存与磁盘不一致，
  // getSettings 会把越界值发回渲染层，Task 9 还会拿它去调 win.setOpacity()。
  const prevScale = settings.scale;
  const prevTheme = settings.theme;
  const prevMode = settings.mode;
  const prevDebugMode = Boolean(settings?.debugMode);
  const prevGrowthEnabled = settings?.growthEnabled !== false;
  settings = sanitizeSettings({ ...settings, ...patch });
  // 缩放变了：窗口尺寸必须跟着变。
  //
  // Miya 窗口是无边框的——窗口有多大，模型才能画多大。
  // 窗口不变而模型放大，模型的上半身就被窗口边界切掉了。
  // 尺寸的事必须在这里做：落盘是 300ms 之后的事，生效是现在。
  if (settings.scale !== prevScale) {
    const bounds = applyScaleToWindow(win, settings.scale, currentDisplays(), visibleRect);
    // 窗口尺寸变了，保存的左上角也不再指向同一个锚点：跟着更新。
    if (bounds) settings.position = { x: Math.round(bounds.x), y: Math.round(bounds.y) };
  }
  // 透明度由主进程直接施加在**宠物窗口**上（win.setOpacity）。
  // 必须在 persist 里做：设置可能来自设置窗口的滑块、也可能来自别处，
  // 落盘只是持久化，不等于已经生效。
  //
  // 只有透明度**真的变了**才调原生接口：persist 在拖拽的每一帧都会被调用，
  // 而拖拽过程中透明度根本不变——每次都发一次 win.setOpacity() 是在最热的路径上做无用功。
  if (win && !win.isDestroyed() && settings.opacity !== appliedOpacity) {
    applySettingsToWindow(win, settings);
    appliedOpacity = settings.opacity;
  }
  // 系统级开关要立刻生效：落盘是 300ms 之后的事，生效是现在。
  system?.applySettings?.(settings);
  // 主题变了：所有窗口都要跟着换（面板、插件窗口、气泡……）。
  if (settings.theme !== prevTheme || settings.mode !== prevMode) applyTheme();
  if (settings.debugMode !== prevDebugMode) {
    // 调试模式关了：调试台就收起来（它只在该开着的时候存在）。
    if (!settings.debugMode) debugWindow?.close?.();
    // 菜单里那一项跟着来去（托盘菜单只在启动时构建一次，得重建）。
    refreshTrayMenu();
    void assistant?.debug?.record?.(
      {
        type: 'settings.debugMode',
        summary: settings.debugMode ? '调试模式已开启' : '调试模式已关闭',
        enabled: Boolean(settings.debugMode),
      },
      { force: true }
    ).catch?.(() => {});
  }
  // 成长系统的开关：关掉只是冻结（等级、徽章、已解锁的动作都保留）。
  if (settings.growthEnabled !== prevGrowthEnabled) {
    void growth?.setEnabled?.(settings.growthEnabled !== false);
    if (settings.growthEnabled === false) growthWindow?.close?.();
    // 菜单里那一项跟着来去（规格 §14：关掉了就没有可看的进度）。
    refreshTrayMenu();
    // 面板输入框左侧的头像也是同一个入口：关掉了就收起来。
    panel?.sendAvatar?.();
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    writeSettings();
  }, 300);
  return settings;
}

/**
 * 把新设置广播给所有渲染层。
 *
 * 宠物窗口靠它即时应用缩放；设置窗口靠它把下拉框与滑块同步回来
 * （切换形象后落地的 id 可能与请求的不同）。
 */
function broadcastSettings(next) {
  const targets = [];
  if (growthWindow?.isOpen()) targets.push(growthWindow.window);
  if (win && !win.isDestroyed()) targets.push(win);
  if (settingsWin && !settingsWin.isDestroyed()) targets.push(settingsWin);
  for (const w of targets) {
    w.webContents.send('pet:settingsChanged', next);
  }
}

/**
 * 人设名变了：广播给**所有**窗口，
 * 并让主进程里的插件与菜单读到新名字。
 *
 * 换名之后页面上的「它」立刻换字，不用重启。
 */
function broadcastPersonaName(name) {
  if (growthWindow?.isOpen()) growthWindow.window.webContents.send('pet:personaName', {name});
  const payload = { name: String(name || '') };
  setCurrentPersonaName(payload.name);
  const targets = [];
  if (win && !win.isDestroyed()) targets.push(win);
  if (settingsWin && !settingsWin.isDestroyed()) targets.push(settingsWin);
  for (const w of targets) {
    w.webContents.send('pet:personaName', payload);
  }
  bubble?.send?.('pet:personaName', payload);
  panel?.send?.('pet:personaName', payload);
  pluginWindows?.broadcast?.('pet:personaName', payload);
  debugWindow?.send?.('pet:personaName', payload);
  // 托盘图标的 tooltip 与菜单里有指代它的项，一起换
  if (tray) tray.setToolTip(payload.name);
  refreshTrayMenu();
}

/**
 * 当前生效的主题。
 *
 * 主题是 themes 目录里的 css 文件：加一个文件就是一个新主题。
 * 设置里选的那个主题文件没了（被删了），就退回目录里的第一个。
 */
function activeTheme() {
  const found = themes.find((t) => t.id === settings?.theme);
  return found || themes[0] || { id: DEFAULT_THEME, label: DEFAULT_THEME };
}

/**
 * 当前这一帧用哪一套配色。
 *
 * scheme 是**定下来的**明暗：「跟随系统」在主进程就变成浅色或深色——
 * 渲染层不必（也不能）自己去问系统，那边的答案不一定跟得上。
 */
function themeState() {
  const mode = normalizeMode(settings?.mode);
  return {
    theme: activeTheme().id,
    mode,
    scheme: resolveMode(mode, nativeTheme.shouldUseDarkColors),
  };
}

/**
 * 当前主题的窗口底色。
 *
 * 无边框窗口的圆角那一圈露出来的是窗口自己的底色——
 * 它得跟页面里的 `--dp-bg` 对上，不然深色主题下四角是白的。
 */
function themeBackgroundColor() {
  const state = themeState();
  const theme = themes.find((t) => t.id === state.theme) || themes[0];
  const bg = theme?.palette?.bg?.[state.scheme];
  return bg || '#ffffff';
}

/**
 * 换主题。
 *
 * 三件事：
 * 1. `nativeTheme.themeSource` 跟着换——原生控件（滚动条、下拉框）跟它走；
 * 2. 广播给所有窗口——渲染层据此给 <html> 标 data-theme 与 data-scheme，
 *    已经开着的窗口立刻换（等 1 的通知不一定靠得住）；
 * 3. 刚打开的窗口第一帧就是对的——主题是主进程标到页面上的
 *    （见 protocol.js），不用等渲染层。
 *
 * **不碰窗口自己的底色**：Miya、面板、气泡的窗口是透明的，
 * 一旦被涂上颜色，Miya 背后就多出一块不透明的底。
 */
function applyTheme() {
  const mode = normalizeMode(settings?.mode);
  try {
    nativeTheme.themeSource = mode;
  } catch {
    /* 平台不支持就算了：界面照样能换色 */
  }
  const state = themeState();
  lastScheme = state.scheme;
  for (const w of BrowserWindow.getAllWindows()) {
    if (w.isDestroyed()) continue;
    w.webContents.send('pet:theme', state);
  }
  // 设置与小窝是实心窗口：它们的底色要跟着主题换（圆角那一圈露着它）。
  const bg = themeBackgroundColor();
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.setBackgroundColor(bg);
  growthWindow?.refreshBackground?.();
  pluginWindows?.refreshBackground?.();
}

/**
 * 记下 Miya 本体的可见矩形（并落盘）。
 *
 * 为什么要落盘：窗口有一部分在屏幕外是**正常状态**
 * （用户把角色拖到了屏幕顶，模型上方那块透明留白自然就在屏幕外）。
 * 下次启动要按本体判定位置是否有效——按窗口判会把「拖到顶」
 * 判成「显示器被拔掉了」，悄悄把 Miya 挪回右下角。
 *
 * 不广播：渲染层不需要知道这个值，广播只会让每个窗口都白跑一趟。
 */
function persistVisibleRect(rect) {
  if (
    !rect ||
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return;
  }
  const next = {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
  const prev = settings?.visibleRect;
  if (
    prev &&
    prev.x === next.x &&
    prev.y === next.y &&
    prev.width === next.width &&
    prev.height === next.height
  ) {
    return;
  }
  settings = sanitizeSettings({ ...settings, visibleRect: next });
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    writeSettings();
  }, 300);
}

/**
 * Miya 本体在屏幕上的矩形（气泡与面板摆在它旁边）。
 *
 * 量不出来时返回 null：调用方会退回整块窗口。
 */
function petVisibleRect() {
  if (!win || win.isDestroyed()) return null;
  const [x, y] = win.getPosition();
  const [w, h] = win.getSize();
  return visibleRectOnScreen({ x, y, width: w, height: h }, visibleRect);
}

/**
 * 把请求的形象 id 解析成注册表里真实存在的 id。
 *
 * 回退规则必须与渲染层 loadManifest 一致（取注册表第一项）：
 * 两边规则不同的话，设置窗口显示的形象与桌面上跑的就对不上。
 */
function resolveModelId(models, modelId) {
  if (!Array.isArray(models) || models.length === 0) return modelId;
  const found = models.find((m) => m && m.id === modelId);
  return found ? found.id : models[0].id;
}

// ---------------------------------------------------------------------------
// 形象切换：主进程 ↔ 渲染层 的回执协议
//
// 为什么必须有回执：主进程不能自己知道模型加载成功与否。
// 渲染层加载失败时只写自己的 window.__pet.switchError，主进程收不到，
// 于是磁盘上的 modelId 指向一个**没上屏**的形象，而设置窗口照样显示
// 「已切换到 …」——用户看到的是「Natori」，桌面上跑的是 Haru。
// spec §4.5 第 4 步要求「失败则回滚到原形象并提示」。
// ---------------------------------------------------------------------------

// 渲染层回执的超时：超时按失败处理（磁盘上不落新 id）。
//
// 12 秒而不是 30 秒：切换一次模型（加载 model3.json + moc3 + 2048² 贴图）
// 在正常机器上也就一两秒；渲染层真的一动不动时，让设置窗口的下拉框
// 干等 30 秒体验极差，而多等的那 18 秒并不会让模型突然加载成功。
const SWITCH_ACK_TIMEOUT_MS = 12000;

// 渲染层是否已经注册好监听器。
//
// Electron 的 webContents.send 对**尚未注册监听器**的渲染层是丢弃而不是排队：
// 启动期间（首次 mountModel 要加载 model3.json + moc3 + 2048² 贴图，
// 约 0.5~2 秒）发出去的切换请求会凭空消失——磁盘写着 Natori、屏幕上是 Haru。
let rendererReady = false;

// 渲染层上报的当前形象的动作清单（右键菜单「动作」子菜单按它建）。
// 载荷已经由 sanitizeMotions 校验过。
let petMotions = [];

// 渲染层上报的当前形象的 clip 清单（提示词「你能做出的动作」按它列）。
// 载荷已经由 sanitizeReportedClips 校验过。
let theater;
let petClips = [];

// 切换请求序号：回执必须能对回具体的那一次请求（并发切换不能串台）。
let switchCounter = 0;

// 等待回执的切换请求：requestId → { resolve, delivered, modelId }。
const pendingSwitches = new Map();

/** 把一次切换请求发给渲染层。渲染层不在时返回 false（请求留在待发队列里）。 */
function deliverSwitch(requestId, modelId, outfitId) {
  if (!win || win.isDestroyed()) return false;
  win.webContents.send('pet:modelSwitchRequest', { requestId, modelId, outfitId });
  return true;
}

/** 渲染层注册好监听器了：把启动期间积压的请求补发出去。 */
function deliverPendingSwitches() {
  for (const [requestId, entry] of pendingSwitches) {
    if (entry.delivered) continue;
    if (deliverSwitch(requestId, entry.modelId, entry.outfitId)) {
      entry.delivered = true;
      // 超时从**真的送到渲染层**那一刻开始算：
      // 之前那段时间请求还排在队列里，算进去就是误报「切换失败」。
      entry.startTimer?.();
    }
  }
}

/**
 * 请求渲染层切换形象，并等待它的回执。
 *
 * @returns {Promise<object|null>} 渲染层的回执；超时返回 null（按失败处理）。
 */
function requestModelSwitch(modelId, outfitId) {
  const requestId = ++switchCounter;
  return new Promise((resolve) => {
    let timer = null;
    const finish = (result) => {
      if (timer) clearTimeout(timer);
      pendingSwitches.delete(requestId);
      resolve(result);
    };
    const entry = {
      resolve: finish,
      delivered: false,
      modelId,
      outfitId,
      /**
       * 超时计时。
       *
       * 请求送出去的那一刻起算；请求还排在队列里（渲染层没就绪）时，
       * 真正送到时会**重新起算**——排队列的那段时间不算它等过。
       * 重新起算也顺带兜住「一直送不出去」：那次计时照样会到点。
       */
      startTimer() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => finish(null), SWITCH_ACK_TIMEOUT_MS);
      },
    };
    pendingSwitches.set(requestId, entry);
    if (rendererReady && deliverSwitch(requestId, modelId, outfitId)) entry.delivered = true;
    // 渲染层没回执（页面崩了 / 模型加载卡死）：不能让磁盘上的 id
    // 指向一个没上屏的形象，超时后按失败处理。
    entry.startTimer();
  });
}

/** 渲染层的切换回执：把结果交给等待它的那次请求。 */
function onModelSwitchResult(result) {
  const entry = pendingSwitches.get(result?.requestId);
  if (!entry) return;
  entry.resolve(result);
}

/**
 * 切换到某个形象：等渲染层回执，**确认上屏了**才落盘。
 *
 * 「切换形象」和「导入模型后自动切换」共用这一条路径——两条路径的
 * 失败语义必须一样，否则会出现「导入成功了但 Miya 没换」或者
 * 「磁盘上的 id 指向一个没上屏的形象」。
 */
async function switchModelTo(modelId) {
  // 空 id（''/undefined/null）不是「切换到某个形象」，而是「没有指定」。
  //
  // resolveModelId 会把任何不认识的 id 都映射到 models[0].id，
  // 于是 switchModelTo('') 会把一个存得好好的 modelId 覆盖成第一个形象——
  // 原来的 persist({ modelId }) 原样落盘，反而不会动它。
  // 所以这里必须把「没有 id」当成「不变」：返回当前 id，什么都不持久化。
  if (typeof modelId !== 'string' || modelId === '') {
    return { ok: true, modelId: settings.modelId };
  }
  // 先按注册表解析：请求了不存在的 id 时落地的其实是回退后的那个。
  // 落盘与广播都用解析后的 id，设置窗口的下拉框才不会与桌面上跑的形象脱节。
  const models = await readModelRegistry();
  const resolved = resolveModelId(models, modelId);
  // 等渲染层回执再决定落盘什么：**不能**先落盘——
  // 加载失败时磁盘上的 id 会指向一个没上屏的形象（spec §4.5 第 4 步）。
  const ack = await requestModelSwitch(resolved);
  if (!ack) {
    // 超时：渲染层没有回执。磁盘上的 modelId 保持不变——
    // 它至少还指向「上一次成功上屏」的那个形象。
    return { ok: false, modelId: settings.modelId, error: '渲染层未在超时时间内回应切换请求' };
  }
  if (ack.ok) {
    // 成功：落盘渲染层**真正上屏**的 id（渲染层可能回退到别的形象）。
    // 换形象等于换人，衣服也就回到那套形象的第一套。
    persist({ modelId: ack.modelId || resolved, outfitId: ack.outfitId || '' });
    currentOutfits = await refreshOutfits();
    broadcastSettings(settings);
    // 形象换了：面板上那颗头像要跟着换。
    panel?.sendAvatar?.();
    // 背包里的服装也跟着换：服装表是跟着形象走的。
    broadcastGrowth();
    return { ok: true, modelId: settings.modelId };
  }
  // 被后来的请求顶掉：什么都不落盘，由那一次请求的结果决定。
  // superseded 标记让设置窗口**不弹失败提示**——这只是一次正常的抢占，
  // 后面那次请求的结论才是用户该看到的（否则会先看到一条假的失败）。
  if (ack.superseded) {
    return {
      ok: false,
      superseded: true,
      modelId: settings.modelId,
      error: '该切换请求已被更新的请求取代',
    };
  }
  // 失败：回滚。磁盘上的 modelId 必须回到**屏幕上那个**形象。
  // 失败必须留痕：否则用户看到的只是「Miya 没换」，却没有任何线索。
  console.warn('[miya] 形象切换失败：', ack.error || '未知原因');
  const onScreen = typeof ack.modelId === 'string' && ack.modelId !== '' ? ack.modelId : null;
  if (onScreen) {
    persist({ modelId: onScreen, outfitId: ack.outfitId ?? settings.outfitId });
  } else {
    // 屏幕上什么都没有（连启动时的模型都没上屏）：把 id 回退到注册表首项，
    // 否则下次启动会再次加载同一个坏模型，Miya 永久空白。
    const fallback = models[0]?.id;
    if (fallback) persist({ modelId: fallback });
  }
  broadcastSettings(settings);
  return { ok: false, modelId: settings.modelId, error: ack.error || '模型加载失败' };
}

/**
 * 当前形象有哪些服装（背包页「服装」页签列它们）。
 *
 * 每套服装带着解锁等级、缩略图与「正穿着没有」。
 */
async function listOutfits() {
  const models = await readModelRegistry();
  const entry = models.find((m) => m.id === settings?.modelId) || models[0];
  if (!entry) return [];
  const outfits = await readOutfits(entry, outfitCtx());
  currentOutfits = outfits;
  const level = Number(growth?.state()?.level) || 1;
  const equipped = String(settings?.outfitId || '') || outfits[0]?.id || '';
  return outfits.map((o) => ({
    id: o.id,
    name: o.name,
    // 缩略图用背包里那张方图：全身像缩成小格子看不清穿的是哪套。
    thumbnail: outfitAssetUrl(entry, o, 'thumb') || outfitAssetUrl(entry, o, 'portrait'),
    portrait: outfitAssetUrl(entry, o, 'portrait'),
    unlockLevel: o.unlockLevel,
    unlocked: level >= o.unlockLevel,
    equipped: o.id === equipped,
  }));
}

/**
 * 服装属于哪个形象：指定了 id 就按它找，没指定才用当前落盘的那个。
 *
 * 切换形象时渲染层挂载的是新形象，而落盘的 modelId 要等回执才更新；
 * 这时按落盘的 id 找服装，拿到的是上一个形象的衣服。
 */
function outfitEntryOf(models, modelId) {
  const wanted = typeof modelId === 'string' ? modelId.trim() : '';
  if (wanted) return models.find((m) => m.id === wanted) || null;
  return models.find((m) => m.id === settings?.modelId) || models[0];
}

/**
 * 某套服装实际有的动作。
 *
 * 动作清单是模型级的一份模板，所有服装共用；这里按这套服装目录里
 * 实际存在的文件过滤——渲染层拿到的就是真能播的那些。
 */
async function outfitClipsOf(outfitId, modelId) {
  const models = await readModelRegistry();
  const entry = outfitEntryOf(models, modelId);
  if (!entry) return [];
  const outfits = await readOutfits(entry, outfitCtx());
  const wanted = String(outfitId || '').trim();
  // 认不出要的服装就没有它的动作——不拿别的服装的动作顶替，
  // 否则渲染层会去取一个并不存在的目录里的文件。
  const outfit = outfits.find((o) => o.id === wanted);
  if (!outfit) return [];
  return readOutfitClips(entry, outfit, outfitCtx());
}

/**
 * 某套服装的素材在哪儿：渲染层拼视频 URL 用。
 *
 * 服装包（mod）不在程序自己的资源目录里，它有自己的 URL 前缀——
 * 渲染层据此去虚拟根里取。
 */
async function outfitInfosOf(modelId) {
  const models = await readModelRegistry();
  const entry = outfitEntryOf(models, modelId);
  if (!entry) return [];
  const outfits = await readOutfits(entry, outfitCtx());
  return outfits.map((o) => {
    const isMod = o.source === 'mod';
    return {
      id: o.id,
      source: o.source,
      runtime3d: miyaOutfit(entry.id, o.id, o.runtime3d),
      dir: `${entry.id}/${o.dir || o.id}`,
      clipBase: isMod ? MOD_OUTFITS_URL_PREFIX : entry.base || '/assets/models',
    };
  });
}

async function outfitInfoOf(outfitId, modelId) {
  const wanted = String(outfitId || '').trim();
  const infos = await outfitInfosOf(modelId);
  return infos.find((o) => o.id === wanted) || null;
}

/**
 * 换装：穿上之后桌面上的 Miya 立刻换成那套衣服。
 *
 * 与切换形象同一套回执协议：**确认上屏了**才落盘。
 * 等级不够不接——渲染层不是可信边界。
 */
async function switchOutfitTo(outfitId) {
  const id = typeof outfitId === 'string' ? outfitId.trim() : '';
  if (!id) return { ok: false, error: '没有指定服装' };
  const models = await readModelRegistry();
  const entry = models.find((m) => m.id === settings?.modelId) || models[0];
  if (!entry) return { ok: false, error: '没有形象' };
  const outfits = await readOutfits(entry, outfitCtx());
  currentOutfits = outfits;
  const outfit = outfits.find((o) => o.id === id);
  if (!outfit) return { ok: false, error: `未找到服装：${id}` };
  const level = Number(growth?.state()?.level) || 1;
  if (level < outfit.unlockLevel) {
    return { ok: false, error: `${outfit.unlockLevel} 级解锁` };
  }
  const ack = await requestModelSwitch(entry.id, id);
  if (!ack) return { ok: false, error: '渲染层未在超时时间内回应切换请求' };
  if (ack.ok) {
    persist({ outfitId: ack.outfitId || id });
    await loadEquippedClips(entry);
    broadcastSettings(settings);
    // 换装之后总览里那张全身像也是新的：成长页跟着刷新。
    broadcastGrowth();
    panel?.sendAvatar?.();
    return { ok: true, outfitId: settings.outfitId };
  }
  if (ack.superseded) {
    return { ok: false, superseded: true, error: '该切换请求已被更新的请求取代' };
  }
  console.warn('[miya] 换装失败：', ack.error || '未知原因');
  return { ok: false, error: ack.error || '换装失败' };
}

/**
 * 这个 IPC 是不是设置窗口发来的。
 *
 * 导入/删除会弹出**原生**对话框，属于用户可见的动作：不能让 Miya 窗口
 * （或者任何别的渲染层）把它拉起来。渲染层不是可信边界。
 */
function isSettingsSender(event) {
  if (!settingsWin || settingsWin.isDestroyed()) return false;
  return event?.sender === settingsWin.webContents;
}

/**
 * 切到「只聊天」之前问一句：正在做的事会被停掉。
 *
 * **为什么要问**：切过去不只是「以后不接活」，手头正在做的事也会停下来。
 * 这是不可逆的（停了就是停了），一次点击不该就丢掉。
 */
async function confirmDispatchOff(event) {
  if (!isSettingsSender(event)) {
    return { ok: false, error: '只有设置窗口可以切到只聊天' };
  }
  const parent = settingsWin && !settingsWin.isDestroyed() ? settingsWin : undefined;
  const options = {
    type: 'warning',
    title: '切到只聊天',
    message: personaText('切到「只聊天」后，{name}不再接新活，正在做的事也会停下来。'),
    detail: '已经派出去的事会被停掉。',
    buttons: ['取消', '切到只聊天'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  };
  try {
    const result = parent
      ? await dialog.showMessageBox(parent, options)
      : await dialog.showMessageBox(options);
    return { ok: true, confirmed: result.response === 1 };
  } catch (err) {
    return { ok: false, error: `无法显示确认框：${err?.message || err}` };
  }
}

/**
 * 形象列表变了：通知设置窗口重新拉取注册表、刷新下拉框。
 *
 * modelId 是**刷新后应当选中的**那个形象：刷新是异步的，
 * 而设置广播可能先到也可能后到，两条消息各说各的就会打架。
 * 把该选哪个一并告诉设置窗口，两条消息到达的先后就无所谓了。
 */
function notifyModelsChanged(modelId) {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send('pet:modelsChanged', modelId);
  }
}

/**
 * 导入 Live2D 模型。
 *
 * 选中的文件夹有两种可能：
 *   - 它自己就是一个模型（根目录里有设置文件）；
 *   - 它是个「模型仓库」，一层子目录里各有一个模型
 *     （解包工具的输出目录就是这样）——这种就**批量导入**，
 *     免得用户一个一个点，也免得只导入到排在最前面的那一个。
 *
 * 导入完直接切到新模型：让用户立刻看到效果，而不是「导入成功但 Miya 没变」。
 */
async function importModel(event) {
  if (!isSettingsSender(event)) {
    return { ok: false, error: '只有设置窗口可以导入模型' };
  }
  const parent = settingsWin && !settingsWin.isDestroyed() ? settingsWin : undefined;
  const options = {
    title: '选择 Live2D 模型文件夹',
    // 只要文件夹：Live2D 模型是以「一个目录」的形式分发的
    // （model3.json + moc3 + 纹理 + 动作 + 表情），选单个文件必然缺零件。
    properties: ['openDirectory'],
  };
  let picked;
  try {
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths?.length) return { ok: false, canceled: true };
    picked = result.filePaths[0];
  } catch (err) {
    return { ok: false, error: `无法打开文件夹选择器：${err?.message || err}` };
  }

  let scan;
  try {
    scan = await scanModelDirs(picked);
  } catch (err) {
    return { ok: false, error: `无法读取所选文件夹：${err?.message || err}` };
  }
  if (scan.mode === 'none') {
    return {
      ok: false,
      error:
        '所选文件夹里没有找到可识别的形象——' +
        '视频形象需要它根目录下有 avatar.json（type: "video"）与对应的视频文件；' +
        'Live2D 模型需要 .model3.json（Cubism 4）或 .model.json（Cubism 2）；' +
        '或者直接选择装着若干个形象的一层父文件夹。',
    };
  }
  if (scan.mode === 'foreign') {
    const f = scan.foreignDirs[0];
    const isAvatar = f.file === 'avatar.json';
    return {
      ok: false,
      error: isAvatar
        ? `所选文件夹里的 avatar.json 无法用作视频形象：${f.reason || '格式不正确'}。`
        : `所选文件夹里的 ${f.file} 不是 Cubism 模型（${f.reason || '非 Cubism 格式'}），` +
          'Miya 用 Cubism Core 渲染不了它。请换用 Cubism 2 / Cubism 4 格式的模型。',
    };
  }

  const onProgress = (p) => {
    if (settingsWin && !settingsWin.isDestroyed()) {
      settingsWin.webContents.send('pet:importProgress', p);
    }
  };

  if (scan.mode === 'batch') {
    return importModelsInBatch(scan.dirs, scan.foreignDirs, onProgress);
  }

  let model;
  try {
    model = await importModelDir({
      sourceDir: picked,
      rootDir: ROOT,
      userDataDir: app.getPath('userData'),
      onProgress,
    });
  } catch (err) {
    // 导入失败必须留痕：否则用户只看到一句「导入失败」，无从排查。
    console.warn('[miya] 模型导入失败：', err?.message);
    return { ok: false, error: err?.message || String(err) };
  }

  // 注册表变了：设置窗口的下拉框要重新填（它不知道新形象的 id）。
  // 选中新形象：导入完就该跑它。
  notifyModelsChanged(model.id);

  const switched = await switchModelTo(model.id);
  if (!switched.ok) {
    // 模型**已经在库里**了，只是没切过去：这不是导入失败，
    // 要分开说，否则用户会去重复导入一遍。
    return {
      ok: true,
      model,
      switched: false,
      error: `模型已导入，但切换失败：${switched.error || '未知原因'}`,
    };
  }
  return { ok: true, model, switched: true };
}

/**
 * 批量导入：把一个文件夹里的各个模型逐个导进来。
 *
 * 一个失败不打断其余的——一批模型里总有几个是游戏自己那套
 * 非 Cubism 格式的，用户要的是能用的那部分。
 *
 * foreignDirs 是那些**根本不是 Cubism** 的目录：它们不会走到
 * importModelDir（那样只会得到一句「不是 Cubism 模型」），
 * 这里直接把原因摆进失败清单。
 */
async function importModelsInBatch(dirs, foreignDirs, onProgress) {
  const models = [];
  const failures = [];
  for (const dir of dirs) {
    const name = basename(dir);
    try {
      const model = await importModelDir({
        sourceDir: dir,
        rootDir: ROOT,
        userDataDir: app.getPath('userData'),
        onProgress,
      });
      models.push(model);
    } catch (err) {
      console.warn('[miya] 模型导入失败：', name, err?.message);
      failures.push({ name, error: err?.message || String(err) });
    }
  }
  for (const f of foreignDirs || []) {
    failures.push({
      name: basename(f.dir),
      error:
        `${f.file} 不是 Cubism 模型（${f.reason || '非 Cubism 格式'}），` +
        personaText('{name}用 Cubism Core 渲染不了它'),
    });
  }

  if (models.length === 0) {
    return {
      ok: false,
      error:
        `所选文件夹里的 ${dirs.length} 个模型都没能导入：\n` +
        failures.map((f) => `· ${f.name}：${f.error}`).join('\n'),
    };
  }

  notifyModelsChanged(models[0].id);
  const switched = await switchModelTo(models[0].id);
  return {
    ok: true,
    batch: true,
    models,
    failures,
    switched: switched.ok,
    error: switched.ok ? undefined : `模型已导入，但切换失败：${switched.error || '未知原因'}`,
  };
}

/**
 * 删除一个形象：导入的删文件，预制的从列表里移除。
 *
 * 两种「删除」的后果不同，确认框必须说清楚：
 *   - 导入的：模型文件从 userData 里消失，没法撤销；
 *   - 预制的：只把它从形象列表里去掉（记进 userData 的清单），
 *     程序目录里的模型文件仍然保留——装到 Program Files 下也没写权限，
 *     内置注册表更不该被改写。
 *
 * 删除前一律要原生确认：一次点击不该就删掉。
 */
async function deleteModel(event, modelId) {
  if (!isSettingsSender(event)) {
    return { ok: false, error: '只有设置窗口可以删除模型' };
  }
  const models = await readModelRegistry();
  const entry = models.find((m) => m.id === modelId);
  if (!entry) {
    return { ok: false, error: `未找到形象：${modelId}` };
  }

  // 至少要留下一个形象：一个都没有的话 Miya 窗口里什么也画不出来，
  // 而恢复内置形象的办法（清 userData 里的清单）用户未必知道。
  if (models.length <= 1) {
    return { ok: false, error: '至少要保留一个形象——删掉最后一个就没有形象可用了。' };
  }

  // 不可移除的内置形象（Miya）：它是程序的兜底形象，删掉之后窗口里
  // 可能什么也画不出来。设置窗口的删除按钮据此置灰，这里再兜一层，
  // 免得绕过界面直接调 IPC。
  if (entry.removable === false) {
    return { ok: false, error: `「${entry.name}」是内置形象，不能删除。` };
  }

  const isBundled = entry.source === 'bundled';
  const parent = settingsWin && !settingsWin.isDestroyed() ? settingsWin : undefined;
  const options = {
    type: 'warning',
    title: isBundled ? '移除预制形象' : '删除模型',
    message: isBundled ? `确定移除「${entry.name}」吗？` : `确定删除「${entry.name}」吗？`,
    detail: isBundled
      ? '它会从形象列表里消失。模型文件仍保留在程序目录中，清空用户数据目录里的 models/removed.json 可让它重新出现。'
      : '模型文件会从用户数据目录中移除，无法撤销。',
    buttons: ['取消', isBundled ? '移除' : '删除'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  };
  let confirmed;
  try {
    const result = parent
      ? await dialog.showMessageBox(parent, options)
      : await dialog.showMessageBox(options);
    confirmed = result.response === 1;
  } catch (err) {
    return { ok: false, error: `无法显示确认框：${err?.message || err}` };
  }
  if (!confirmed) return { ok: false, canceled: true };

  // 正在用的是它：先切走再删。
  // 反过来的话 Miya 还挂在那个已经被删掉的模型上——纹理已经在显存里，
  // 暂时看不出问题，但下次重载或切换就会失败。
  if (settings.modelId === entry.id) {
    // 备用形象必须排除**正在删的这个**：它也在 models 里，
    // 直接取第一个就会切回一个即将消失的形象。
    const fallback = models.find((m) => m.id !== entry.id)?.id;
    if (!fallback) {
      return { ok: false, error: '没有可以切换过去的其它模型，删除已取消。' };
    }
    const switched = await switchModelTo(fallback);
    if (!switched.ok) {
      return {
        ok: false,
        error: `切换到备用模型失败，删除已取消：${switched.error || '未知原因'}`,
      };
    }
  }

  try {
    if (isBundled) {
      await removeBundledModel({ id: entry.id, userDataDir: app.getPath('userData') });
    } else {
      await deleteImportedModel({ id: entry.id, userDataDir: app.getPath('userData') });
    }
  } catch (err) {
    console.warn('[miya] 模型删除失败：', err?.message);
    return { ok: false, error: err?.message || String(err) };
  }
  // 删掉的形象可能正是当前在用的那个，主进程已经把它切走了——
  // 告诉设置窗口现在该选哪个。
  notifyModelsChanged(settings.modelId);
  broadcastSettings(settings);
  // modelId 一并带回去：设置窗口刷新下拉框时据此决定选中项，
  // 不必自己猜「删完之后 Miya 跑的是哪个」。
  return { ok: true, id: entry.id, name: entry.name, modelId: settings.modelId };
}

/**
 * 把总音量推给宠物窗口。
 *
 * 音量作用在渲染层的主增益上，所以主进程只管「把值送过去」。
 */
function pushVolume() {
  if (!win || win.isDestroyed()) return;
  const volume = assistant?.getState()?.sound?.volume;
  if (typeof volume !== 'number') return;
  win.webContents.send('pet:volume', { volume });
}

/**
 * 「音乐插件在放歌吗」的推送。
 *
 * 音乐引擎跑在插件藏起来的窗口里，宠物窗口看不见这个状态——
 * 切 clip 时如果音乐在响，sound:true 的原声要折半，只能由主进程盯着推。
 *
 * 推送只认真的变了那次：音乐的播放头每 250ms 出一次状态，
 * 每次都推的话宠物窗口会被无意义的 IPC 打满。
 * 渲染层重载时 lastPushed 对得上但它没收到过——
 * 所以 onRendererReady 会把标记清掉再补推一次。
 */
let lastPushedMusicPlaying = null;
/** 音乐插件当前在不在放歌（插件没装/没启用就当没在放）。 */
function musicPlayingNow() {
  try {
    return Boolean(plugins?.get('music-player')?.instance?.snapshot?.()?.playing);
  } catch {
    return false;
  }
}
function pushMusicPlaying(playing = musicPlayingNow(), force = false) {
  const value = Boolean(playing);
  if (!force && value === lastPushedMusicPlaying) return;
  lastPushedMusicPlaying = value;
  if (!win || win.isDestroyed()) return;
  win.webContents.send('pet:musicPlaying', { playing: value });
}

/**
 * 把「点 Miya 时的声音」池子的成分推给宠物窗口。
 *
 * 抽签在渲染层做（静音模型声音的决定必须赶在动作启动之前，
 * 而动作是点击那一刻同步触发的——主进程来不及回话），
 * 所以主进程只负责把「池子里有什么」送过去。
 *
 * 「有没有 Key」是异步的：key 存在本机，主进程读得到，渲染层读不到。
 */
async function pushTapVoice() {
  if (!win || win.isDestroyed()) return;
  const state = assistant?.getState();
  const keyStatus = await apiKeyStatus(app.getPath('userData'), ROOT).catch(() => ({
    configured: false,
  }));
  const payload = buildTapVoicePayload({
    tapTalk: state?.tapTalk,
    ttsEnabled: state?.tts?.enabled,
    hasKey: keyStatus.configured,
  });
  win.webContents.send('pet:tapVoice', payload);
}

/** 渲染层就绪：补发积压的切换请求，并重新广播一次设置。 */
function onRendererReady() {
  rendererReady = true;
  deliverPendingSwitches();
  // 启动期间到达的设置广播同样可能被丢弃（监听器那时还没注册），
  // 重新广播一次当前设置：缩放/透明度/形象 id 都以这一刻的为准。
  broadcastSettings(settings);
  // 音效开关也要在这里发一次：渲染层的提示音**默认是开的**，
  // 而用户可能在上一轮会话里把它关掉了。
  // 早于这一刻发是发不到的——监听器那时还没注册（webContents.send 会被丢弃）。
  if (win && !win.isDestroyed()) {
    win.webContents.send('pet:soundEnabled', {
      enabled: assistant?.getState()?.sound?.enabled !== false,
    });
  }
  // 音量也一样要在这一刻补发一次：渲染层的监听器在那之前还没注册，
  // 发过去的推送会被丢弃（decisions.md #23 记过这个坑）。
  pushVolume();
  // 音乐状态同理：标记清掉再推一次，别被去重吞掉——
  // 新渲染层一个字节都没收到过。
  lastPushedMusicPlaying = null;
  pushMusicPlaying();
  // 「点 Miya 时的声音」池子同理：渲染层要靠它决定这一次出声还是不出声。
  void pushTapVoice();
  // Miya 的忙闲状态同理：它此刻可能正在干活，
  // 而那个推送是在监听器注册前发出去的。
  if (win && !win.isDestroyed()) {
    win.webContents.send('pet:state', { state: assistant?.getPetState?.() || 'idle' });
  }
}

/**
 * 渲染层报告「模型加载失败」或「渲染层自身崩溃」。
 *
 * 渲染层的 console.* 不进终端：用户在 `npm start` 里只会看到一份干净的日志
 * 和一个全透明的空窗口——完全不可见的失败。
 * 所以失败必须由主进程留痕：终端里一条 console.error，用户看得见。
 *
 * **kind 必须区分开**：只有真正的模型加载失败才回退磁盘上的 modelId。
 * 渲染层因为别的原因崩溃时，模型可能好好的——那时回退 modelId
 * 会把用户选好的形象悄悄丢掉，换成一个他没选过的。
 */
function onModelError(info) {
  const kind = typeof info === 'object' && info?.kind ? info.kind : 'model-load';
  const isModelLoad = kind === 'model-load';
  const message = typeof info === 'string' ? info : info?.message || String(info);
  if (isModelLoad) {
    console.error('[miya] 模型加载失败：', message);
  } else {
    console.error('[miya] 渲染层异常：', message);
  }
  if (!IS_E2E) {
    // 弹窗让失败在界面上也看得见（不阻塞主进程）。
    dialog
      .showMessageBox({
        type: 'error',
        title: personaText(isModelLoad ? 'Miya · 模型加载失败' : 'Miya · 渲染层异常'),
        message: personaText(isModelLoad ? 'Miya 模型加载失败' : 'Miya 渲染层发生异常'),
        detail: isModelLoad
          ? `${message}\n\n` +
            '若模型文件不完整，删掉 assets/models/ 下对应的目录，' +
            '再用素材工具工程重新出一次素材并发布回来。'
          : `${message}\n\n` +
            '这是渲染层的问题，与模型文件无关；磁盘上选择的形象不会被改动。' +
            '若持续出现，请重启应用。',
        buttons: ['知道了'],
      })
      .catch(() => {});
  }
  if (!isModelLoad) {
    // 不是模型加载失败：不动磁盘上的 modelId。
    return;
  }
  // 磁盘上的 modelId 指向一个加载不了的形象 → 下次启动还是空白，
  // 而用户根本不知道该删哪个文件。回退到注册表首项（应用自己的默认值），
  // 让下一次启动有机会把 Miya 显示出来。
  void resetModelIdToFallback();
}

/** 把磁盘上的 modelId 回退到注册表首项（加载失败后的兜底）。 */
async function resetModelIdToFallback() {
  const models = await readModelRegistry();
  const fallback = models[0]?.id;
  if (!fallback || settings?.modelId === fallback) return;
  console.warn(`[miya] modelId 回退到默认形象 ${fallback}（原值加载失败）`);
  persist({ modelId: fallback });
  broadcastSettings(settings);
}

function writeSettings() {
  // 串行化：若上一次写入还没落盘，新的写入必须排在它后面。
  // 否则两次写入重叠时，先发的旧内容可能后落盘，把新设置覆盖掉。
  const p = (pendingWrite || Promise.resolve())
    .catch(() => {})
    .then(() => saveSettings(app.getPath('userData'), settings))
    .catch((err) => {
      // 写失败必须留痕：用户改了设置没生效，却既没有现象也没有日志，无从排查。
      console.warn('[miya] settings 保存失败：', err?.message);
    })
    .finally(() => {
      if (pendingWrite === p) pendingWrite = null;
    });
  pendingWrite = p;
  return p;
}

/**
 * 退出前把待写入的东西落盘——否则用户在 300ms 防抖窗口内退出，改动就丢了。
 *
 * before-quit 的处理器是同步的，异步写盘不会被等待——所以必须 preventDefault
 * 拦住退出，等写完再 app.quit()。
 *
 * **整个退出流程只有一个 before-quit 处理器**：分成两个的话，
 * 第一个 flush 完助理就 stop()，第二个再 flush 时助理已经没有待写的东西了——
 * 真正在写的那份没人等，用户刚加的待办就这么丢了。
 */
let quitting = false;

function flushPendingSave(event, assistantWrite) {
  // 要覆盖两种情况：还有防抖计时器没触发；或者写入已经在进行中。
  // 只看 saveTimer 不够——计时器触发后会把 saveTimer 置空，
  // 此刻退出的话 writeFile 已经把文件截断成 0 字节却还没写完。
  //
  // 助理的待办/提醒也是防抖写的，它的落盘由调用方一起带进来等——
  // 否则用户在 300ms 内退出，刚加的待办就没了。
  if (!saveTimer && !pendingWrite && !assistantWrite) return;
  event.preventDefault();
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
    writeSettings();
  }
  const wait = Promise.all([pendingWrite || Promise.resolve(), assistantWrite || Promise.resolve()]);
  // 写失败也要退出：拦着不让退比丢一次设置更糟。
  // 用 catch 而不是 finally：finally 里抛出的拒绝没人接。
  wait.catch(() => {}).finally(() => app.quit());
}

function toggleVisible() {
  if (!win) return;
  const next = !win.isVisible();
  if (next) {
    // 召唤 Miya = 想看见它：停靠中的 Miya 先取回来，
    // 否则用户召唤来的是一条 24px 的窄边。
    system?.retrievePet?.();
    win.showInactive();
  } else {
    win.hide();
  }
  persist({ visible: next });
}

/**
 * 唤醒输入框：把插件面板叫出来，焦点落在它的输入框上。
 *
 * **再按一次就收回去**：面板开着的时候按同一个快捷键，
 * 面板自己藏起来（快捷键是唯一的「按一下开、按一下关」的手感）。
 *
 * Miya 被藏着时先把它请出来——面板是摆在 Miya 旁边的，
 * Miya 不在的话用户看到的是一块悬空的输入框。
 */
function toggleInputBox() {
  if (!panel) {
    openPanel();
    return;
  }
  if (panel.isOpen()) {
    panel.hide();
    return;
  }
  if (growthWindow?.isInside()) return openPanel();
  if (win && !win.isDestroyed() && !win.isVisible()) {
    // 召唤 Miya = 想看见它：停靠中的 Miya 先取回来，
    // 否则用户召唤来的是一条 24px 的窄边。
    system?.retrievePet?.();
    win.showInactive();
    persist({ visible: true });
  }
  openPanel();
}

function openSettings() {
  // 设置窗口是单例：重复打开只聚焦已有窗口。
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show();
    settingsWin.focus();
    return;
  }
  // 普通边框窗口：需要标题栏与关闭按钮，
  // 因此不是透明、不是无边框、也不置顶。
  //
  // 宽度 640：左边是分区目录（190），右边是内容区。
  // 高度 720：加上标题栏不能超过 768 高的屏幕，
  // 不然窗口开在屏幕外。
  settingsWin = new BrowserWindow({
    width: 640,
    height: 720,
    minWidth: 460,
    minHeight: 420,
    resizable: true,
    minimizable: false,
    maximizable: false,
    title: `${currentPersonaName()} · 设置`,
    autoHideMenuBar: true,
    icon: appIconPath(ROOT),
    // 无边框：标题栏由页面自己画（与插件的独立窗口同一套）。
    frame: false,
    hasShadow: true,
    // 先藏着，等页面画好再显示：窗口自己的底色跟主题一致，
    // 免得深色主题下先亮一下再变暗，很扎眼。
    show: false,
    backgroundColor: themeBackgroundColor(),
    webPreferences: {
      preload: join(ROOT, 'src', 'preload', 'index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  settingsWin.once('ready-to-show', () => {
    if (settingsWin && !settingsWin.isDestroyed()) settingsWin.show();
  });
  // 快捷键录制：主进程接管按键捕获。
  //
  // 用 before-input-event 而不是渲染层的 keydown：它给的是
  // {key, control, alt, shift, meta}，正好是拼加速键串要的东西，
  // 而且能 preventDefault——不然那一次按键会漏进页面的输入框
  // （规格 §4.3②）。
  //
  // 处理器在 src/main/hotkeyCapture.js 里：这段接线是「全局快捷键」
  // 唯一的按键入口，而它在浏览器里按不出来（Playwright 的合成按键
  // 不经过 before-input-event），所以必须能单测。
  settingsWin.webContents.on('before-input-event', makeHotkeyCapture(system));
  settingsWin.loadURL(appUrl('/src/settings/index.html'));
  // 关掉设置窗口不退出应用：宠物窗口还在（顶多是被隐藏），
  // window-all-closed 不会因为它而触发。
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
}

/**
 * 右键菜单「动作」点了某一项：把动作推给渲染层播放。
 *
 * group / index 已按菜单构建时的清单校验过，渲染层会再夹紧一次——
 * 菜单可能是按上一个形象建的。
 */
function playMenuMotion(group, index) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('pet:playMotion', { group, index });
}

/**
 * 播送礼的片段。
 *
 * 形象里没有这个片段就当没这回事：换过的形象不必都有送礼动作。
 */
function playGiftClip() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('pet:playClip', { id: GIFT_CLIP_ID });
}

/**
 * 某个动作现在能不能用。
 *
 * 门禁只管内置 Miya 的片段：用户导入的形象我们不知道它的语义，
 * 锁了就等于把它弄坏（没有 clip 的 Live2D / Spine 也一律放行）。
 */
function isActionUnlocked(id) {
  if (!petClips.length) return true;
  return (growth?.unlockedActionIds() || []).includes(id);
}

/** 动作 id → 显示名（气泡里点名解锁了什么）。 */
function actionLabel(id) {
  return petClips.find((c) => c.id === id)?.label || id;
}

/**
 * 动作 id → 预览图地址。
 *
 * 预览图是当前形象的片段截成的小 GIF（`scripts/assets/models/make-outfit.mjs` 生成的），
 * 放在模型目录里。别的形象没有预览图。
 */
function actionPreviewUrl(id) {
  if (!isBuiltinMiyaClip(id)) return '';
  const list = Array.isArray(modelRegistry) ? modelRegistry : [];
  const entry = list.find((m) => m.id === settings?.modelId);
  const base = entry?.source === 'bundled' ? `/assets/models/${entry.id}` : '/assets/models/miya';
  // 预览图跟着身上那套服装走：每套服装都有自己的一套动作片。
  const outfit = equippedOutfit();
  const dir = outfit?.source === 'mod' ? MOD_OUTFITS_URL_PREFIX+'/'+entry.id+'/'+outfit.dir+'/preview' : outfit?.dir ? `${base}/${outfit.dir}/preview` : `${base}/preview`;
  return `${dir}/${id}.gif`;
}

/**
 * 旅游页左边那一栏：身上这套服装的旅游片。
 *
 * 旅游片是系统内置动作：不进动作列表，只在旅游页露个面。
 */
function travelClipList() {
  const outfit = equippedOutfit();
  if (!outfit?.dir) return [];
  const list = Array.isArray(modelRegistry) ? modelRegistry : [];
  const entry = list.find((m) => m.id === settings?.modelId) || list[0];
  if (!entry || entry.source !== 'bundled') return [];
  const base = (outfit.source === 'mod' ? MOD_OUTFITS_URL_PREFIX : '/assets/models')+'/'+entry.id+'/'+outfit.dir;
  return currentOutfitClips
    .filter((c) => isSystemAction(c) && c.id.startsWith('travel-'))
    .map((c) => ({ id: c.id, label: c.label, url: `${base}/${c.file}` }));
}

/** 把已解锁的动作集合推给宠物渲染层（播放层的门禁）。 */
function broadcastUnlockedActions() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('pet:growthActions', growth?.unlockedActionIds() || []);
}

/** 最近一次出题的时间（30 分钟内不再出第二题）。 */
let lastQuizAt = 0;

/**
 * Miya 想考用户一题：弹选择卡、收答案、本地判分。
 *
 * 判分不问模型——答案就在题目里，比一次模型调用便宜得多。
 */
async function askQuiz(quiz) {
  if (!growth || settings?.growthEnabled === false || !quiz) return null;
  const now = Date.now();
  if (now - lastQuizAt < QUIZ_THROTTLE_MS) return null;
  lastQuizAt = now;

  await growth.recordQuizAsked();
  // 卡片是阻塞的：用户不答就一直挂着，后面的消息全排着等。
  // 给它一个时限，到点当没人回答，Miya 才不会从此不说话。
  const chosen = await bubble?.showChoice?.({
    title: `${currentPersonaName()} 想问你`,
    question: quiz.question,
    options: quiz.options,
    ttlMs: QUIZ_CARD_TTL_MS,
  });
  if (!chosen) return null;

  const correct = isQuizCorrect(quiz, chosen);
  await growth.recordQuiz(correct);
  bubble?.show?.({
    text: correct ? '答对啦！' : `不对哦，正确答案是「${quiz.answer}」`,
  });
  return chosen;
}

/** 成长数据 + 界面上要跟着变的那几样（人设名、年龄、头像）。 */
function growthPayload() {
  const view = growth?.view();
  if (!view) return null;
  const state = growth.state();
  return {
    ...view,
    personaName: currentPersonaName(),
    age: 18,
    avatar: currentAvatarUrl(),
    // 形象自己那张头像：换过外观之后，「原头像」那一格还得指着它。
    modelAvatar: currentModelAvatarUrl(),
    portrait: currentPortraitUrl(),
    // 壁纸：现在用的那张 + 已解锁的清单（「藏品 → 壁纸」里挑）。
    wallpaper: currentWallpaper(),
    wallpapers: WALLPAPERS.filter((w) => growth?.isUnlockedCollectible('wallpaper', w.id)),
    // 外观：已解锁的那几样 + 当前选中的。
    appearance: {
      avatars: appearanceItems('avatar', state),
      frames: appearanceItems('frame', state),
      // 「形象 → 壁纸」：已解锁的清单 + 用户自己上传的那几张。
      wallpapers: [
        ...WALLPAPERS.filter((w) => growth?.isUnlockedCollectible('wallpaper', w.id)),
        ...customWallpapers.map(customWallpaperItem),
      ],
      avatarId: String(settings?.avatarId || ''),
      frameId: String(settings?.avatarFrame || ''),
      frame: currentFrameUrl(),
    },
    // 「收藏」页用：已解锁的动作。
    motions: unlockedMotionList(petMotions, isActionUnlocked).map((m) => ({
      ...m,
      preview: actionPreviewUrl(m.group),
    })),
    // 旅游：目的地、正在进行的行程、点亮了的省与旅行笔记。
    travel: travel?.view() || null,
    // 旅游页左边那一栏放的旅游片。
    travelClips: travelClipList(),
  };
}

/** 一类外观的清单：只列解锁了的那几样。 */
function appearanceItems(kind, state) {
  const list = appearanceList(kind)
    .filter((item) => isAppearanceUnlocked(state, kind, item))
    .map((item) => ({
      id: item.id,
      label: item.label,
      image: item.image,
    }));
  // 用户自己上传的那几张头像也列进去。
  if (kind === 'avatar') {
    customAvatars.forEach((a) => {
      list.push({
        id: a.id,
        label: a.label,
        image: a.url,
        custom: true,
      });
    });
  }
  return list;
}

/**
 * 换外观（头像 / 头像框）。
 *
 * 渲染层不是可信边界：等级不够的一律不换，空 id 是「用默认」。
 */
function setGrowthAppearance(kind, id) {
  const key = kind === 'avatar' ? 'avatarId' : kind === 'frame' ? 'avatarFrame' : '';
  if (!key) return false;
  const value = String(id || '').trim();
  if (value) {
    if (kind === 'avatar' && value.startsWith('avatar-') && customAvatarUrl(value)) {
      // 用户自己上传的头像：没有等级门槛。
    } else {
      const item = appearanceList(kind).find((a) => a.id === value);
      if (!item) return false;
      if (!isAppearanceUnlocked(growth?.state?.(), kind, item)) return false;
    }
  }
  const next = persist({ [key]: value });
  broadcastSettings(next);
  broadcastGrowth();
  // 面板输入框左侧那颗头像也用它：换完立刻生效。
  panel?.sendAvatar?.();
  return true;
}

/**
 * 换壁纸（「形象 → 壁纸」里点一下）。
 *
 * 渲染层不是可信边界：id 不在清单里、或者还没解锁的，一律不换。
 * 用户自己上传的壁纸没有等级门槛。
 */
function setGrowthWallpaper(id) {
  const value = String(id || '').trim();
  if (value) {
    if (customWallpaperUrl(value)) {
      // 用户自己上传的壁纸：没有等级门槛。
    } else {
      if (!WALLPAPERS.some((w) => w.id === value)) return false;
      if (growth && !growth.isUnlockedCollectible('wallpaper', value)) return false;
    }
  }
  const next = persist({ wallpaperId: value });
  broadcastSettings(next);
  broadcastGrowth();
  return true;
}

/** 把成长数据推给设置页与成长页。 */
function broadcastGrowth() {
  const view = growthPayload();
  if (!view) return;
  const targets = [settingsWin].filter(Boolean);
  for (const w of targets) {
    if (!w.isDestroyed()) w.webContents.send('pet:growthData', view);
  }
  growthWindow?.send?.(view);
}

/**
 * 托盘菜单与右键菜单共用的动作表。
 *
 * 两处各写一份的后果很具体：加一个动作要改两处，
 * 漏一处就是「托盘菜单里那个项点了没反应」。
 */
function menuActions() {
  return {
    toggleVisible,
    openSettings,
    quit: () => app.quit(),
    toggleClickThrough: () => system?.toggleClickThrough?.(),
    isClickThrough: () => settings?.clickThrough === true,
    isDocked: () => system?.getState?.().dock != null,
    retrievePet: () => system?.retrievePet?.(),
    personaName: () => currentPersonaName(),
    listMotions: () => petMotions,
    isActionUnlocked,
    isGrowthEnabled: () => settings?.growthEnabled !== false,
    openTheater: () => theater?.open(),
    openGrowth: () => {
      if (settings?.growthEnabled === false) return;
      growthWindow?.open?.();
    },
    // 调试台：调试模式开着时才有这一项（见 src/main/menuTemplate.js）。
    isDebugMode: () => Boolean(settings?.debugMode),
    openDebugConsole: () => {
      debugWindow?.open?.();
    },
    playMotion: playMenuMotion,
  };
}

/**
 * 重建托盘菜单。
 *
 * 托盘菜单**只在启动时构建一次**，所以「鼠标穿透」的勾选状态、
 * 「取回 Miya」的出现与消失都靠重建来同步——否则菜单会一直显示旧状态。
 */
function refreshTrayMenu() {
  if (!tray) return;
  trayMenu = buildTrayMenu(menuActions());
  tray.setContextMenu(trayMenu);
}

function showContextMenu() {
  if (!win) return;
  buildContextMenu(menuActions()).popup({ window: win });
}

/**
 * 打开插件面板：双击 Miya 时走这条路。
 *
 * 面板**懒创建**（见 src/main/panel.js）：它就摆在 Miya 旁边，
 * 用户双击一下角色就该有个搜索框；功能入口则从右键菜单搬到了这里。
 *
 * 启动那几秒里面板控制器还没建好（它排在插件宿主之后）：
 * 那时来的请求要**记下来**，等控制器建好再开——
 * 丢掉的话，用户开机后马上双击 Miya，面板就是不出来。
 */
function openPanel() {
  if (!panel) {
    pendingPanelOpen = true;
    return;
  }
  if (growthWindow?.isInside()) {
    growthWindow.window.webContents.send('island:inputOpen');
    return panel.show(growthWindow.window);
  }
  panel.show();
}

/**
 * 渲染层报告「有文件被拖到了 Miya 身上」。
 *
 * 只报**文件名与大小**：路径本身不落盘、不外传——
 * 用户拖进来的是他自己的文件，没必要被记录下来。
 */
async function reportDroppedFile(filePath) {
  try {
    const info = await stat(filePath);
    const name = basename(filePath);
    const size = info.isDirectory() ? '文件夹' : formatBytes(info.size);
    assistant?.say?.(`收到 ${name}（${size}）`, { emotion: 'surprised', sound: 'tap' });
  } catch (err) {
    console.warn('[miya] 拖放的文件读不到：', err?.message);
    assistant?.say?.('这个文件我打不开', { emotion: 'sad', sound: 'error' });
  }
}

/** 字节数说成人话。 */
function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '未知大小';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

app.whenReady().then(async () => {
  // Windows 任务栏按 AppUserModelId 分组：不给的话，
  // Miya 的窗口会和别的 Electron 应用混进同一个按钮里（还带 Electron 的图标）。
  app.setAppUserModelId('desk-pet.app');
  // Electron 默认带一套应用菜单（文件/编辑/视图…）。Windows 上按 Alt 会把它叫出来，
  // 那次按键就录不进快捷键了。托盘菜单与右键菜单是另外 build 的，不受影响。
  Menu.setApplicationMenu(null);
  // F12 打开开发者工具：默认不给，设置里勾上才有。
  app.on('web-contents-created', (_event, contents) => {
    contents.on('before-input-event', (event, input) => {
      if (input?.key !== 'F12') return;
      event.preventDefault();
      if (settings?.devtoolsEnabled) contents.toggleDevTools();
    });
  });
  // 把 Alt+Space 这类系统键握在手里：Windows 那边就再也弹不出那个菜单。
  holdSystemAccels();
  // 用户导入的 Live2D 模型存在 userData 里（安装目录可能没有写权限），
  // 给它一个虚拟根：渲染层就能用和内置模型一样的 URL 形状去取它们。
  //
  // 用户自己的插件也在 userData 里（userData/plugins/<插件名>/），
  // 同样给它一个虚拟根——插件的页面就是这么被加载的。
  registerAppProtocol(ROOT, virtualRoots(), () => themeState());
  settings = await loadSettings(app.getPath('userData'));
  // 形象注册表与服装表：头像、全身像都要跟着「当前形象 + 当前服装」走。
  await refreshOutfits();
  await loadCustomAvatars();
  await loadCustomWallpapers();
  // 主题清单：themes 目录里的 css 文件（设置页来问的时候会现读一遍）。
  themes = await loadThemeList(ROOT);
  // 主题要在窗口起来之前就定好：原生控件（滚动条、菜单）也跟它走。
  applyTheme();
  // 「跟随系统」：系统的深浅色变了，界面也得跟着变。
  nativeTheme.on('updated', () => {
    if (normalizeMode(settings?.mode) !== MODE_SYSTEM) return;
    const next = resolveMode(MODE_SYSTEM, nativeTheme.shouldUseDarkColors);
    // 明暗没变就别再广播：改 themeSource 本身也会触发这个事件。
    if (next === lastScheme) return;
    applyTheme();
  });
  // 没有保存过位置时不需要在这里补默认值：createPetWindow 的 restorePosition
  // 会用真实视口尺寸算出主显示器右下角，避免这里写死 300×560 与清单脱节。
  // 必须先注册 IPC 再创建窗口：渲染层页面一加载就会调用 getSettings()，
  // 顺序反了会撞上 "No handler registered"。
  registerIpc({
    getSettings: () => settings,
    getTheme: () => themeState(),
    // 主题清单：启动时读的那一份。新加的主题文件要重启才认——
    // 样式表是页面加载时一起拉下来的，列出来了却没样式比不列更糟。
    listThemes: () => themes.map((t) => ({ ...t })),
    saveSettings: (patch) => {
      // 服装必须走 switchOutfitTo 的等级校验和桌面回执。
      const { outfitId: ignoredOutfit, ...preferences } = patch || {};
      const next = persist(preferences);
      // 缩放/透明度改完必须立刻广播给宠物窗口，
      // 否则「改了设置没反应」——落盘是 300ms 之后的事，生效是现在。
      broadcastSettings(next);
      return next;
    },
    listModels: readModelRegistry,
    switchModel: (modelId) => switchModelTo(modelId),
    listOutfits: () => listOutfits(),
    outfitClips: (outfitId, modelId) => outfitClipsOf(outfitId, modelId),
    outfitInfo: (outfitId, modelId) => outfitInfoOf(outfitId, modelId),
    outfitInfos: (modelId) => outfitInfosOf(modelId),
    switchOutfit: (outfitId) => switchOutfitTo(outfitId),
    // 导入 / 删除用户自己的 Live2D 模型。两者都要弹原生对话框，
    // 所以主进程会校验发起方是不是设置窗口。
    importModel: (event) => importModel(event),
    deleteModel: (event, modelId) => deleteModel(event, modelId),
    confirmDispatchOff: (event) => confirmDispatchOff(event),
    onOpenSettings: openSettings,
    onShowContextMenu: showContextMenu,
    // 双击 Miya：弹出插件面板。
    onOpenPanel: openPanel,
    // 小窝里点空白处：把插件面板收起来。
    onClosePanel: () => panel?.hide(),
    // 场景里的东西点了要开一个插件（唱片机 → 音乐播放器）。
    onOpenPluginWindow: (pluginId) => plugins?.openWindow?.(pluginId, 'window') ?? null,
    // Miya 被点了：主进程据此念一句台词（读的是预先生成好的缓存）。
    onTap: () => {
      assistant?.tapTalk?.();
    },
    // 拖拽的增量位移：累加到**期望位置**上，夹紧后才落到窗口，并持久化实际位置。
    //
    // 增量式是刻意的：渲染层把「这一段拖了多远」递过来，
    // 累加结果正好等于光标相对按下点的总位移，窗口不会与光标脱节。
    onMoveBy: (dx, dy) => {
      system?.moveBy?.(dx, dy);
    },
    // 新一次拖拽开始：期望位置重新对齐当前窗口位置。
    onDragStart: () => {
      system?.dragStart?.();
    },
    // 拖拽结束：判定要不要停靠。
    //
    // 期望位置的累加器由控制器自己清——清不掉也不会串台，
    // 因为下一次 dragStart 会重新对齐。
    onDragEnd: () => {
      system?.dragEnd?.();
    },
    // 渲染层量出的可见矩形（Miya 本体在窗口里的哪一块）。
    onVisibleRect: (rect) => {
      visibleRect = rect || null;
      system?.setVisibleRect?.(rect);
      persistVisibleRect(rect);
    },
    // 「光标落在形象的透明处」：那块空白不吃点击。
    onSetClickThrough: (enabled) => {
      system?.setPixelClickThrough?.(enabled);
    },
    // 渲染层注册好推送频道的监听器了。
    onRendererReady,
    // 渲染层回报「这段语音播完了」——
    // 「先应一声」要靠它决定什么时候把答案气泡放出来。
    onSpeechEnded: (id) => {
      assistant?.notifySpeechEnded?.(id);
    },
    // 渲染层报告形象切换的结果（成功 / 失败 / 被顶掉）。
    onModelSwitchResult,
    // 渲染层报告模型加载失败（启动阶段）。
    onModelError,
    // 渲染层上报当前形象有哪些动作（右键菜单「动作」子菜单按它建）。
    // 渲染层不是可信边界：上报的清单在这里再校验一遍。
    onMotionsReported: (list) => {
      // 系统内置动作不进菜单：它们只由系统自己触发。
      petMotions = sanitizeMotions(list).filter((m) => !isSystemAction(m));
      // 托盘菜单只在启动时构建一次：形象切换后它里面的「动作」会过期，
      // 必须重建，否则托盘菜单里播的还是上一个形象的动作。
      refreshTrayMenu();
    },
    // 渲染层上报形象有哪些 clip：提示词里「你能做出的动作」按它列。
    onClipsReported: (list) => {
      petClips = sanitizeReportedClips(list);
      // 片段换了，解锁集合要跟着重算并推给渲染层。
      broadcastUnlockedActions();
      // 托盘菜单要重建：动作的门禁要看片段清单，
      // 清单没到之前门禁是放行的（此时菜单里摆着全部动作）。
      refreshTrayMenu();
    },
    // —— 桌面助理 ——
    // 助理状态：设置窗口用它显示与修改偏好。
    getAssistantState: () => assistant?.getState() || null,
    // 工具清单：设置窗口用它列出「启用/停用」与「以后不问」的工具。
    //
    // **只回给人看的字段**：工具表里还有实现（run），那东西不该进渲染层。
    //
    // **用 listAll 而不是 list**：list 只给开着的工具，
    // 设置界面得**看见关掉的那些**，否则用户没法把它们打开。
    listAgentTools: () =>
      (assistant?.agentTools?.listAll?.() || []).map((t) => ({
        name: String(t?.name || ''),
        label: String(t?.label || t?.name || ''),
        // 来源：内置工具没有 owner，插件工具的 owner 是插件 id。
        owner: String(t?.owner || ''),
        // 介绍与入参：设置页的抽屉要给用户看这个。
        description: String(t?.description || ''),
        parameters:
          t?.parameters && typeof t.parameters === 'object' && !Array.isArray(t.parameters)
            ? t.parameters
            : null,
        // 风险等级：决定这个工具用起来要不要用户点头。
        risk: String(t?.risk || ''),
      })),
    saveAssistantPrefs: (patch) => {
      const next = assistant?.update(patch || {});
      // 人设名变了：广播给所有窗口，页面文字跟着换。
      if (patch && typeof patch === 'object' && patch?.llm?.persona && patch.llm.persona.name !== undefined) {
        const newName = personaNameOf(assistant?.getState?.());
        broadcastPersonaName(newName);
      }
      // 音效开关要立刻生效：它作用在渲染层的提示音上。
      if (typeof patch?.sound?.enabled === 'boolean' && win && !win.isDestroyed()) {
        win.webContents.send('pet:soundEnabled', { enabled: patch.sound.enabled });
      }
      // 总音量同理：拖滑块时音量要立刻变，落盘是 300ms 之后的事。
      if (typeof patch?.sound?.volume === 'number') pushVolume();
      // 音色/台词/开关改了 → 池子的成分变了，渲染层要立刻知道。
      if (patch?.tts || patch?.tapTalk) void pushTapVoice();
      return next;
    },
    // 语音状态：只回掩码，**绝不回明文 key**。
    getTtsStatus: async () => {
      const status = await apiKeyStatus(app.getPath('userData'), ROOT);
      return { ...status, voices: SUGGESTED_VOICES };
    },
    setTtsApiKey: async (key) => {
      const mask = await saveApiKey(app.getPath('userData'), key);
      // Key 有没有，直接决定「点 Miya 时能不能念台词」。
      void pushTapVoice();
      // 刚填上 Key：台词的语音现在才生成得出来。
      assistant?.prewarmTapLines?.();
      return { ok: true, mask };
    },
    // 对话（LLM）的 key 状态：只回掩码，**绝不回明文 key**。
    // 留空表示沿用 MiniMax 的那个 key。
    getLlmStatus: async () => llmKeyStatus(app.getPath('userData'), ROOT),
    setLlmApiKey: async (key) => {
      const mask = await saveLlmApiKey(app.getPath('userData'), key);
      return { ok: true, mask };
    },
    // 渲染层报告拖放到 Miya 上的文件。
    onDroppedFile: (filePath) => {
      if (typeof filePath !== 'string' || filePath === '') return;
      void reportDroppedFile(filePath);
    },
    // —— 系统级开关（第六部分）——
    // 设置窗口要读当前状态（勾选框、快捷键、停靠边）。
    getSystemState: () => system?.getState?.() || null,
    // 开始/取消录制快捷键。真正的按键捕获在主进程（before-input-event）。
    // slot 指的是**哪一个**快捷键（见 shared/hotkeys.js 的槽位清单）。
    recordHotkey: (slot) => system?.startRecording?.(slot) || false,
    cancelHotkeyRecording: () => system?.cancelRecording?.() || false,
    // 清除一个快捷键（= 不设它）。只有允许为空的槽位能清。
    clearHotkey: (slot) => system?.clearHotkey?.(slot) || false,
    // —— 插件 ——
    // 设置窗口的「插件」分区：列出全部插件、开关它们。
    //
    // 插件宿主是**后**建的（它要扫盘），所以这里取的是实时变量：
    // 调用发生在宿主就绪之后，那时 plugins 已经不是 null 了。
    listPlugins: () => plugins?.listAll() || [],
    readPluginSkill: (id) => plugins?.readPluginSkill?.(String(id || '')) ?? null,
    setPluginEnabled: (id, enabled) => {
      const result = plugins?.setEnabled(String(id || ''), Boolean(enabled));
      // 关掉音乐插件时引擎被停掉、却不再报任何状态：
      // 渲染层要是没等到「停了」，clip 原声会永远折半下去。
      if (String(id || '') === 'music-player') {
        if (Boolean(enabled)) pushMusicPlaying();
        else pushMusicPlaying(false, true);
      }
      return result;
    },
    // 这个插件接不接给 agent：它的工具与技能挂不挂进 agent 的表。
    setPluginAgentEnabled: (id, enabled) =>
      plugins?.setAgentEnabled(String(id || ''), Boolean(enabled)),
    getPersonaName: () => personaNameOf(assistant?.getState?.()),
    getGrowthView: () => growthPayload(),
    onOpenGrowth: () => growthWindow?.open?.(),
    // 调试台：调试模式没开时，窗口控制器自己会拒开。
    onOpenDebugConsole: () => debugWindow?.open?.(),
    checkinGrowth: async () => {
      const r = await growth?.checkin?.();
      return { ...(r || { ok: false, gained: 0 }), view: growthPayload() };
    },
    // 成长页打开了「家」页：好感度加一点，冷却期内不加。
    visitHouseGrowth: async () => {
      const r = await growth?.visitHouse?.();
      return { ...(r || { gained: 0, cooled: true }), view: growthPayload() };
    },
    // 成长页「收藏」点了某个动作：让它播出来。
    playGrowthMotion: (payload) => {
      const group = String(payload?.group || '');
      const index = Number(payload?.index);
      if (!canPlayMotion(petMotions, group, index, isActionUnlocked)) return false;
      playMenuMotion(group, index);
      return true;
    },
    // 成长页「形象」：换头像 / 头像框。
    // 渲染层不是可信边界：等级没到的外观一律不接。
    setGrowthAppearance: (kind, id) => setGrowthAppearance(kind, id),
    // 成长页「徽章」里点选的展示名单：给的是完整名单，顺序即点的先后。
    setGrowthBadgePicks: async (ids) => {
      const picks = (await growth?.setBadgePicks?.(ids)) || [];
      return { ok: true, picks };
    },
    // 成长页「背包」里玩家拖出来的顺序：给的是完整的键名单。
    setGrowthBackpackOrder: async (keys) => {
      const r = (await growth?.setBackpackOrder?.(keys)) || { ok: false, order: [] };
      return r;
    },
    // 成长页「背包」里的垃圾桶：丢进去、拿回来、彻底丢弃。
    setGrowthTrashItem: async (key) => {
      const r = (await growth?.throwToTrash?.(key)) || { ok: false, reason: 'unknown' };
      broadcastGrowth();
      return r;
    },
    setGrowthRestoreItem: async (key) => {
      const r = (await growth?.restoreFromTrash?.(key)) || { ok: false, reason: 'not-trashed' };
      broadcastGrowth();
      return r;
    },
    setGrowthPurgeItem: async (key) => {
      const r = (await growth?.purgeFromTrash?.(key)) || { ok: false, reason: 'unknown' };
      broadcastGrowth();
      return r;
    },
    // 小岛与背包里的食材、食物：采到、下锅、端出去、丢掉。
    gatherGrowthFood: (id, opts) => growth?.gatherFood?.(id, opts),
    cookGrowthFood: (parts) => growth?.cookFood?.(parts),
    serveGrowthFood: (uid, who) => growth?.serveFood?.(uid, who),
    discardGrowthFood: (key) => growth?.discardFood?.(key),
    setGrowthWallpaper: (id) => setGrowthWallpaper(id),
    // 背包里的唱片加进音乐播放器的歌单。
    addRecordToPlaylist: async (key) => {
      const item = growth?.backpackItem?.(key);
      if (!item || item.category !== 'record' || !item.media) {
        return { ok: false, message: '这不是唱片' };
      }
      const resolved = resolveStaticFile(ROOT, item.media);
      if (!resolved) return { ok: false, message: '这张唱片找不到' };
      const r = await plugins?.act?.('music-player', 'playlist-add-track', {
        file: resolved.filePath,
        title: item.label,
      });
      if (!r) return { ok: false, message: '音乐播放器没开着' };
      return { ok: Boolean(r.ok), message: String(r.message || '') };
    },
    // 成长页「旅游」里选定省份出发：随机解锁该省一个地点。
    startTravelProvince: async (province) => {
      const r =
        (await travel?.startByProvince?.(province)) || { ok: false, reason: 'unavailable' };
      broadcastGrowth();
      return r;
    },
    // 成长页「旅游」里点了盲盒出行：随机省份，随机解锁一个地点。
    startTravelBlindBox: async () => {
      const r = (await travel?.startBlindBox?.()) || { ok: false, reason: 'unavailable' };
      broadcastGrowth();
      return r;
    },
    // 成长页「旅游」里中途结束这趟旅行：提前回家。
    startTravelCancel: async () => {
      const r = (await travel?.cancel?.()) || { ok: false, reason: 'unavailable' };
      broadcastGrowth();
      return r;
    },
    // 设置页「系统 → 位置」里设置家：自动定位，或者手动写个地名。
    setTravelHome: async (payload) => {
      const r = (await travel?.setHome?.(payload || {})) || { mode: 'auto', name: '' };
      broadcastGrowth();
      return r;
    },
    // 设置页「系统 → 位置」里读当前记着的家。
    getTravelHome: async () => travel?.home?.() || { mode: 'auto', name: '' },
    // 把当前壁纸 / 家的场景设为系统桌面壁纸。
    setDesktopWallpaper: (imageUrlPath) =>
      desktopWallpaper?.set(imageUrlPath) ?? Promise.reject(new Error('桌面壁纸不可用')),
    // 成长页「形象」里那个加号：挑一张本地图片当头像。
    pickGrowthAvatar: () => pickCustomAvatar(),
    // 成长页里删掉一张上传的头像。
    deleteGrowthAvatar: (id) => deleteCustomAvatar(id),
    // 成长页「形象 → 壁纸」里那个加号：挑一张本地图片当壁纸。
    pickGrowthWallpaper: () => pickCustomWallpaper(),
    // 成长页里删掉一张上传的壁纸。
    deleteGrowthWallpaper: (id) => deleteCustomWallpaper(id),
  });

  // 显示器拓扑变化时缓存失效：拖拽夹紧必须按当前屏幕算。
  // 必须在 app ready 之后注册：screen 模块在 ready 之前不可用。
  screen.on('display-added', invalidateDisplayCache);
  screen.on('display-removed', invalidateDisplayCache);
  screen.on('display-metrics-changed', invalidateDisplayCache);

  win = createPetWindow({ rootDir: ROOT, settings, displays: currentDisplays() });
  startCursorTracking();

  // 系统控制器：必须在窗口建好之后创建——穿透模式要作用在窗口上。
  system = createSystemController({
    getWindow: () => win,
    getDisplays: () => currentDisplays(),
    getSettings: () => settings,
    applySettings: (patch) => persist(patch),
    // 每个快捷键槽位按下之后做什么（槽位名见 shared/hotkeys.js）。
    hotkeyActions: {
      // 呼出 / 隐藏 Miya。
      hotkey: () => toggleVisible(),
      // 唤醒输入框：把插件面板叫出来，焦点落在它的输入框上；
      // 面板已经开着就收回去。
      panelHotkey: () => toggleInputBox(),
    },
    onStateChanged: () => {
      refreshTrayMenu();
      // 设置窗口也要跟着变：用户可能是在**托盘菜单**里改的穿透，
      // 那条路不经过设置窗口自己的 saveSettings，不会自动广播。
      // 系统状态变了要广播出去：设置窗口的勾选框要跟着回退，
      // 而且它靠 getState() 里的 lastError 把失败原因显示出来。
      // persist() 自己不广播——落盘是防抖的，而「生效」不能等落盘。
      broadcastSettings(settings);
    },
    onHotkeyStatus: (status) => {
      // 设置窗口还没建时无处可发；它建好后会自己拉一次状态。
      if (settingsWin && !settingsWin.isDestroyed()) {
        settingsWin.webContents.send('pet:hotkeyStatus', status);
      }
    },
    loginItem: {
      set: (opts) => {
        // E2E 不碰注册表：写注册表会污染跑测试的机器，
        // 而且注册表项可能指向临时路径，清理不掉。
        if (IS_E2E) {
          // 但要**记住**最后一次写进去的值：`get()` 得有个东西可返回，
          // 否则「磁盘与系统登录项是否一致」这条检查永远报不一致。
          e2eLoginItem = { ...e2eLoginItem, ...opts };
          return;
        }
        app.setLoginItemSettings(opts);
      },
      get: () => (IS_E2E ? e2eLoginItem : app.getLoginItemSettings()),
    },
    shortcuts: {
      register: (acc, cb) => {
        // E2E 不占用系统级快捷键：注册是真的全局生效，
        // 跑测试的那几分钟里用户按这个组合会被应用吃掉。
        if (IS_E2E) {
          // 但**记下回调**：测试可以按它，模拟「用户按了这个键」。
          // 这样「按下 → 输入框被唤醒」这条链也能自动化
          // （真正按系统级快捷键是不能自动化做的，见 README 的已知限制）。
          e2eShortcuts.set(acc, cb);
          return true;
        }
        return globalShortcut.register(acc, cb);
      },
      unregister: (acc) => {
        if (IS_E2E) {
          e2eShortcuts.delete(acc);
          return;
        }
        globalShortcut.unregister(acc);
      },
      unregisterAll: () => {
        if (IS_E2E) {
          e2eShortcuts.clear();
          return;
        }
        globalShortcut.unregisterAll();
      },
      isRegistered: (acc) => (IS_E2E ? e2eShortcuts.has(acc) : globalShortcut.isRegistered(acc)),
    },
    // 系统键握在手里了吗：握不住（被别的程序占着）就不能绑给槽位。
    systemAccelHeld: (acc) => !failedSystemAccels.has(acc),
    getAppPath: () => app.getAppPath(),
    isPackaged: app.isPackaged,
    isE2E: IS_E2E,
  });
  system.init(settings);

  // 气泡窗口：Miya 说话的地方。**懒创建**——第一次有消息时才建窗口，
  // 否则 E2E 里的 app.firstWindow() 会先找到气泡而不是 Miya。
  bubble = createBubbleController({
    rootDir: ROOT,
    getPetWindow: () => win,
    getPetRect: () => petVisibleRect(),
    getDisplays: () => currentDisplays(),
  });

  // 成长系统：等级、签到、答题，以及动作的解锁门禁都在这儿。
  growth = createGrowth({
    userDataDir: app.getPath('userData'),
    rootDir: ROOT,
    isEnabled: () => settings?.growthEnabled !== false,
    getClips: () => petClips,
    listOutfits: () => backpackOutfits(),
    onChange: () => broadcastGrowth(),
    onUnlock: () => {
      // 升级后菜单里要多出新动作：托盘菜单是启动时建的，得重建。
      refreshTrayMenu();
      broadcastUnlockedActions();
    },
    onLevelUp: ({ level }) => {
      bubble?.show?.({ text: `升级啦！现在是 Lv.${level}`, ttlMs: 8000 });
    },
    onAchievement: (ids) => {
      for (const id of ids || []) {
        const badge = growth?.view().achievements.find((a) => a.id === id);
        if (badge) bubble?.show?.({ text: `解锁了徽章「${badge.name}」`, ttlMs: 6000 });
      }
    },
    // 送礼：新解锁的东西，Miya 当面送给你。
    onGift: (items) => {
      const text = giftLine(items);
      if (!text) return;
      bubble?.show?.({ text, ttlMs: 8000 });
      playGiftClip();
    },
  });
  await growth.init();
  growth.start();

  // 旅游系统：Miya 出门旅行，路上讲两句当地的事，回来留一篇笔记。
  travel = createTravel({
    userDataDir: app.getPath('userData'),
    isEnabled: () => settings?.growthEnabled !== false,
    getState: () => growth.state(),
    updateState: (fn) => growth.update(fn),
    addExp: (amount) => growth.addExp(amount),
    grantAffection: async (points) => {
      await growth.update((s) => grantAffectionTo(s, points, Date.now()).state);
    },
    say: (text, options) => assistant?.say?.(text, options),
    getLlmConfig: async () => ({
      apiKey: await loadLlmApiKey(app.getPath('userData'), ROOT),
      model: assistant?.getState?.()?.llm?.model || DEFAULT_LLM.model,
      baseUrls: LLM_BASE_URLS,
    }),
  });
  travel.startTimer();
  // 上次走了一半的行程：接着走完，别让它永远挂着。
  void travel.tick();
  // 家在哪儿：后台查一次，查到了这趟旅行的时长就按离家远近算。
  void travel.refreshHome?.();

  // 桌面壁纸：把小窝里的壁纸或家的场景设成系统桌面壁纸。
  desktopWallpaper = createDesktopWallpaper({
    rootDir: ROOT,
    virtualRoots: virtualRoots(),
    cacheDir: join(app.getPath('userData'), 'wallpaper-cache'),
  });

  // 成长页窗口：等级、徽章墙、签到都在那儿。
  theater = createTheater(ROOT, async () => {
    const items = await listOutfits();
    const info = await outfitInfosOf();
    const entry = modelRegistry.find(m => m.id === settings.modelId) || modelRegistry[0];
    if (!entry) return [];
    return (await Promise.all(items.map(async item => {
      const outfit = currentOutfits.find(o => o.id === item.id);
      const ref = info.find(o => o.id === item.id);
      if (!outfit || !ref) return [];
      const clips = await readOutfitClips(entry, outfit, outfitCtx());
      const unlocked = new Set(growth.unlockedForOutfit(clips));
      return clips.filter(c => /^(dance-|sing)/.test(c.id) && !c.file.split('/').includes('..')).map(c => {
        const owned = item.unlocked || item.equipped;
        const allowed = owned && unlocked.has(c.id);
        return {key:item.id+'/'+c.id, outfit:item.id, name:item.name, label:c.label || c.id,
          kind:c.id.startsWith('dance-')?'舞蹈':'演奏', image:outfitAssetUrl(entry,outfit,'avatar'),
          lock:allowed?'':owned?'动作未解锁':'Lv.'+item.unlockLevel+' 解锁服装',
          url:allowed ? ref.clipBase+'/'+ref.dir+'/'+c.file.split('/').map(encodeURIComponent).join('/') : null};
      });
    }))).flat();
  }, () => growthWindow?.window);
  growthWindow = createGrowthWindowController({
    rootDir: ROOT,
    getPetWindow: () => win,
    getPersonaName: () => currentPersonaName(),
    getBackgroundColor: () => themeBackgroundColor(),
    chat: (text, context) => assistant?.chat(text, context),
    speakIsland: text => assistant?.speakIsland(text),
    environment: async () => {
      const home = await travel?.refreshHome();
      if (!Number.isFinite(home?.latitude) || !Number.isFinite(home.longitude)) return null;
      const local = { south: home.latitude < 0, name: home.name };
      try {
        const { code } = await islandWeather(home.latitude, home.longitude,
          url => fetch(url, { signal: AbortSignal.timeout(8000) }));
        return { ...local, code };
      } catch {
        return local;
      }
    },
    wardrobe: async () => {
      const list = await listOutfits();
      const info = await outfitInfosOf();
      const entry = modelRegistry.find(m => m.id === settings.modelId) || modelRegistry[0];
      if (!entry) return [];
      return Promise.all(list.map(async item => {
        const outfit = currentOutfits.find(o => o.id === item.id);
        const ref = info.find(o => o.id === item.id);
        if (!outfit || !ref) return { ...item, ready: false };
        return { ...item, runtime3d:ref.runtime3d, avatar:outfitAssetUrl(entry,outfit,'avatar'),
          ready:!!ref.runtime3d };
      }));
    },
    decor: () =>
      (growth?.view?.().backpack?.items || [])
        .filter((it) => it.category === 'decor')
        .map((it) => ({
          styleIndex: it.styleIndex,
          unlockLevel: it.unlockLevel,
          unlocked: it.unlocked,
        })),
    onReady: () => { panel?.hide(); theater.notify(); },
  });

  // 桌面助理：提醒、番茄钟、待办、天气、报时都在这边。
  assistant = createAssistant({
    userDataDir: app.getPath('userData'),
    rootDir: ROOT,
    bubble,
    // 情绪事件发给渲染层，由它换表情/播动作。
    // 第二个参数是心情值的增量（渲染层拿它调整心情）。
    onEmotion: (emotion, mood = 0, action = '') => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('pet:emotion', { emotion, mood, action: String(action || '') });
      }
    },
    // Miya 的忙闲状态：agent 干活的时候告诉渲染层，
    // 让它演「在想」还是「在动手」。
    onState: (payload) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('pet:state', { state: String(payload?.state || 'idle') });
      }
    },
    // 合成好的语音交给渲染层播放（口型同步也在那边）。
    // 带上 id：渲染层播完要回报同一个 id，主进程才知道「这一声念完了」。
    onSpeak: (audio, mime, id) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('pet:speak', { audio, mime, id });
      }
    },
    onSound: (name) => {
      if (win && !win.isDestroyed()) win.webContents.send('pet:sound', { name });
    },
    // Miya 天气特效：渲染层盖一层画布演粒子。
    onWeatherEffect: (effect) => {
      if (win && !win.isDestroyed()) win.webContents.send('pet:weatherEffect', { effect });
    },
    // 天气插件的「Miya 天气效果」配置（插件宿主是唯一真相）。
    // 助理比宿主先建好，所以传的是取值函数——读的时候宿主已就绪；
    // 插件被关掉时视为没开这个功能。
    getWeatherEffectConfig: () =>
      plugins && plugins.isEnabled('weather') ? plugins.getConfig('weather') : null,
    // Miya 可见吗：Miya 被藏起来时不该凭空浮一个气泡窗口。
    isPetVisible: () => Boolean(win && !win.isDestroyed() && win.isVisible()),
    // 本机程序索引：agent 的 `app.launch` 工具要用它。
    // 索引在下面才建好（它要扫盘），所以传的是取值函数。
    getAppIndex: () => apps,
    // 已启用的插件：交互层答「你有哪些插件」时用它。
    // 插件宿主在下面才建好，所以传的是取值函数。
    // 用 listAll：它带着「这个插件接不接给后台任务」这个标记，
    // 助理那边再按「开着的」过滤。
    getPlugins: () => plugins?.listAll() || [],
    // 形象有哪些 clip（渲染层上报的）：提示词「你能做出的动作」按它列。
    // 系统内置动作不列：它们只由系统自己触发，模型不能自己点。
    getClips: () => petClips.filter((c) => !isSystemAction(c)),
    // 成长系统的门禁：未解锁的动作既不进菜单，也不进提示词。
    isActionUnlocked,
    // 出题：宿主弹选择卡、收答案、本地判分。
    onQuiz: askQuiz,
    // 插件上报的状态行（例如「正在播放《…》」）：并进「此刻正在发生的事」，
    // 模型据此自发反应，而不是去猜用户在干什么。
    getPluginStatus: () => plugins?.statusLines?.() || [],
    getDebugMode: () => Boolean(settings?.debugMode),
  });
  await assistant.start();

  // 助理起来之后再补发一次音量。
  //
  // 渲染层可能**比助理更早 ready**（页面一加载就发 rendererReady，
  // 而助理还在 start() 里读磁盘）——那一刻 assistant 还是 undefined，
  // pushVolume 推不出东西，音量就停在渲染层的默认值 0.8 上，
  // 用户设的 0.3 永远传不过去。
  pushVolume();
  // 「点 Miya 时的声音」池子同理：助理没起来时推不出「能不能念台词」。
  void pushTapVoice();

  // 插件宿主：扫 plugins/ 目录，把每个子目录读成一个插件。
  // 待办、提醒、番茄钟……都在那儿；它们读写的都是助理的状态——
  // 助理是唯一的状态来源。
  plugins = await createPluginHost({
    rootDir: ROOT,
    userDataDir: app.getPath('userData'),
    userPluginsDir: userPluginsDir(app.getPath('userData')),
    assistant,
    openSettings,
    // 插件要「吃」面板输入框里的字时，从这儿取（面板还没建好也没关系：
    // 取值是等到插件真的去问的时候才发生的）。
    getInputText: () => panel?.getInputText?.() || '',
    // 成长模式开着没有：音乐播放器的「Miya的唱片」歌单靠它决定露不露脸。
    growthEnabled: () => settings?.growthEnabled !== false,
  });
  await plugins.load();

  // 调试控制台：宿主自己的模块，不是插件。
  //
  // 它不进插件清单，也不进面板的搜索框——调试模式开着时从右键菜单进。
  // 成长系统的调试接口在这儿接上：调试台的「成长」分区靠它改数据。
  debugConsole = createDebugConsole({
    assistant,
    plugins,
    growthDebug: {
      view: () => growth?.debug?.view?.() || null,
      apply: (patch) => growth?.debug?.apply?.(patch) || { ok: false, error: '成长系统未就绪' },
      reset: () => growth?.debug?.reset?.() || { ok: false, error: '成长系统未就绪' },
    },
  });
  debugWindow = createDebugWindowController({
    rootDir: ROOT,
    console: debugConsole,
    assistant,
    isDebugMode: () => Boolean(settings?.debugMode),
  });
  // 渲染层可能比插件宿主更早 ready（页面加载就报，这边还在扫盘），
  // 补推一次当前音乐状态：迟到的折半也好过从不恢复。
  pushMusicPlaying();
  // 插件与主进程文案要跟人设名对齐：先按磁盘上的助理状态定一份
  // （人设名在设置里改之后，saveAssistantPrefs 会再广播一次）。
  setCurrentPersonaName(personaNameOf(assistant?.getState?.()));

  // 界面路由：面板工作台与独立窗口都是「界面落点」。
  //
  // **必须先建好**：它要知道每个插件的刷新间隔（host.spec），
  // 还要在插件清单变化时把界面开合告诉插件。
  pluginSurfaces = createSurfaceController({
    host: plugins,
    onChange: (pluginId, open) => plugins.surfaceChanged(pluginId, open),
  });

  // 插件的独立窗口与桌面小部件。
  pluginWindows = createPluginWindowController({
    rootDir: ROOT,
    host: plugins,
    getPetWindow: () => win,
    getPetRect: () => petVisibleRect(),
    getDisplays: () => currentDisplays(),
    surfaces: pluginSurfaces,
    getBackgroundColor: () => themeBackgroundColor(),
  });
  // 宿主负责找插件，窗口负责开窗：两者互相认识一下。
  plugins.attachWindows(pluginWindows);

  // 插件推数据的通道：接上界面路由。
  //
  // **晚一步接上**：界面路由（surface.js）在宿主之后才建好，
  // 所以宿主先留了 ctx.push 这个口子，这里把真正的通道接上去。
  plugins.attachBroadcaster((pluginId, kind, payload) => {
    pluginSurfaces?.broadcast(pluginId, kind, payload);
    // 音乐插件的每份状态快照里都带着 playing：盯住它推给宠物窗口。
    // 插件每 250ms 出一次播放头，pushMusicPlaying 自己会去重。
    if (
      pluginId === 'music-player' &&
      kind === 'data' &&
      payload &&
      typeof payload.playing === 'boolean'
    ) {
      pushMusicPlaying(payload.playing);
    }
  });

  // 本机程序索引：面板的搜索框要能搜到本机的程序。
  //
  // 扫盘要几百毫秒，所以**后台**先扫一遍（warm）：
  // 用户点开面板时清单多半已经在那儿了，不用干等。
  apps = createAppIndex({
    // 启动交给系统：shell.openPath 能处理 exe、lnk、bat 与目录。
    //
    // 它的坑：**不抛异常**，失败时 resolve 一个**错误字符串**。
    // 忽略返回值的话，「文件不存在」会变成一次毫无动静的失败。
    open: async (target) => {
      try {
        const error = await shell.openPath(target);
        return error || null;
      } catch (err) {
        return err?.message || '打开失败';
      }
    },
  });
  apps.warm();

  // 搜索助手：一个常驻的 PowerShell 进程。
  //
  // 它查 **Windows 搜索索引**（Win+S 用的就是它）并抽图标。
  // 常驻是因为每敲一个字都要查一次：一次一开的代价是每次都付一遍
  // PowerShell 的启动（~200ms），搜起来会一顿一顿的。
  //
  // **不在这里拉起来**：那是用户第一次打开面板时的事（见 panel.js 的 show）。
  psHost = createPsHost();

  // 系统搜索：文件、图标、打开与定位。
  systemSearch = createSystemSearch({
    psHost,
    // 打开一个文件：shell.openPath 用系统默认程序打开它。
    // 它的坑：**不抛异常**，失败时 resolve 一个**错误字符串**。
    openPath: async (target) => {
      try {
        const error = await shell.openPath(target);
        return error || null;
      } catch (err) {
        return err?.message || '打开失败';
      }
    },
    // 打开一个地址：ms-settings: 那些系统设置页走这条路。
    openExternal: async (target) => {
      await shell.openExternal(target);
    },
    // 在资源管理器里定位到某个文件（右键菜单的「打开所在目录」）。
    showItemInFolder: (target) => {
      shell.showItemInFolder(target);
    },
    // 索引用不了时（服务没开、机器上没索引）改扫这些文件夹。
    fallbackDirs: [
      app.getPath('desktop'),
      app.getPath('documents'),
      app.getPath('downloads'),
      app.getPath('pictures'),
      app.getPath('music'),
      app.getPath('videos'),
    ],
  });

  // 插件面板：双击 Miya 弹出来的搜索框。**懒创建**——
  // 启动时它不在，E2E 的 app.firstWindow() 才认得出 Miya。
  panel = createPanelController({
    rootDir: ROOT,
    getPetWindow: () => win,
    getPetRect: () => petVisibleRect(),
    getDisplays: () => currentDisplays(),
    plugins,
    apps,
    systemSearch,
    // 界面路由：面板工作台里的插件页面，数据经它送进来。
    surfaces: pluginSurfaces,
    // 输入框左侧那颗头像：当前形象的头像，没有就退回程序图标。
    getAvatarUrl: () => currentAvatarUrl() || '/assets/icons/icon.png',
    // 头像框：换过就套在面板那颗头像上。
    getAvatarFrameUrl: () => currentFrameUrl(),
    // 成长系统关着时那颗头像收起来（它没有可看的东西）。
    isGrowthEnabled: () => settings?.growthEnabled !== false,
    // 输入框里的话直接发给 Miya（不走插件动作通道）。
    onIslandChat: text => growthWindow?.submitChat(text),
    onChat: (text) => {
      // 一定要接住：chat() 里给气泡发消息的调用万一抛错，
      // 漏掉的拒绝会变成主进程的未处理错误。
      void assistant?.chat?.(text)?.catch?.((err) => {
        console.warn('[miya] 聊天失败：', err?.message || err);
      });
    },
  });

  // 启动期间来的「打开面板」请求：控制器现在有了，补上。
  if (pendingPanelOpen) {
    pendingPanelOpen = false;
    openPanel();
  }

  // Miya 动了，气泡与面板跟着动。
  win.on('move', () => {
    bubble?.reposition();
    panel?.reposition();
    pluginWindows?.reposition();
  });
  win.on('resize', () => {
    bubble?.reposition();
    panel?.reposition();
    pluginWindows?.reposition();
  });
  // Miya 被藏起来时，气泡与面板不该独自留在桌面上。
  win.on('hide', () => {
    bubble?.onPetHidden();
    panel?.onPetHidden();
  });
  // Miya 重新出现：把藏起来期间排队的消息播出来。
  win.on('show', () => {
    assistant?.onPetVisible();
    // 挂着的卡片（要用户回话）也要重新摆出来：
    // Miya 藏着的时候它被一起收走了，用户没看见那个问题。
    bubble?.onPetVisible();
  });

  tray = createTray({
    iconPath: join(ROOT, 'assets', 'icons', 'tray.png'),
  });
  refreshTrayMenu();
});

// 'activate' 是 macOS 专用事件，Windows 上永不触发——本项目只做 Windows，不留跨平台分支。

/**
 * 退出前把插件窗口收掉，并把待写入的东西落盘。
 *
 * 退出时不需要保留任何界面，先拆掉最省事：
 * 它们的周期刷新计时器也跟着一起停了。
 *
 * **只有一个 before-quit 处理器**（见 flushPendingSave 的说明）：
 * 这里负责收界面与停助理，落盘由它一并做。
 */
app.on('before-quit', (event) => {
  // 已经在退出的流程里（app.quit() 又触发了一遍）：别再拦一次。
  if (quitting) return;
  pluginWindows?.destroyAll?.();
  // 界面路由的定时器**自己**停掉。
  //
  // 不停的话，它们是靠窗口的 `closed` → `detach` 顺带死的——
  // 那是**碰巧**（面板还开着的时候就没有窗口会关）。
  pluginSurfaces?.stopAll?.();
  // 搜索助手是个子进程：不收掉它，Miya 退了它还在后台跑着。
  void psHost?.dispose?.();
  // 助理停掉：它管着 agent 的后台任务。
  //
  // **不取消任务的话，跑着的命令会留在用户机器上继续跑**——
  // 应用退出不等于子进程退出（它们是被 spawn 出来的，不随父进程死）。
  //
  // **先落盘再停**：stop() 会把待写的设置丢掉（它把防抖计时器清了）。
  // 落盘由 flushPendingSave 一起等（它会等写完再退出）。
  const assistantWrite = assistant?.flush?.() || null;
  assistant?.stop?.();
  flushPendingSave(event, assistantWrite);
  if (event.defaultPrevented) {
    // 拦下了退出：等写盘写完会再 app.quit() 一次。
    quitting = true;
  }
});

// 退出时注销全局快捷键：不注销的话这个组合会一直被占着，
// 下次启动注册不上。
app.on('will-quit', () => system?.dispose?.());

// 第二次启动：单实例锁挡住了它，但原来的那个应用**什么也不做**——
// 用户看到的是「双击了图标却没反应」。这里把已有的 Miya 叫到前面来。
app.on('second-instance', () => {
  if (!win || win.isDestroyed()) return;
  if (!win.isVisible()) win.showInactive();
  win.focus();
});

app.on('window-all-closed', () => {
  if (!IS_E2E) app.quit();
});
