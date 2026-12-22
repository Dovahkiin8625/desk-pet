import { BrowserWindow, WebContentsView, clipboard, ipcMain, Menu } from 'electron';
import { basename, join } from 'node:path';
import { appUrl } from './protocol.js';
import { appIconPath } from './appIcon.js';
import { placeBesidePet } from './placement.js';
import { maxPanelHeight } from './panelHeight.js';
import { createClipboardTracker } from './clipboardTracker.js';
import {
  makeSearchView,
  makePluginView,
  SEARCH_VIEW_HEIGHT,
  FALLBACK_VIEW_HEIGHT,
} from '../shared/panel.js';
import { SETTINGS_PAGES } from './windowsSettings.js';
import { resultMenuTemplate } from './resultMenu.js';

/**
 * 插件面板：Miya 的「uTools 式」入口。
 *
 * **双击**一下 Miya，这个面板就弹在 Miya 旁边：
 * 上面一个搜索框，下面一列模糊匹配出来的插件；
 * 点一下或者按回车，就打开那个插件的界面（同一个窗口换内容）。
 *
 * 三条硬约束（与气泡同源，每一条都对应一个踩过的坑）：
 *
 * 1. **懒创建**：窗口在第一次点 Miya 时才建。
 *    `app.firstWindow()` 认的是「第一个窗口」，E2E 靠它找宠物窗口——
 *    面板若在启动时就存在，整个 e2e 套件都会超时。
 * 2. **就绪握手**：`webContents.send` 对尚未注册监听器的页面是**丢弃**而不是排队。
 *    面板页要回「我准备好了」，在那之前的视图排队等着——
 *    否则用户点的第一个插件会打开成一片空白。
 * 3. **失焦即收**：点面板外面就收起（带一小段抖动保护，
 *    免得刚弹出时的假失焦把它立刻关掉）。
 *    （自动化测试里例外——见 IS_E2E。）
 */

/** 面板与 Miya 之间的间距（像素）。 */
const GAP = 8;

/** 面板的尺寸。内容超出时在面板内部滚动。 */
const PANEL_WIDTH = 420;

/** 面板高度的下限（窗口按内容撑开，但要有边界）。 */
const MIN_HEIGHT = 160;

/** 自动填进输入框的剪贴板内容，最多只认这么久之内复制的。 */
const PREFILL_MAX_AGE_MS = 60_000;

/** 失焦后多久才收起来：躲开「刚弹出时的假失焦」。 */
const BLUR_GRACE_MS = 300;

/**
 * 是不是在跑自动化测试。
 *
 * 测试里**不能**失焦就收：自动化环境拿不到系统焦点（应用不是前台窗口），
 * 面板一失焦就自己藏起来，界面落点跟着摘掉——
 * 插件页面就再也收不到周期数据，测「界面会不会跟着更新」根本无从下手。
 */
const IS_E2E = Boolean(process.env.DESK_PET_E2E);

