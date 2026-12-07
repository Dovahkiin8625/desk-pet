// 种子：每条候选、每个动作各有一份。
//
// 默认值取自上一次生成的记录：那条记录里的种子就是这条候选（或这个动作）上次用的种子。
// 没有记录就按 id 哈希一个，同一条永远落在同一个种子上。
import { listRecords } from '../../scripts/assets/models/lib/records.mjs';
import { idSeed, randomSeed } from '../../scripts/assets/models/lib/seed.mjs';
import { CANDIDATE_DIR, CLIP_RAW_DIR } from './paths.mjs';

/** 候选的种子：配置里的、最后一次记录的、再退回按 id 哈希。 */
export async function resolveCandidateSeed(candidate) {
  if (Number.isFinite(candidate.seed)) return Math.floor(candidate.seed);
  const records = await listRecords(`${CANDIDATE_DIR}/${candidate.id}`, '.png');
  const last = records.find((r) => Number.isFinite(r.meta?.seed));
  if (last) return Math.floor(last.meta.seed);
  return idSeed(candidate.id);
}

/** 候选这次出图用什么种子：随机模式每次都换一个。 */
export async function candidateSeed(candidate) {
  if (candidate.seedMode === 'random') return randomSeed();
  return resolveCandidateSeed(candidate);
}

/** 动作的种子：配置里的、最后一次记录的、再退回按 id 哈希。 */
export async function resolveClipSeed(outfitId, clip) {
  if (Number.isFinite(clip.seed)) return Math.floor(clip.seed);
  const records = await listRecords(`${CLIP_RAW_DIR}/${outfitId}/${clip.id}`, '.mp4');
  const last = records.find((r) => Number.isFinite(r.meta?.seed));
  if (last) return Math.floor(last.meta.seed);
  return idSeed(clip.id);
}

/** 动作这次出片用什么种子：随机模式每次都换一个。 */
export async function clipSeed(outfitId, clip, seed = null) {
  if (clip.seedMode === 'random') return randomSeed();
  if (Number.isFinite(seed)) return Math.floor(seed);
  return resolveClipSeed(outfitId, clip);
}
