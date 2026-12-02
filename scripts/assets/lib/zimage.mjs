// ComfyUI 的 z-image 工作流：提交一张图、等它跑完、取回 PNG。
//
// 生成是离线的一次性动作：脚本跑完，产物进仓库，运行时只读图片。
import { decodePng, encodePng } from './png.js';
import { downsample } from '../icons/gen-icon.mjs';
import { keyOutGreen } from '../models/gen-avatar.mjs';

/** 生成时的画布边长。 */
export const GEN_SIZE = 1024;
/** 提交后等一张图的最长秒数。 */
const TIMEOUT_MS = 300000;

/** z-image turbo 的工作流（官方 image_z_image_turbo 模板的 API 形式）。 */
export function workflow(prompt, seed, width = GEN_SIZE, height = GEN_SIZE) {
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
      inputs: { width, height, batch_size: 1 },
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
export async function generateOne(host, prompt, seed, width = GEN_SIZE, height = GEN_SIZE) {
  const submitted = await postJson(`http://${host}/prompt`, {
    prompt: workflow(prompt, seed, width, height),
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

/**
 * 裁掉透明边，把主体居中到正方形。
 *
 * z-image 出图的留白不固定：有的占满画布，有的只占一半。
 * 图标要塞进 16px 的小格子里，留白多留的等于把图案缩小。
 */
export function trimToSquare({ width, height, data }, margin = 4) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 8) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { width, height, data };
  // 已经贴满画布了：裁了只会掉边，不动。
  if (x0 === 0 && y0 === 0 && x1 === width - 1 && y1 === height - 1) {
    return { width, height, data };
  }

  const maxSide = Math.min(width, height);
  const side = Math.min(maxSide, Math.max(x1 - x0 + 1, y1 - y0 + 1) + margin * 2);
  const cx = Math.round((x0 + x1) / 2);
  const cy = Math.round((y0 + y1) / 2);
  const sx = Math.max(0, Math.min(width - side, cx - Math.floor(side / 2)));
  const sy = Math.max(0, Math.min(height - side, cy - Math.floor(side / 2)));
  const size = side;

  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const srcY = Math.min(height - 1, sy + y);
    for (let x = 0; x < size; x += 1) {
      const srcX = Math.min(width - 1, sx + x);
      const s = (srcY * width + srcX) * 4;
      const d = (y * size + x) * 4;
      out[d] = data[s];
      out[d + 1] = data[s + 1];
      out[d + 2] = data[s + 2];
      out[d + 3] = data[s + 3];
    }
  }
  return { width: size, height: size, data: out };
}

/** 生成一张图，抠掉绿幕、裁到内容，落盘成边长 `size` 的透明 PNG。 */
export function toTransparentPng(buffer, size) {
  return encodePng(size, size, downsample(trimToSquare(keyOutGreen(decodePng(buffer))), size));
}
