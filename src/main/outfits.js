// 服装：形象目录下的 outfit 子目录。
//
// 模型目录多了一层「服装」：
//
//   assets/models/miya/avatar.json      模型级清单（outfits 表与 clip 模板在这）
//   assets/models/miya/default/…         一套服装的素材（mp4 / preview / webm）
//   assets/models/miya/miya_new/…        另一套
//
// 动作清单只有一份，所有服装共用；换上服装 = 换一套同名素材上屏。
//
// 服装包（mod）：装在程序目录下的额外服装，结构与上面一套一样，
// 外加一份 outfit.json 说明自己是谁。装上去就出现在同一个服装列表里。
//
//   <程序目录>/outfits/<形象 id>/<服装 id>/outfit.json
import { access, readFile, readdir } from 'node:fs/promises';
import { join, resolve, relative, isAbsolute, sep } from 'node:path';

/** 内置模型的 URL 前缀。 */
export const BUNDLED_MODELS_URL_PREFIX = '/assets/models';
/** 用户导入模型的 URL 前缀。 */
export const USER_MODELS_URL_PREFIX = '/__models__';
/** 服装包（mod）的 URL 前缀。 */
export const MOD_OUTFITS_URL_PREFIX = '/__outfits__';

/** 注册表条目在磁盘上的根目录。 */
export function modelRootOnDisk(base, { rootDir, userDataDir }) {
  if (base === USER_MODELS_URL_PREFIX) return join(userDataDir, 'models');
  return join(rootDir, 'assets', 'models');
}

/** 文件在不在。 */
async function fileExists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** 目录在不在。 */
async function dirExists(dir) {
  try {
    await access(dir);
    return true;
  } catch {
    return false;
  }
}

/** 相对路径不许跑出根目录。 */
function inside(root, rel) {
  if (typeof rel !== 'string' || rel === '') return '';
  if (isAbsolute(rel) || rel.includes('\0')) return '';
  const full = resolve(root, rel);
  const rel2 = relative(root, full);
  if (rel2.startsWith('..') || rel2.split(/[\\/]/).includes('..')) return '';
  return full;
}

/**
 * 读模型级清单里的服装表。
 *
 * 清单读不到就没有服装——不是错误：导入的形象本来就没有服装这一层。
 * 清单里列了但素材目录不在（没随程序一起装、可能是服装包）的不算数。
 */
export async function readOutfits(entry, ctx) {
  if (!entry || typeof entry.id !== 'string') return [];
  const root = modelRootOnDisk(entry.base, ctx);
  const rel = entry.manifest || `${entry.id}/avatar.json`;
  const file = inside(root, rel);
  if (!file) return [];
  let json = null;
  try {
    json = JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return [];
  }
  const list = Array.isArray(json?.outfits) ? json.outfits : [];
  const mods = await readModOutfits(entry, ctx);
  const modIds = new Set(mods.map((m) => m.id));
  const out = [];
  for (const o of list) {
    const outfit = normalizeOutfit(o);
    if (!outfit) continue;
    // 装了的服装包盖过内置的那套：它是用户特意装上来的。
    if (modIds.has(outfit.id)) continue;
    if (!(await dirExists(join(root, entry.id, outfit.dir)))) continue;
    out.push({ ...outfit, source: 'bundled' });
  }
  out.push(...mods);
  return out;
}

/** 服装条目规整成统一形状。 */
function normalizeOutfit(o) {
  if (!o || typeof o.id !== 'string' || o.id.trim() === '') return null;
  return {
    id: o.id.trim(),
    name: typeof o.name === 'string' && o.name ? o.name : o.id.trim(),
    dir: typeof o.dir === 'string' ? o.dir : '',
    avatar: typeof o.avatar === 'string' ? o.avatar : '',
    portrait: typeof o.portrait === 'string' ? o.portrait : '',
    thumb: typeof o.thumb === 'string' ? o.thumb : '',
    unlockLevel: Math.max(1, Math.floor(Number(o.unlockLevel)) || 1),
  };
}

/**
 * 读装在程序目录下的服装包。
 *
 * 目录：<程序目录>/outfits/<形象 id>/<服装 id>/outfit.json
 */
async function readModOutfits(entry, ctx) {
  const modRoot = ctx?.modRoot;
  if (!modRoot) return [];
  const dir = join(modRoot, entry.id);
  let names = [];
  try {
    names = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const item of names) {
    if (!item.isDirectory()) continue;
    const modDir = join(dir, item.name);
    let json = null;
    try {
      json = JSON.parse(await readFile(join(modDir, 'outfit.json'), 'utf8'));
    } catch {
      continue;
    }
    const outfit = normalizeOutfit({ ...json, id: json?.id || item.name });
    if (!outfit) continue;
    out.push({ ...outfit, source: 'mod' });
  }
  return out;
}

/**
 * 读一套服装的动作清单。
 *
 * 动作是**模板**：模型级清单里只有一份 `clips[]`，所有服装共用同一套。
 * 这里按这套服装目录里实际存在的文件过滤——没生成出来的动作不算有。
 */
export async function readOutfitClips(entry, outfit, ctx) {
  if (!outfit || !entry?.id) return [];
  const root = modelRootOnDisk(entry.base, ctx);
  const file = inside(root, entry.manifest || `${entry.id}/avatar.json`);
  if (!file) return [];
  let json = null;
  try {
    json = JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return [];
  }
  const list = Array.isArray(json?.clips) ? json.clips : [];
  const outfitDir = outfitDirOf(entry, outfit, ctx);
  const out = [];
  for (const c of list) {
    if (!c || typeof c.id !== 'string' || typeof c.file !== 'string' || !c.file) continue;
    const rel = c.file.replace(/\\/g, '/');
    if (!(await fileExists(join(outfitDir, rel)))) continue;
    out.push({
      id: c.id.trim(),
      label: typeof c.label === 'string' && c.label ? c.label : c.id.trim(),
      category: typeof c.category === 'string' ? c.category : '',
      file: rel,
    });
  }
  return out;
}

/** 这套服装的素材目录在哪儿。 */
function outfitDirOf(entry, outfit, ctx) {
  if (outfit.source === 'mod') {
    return join(ctx?.modRoot || '', entry.id, outfit.id);
  }
  return join(modelRootOnDisk(entry.base, ctx), entry.id, outfit.dir || '');
}

/** 服装目录里的图（头像、全身像）的 URL。 */
export function outfitAssetUrl(entry, outfit, field) {
  const rel = typeof outfit?.[field] === 'string' ? outfit[field].trim() : '';
  if (!rel) return '';
  if (outfit.source === 'mod') {
    return `${MOD_OUTFITS_URL_PREFIX}/${entry.id}/${outfit.id}/${rel}`;
  }
  const base = typeof entry?.base === 'string' && entry.base ? entry.base : BUNDLED_MODELS_URL_PREFIX;
  const insideModel = rel.startsWith(`${entry.id}/`) ? rel.slice(entry.id.length + 1) : rel;
  return `${base}/${entry.id}/${insideModel}`;
}
