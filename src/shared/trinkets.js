/**
 * 小玩意：Miya 在家里翻出来的小东西。
 *
 * 每一件都是一个收集项：图片在 `assets/backpack/trinkets/<id>.png`，
 * 阶段是解锁它需要的好感阶段（0 是「陌生」，越往后越难遇见）。
 *
 * 配置在 assets/backpack/manifest.json。纯数据，不引 electron，可单测。
 */

import manifest from '../../assets/backpack/manifest.json' with { type: 'json' };

/** 三十二件小玩意。 */
export const TRINKETS = Object.freeze(
  (Array.isArray(manifest?.trinkets) ? manifest.trinkets : [])
    .filter((t) => t && typeof t.id === 'string' && t.id)
    .map((t) => ({
      id: t.id,
      label: String(t.label || t.id),
      stage: Number(t.stage) || 0,
      place: String(t.place || ''),
      word: String(t.word || ''),
      image: String(t.image || ''),
    })),
);

/** 按 id 找一件小玩意。 */
export function trinketById(id) {
  return TRINKETS.find((t) => t.id === id) || null;
}
