/**
 * 小窝的壁纸。
 *
 * 一百张 4K 横幅，用户在「藏品 → 壁纸」里自己挑一张。
 * 纯函数，不引 electron，可单测。
 */

import wallpapersManifest from '../../assets/wallpapers/manifest.json' with { type: 'json' };

/** 壁纸清单：id、名字、原图与缩略图。 */
export const WALLPAPERS = Object.freeze(
  (Array.isArray(wallpapersManifest?.items) ? wallpapersManifest.items : [])
    .filter((it) => it && typeof it.id === 'string' && it.id)
    .map((it) => ({
      id: it.id,
      label: String(it.label || it.id),
      image: String(it.image || ''),
      thumb: String(it.thumb || it.image || ''),
    })),
);

/**
 * 按 id 找那张壁纸。
 *
 * 没选过（id 是空串）或 id 不认识，都给第一张。
 */
export function wallpaperById(id) {
  const found = WALLPAPERS.find((w) => w.id === id);
  return found || WALLPAPERS[0] || null;
}
