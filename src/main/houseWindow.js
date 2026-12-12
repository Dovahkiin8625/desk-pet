import { BrowserWindow } from 'electron';
import { join } from 'node:path';
import { appUrl } from './protocol.js';
import { appIconPath } from './appIcon.js';
import { placeBesidePet } from './placement.js';

/** 小窝窗口的尺寸。 */
const WIDTH = 1180;
const HEIGHT = 720;

/**
 * 「小窝」窗口：客厅。
 *
 * **单例**：重复打开只把已有窗口叫到前面来。
 * 摆位沿用插件面板那套（placeBesidePet）——贴在 Miya 旁边，
 * 不然这扇窗盖住角色就很难看了。
 */
export function createHouseWindowController({
  rootDir,
  getPetWindow,
  getPetRect,
  getDisplays,
  getBackgroundColor,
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
      return;
    }
    win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      minWidth: 900,
      minHeight: 560,
      resizable: true,
      minimizable: false,
      maximizable: false,
      title: '小窝',
      autoHideMenuBar: true,
      icon: appIconPath(rootDir),
      // 无边框：标题栏由页面自己画（与小窝窗口同一套）。
      frame: false,
      hasShadow: true,
      // 先藏着，等页面画好再显示：窗口自己的底色跟主题一致，
      // 免得深色主题下先亮一下再变暗，很扎眼。
      show: false,
      backgroundColor: getBackgroundColor?.() || '#141018',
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
    win.loadURL(appUrl('/src/renderer/house/index.html'));
    win.on('closed', () => {
      win = null;
    });
  }

  /** 关窗。 */
  function close() {
    if (win && !win.isDestroyed()) win.close();
    win = null;
  }

  return {
    open,
    close,
    get window() { return win; },
  };
}
