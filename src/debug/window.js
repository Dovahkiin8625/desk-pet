import { BrowserWindow, ipcMain } from 'electron';
import { join } from 'node:path';
import { appUrl } from '../main/protocol.js';
import { appIconPath } from '../main/appIcon.js';

/**
 * 调试控制台的窗口。
 *
 * **单例**：重复打开只把已有窗口叫到前面来。
 *
 * 它不住在插件系统里：调试台是宿主的模块，
 * 面板的搜索框里没有它，插件清单里也没有它——
 * 调试模式开着时从右键菜单进（见 src/main/menuTemplate.js）。
 */

/** 窗口的尺寸。导航列要吃掉宽度，内容区要够高。 */
const WIDTH = 1200;
const HEIGHT = 820;

export function createDebugWindowController({
  rootDir,
  console: debugConsole,
  assistant = null,
  isDebugMode = null,
}) {
  let win = null;
  /** 页面报过「准备好了」没有。没报之前推的东西会被丢弃。 */
  let ready = false;

  /** 调试模式开着吗。没开的时候这个窗口不该出现。 */
  const enabled = () => Boolean(typeof isDebugMode === 'function' ? isDebugMode() : isDebugMode);

  /** 这个事件是不是来自调试台自己的窗口。 */
  function fromDebugWindow(event) {
    return Boolean(win && !win.isDestroyed() && event?.sender === win.webContents);
  }

  /** 往窗口里推一条消息。 */
  function send(channel, payload) {
    if (!win || win.isDestroyed()) return;
    win.webContents.send(channel, payload);
  }

  /** 页面准备好了：把第一份快照给它。 */
  function pushSnapshot() {
    void Promise.resolve(debugConsole?.snapshot?.())
      .then((snap) => {
        if (ready) send('debug:push', snap);
      })
      .catch(() => {});
  }

  /**
   * 开窗（已经开着就把它叫到前面）。
   *
   * 调试模式关着时不开：调试台是调试工具，
   * 不该在普通用户面前冒出来。
   */
  function open() {
    if (!enabled()) return { ok: false, message: '调试模式没开' };
    if (win && !win.isDestroyed()) {
      win.show();
      win.focus();
      return { ok: true };
    }
    ready = false;
    win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      minWidth: 900,
      minHeight: 600,
      title: '调试控制台',
      autoHideMenuBar: true,
      icon: appIconPath(rootDir),
      // 先藏着，等页面画好再显示：窗口自己的底色是白的，
      // 深色主题下先亮一下再变暗，很扎眼。
      show: false,
      center: true,
      backgroundColor: '#ffffff',
      webPreferences: {
        preload: join(rootDir, 'src', 'preload', 'debug.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error('[miya] 调试台加载失败：', code, desc);
    });
    win.once('ready-to-show', () => {
      if (!win || win.isDestroyed()) return;
      win.show();
    });
    win.loadURL(appUrl('/src/renderer/debug/console.html'));
    win.on('closed', () => {
      win = null;
      ready = false;
    });
    return { ok: true };
  }

  /** 关掉窗口（调试模式被关掉时用）。 */
  function close() {
    if (win && !win.isDestroyed()) win.close();
    win = null;
    ready = false;
  }

  /** 窗口开着吗。 */
  function isOpen() {
    return Boolean(win && !win.isDestroyed());
  }

  // —— 界面通道 ——

  // 页面准备好了：主进程在这之前发来的消息会被丢弃，
  // 所以要等它报到再推第一份快照。
  ipcMain.on('debug:ready', (event) => {
    if (!fromDebugWindow(event)) return;
    ready = true;
    pushSnapshot();
  });

  ipcMain.handle('debug:snapshot', (event) => {
    if (!fromDebugWindow(event)) return null;
    return debugConsole?.snapshot?.() ?? null;
  });

  ipcMain.handle('debug:act', async (event, payload) => {
    if (!fromDebugWindow(event)) return { ok: false, error: '未就绪' };
    const actionId = String(payload?.actionId || '');
    try {
      return await debugConsole?.act?.(actionId, payload?.payload || {});
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  });

  // —— 实时推送 ——

  // 调试事件新增时实时推给页面。
  try {
    assistant?.debug?.onEvent?.((event) => {
      send('debug:push', { kind: 'event', event });
    });
  } catch {
    /* 宿主没有这个接口就算了 */
  }
  // agent 的动静也推过去：任务看板与审批队列要实时刷新。
  try {
    assistant?.agent?.onEvent?.((event) => {
      send('debug:push', { kind: 'agent', event });
    });
  } catch {
    /* 同上 */
  }

  return { open, close, isOpen, send };
}
