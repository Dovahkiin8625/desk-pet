// 动作类目。
//
// 类目是**模型级**的：动作清单只有一份模板，所有服装共用同一套，
// 所以在这里改一个动作的类目，所有服装一起跟着变。
//
// 素材按类目分文件夹（`webm/<序号>. <类目>/`），类目变了文件也跟着搬。
import { rename, mkdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { SYSTEM_ACTION_CATEGORY, VIDEO_FOLDER_CATEGORIES } from '../../src/shared/video.js';

/** 内置类目在前的顺序表。 */
const BUILTIN = new Map(VIDEO_FOLDER_CATEGORIES.map((c, i) => [c, i]));

/**
 * 类目表：内置的按固定顺序，自定义的按清单里声明的顺序接在后面。
 *
 * 每项：{ name, order, folder, builtin, count }
 */
export function listCategories(clips, declared = []) {
  const counts = new Map();
  for (const clip of clips || []) {
    const c = clip?.category || '';
    counts.set(c, (counts.get(c) || 0) + 1);
  }
  const customs = [];
  for (const name of declared) {
    if (!name || BUILTIN.has(name) || name === SYSTEM_ACTION_CATEGORY) continue;
    if (!customs.includes(name)) customs.push(name);
  }
  // 清单里用了但没声明的类目也算数：接在最后。
  for (const name of counts.keys()) {
    if (!name || BUILTIN.has(name) || name === SYSTEM_ACTION_CATEGORY) continue;
    if (!customs.includes(name)) customs.push(name);
  }

  const list = [];
  for (const [name, index] of BUILTIN) {
    list.push({
      name,
      order: index + 1,
      folder: `${index + 1}. ${name}`,
      builtin: true,
      count: counts.get(name) || 0,
    });
  }
  customs.forEach((name, i) => {
    const order = VIDEO_FOLDER_CATEGORIES.length + i + 1;
    list.push({
      name,
      order,
      folder: `${order}. ${name}`,
      builtin: false,
      count: counts.get(name) || 0,
    });
  });
  if (counts.has(SYSTEM_ACTION_CATEGORY)) {
    list.push({
      name: SYSTEM_ACTION_CATEGORY,
      order: 0,
      folder: SYSTEM_ACTION_CATEGORY,
      builtin: true,
      count: counts.get(SYSTEM_ACTION_CATEGORY),
    });
  }
  return list.sort((a, b) => a.order - b.order);
}

/** 类目名 → 素材文件夹名。 */
export function folderOf(category, clips, declared = []) {
  const hit = listCategories(clips, declared).find((c) => c.name === category);
  return hit ? hit.folder : category;
}

/**
 * 改一个动作的类目。
 *
 * 只改清单不够：素材是按类目分文件夹的，类目变了文件要搬到新文件夹，
 * 所有服装一起搬。
 */
export async function moveClipToCategory(clip, category, clips, declared, outfitDirs, miyaDir) {
  const oldFolder = folderOf(clip.category, clips, declared);
  const newFolder = folderOf(category, clips, declared);
  const fileName = basename(clip.file);
  const next = `webm/${newFolder}/${fileName}`;
  if (next === clip.file) return next;
  for (const dir of outfitDirs) {
    const from = join(miyaDir, dir, 'webm', oldFolder, fileName);
    const to = join(miyaDir, dir, 'webm', newFolder, fileName);
    await mkdir(dirname(to), { recursive: true });
    await rename(from, to).catch(() => {});
  }
  return next;
}
