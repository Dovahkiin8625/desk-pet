// 把已有的徽章与等级图标裁到内容、居中成正方形。
//
// 素材是 z-image 出的，留白不固定；图标要塞进 16px 的小格子，
// 留白多留的等于把图案缩小。生成脚本已经带这一步，
// 这个脚本是给**已经生成好的**素材补这一刀（不用重跑 GPU）。
//
//   node scripts/project/trim-assets.mjs
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from './lib/png.js';
import { downsample } from './icons/gen-icon.mjs';
import { trimToSquare } from './lib/zimage.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function trimDir(dir, size) {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.png'));
  for (const file of files) {
    const path = join(dir, file);
    const buf = await readFile(path);
    const img = decodePng(buf);
    const trimmed = trimToSquare(img);
    if (trimmed.width === img.width && trimmed.height === img.height) {
      console.log(`已贴满 ${file}`);
      continue;
    }
    const out = encodePng(size, size, downsample(trimToSquare(img), size));
    await writeFile(path, out);
    console.log(`裁齐 ${file}（${img.width} → ${size}）`);
  }
  console.log(`${dir}：${files.length} 张`);
}

export async function main() {
  await trimDir(join(ROOT, 'assets', 'badges'), 512);
  await trimDir(join(ROOT, 'assets', 'levels'), 512);
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
