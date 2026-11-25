import { BrowserWindow, ipcMain } from 'electron';
import { join } from 'node:path';
import { appUrl } from '../protocol.js';
import { appIconPath } from '../appIcon.js';
import { placeBesidePet } from '../placement.js';
import { PLUGIN_WINDOW_MODE } from '../../shared/plugin.js';

/**
 * 插件的独立窗口、桌面小部件，以及插件自己开的附加窗口。
 *
 * 一个插件可以有两种「脱离面板」的形态：
 *
 * - **独立窗口**（`window`）：自己的窗口，能调整大小、能置顶、能拖到别处去；
 * - **桌面小部件**（`widget`）：无边框、透明、常驻桌面，像系统监控那样挂在那儿。
 *
 * 两种形态用的是同一个窗口实例：切形态就是改窗口的样式与尺寸，
 * 重新加载页面。插件自己的页面（清单里的 `page`）优先；
 * 没有就套一层通用的声明式界面（src/renderer/plugin-window/），
 * 于是**任何**插件都能一键分离出去，不必自己写页面。
 *
 * 插件还可以自己开**附加窗口**（`ctx.window.open`）：
 * 录屏那种要同时开着捕获页、遮罩、边框、控制条的插件，
 * 用它就不用自己 `new BrowserWindow()`、自己写 preload 与 IPC。
 */

/** 插件窗口与 Miya 之间的间距（像素）。 */
const GAP = 8;

/** 主窗口（面板里「分离出去」的那个）的名字。 */
const MAIN = 'main';

