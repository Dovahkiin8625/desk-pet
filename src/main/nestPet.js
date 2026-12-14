/**
 * Miya 在小窝里进出。
 *
 * 屋里那只就是桌面这只：宠物窗口的画面逐帧投进 3D 场景，
 * 像素、动作、表情全来自同一个渲染层，不是另做一个形象。
 *
 * 进屋 = 藏起桌面窗口、开始投画面；出屋 = 停投、把窗口请回来。
 * 窗口本身没挪窝，位置一点没动。
 */

/** 投向屋里的帧率上限：30fps 的画面送到 24fps 就够了，省下的是内存带宽。 */
const FRAME_INTERVAL_MS = 1000 / 24;

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

export function createNestPetController({
  getPetWindow,
  /** 小窝窗口：画面和点击都递到它那儿。 */
  getNestWindow,
  /** Miya 本体在宠物窗口里的矩形（窗口坐标）。 */
  getVisibleRect,
  /** 她进屋/出屋了，通知界面。 */
  onChanged,
} = {}) {
  let inside = false;
  /** 桌面那只本来是显着的吗：是我们藏的，出屋时得请回来。 */
  let hiddenByUs = false;
  /** 正在订阅宠物窗口的画面。 */
  let streaming = false;
  /** 上一帧送出的时刻：用来限帧。 */
  let lastFrameAt = 0;

  function petWindow() {
    const win = getPetWindow?.();
    return win && !win.isDestroyed() ? win : null;
  }

  function nestWindow() {
    const win = getNestWindow?.();
    return win && !win.isDestroyed() ? win : null;
  }

  function send(channel, payload) {
    const nest = nestWindow();
    if (!nest) return false;
    nest.webContents.send(channel, payload);
    return true;
  }

  /**
   * 收一帧宠物窗口的画面。
   *
   * 送的是整块窗口的原始位图（含透明留白）：屋里照着原样贴，
   * 她的大小、站位、边缘都跟桌面上同一个比例，不用再猜。
   */
  function onFrame(image) {
    const now = Date.now();
    if (now - lastFrameAt < FRAME_INTERVAL_MS) return;
    lastFrameAt = now;
    const nest = nestWindow();
    // 小窝最小化 / 看不见的时候没人看，别再往渲染层灌画面。
    if (!nest || nest.isMinimized() || !nest.isVisible()) return;
    const size = image.getSize();
    send('pet:nestFrame', {
      bitmap: image.toBitmap(),
      width: size.width,
      height: size.height,
    });
  }

  /** 开始把她窗口的画面投进屋里。 */
  function startStream() {
    const win = petWindow();
    if (!win || streaming || !nestWindow()) return;
    const [width, height] = win.getContentSize();
    // 先报尺寸与本体位置：屋里据此把她摆到正确的大小和落点。
    send('pet:nestStreamInfo', {
      width,
      height,
      visibleRect: getVisibleRect?.() || null,
    });
    win.webContents.beginFrameSubscription(false, onFrame);
    streaming = true;
    lastFrameAt = 0;
  }

  /** 停止投画面。窗口没了也要能收干净。 */
  function stopStream() {
    if (!streaming) return;
    streaming = false;
    lastFrameAt = 0;
    try {
      petWindow()?.webContents.endFrameSubscription();
    } catch {
      /* 窗口已经销毁：订阅跟着没了 */
    }
  }

  /** 她进屋了。 */
  function enter() {
    if (inside) return true;
    const win = petWindow();
    inside = true;
    if (win && win.isVisible()) {
      win.hide();
      hiddenByUs = true;
    }
    startStream();
    onChanged?.(true);
    return true;
  }

  /** 她回桌面了。 */
  function leave() {
    if (!inside) return false;
    const win = petWindow();
    inside = false;
    stopStream();
    if (win && hiddenByUs) {
      win.showInactive();
      hiddenByUs = false;
    }
    onChanged?.(false);
    return true;
  }

  /** 进进出出。回执是她现在在不在屋里。 */
  function toggle() {
    if (inside) leave();
    else enter();
    return inside;
  }

  /**
   * 屋里点了她：把这一下转给真正的宠物窗口。
   *
   * 坐标是画面里的归一化位置（左上角原点）：
   * 屋里知道她贴在哪儿，但不知道窗口有多大，换算在窗口这边做。
   */
  function input(payload) {
    const win = petWindow();
    if (!inside || !win) return false;
    const kind = payload?.type;
    if (kind !== 'click' && kind !== 'move') return false;
    const [width, height] = win.getContentSize();
    const x = Math.round(clamp01(payload.nx) * (width - 1));
    const y = Math.round(clamp01(payload.ny) * (height - 1));
    win.webContents.sendInputEvent({ type: 'mouseMove', x, y, button: 'left' });
    if (kind === 'move') return true;
    win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    return true;
  }

  /** 她现在在不在屋里。 */
  function isInside() {
    return inside;
  }

  return { enter, leave, toggle, input, isInside };
}
