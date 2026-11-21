import { readJson, writeJson } from '../store.js';
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import {
  makePage,
  textBlock,
  listBlock,
  inputBlock,
  buttonsBlock,
  toggleBlock,
  emptyBlock,
  messagesBlock,
  settingsBlock,
  weatherBlock,
  effectsBlock,
  timerBlock,
  statsBlock,
  heroBlock,
} from '../../shared/panel.js';
import {
  canDetach,
  hasWidget,
  resolveWindowSpec,
  isSafeRelativePath,
  PLUGIN_WINDOW_MODE,
  PLUGIN_WINDOW_LIMITS,
} from '../../shared/plugin.js';
import { createAgentFacade } from '../assistant/agent/facade.js';
import { appUrl } from '../protocol.js';
import { discoverPlugins, loadPluginFactory } from './loader.js';
import { bundledPluginsDir, userPluginsDir as userPluginsPath } from './paths.js';
import { createPluginOpenTool } from './tools.js';
import { createHotkeyManager } from './hotkeys.js';
import { createPluginStore } from './store.js';

/**
 * 插件宿主。
 *
 * 宿主做三件事：
 *
 * 1. **发现**：扫插件根目录，把每个子目录读成一个插件
 *    （发现与加载的细节在 loader.js）。
 * 2. **注册**：把插件的清单交给面板去搜索，把插件的页面交给面板去画。
 * 3. **开窗**：插件可以分离成独立窗口，或者变成桌面上的小部件
 *    （开窗的细节在 window.js）。
 *
 * 插件自己**不知道**宿主的存在：它拿到的是一个上下文（ctx），
 * 里面只有它该用到的东西（助理、界面积木、宿主能力）。
 * 这样插件既可以被面板调用，也可以被自己的窗口调用，两条路共用一份实现。
 */

/** 「此刻正在发生的事」最多带多少条插件状态。 */
const MAX_STATUS_LINES = 5;

/** 单条插件状态的最大长度。 */
const STATUS_LINE_MAX = 80;

/** 把插件报的状态收成一行安全文本；拿不到就返回空串。 */
function sanitizeStatusText(raw) {
  const text = String(raw?.text ?? raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, STATUS_LINE_MAX);
  return text;
}

/** 插件的启用状态存在哪。 */
const PREFS_FILE = 'plugins.json';

/**
 * 配置控件的动作前缀：`settings:<key>`。
 *
 * 插件页面里改自己的配置走这条动作——宿主认得这个前缀，
 * 自己把值写掉，不用插件写一遍。
 */
const SETTINGS_ACTION_PREFIX = 'settings:';

/** 界面积木：插件用它拼出自己的页面。 */
const UI = Object.freeze({
  makePage,
  textBlock,
  listBlock,
  inputBlock,
  buttonsBlock,
  toggleBlock,
  emptyBlock,
  messagesBlock,
  weatherBlock,
  effectsBlock,
  timerBlock,
  statsBlock,
  heroBlock,
});

