/**
 * 插件的全局快捷键。
 *
 * Electron 的 `globalShortcut` 是**全局**的：同一个键注册两次会失败，
 * 而且插件被关掉之后没人注销它，快捷键就永远留在那儿。
 *
 * 这一层替插件管这两件事：
 *
 * 1. **归属**：每个键记着是哪个插件注册的。插件被关掉时，
 *    它的键一起注销——插件不该在消失之后还占着 Ctrl+Shift+R。
 * 2. **换键**：重新注册同一组键时，先把旧的注销再注册新的
 *    （「先注销再注册」是唯一稳妥的换法）。
 *
 * 插件拿到的是 `ctx.hotkey`：`register(entries)` / `clear()` / `current()`。
 */

import { createRequire } from 'node:module';

/**
 * 这里用 require 而不是 `import { globalShortcut } from 'electron'`：
 * 具名导入**只在 Electron 里成立**（普通 Node 里 electron 只是个启动器路径），
 * 而这个模块的单元测试跑在普通 Node 里。
 */
const requireElectron = createRequire(import.meta.url);
function electronShortcuts() {
  return requireElectron('electron').globalShortcut;
}

/**
 * @param {object} [options]
 * @param {object} [options.electron] 换掉 electron 模块（单元测试用）。
 */
export function createHotkeyManager({ electron = null } = {}) {
  /**
   * electron 的 globalShortcut：**用到时才去拿**。
   *
   * 宿主在普通 Node 里也会被 import（单元测试），
   * 那儿 require('electron') 拿到的只是一个路径字符串，没有 globalShortcut。
   * 那时注册一律当作失败，不该把整个宿主带崩。
   */
  let api = electron;
  function shortcuts() {
    if (api) return api;
    try {
      api = electronShortcuts();
    } catch {
      api = null;
    }
    return api;
  }
  /** owner → Map<accel, callback>。 */
  const byOwner = new Map();
  /** accel → owner（Electron 的键是全局的，得知道归谁）。 */
  const ownerOf = new Map();

  /** 某个插件现在注册着哪些键。 */
  function accelsOf(owner) {
    return [...(byOwner.get(owner)?.keys() || [])];
  }

  /**
   * 注销一个插件的全部快捷键。
   *
   * 插件被关掉、卸载、或者自己想换键时都走这里。
   */
  function clear(owner) {
    const map = byOwner.get(owner);
    if (!map) return;
    const sc = shortcuts();
    for (const accel of map.keys()) {
      try {
        sc?.unregister(accel);
      } catch {
        /* 已经没了就算了 */
      }
      ownerOf.delete(accel);
    }
    byOwner.delete(owner);
  }

  /**
   * 注册一组快捷键。
   *
   * @param {string} owner 插件 id
   * @param {Array<{accel: string, onTrigger: () => void}>} entries
   * @returns {{ok: boolean, failed: string[]}} 有没有注册成功的
   */
  function register(owner, entries) {
    // 先把旧的全部注销：Electron 的键是全局的，
    // 不先注销就注册，同一个键会注册失败。
    clear(owner);
    const map = new Map();
    byOwner.set(owner, map);
    const failed = [];
    const sc = shortcuts();
    for (const entry of entries || []) {
      const accel = String(entry?.accel || '').trim();
      if (!accel) continue;
      try {
        const ok = sc ? sc.register(accel, entry.onTrigger) : false;
        if (ok) {
          map.set(accel, entry.onTrigger);
          ownerOf.set(accel, owner);
        } else {
          failed.push(accel);
        }
      } catch (err) {
        console.warn(`[desk-pet] 插件「${owner}」的快捷键注册不了：`, err?.message);
        failed.push(accel);
      }
    }
    return { ok: failed.length === 0, failed };
  }

  return {
    register,
    clear,
    /** 某个插件现在占着哪些键。 */
    current: (owner) => accelsOf(owner),
    /** 这个键现在归谁（没有就 null）。 */
    ownerOf: (accel) => ownerOf.get(String(accel || '')) || null,
    /** 全部注销（退出时用）。 */
    clearAll() {
      for (const owner of [...byOwner.keys()]) clear(owner);
    },
  };
}
