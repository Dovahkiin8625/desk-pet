// 服装：形象目录下的 outfit 子目录。
//
// 模型目录多了一层「服装」：
//
//   assets/models/miya/avatar.json      模型级清单（outfits 表与 clip 模板在这）
//   assets/models/miya/default/…         一套服装的素材（mp4 / preview / webm）
//   assets/models/miya/miya_new/…        另一套
//
// 动作清单只有一份，所有服装共用；换上服装 = 换一套同名素材上屏。
import { access, readFile } from 'node:fs/promises';
import { join, resolve, relative, isAbsolute, sep } from 'node:path';

/** 内置模型的 URL 前缀。 */
export const BUNDLED_MODELS_URL_PREFIX = '/assets/models';
/** 用户导入模型的 URL 前缀。 */
export const USER_MODELS_URL_PREFIX = '/__models__';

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
  return list
    .filter((o) => o && typeof o.id === 'string' && o.id.trim() !== '')
    .map((o) => ({
      id: o.id.trim(),
      name: typeof o.name === 'string' && o.name ? o.name : o.id.trim(),
      dir: typeof o.dir === 'string' ? o.dir : '',
      avatar: typeof o.avatar === 'string' ? o.avatar : '',
      portrait: typeof o.portrait === 'string' ? o.portrait : '',
      thumb: typeof o.thumb === 'string' ? o.thumb : '',
      unlockLevel: Math.max(1, Math.floor(Number(o.unlockLevel)) || 1),
    }));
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
  const outfitDir = join(root, entry.id, outfit.dir || '');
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

/** 服装目录里的图（头像、全身像）的 URL。 */
export function outfitAssetUrl(entry, outfit, field) {
  const base = typeof entry?.base === 'string' && entry.base ? entry.base : BUNDLED_MODELS_URL_PREFIX;
  const rel = typeof outfit?.[field] === 'string' ? outfit[field].trim() : '';
  if (!rel) return '';
  const insideModel = rel.startsWith(`${entry.id}/`) ? rel.slice(entry.id.length + 1) : rel;
  return `${base}/${entry.id}/${insideModel}`;
}
