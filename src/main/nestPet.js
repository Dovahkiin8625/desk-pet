/**
 * Miya 在小窝里进出。
 *
 * Miya 只有一只——桌面那块宠物窗口。
 * 「进小窝」= 把那块窗口挪进小窝的场景里，
 * 「回桌面」= 把它挪回原来的位置。
 *
 * 挪的是**窗口**，不是渲染层：Miya 还是那只 Miya，
 * 点她、拖她、跟她说话，全是原来的那套。
 */

import { windowRectForVisible } from '../shared/petRect.js';

/**
 * 她在小窝里站的位置。
 *
 * 靠左偏一点（身份卡只占住左边那一块），脚下踩着地板线。
 */
const STAND_X = 360;
const STAND_BOTTOM = 44;

export function createNestPetController({
  getPetWindow,
  /** Miya 本体在屏幕上的矩形。 */
  getPetRect,
  /** Miya 本体在窗口内的偏移（窗口坐标）。 */
  getVisibleRect,
  /** 小窝场景在屏幕上的矩形。 */
  getSceneRect,
  /** 桌面位置变了，落盘。 */
  persistPosition,
  /** 她进屋/出屋了，通知界面。 */
  onChanged,
} = {}) {
  let inside = false;
  /** 回桌面时还回去的位置（窗口左上角）。 */
  let desktop = null;
  /** 进屋之前她是不是显着的。 */
  let wasVisible = null;

  function petWindow() {
    const win = getPetWindow?.();
    return win && !win.isDestroyed() ? win : null;
  }

  /** 她在小窝里该站在哪儿。 */
  function standRect() {
    const scene = getSceneRect?.();
    const vis = getPetRect?.();
    if (!scene || !vis) return null;
    return {
      x: scene.x + STAND_X,
      y: scene.y + scene.height - STAND_BOTTOM - vis.height,
      width: vis.width,
      height: vis.height,
    };
  }

  /** 记下她在桌面上的位置（进屋之后要还回去）。 */
  function snapshotDesktop() {
    if (inside) return;
    const win = petWindow();
    if (!win) return;
    const [x, y] = win.getPosition();
    desktop = { x, y };
  }

  /** 把窗口挪到她该站的位置。 */
  function place() {
    const win = petWindow();
    const target = standRect();
    if (!win || !target) return;
    const pos = windowRectForVisible(target, getVisibleRect?.());
    win.setPosition(Math.round(pos.x), Math.round(pos.y));
  }

  /**
   * 她进小窝了。
   *
   * @param {boolean} snap 是否摆到固定站位（按钮叫进来时摆；拖进来的尊重落点）
   */
  function enter(snap = true) {
    const win = petWindow();
    if (!win || inside) return false;
    // 拖进来的话，桌面位置在拖拽开始时就记下了——那时她还在桌面上。
    if (!desktop) snapshotDesktop();
    inside = true;
    // 她被藏着的话先请出来：屋里没人站着，就不算进屋。
    wasVisible = win.isVisible();
    if (!wasVisible) win.showInactive();
    if (snap) place();
    persistPosition?.(desktop);
    onChanged?.(true);
    return true;
  }

  /** 她回桌面了。 */
  function leave() {
    const win = petWindow();
    if (!inside) return false;
    inside = false;
    if (win && desktop) {
      win.setPosition(desktop.x, desktop.y);
      persistPosition?.(desktop);
    }
    // 本来就是藏着的，就还她藏着。
    if (win && wasVisible === false) win.hide();
    wasVisible = null;
    desktop = null;
    onChanged?.(false);
    return true;
  }

  /** 进进出出。 */
  function toggle() {
    if (inside) leave();
    else enter(true);
    return inside;
  }

  /** 拖完了：看看她是不是被拖进/拖出小窝了。 */
  function afterDrag() {
    const vis = getPetRect?.();
    const scene = getSceneRect?.();
    if (!vis || !scene) return;
    const cx = vis.x + vis.width / 2;
    const cy = vis.y + vis.height / 2;
    const inScene = cx >= scene.x && cx <= scene.x + scene.width && cy >= scene.y && cy <= scene.y + scene.height;
    if (inside) {
      if (!inScene) leave();
      return;
    }
    if (inScene) enter(false);
  }

  /** 场景换成视频了：视频里已经有一只 Miya，她就不该再出现。 */
  function setSceneMode(mode) {
    if (mode === 'video' && inside) leave();
  }

  return {
    enter,
    leave,
    toggle,
    place,
    afterDrag,
    setSceneMode,
    snapshotDesktop,
    isInside: () => inside,
  };
}
