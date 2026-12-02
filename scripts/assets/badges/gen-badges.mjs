// 用 ComfyUI 的 z-image 工作流生成 54 枚成长徽章。
//
// 产物是 assets/badges/<id>.png（512×512、透明底），进仓库。
// 运行时只读这些图片，不连 ComfyUI——生成是离线的一次性动作。
//
//   node scripts/avatar/gen-badges.mjs                    # 生成缺的（已存在则跳过）
//   node scripts/avatar/gen-badges.mjs --force            # 全部重生成
//   node scripts/avatar/gen-badges.mjs --only meet,day7   # 只生成这几枚
//   node scripts/avatar/gen-badges.mjs --host 127.0.0.1:8188 --seed 42
//
// 54 枚用的是同一个 seed（默认 42）：风格靠它保持一致。
// 以后要微调某一枚，就用 --only 指定它、另给一个 --seed。
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generateOne, toTransparentPng } from '../lib/zimage.mjs';
import { BADGE_PROMPTS, BADGE_TIER_STYLE } from './badge-prompts.mjs';
import { ACHIEVEMENTS } from '../../../src/shared/growth.js';

/** 落盘的边长。 */
const OUT_SIZE = 512;

/** 单独换过 seed 的几枚：第一次生成的主体跑了偏。 */
const SEED_OVERRIDES = Object.freeze({
  check200: 53,
  act30: 53,
  act50: 53,
  themes3: 53,
});

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  return process.argv[i + 1] || fallback;
}

/** 完整提示词：统一风格前缀 + 主体词 + 档位材质。 */
export function buildPrompt(id, tier = 'gold') {
  const subject = BADGE_PROMPTS[id];
  if (!subject) throw new Error(`没有 id 为 ${id} 的提示词`);
  const style = BADGE_TIER_STYLE[tier];
  if (!style) throw new Error(`没有档位 ${tier} 的材质`);
  return (
    `A round achievement medal badge, ${subject}, ` +
    `${style.rim}, ` +
    `${style.center}, ` +
    'flat vector illustration, clean minimal design, centered, front view, ' +
    'solid pure green (#00FF00) chroma key background, ' +
    'no text, no letters, no numbers, no watermark'
  );
}

export async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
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
    const tier = ACHIEVEMENTS.find((a) => a.id === id)?.tier || 'gold';
    try {
      const buf = await generateOne(host, buildPrompt(id, tier), SEED_OVERRIDES[id] ?? seed);
      const png = toTransparentPng(buf, OUT_SIZE);
      await writeFile(file, png);
      console.log(`生成 ${id}（${tier}，${png.length} 字节）`);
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
