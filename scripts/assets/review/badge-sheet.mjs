// 把 54 枚徽章拼成一张联络表，方便一眼审图。
//
//   node scripts/avatar/badge-sheet.mjs            # 输出 test-results/badge-sheet.png
//
// 只是审图工具，不参与运行时。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from '../lib/png.js';
import { downsample } from '../icons/gen-icon.mjs';
import { ACHIEVEMENTS } from '../../../src/shared/growth.js';

/** 每个格子的边长。 */
const CELL = 150;
/** 每行的格子数。 */
const COLS = 6;

async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const OUT = join(ROOT, 'test-results', 'badge-sheet.png');

  const cells = [];
  for (const a of ACHIEVEMENTS) {
    try {
      const buf = await readFile(join(ROOT, 'assets', 'badges', `${a.id}.png`));
      cells.push(downsample(decodePng(buf), CELL));
    } catch {
      cells.push(null);
    }
  }

  const rows = Math.ceil(cells.length / COLS);
  const width = COLS * CELL;
  const height = rows * CELL;
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 24;
    out[i + 1] = 24;
    out[i + 2] = 28;
    out[i + 3] = 255;
  }

  cells.forEach((cell, idx) => {
    if (!cell) return;
    const ox = (idx % COLS) * CELL;
    const oy = Math.floor(idx / COLS) * CELL;
    for (let y = 0; y < CELL; y += 1) {
      for (let x = 0; x < CELL; x += 1) {
        const s = (y * CELL + x) * 4;
        const alpha = cell[s + 3] / 255;
        if (alpha <= 0) continue;
        const d = ((oy + y) * width + ox + x) * 4;
        out[d] = Math.round(cell[s] * alpha + out[d] * (1 - alpha));
        out[d + 1] = Math.round(cell[s + 1] * alpha + out[d + 1] * (1 - alpha));
        out[d + 2] = Math.round(cell[s + 2] * alpha + out[d + 2] * (1 - alpha));
      }
    }
  });

  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, encodePng(width, height, out));
  console.log(`联络表 → ${OUT}（${cells.filter(Boolean).length}/${cells.length} 张在）`);
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
