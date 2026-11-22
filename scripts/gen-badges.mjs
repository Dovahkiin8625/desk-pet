// 用 ComfyUI 的 z-image 工作流生成 24 枚成长徽章。
//
// 产物是 assets/badges/<id>.png（256×256、透明底），进仓库。
// 运行时只读这些图片，不连 ComfyUI——生成是离线的一次性动作。
//
//   node scripts/gen-badges.mjs                    # 生成缺的（已存在则跳过）
//   node scripts/gen-badges.mjs --force            # 全部重生成
//   node scripts/gen-badges.mjs --only meet,day7   # 只生成这几枚
//   node scripts/gen-badges.mjs --host 127.0.0.1:8188 --seed 42
//
// 24 枚用的是同一个 seed（默认 42）：风格靠它保持一致。
// 以后要微调某一枚，就用 --only 指定它、另给一个 --seed。
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from './png.js';
import { downsample } from './gen-icon.mjs';
import { keyOutGreen } from './gen-avatar.mjs';
import { BADGE_PROMPTS } from './badge-prompts.mjs';
import { ACHIEVEMENTS } from '../src/shared/growth.js';

/** 生成时的画布边长。 */
const GEN_SIZE = 1024;
/** 落盘的边长。 */
const OUT_SIZE = 256;
/** 提交后等一张图的最长秒数。 */
const TIMEOUT_MS = 300000;

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  return process.argv[i + 1] || fallback;
}

/** 完整提示词：统一风格前缀 + 主体词。 */
export function buildPrompt(id) {
  const subject = BADGE_PROMPTS[id];
  if (!subject) throw new Error(`没有 id 为 ${id} 的提示词`);
  return (
    `A round achievement medal badge, ${subject}, ` +
    'polished gold metal outer rim with a thin engraved inner ring, ' +
    `ivory-white enamel center, subtle raised gold emblem of ${subject}, ` +
    'flat vector illustration, clean minimal design, centered, front view, ' +
    'solid pure green (#00FF00) chroma key background, ' +
    'no text, no letters, no numbers, no watermark'
  );
}

/** z-image turbo 的工作流（官方 image_z_image_turbo 模板的 API 形式）。 */
function workflow(prompt, seed) {
  return {
    '30': {
      class_type: 'CLIPLoader',
      inputs: { clip_name: 'qwen_3_4b.safetensors', type: 'lumina2' },
    },
    '29': { class_type: 'VAELoader', inputs: { vae_name: 'ae.safetensors' } },
    '28': {
      class_type: 'UNETLoader',
      inputs: { unet_name: 'z_image_turbo_bf16.safetensors', weight_dtype: 'default' },
    },
    '27': { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['30', 0] } },
    '33': { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['27', 0] } },
    '13': {
      class_type: 'EmptySD3LatentImage',
      inputs: { width: GEN_SIZE, height: GEN_SIZE, batch_size: 1 },
    },
    '11': { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['28', 0], shift: 3 } },
    '3': {
      class_type: 'KSampler',
      inputs: {
        model: ['11', 0],
        seed,
        steps: 8,
        cfg: 1,
        sampler_name: 'res_multistep',
        scheduler: 'simple',
        positive: ['27', 0],
        negative: ['33', 0],
        latent_image: ['13', 0],
        denoise: 1,
      },
    },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['29', 0] } },
    '9': { class_type: 'SaveImage', inputs: { filename_prefix: 'badge', images: ['8', 0] } },
  };
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} 返回 ${res.status}：${(await res.text()).slice(0, 500)}`);
  return res.json();
}

/** 提交一张图，等它跑完，取回 PNG 的 buffer。 */
async function generateOne(host, prompt, seed) {
  const submitted = await postJson(`http://${host}/prompt`, {
    prompt: workflow(prompt, seed),
    client_id: 'badge-gen',
  });
  const id = submitted?.prompt_id;
  if (!id) throw new Error(`提交失败：${JSON.stringify(submitted)}`);

  const deadline = Date.now() + TIMEOUT_MS;
  let image = null;
  while (Date.now() < deadline) {
    const res = await fetch(`http://${host}/history/${id}`);
    if (res.ok) {
      const history = await res.json();
      const entry = history?.[id];
      const images = entry?.outputs?.['9']?.images;
      if (Array.isArray(images) && images.length) {
        image = images[0];
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!image) throw new Error('等超时，没拿到图');

  const query = new URLSearchParams({
    filename: image.filename,
    subfolder: image.subfolder || '',
    type: image.type || 'output',
  });
  const imgRes = await fetch(`http://${host}/view?${query}`);
  if (!imgRes.ok) throw new Error(`取图返回 ${imgRes.status}`);
  return Buffer.from(await imgRes.arrayBuffer());
}

export async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const OUT_DIR = join(ROOT, 'assets', 'badges');
  const host = argValue('--host', '127.0.0.1:8188');
  const seed = Number(argValue('--seed', '42'));
  const force = process.argv.includes('--force');
  const only = argValue('--only', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const ids = ACHIEVEMENTS.map((a) => a.id);
  const missing = ids.filter((id) => !BADGE_PROMPTS[id]);
  if (missing.length) {
    console.error(`提示词表缺这些 id：${missing.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const unknown = only.filter((id) => !ids.includes(id));
  if (unknown.length) {
    console.error(`--only 里有不存在的成就 id：${unknown.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const targets = only.length ? ids.filter((id) => only.includes(id)) : ids;

  await mkdir(OUT_DIR, { recursive: true });

  let done = 0;
  let skipped = 0;
  for (const id of targets) {
    const file = join(OUT_DIR, `${id}.png`);
    if (!force) {
      try {
        await access(file);
        console.log(`跳过 ${id}（已存在）`);
        skipped += 1;
        continue;
      } catch {
        /* 没有就生成 */
      }
    }
    try {
      const buf = await generateOne(host, buildPrompt(id), seed);
      const png = encodePng(OUT_SIZE, OUT_SIZE, downsample(keyOutGreen(decodePng(buf)), OUT_SIZE));
      await writeFile(file, png);
      console.log(`生成 ${id}（${png.length} 字节）`);
      done += 1;
    } catch (err) {
      console.error(`第 ${id} 枚生成失败：${err?.message || err}`);
      process.exitCode = 1;
    }
  }
  console.log(`生成 ${done} 枚，跳过 ${skipped} 枚 → ${OUT_DIR}`);
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
