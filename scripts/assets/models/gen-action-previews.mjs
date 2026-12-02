/**
 * 生成动作预览 GIF。
 *
 * 藏品页要给每个动作一张小图：形象的动作是视频片段，
 * 这里把片段截成几帧、缩成小图，存成 GIF 放进模型目录。
 *
 * 素材是绿幕 mp4（webm 是给 Chromium 播的，ffmpeg 读不出它的透明通道），
 * 所以先用 colorkey 把绿幕抠掉，再转成带透明的小 GIF。
 *
 * 用法：node scripts/assets/models/gen-action-previews.mjs [模型id]
 */

import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GIFT_CLIP_ID } from '../../../src/shared/gifts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const MODELS_DIR = path.join(ROOT, 'assets', 'models');

/** 预览图宽（像素）。高度按片段比例算。 */
const WIDTH = 104;
/** 取片段的前几秒。 */
const SECONDS = 3;
/** 每秒几帧。 */
const FPS = 5;
/** 调色板颜色数。 */
const COLORS = 48;

/** 绿幕与纯黑幕的抠像参数（颜色、相似度、软硬）。 */
const KEYS = {
  green: 'colorkey=0x18e300:0.18:0.03',
  black: 'colorkey=0x160900:0.25:0.05',
};

/** 跑一条命令。 */
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => {
      err += String(d);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} 退出码 ${code}\n${err.slice(-800)}`));
    });
  });
}

/**
 * 挑素材：绿幕 mp4 优先，没有就用 webm（抠黑幕）。
 *
 * @returns {{file: string, key: string}|null}
 */
function pickSource(modelDir, clip) {
  const mp4 = path.join(modelDir, clip.file.replace(/^webm\//, 'mp4/').replace(/\.webm$/, '.mp4'));
  if (existsSync(mp4)) return { file: mp4, key: 'green' };
  const webm = path.join(modelDir, clip.file);
  if (existsSync(webm)) return { file: webm, key: 'black' };
  return null;
}

/** 一个片段的预览图。 */
async function makeGif(source, clip, outDir) {
  const output = path.join(outDir, `${clip.id}.gif`);
  const filter = [
    `[0:v]trim=duration=${SECONDS},setpts=PTS-STARTPTS,fps=${FPS},scale=${WIDTH}:-1:flags=lanczos,format=rgba,${KEYS[source.key]},despill=type=green:mix=0.7,split[a][b]`,
    `[a]palettegen=max_colors=${COLORS}:reserve_transparent=1[p]`,
    `[b][p]paletteuse=dither=bayer:bayer_scale=3`,
  ].join(';');
  await run('ffmpeg', ['-y', '-v', 'error', '-i', source.file, '-filter_complex', filter, '-loop', '0', output]);
  const info = await stat(output);
  return info.size;
}

/** 主流程。 */
async function main() {
  const modelId = process.argv[2] || 'miya';
  const modelDir = path.join(MODELS_DIR, modelId);
  const manifest = JSON.parse(await readFile(path.join(modelDir, 'avatar.json'), 'utf8'));
  const clips = Array.isArray(manifest.clips) ? manifest.clips : [];
  const outDir = path.join(modelDir, 'preview');
  await mkdir(outDir, { recursive: true });

  let total = 0;
  let made = 0;
  for (let i = 0; i < clips.length; i += 1) {
    const clip = clips[i];
    if (!clip || !clip.id || !clip.file) continue;
    // 送礼片段不进任何动作表，preview 里也不给它留图。
    if (clip.id === GIFT_CLIP_ID) continue;
    const source = pickSource(modelDir, clip);
    if (!source) {
      console.warn(`跳过 ${clip.id}：找不到素材`);
      continue;
    }
    const size = await makeGif(source, clip, outDir);
    total += size;
    made += 1;
    process.stdout.write(
      `[${i + 1}/${clips.length}] ${clip.id} ${(size / 1024).toFixed(0)}KB\n`,
    );
  }
  await writeFile(
    path.join(outDir, 'README.md'),
    [
      '# 动作预览图',
      '',
      '由 `scripts/assets/models/gen-action-previews.mjs` 生成：把动作视频截成几帧，抠掉绿幕后缩成小图存成 GIF。',
      '改了动作视频之后重跑一次脚本即可。',
      '',
    ].join('\n'),
    'utf8',
  );
  console.log(`共 ${made} 张，合计 ${(total / 1024 / 1024).toFixed(1)}MB`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