export async function createPluginHost({
  rootDir,
  userDataDir,
  userPluginsDir,
  assistant,
  openSettings,
  /**
   * agent 的工具表：插件提供的工具挂进这里。
   *
   * 省略时用 `assistant.agentTools`——助理是 agent 子系统的所在地，
   * 工具表自然也在它那儿。
   */
  toolRegistry = null,
  /**
   * agent 的技能表：插件的技能说明挂进这里。
   *
   * 省略时用 `assistant.agentSkills`。
   */
  skillRegistry = null,
  /**
   * agent 的对外接口（插件用它反向提交任务、读历史、订阅事件）。
   *
   * 省略时用 `assistant.agent`。
   */
  agent = null,
  /**
   * 面板输入框里当前的文字（插件用来「吃」它）。
   *
   * 省略就是没有：插件拿到的是空串。
   */
  getInputText = null,
  /**
   * 调试模式是否开启：开启后才显示/允许使用仅调试可见的内置插件。
   *
   * 省略时视为关闭。
   */
  isDebugMode = null,
}) {
  const debugModeOn = () => Boolean(typeof isDebugMode === 'function' ? isDebugMode() : isDebugMode);
  /** 仅在调试模式开启时才可见的内置插件。 */
  const DEBUG_ONLY_PLUGIN_IDS = new Set(['debug-console']);
  const isDebugOnly = (id) => DEBUG_ONLY_PLUGIN_IDS.has(String(id || ''));
  const isVisible = (id) => records.has(String(id || '')) && (!isDebugOnly(id) || debugModeOn());
  /** id → 插件记录。 */
  const records = new Map();
  /** 插件启用状态的变化（有人把某个插件关了/开了）。 */
  const listeners = new Set();
  /** 打开独立窗口的入口（window.js 装上来）。 */
  let windowOpener = null;
  /**
   * 把数据推给某个插件的界面落点。
   *
   * **接缝**：界面路由（surface.js）在宿主之后才建好，
   * 所以宿主先留一个口子（`ctx.push`），main/index.js 建好路由再接上
   * （`attachBroadcaster`）——与 `attachWindows` 同一个套路。
   */
  let broadcaster = null;
  /** 插件界面开合的回调（插件想知道「我的界面开着吗」）。 */
  const surfaceListeners = new Set();
  /** 真正在用的工具表：注入的优先，其次助理的。 */
  const tools = toolRegistry || assistant?.agentTools || null;
  /** 真正在用的技能表：注入的优先，其次助理的。 */
  const skills = skillRegistry || assistant?.agentSkills || null;
  /**
   * 插件拿到的 agent 接口：注入的优先，其次助理的。
   *
   * 都没有时给一个**空壳**（提交任务会明确说「还没上线」）：
   * 插件代码里不用到处判空——`ctx.agent.run(...)` 永远能调。
   */
  const agentApi = agent || assistant?.agent || createAgentFacade({});
  /** 插件 id → 它的工具实现（name → 实现）。取过了就不重复问插件。 */
  const toolImplCache = new Map();
  /**
   * 全局快捷键的总管（插件的 `ctx.hotkey` 走它）。
   *
   * 键是**全局**的：插件被关掉时它占着的键要跟着注销，
   * 否则插件消失了快捷键还灵着。
   */
  const hotkeys = createHotkeyManager();
  /** 插件 id → 它的存盘（`ctx.store`）。 */
  const stores = new Map();

  /** 某个插件的存盘（第一次用时才造）。 */
  function storeOf(id) {
    const key = String(id || '');
    if (!stores.has(key)) stores.set(key, createPluginStore(userDataDir, key));
    return stores.get(key);
  }

  /**
   * 某个插件的配置值：清单里的默认值 + 用户改过的值。
   *
   * **清单里没声明的配置项不进结果**：插件没说要这个键，
   * 宿主就不给它——省得插件读到一堆没意义的 undefined。
   */
  function getConfig(id) {
    const record = records.get(String(id || ''));
    const schema = record?.manifest?.settings || [];
    const stored = configStore.get(String(id || '')) || {};
    const out = {};
    for (const item of schema) {
      const value = stored[item.key];
      out[item.key] = value === undefined ? item.default : value;
    }
    return out;
  }

  /**
   * 改一个插件的配置值，并落盘。
   *
   * 只认清单里声明过的 key：别的键写进去也没地方显示。
   */
  async function setConfig(id, patch) {
    const key = String(id || '');
    const record = records.get(key);
    if (!record) return { ok: false, message: '没有这个插件' };
    const schema = record.manifest.settings || [];
    const current = configStore.get(key) || {};
    const next = { ...current };
    for (const [name, value] of Object.entries(patch || {})) {
      const item = schema.find((s) => s.key === name);
      if (!item) continue;
      next[name] = coerceSetting(item, value);
    }
    configStore.set(key, next);
    prefs = { ...prefs, config: Object.fromEntries(configStore) };
    try {
      await writeJson(userDataDir, PREFS_FILE, prefs);
    } catch (err) {
      console.warn('[desk-pet] 插件配置保存失败：', err?.message);
      return { ok: false, message: `保存失败：${err?.message || err}` };
    }
    notifyChange();
    return { ok: true, config: getConfig(key) };
  }

  /** 按声明的类型把值规整好（设置页传过来的可能是字符串）。 */
  function coerceSetting(item, value) {
    if (item.type === 'boolean') return value === true || value === 'true';
    if (item.type === 'number') {
      const n = Number(value);
      return Number.isFinite(n) ? n : item.default;
    }
    if (item.type === 'select') {
      const v = String(value ?? '');
      return item.options.includes(v) ? v : item.default;
    }
    return String(value ?? '');
  }

  /**
   * 订阅界面开合。返回取消订阅的函数。
   *
   * 插件通过 `ctx.host.onSurfaceChange()` 用它——
   * 录屏的快捷键只在界面开着时才生效（见第二期计划）。
   */
  function onSurfaceChange(cb) {
    surfaceListeners.add(cb);
    return () => surfaceListeners.delete(cb);
  }

  let prefs = await readJson(userDataDir, PREFS_FILE, { disabled: [] }, '插件启用状态');
  const disabled = new Set(
    Array.isArray(prefs?.disabled) ? prefs.disabled.filter((x) => typeof x === 'string') : []
  );
  /**
   * 不接给 agent 的插件 id。
   *
   * 与「关掉的插件」分开记：插件开着、只是不给 agent 用，
   * 面板里照样能搜到、能用，只是不进 agent 的工具表与技能表。
   */
  const agentDisabled = new Set(
    Array.isArray(prefs?.agentDisabled) ? prefs.agentDisabled.filter((x) => typeof x === 'string') : []
  );
  /**
   * 插件自己的配置值：id → { key: value }。
   *
   * 与「启用状态」同一个文件（`plugins.json`）——它们都是宿主管的、
   * 与插件代码无关的东西。
   */
  const configStore = new Map(
    Object.entries(prefs?.config && typeof prefs.config === 'object' ? prefs.config : {})
  );
  /**
   * 用户拖过的独立窗口尺寸：id → { width, height }。
   *
   * 与「启用状态」「插件自己的配置」同一个文件——它们都是宿主管的、
   * 与插件代码无关的东西。
   */
  const windowSizeStore = new Map(
    Object.entries(
      prefs?.windowSizes && typeof prefs.windowSizes === 'object' ? prefs.windowSizes : {}
    ).filter(([, size]) => size && typeof size === 'object')
  );
  /**
   * 插件的最近使用时间：id → 毫秒时间戳。
   *
   * 面板输入框为空时，插件按它排（最近用过的排最前面）。
   * 与「启用状态」「窗口尺寸」同一个文件——它们都是宿主管的、
   * 与插件代码无关的东西。
   */
  const lastUsed = new Map(
    Object.entries(
      prefs?.lastUsed && typeof prefs.lastUsed === 'object' ? prefs.lastUsed : {}
    ).filter(([, at]) => Number.isFinite(at) && at > 0)
  );

  /** 把尺寸夹到上下限里。 */
  function clampSize(width, height) {
    return {
      width: Math.min(
        PLUGIN_WINDOW_LIMITS.maxWidth,
        Math.max(PLUGIN_WINDOW_LIMITS.minWidth, Math.round(Number(width) || 0))
      ),
      height: Math.min(
        PLUGIN_WINDOW_LIMITS.maxHeight,
        Math.max(PLUGIN_WINDOW_LIMITS.minHeight, Math.round(Number(height) || 0))
      ),
    };
  }

  /**
   * 某个插件的窗口尺寸：用户拖过的那个（没有就 null）。
   *
   * 清单里的尺寸管**第一次**打开；拖过之后就是这个说了算。
   */
  function getWindowSize(id) {
    const size = windowSizeStore.get(String(id || ''));
    if (!size) return null;
    const width = Number(size.width) || 0;
    const height = Number(size.height) || 0;
    if (!width || !height) return null;
    // 读的时候也夹一遍：plugins.json 是磁盘上的文件，可能被手改过。
    return clampSize(width, height);
  }

  /**
   * 记住一个插件的窗口尺寸，并落盘。
   *
   * 尺寸给空 = **忘掉**它：下次按清单里的尺寸开（恢复默认时用）。
   */
  async function setWindowSize(id, size) {
    const key = String(id || '');
    if (!key) return false;
    if (!size) {
      if (!windowSizeStore.has(key)) return true;
      windowSizeStore.delete(key);
    } else {
      windowSizeStore.set(key, clampSize(size.width, size.height));
    }
    prefs = { ...prefs, windowSizes: Object.fromEntries(windowSizeStore) };
    try {
      await writeJson(userDataDir, PREFS_FILE, prefs);
    } catch (err) {
      console.warn('[desk-pet] 窗口尺寸保存失败：', err?.message);
      return false;
    }
    return true;
  }

  /**
   * 记一次插件的使用（打开），并落盘。
   *
   * **只有用户（或 agent）真的把插件打开这个动作算数**：
   * 周期刷新、数据推送都不算——它们每 refreshMs 跑一次，
   * 算进去的话每个插件都是「刚用过」，排序白排。
   *
   * 内存里先更新完再落盘（清单马上就要按它排），落盘失败只记一行日志。
   */
  async function recordUse(id) {
    const key = String(id || '');
    if (!records.has(key)) return false;
    lastUsed.set(key, Date.now());
    prefs = { ...prefs, lastUsed: Object.fromEntries(lastUsed) };
    // 清单变了（最近使用顺序变了）：面板按它重排——先让清单生效，落盘别挡路。
    notifyChange();
    try {
      await writeJson(userDataDir, PREFS_FILE, prefs);
    } catch (err) {
      console.warn('[desk-pet] 插件的使用记录保存失败：', err?.message);
    }
    return true;
  }

  /**
   * 插件自己的配置项（清单里声明的那些），配上当前值。
   *
   * 配置项**只出现在插件自己的页面里**——不在桌宠的【设置】里，
   * 也不在别的地方。宿主按清单的声明渲染控件。
   */
  /**
   * 插件**自己**声明的配置项（清单里那些），配上当前值。
   *
   * `hidden: true` 的项**不进抽屉**：值照样存盘、`getConfig` 照样读得到，
   * 只是不画在设置抽屉里——天气面板把「桌宠天气效果」直接放在正文里画，
   * 清单里还挂着这些项只是为了让宿主照旧管它们的读写。
   */
  function settingsItems(record) {
    const values = getConfig(record.manifest.id);
    return (record.manifest.settings || [])
      .filter((item) => item.hidden !== true)
      .map((item) => ({
        key: item.key,
        label: item.label,
        type: item.type,
        options: item.options,
        hint: item.hint,
        value: values[item.key],
      }));
  }

  /**
   * 把插件的配置控件挂到它自己的页面上。
   *
   * **插件的页面就是它自己的配置页**：清单里声明了配置项，
   * 宿主就把它画在那个插件的界面里——桌宠的【设置】不管这件事。
   *
   * 配置控件画在**右边的抽屉**里，不占正文：
   * 正文留给内容，设置收起来，要改再点齿轮（与剪贴板插件一个样子）。
   *
   * 插件自带页面（iframe）时页面是它自己画的，宿主插不进手：
   * 那类插件的配置由它自己的页面负责。
   */
  function withSettingsBlock(record, page) {
    if (!page || !Array.isArray(page.blocks)) return page;
    const items = settingsItems(record);
    // 全部配置项都是 hidden（正文里自己画了）时：抽屉里不该留一块空控件。
    if (!items.length) return page;
    return {
      ...page,
      drawer: [...(page.drawer || []), settingsBlock(items)],
    };
  }

  /**
   * 插件的上下文。
   *
   * `update` 是「异步动作完成后再刷新一次页面」的回调：
   * 天气查询要联网，返回之前页面已经画出来了，结果到了再刷新。
   */
  function makeContext(record, update) {
    const ctx = {
      plugin: {
        id: record.manifest.id,
        manifest: record.manifest,
        dir: record.dir,
        source: record.source,
      },
      assistant,
      /**
       * agent 的对外接口（规格 §5.5）：插件能提交后台任务、取消任务、
       * 读聊天记录、订阅 agent 事件。
       *
       * 插件跑在主进程里，与 agent 运行时同处一个进程，所以这是**直接调用**，
       * 不需要 IPC。
       */
      agent: agentApi,
      openSettings,
      /**
       * 插件自己的存盘。
       *
       * 落在 userData 下（不在插件目录里——那多半没有写权限），
       * 写盘是原子的，读坏了当空对象。
       *
       * 用它就不用每个插件各写一遍「原子写 + 坏值规整」。
       */
      store: storeOf(record.manifest.id),
      /**
       * 全局快捷键。
       *
       * 注册的键**记在这个插件名下**：插件被关掉时自动注销，
       * 不用插件自己记得撤。
       *
       * 一次可以给一组（`[{accel, onTrigger}]`）：换键时先把旧的撤掉再注册新的，
       * 同一个键注册两次会失败，这是稳妥的换法。
       */
      hotkey: {
        register: (entries) => hotkeys.register(record.manifest.id, entries),
        /** 注销这个插件的全部快捷键。 */
        clear: () => hotkeys.clear(record.manifest.id),
        /** 这个插件现在占着哪些键。 */
        current: () => hotkeys.current(record.manifest.id),
      },
      /**
       * 插件自己的窗口。
       *
       * `open()` 开的是**附加窗口**：插件目录里的页面原样加载（带插件的
       * preload），插件自己画、自己管位置。录屏那种要同时开着捕获页、
       * 遮罩、控制条的插件，用它就不用自己 `new BrowserWindow()`。
       *
       * 面板里「分离出去」的那个主窗口不在这里：那是宿主管的。
       */
      window: {
        open: (spec) => windowOpener?.openExtra?.(record.manifest.id, spec) || { ok: false },
        /** 关掉一个附加窗口（不给名字就关主窗口）。 */
        close: (winId) => windowOpener?.close?.(record.manifest.id, winId) || { ok: false },
        /** 这个插件现在开着哪些窗口。 */
        list: () => windowOpener?.listWindows?.(record.manifest.id) || [],
      },
      /**
       * 把数据推给自己的界面（实时更新用）。
       *
       * **界面没开着时推了也没有地方去**——推不丢：
       * 界面打开时宿主会先给一份完整快照（`data()`），
       * 插件自己保证快照与推送说的是同一件事。
       */
      push(data) {
        broadcaster?.(record.manifest.id, 'data', data);
      },
      update: typeof update === 'function' ? update : () => {},
      // 积木：插件用它拼出自己的页面。
      //
      // `settingsBlock` 是**按插件绑定**的：它知道这个插件声明了哪些配置项、
      // 那些项现在是什么值，插件不用自己拼。
      ui: { ...UI, settingsBlock: () => settingsBlock(settingsItems(record)) },
      host: {
        /** 全部插件（含被关掉的）与它们的启用状态：设置窗口的「插件」分区要用。 */
        listAll: () => listAll(),
        /** 开/关一个插件。 */
        setEnabled: (id, enabled) => setEnabled(id, enabled),
        isEnabled: (id) => isEnabled(id),
        /** 把插件分离成独立窗口 / 小部件。 */
        openWindow: (id, mode) => {
          if (!isVisible(id) || !isEnabled(id)) return { ok: false, message: '这个插件当前不可用' };
          const result = windowOpener?.open(id, mode) || { ok: false };
          if (result && result.ok !== false) void recordUse(id);
          return result;
        },
        closeWindow: (id) => windowOpener?.close(id) || { ok: false },
        /**
         * 插件的界面开合了：第一个界面挂上来 / 最后一个摘掉。
         *
         * 插件靠它知道「我的界面现在开着吗」——
         * 录屏的快捷键只在界面开着时才生效。
         * 返回取消订阅的函数。
         */
        onSurfaceChange: (cb) => onSurfaceChange(cb),
        /** 插件自己的配置值（当前值）。 */
        getConfig: () => getConfig(record.manifest.id),
        /** 改插件自己的配置值。 */
        setConfig: (patch) => setConfig(record.manifest.id, patch),
        /** 读**别的**插件的配置值（只读）。 */
        getPluginConfig: (id) => getConfig(id),
        /** 读**别的**插件的技能正文。 */
        readPluginSkill: (id) => readPluginSkill(id),
        /** 写**别的**插件的技能正文。 */
        writePluginSkill: (id, content) => writePluginSkill(id, content),
        /** 开/关「这个插件接不接给 agent」。 */
        setAgentEnabled: (id, enabled) => setAgentEnabled(id, enabled),
        /**
         * 面板输入框里当前那段文字。
         *
         * 面板把输入框里的字交给插件时（清单里声明了 `panelInput` 的那种），
         * 插件就能在这里读到它。
         */
        getInputText: () => (typeof getInputText === 'function' ? String(getInputText() || '') : ''),
      },
    };
    // **配置值是活的**：插件的 `tools()` 实现会被缓存，
    // 快照式的 config 会在用户改完设置后一直是旧值。
    // 用取值器，每次读都是当前的。
    Object.defineProperty(ctx, 'config', {
      enumerable: true,
      get: () => getConfig(record.manifest.id),
    });
    return ctx;
  }

  /** 插件有没有被关掉。 */
  function isEnabled(id) {
    return records.has(id) && !disabled.has(id);
  }

  /**
   * 这个插件接不接给 agent。
   *
   * 关掉的插件**永远**不接（它整个都不在了）。
   * 开着的插件由用户决定：设置里的「注册到 agent」开关。
   */
  function isAgentEnabled(id) {
    return isEnabled(id) && !agentDisabled.has(String(id || ''));
  }

  /**
   * 插件自带页面的 URL 缓存。
   *
   * `pageUrl()` 要查磁盘（statSync）：面板的插件清单**每次刷新都会重建**
   * （开关一个插件、面板重新打开……），清单里带上页面地址就意味着
   * 每次刷新都要查一遍盘。
   *
   * 缓存按插件 id 存，插件清单变了（加载了新的插件、开关了插件）就整个丢掉。
   */
  const pageUrlCache = new Map();

  /** 插件清单变了：缓存里的页面地址不再可信。 */
  function invalidatePageUrls() {
    pageUrlCache.clear();
  }

  /** 插件的公开元数据（面板搜索用）。 */
  function toMeta(record) {
    const m = record.manifest;
    return {
      id: m.id,
      name: m.name,
      icon: m.icon,
      description: m.description,
      keywords: m.keywords,
      // 这个插件要吃面板输入框里的字：面板据此加一行结果。
      panelInput: m.panelInput || null,
      // 面板据此显示「在新窗口打开 / 变成小部件」两个按钮。
      canDetach: canDetach(m),
      hasWidget: hasWidget(m),
      // 插件自带页面时：面板工作台与独立窗口装的是**同一份**。
      // 页面**不存在**时 pageUrl 是空串 → 面板退回积木界面，不开白窗口。
      hasPage: Boolean(m.window?.page),
      pageUrl: pageUrlOf(m.id),
      source: record.source,
      // 最近使用时间（毫秒时间戳；0 = 从没用过）：面板空查询按它排。
      lastUsed: lastUsed.get(m.id) || 0,
    };
  }

  /** 面板搜索用的清单：**只含启用且当前可见的**插件。 */
  function list() {
    return [...records.values()]
      .filter((r) => isEnabled(r.manifest.id) && isVisible(r.manifest.id))
      .map(toMeta);
  }

  /**
   * 「此刻正在发生的事」用的插件状态行。
   *
   * 通用钩子：插件实例可以实现 `status()`——
   * 返回一行文本（例如「正在播放《七里香》」）或 `{ text }`；
   * 此刻没什么可说就返回 null/空串。状态必须是**同步**的：
   * 这里不能等 I/O，插件要自己上心里缓存一份。
   *
   * 宿主补上插件名（「音乐播放器：…」）、限制条数与长度，
   * 并吞掉插件自己抛的错——一个插件炸了不该让整份快照没了。
   */
  function statusLines() {
    const lines = [];
    for (const record of records.values()) {
      if (lines.length >= MAX_STATUS_LINES) break;
      if (!isEnabled(record.manifest.id)) continue;
      const fn = record.instance?.status;
      if (typeof fn !== 'function') continue;
      let text = '';
      try {
        text = sanitizeStatusText(fn());
      } catch (err) {
        console.warn(`[desk-pet] 插件「${record.manifest.id}」的 status() 出错：`, err?.message);
        continue;
      }
      if (!text) continue;
      lines.push(`${record.manifest.name}：${text}`);
    }
    return lines;
  }

  /** 全部插件与启用状态（设置窗口的「插件」分区用）。 */
  function listAll() {
    return [...records.values()]
      .filter((r) => isVisible(r.manifest.id))
      .map((r) => ({
        ...toMeta(r),
        enabled: isEnabled(r.manifest.id),
        // 这个插件接不接给 agent（它的工具与技能挂不挂进 agent 的表）。
        agentEnabled: isAgentEnabled(r.manifest.id),
        // 有没有东西可以接给 agent（工具或技能）——没有就不必给开关。
        hasAgent: Boolean(r.manifest.tools?.length || r.manifest.skill),
        // 它**声明**了什么：设置窗口的插件抽屉要给用户看这个
        //（与「现在注册在 agent 表里的那些」不是一回事：
        //  插件关了或不接给 agent 时，它的工具并不在表里）。
        tools: (r.manifest.tools || []).map((t) => ({
          name: t.name,
          label: t.label,
          description: t.description || '',
          parameters: t.parameters || { type: 'object', properties: {} },
          returns: t.returns || '',
          risk: t.risk,
        })),
        skill: r.manifest.skill
          ? { name: r.manifest.skill.name, description: r.manifest.skill.description }
          : null,
      }));
  }

  /**
   * 开/关「这个插件接给 agent」，并落盘。
   *
   * 与「插件开不开」是**两件事**：插件开着但不给 agent 用，
   * 它的工具与技能就不在 agent 的表里——模型看不见，也调不着。
   */
  async function setAgentEnabled(id, enabled) {
    const key = String(id || '');
    if (!records.has(key)) return { ok: false, message: '没有这个插件' };
    const on = Boolean(enabled);
    if (on) agentDisabled.delete(key);
    else agentDisabled.add(key);
    prefs = { ...prefs, agentDisabled: [...agentDisabled] };
    try {
      await writeJson(userDataDir, PREFS_FILE, prefs);
    } catch (err) {
      console.warn('[desk-pet] 插件的 agent 开关保存失败：', err?.message);
    }
    await syncPluginTools();
    await syncPluginSkills();
    notifyChange();
    return { ok: true, agentEnabled: on };
  }

  /** 开/关一个插件，并落盘。 */
  async function setEnabled(id, enabled) {
    if (!records.has(id)) return { ok: false, message: '没有这个插件' };
    const on = Boolean(enabled);
    if (on) disabled.delete(id);
    else disabled.add(id);
    prefs = { ...prefs, disabled: [...disabled] };
    try {
      await writeJson(userDataDir, PREFS_FILE, prefs);
    } catch (err) {
      console.warn('[desk-pet] 插件启用状态保存失败：', err?.message);
    }
    // 关掉的插件，它的窗口也要跟着关：窗口还开着、插件却「不在」了。
    // 附加窗口一起关——它们跑的也是这个插件的代码。
    if (!on) windowOpener?.closeAll?.(id);
    // 它占着的全局快捷键也要跟着注销：插件都不在了，
    // 快捷键还灵着就是「关了插件还能触发它」。
    if (!on) hotkeys.clear(id);
    // 插件开关 → 它提供的工具也要跟着进出 agent 的工具表。
    await syncPluginTools();
    // 它的技能说明同样进出（提示词里不该留着读不到的技能）。
    await syncPluginSkills();
    // 插件清单变了：缓存里的页面地址不再可信（下次查盘重算）。
    invalidatePageUrls();
    notifyChange();
    return { ok: true, enabled: on };
  }

  function notifyChange() {
    const meta = list();
    for (const cb of listeners) {
      try {
        cb(meta);
      } catch (err) {
        console.warn('[desk-pet] 插件清单变更的回调出错：', err?.message);
      }
    }
  }

  /**
   * 打开一个插件：返回它的页面；返回 null 表示「关掉面板」。
   *
   * 插件的界面是**无状态**的：动作 → 重新算一次页面 → 新的页面。
   * 这样每个插件都只有一份「我现在长什么样」的代码，
   * 不会出现「改了数据但界面没跟着变」的第二套同步逻辑。
   */
  async function open(id, update) {
    const record = records.get(id);
    if (!record || !isEnabled(id) || !isVisible(id)) return null;
    const ctx = makeContext(record, update);
    try {
      const instance = record.instance;
      // 插件自带页面时，宿主只要标题那几个字段——
      // 让插件写一份**便宜**的 meta()，别在这儿把整个界面重算一遍
      // （有的插件的 page() 要列系统窗口，那一下要几百毫秒）。
      //
      // 页面**不在磁盘上**时不算：那种情况宿主要退回积木界面，
      // 积木还得靠 page() 画出来（否则面板上是一片空白）。
      if (pageUrlOf(id) && typeof instance.meta === 'function') {
        const meta = (await instance.meta(ctx)) || {};
        return {
          pluginId: record.manifest.id,
          title: String(meta.title || ''),
          subtitle: String(meta.subtitle || ''),
          status: String(meta.status || ''),
          blocks: [],
        };
      }
      const page = await instance.page?.(ctx);
      return page ? withSettingsBlock(record, page) : null;
    } catch (err) {
      console.warn(`[desk-pet] 插件「${id}」打开失败：`, err?.message);
      return null;
    }
  }

  /**
   * 界面落点的周期刷新：这一轮推什么。
   *
   * - **自带页面**的插件：推**数据**（插件自己的 tick()）。
   *   插件没写 tick() 就没有推送——它的界面自己管。
   * - **声明式界面**的插件：推**重算过的页面**。它的界面是宿主画的，
   *   要动起来就得重算一次（番茄钟的倒计时就靠它）。
   *
   * 两种形态的刷新**周期**一样（清单里的 refreshMs），要的东西不一样。
   *
   * @param {string} id 插件 id
   * @param {string} mode 这个界面的形态（window / widget）
   */
  async function refresh(id, mode = PLUGIN_WINDOW_MODE.WINDOW) {
    const record = records.get(id);
    if (!record || !isEnabled(id) || !isVisible(id)) return null;
    // 自带页面的插件：界面是插件自己画的，宿主只负责喂数据。
    // 小部件的页面也是插件自己的（widget 段），它按 widget 段算。
    const spec = resolveWindowSpec(record.manifest, mode);
    const ownPage =
      mode === PLUGIN_WINDOW_MODE.WIDGET
        ? Boolean(spec?.page)
        : // 窗口形态：**文件真的在磁盘上**才算自带页面。
          // 清单里写了 page 但文件没了 → 退回积木界面。
          pageUrlOf(id) !== '';
    if (ownPage) {
      const data = await tick(id);
      return data === undefined ? null : { kind: 'tick', data };
    }
    const page = await open(id, null);
    return page ? { kind: 'page', data: page } : null;
  }

  /**
   * 处理插件里的一个动作：返回新的页面；返回 null 表示「关掉面板」。
   *
   * 动作可以返回 undefined（插件自己刷了页面）——那就不发新页面。
   */
  async function action(id, actionId, value, update) {
    const record = records.get(id);
    if (!record || !isEnabled(id) || !isVisible(id)) return null;
    const ctx = makeContext(record, update);
    try {
      // 改插件自己的配置：宿主自己写，不用插件写一遍。
      // 写完重画一次页面——控件上的值要跟着变。
      if (String(actionId).startsWith(SETTINGS_ACTION_PREFIX)) {
        const key = String(actionId).slice(SETTINGS_ACTION_PREFIX.length);
        const result = await setConfig(id, { [key]: value });
        if (!result.ok) return null;
        const page = await record.instance.page?.(ctx);
        return page ? withSettingsBlock(record, page) : null;
      }
      const page = await record.instance.action?.(ctx, actionId, value);
      return page ? withSettingsBlock(record, page) : null;
    } catch (err) {
      console.warn(`[desk-pet] 插件「${id}」的动作失败：`, err?.message);
      return null;
    }
  }

  /** 插件的窗口/小部件要用的数据（自定义页面用）。 */
  async function data(id) {
    const record = records.get(id);
    if (!record || !isEnabled(id) || !isVisible(id)) return null;
    const ctx = makeContext(record, null);
    try {
      return (await record.instance.data?.(ctx)) ?? null;
    } catch (err) {
      console.warn(`[desk-pet] 插件「${id}」取数据失败：`, err?.message);
      return null;
    }
  }

  /** 插件的窗口/小部件的周期刷新（自定义页面用）。 */
  async function tick(id) {
    const record = records.get(id);
    if (!record || !isEnabled(id) || !isVisible(id) || typeof record.instance.tick !== 'function') {
      return undefined;
    }
    const ctx = makeContext(record, null);
    try {
      return await record.instance.tick(ctx);
    } catch (err) {
      console.warn(`[desk-pet] 插件「${id}」刷新失败：`, err?.message);
      return undefined;
    }
  }

  /** 自定义页面里的一个动作。 */
  async function act(id, actionId, payload) {
    const record = records.get(id);
    if (!record || !isEnabled(id) || !isVisible(id)) return null;
    const ctx = makeContext(record, null);
    try {
      return (await record.instance.act?.(ctx, actionId, payload)) ?? null;
    } catch (err) {
      console.warn(`[desk-pet] 插件「${id}」的动作失败：`, err?.message);
      throw err;
    }
  }

  /**
   * 插件页面的 URL 前缀。
   *
   * 内置插件在项目目录里（`/plugins/<id>/…`），
   * 用户自己的插件在 userData 里（`/__plugins__/<id>/…`）——
   * 后者由 app:// 协议的一个虚拟根提供。
   */
  function baseUrl(id) {
    const record = records.get(id);
    if (!record) return '';
    const prefix = record.source === 'user' ? '/__plugins__' : '/plugins';
    return `${prefix}/${record.manifest.id}`;
  }

  /**
   * 插件自带的那个页面，它**在不在**。
   *
   * 清单里写的路径可能指向一个不存在的文件（作者写错了、或者文件被删了）。
   * 这种情况**不能白屏**：宿主要退回积木界面，插件照样能用。
   *
   * 查的是磁盘上的真实路径（`record.dir` + 相对路径）——
   * 内置插件与用户插件都适用（用户插件的目录在 userData 里，也是真实路径）。
   */
  function pageExists(record, page) {
    if (!record || !page) return false;
    // 路径必须是插件目录里的相对路径：`../` 那种能跑到插件目录外面去。
    if (!isSafeRelativePath(page)) return false;
    try {
      return statSync(join(record.dir, page)).isFile();
    } catch {
      return false;
    }
  }

  /**
   * 插件自带页面的完整 URL（**带缓存**）。
   *
   * 页面不在磁盘上时给空串：调用方据此退回积木界面，不开白窗口。
   *
   * 为什么要缓存：查盘要 statSync，而插件清单**每次刷新都会重建**
   * （面板打开、开关了插件……）——清单里带上页面地址就意味着
   * 每次刷新都要 statSync 一遍。缓存按插件 id 存，
   * 插件清单变了（加载了插件、开关了插件）就整个丢掉。
   */
  function pageUrlOf(id) {
    if (!isVisible(id)) return '';
    if (pageUrlCache.has(id)) return pageUrlCache.get(id);
    const record = records.get(id);
    if (!record) return '';
    const page = record.manifest.window?.page;
    if (!page || !pageExists(record, page)) {
      pageUrlCache.set(id, '');
      return '';
    }
    const url = appUrl(`${baseUrl(id)}/${page}?plugin=${encodeURIComponent(id)}`);
    pageUrlCache.set(id, url);
    return url;
  }

  /**
   * 让用户插件目录里的 `.js` 按 **ESM** 解析。
   *
   * userData 下没有 package.json，Node 会把 `.js` 当成 CommonJS——
   * 插件里那句 `export default` 就成了语法错误，而报错信息
   * （"Unexpected token 'export'"）完全指不出真正的原因。
   *
   * 给插件目录写一个 `{"type":"module"}` 标记就解决了。
   * **只在目录里真的有东西时才写**：没人装插件时不该在 userData 里
   * 多造一个目录。用户自己已经放了 package.json 的不动它——
   * 那说明他知道自己在干什么。
   */
  async function ensureUserPluginsAreEsm(dir) {
    let entries = [];
    try {
      entries = await readdir(dir);
    } catch {
      return; // 目录还没建：没有用户插件，也就没什么要标记的。
    }
    if (entries.length === 0) return;
    const marker = join(dir, 'package.json');
    try {
      await readFile(marker, 'utf8');
      return; // 已经有标记（或用户自己的）：不碰。
    } catch {
      // 没有 → 写一个。
    }
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(marker, JSON.stringify({ type: 'module' }, null, 2), 'utf8');
    } catch (err) {
      console.warn('[desk-pet] 用户插件目录的模块标记写不了：', err?.message);
    }
  }

  /**
   * 插件提供的工具实现：name → 实现。
   *
   * `tools()` 是插件实例上的钩子（规格 §5.4）：它返回与清单**同名**的实现。
   * 插件没写这个钩子就没有工具。
   *
   * 插件的 `tools()` 抛错只影响它自己——记一行日志，
   * 不让一个插件的异常掀翻整个宿主。
   */
  async function collectToolImpls(record) {
    const instance = record.instance;
    if (!instance || typeof instance.tools !== 'function') return new Map();
    let list;
    try {
      list = await instance.tools(makeContext(record, null));
    } catch (err) {
      console.warn(`[desk-pet] 插件「${record.manifest.id}」的工具列表取不到：`, err?.message);
      return new Map();
    }
    const map = new Map();
    for (const impl of Array.isArray(list) ? list : []) {
      const name = String(impl?.name || '').trim();
      if (!name || typeof impl?.run !== 'function') {
        console.warn(`[desk-pet] 插件「${record.manifest.id}」给了一个不像工具的实现，丢掉`);
        continue;
      }
      map.set(name, impl);
    }
    return map;
  }

  /**
   * 把当前**启用**的插件提供的工具挂进工具表。
   *
   * 插件被关掉时它的工具要消失——「渐进式加载」就是这么自然：
   * agent 的系统提示词里只列当前启用的插件提供的工具，
   * 插件没开，模型就看不见它的工具，也不会去调它。
   *
   * **清单是契约**：清单里声明了但实例没实现同名实现 → 不注册；
   * 实例实现了但清单里没声明 → 也不注册（两边必须一致）。
   * 两种情况都留一行日志，插件作者还能继续跑。
   */
  async function syncPluginTools() {
    if (!tools) return;
    // 先把插件这一族全摘掉，再按启用状态重新挂上。
    // （内置工具没有 owner，摘不掉。）
    for (const id of records.keys()) tools.unregister(id);
    for (const record of records.values()) {
      const id = record.manifest.id;
      if (!isAgentEnabled(id)) continue;
      const declared = record.manifest.tools || [];
      if (!declared.length) continue;
      let impls = toolImplCache.get(id);
      if (!impls) {
        impls = await collectToolImpls(record);
        toolImplCache.set(id, impls);
      }
      for (const decl of declared) {
        const impl = impls.get(decl.name);
        if (!impl) {
          console.warn(
            `[desk-pet] 插件「${id}」声明了工具「${decl.name}」但没有提供实现，这个工具不注册`
          );
          continue;
        }
        tools.register({ ...decl, run: impl.run }, { owner: id });
      }
      for (const name of impls.keys()) {
        if (!declared.some((d) => d.name === name)) {
          console.warn(
            `[desk-pet] 插件「${id}」实现了工具「${name}」但清单里没有声明，不注册`
          );
        }
      }
    }
  }

  /**
   * 把当前**启用**的插件的技能说明挂进技能表。
   *
   * 与工具一样：**插件被关掉时它的技能也要消失**——
   * 提示词里不该留着「有个技能叫天气」而模型却读不到。
   *
   * 技能正文**不预读**：第一级披露只需要 name 与 description，
   * 正文等模型真的调 `skill.read` 时才去磁盘上拿。
   */
  async function syncPluginSkills() {
    if (!skills) return;
    for (const id of records.keys()) skills.unregister(id);
    for (const record of records.values()) {
      const id = record.manifest.id;
      if (!isAgentEnabled(id)) continue;
      const skill = record.manifest.skill;
      if (!skill) continue;
      skills.register(
        {
          name: skill.name,
          description: skill.description || record.manifest.description,
          read: (path) => readSkillFile(record, skill, path),
        },
        { owner: id }
      );
    }
  }

  /**
   * 读技能正文。
   *
   * 不给路径就是清单里写的那份；给了路径就是插件目录里的那个文件
   * （正文里提到的参考资料）。
   *
   * **路径必须留在插件目录里**：宿主替插件读文件，
   * 插件自己写 `../../` 就能读到插件目录外面去。
   */
  async function readSkillFile(record, skill, path) {
    const rel = String(path || '').trim() || skill.file;
    if (!isSafeRelativePath(rel)) throw new Error('这个路径不在插件目录里');
    const full = join(record.dir, rel);
    return readFile(full, 'utf8');
  }

  /**
   * 读插件的技能说明（skill.md）。
   *
   * 设置窗口与调试台都要看它：模型读的是同一份文件，界面展示也该是同一份。
   */
  async function readPluginSkill(id) {
    const record = records.get(String(id || ''));
    const skill = record?.manifest?.skill;
    if (!record || !skill) return null;
    try {
      const content = await readSkillFile(record, skill, '');
      return {
        ok: true,
        name: skill.name,
        description: skill.description || '',
        file: skill.file,
        content: String(content ?? ''),
      };
    } catch (err) {
      return {
        ok: false,
        name: skill.name,
        description: skill.description || '',
        file: skill.file,
        content: '',
        error: String(err?.message || err),
      };
    }
  }

  /**
   * 写插件的技能说明（skill.md）。
   */
  async function writePluginSkill(id, content) {
    const record = records.get(String(id || ''));
    const skill = record?.manifest?.skill;
    if (!record || !skill) return { ok: false, error: '没有这个技能' };
    const rel = String(skill.file || '');
    if (!isSafeRelativePath(rel)) return { ok: false, error: '这个路径不在插件目录里' };
    const full = join(record.dir, rel);
    try {
      const text = String(content ?? '');
      await writeFile(full, text, 'utf8');
      return {
        ok: true,
        name: skill.name,
        description: skill.description || '',
        file: skill.file,
        content: text,
      };
    } catch (err) {
      return {
        ok: false,
        name: skill.name,
        description: skill.description || '',
        file: skill.file,
        content: '',
        error: String(err?.message || err),
      };
    }
  }

  /**
   * 发现并加载全部插件。
   *
   * 一个插件加载失败（清单坏了、入口抛错）只影响它自己：
   * 记一行日志，其余插件照常可用。
   */
  async function load() {
    const userDir = userPluginsDir || userPluginsPath(userDataDir);
    await ensureUserPluginsAreEsm(userDir);
    const roots = [
      { dir: bundledPluginsDir(rootDir), source: 'bundled' },
      { dir: userDir, source: 'user' },
    ];
    const discovered = await discoverPlugins(roots);
    for (const record of discovered) {
      try {
        const factory = await loadPluginFactory(record);
        const instance = factory(makeContext(record, null));
        if (!instance || typeof instance !== 'object') {
          throw new Error('工厂函数没有返回插件实例');
        }
        records.set(record.manifest.id, { ...record, instance });
        // 清单里的工具声明有毛病：记一行，插件本身照常加载。
        const toolErrors = record.manifest.toolErrors || [];
        if (toolErrors.length) {
          console.warn(
            `[desk-pet] 插件「${record.manifest.id}」的工具声明有问题：${toolErrors.join('；')}`
          );
        }
      } catch (err) {
        console.warn(`[desk-pet] 插件「${record.manifest.id}」加载失败：`, err?.message);
      }
    }
    console.log(
      `[desk-pet] 已加载 ${records.size} 个插件：${[...records.keys()].join('、')}`
    );
    // 插件提供的工具挂进 agent 的工具表。
    await syncPluginTools();
    // 插件的技能说明挂进 agent 的技能表。
    await syncPluginSkills();
    // 宿主自己的工具：让后台任务能按名字把某个插件的界面打开
    // （用户发一句话就能开面板）。
    //
    // **它没有 owner**：插件被关掉时不该被摘掉——
    // 它属于宿主，不属于任何一个插件。
    tools?.register(
      createPluginOpenTool({
        getPlugins: () => list(),
        openWindow: (id) =>
          windowOpener?.open(id, PLUGIN_WINDOW_MODE.WINDOW) || {
            ok: false,
            message: '窗口还没准备好',
          },
      })
    );
    // 插件刚加载出来：之前算过的页面地址（如果有）全部作废。
    invalidatePageUrls();
    return records.size;
  }

  return {
    load,
    list,
    listAll,
    /** 「此刻正在发生的事」用的插件状态行。 */
    statusLines,
    /** 某个插件的配置值（默认值 + 用户改过的）。 */
    getConfig,
    /** 改某个插件的配置值并落盘。 */
    setConfig,
    /** 记一次插件的使用（打开）。 */
    recordUse,
    open,
    action,
    data,
    tick,
    /**
     * 周期刷新：这一轮推什么（kind + 载荷）。
     *
     * 自带页面的插件推**数据**，声明式界面推**重算过的页面**——
     * 界面路由这一层只管「推给谁」，推什么由插件的形态决定。
     */
    refresh,
    act,
    baseUrl,
    isEnabled,
    setEnabled,
    /** 这个插件接不接给 agent（工具与技能挂不挂进 agent 的表）。 */
    isAgentEnabled,
    /** 开/关「这个插件接给 agent」，并落盘。 */
    setAgentEnabled,
    /**
     * 把插件分离成独立窗口 / 桌面小部件。
     *
     * 从面板点开、从 agent 打开都走这条：算一次「使用」。
     */
    openWindow: (id, mode) => {
      if (!isVisible(id) || !isEnabled(id)) return { ok: false, message: '这个插件当前不可用' };
      const result =
        windowOpener?.open(id, mode) || { ok: false, message: '窗口还没准备好' };
      if (result && result.ok !== false) void recordUse(id);
      return result;
    },
    /** 关掉某个插件的窗口。 */
    closeWindow: (id) => windowOpener?.close(id) || { ok: false },
    get: (id) => records.get(id) || null,
    /** 插件清单变了（有人开关了插件）：回调收到新的清单。 */
    onChange: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    /** 把「开独立窗口」的能力接上（window.js 晚一步创建）。 */
    attachWindows: (opener) => {
      windowOpener = opener;
    },
    /**
     * 接上「推数据」的通道。
     *
     * 与 `attachWindows` 同一个套路：宿主比界面路由先建，
     * 晚建的那边来接上。
     */
    attachBroadcaster: (fn) => {
      broadcaster = typeof fn === 'function' ? fn : null;
    },
    /**
     * 某个插件的界面开合了。
     *
     * 「开」= 第一个界面挂上来，「关」= 最后一个界面摘掉。
     * 录屏的快捷键靠它决定生不生效（见第二期计划）。
     */
    surfaceChanged: (pluginId, open) => {
      for (const cb of surfaceListeners) {
        try {
          cb(pluginId, open);
        } catch (err) {
          console.warn('[desk-pet] 界面开合的回调出错：', err?.message);
        }
      }
    },
    /** 订阅界面开合。返回取消订阅的函数。 */
    onSurfaceChange: (cb) => onSurfaceChange(cb),
    /**
     * 某个形态实际生效的窗口规格（尺寸、刷新间隔……）。
     *
     * 已经**解析**过了：清单里没写 `window` 段也会合成出一份默认的
     * ——「在新窗口打开」是所有插件都有的能力。
     */
    spec: (id, mode) => {
      const record = records.get(id);
      if (!record || !isVisible(id)) return null;
      return resolveWindowSpec(record.manifest, mode);
    },
    /**
     * 插件自带的页面的完整 URL。
     *
     * 页面**不存在**时返回空串——调用方（窗口控制器、面板元数据）
     * 据此退回积木界面，而不是开一个白窗口。
     *
     * 带缓存：查盘一次就够，别在清单刷新的热路径上 statSync。
     */
    pageUrl: (id) => pageUrlOf(id),
    /**
     * 插件的公开根地址（`app://bundle/plugins/<id>`）。
     *
     * 附加窗口要用它拼页面地址：插件自己给的只是一个相对路径。
     */
    baseUrl: (id) => baseUrl(id),
    /**
     * 插件目录下的某个页面在不在（相对路径）。
     *
     * 路径不在插件目录里（`../`）的一律当作不存在。
     */
    pageExists: (id, page) => pageExists(records.get(id), page),
    /**
     * 读插件的技能说明（skill.md）。
     *
     * 设置窗口要把它显示出来：模型读的是同一份文件，界面展示也该是同一份。
     */
    readPluginSkill,
    /** 写插件的技能说明（skill.md）。 */
    writePluginSkill,
    /** 用户拖过的窗口尺寸（没有就 null）。 */
    getWindowSize,
    /** 记住一个插件的窗口尺寸，并落盘。 */
    setWindowSize,
    /**
     * 调试模式等因素导致插件可见性变化时，刷新可见插件清单与窗口状态。
     */
    visibilityChanged: () => {
      if (!debugModeOn()) {
        for (const id of DEBUG_ONLY_PLUGIN_IDS) {
          windowOpener?.closeAll?.(id);
          // 藏起来的插件不该还占着全局快捷键。
          hotkeys.clear(id);
        }
      }
      invalidatePageUrls();
      notifyChange();
    },
  };
}
