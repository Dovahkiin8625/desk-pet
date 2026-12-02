// 从 assets/models/miya/avatar.png（绿幕源图）生成全身像 avatar-full.png。
//
// avatar.png 是 1088×1920 的绿幕渲染图，直接显示会是一整块绿色背景。
// 这里抠掉绿幕、裁到内容、缩到合适大小，落成透明底的 PNG。
//
//   node scripts/avatar/gen-portrait.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from '../lib/png.js';
import { keyOutGreen } from './gen-avatar.mjs';

/** 落盘的宽度。 */
const OUT_WIDTH = 420;

/** 抠完绿幕后裁到内容（留一点余量）。 */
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

/** 等比缩到指定宽度（盒式滤波，alpha 参与加权）。 */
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

export async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const MODEL_DIR = join(ROOT, 'assets', 'models', 'miya');
  const source = decodePng(await readFile(join(MODEL_DIR, 'avatar.png')));
  const cut = trim(keyOutGreen(source));
  const scaled = scaleToWidth(cut, OUT_WIDTH);
  const png = encodePng(scaled.width, scaled.height, scaled.data);
  await writeFile(join(MODEL_DIR, 'avatar-full.png'), png);
  console.log(
    `已生成 assets/models/miya/avatar-full.png (${scaled.width}x${scaled.height}, ${png.length} 字节)`,
  );
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
