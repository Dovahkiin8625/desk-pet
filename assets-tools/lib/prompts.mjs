// 提示词库。
//
// 提示词是源码，进版本库（scripts/assets/models/prompts.json）；
// 每条动作每存一次都留一份版本快照到 .assets/models/miya/versions/prompts/<动作id>/。
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { PROMPTS, VERSIONS_DIR } from './paths.mjs';
import { bilingual } from '../../scripts/assets/models/lib/lang.mjs';
import { readJson, versionId, writeJson } from './store.mjs';

/** 某个动作的版本目录。 */
const VERS_DIR = (id) => `${VERSIONS_DIR}/prompts/${id}`;

/** 读提示词库。 */
export async function readPrompts() {
  const spec = await readJson(PROMPTS, null);
  if (!spec) throw new Error('读不到提示词库');
  spec.actions = spec.actions || {};
  return spec;
}

/** 写提示词库。 */
export async function writePrompts(spec) {
  await writeJson(PROMPTS, spec);
  return spec;
}

/** 一条动作的提示词。 */
export function getAction(spec, id) {
  return spec.actions[id] || null;
}

/** 改一条动作的提示词。 */
export function setAction(spec, id, action, sound) {
  const row = spec.actions[id] || { version: 1, action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
  const before = JSON.stringify([row.action, row.sound]);
  if (action !== undefined) row.action = bilingual(action);
  if (sound !== undefined) row.sound = bilingual(sound);
  // 提示词改了，这一条的版本号跟着走：版本是给每个动作各记一份的。
  if (JSON.stringify([row.action, row.sound]) !== before) row.version = (row.version || 1) + 1;
  spec.actions[id] = row;
  return row;
}

/** 通用模板改了，所有动作的版本号都跟着走。 */
export function bumpAllActions(spec) {
  for (const row of Object.values(spec.actions || {})) {
    row.version = (row.version || 1) + 1;
  }
}

/** 动作库里没有的 id（清单里有、提示词库里没有的）。 */
export function missingActions(spec, clips) {
  return (clips || []).filter((c) => !spec.actions[c.id]).map((c) => c.id);
}

/** 存一版动作提示词：只存这一条动作自己的提示词。 */
export async function saveActionVersion(id, row) {
  const dir = VERS_DIR(id);
  await mkdir(dir, { recursive: true });
  const vid = versionId();
  await writeJson(join(dir, `${vid}.json`), {
    at: new Date().toISOString(),
    action: {
      version: row.version || 1,
      action: row.action || { zh: '', en: '' },
      sound: row.sound || { zh: '', en: '' },
    },
  });
  return { id: vid };
}

/** 列一个动作的提示词版本（新→旧）。 */
export async function listActionVersions(id) {
  const dir = VERS_DIR(id);
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names.filter((n) => n.endsWith('.json')).sort().reverse()) {
    const data = await readJson(join(dir, name), null);
    if (!data) continue;
    out.push({ id: name.replace(/\.json$/, ''), at: data.at || '', data });
  }
  return out;
}

/** 某一版动作提示词。 */
export async function readActionVersion(id, versionId) {
  if (!/^[\w-]+$/.test(versionId)) return null;
  return readJson(join(VERS_DIR(id), `${versionId}.json`), null);
}

/** 删掉某一版动作提示词。 */
export async function deleteActionVersion(id, versionId) {
  if (!/^[\w-]+$/.test(versionId)) throw new Error('版本号不对');
  await rm(join(VERS_DIR(id), `${versionId}.json`), { force: true });
}
