// 给每套服装的动作补预览 GIF：优先用原片库里的原片，没有原片就用工程里的透明 WebM。
//
// 用法：
//   node scripts/assets/models/make-previews.mjs            只补缺的那几张
//   node scripts/assets/models/make-previews.mjs --force    全部重出
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { listOutfitDirs } from '../../../src/shared/outfits.js';
import { CLIP_RAW_DIR, MANIFEST, MIYA_DIR } from './lib/layout.mjs';
import { listRecords } from './lib/records.mjs';
import { makePreviewGif } from './lib/pipeline.mjs';

const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'));
const force = process.argv.includes('--force');

let made = 0;
let skipped = 0;

for (const outfit of await listOutfitDirs(MIYA_DIR)) {
  const dir = join(MIYA_DIR, outfit.dir || outfit.id);
  const outDir = join(dir, 'preview');
  await mkdir(outDir, { recursive: true });
  for (const clip of manifest.clips) {
    const dest = join(outDir, `${clip.id}.gif`);
    if (!force && existsSync(dest)) {
      skipped += 1;
      continue;
    }
    const raws = await listRecords(join(CLIP_RAW_DIR, outfit.id, clip.id), '.mp4');
    const webm = join(dir, clip.file);
    const source = raws.length
      ? { file: raws[0].file, key: 'raw' }
      : existsSync(webm)
        ? { file: webm, key: 'black' }
        : null;
    if (!source) {
      console.warn(`跳过 ${outfit.id}/${clip.id}：找不到素材`);
      continue;
    }
    await makePreviewGif(source.file, source.key, dest);
    made += 1;
    console.log(`[${made}] ${outfit.id}/${clip.id}`);
  }
}

console.log(`预览图新做 ${made} 张，已有跳过 ${skipped} 张`);
