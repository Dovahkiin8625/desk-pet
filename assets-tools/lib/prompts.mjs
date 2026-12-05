// 提示词库。
//
// 提示词是源码，进版本库（scripts/assets/models/prompts.json）；
// 每次保存都留一份版本快照到 .assets/models/miya/versions/prompts/。
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { PROMPTS, VERSIONS_DIR } from './paths.mjs';
import { bilingual } from '../../scripts/assets/models/lib/lang.mjs';
import { listSnapshots, readJson, snapshot, writeJson } from './store.mjs';

const SNAP_DIR = `${VERSIONS_DIR}/prompts`;

/** 读提示词库。 */
export async function readPrompts() {
  const spec = await readJson(PROMPTS, null);
  if (!spec) throw new Error('读不到提示词库');
  spec.actions = spec.actions || {};
  return spec;
}

/** 写提示词库（先留一份版本快照）。 */
export async function writePrompts(spec) {
  const version = await snapshot(SNAP_DIR, spec);
  await writeJson(PROMPTS, spec);
  return version;
}

/** 一条动作的提示词。 */
export function getAction(spec, id) {
  return spec.actions[id] || null;
}

/** 改一条动作的提示词。 */
export function setAction(spec, id, action, sound) {
  const row = spec.actions[id] || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
  if (action !== undefined) row.action = bilingual(action);
  if (sound !== undefined) row.sound = bilingual(sound);
  spec.actions[id] = row;
  return row;
}

/** 动作库里没有的 id（清单里有、提示词库里没有的）。 */
export function missingActions(spec, clips) {
  return (clips || []).filter((c) => !spec.actions[c.id]).map((c) => c.id);
}

/** 提示词库的版本快照（新→旧）。 */
export async function listPromptVersions() {
  const list = await listSnapshots(SNAP_DIR);
  return list.map((v) => ({ id: v.id, at: v.at }));
}

/** 某一版提示词库。 */
export async function readPromptVersion(id) {
  if (!/^[\w-]+$/.test(id)) return null;
  return readJson(join(SNAP_DIR, `${id}.json`), null);
}

/** 删掉某一版提示词库快照。 */
export async function deletePromptVersion(id) {
  if (!/^[\w-]+$/.test(id)) throw new Error('版本号不对');
  await rm(join(SNAP_DIR, `${id}.json`), { force: true });
}
