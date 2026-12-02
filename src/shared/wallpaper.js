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

/** 用户上传的壁纸：id、名字、原图。 */
export function customWallpaperItem(item) {
  const image = String(item?.image || item?.url || '');
  return {
    id: String(item?.id || ''),
    label: String(item?.label || item?.id || ''),
    image,
    thumb: String(item?.thumb || image),
    custom: true,
  };
}

/**
 * 当前该用哪张壁纸。
 *
 * 上传的那张优先——用户自己传的，总比清单里的更该被选中；
 * 没传过（或传的那张已被删掉）才回落到清单里选中的那张。
 */
export function resolveWallpaper(id, customs = []) {
  const key = String(id || '').trim();
  const custom = customs.find((w) => w?.id === key);
  if (custom) return customWallpaperItem(custom);
  return wallpaperById(key);
}
