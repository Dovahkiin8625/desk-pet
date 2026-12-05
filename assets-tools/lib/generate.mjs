// 出图与出片：都走本机 ComfyUI 的官方工作流模板。
//
// 候选图 = 拿底图换装（qwen image 2.1 改图）
// 动作原片 = 拿服装的绿幕全身像当首帧（minimax H3 图生视频）
//
// 产物都落在 .assets/models/myi/ 下：原始产物只留本机，应用之后才进 assets/。
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchBinary, runTemplateEnvelope, uploadImage } from '../../scripts/assets/lib/comfy-runner.mjs';
import {
  buildPrompt,
  candidatePrompt,
  characterLine,
  editedStill,
  giftPrompt,
  lockCameraToFirstFrame,
} from '../../scripts/assets/models/lib/pipeline.mjs';
import { pick } from '../../scripts/assets/models/lib/lang.mjs';
import { GIFT_CLIP_ID } from '../../src/shared/gifts.js';
import { CANDIDATE_DIR, CLIP_RAW_DIR, MIYA_DIR, ROOT } from './paths.mjs';
import { writeRecord } from '../../scripts/assets/models/lib/records.mjs';
import { versionId } from './store.mjs';

const HOST = process.env.COMFY_HOST || '127.0.0.1';
const PORT = Number(process.env.COMFY_PORT || 8188);
/** 采样步数：一张改图在 1088×1920 上要跑几分钟，步数直接决定出图时长。 */
const STEPS = Number(process.env.STEPS || 25);

/**
 * 出一张候选服装图。
 *
 * 底图是候选自己指定的那套服装的绿幕全身像（candidate.source 是一个服装 id）：
 * 底图决定人物的年龄感，成熟线与清纯线用的不是同一张。
 */
export async function generateCandidate(spec, candidate, negatives, lang = 'en') {
  const source = join(MIYA_DIR, candidate.source, 'avatar.png');
  const negative =
    pick(negatives[candidate.source], lang) ||
    'blurry, deformed hands, extra fingers, cropped, text, watermark, different character';
  const prompt = candidatePrompt(spec, candidate, lang);
  const seed = 1000 + seedOf(candidate.id);
  const still = await uploadImage(source, HOST, PORT, `miya_cand_${candidate.id}.png`);
  const env = await runTemplateEnvelope(
    'image_qwen_image_2_1_image_edit',
    {
      '470.image': still,
      '475.image': still,
      '459.prompt': prompt,
      '459.negative_prompt': negative,
      '459.switch_1': 'false',
      '459.steps': String(STEPS),
      '459.seed': String(seed),
    },
    { host: HOST, port: PORT, timeout: 3600 },
  );
  const outputs = env?.data?.outputs || [];
  if (!outputs.length) throw new Error('改图没有产物');
  const url = typeof outputs[0] === 'string' ? outputs[0] : outputs[0].url;
  const dir = join(CANDIDATE_DIR, candidate.id);
  await mkdir(dir, { recursive: true });
  const id = versionId();
  const dest = join(dir, `${id}.png`);
  await writeFile(dest, await fetchBinary(url));
  await writeRecord(dir, id, {
    kind: 'candidate',
    candidateId: candidate.id,
    source: candidate.source,
    prompt,
    negative,
    seed,
    params: { template: 'image_qwen_image_2_1_image_edit', steps: STEPS },
    createdAt: new Date().toISOString(),
  });
  return dest;
}

/** 候选 id → 稳定的 seed：同一个款式每次出图都是同一个 seed。 */
function seedOf(id) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 100000;
  return h;
}

/**
 * 这套服装下这个动作的完整提示词。
 *
 * 角色那一行跟着这套服装走（穿什么就是什么），其余是全局的。
 */
export function clipPrompt(spec, outfit, clip, action, lang = 'en') {
  const character = characterLine(pick(outfit.clothes, lang), clip.id.startsWith('travel-'), spec, lang);
  return { character, prompt: buildPrompt(spec, action, character, lang) };
}

/**
 * 出一条动作原片（绿幕 mp4）。
 *
 * 首帧是这套服装的绿幕全身像；镜头全程不动，动作写在这张图上怎么发展。
 * prompt 给了就用给的（界面上改过的整段提示词），不给就按动作拼。
 */
export async function generateClipRaw(
  spec,
  outfit,
  clip,
  action,
  clipIndex = 0,
  seedOffset = 0,
  edited = '',
  lang = 'en',
) {
  const still = await uploadImage(
    join(MIYA_DIR, outfit.dir || outfit.id, 'avatar.png'),
    HOST,
    PORT,
    `miya_${outfit.id}.png`,
  );
  const clothes = pick(outfit.clothes, lang);
  const character = characterLine(clothes, clip.id.startsWith('travel-'), spec, lang);
  const giftEdit = {
    ...spec.giftEdit,
    prompt: giftPrompt(spec, clothes, lang),
    negative: pick(spec.giftEdit.negative, lang),
  };
  const travelEdit = { ...spec.travelEdit, prompt: pick(spec.travelEdit.prompt, lang) };
  const firstFrame =
    clip.id === GIFT_CLIP_ID
      ? await editedStill(giftEdit, still, HOST, PORT, join(ROOT, 'tmp', 'gen'))
      : clip.id.startsWith('travel-') && clothes
        ? await editedStill(travelEdit, still, HOST, PORT, join(ROOT, 'tmp', 'gen'))
        : still;

  const prompt = edited || buildPrompt(spec, action, character, lang);
  const seed = 100000 + clipIndex * 7919 + seedOffset;
  const env = await runTemplateEnvelope(
    'video_minimax_h3_i2v',
    {
      '114.image': firstFrame,
      '105.prompt': prompt,
      '105.noise_seed': String(seed),
      '115.aspect_ratio': spec.video.aspectRatio,
      '115.megapixels': spec.video.megapixels,
    },
    { host: HOST, port: PORT, timeout: 3600, mutate: lockCameraToFirstFrame },
  );
  const outputs = env?.data?.outputs || [];
  if (!outputs.length) throw new Error('没有产物');
  const url = typeof outputs[0] === 'string' ? outputs[0] : outputs[0].url;
  const dir = join(CLIP_RAW_DIR, outfit.id, clip.id);
  await mkdir(dir, { recursive: true });
  const id = versionId();
  const dest = join(dir, `${id}.mp4`);
  await writeFile(dest, await fetchBinary(url));
  await writeRecord(dir, id, {
    kind: 'clip',
    outfitId: outfit.id,
    clipId: clip.id,
    prompt,
    action: action.action,
    sound: action.sound,
    seed,
    params: {
      template: 'video_minimax_h3_i2v',
      aspectRatio: spec.video.aspectRatio,
      megapixels: spec.video.megapixels,
      frames: spec.video.frames,
      fps: spec.video.fps,
    },
    createdAt: new Date().toISOString(),
  });
  return dest;
}

/** 原片在磁盘上的路径。 */
export function rawPath(outfitId, clipId, name) {
  return join(CLIP_RAW_DIR, outfitId, clipId, name);
}
