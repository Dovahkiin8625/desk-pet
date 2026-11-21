/**
 * 插件自己的存盘。
 *
 * 插件经常要存一点自己的东西：播放列表、剪辑工程、上次选的设备……
 * 之前每个插件都自己写一遍「原子写 + 坏值规整 + 存哪儿」，
 * 抄三四遍就会漂移（有的忘了原子写，有的存进了插件目录——
 * 插件目录在安装目录下，多半没有写权限）。
 *
 * 这一层给插件一个统一的地方：
 *
 * - 落在 `userData/plugin-data/<插件 id>.json`（**不在插件目录里**）；
 * - 写盘是**原子**的（先写 .tmp 再 rename），被强杀也不会留下 0 字节文件；
 * - 读坏了当空对象，不该因此起不来。
 *
 * 插件拿到的形状是 `ctx.store`：
 *
 * ```js
 * const list = await ctx.store.get('playlists', []);
 * await ctx.store.set('playlists', list);
 * ```
 */

import { join } from 'node:path';
import { readJson, writeJson } from '../store.js';

/** 存盘目录名（userData 下的一个子目录）。 */
export const PLUGIN_DATA_DIR = 'plugin-data';

/**
 * 造一个插件的存盘。
 *
 * @param {string} userDataDir 宿主的 userData 目录
 * @param {string} pluginId 插件 id（也当文件名）
 */
export function createPluginStore(userDataDir, pluginId) {
  const dir = join(userDataDir, PLUGIN_DATA_DIR);
  const file = `${pluginId}.json`;
  /** 内存里的那一份：读写都走它，落盘在它后面。 */
  let cache = null;

  /** 读一份（读不到或读坏了都是空对象）。 */
  async function load() {
    if (cache) return cache;
    const raw = await readJson(dir, file, {}, `插件「${pluginId}」的数据`);
    cache = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return cache;
  }

  /** 把内存里的那一份原子写盘。 */
  async function flush() {
    await writeJson(dir, file, cache || {});
  }

  return {
    /** 落盘的位置（只读，给「打开所在文件夹」这类用）。 */
    path: join(dir, file),

    /** 读一个键；没有就用 fallback。 */
    async get(key, fallback = null) {
      const data = await load();
      const value = data[String(key)];
      return value === undefined ? fallback : value;
    },

    /** 写一个键并落盘。 */
    async set(key, value) {
      const data = await load();
      data[String(key)] = value;
      await flush();
      return value;
    },

    /** 删一个键并落盘。 */
    async remove(key) {
      const data = await load();
      delete data[String(key)];
      await flush();
    },

    /** 整份读出来。 */
    async all() {
      return { ...(await load()) };
    },

    /** 整份覆盖并落盘。 */
    async replace(value) {
      cache = value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
      await flush();
      return { ...cache };
    },
  };
}
