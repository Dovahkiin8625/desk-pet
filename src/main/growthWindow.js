import { BrowserWindow } from 'electron';
import { join } from 'node:path';
import { appUrl } from './protocol.js';
import { appIconPath } from './appIcon.js';
import { placeBesidePet } from './placement.js';

/** 小窝打开时的尺寸。窗口可以拖着边缘改大小，这里只是初始值。 */
const WIDTH = 1000;
const HEIGHT = 640;
/** 拖到再小也不能把身份卡和面板挤坏。 */
const MIN_WIDTH = 640;
const MIN_HEIGHT = 420;

/**
 * 「{人设名} 的小窝」窗口：等级、徽章墙、签到、藏品。
 *
 * **单例**：重复打开只把已有窗口叫到前面来。
 * 摆位沿用插件面板那套（placeBesidePet）——贴在 Miya 旁边，
 * 不然这扇窗盖住角色就很难看了。
 */
export function createGrowthWindowController({
  rootDir,
  getPetWindow,
  getPetRect,
  getDisplays,
  getPersonaName,
  getBackgroundColor,
  /** 窗口关了：Miya 得回桌上去。 */
  onClosed,
  /** 窗口挪了：屋里的人也该挪。 */
  onMove,
}) {
  let win = null;

  /** 摆到 Miya 旁边。 */
  function place() {
    if (!win || win.isDestroyed()) return;
    const { x, y } = placeBesidePet({
      petWindow: getPetWindow?.(),
      petRect: getPetRect?.(),
      displays: getDisplays?.(),
      width: WIDTH,
      height: HEIGHT,
    });
    win.setPosition(Math.round(x), Math.round(y));
  }

  /** 开窗（已开着就把它叫到前面）。 */
  function open() {
    if (win && !win.isDestroyed()) {
      win.show();
      win.focus();
      place();
      return;
    }
    win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      minWidth: MIN_WIDTH,
      minHeight: MIN_HEIGHT,
      resizable: true,
      minimizable: false,
      maximizable: false,
      title: `${getPersonaName?.() || 'Miya'} 的小窝`,
      autoHideMenuBar: true,
      icon: appIconPath(rootDir),
      // 无边框：标题栏由页面自己画（与设置、插件的独立窗口同一套）。
      frame: false,
      hasShadow: true,
      // 跟设置、插件窗口一样是实心窗口：
      // 圆角那一圈露出的是窗口自己的底色，得跟主题的 --dp-bg 对上。
      show: false,
      backgroundColor: getBackgroundColor?.() || '#ffffff',
      webPreferences: {
        preload: join(rootDir, 'src', 'preload', 'index.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.once('ready-to-show', () => {
      if (!win || win.isDestroyed()) return;
      place();
      win.show();
    });
    win.loadURL(appUrl('/src/renderer/growth/index.html'));
    win.on('move', () => onMove?.());
    win.on('closed', () => {
      win = null;
      onClosed?.();
    });
  }

  /** 关掉窗口（成长系统被关掉时用）。 */
  function close() {
    if (win && !win.isDestroyed()) win.close();
    win = null;
  }

  /** 把最新的成长数据推给页面。 */
  function send(view) {
    if (!win || win.isDestroyed() || !view) return;
    win.webContents.send('pet:growthData', view);
  }

  /** Miya 进屋/出屋了，页面要知道。 */
  function sendPetState(state) {
    if (!win || win.isDestroyed() || !state) return;
    win.webContents.send('pet:nestPetState', state);
  }

  /** 页面准备好了没有——没准备好时数据推过去会被丢弃。 */
  function isOpen() {
    return Boolean(win && !win.isDestroyed());
  }

  /** 换主题：实心窗口的底色跟着换（圆角那一圈露着它）。 */
  function refreshBackground() {
    if (!win || win.isDestroyed()) return;
    win.setBackgroundColor(getBackgroundColor?.() || '#ffffff');
  }

  return {
    open,
    close,
    send,
    sendPetState,
    isOpen,
    place,
    refreshBackground,
    get window() { return win; },
  };
}
