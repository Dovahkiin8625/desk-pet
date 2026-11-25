import { BrowserWindow } from 'electron';
import { join } from 'node:path';
import { appUrl } from './protocol.js';
import { appIconPath } from './appIcon.js';
import { placeBesidePet } from './placement.js';

/** 成长页的尺寸。固定大小：内容按这个宽排好，窗口不可改。 */
const WIDTH = 640;
const HEIGHT = 640;

/**
 * 「{人设名} 的小日子」窗口：等级、徽章墙、签到、奖励预告。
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
      return win;
    }
    win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      resizable: false,
      minimizable: false,
      maximizable: false,
      title: `${getPersonaName?.() || 'Miya'} 的小日子`,
      autoHideMenuBar: true,
      icon: appIconPath(rootDir),
      // 先藏着，等页面画好再显示：窗口自己的底色是白的，
      // 深色主题下先亮一下再变暗，很扎眼。
      show: false,
      backgroundColor: '#ffffff',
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
    win.on('closed', () => {
      win = null;
    });
    return win;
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

  /** 送到一份礼物：页面把它播出来。 */
  function sendGift(gift) {
    if (!win || win.isDestroyed() || !gift) return;
    win.webContents.send('pet:growthGift', gift);
  }

  /** 页面准备好了没有——没准备好时数据推过去会被丢弃。 */
  function isOpen() {
    return Boolean(win && !win.isDestroyed());
  }

  return { open, close, send, sendGift, isOpen, place, get window() { return win; } };
}
