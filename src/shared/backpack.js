/**
 * 背包：Miya 的收藏。
 *
 * 几类东西共用一个背包：小玩意、唱片、照片、笔记、木屋装饰。
 * 小玩意靠好感度阶段「翻出来」，另外几类靠等级解锁
 * （唱片与照片由 `backpackUnlocksAtLevel` 每级开出，木屋装饰按自身的
 * `unlockLevel` 解锁）。
 *
 * 配置在 assets/backpack/manifest.json：分类、唱片、照片、小玩意都在那儿。
 * 旅行笔记是运行时产生的，不在这份清单里（见 src/shared/travel.js）。
 * 纯数据与纯函数，不引 electron，可单测。
 */

import manifest from '../../assets/backpack/manifest.json' with { type: 'json' };
import { TRINKETS } from './trinkets.js';

/** 背包的分类页签。 */
export const BACKPACK_CATEGORIES = Object.freeze(
  (Array.isArray(manifest?.categories) ? manifest.categories : [])
    .filter((c) => c && typeof c.id === 'string' && c.id)
    .map((c) => ({ id: c.id, label: String(c.label || c.id) })),
);

/** 一件东西的键：分类 + id。 */
export function backpackKey(category, id) {
  return `${category}:${id}`;
}

/** 唱片。 */
export const RECORDS = Object.freeze(
  (Array.isArray(manifest?.records) ? manifest.records : []).map((r) => ({
    ...r,
    video: manifest?.videos?.record?.video || '',
    reverseVideo: manifest?.videos?.record?.reverse || '',
    poster: manifest?.videos?.record?.poster || '',
  })),
);

/** 二十张照片。 */
export const PHOTOS = Object.freeze(
  (Array.isArray(manifest?.photos) ? manifest.photos : []).map((p) => ({ ...p })),
);

/** 木屋装饰：室内风格。每套有自己的解锁等级。 */
export const DECOR = Object.freeze(
  (Array.isArray(manifest?.decor) ? manifest.decor : []).map((d) => ({ ...d })),
);

/**
 * 背包里的每一件东西。
 *
 * `image` 是缩略图（小玩意就是它自己），`cover` 是唱片的封面图，
 * `media` 是音频，没有就是空串，`video` 是打开时当背景的片子。
 */
export const BACKPACK_ITEMS = Object.freeze([
  ...RECORDS.map((r) => ({
    ...r,
    category: 'record',
    mediaType: 'audio',
    image: r.image || `/assets/backpack/records/${r.id}.webp`,
    cover: r.cover || '',
    media: r.media || `/assets/backpack/records/${r.id}.mp3`,
  })),
  ...PHOTOS.map((p) => ({
    ...p,
    category: 'photo',
    mediaType: '',
    image: p.image || `/assets/backpack/photos/${p.id}.jpg`,
    cover: p.cover || '',
    media: p.media || '',
    video: '',
    reverseVideo: '',
    poster: '',
  })),
  ...TRINKETS.map((t) => ({
    ...t,
    category: 'trinket',
    mediaType: '',
    cover: '',
    media: '',
    video: '',
    reverseVideo: '',
    poster: '',
  })),
  ...DECOR.map((d) => ({
    ...d,
    category: 'decor',
    mediaType: '',
    cover: '',
    media: '',
    video: '',
    reverseVideo: '',
    poster: '',
  })),
]);

/** 某个键的东西。 */
export function backpackItemByKey(key) {
  return BACKPACK_ITEMS.find((it) => backpackKey(it.category, it.id) === key) || null;
}

/** 背包的存档：解锁表、每级解锁时刻、排列顺序与垃圾桶。 */
export function defaultBackpack() {
  return { unlocked: {}, unlockLevels: {}, order: [], trash: [] };
}

/**
 * 把读到的背包存档规整成合法状态：只认得出东西的键。
 *
 * `extraKeys` 是运行时才有的键（服装来自模型，静态清单里没有）。
 */
