// 服装：形象目录下的 outfit 子目录。
//
// 模型目录多了一层「服装」：
//
//   assets/models/miya/avatar.json      模型级清单（clip 模板在这）
//   assets/models/miya/default/outfit.json   一套服装自己的配置
//   assets/models/miya/default/webm/…        这套服装的素材
//
// 服装表不在清单里了：每个服装目录自带一份配置，装衣服就是装目录。
//
// 动作清单只有一份，所有服装共用；换上服装 = 换一套同名素材上屏。
//
// 服装包（mod）：装在程序目录下的额外服装，结构与上面一套一样。
// 装上去就出现在同一个服装列表里。
//
//   <程序目录>/outfits/<形象 id>/<服装 id>/
import { access, readFile } from 'node:fs/promises';
import { join, resolve, relative, isAbsolute, sep } from 'node:path';
import { listOutfitDirs } from '../shared/outfits.js';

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
 * 读这个形象的服装。
 *
 * 服装表不在模型级清单里了：模型目录下的每个服装子目录就是一套服装，
 * 配置（outfit.json）在目录里。装了的服装包盖过内置的那一套。
 *
 * 一个动作都还没有的目录不算一套服装：换上去也没有片子可播，
 * 摆进换装列表反而让人点了个空。
 */
export async function readOutfits(entry, ctx) {
  if (!entry || typeof entry.id !== 'string') return [];
  const root = modelRootOnDisk(entry.base, ctx);
  const bundled = await listOutfitDirs(join(root, entry.id));
  const mods = ctx?.modRoot ? await listOutfitDirs(join(ctx.modRoot, entry.id)) : [];
  const modIds = new Set(mods.map((m) => m.id));
  const out = bundled
    .filter((o) => !modIds.has(o.id))
    .map((o) => ({ ...o, source: 'bundled' }));
  out.push(...mods.map((o) => ({ ...o, source: 'mod' })));
  const templates = await clipTemplates(entry, ctx);
  const playable = [];
  for (const o of out) {
    if (await hasAnyClip(templates, outfitDirOf(entry, o, ctx))) playable.push(o);
  }
  return playable;
}

/**
 * 读一套服装的动作清单。
 *
 * 动作是**模板**：模型级清单里只有一份 `clips[]`，所有服装共用同一套。
 * 这里按这套服装目录里实际存在的文件过滤——没生成出来的动作不算有。
 */
export async function readOutfitClips(entry, outfit, ctx) {
  if (!outfit || !entry?.id) return [];
  const templates = await clipTemplates(entry, ctx);
  const outfitDir = outfitDirOf(entry, outfit, ctx);
  const out = [];
  for (const c of templates) {
    if (!(await fileExists(join(outfitDir, c.file)))) continue;
    out.push(c);
  }
  return out;
}

/** 模型级清单里的动作模板。 */
async function clipTemplates(entry, ctx) {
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
  const out = [];
  for (const c of list) {
    if (!c || typeof c.id !== 'string' || typeof c.file !== 'string' || !c.file) continue;
    out.push({
      id: c.id.trim(),
      label: typeof c.label === 'string' && c.label ? c.label : c.id.trim(),
      file: c.file.replace(/\\/g, '/'),
      // 语义（摸头 / 点身体 / 被拎起）跟着模板走，小岛和桌面用同一份。
      semantic: typeof c.semantic === 'string' ? c.semantic : '',
    });
  }
  return out;
}

/** 这套服装目录里有没有动作片。找到一个就够，不必全查。 */
async function hasAnyClip(templates, outfitDir) {
  for (const c of templates) {
    if (await fileExists(join(outfitDir, c.file))) return true;
  }
  return false;
}

/** 这套服装的素材目录在哪儿。 */
function outfitDirOf(entry, outfit, ctx) {
  const dir = outfit.dir || outfit.id;
  if (outfit.source === 'mod') {
    return join(ctx?.modRoot || '', entry.id, dir);
  }
  return join(modelRootOnDisk(entry.base, ctx), entry.id, dir);
}

/** 服装目录里的图（头像、全身像）的 URL。 */
export function outfitAssetUrl(entry, outfit, field) {
  const rel = typeof outfit?.[field] === 'string' ? outfit[field].trim() : '';
  if (!rel) return '';
  const dir = outfit.dir || outfit.id;
  if (outfit.source === 'mod') {
    return `${MOD_OUTFITS_URL_PREFIX}/${entry.id}/${dir}/${rel}`;
  }
  const base = typeof entry?.base === 'string' && entry.base ? entry.base : BUNDLED_MODELS_URL_PREFIX;
  return `${base}/${entry.id}/${dir}/${rel}`;
}

export function hasIslandGait(entry, outfit, ctx) {
  return fileExists(join(outfitDirOf(entry, outfit, ctx), 'island.gait'));
}
