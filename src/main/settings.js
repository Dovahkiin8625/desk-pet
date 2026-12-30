import { readJson, writeJson } from './store.js';
import { SCALE_RANGE } from '../shared/viewport.js';
import { DOCK_SIDES } from './edgeDock.js';
import { HOTKEY_SLOTS } from '../shared/hotkeys.js';
import { DEFAULT_THEME, DEFAULT_MODE, MODES } from '../shared/theme.js';

/** 各快捷键槽位的默认值（见 shared/hotkeys.js）。 */
const DEFAULT_HOTKEYS = Object.fromEntries(HOTKEY_SLOTS.map((s) => [s.key, s.defaultValue]));

export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  position: null,
  // Miya**本体**的可见矩形（窗口内坐标）：窗口里真正画着形象的那一块。
  //
  // 落盘是为了下次启动能按本体判定位置是否有效——
  // 窗口有一部分在屏幕外是**正常状态**（用户把角色拖到了屏幕顶，
  // 模型上方那块透明留白自然就在屏幕外）。
  // 按窗口判会把它当成「显示器被拔掉了」，悄悄挪回右下角。
  visibleRect: null,
  modelId: 'haru',
  // 身上穿的那套服装（服装模型的 outfit id）。空串 = 用第一套。
  outfitId: '',
  desktop3d: false,
  scale: 1.0,
  opacity: 1.0,
  visible: true,
  // 界面主题：themes 目录里的 css 文件（加一个文件就是一个新主题）。
  theme: DEFAULT_THEME,
  // 明暗：浅色 / 深色 / 跟随系统。
  mode: DEFAULT_MODE,
  // —— 系统与工程化（第六部分）——
  // 开机自启默认关：开机就跑一个 Miya 是用户没要求的行为。
  autoLaunch: false,
  // 全局快捷键：呼出/隐藏 Miya。
  hotkey: DEFAULT_HOTKEYS.hotkey,
  // 输入框快捷键：唤出输入框（插件面板的搜索框），可以直接打字。
  // 默认空 = 不设：多抢一个全局组合不是用户要求的行为。
  panelHotkey: DEFAULT_HOTKEYS.panelHotkey,
  // 鼠标穿透：窗口不吃点击，桌面照常操作。
  clickThrough: false,
  // 边缘吸附：拖到屏幕边缘附近时自动贴齐。
  edgeSnap: true,
  // 贴边隐藏：贴齐后滑出屏幕只留一条边。
  dockEnabled: false,
  // 当前停靠在哪条边（状态，不是开关）。
  dock: null,
  // 调试模式：默认关。开启后才显示内置调试插件的页面与调试能力。
  debugMode: false,
  // F12 开发者工具：默认关。勾上以后按 F12 能打开控制台。
  devtoolsEnabled: false,
  // 成长系统：默认开。关掉只是冻结（等级、徽章、已解锁的动作都保留）。
  growthEnabled: true,
  // 外观：换过的头像 / 头像框。空串 = 用默认。
  avatarId: '',
  avatarFrame: '',
  // 小窝的壁纸：选中的那张。空串 = 清单里的第一张。
  wallpaperId: '',
});

const OPACITY_RANGE = { min: 0.2, max: 1.0 };