export function sanitizeBackpack(raw, extraKeys = []) {
  const base = defaultBackpack();
  if (!raw || typeof raw !== 'object') return base;
  const extra = new Set(extraKeys);
  const known = (key) => Boolean(backpackItemByKey(key)) || extra.has(key);
  const unlocked = {};
  const src = raw.unlocked && typeof raw.unlocked === 'object' ? raw.unlocked : {};
  for (const [key, lv] of Object.entries(src)) {
    if (!known(key)) continue;
    unlocked[key] = Math.max(1, Math.floor(Number(lv)) || 1);
  }
  // 每一级是什么时候到的：唱片与照片的「得到日期」靠它。
  const unlockLevels = {};
  const levels = raw.unlockLevels && typeof raw.unlockLevels === 'object' ? raw.unlockLevels : {};
  for (const [lv, at] of Object.entries(levels)) {
    const level = Math.floor(Number(lv));
    const when = Math.floor(Number(at));
    if (!Number.isFinite(level) || level < 1 || !Number.isFinite(when) || when <= 0) continue;
    unlockLevels[level] = when;
  }
  const order = (Array.isArray(raw.order) ? raw.order : []).filter(
    (key) => typeof key === 'string' && known(key),
  );
  // 垃圾桶里可以是运行时才有的东西（旅行的照片与笔记），静态清单里没有这些键。
  const trash = (Array.isArray(raw.trash) ? raw.trash : []).filter(
    (key) => typeof key === 'string' && /^[a-z]+:[^\s]+$/.test(key),
  );
  return {
    unlocked,
    unlockLevels,
    order: [...new Set(order)],
    trash: [...new Set(trash)],
  };
}

/** 这件东西在不在垃圾桶里。 */
export function isTrashed(backpack, key) {
  return (backpack?.trash || []).includes(key);
}

/** 丢进垃圾桶。 */
export function addToTrash(backpack, key) {
  if (!key || isTrashed(backpack, key)) return backpack;
  return { ...backpack, trash: [...(backpack?.trash || []), key] };
}

/** 从垃圾桶里拿回来。 */
export function removeFromTrash(backpack, key) {
  return { ...backpack, trash: (backpack?.trash || []).filter((k) => k !== key) };
}

/** 每一级新开什么：两张唱片、两张照片。 */
export function backpackUnlocksAtLevel(level) {
  const l = Math.max(0, Math.floor(Number(level)) || 0);
  if (l < 2) return [];
  const step = l - 2;
  const keys = [];
  for (const item of RECORDS.slice(step * 2, step * 2 + 2)) {
    keys.push(backpackKey('record', item.id));
  }
  for (const item of PHOTOS.slice(step * 2, step * 2 + 2)) {
    keys.push(backpackKey('photo', item.id));
  }
  return keys;
}

/**
 * 把等级解锁的背包物件算出来。
 *
 * 已经开过的不会重复开：存档里记着每一件是第几级开的。
 *
 * `unlockLevels` 记的是「每一级是什么时候到的」——唱片与照片的
 * 「得到日期」靠它（解锁表里存的是等级，不是时间）。
 */
export function grantBackpackUnlocks(state, level, now = 0) {
  const unlocked = { ...(state?.backpack?.unlocked || {}) };
  const unlockLevels = { ...(state?.backpack?.unlockLevels || {}) };
  const granted = [];
  const maxLevel = Math.max(1, Math.floor(Number(level)) || 1);
  for (let l = 2; l <= maxLevel; l += 1) {
    if (unlockLevels[l] === undefined) unlockLevels[l] = Math.floor(Number(now) || 0);
    for (const key of backpackUnlocksAtLevel(l)) {
      if (unlocked[key]) continue;
      unlocked[key] = l;
      granted.push(key);
    }
  }
  return { unlocked, unlockLevels, granted };
}

/** 整理背包时的顺序：先按分类（食材→食物→唱片→照片→小玩意→笔记→服装→木屋装饰），同类按得到的时间。 */
export function sortBackpackKeys(items, foundAt) {
  const order = { food: 0, dish: 1, record: 2, photo: 3, trinket: 4, note: 5, outfit: 6, decor: 7 };
  const keyOf = (it) => it.key || backpackKey(it.category, it.id);
  return [...items]
    .sort((a, b) => {
      const cat = (order[a.category] ?? 9) - (order[b.category] ?? 9);
      if (cat) return cat;
      const ta = Number(foundAt?.get(keyOf(a))) || 0;
      const tb = Number(foundAt?.get(keyOf(b))) || 0;
      return ta - tb;
    })
    .map(keyOf);
}
