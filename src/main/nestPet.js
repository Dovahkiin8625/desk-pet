/**
 * Miya 在小窝里进出。
 *
 * 屋里的她是场景里的一个角色：three.js 那边把她贴在地板上，
 * 会被家具挡住、脚下有影子、点地板她会走过去。
 *
 * 进屋 = 藏起桌面那只 Miya，让屋里那只出来；
 * 出屋 = 反过来。桌面那只还是原来那只，位置一点没动。
 */

export function createNestPetController({
  getPetWindow,
  /** 她进屋/出屋了，通知界面。 */
  onChanged,
} = {}) {
  let inside = false;
  /** 桌面那只本来是显着的吗：是我们藏的，出屋时得请回来。 */
  let hiddenByUs = false;

  function petWindow() {
    const win = getPetWindow?.();
    return win && !win.isDestroyed() ? win : null;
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
    onChanged?.(true);
    return true;
  }

  /** 她回桌面了。 */
  function leave() {
    if (!inside) return false;
    const win = petWindow();
    inside = false;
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

  /** 她现在在不在屋里。 */
  function isInside() {
    return inside;
  }

  /** 场景换成视频了：视频里已经有一只 Miya，她就不该再出现。 */
  function setSceneMode(mode) {
    if (mode === 'video') leave();
  }

  return { enter, leave, toggle, isInside, setSceneMode };
}