export function createPanelController({
  rootDir,
  getPetWindow,
  getPetRect,
  getDisplays,
  plugins,
  apps,
  systemSearch,
  onChat,
  onIslandChat,
  surfaces,
  getAvatarUrl,
  getAvatarFrameUrl,
  isGrowthEnabled,
}) {
  let win = null;
  let island = null;
  let host = null;
  let desiredHeight = SEARCH_VIEW_HEIGHT;

  // 两个入口共用一个面板控制器和同一套 IPC。岛内视图只附加在小岛窗口上。
  function layoutIsland() {
    if (!island || host.isDestroyed()) return;
    const [width, height] = host.getContentSize();
    const h = Math.max(1, Math.min(desiredHeight, height - 110));
    island.setBounds({ x: width - PANEL_WIDTH - 14, y: height - h - 66, width: PANEL_WIDTH, height: h });
    return h;
  }

  function disposeIsland() {
    if (!island) return;
    const old = island;
    host.off('resize', layoutIsland);
    host.off('closed', disposeIsland);
    host.off('minimize', hide);
    if (!host.isDestroyed()) {
      host.webContents.off('did-start-loading', disposeIsland);
      host.contentView.removeChildView(old);
    }
    island = host = null;
    resetPanel();
    if (!old.webContents.isDestroyed()) old.webContents.close();
  }

  function resetPanel() {
    ++requestSeq;
    detachPanelSurface();
    currentPluginId = openingPluginId = null;
    inputText = handedText = '';
    win = null;
    ready = false;
    pendingView = null;
  }
  let ready = false;
  // 页面还没就绪时要发的第一个视图（null = 还没有要发的）。
  let pendingView = null;
  // 当前打开的是哪个插件（null = 搜索视图）。
  let currentPluginId = null;
  // **正在打开**的插件：open 是异步的，那期间推来的数据也算数——
  // 不然插件的首屏会被整段丢掉（要用户再点一次才出内容）。
  let openingPluginId = null;
  // 请求序号：只有最后一次请求允许提交页面。
  //
  // 插件的 open/action 是**异步**的（读剪贴板、查天气都要等）：
  // 用户点「剪贴板」又点「待办」时，先发的那个可能后到——
  // 不看序号的话，最后落地的界面会是用户**先**点的那个。
  let requestSeq = 0;
  // 上次显示的时刻：失焦保护用。
  let shownAt = 0;
  /**
   * 输入框里当前那段文字。
   *
   * 页面每改一次输入框就报上来（`panel:query`）。
   * 插件要「吃」输入框里的字时，主进程从这里取。
   */
  let inputText = '';
  /**
   * 面板**交给插件**的那段文字。
   *
   * 与 `inputText` 分开记：用户在面板里搜「翻译」时输入框里是「翻译」，
   * 那不是他要翻的东西——只有从「翻译「xxx」」那一行打开的插件才拿到 xxx。
   */
  let handedText = '';
  /**
   * 上一次自动填进输入框的那段剪贴板文字。
   *
   * 同一段文字只自动填一次：剪贴板没换内容就不该反复塞同样的东西。
   */
  let lastPrefilled = '';
  /** 盯着剪贴板记「最近一次变化的时刻」：面板预填只认一分钟内复制的。 */
  const clipboardTracker = createClipboardTracker({
    grab: () => clipboard.readText(),
  });
  clipboardTracker.start();

  function send(channel, payload) {
    if (!win || win.webContents.isDestroyed()) return;
    win.webContents.send(channel, payload);
  }

  /**
   * 输入框左侧那颗头像。
   *
   * 它是「{人设名} 的小岛」的入口：成长系统关着时收起来
   * （规格 §14：关掉了就没有可看的进度）。
   */
  function sendAvatar() {
    send('panel:avatar', {
      url: getAvatarUrl?.() || '',
      frame: getAvatarFrameUrl?.() || '',
      enabled: isGrowthEnabled?.() !== false,
    });
  }

  /**
   * 面板工作台这个 surface。
   *
   * 它把数据送给面板的渲染层；面板渲染层再送进 iframe 里的插件页面。
   */
  const panelSurface = {
    kind: 'panel',
    // 面板工作台里的插件页面与独立窗口是同一份，形态也一样。
    mode: 'window',
    deliver(kind, payload) {
      send(`panel:surface:${kind}`, payload);
    },
  };

  /**
   * 面板工作台当前挂着的是哪个插件的界面落点。
   *
   * 与 `currentPluginId` 分开记：后者是「面板上正在显示什么」
   * （可能是内置功能，它压根不是插件），前者是「哪个插件的界面挂着」。
   */
  let attachedPluginId = null;

  /**
   * 面板工作台这个界面落点换插件：先摘掉旧的，再挂上新的。
   *
   * 不摘旧的，**上一个插件的 tick 会一直推**——面板里明明在看 A，
   * A 的定时器却还在跑，白烧 CPU。
   */
  function attachPanelSurface(pluginId) {
    if (attachedPluginId && attachedPluginId !== pluginId) {
      surfaces?.detach(attachedPluginId, panelSurface);
    }
    attachedPluginId = pluginId || null;
    if (pluginId) surfaces?.attach(pluginId, panelSurface);
  }

  /** 摘掉面板工作台的界面落点（面板不再显示任何插件的界面）。 */
  function detachPanelSurface() {
    if (attachedPluginId) surfaces?.detach(attachedPluginId, panelSurface);
    attachedPluginId = null;
  }

  /**
   * 搜索清单：磁盘上的插件。
   *
   * 「设置」与「调试控制台」都**不在**这里：
   * 设置从右键菜单进，调试台也是（调试模式开着时）——
   * 它们不是「插件清单里的一项」，不该被搜出来。
   */
  function searchList() {
    return plugins.list();
  }

  /**
   * 系统设置页清单。
   *
   * 与插件清单一样是**一次性下发**的：它是一张写死的表，
   * 页面在本地搜就行，不必每敲一个字都过一趟 IPC。
   */
  function settingsList() {
    return SETTINGS_PAGES.map((page) => ({
      id: page.id,
      kind: 'setting',
      name: page.name,
      target: page.target,
      hint: page.hint,
    }));
  }

  /**
   * 右键点的那一条到底是哪个东西。
   *
   * 渲染层只认得自己画出来的那一行，主进程得把它还原成条目，
   * 才知道「打开」该干什么、「打开所在目录」该定位到哪儿。
   */
  function resolveItem(payload) {
    const kind = String(payload?.kind || '');
    if (kind === 'app') {
      const entry = apps?.get?.(String(payload?.id || ''));
      if (!entry) return null;
      return {
        kind: 'app',
        id: entry.id,
        name: entry.name,
        path: entry.target,
        target: entry.target,
      };
    }
    if (kind === 'file') {
      const path = String(payload?.path || '');
      if (!path) return null;
      return {
        kind: 'file',
        id: `file:${path.toLowerCase()}`,
        name: String(payload?.name || '') || basename(path),
        path,
        target: path,
      };
    }
    if (kind === 'setting') {
      const found = settingsList().find((page) => page.id === String(payload?.id || ''));
      return found || null;
    }
    return null;
  }

  /** 把当前视图发给页面。 */
  function sendView(view) {
    send('panel:view', view);
  }

  /** 把面板摆到 Miya 旁边。 */
  function place() {
    if (!win || win.webContents.isDestroyed()) return;
    if (island) return layoutIsland();
    const [w, h] = win.getSize();
    const chosen = placeBesidePet({
      petWindow: getPetWindow(),
      // 贴着 Miya**本体**：Miya 窗口上半截常常是空的，
      // 按窗口摆面板会浮在角色头顶老高的地方。
      petRect: getPetRect?.(),
      displays: getDisplays(),
      width: w,
      height: h,
      gap: GAP,
    });
    win.setPosition(chosen.x, chosen.y);
  }

  /** 显示面板并把焦点交给它。 */
  function reveal() {
    if (!win || win.webContents.isDestroyed()) return;
    if (island) {
      layoutIsland();
      island.setVisible(true);
      island.webContents.focus();
      return;
    }
    if (!win.isVisible()) {
      place();
      win.show();
    }
    win.focus();
    shownAt = Date.now();
  }

  function hide() {
    if (!win || win.webContents.isDestroyed()) return;
    // 面板收起来了：它这个界面落点就不该再收数据。
    // 不摘的话，插件的 tick 定时器会一直跑到窗口销毁为止。
    detachPanelSurface();
    currentPluginId = null;
    pendingView = null;
    if (island) {
      if (!island.getVisible() && ready) return;
      island.setVisible(false);
      host.webContents.send('island:inputClosed');
      host.webContents.focus();
    } else win.hide();
  }

  /**
   * 把剪贴板里最近的文本填进输入框。
   *
   * 用户刚在别处复制了一段话（正要粘到 Miya 这儿说话），
   * 面板一开就该把那段话摆在那儿——省一次 Ctrl+V。
   *
   * **只填一分钟内复制的**：更早的内容不填。
   *
   * **同一段文字只自动填一次**：填过的那段再来不重填。
   * 剪贴板换了内容才算新的，照填不误。
   *
   * **读剪贴板不落盘**：填进去的内容只在页面里，退出就没了。
   * 读不出来（被别的进程锁住）就当没有：面板照常开。
   */
  function prefillInput() {
    void clipboard
      .readText()
      .then((text) => {
        if (typeof text !== 'string' || !text.trim()) return;
        if (text === lastPrefilled) return;
        if (Date.now() - clipboardTracker.changedAt() > PREFILL_MAX_AGE_MS) return;
        lastPrefilled = text;
        send('panel:prefill', text);
      })
      .catch(() => {});
  }

  /**
   * 打开面板。
   *
   * 已经开着的时候**回到搜索视图**：点 Miya 就是「我要搜索」，
   * 规则简单才不用猜——用户再点一次就再搜一次。
   */
  function show(parent = null) {
    if (parent !== host) {
      if (island) disposeIsland();
      else if (win) {
        const old = win;
        resetPanel();
        if (!old.isDestroyed()) old.destroy();
      }
      host = parent;
    }
    // 搜索助手（PowerShell）：这时候把它拉起来，用户打字时它已经热了。
    // 不在应用启动时拉——Miya 常年开着，白养一个 PowerShell 不值当。
    systemSearch?.warm?.();
    if (!win || win.webContents.isDestroyed()) {
      createWindow();
      pendingView = makeSearchView();
      return;
    }
    if (!ready) {
      pendingView = makeSearchView();
      return;
    }
    // 回到搜索视图 = 不再看任何插件的界面：界面落点要摘掉。
    detachPanelSurface();
    currentPluginId = null;
    sendView(makeSearchView());
    reveal();
    prefillInput();
  }

  /**
   * 面板是不是开着。
   *
   * 窗口刚建好还没拿到「我准备好了」时它还不可见：
   * 那算**没开**（用户眼前没有东西）。
   */
  function isOpen() {
    return island ? island.getVisible() : Boolean(win && !win.webContents.isDestroyed() && win.isVisible());
  }

  function createWindow() {
    if (win && !win.webContents.isDestroyed()) return;
    const webPreferences = {
      preload: join(rootDir, 'src', 'preload', 'panel.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // 隐藏的窗口会被 Chromium **冻结**（后台节流）：
      // 面板收起来后再点开，页面要等它「醒过来」才画得出来，
      // 表现得像面板失灵。气泡与宠物窗口都有同一行——三处都要关。
      backgroundThrottling: false,
    };
    if (host) {
      island = new WebContentsView({ webPreferences });
      island.setBackgroundColor('#00000000');
      island.setVisible(false);
      host.contentView.addChildView(island);
      host.on('resize', layoutIsland);
      host.once('closed', disposeIsland);
      host.on('minimize', hide);
      host.webContents.once('did-start-loading', disposeIsland);
      desiredHeight = SEARCH_VIEW_HEIGHT;
      layoutIsland();
      win = island;
    } else {
      win = new BrowserWindow({
        width: PANEL_WIDTH,
        height: SEARCH_VIEW_HEIGHT,
        show: false,
        transparent: true,
        frame: false,
        hasShadow: false,
        resizable: false,
        maximizable: false,
        minimizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        backgroundColor: '#00000000',
        icon: appIconPath(rootDir),
        webPreferences,
      });
      win.setAlwaysOnTop(true, 'screen-saver');
    }
    // 导航防护：窗口只该显示 app:// 下的页面（与宠物窗口同一道门）。
    win.webContents.on('will-navigate', (event) => {
      event.preventDefault();
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const created = win;
    win.webContents.loadURL(appUrl('/src/renderer/panel/index.html'));
    // 页面加载失败：面板会永远等不到「我准备好了」，
    // 于是每次点 Miya 都只是把视图排队等着——用户看到的是「点了没反应」。
    // 记一行日志并把窗口拆掉：下一次点 Miya 会重新建一个（也许就成了）。
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      if (win !== created) return;
      if (island) {
        hide();
        return disposeIsland();
      }
      console.error('[miya] 插件面板加载失败：', code, desc);
      if (win && !win.webContents.isDestroyed()) win.destroy();
    });
    if (island) {
      island.webContents.once('render-process-gone', () => {
        if (created !== island) return;
        hide();
        disposeIsland();
      });
      return;
    }
    win.on('blur', () => {
      if (win !== created) return;
      // 刚弹出时的失焦是假的：show() 与 focus() 之间会抖一下。
      if (Date.now() - shownAt < BLUR_GRACE_MS) return;
      if (!win || win.webContents.isDestroyed() || !win.isVisible()) return;
      // **E2E 里不自动收起**：自动化环境拿不到系统的焦点
      // （应用不是前台窗口），面板一失焦就自己藏起来了——
      // 界面落点跟着摘掉，插件页面就再也收不到周期数据，
      // 测「录制中界面会不会更新」这类东西根本没法测。
      if (IS_E2E) return;
      hide();
    });
    // 抓住这个窗口自己：旧窗口的 closed 事件不能把新窗口的引用清掉
    // （那会让面板变成「看得见但没人管」的孤儿窗口）。
    created.on('closed', () => {
      if (win === created) resetPanel();
    });
  }

  /**
   * 插件在异步动作之后刷新页面（天气查询就是这种）。
   *
   * 用户要是已经切到别的插件了，这次刷新就别抢——
   * 面板上显示的东西必须始终是用户正在看的那一个。
   */
  function update(page) {
    if (!page) return;
    // 面板上正在显示它，**或者**它正在打开：两种都要收。
    if (currentPluginId !== page.pluginId && openingPluginId !== page.pluginId) return;
    sendView(makePluginView(page));
  }

  /** 打开一个插件。 */
  async function openPlugin(pluginId) {
    const token = ++requestSeq;
    // 打开期间推来的数据也要收（首屏不能空着等用户再点一次）。
    openingPluginId = pluginId;
    const page = await plugins.open(pluginId, update);
    // 期间用户又点了别的：这一次的结果作废。
    if (openingPluginId === pluginId) openingPluginId = null;
    if (token !== requestSeq) return;
    // null 表示「这个插件开了别的东西」（设置窗口）：面板就没用了。
    if (!page) {
      hide();
      return;
    }
    // 记一次使用：输入框为空时，插件按最近使用顺序排。
    void plugins.recordUse?.(pluginId);
    currentPluginId = pluginId;
    // 面板工作台的界面落点：**只有插件自带页面**时才挂上——
    // 那种页面在 iframe 里，数据要经它送进去。
    // 声明式界面（积木）是面板自己画的，走面板自己的通道：
    // 挂了也没有消费者（面板这边只认 data/tick，不认 `page` 广播），
    // 定时器却会每 refreshMs 把插件的整个页面重算一遍——白烧力气。
    const ownPage = Boolean(plugins.pageUrl(pluginId));
    attachPanelSurface(ownPage ? pluginId : null);
    sendView(makePluginView(page));
    // 插件自带页面时，第一份数据走界面路由：
    // 插件页面在 iframe 里，**加载完**才订阅数据，推早了就丢了
    // （preload 那边留了一份，订阅时补上）。
    if (ownPage) {
      const data = await plugins.data(pluginId);
      surfaces?.broadcast(pluginId, 'data', data);
    }
  }

  /** 处理插件里的一个动作。 */
  async function handleAction(pluginId, actionId, value) {
    const token = ++requestSeq;
    openingPluginId = pluginId;
    const page = await plugins.action(pluginId, actionId, value, update);
    if (openingPluginId === pluginId) openingPluginId = null;
    if (token !== requestSeq) return;
    if (!page) {
      hide();
      return;
    }
    currentPluginId = pluginId;
    sendView(makePluginView(page));
  }

  // 页面就绪：把插件清单与第一个视图发过去。
  ipcMain.on('panel:ready', (event) => {
    if (!win || event.sender !== win.webContents) return;
    ready = true;
    // 清单要先发：页面要靠它做本地模糊搜索。
    send('panel:plugins', searchList());
    // 输入框左侧那颗头像：当前形象是谁就换成谁。
    sendAvatar();
    // 系统设置页也是一张一次性的清单：Win+S 能搜到它，Miya 也得能。
    send('panel:settings', settingsList());
    if (!pendingView && !isOpen()) return;
    sendView(pendingView || makeSearchView());
    pendingView = null;
    reveal();
    prefillInput();
  });

  // 输入框里的字：页面每改一次就报上来。
  // 插件要「吃」输入框里的字时，主进程从这里取。
  ipcMain.on('panel:query', (event, text) => {
    if (!win || event.sender !== win.webContents) return;
    inputText = String(text || '');
  });

  // 本机程序清单：页面主动要（主进程会等索引扫完）。
  //
  // 走 invoke 而不是 send：清单是**异步**才有的（要扫盘），
  // 页面得拿到一份完整的清单才能搜程序。
  ipcMain.handle('panel:apps', async (event) => {
    if (!win || event.sender !== win.webContents) return [];
    try {
      return await apps.list();
    } catch (err) {
      console.warn('[miya] 取本机程序清单失败：', err?.message || err);
      return [];
    }
  });

  // 启动一个本机程序（回车）。
  ipcMain.handle('panel:launch', async (event, appId) => {
    if (!win || event.sender !== win.webContents) {
      return { ok: false, message: '面板不在了' };
    }
    try {
      return await apps.launch(String(appId || ''));
    } catch (err) {
      console.warn('[miya] 启动程序失败：', err?.message || err);
      return { ok: false, message: `打不开：${err?.message || err}` };
    }
  });

  // 查本机文件：走 Windows 搜索索引（Win+S 用的就是它）。
  //
  // 文件清单搬不进渲染层（成千上万个），只能现查现给。
  ipcMain.handle('panel:files', async (event, query) => {
    if (!win || event.sender !== win.webContents) return [];
    try {
      return await systemSearch.searchFiles(String(query || ''));
    } catch (err) {
      console.warn('[miya] 查文件失败：', err?.message || err);
      return [];
    }
  });

  // 抽图标：给搜索结果显示程序与文件自己的图标。
  ipcMain.handle('panel:icons', async (event, paths) => {
    if (!win || event.sender !== win.webContents) return {};
    try {
      return await systemSearch.icons(Array.isArray(paths) ? paths : []);
    } catch (err) {
      console.warn('[miya] 抽图标失败：', err?.message || err);
      return {};
    }
  });

  // 打开一个条目（文件、设置页、上网搜）。
  ipcMain.handle('panel:openItem', async (event, payload) => {
    if (!win || event.sender !== win.webContents) {
      return { ok: false, message: '面板不在了' };
    }
    try {
      const result = await systemSearch.open(payload || {});
      // 结果给页面看一眼：用户得知道自己点的东西打开了没有。
      send('panel:status', result?.message || '');
      return result;
    } catch (err) {
      console.warn('[miya] 打开失败：', err?.message || err);
      return { ok: false, message: `打不开：${err?.message || err}` };
    }
  });

  // 右键菜单：原生菜单（打开 / 打开所在目录）。
  //
  // 用原生菜单而不是在页面里画一个：面板窗口只有 420 宽、380 高，
  // 页内菜单靠近底部会被窗口裁掉，原生菜单没有这个问题。
  ipcMain.on('panel:contextMenu', (event, payload) => {
    if (!win || event.sender !== win.webContents) return;
    const item = resolveItem(payload);
    if (!item) return;
    const template = resultMenuTemplate(item, {
      open: () => {
        const action = item.kind === 'app' ? apps.launch(item.id) : systemSearch.open(item);
        Promise.resolve(action)
          .then((result) => send('panel:status', result?.message || ''))
          .catch((err) => send('panel:status', `打不开：${err?.message || err}`));
      },
      reveal: () => {
        Promise.resolve(systemSearch.reveal(item))
          .then((result) => send('panel:status', result?.message || ''))
          .catch((err) => send('panel:status', `定位不了：${err?.message || err}`));
      },
    });
    Menu.buildFromTemplate(template).popup({ window: host || win });
  });

  // 索引重建完了：把新清单推给页面（页面本地搜索，不用重扫）。
  apps?.onChange?.((list) => {
    send('panel:appsChanged', list);
  });

  // 插件清单变了（在设置窗口里开关了插件）：
  // 把新清单推给页面，搜索结果跟着变。
  plugins.onChange?.(() => {
    send('panel:plugins', searchList());
  });

  // 打开某个插件（点结果或按回车）。
  ipcMain.on('panel:open', (event, pluginId) => {
    if (!win || event.sender !== win.webContents) return;
    // 不是从「吃输入框」那一行来的：没有要交给插件的字。
    handedText = '';
    openPlugin(String(pluginId || '')).catch((err) => {
      // 一定要接住：插件里抛错不该变成主进程的未处理错误，
      // 而面板该继续能用。
      console.warn('[miya] 打开插件失败：', err?.message || err);
    });
  });

  // 打开某个插件，并把输入框里那段文字一起交给它
  //（面板上「翻译「xxx」」那一行走的就是这条）。
  ipcMain.on('panel:openInput', (event, payload) => {
    if (!win || event.sender !== win.webContents) return;
    handedText = String(payload?.text || '');
    openPlugin(String(payload?.pluginId || '')).catch((err) => {
      console.warn('[miya] 打开插件失败：', err?.message || err);
    });
  });

  // 把插件分离出去：开一个独立窗口，或者变成桌面小部件。
  //
  // 面板这时就该收起来了：插件已经在自己的窗口里了，
  // 两个界面抢同一件事只会让人不知道该看哪儿。
  ipcMain.on('panel:detach', (event, payload) => {
    if (!win || event.sender !== win.webContents) return;
    const pluginId = String(payload?.pluginId || '');
    const mode = String(payload?.mode || 'window');
    const result = plugins.openWindow?.(pluginId, mode);
    // 开不出来（插件不支持这种形态）：面板留着，别把人踢回搜索。
    if (!result || result.ok === false) return;
    hide();
  });

  // 从搜索列表里直接把插件开到独立窗口：面板**留着**，
  // 用户还要接着搜下一个。
  ipcMain.on('panel:open-window', (event, pluginId) => {
    if (!win || event.sender !== win.webContents) return;
    plugins.openWindow?.(String(pluginId || ''), 'window');
  });

  // 插件里的一个动作。
  ipcMain.on('panel:action', (event, payload) => {
    if (!win || event.sender !== win.webContents) return;
    const { pluginId, actionId, value } = payload || {};
    handleAction(String(pluginId || ''), String(actionId || ''), value).catch((err) => {
      console.warn('[miya] 插件动作失败：', err?.message || err);
    });
  });

  // 插件自带页面的数据：面板工作台里的 iframe 要的那一份。
  //
  // **返回裸值**，不包 `{ pluginId, data }`——
  // 与插件壳那边（invoke 回来的是 `host.data()` 的原样）保持一致，
  // 页面助手那边不用分身处何处。
  ipcMain.handle('panel:surface:data', async (event, payload) => {
    if (!win || event.sender !== win.webContents) return null;
    const pluginId = String(payload?.pluginId || '');
    if (!pluginId) return null;
    return plugins.data(pluginId);
  });

  // 自带页面里的一个动作（页面助手 surface.act）。
  //
  // **返回裸值**（插件 act() 的原样）：页面那边拿到的形状
  // 与独立窗口那边一模一样。
  ipcMain.handle('panel:surface:act', async (event, payload) => {
    if (!win || event.sender !== win.webContents) return null;
    const pluginId = String(payload?.pluginId || '');
    if (!pluginId) return null;
    return plugins.act(pluginId, String(payload?.actionId || ''), payload?.payload);
  });

  // 声明式页面的动作：**invoke**（页面那边要一个 Promise）。
  ipcMain.handle('panel:surface:action', async (event, payload) => {
    if (!win || event.sender !== win.webContents) return null;
    const pluginId = String(payload?.pluginId || '');
    if (!pluginId) return null;
    return plugins.action(pluginId, String(payload?.actionId || ''), payload?.value);
  });

  // 回到搜索视图。
  ipcMain.on('panel:back', (event) => {
    if (!win || event.sender !== win.webContents) return;
    // 回到搜索视图 = 不再看任何插件的界面：界面落点要摘掉。
    // 不摘的话，插件的 tick 定时器会一直按 refreshMs 刷新它，
    // 而「我的界面开着」这个信号也永远送不到插件那里。
    detachPanelSurface();
    currentPluginId = null;
    sendView(makeSearchView());
  });

  // 页面量出了内容高度：窗口按内容撑开。
  //
  // 不按内容撑开的话，插件页面下方会剩下一截**透明**的窗口——
  // Windows 没有逐像素命中测试，那一截照样会吃掉桌面的点击。
  //
  // **回一个实际的高度**：内容比屏幕还高时窗口会被上限夹住，
  // 页面得知道自己实际拿到了多少，才好把超出部分放进内部滚动
  // （不回的话，页面按内容摆 iframe，多出来的那一截就被窗口裁掉了）。
  ipcMain.handle('panel:size', (event, payload) => {
    if (!win || event.sender !== win.webContents) return 0;
    if (island) {
      desiredHeight = Math.max(MIN_HEIGHT, Math.round(Number(payload?.height) || MIN_HEIGHT));
      return layoutIsland();
    }
    const cap = maxPanelHeight({
      displays: getDisplays?.() || [],
      petRect: getPetRect?.() || null,
      fallback: FALLBACK_VIEW_HEIGHT,
      minimum: MIN_HEIGHT,
    });
    const height = Math.round(
      Math.min(cap, Math.max(MIN_HEIGHT, Number(payload?.height) || MIN_HEIGHT))
    );
    const [w, h] = win.getSize();
    if (h !== height) {
      win.setBounds({ ...win.getBounds(), width: w, height });
      // 尺寸变了，位置要重新摆（否则会跟 Miya 错开）。
      place();
    }
    return height;
  });

  // 关掉面板（Esc 或点右上角的 ×）。
  ipcMain.on('panel:close', (event) => {
    if (!win || event.sender !== win.webContents) return;
    hide();
  });

  // 和 Miya 聊天。
  //
  // **不经过 requestSeq**：那是给「异步返回页面」的插件动作用的，
  // 聊天没有页面要返回，也不该被后来的插件点击作废。
  ipcMain.on('panel:chat', (event, text) => {
    if (!win || event.sender !== win.webContents) return;
    const value = String(text || '').trim();
    if (!value) return;
    if (island) {
      if (!isOpen()) return;
      hide();
      onIslandChat(value);
      return;
    }
    // **先把面板收起来**：气泡与面板用同一套摆位算法，
    // 气泡会正好落在面板上把它盖住（气泡不透明）。
    // 而且消息已经发出去了，留着面板只是多一个竞争界面。
    hide();
    // 一定要接住：主进程里的聊天失败不该变成未处理的拒绝。
    void Promise.resolve(onChat?.(value)).catch?.((err) => {
      console.warn('[miya] 聊天失败：', err?.message || err);
    });
  });

  return {
    show,
    hide,
    /** 面板开着没有（快捷键的开关行为靠它）。 */
    isOpen,
    /**
     * 交给插件的那段文字。
     *
     * 插件通过 `ctx.host.getInputText()` 拿到它——
     * 面板上「翻译「xxx」」那一行按回车时交出去的就是它。
     */
    getInputText: () => handedText || inputText,
    /** Miya 窗口移动后重新摆位。 */
    reposition: () => {
      if (!isOpen()) return;
      place();
    },
    /**
     * 给面板窗口发一条频道消息（人设名之类的系统通道用）。
     *
     * 懒创建的窗口可能还不存在：这时不需要补发——
     * 页面起来时会主动 invoke 拿当前值。
     */
    send: (channel, payload) => send(channel, payload),
    /** 形象换了（或成长系统的开关变了）：面板上那颗头像要跟着换。 */
    sendAvatar,
    /** Miya 被隐藏时：面板也不该留在桌面上。 */
    onPetHidden: () => {
      if (!island && isOpen()) hide();
    },
  };
}
