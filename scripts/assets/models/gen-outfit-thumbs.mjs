// 给每套服装生成背包里用的方图（上半身裁切）。
//
// 背包里的格子只有 40×40，全身像缩进去看不清穿的是什么，
// 所以从全身像顶部裁一块正方形（头 + 肩 + 上身），缩到 256×256。
//
// 用法：node scripts/assets/models/gen-outfit-thumbs.mjs
import { join } from 'node:path';
import { listOutfitDirs } from '../../../src/shared/outfits.js';
import { makeOutfitThumb } from './lib/pipeline.mjs';

const ROOT = process.cwd();
const MODELS = join(ROOT, 'assets', 'models', 'miya');

const dirs = (await listOutfitDirs(MODELS)).map((o) => o.dir).filter(Boolean);

for (const dir of dirs) {
  const src = join(MODELS, dir, 'avatar-full.png');
  try {
    await makeOutfitThumb(src, join(MODELS, dir, 'outfit-thumb.png'));
    console.log(`${dir}：方图已更新`);
  } catch {
    console.log(`跳过 ${dir}：没有 avatar-full.png`);
  }
}
