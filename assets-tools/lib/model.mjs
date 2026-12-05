// 模型级清单：服装表与动作模板。
//
// 只有一份 `assets/models/miya/avatar.json`：
//   outfits[] 服装（配置 + 素材在哪）
//   clips[]   动作模板（所有服装共用同一套）
import { bilingual } from '../../scripts/assets/models/lib/lang.mjs';
import { folderOf, moveClipToCategory } from './categories.mjs';
import { MANIFEST, MIYA_DIR } from './paths.mjs';
import { readJson, writeJson } from './store.mjs';

/** 读模型级清单。 */
export async function readModel() {
  const model = await readJson(MANIFEST, null);
  if (!model) throw new Error('读不到模型级清单');
  model.outfits = Array.isArray(model.outfits) ? model.outfits : [];
  model.clips = Array.isArray(model.clips) ? model.clips : [];
  model.categories = Array.isArray(model.categories) ? model.categories : [];
  return model;
}

/** 写模型级清单。 */
export async function writeModel(model) {
  await writeJson(MANIFEST, model);
  return model;
}

/** 服装目录名列表（素材搬动时要用）。 */
export function outfitDirs(model) {
  return model.outfits.map((o) => o.dir || o.id).filter(Boolean);
}

/** 找一套服装。 */
export function findOutfit(model, id) {
  return model.outfits.find((o) => o.id === id) || null;
}

/**
 * 登记或更新一套服装。
 *
 * 服装只有配置：名字、风格、穿什么、解锁等级，以及素材在哪。
 */
export function upsertOutfit(model, outfit) {
  const row = {
    id: outfit.id,
    name: outfit.name || outfit.id,
    dir: outfit.dir || outfit.id,
    avatar: outfit.avatar || `${outfit.dir || outfit.id}/avatar-head.png`,
    portrait: outfit.portrait || `${outfit.dir || outfit.id}/avatar-full.png`,
    unlockLevel: Number(outfit.unlockLevel) || 1,
    style: outfit.style || '',
    clothes: bilingual(outfit.clothes),
  };
  if (outfit.thumb) row.thumb = outfit.thumb;
  const index = model.outfits.findIndex((o) => o.id === row.id);
  if (index >= 0) model.outfits[index] = { ...model.outfits[index], ...row };
  else model.outfits.push(row);
  return row;
}

/** 删一套服装（连它目录里的配置一起不管，素材由调用方处理）。 */
export function removeOutfit(model, id) {
  model.outfits = model.outfits.filter((o) => o.id !== id);
}

/** 找一条动作。 */
export function findClip(model, id) {
  return model.clips.find((c) => c.id === id) || null;
}

/** 改一条动作的元信息（label / loop / sound / semantic）。 */
export function updateClip(model, id, patch) {
  const clip = findClip(model, id);
  if (!clip) return null;
  if (typeof patch.label === 'string') clip.label = patch.label;
  if (typeof patch.loop === 'boolean') clip.loop = patch.loop;
  if (typeof patch.sound === 'boolean') clip.sound = patch.sound;
  if (typeof patch.semantic === 'string') clip.semantic = patch.semantic;
  return clip;
}

/**
 * 改一条动作的类目。
 *
 * 动作是模板：改一处，所有服装一起跟着变，素材也跟着搬到新类目的文件夹。
 */
export async function setClipCategory(model, id, category) {
  const clip = findClip(model, id);
  if (!clip) return null;
  clip.category = category;
  clip.file = await moveClipToCategory(
    clip,
    category,
    model.clips,
    model.categories,
    outfitDirs(model),
    MIYA_DIR,
  );
  return clip;
}

/** 新增一个类目（空类目也要留着，得有个地方声明）。 */
export function addCategory(model, name) {
  if (!name || model.categories.includes(name)) return null;
  model.categories.push(name);
  return name;
}

/**
 * 删一个类目。
 *
 * 这个类目下的动作一起删掉——动作是模板，删一处所有服装都少这些动作。
 */
export function removeCategory(model, name) {
  model.categories = model.categories.filter((c) => c !== name);
  const removed = model.clips.filter((c) => c.category === name);
  model.clips = model.clips.filter((c) => c.category !== name);
  return removed;
}

/** 删一条动作（模板里删掉，所有服装一起少这个动作）。 */
export function removeClip(model, id) {
  model.clips = model.clips.filter((c) => c.id !== id);
}

/** 加一条动作。 */
export function addClip(model, clip) {
  const category = clip.category || '';
  model.clips.push({
    id: clip.id,
    file: clip.file || `webm/${folderOf(category, model.clips, model.categories)}/${clip.id}.webm`,
    label: clip.label || clip.id,
    category,
    loop: clip.loop === true,
    sound: clip.sound === true,
    ...(clip.semantic ? { semantic: clip.semantic } : {}),
  });
  return model.clips[model.clips.length - 1];
}
