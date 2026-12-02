// 从形象目录里的 avatar.png（绿幕全身像）生成头像与全身像。
//
//   node scripts/model/make-assets.mjs --model=miya_v2
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, encodePng } from '../lib/png.js';
import { downsample } from '../icons/gen-icon.mjs';
import { keyOutGreen } from './gen-avatar.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const MODEL_DIR = join(ROOT, 'assets', 'models', arg('model', 'miya_new'));

/** 头在源图里的位置（比例）。 */
const HEAD_X = 0.372;
const HEAD_Y = 0.031;
const HEAD_SIZE = 0.257;
const HEAD_OUT = 256;

/** 全身像的宽度。 */
const FULL_WIDTH = 420;

function cropSquare({ width, height, data }, x0, y0, size) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const sy = y0 + y;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < size; x += 1) {
      const sx = x0 + x;
      if (sx < 0 || sx >= width) continue;
      const s = (sy * width + sx) * 4;
      const d = (y * size + x) * 4;
      out[d] = data[s];
      out[d + 1] = data[s + 1];
      out[d + 2] = data[s + 2];
      out[d + 3] = data[s + 3];
    }
  }
  return { width: size, height: size, data: out };
}

function trim({ width, height, data }, margin = 4) {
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
  x0 = Math.max(0, x0 - margin);
  y0 = Math.max(0, y0 - margin);
  x1 = Math.min(width - 1, x1 + margin);
  y1 = Math.min(height - 1, y1 + margin);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const s = ((y0 + y) * width + (x0 + x)) * 4;
      const d = (y * w + x) * 4;
      out[d] = data[s];
      out[d + 1] = data[s + 1];
      out[d + 2] = data[s + 2];
      out[d + 3] = data[s + 3];
    }
  }
  return { width: w, height: h, data: out };
}

function scaleToWidth({ width, height, data }, target) {
  const w = Math.max(1, target);
  const h = Math.max(1, Math.round((target * height) / width));
  const out = Buffer.alloc(w * h * 4);
  for (let oy = 0; oy < h; oy += 1) {
    const y0 = Math.floor((oy * height) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * height) / h));
    for (let ox = 0; ox < w; ox += 1) {
      const x0 = Math.floor((ox * width) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * width) / w));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = (y * width + x) * 4;
          const alpha = data[i + 3] / 255;
          r += data[i] * alpha;
          g += data[i + 1] * alpha;
          b += data[i + 2] * alpha;
          a += alpha;
          n += 1;
        }
      }
      const o = (oy * w + ox) * 4;
      out[o] = a > 0 ? Math.round(r / a) : 0;
      out[o + 1] = a > 0 ? Math.round(g / a) : 0;
      out[o + 2] = a > 0 ? Math.round(b / a) : 0;
      out[o + 3] = Math.round((a / n) * 255);
    }
  }
  return { width: w, height: h, data: out };
}

const source = decodePng(await readFile(join(MODEL_DIR, 'avatar.png')));

const size = Math.round(source.width * HEAD_SIZE);
const x0 = Math.round(source.width * HEAD_X);
const y0 = Math.round(source.height * HEAD_Y);
const head = keyOutGreen(cropSquare(source, x0, y0, size));
const headPng = encodePng(HEAD_OUT, HEAD_OUT, downsample(head, HEAD_OUT));
await writeFile(join(MODEL_DIR, 'avatar-head.png'), headPng);
console.log(`avatar-head.png ${HEAD_OUT}x${HEAD_OUT} ${headPng.length} 字节`);

const full = scaleToWidth(trim(keyOutGreen(source)), FULL_WIDTH);
const fullPng = encodePng(full.width, full.height, full.data);
await writeFile(join(MODEL_DIR, 'avatar-full.png'), fullPng);
console.log(`avatar-full.png ${full.width}x${full.height} ${fullPng.length} 字节`);
