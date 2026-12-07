// 模型级清单：动作模板。
//
// 清单 `assets/models/miya/avatar.json` 里只有动作模板（`clips[]`），
// 服装表不在清单里：每个服装目录自带一份配置（`outfit.json`），
// 工具把它们拼成 `model.outfits` 给界面用。
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { listOutfitDirs, normalizeOutfit, OUTFIT_CONFIG } from '../../src/shared/outfits.js';
import { folderOf, moveClipToCategory } from './categories.mjs';
import { MANIFEST, MIYA_DIR } from './paths.mjs';
import { readJson, writeJson } from './store.mjs';

/** 读模型级清单。 */
export async function readModel() {
  const model = await readJson(MANIFEST, null);
  if (!model) throw new Error('读不到模型级清单');
  model.outfits = await listOutfitDirs(MIYA_DIR);
  model.clips = Array.isArray(model.clips) ? model.clips : [];
  model.categories = Array.isArray(model.categories) ? model.categories : [];
  return model;
}

/** 写模型级清单。服装表不在清单里，写的时候把它摘掉。 */
export async function writeModel(model) {
  const { outfits, ...rest } = model;
  await writeJson(MANIFEST, rest);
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

/** 服装 id 合法吗（要能当目录名）。 */
export function validOutfitId(id) {
  return typeof id === 'string' && /^[a-z0-9_]+$/.test(id);
}

/** 这个 id 能拿来新建服装吗（格式合法，清单里还没有）。 */
export function checkNewOutfitId(model, id) {
  if (!validOutfitId(id)) throw new Error('服装 id 只能用小写字母、数字、下划线');
  if (findOutfit(model, id)) throw new Error(`已经有 id 为 ${id} 的服装了`);
  return id;
}

/**
 * 登记或更新一套服装。
 *
 * 配置写在它自己的目录里：`assets/models/miya/<服装id>/outfit.json`。
 */
export async function upsertOutfit(outfit) {
  const row = normalizeOutfit(outfit, { id: outfit.id, dir: outfit.dir || outfit.id });
  const dir = join(MIYA_DIR, row.dir);
  await mkdir(dir, { recursive: true });
  const { dir: _dir, ...config } = row;
  await writeJson(join(dir, OUTFIT_CONFIG), config);
  return row;
}

/** 删一套服装的配置（素材目录由调用方处理）。 */
export async function removeOutfit(id) {
  await rm(join(MIYA_DIR, id, OUTFIT_CONFIG), { force: true });
}

/** 找一条动作。 */
export function findClip(model, id) {
  return model.clips.find((c) => c.id === id) || null;
}

/** 改一条动作的元信息（label / loop / sound / semantic / 种子）。 */
export function updateClip(model, id, patch) {
  const clip = findClip(model, id);
  if (!clip) return null;
  if (typeof patch.label === 'string') clip.label = patch.label;
  if (typeof patch.loop === 'boolean') clip.loop = patch.loop;
  if (typeof patch.sound === 'boolean') clip.sound = patch.sound;
  if (typeof patch.semantic === 'string') clip.semantic = patch.semantic;
  if (patch.seed === null) clip.seed = null;
  else if (Number.isFinite(Number(patch.seed))) clip.seed = Math.floor(Number(patch.seed));
  if (patch.seedMode === 'manual' || patch.seedMode === 'random') clip.seedMode = patch.seedMode;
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
  const label = String(name || '').trim();
  if (!label) throw new Error('类目名不能为空');
  if (/[\\/:*?"<>|]/.test(label)) throw new Error('类目名里不能有 / \\ : * ? " < > |');
  if (model.categories.includes(label)) throw new Error(`已经有 ${label} 这个类目了`);
  model.categories.push(label);
  return label;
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

/** 动作 id 合法吗（要能当文件名）。 */
export function validClipId(id) {
  return typeof id === 'string' && /^[a-z0-9_-]+$/.test(id);
}

/** 加一条动作。 */
export function addClip(model, clip) {
  if (!validClipId(clip.id)) throw new Error('动作 id 只能用小写字母、数字、下划线、连字符');
  if (findClip(model, clip.id)) throw new Error(`已经有 id 为 ${clip.id} 的动作了`);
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
