// 服装：模型目录下的每个服装子目录自带一份配置（outfit.json）。
//
//   assets/models/miya/default/outfit.json    一套服装的配置
//   assets/models/miya/default/webm/…          这套服装的素材
//
// 服装目录里没有 outfit.json 也能算一套：按约定补齐缺省项。
// 配置与素材放在一处，加衣服就是加一个目录，不用再改模型级清单。
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** 服装配置文件名。 */
export const OUTFIT_CONFIG = 'outfit.json';

/** 服装目录里这些图的约定文件名。 */
export const DEFAULT_ASSETS = {
  avatar: 'avatar-head.png',
  portrait: 'avatar-full.png',
  thumb: 'outfit-thumb.png',
};

/** 基础那一套服装的 id：没穿衣服时穿它。 */
export const BASE_OUTFIT_ID = 'default';

/**
 * 配置里的缺省值补齐。
 *
 * 路径都是相对服装目录的：'avatar-head.png' 就是这个目录里的那张图。
 */
export function normalizeOutfit(raw, { id, dir }) {
  const cfg = raw && typeof raw === 'object' ? raw : {};
  const clothes = cfg.clothes && typeof cfg.clothes === 'object' ? cfg.clothes : {};
  return {
    id: typeof cfg.id === 'string' && cfg.id ? cfg.id : id,
    name: typeof cfg.name === 'string' && cfg.name ? cfg.name : id,
    dir: dir || id,
    ...(Object.hasOwn(cfg, 'runtime3d') ? { runtime3d: cfg.runtime3d } : {}),
    style: typeof cfg.style === 'string' ? cfg.style : '',
    unlockLevel: Math.max(1, Math.floor(Number(cfg.unlockLevel)) || 1),
    // 「设为默认」的那一套：默认服装只有一套，标记写在它自己的配置里。
    isDefault: cfg.isDefault === true,
    clothes: {
      zh: typeof clothes.zh === 'string' ? clothes.zh : '',
      en: typeof clothes.en === 'string' ? clothes.en : '',
    },
    avatar: typeof cfg.avatar === 'string' && cfg.avatar ? cfg.avatar : DEFAULT_ASSETS.avatar,
    portrait: typeof cfg.portrait === 'string' && cfg.portrait ? cfg.portrait : DEFAULT_ASSETS.portrait,
    thumb: typeof cfg.thumb === 'string' && cfg.thumb ? cfg.thumb : DEFAULT_ASSETS.thumb,
  };
}

/**
 * 读一个服装目录。
 *
 * 有配置就按配置来，没有就用约定值——两种都算一套服装。
 * 目录里既没有配置也没有约定的头像，就不是一套服装。
 */
export async function readOutfitDir(dir, id) {
  let raw = null;
  try {
    raw = JSON.parse(await readFile(join(dir, OUTFIT_CONFIG), 'utf8'));
  } catch {
    raw = null;
  }
  if (!raw) {
    try {
      await readFile(join(dir, DEFAULT_ASSETS.avatar));
    } catch {
      return null;
    }
  }
  return normalizeOutfit(raw, { id, dir: id });
}

/**
 * 列一个模型目录下的服装。
 *
 * 只看子目录，文件（avatar.json 之类）不算。
 *
 * 顺序：被「设为默认」的那一套在最前，其次是基础那一套（default），
 * 其余按解锁等级、id 排——「没穿衣服时穿哪套」看的就是第一个。
 */
export async function listOutfitDirs(modelDir) {
  let items = [];
  try {
    items = await readdir(modelDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const item of items) {
    if (!item.isDirectory()) continue;
    const outfit = await readOutfitDir(join(modelDir, item.name), item.name);
    if (outfit) out.push(outfit);
  }
  return out.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (a.id === BASE_OUTFIT_ID) return -1;
    if (b.id === BASE_OUTFIT_ID) return 1;
    if (a.unlockLevel !== b.unlockLevel) return a.unlockLevel - b.unlockLevel;
    return a.id.localeCompare(b.id);
  });
}