function clampNumber(value, min, max, fallback) {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 把任意输入规整为合法设置对象；非法值一律回退默认值，绝不抛错。 */
export function sanitizeSettings(raw) {
  if (!isPlainObject(raw)) return { ...DEFAULT_SETTINGS };

  const out = { ...DEFAULT_SETTINGS };

  if (isPlainObject(raw.position)) {
    const { x, y } = raw.position;
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      out.position = { x: Math.round(x), y: Math.round(y) };
    }
  }
  if (typeof raw.modelId === 'string' && raw.modelId.trim() !== '') {
    out.modelId = raw.modelId.trim();
  }
  // 空串合法：空串就是「穿第一套」。
  if (typeof raw.outfitId === 'string' && raw.outfitId.length <= 64) {
    out.outfitId = raw.outfitId.trim();
  }
  // 可见矩形：宽高都得是正数，缺一不可——半个矩形没法用来判位置。
  if (isPlainObject(raw.visibleRect)) {
    const { x, y, width, height } = raw.visibleRect;
    const finite = [x, y, width, height].every((v) => typeof v === 'number' && Number.isFinite(v));
    if (finite && width > 0 && height > 0) {
      out.visibleRect = {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
      };
    }
  }
  out.scale = clampNumber(raw.scale, SCALE_RANGE.min, SCALE_RANGE.max, DEFAULT_SETTINGS.scale);
  out.opacity = clampNumber(raw.opacity, OPACITY_RANGE.min, OPACITY_RANGE.max, DEFAULT_SETTINGS.opacity);
  if (typeof raw.visible === 'boolean') out.visible = raw.visible;
  // 主题：主题是 themes 目录里的 css 文件，认不出来的（文件被删了）
  // 由主进程退回目录里的第一个——这里只管别把垃圾写进磁盘。
  if (typeof raw.theme === 'string' && raw.theme.trim() !== '') out.theme = raw.theme.trim();
  if (MODES.includes(raw.mode)) out.mode = raw.mode;
  // —— 系统与工程化（第六部分）——
  if (typeof raw.autoLaunch === 'boolean') out.autoLaunch = raw.autoLaunch;
  if (typeof raw.clickThrough === 'boolean') out.clickThrough = raw.clickThrough;
  if (typeof raw.edgeSnap === 'boolean') out.edgeSnap = raw.edgeSnap;
  if (typeof raw.dockEnabled === 'boolean') out.dockEnabled = raw.dockEnabled;
  // 快捷键：规则见 shared/hotkeys.js 的槽位清单。
  // 空串合法与否看槽位：「呼出/隐藏 Miya」不能空（空了就没有召回手段），
  // 「唤醒输入框」可以空（空 = 不设这个快捷键）。
  // 太长**回退默认值**而不是截断——截断出来的加速键串是个语法错误的东西，
  // 注册必然失败。
  for (const slot of HOTKEY_SLOTS) {
    const value = raw[slot.key];
    if (typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (trimmed.length > 64) continue;
    if (trimmed === '' && !slot.allowEmpty) continue;
    out[slot.key] = trimmed;
  }
  // dock：只认四个合法边名，其余一律 null。
  // 边名清单在 edgeDock.js（DOCK_SIDES）——那是唯一的一份。
  if (DOCK_SIDES.includes(raw.dock)) out.dock = raw.dock;
  if (typeof raw.desktop3d === 'boolean') out.desktop3d = raw.desktop3d;
  if (typeof raw.debugMode === 'boolean') out.debugMode = raw.debugMode;
  if (typeof raw.devtoolsEnabled === 'boolean') out.devtoolsEnabled = raw.devtoolsEnabled;
  if (typeof raw.growthEnabled === 'boolean') out.growthEnabled = raw.growthEnabled;
  // 外观 id：只认短字符串（是 id 不是路径），空串合法——空串就是「用默认」。
  for (const key of ['avatarId', 'avatarFrame', 'wallpaperId']) {
    if (typeof raw[key] === 'string' && raw[key].length <= 64) out[key] = raw[key].trim();
  }
  if (typeof raw.version === 'number') out.version = raw.version;

  return out;
}

export async function loadSettings(userDataDir) {
  const raw = await readJson(userDataDir, 'settings.json', null, 'settings.json');
  return sanitizeSettings(raw);
}

export async function saveSettings(userDataDir, settings) {
  const clean = sanitizeSettings(settings);
  // 原子写（先写临时文件再改名）：直接 writeFile 会先把目标文件**截断成 0 字节**，
  // 写到一半被强杀（任务管理器 / 断电）就留下一个 0 字节文件——
  // 下次启动读到空文件会静默重置位置、形象、缩放与透明度，用户毫无察觉。
  //
  // 顺带留一份备份：主文件万一还是坏了，读侧能从备份恢复，
  // 而不是把用户改过的设置全清回默认值。
  await writeJson(userDataDir, 'settings.json', clean, { backup: true });
  return clean;
}
