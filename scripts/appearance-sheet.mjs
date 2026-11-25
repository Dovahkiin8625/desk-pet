// 把外观素材拼成一张联络表，方便一眼审图。
//
//   node scripts/appearance-sheet.mjs
//
// 头像、头像框、形象背景各一行。头像与头像框垫在深色底上（它们是透明底的，
// 铺在白底上看不出抠得干不干净）。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from './png.js';
import { downsample } from './gen-icon.mjs';
import {
  APPEARANCE_AVATARS,
  APPEARANCE_BACKGROUNDS,
  APPEARANCE_FRAMES,
} from '../src/shared/growth.js';

/** 每个格子的边长。 */
const CELL = 200;
/** 透明素材垫的底色。 */
const BG = [40, 44, 52];

async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const OUT = join(ROOT, 'test-results', 'appearance-sheet.png');

  const rows = [
    ['avatars', APPEARANCE_AVATARS],
    ['frames', APPEARANCE_FRAMES],
    ['backgrounds', APPEARANCE_BACKGROUNDS],
  ];

  const cells = [];
  for (const [dir, list] of rows) {
    for (const item of list) {
      try {
        const buf = await readFile(join(ROOT, 'assets', dir, `${item.id}.png`));
        cells.push({ img: downsample(decodePng(buf), CELL), dark: dir !== 'backgrounds' });
      } catch {
        cells.push(null);
      }
    }
  }

  const width = Math.max(...rows.map(([, list]) => list.length)) * CELL;
  const height = rows.length * CELL;
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 24;
    out[i + 1] = 24;
    out[i + 2] = 28;
    out[i + 3] = 255;
  }

  let idx = 0;
  rows.forEach(([, list], row) => {
    for (let i = 0; i < list.length; i += 1) {
      const cell = cells[idx];
      idx += 1;
      if (!cell) continue;
      const ox = i * CELL;
      const oy = row * CELL;
      const base = cell.dark ? BG : null;
      for (let y = 0; y < CELL; y += 1) {
        for (let x = 0; x < CELL; x += 1) {
          const s = (y * CELL + x) * 4;
          const alpha = cell.img[s + 3] / 255;
          if (alpha <= 0 && !base) continue;
          const d = ((oy + y) * width + ox + x) * 4;
          const b = base || [out[d], out[d + 1], out[d + 2]];
          out[d] = Math.round(cell.img[s] * alpha + b[0] * (1 - alpha));
          out[d + 1] = Math.round(cell.img[s + 1] * alpha + b[1] * (1 - alpha));
          out[d + 2] = Math.round(cell.img[s + 2] * alpha + b[2] * (1 - alpha));
        }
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
