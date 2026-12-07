// 把候选服装图拼成一张联络表，方便一眼挑款式。
//
//   node scripts/assets/review/outfit-sheet.mjs
//
// 产物：tmp/outfit-candidates/sheet.png（按候选顺序排列，行优先）。
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, encodePng } from '../lib/png.js';
import { candidatesFile } from '../models/lib/layout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DIR = join(ROOT, 'tmp', 'outfit-candidates');

const COLS = 5;
const CELL_W = 300;

/** 等比缩放到指定宽度。 */
function scale({ width, height, data }, target) {
  const w = target;
  const h = Math.round((target * height) / width);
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

const spec = JSON.parse(await readFile(await candidatesFile(), 'utf8'));
const cells = [];
for (const candidate of spec.candidates) {
  try {
    const buf = await readFile(join(DIR, `${candidate.id}.png`));
    cells.push(scale(decodePng(buf), CELL_W));
  } catch {
    cells.push(null);
  }
}

const rows = Math.ceil(cells.length / COLS);
const cellH = Math.max(...cells.filter(Boolean).map((c) => c.height));
const width = COLS * CELL_W;
const height = rows * cellH;
const out = Buffer.alloc(width * height * 4);
for (let i = 0; i < out.length; i += 4) {
  out[i] = 24;
  out[i + 1] = 26;
  out[i + 2] = 30;
  out[i + 3] = 255;
}

cells.forEach((cell, i) => {
  if (!cell) return;
  const ox = (i % COLS) * CELL_W;
  const oy = Math.floor(i / COLS) * cellH;
  for (let y = 0; y < cell.height; y += 1) {
    for (let x = 0; x < cell.width; x += 1) {
      const s = (y * cell.width + x) * 4;
      const d = ((oy + y) * width + ox + x) * 4;
      out[d] = cell.data[s];
      out[d + 1] = cell.data[s + 1];
      out[d + 2] = cell.data[s + 2];
      out[d + 3] = 255;
    }
  }
});

const file = join(DIR, 'sheet.png');
await writeFile(file, encodePng(width, height, out));
console.log(`联络表 → ${file}（${cells.filter(Boolean).length}/${cells.length} 张在）`);
