// 生成背包里的二十件新小玩意：z-image 出白底图，抠白幕后落成透明 PNG。
//
//   node scripts/assets/backpack/gen-trinkets.mjs
//   node scripts/assets/backpack/gen-trinkets.mjs --id thimble
//   node scripts/assets/backpack/gen-trinkets.mjs --force
//
// 原始白底图留在 .assets/backpack/trinkets/，透明 PNG 进 assets/backpack/trinkets/。
import { access, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { downsample } from '../icons/gen-icon.mjs';
import { keyOutWhite } from '../models/gen-avatar.mjs';
import { decodePng, encodePng } from '../lib/png.js';
import { trimToSquare } from '../lib/zimage.mjs';
import { generateOne } from '../lib/zimage.mjs';
import { TRINKET_PROMPTS, TRINKET_STYLE } from './prompts.mjs';
import { ADDR, OUT, RAW, ensureDir, parseArgs, seedFor } from './lib.mjs';

const DIR = 'trinkets';
/** 落盘的边长。 */
const SIZE = 512;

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
  const outDir = await ensureDir(join(OUT, DIR));
  const rawDir = await ensureDir(join(RAW, DIR));
  const list = TRINKET_PROMPTS.filter((p) => !args.ids.length || args.ids.includes(p.id));

  for (const item of list) {
    const pngOut = join(outDir, `${item.id}.png`);
    if (!args.force && (await exists(pngOut))) {
      console.log(`${item.id} 已有，跳过`);
      continue;
    }

    console.log(`${item.id} 出图…`);
    const buf = await generateOne(
      ADDR,
      `${item.prompt}, ${TRINKET_STYLE}`,
      seedFor(item.id, 4),
      1024,
      1024,
    );
    await writeFile(join(rawDir, `${item.id}.raw.png`), buf);

    const cut = trimToSquare(keyOutWhite(decodePng(buf)));
    const png = encodePng(SIZE, SIZE, downsample(cut, SIZE));
    await writeFile(pngOut, png);
    console.log(`  → ${pngOut}`);
  }

  console.log('小玩意完成');
}

await main();
