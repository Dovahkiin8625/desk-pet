/**
 * 快捷键录制的按键捕获。
 *
 * 单独成文件是为了能单测：这段接线在浏览器里按不出来
 * （Playwright 的合成按键不经过 webContents 的 before-input-event），
 * 而它是「全局快捷键」这个功能**唯一**的按键入口——
 * 没有测试的话，录制坏了没有任何东西会响。
 *
 * 这个文件**不得 import Electron**：本仓库的单元测试用 `node --test` 跑，
 * 没有 Electron 环境。
 */

/** input.key → 这个修饰键在 input 里的字段名。 */
const MODIFIER_FIELDS = Object.freeze({
  Control: 'control',
  Alt: 'alt',
  Shift: 'shift',
  Meta: 'meta',
  Super: 'meta',
});

/**
 * 造一个 before-input-event 的处理器。
 *
 * @param {object} controller 系统控制器（只需要 isRecording 与 handleInput）
 * @returns {(event: object, input: object) => void}
 */
export function makeHotkeyCapture(controller) {
  // 修饰键自己记一份：Windows 把 Alt+Space 这类组合当系统键处理，
  // 那次按键的修饰键标记会丢，keyDown 甚至收不到——
  // 只看 input 里的标记，Alt+Space 就会被录成 Space。
  const held = new Set();
  // 最近一次 keyDown 的非修饰键：它的 keyUp 不再处理（那时已经录过了）。
  let recorded = '';

  /** 把记住的修饰键补进这次按键。 */
  const merge = (input) => {
    if (!held.size) return input;
    const merged = { ...input };
    for (const field of held) merged[field] = true;
    return merged;
  };

  return (event, input) => {
    // 没在录制时**不**拦按键：设置窗口里别的输入框还要正常打字。
    if (!controller?.isRecording?.()) {
      // 顺手把上一轮录制留下的状态清掉：不然那一轮按住不放的修饰键
      // 会漏到下一轮里。
      held.clear();
      recorded = '';
      return;
    }
    // 拦掉这次按键：不然它会漏进页面的输入框
    // （规格 §4.3②）。
    event.preventDefault();
    const type = input?.type;
    const key = input?.key;
    if (type === 'keyUp') {
      const field = MODIFIER_FIELDS[key];
      if (field) {
        held.delete(field);
        return;
      }
      if (key === recorded) {
        recorded = '';
        return;
      }
      // keyDown 被 Windows 吃掉的那种组合，只能靠 keyUp 认出来。
      controller.handleInput(merge(input));
      held.clear();
      return;
    }
    if (type !== 'keyDown') return;
    const field = MODIFIER_FIELDS[key];
    if (field) {
      held.add(field);
      return;
    }
    recorded = key;
    controller.handleInput(merge(input));
    held.clear();
  };
}