export function createPluginWindowController({
  rootDir,
  host,
  getPetWindow,
  getPetRect,
  getDisplays,
  surfaces,
  getBackgroundColor,
}) {
  /** pluginId → Map<winId, entry> */
  const windows = new Map();
  /** webContents.id → { pluginId, winId }：IPC 来了要认得出是哪个窗口。 */
  const byContents = new Map();

  /** 这个 pluginId 的窗口表（没有就建一个空的）。 */
  function mapOf(pluginId) {
    let map = windows.get(pluginId);
    if (!map) {
      map = new Map();
      windows.set(pluginId, map);
    }
    return map;
  }

  /** 这个 pluginId 现在有没有这个窗口开着。 */
  function entryOf(pluginId, winId = MAIN) {
    const map = windows.get(pluginId);
    const entry = map?.get(winId);
    if (!entry) return null;
    if (!entry.win || entry.win.isDestroyed()) {
      map.delete(winId);
      if (!map.size) windows.delete(pluginId);
      return null;
    }
    return entry;
  }

  /** 这个插件现在开着哪些窗口。 */
  function entriesOf(pluginId) {
    return [...(windows.get(pluginId)?.values() ?? [])];
  }

  /** 把插件窗口摆在 Miya 旁边。 */
  function place(win) {
    if (!win || win.isDestroyed()) return;
    const [w, h] = win.getSize();
    const chosen = placeBesidePet({
      petWindow: getPetWindow?.(),
      petRect: getPetRect?.(),
      displays: getDisplays?.() || [],
      width: w,
      height: h,
      gap: GAP,
    });
    win.setPosition(chosen.x, chosen.y);
  }

  /**
   * 插件的界面：地址 + 「归谁管」。
   *
   * `url` 是窗口要加载的地址；`ownPage` 说的是界面是不是由插件自己的页面负责
   * （不是的话，宿主画积木）。
   *
   * **独立窗口永远是壳**：壳里再装插件自己的页面（如果有）。
   * 这样面板工作台与独立窗口结构完全相同，只有容器宽度不同——
   * 同一份页面两处用，界面天然是一套。
   *
   * 清单里写了 `page` 但文件不在磁盘上（路径写错、文件被删）——
   * 那不算「有页面」：那个页面装不进去，窗口只剩一片空白。
   * 这种插件要退回积木界面，照样能干活。
   * （host.pageUrl() 就是按「文件在不在」给答复的；查一次就够。）
   *
   * **小部件这一轮不动**：插件的页面原样加载（带 preload），
   * 壳不参与，页面没了就是它自己的事（既有行为）。
   */
  function resolveSurface(pluginId, mode) {
    // 插件没了就没有 URL：spec 缺了也可能是「这个形态它没有」，
    // 那两种情况要分开，所以先看一眼插件还在不在。
    const record = host.get(pluginId);
    if (!record) return null;
    const spec = host.spec(pluginId, mode);
    const query = new URLSearchParams({ plugin: pluginId, mode });

    if (mode === PLUGIN_WINDOW_MODE.WIDGET) {
      // 小部件：插件的页面原样加载（带 preload），壳不参与。
      // 这里看的是 **widget 段**里的页面（spec.page）——
      // host.pageUrl() 只认 window 段，两者不是一回事。
      if (spec?.page) {
        return {
          url: appUrl(`${host.baseUrl(pluginId)}/${spec.page}?${query}`),
          ownPage: true,
        };
      }
      return { url: appUrl(`/src/renderer/plugin-window/index.html?${query}`), ownPage: false };
    }

    // 页面**不存在**时 host.pageUrl() 给空串 → 壳里画积木，不开白窗口。
    const pluginPage = host.pageUrl?.(pluginId) || '';
    if (pluginPage) query.set('src', pluginPage);
    return {
      url: appUrl(`/src/renderer/plugin-window/index.html?${query}`),
      ownPage: Boolean(pluginPage),
    };
  }

  /**
   * 建窗口时那些共用的东西：安全策略、导航拦截、窗口登记。
   *
   * @returns {object} entry（win 与登记都归它管）
   */
  function makeWindow(pluginId, winId, options) {
    const win = new BrowserWindow(options);
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error('[miya] 插件窗口加载失败：', code, desc);
    });

    // 窗口的 webContents id **在这里就存下来**。
    //
    // 不能等到 'closed' 里再读 `win.webContents.id`：那时窗口已经销毁了，
    // 那个属性读起来会把**主进程整个冻住**（窗口关不掉、程序退不出去——
    // 表现为「点了退出，程序却不退」）。这里读一次，存下来就够用了。
    const contentsId = win.webContents.id;

    const entry = {
      win,
      mode: options.mode || PLUGIN_WINDOW_MODE.WINDOW,
      pluginId,
      winId,
      contentsId,
      ownPage: Boolean(options.ownPage),
      surface: null,
    };
    mapOf(pluginId).set(winId, entry);
    byContents.set(contentsId, { pluginId, winId });

    win.on('closed', () => {
      byContents.delete(contentsId);
      // 窗口没了：这个界面落点也不能留着——tick 会一直推。
      if (entry.surface) surfaces?.detach(pluginId, entry.surface);
      const map = windows.get(pluginId);
      if (map?.get(winId) === entry) {
        map.delete(winId);
        if (!map.size) windows.delete(pluginId);
      }
    });
    return entry;
  }

  /** 建一个插件的主窗口（面板里「分离出去」的那个）。 */
  function createWindow(pluginId, mode) {
    const record = host.get(pluginId);
    if (!record) return null;
    const isWidget = mode === PLUGIN_WINDOW_MODE.WIDGET;
    const spec = host.spec(pluginId, mode);
    if (!spec) return null;
    const surface = resolveSurface(pluginId, mode);
    if (!surface) return null;
    const url = surface.url;
    // 「有没有自带页面」在建窗时定一次就够：
    // 它要查磁盘（host.pageUrl() 判文件在不在），每次刷新都查一遍是白花钱。
    const ownPage = surface.ownPage;
    // 用户拖过的尺寸说了算：清单里的尺寸只管第一次打开。
    // 小部件不参与——它的尺寸是清单定的。
    const remembered = isWidget ? null : host.getWindowSize?.(pluginId);
    const width = remembered?.width || spec.width;
    const height = remembered?.height || spec.height;

    const entry = makeWindow(pluginId, MAIN, {
      width,
      height,
      show: false,
      mode,
      // 小部件是透明的；独立窗口是实心的（卡片自己有底色）。
      transparent: isWidget,
      frame: false,
      hasShadow: !isWidget,
      resizable: !isWidget,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      // 小部件不进任务栏：它是桌面的一部分，不是「一个应用窗口」。
      skipTaskbar: isWidget,
      alwaysOnTop: spec.alwaysOnTop,
      backgroundColor: isWidget ? '#00000000' : (getBackgroundColor?.() || '#fffdf8'),
      icon: appIconPath(rootDir),
      ownPage,
      webPreferences: {
        preload: join(rootDir, 'src', 'preload', 'plugin.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    const win = entry.win;

    // 小部件永远置顶；独立窗口的置顶由用户 toggle 决定。
    if (isWidget) win.setAlwaysOnTop(true, 'floating');
    else if (spec.alwaysOnTop) win.setAlwaysOnTop(true, 'floating');

    // 界面落点：**窗口开着就该有落点**（宿主按 refreshMs 往它推数据）。
    //
    // 不等页面报到：小部件是插件的页面原样加载的，没有壳替它报到——
    // 等报到的结果是它永远拿不到周期数据，只剩打开时那一份快照。
    entry.surface = {
      kind: 'window',
      // 形态：小部件与独立窗口的清单段不一样，刷新周期按各自的算。
      mode,
      deliver(kind, payload) {
        const w = entryOf(pluginId, MAIN)?.win;
        if (!w || w.isDestroyed()) return;
        const channel = kind === 'data' ? 'plugin:data'
          : kind === 'tick' ? 'plugin:tick'
          : 'plugin:page';
        // **不拆包**：宿主推来的统一是 `{ pluginId, data }`，
        // 拆包的是壳（plugin-window/main.js）与插件页面助手。
        //
        // 小部件是**例外**：它的页面是插件自己写的，按 window.plugin 的约定
        // 收**裸数据**。
        const body = mode === PLUGIN_WINDOW_MODE.WIDGET ? payload?.data : payload;
        w.webContents.send(channel, body);
      },
    };
    surfaces?.attach(pluginId, entry.surface);

    /** 拖动窗口的写盘定时器（窗口没了要撤掉）。 */
    let sizeTimer = null;

    // 用户拖过窗口：尺寸记下来，下次按它开。
    //
    // **去抖**：拖动时 resize 连着来，每次都写盘太吵。
    if (!isWidget) {
      win.on('resize', () => {
        if (sizeTimer) clearTimeout(sizeTimer);
        sizeTimer = setTimeout(() => {
          sizeTimer = null;
          // 窗口可能在这 400ms 里已经关了（点 ✕ 或切小部件）：
          // 对着销毁的窗口问尺寸会抛异常，把主进程带崩。
          if (win.isDestroyed()) return;
          const [w, h] = win.getSize();
          const spec2 = host.spec(pluginId, PLUGIN_WINDOW_MODE.WINDOW);
          // 尺寸与清单里的一样：这条记忆没有意义（用户点了「恢复默认」），
          // 忘掉它——插件作者以后改了尺寸，用户才看得到。
          if (spec2 && w === spec2.width && h === spec2.height) {
            void host.setWindowSize?.(pluginId, null);
            return;
          }
          void host.setWindowSize?.(pluginId, { width: w, height: h });
        }, 400);
      });
    }

    // 先挂上 ready-to-show 再加载：页面可能秒开，
    // 顺序反了窗口就永远不显示（show 那一行没人调）。
    win.once('ready-to-show', () => {
      place(win);
      win.show();
    });
    win.loadURL(url);
    return entry;
  }

  /**
   * 开一个插件自己的附加窗口。
   *
   * 页面**原样加载**（带插件的 preload），壳不参与——
   * 附加窗口多半是遮罩、边框、控制条这类由插件全权画的东西。
   *
   * @param {string} pluginId
   * @param {object} spec 见插件开发指南里的 `ctx.window.open`
   */
  function openExtra(pluginId, spec = {}) {
    const record = host.get(pluginId);
    if (!record) return { ok: false, message: '没有这个插件' };
    // 关掉的插件不开窗：窗口开着而插件不在，那是个没人管的窗口。
    if (host.isEnabled && !host.isEnabled(pluginId)) {
      return { ok: false, message: '这个插件当前是关着的' };
    }
    const winId = String(spec.id || '').trim() || `x${Date.now().toString(36)}`;
    if (entryOf(pluginId, winId)) {
      return { ok: false, message: '这个名字的窗口已经开着' };
    }
    // 页面：插件目录下的相对路径。默认用它清单里那个页面。
    const page = String(spec.page || record.manifest.window?.page || '').trim();
    if (!page) return { ok: false, message: '没有页面可开' };
    // 文件不在磁盘上就不开：开了也是个白窗口。
    if (!host.pageExists?.(pluginId, page)) {
      return { ok: false, message: '页面不存在' };
    }
    const mode = spec.mode === PLUGIN_WINDOW_MODE.WIDGET
      ? PLUGIN_WINDOW_MODE.WIDGET
      : PLUGIN_WINDOW_MODE.WINDOW;
    const transparent = Boolean(spec.transparent);
    const width = Math.max(1, Math.round(Number(spec.width) || 480));
    const height = Math.max(1, Math.round(Number(spec.height) || 320));
    const query = new URLSearchParams({ plugin: pluginId, mode, win: winId });

    const entry = makeWindow(pluginId, winId, {
      width,
      height,
      show: false,
      mode,
      transparent,
      frame: spec.frame !== false,
      hasShadow: !transparent && spec.frame !== false,
      resizable: spec.resizable !== false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: Boolean(spec.skipTaskbar),
      alwaysOnTop: Boolean(spec.alwaysOnTop),
      backgroundColor: transparent ? '#00000000' : (getBackgroundColor?.() || '#fffdf8'),
      icon: appIconPath(rootDir),
      // 附加窗口的界面就是插件自己的页面。
      ownPage: true,
      webPreferences: {
        preload: join(rootDir, 'src', 'preload', 'plugin.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    const win = entry.win;

    if (transparent || spec.alwaysOnTop) win.setAlwaysOnTop(true, 'floating');

    // 附加窗口也要收周期数据：它是一个界面落点。
    entry.surface = {
      kind: 'window',
      mode,
      deliver(kind, payload) {
        const w = entryOf(pluginId, winId)?.win;
        if (!w || w.isDestroyed()) return;
        const channel = kind === 'data' ? 'plugin:data'
          : kind === 'tick' ? 'plugin:tick'
          : 'plugin:page';
        w.webContents.send(channel, payload);
      },
    };
    surfaces?.attach(pluginId, entry.surface);

    win.once('ready-to-show', () => {
      // 实心的窗口摆在 Miya 旁边；透明遮罩由插件自己定位置（它要盖住选区）。
      if (!transparent) place(win);
      win.show();
    });
    win.loadURL(appUrl(`${host.baseUrl(pluginId)}/${page}?${query}`));
    return { ok: true, id: winId, mode };
  }

  /**
   * 打开（或聚焦）一个插件的独立窗口。
   *
   * 已经在开着就聚焦它；形态不同就切形态——
   * 「在小部件与独立窗口之间切换」是同一个窗口的两种样子。
   */
  function open(pluginId, mode = PLUGIN_WINDOW_MODE.WINDOW) {
    const record = host.get(pluginId);
    if (!record) return { ok: false, message: '没有这个插件' };
    const wantMode = mode === PLUGIN_WINDOW_MODE.WIDGET ? PLUGIN_WINDOW_MODE.WIDGET : PLUGIN_WINDOW_MODE.WINDOW;
    // 独立窗口：每个插件都有（没写 `window` 段就合成一份默认的）。
    // 小部件：仍然要插件自己声明——它要占着用户的桌面。
    const spec = host.spec(pluginId, wantMode);
    if (!spec) {
      return {
        ok: false,
        message: wantMode === PLUGIN_WINDOW_MODE.WIDGET ? '这个插件没有小部件形态' : '这个插件不能分离成独立窗口',
      };
    }
    const existing = entryOf(pluginId, MAIN);
    if (existing) {
      if (existing.mode !== wantMode) {
        switchMode(pluginId, wantMode);
      } else {
        existing.win.focus();
      }
      return { ok: true, mode: wantMode };
    }
    const entry = createWindow(pluginId, wantMode);
    if (!entry) return { ok: false, message: '窗口建不出来' };
    return { ok: true, mode: wantMode };
  }

  /** 关掉一个插件的窗口（默认主窗口）。 */
  function close(pluginId, winId = MAIN) {
    const entry = entryOf(pluginId, winId);
    if (!entry) return { ok: false };
    entry.win.destroy();
    return { ok: true };
  }

  /** 关掉这个插件的**所有**窗口（主窗口与附加窗口）。 */
  function closeAll(pluginId) {
    let n = 0;
    for (const entry of entriesOf(pluginId)) {
      if (entry.win && !entry.win.isDestroyed()) {
        entry.win.destroy();
        n += 1;
      }
    }
    windows.delete(pluginId);
    return { ok: true, closed: n };
  }

  /** 退出前把插件窗口全部拆掉（见返回值处的说明）。 */
  function destroyAll() {
    for (const map of windows.values()) {
      for (const entry of map.values()) {
        if (entry.win && !entry.win.isDestroyed()) entry.win.destroy();
      }
    }
    windows.clear();
    byContents.clear();
  }

  /** 切形态：重建窗口（透明与否、尺寸、置顶规则都不一样）。 */
  function switchMode(pluginId, mode) {
    const entry = entryOf(pluginId, MAIN);
    if (!entry) return open(pluginId, mode);
    // 形态变了，窗口的样式也得跟着变（透明、置顶规则、尺寸都不一样），
    // 所以重建一个，而不是在原来那个上改。
    //
    // 置顶状态**不跟着带过去**：小部件永远置顶，
    // 把它带成独立窗口的话，用户会得到一个莫名其妙压着别人的窗口。
    entry.win.destroy();
    const next = createWindow(pluginId, mode);
    return { ok: Boolean(next), mode };
  }

  /** 窗口当前的形态与能力（渲染层要据此决定按钮画不画）。 */
  function stateOf(pluginId, winId = MAIN) {
    const record = host.get(pluginId);
    const entry = entryOf(pluginId, winId);
    const mode = entry?.mode || PLUGIN_WINDOW_MODE.WINDOW;
    return {
      pluginId,
      winId,
      mode,
      alwaysOnTop: entry ? entry.win.isAlwaysOnTop() : false,
      // 小部件要插件自己声明：没有 `widget` 段就是没有。
      canWidget: Boolean(host.spec(pluginId, PLUGIN_WINDOW_MODE.WIDGET)),
      title: record?.manifest?.name || pluginId,
    };
  }

  /**
   * 页面就绪：把该给它的东西给它。
   *
   * 自定义页面拿的是插件自己的数据（`data()`）；
   * 通用声明式界面拿的是插件的页面（`page()`）。
   *
   * **首份数据走 broadcast**：它要送到**所有**挂着这个插件的界面，
   * 只送窗口这一份的话，面板那边就少了一份。
   *
   * 界面落点在窗口建好时就挂上了（见 createWindow）——
   * 这里只管补第一份数据。
   */
  async function onReady(pluginId) {
    const entry = entryOf(pluginId, MAIN);
    if (!entry) return;
    const record = host.get(pluginId);
    if (!record) return;

    if (entry.ownPage) {
      // 自定义页面：插件自己管界面，宿主只负责喂数据。
      const data = await host.data(pluginId);
      surfaces?.broadcast(pluginId, 'data', data);
    } else {
      // 通用界面：画插件的声明式页面。
      const page = await host.open(pluginId, null);
      surfaces?.broadcast(pluginId, 'page', page);
    }
  }

  // -------------------------------------------------------------------------
  // IPC
  // -------------------------------------------------------------------------

  /** 这个 IPC 是哪个插件的哪个窗口发来的。 */
  function senderEntry(event) {
    const found = byContents.get(event?.sender?.id);
    if (!found) return null;
    const entry = entryOf(found.pluginId, found.winId);
    return entry ? { ...found, entry } : null;
  }

  /** 这个 IPC 是不是某个插件窗口发来的；是的话返回它的 pluginId。 */
  function senderPluginId(event) {
    return senderEntry(event)?.pluginId || null;
  }

  ipcMain.on('plugin:ready', (event) => {
    const found = senderEntry(event);
    if (!found) return;
    void onReady(found.pluginId);
  });

  ipcMain.handle('plugin:data', async (event) => {
    const pluginId = senderPluginId(event);
    if (!pluginId) return null;
    return host.data(pluginId);
  });

  ipcMain.handle('plugin:act', async (event, payload) => {
    const pluginId = senderPluginId(event);
    if (!pluginId) return null;
    const actionId = String(payload?.actionId || '');
    return host.act(pluginId, actionId, payload?.payload);
  });

  ipcMain.handle('plugin:action', async (event, payload) => {
    const pluginId = senderPluginId(event);
    if (!pluginId) return null;
    const page = await host.action(pluginId, String(payload?.actionId || ''), payload?.value, null);
    // 动作之后的新页面：**所有**挂着这个插件的界面都要重画。
    if (page) surfaces?.broadcast(pluginId, 'page', page);
    return page;
  });

  ipcMain.handle('plugin:window:state', (event) => {
    const found = senderEntry(event);
    if (!found) return null;
    return stateOf(found.pluginId, found.winId);
  });

  ipcMain.handle('plugin:window:alwaysOnTop', (event, value) => {
    const found = senderEntry(event);
    if (!found) return false;
    const on = Boolean(value);
    found.entry.win.setAlwaysOnTop(on, 'floating');
    return found.entry.win.isAlwaysOnTop();
  });

  ipcMain.handle('plugin:window:mode', (event, mode) => {
    const found = senderEntry(event);
    if (!found) return null;
    const next = String(mode || '') === PLUGIN_WINDOW_MODE.WIDGET
      ? PLUGIN_WINDOW_MODE.WIDGET
      : PLUGIN_WINDOW_MODE.WINDOW;
    // 只有主窗口能切形态：附加窗口的样式是插件自己定的。
    if (found.winId !== MAIN) return found.entry.mode;
    const result = switchMode(found.pluginId, next);
    return result.mode || next;
  });

  ipcMain.handle('plugin:window:close', (event) => {
    const found = senderEntry(event);
    if (!found) return false;
    close(found.pluginId, found.winId);
    return true;
  });

  /**
   * 恢复默认尺寸：回到清单里写的那个大小。
   *
   * 记住的尺寸会盖住清单里的值（插件作者后来改了尺寸，用户也看不到），
   * 所以给一条回去的路——顺手把那条记忆也忘掉。
   */
  ipcMain.handle('plugin:window:resetSize', (event) => {
    const found = senderEntry(event);
    if (!found || found.winId !== MAIN) return false;
    if (found.entry.mode === PLUGIN_WINDOW_MODE.WIDGET) return false;
    const spec = host.spec(found.pluginId, PLUGIN_WINDOW_MODE.WINDOW);
    if (!spec) return false;
    found.entry.win.setBounds({ ...found.entry.win.getBounds(), width: spec.width, height: spec.height });
    void host.setWindowSize?.(found.pluginId, null);
    return true;
  });

  return {
    open,
    close,
    closeAll,
    /** 开一个插件自己的附加窗口。 */
    openExtra,
    /** 这个插件现在开着哪些窗口（给插件自己看）。 */
    listWindows: (pluginId) =>
      entriesOf(pluginId).map((entry) => ({ id: entry.winId, mode: entry.mode })),
    stateOf,
    /**
     * 退出前把插件窗口全部拆掉。
     *
     * Electron 的正常退出流程（app.quit() → 逐个关窗口）在插件窗口上会**卡住**：
     * 退不出去，进程一直活着（E2E 里表现为 app.close() 永远不返回）。
     *
     * 退出时不需要保留任何界面，所以直接 destroy() 绕开那条流程。
     */
    destroyAll,
    /**
     * 换主题：实心窗口的底色跟着换（圆角那一圈露着它）。
     */
    refreshBackground: () => {
      const color = getBackgroundColor?.() || '#fffdf8';
      for (const map of windows.values()) {
        for (const entry of map.values()) {
          if (entry.mode === PLUGIN_WINDOW_MODE.WIDGET) continue;
          if (entry.win && !entry.win.isDestroyed()) entry.win.setBackgroundColor(color);
        }
      }
    },
    /**
     * 给**所有**打开的插件窗口发一条频道消息（人设名之类的系统通道）。
     *
     * 没打开的窗口不用补发：页面起来时会主动 invoke 拿当前值。
     */
    broadcast: (channel, payload) => {
      for (const map of windows.values()) {
        for (const entry of map.values()) {
          const w = entry?.win;
          if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
        }
      }
    },
    /**
     * Miya 动了：独立窗口跟着动。
     *
     * 小部件不跟：它常驻桌面，用户拖到哪儿就待在哪儿。
     */
    reposition: () => {
      for (const map of windows.values()) {
        for (const entry of map.values()) {
          if (entry.mode === PLUGIN_WINDOW_MODE.WIDGET) continue;
          if (entry.win && !entry.win.isDestroyed() && entry.win.isVisible()) place(entry.win);
        }
      }
    },
  };
}
