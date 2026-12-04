// 把唱片的封面贴到实物底图上，生成背包里的唱片图。
//
//   node scripts/assets/backpack/gen-record-cases.mjs
//   node scripts/assets/backpack/gen-record-cases.mjs --id r01
//   node scripts/assets/backpack/gen-record-cases.mjs --force
//
// 底图只有一张（gen-record-base.mjs 出的），底图上封面那块是纯洋红，
// 这里按洋红的位置把各自的封面贴进去，再压成 webp。
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { decodePng } from '../lib/png.js';
import { RAW, ROOT, ensureDir, ffmpeg, parseArgs } from './lib.mjs';

const DIR = 'records';

/** 底图上的封面区是纯洋红，靠它定位。 */
function panelBox(buffer) {
  const { width, height, data } = decodePng(buffer);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r > 165 && r < 220 && g > 25 && g < 70 && b > 80 && b < 135) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) throw new Error('底图上找不到洋红的封面区');
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** 不透明部分的包围盒。 */
function alphaBox(buffer) {
  const { width, height, data } = decodePng(buffer);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) throw new Error('合成后没有剩东西');
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const args = parseArgs();
  const rawDir = await ensureDir(join(RAW, DIR));
  const outDir = await ensureDir(join(ROOT, 'assets', 'backpack', DIR));
  const basePath = join(rawDir, 'base.cut.png');
  if (!(await exists(basePath))) {
    throw new Error('没有实物底图，先跑 gen-record-base.mjs');
  }
  const base = await readFile(basePath);
  const panel = panelBox(base);
  console.log('封面区', panel);

  const ids = args.ids.length
    ? args.ids
    : Array.from({ length: 20 }, (_, i) => `r${String(i + 1).padStart(2, '0')}`);

  for (const id of ids) {
    const cover = join(rawDir, `${id}.cover.png`);
    const out = join(outDir, `${id}.webp`);
    if (!args.force && (await exists(out))) {
      console.log(`${id} 已有，跳过`);
      continue;
    }
    if (!(await exists(cover))) {
      console.log(`${id} 没有封面图，跳过`);
      continue;
    }

    const comp = join(rawDir, `${id}.comp.png`);
    ffmpeg([
      '-i', basePath,
      '-i', cover,
      '-filter_complex',
      `[1:v]scale=${panel.w}:${panel.h}[c];[0:v][c]overlay=${panel.x}:${panel.y}:format=auto`,
      '-frames:v', '1',
      comp,
    ]);

    const box = alphaBox(await readFile(comp));
    ffmpeg([
      '-i', comp,
      '-vf', `crop=${box.w}:${box.h}:${box.x}:${box.y},scale=720:-2`,
      '-c:v', 'libwebp',
      '-quality', '86',
      out,
    ]);
    console.log(`  → ${out}`);
  }

  console.log('唱片图完成');
}

await main();
