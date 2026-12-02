// 用 ComfyUI 的 z-image 工作流生成五张等级档位图标。
//
// 产物是 assets/levels/<key>.png（512×512、透明底），进仓库。
// 运行时只读这些图片，不连 ComfyUI——生成是离线的一次性动作。
//
//   node scripts/avatar/gen-level-icons.mjs
//   node scripts/avatar/gen-level-icons.mjs --force
//   node scripts/avatar/gen-level-icons.mjs --host 127.0.0.1:8188 --seed 42
//
// 五张各自一个 seed（记在 SEEDS 里）：同一套提示词保证风格一致。
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generateOne, toTransparentPng } from '../lib/zimage.mjs';

/** 落盘的边长。 */
const OUT_SIZE = 512;

/** 每个档位的主体词：一律是魔法阵，环数与符文数按档位递增。 */
const SUBJECTS = Object.freeze({
  iron:
    'dark blackened iron magic circle, one thick outer ring with a thin inner ring, ' +
    'small dim ember glowing ticks on the band, weathered forged iron texture, austere and plain',
  silver:
    'polished chrome silver magic circle of two concentric engraved rings, three small bright ' +
    'cyan white glowing orbs set into the outer band, clean bright silver metal, refined',
  gold:
    'rich yellow gold magic circle of three concentric engraved rings, six small glowing ' +
    'amber gems placed around the rings, polished gold metal',
  diamond:
    'a pale blue and white arcane magic circle ring, luminous geometric glyphs glowing around ' +
    'the rim, a faceted diamond gem in the very center of the circle, icy crystal',
  king:
    'a deep violet arcane magic circle with many concentric gold engraved rings, a royal gold ' +
    'crown in the center, glowing golden light wings flaring out on both sides, regal',
});

/** 每张图的 seed：换过的 seed 记在这里，重跑能得到同一张。 */
const SEEDS = Object.freeze({
  iron: 501,
  silver: 511,
  gold: 421,
  diamond: 522,
  king: 532,
});

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  return process.argv[i + 1] || fallback;
}

/** 完整提示词：统一风格前缀 + 主体词。 */
export function buildPrompt(key) {
  const subject = SUBJECTS[key];
  if (!subject) throw new Error(`没有档位 ${key}`);
  return (
    'A highly detailed game rank emblem badge, an arcane magic circle seen from directly above, ' +
    'intricate engraved metal rings, abstract geometric arcane glyphs, symmetrical, ornate, ' +
    `centered, ${subject}, isolated on solid pure green (#00FF00) chroma key background, ` +
    'no text, no letters, no words, no numbers, no watermark'
  );
}

export async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const OUT_DIR = join(ROOT, 'assets', 'levels');
  const host = argValue('--host', '127.0.0.1:8188');
  const seed = Number(argValue('--seed', '42'));
  const force = process.argv.includes('--force');

  await mkdir(OUT_DIR, { recursive: true });

  let done = 0;
  let skipped = 0;
  for (const key of Object.keys(SUBJECTS)) {
    const file = join(OUT_DIR, `${key}.png`);
    if (!force) {
      try {
        await access(file);
        console.log(`跳过 ${key}（已存在）`);
        skipped += 1;
        continue;
      } catch {
        /* 没有就生成 */
      }
    }
    try {
      const buf = await generateOne(host, buildPrompt(key), SEEDS[key] ?? seed);
      const png = toTransparentPng(buf, OUT_SIZE);
      await writeFile(file, png);
      console.log(`生成 ${key}（${png.length} 字节）`);
      done += 1;
    } catch (err) {
      console.error(`第 ${key} 张生成失败：${err?.message || err}`);
      process.exitCode = 1;
    }
  }
  console.log(`生成 ${done} 张，跳过 ${skipped} 张 → ${OUT_DIR}`);
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
