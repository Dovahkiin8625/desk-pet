// 候选服装：配置只留本机（.assets/models/outfit-candidates.json），
// 生成的图落在 .assets/models/miya/candidates/。
//
// 每条候选的提示词改一次就留一版，落在 .assets/models/miya/versions/candidates/<候选id>/。
import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { CANDIDATES, CANDIDATES_SEED, CANDIDATE_DIR, VERSIONS_DIR } from './paths.mjs';
import { bilingual } from '../../scripts/assets/models/lib/lang.mjs';
import { listRecords } from '../../scripts/assets/models/lib/records.mjs';
import { readJson, versionId, writeJson } from './store.mjs';

/** 某个候选的版本目录。 */
const VERS_DIR = (id) => `${VERSIONS_DIR}/candidates/${id}`;

/** 读候选配置：本机没有就用种子文件起一份。 */
export async function readCandidates() {
  let spec = await readJson(CANDIDATES, null);
  if (!spec) {
    await mkdir(dirname(CANDIDATES), { recursive: true });
    await copyFile(CANDIDATES_SEED, CANDIDATES);
    spec = await readJson(CANDIDATES, null);
  }
  if (!spec) throw new Error('读不到候选配置');
  spec.candidates = Array.isArray(spec.candidates) ? spec.candidates : [];
  return spec;
}

/** 写候选配置。 */
export async function writeCandidates(spec) {
  await writeJson(CANDIDATES, spec);
  return spec;
}

/** 候选 id 合法吗（要能当目录名）。 */
export function validCandidateId(id) {
  return typeof id === 'string' && /^[a-z0-9_]+$/.test(id);
}

/** 加一个候选。 */
export function addCandidate(spec, candidate) {
  if (!validCandidateId(candidate.id)) throw new Error('候选 id 只能用小写字母、数字、下划线');
  if (spec.candidates.some((c) => c.id === candidate.id)) {
    throw new Error(`已经有 id 为 ${candidate.id} 的候选了`);
  }
  spec.candidates.push({
    id: candidate.id,
    name: candidate.name || candidate.id,
    style: candidate.style || '',
    source: candidate.source || 'default',
    clothes: bilingual(candidate.clothes),
    lang: candidate.lang === 'zh' ? 'zh' : 'en',
    seed: Number.isFinite(candidate.seed) ? Math.floor(candidate.seed) : null,
    seedMode: candidate.seedMode === 'random' ? 'random' : 'manual',
  });
  return spec.candidates[spec.candidates.length - 1];
}

/** 改一个候选。 */
export function updateCandidate(spec, id, patch) {
  const row = spec.candidates.find((c) => c.id === id);
  if (!row) return null;
  for (const key of ['name', 'style', 'source']) {
    if (typeof patch[key] === 'string') row[key] = patch[key];
  }
  if (patch.clothes !== undefined) row.clothes = bilingual(patch.clothes);
  if (patch.lang === 'zh' || patch.lang === 'en') row.lang = patch.lang;
  if (patch.seed === null) row.seed = null;
  else if (Number.isFinite(Number(patch.seed))) row.seed = Math.floor(Number(patch.seed));
  if (patch.seedMode === 'manual' || patch.seedMode === 'random') row.seedMode = patch.seedMode;
  return row;
}

/** 删一个候选。 */
export function removeCandidate(spec, id) {
  spec.candidates = spec.candidates.filter((c) => c.id !== id);
}

/** 这个候选生成过的图与当时的提示词（新→旧）。 */
export async function listCandidateRecords(candidateId) {
  return listRecords(`${CANDIDATE_DIR}/${candidateId}`, '.png');
}

/** 存一版候选的提示词：只存这一条当时选的那种语言。 */
export async function saveCandidateVersion(candidate, prompt) {
  const dir = VERS_DIR(candidate.id);
  await mkdir(dir, { recursive: true });
  const id = versionId();
  const file = join(dir, `${id}.json`);
  await writeJson(file, {
    at: new Date().toISOString(),
    candidate: {
      name: candidate.name,
      style: candidate.style,
      source: candidate.source,
      clothes: candidate.clothes,
      lang: candidate.lang || 'en',
    },
    prompt: prompt || '',
  });
  return { id, file };
}

/** 列一个候选的提示词版本（新→旧）。 */
export async function listCandidateVersions(id) {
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

/** 某一版候选提示词。 */
export async function readCandidateVersion(id, versionId) {
  if (!/^[\w-]+$/.test(versionId)) return null;
  return readJson(join(VERS_DIR(id), `${versionId}.json`), null);
}

/** 删掉某一版候选提示词。 */
export async function deleteCandidateVersion(id, versionId) {
  if (!/^[\w-]+$/.test(versionId)) throw new Error('版本号不对');
  await rm(join(VERS_DIR(id), `${versionId}.json`), { force: true });
}
