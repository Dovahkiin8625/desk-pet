// 生成送礼的片段。
//
//   Miya 当面把解锁的东西递给你：客厅底图（与「家」共用）
//   → qwen 改图（放 Miya + 手里的礼物）→ H3 图生视频 → 压片 + 封面
//
//   机位不动：底图共用，qwen 提示词写死
//   "camera position, framing, angle and lens exactly as in the first image"，
//   i2v 提示词写死"the camera is completely locked off"。
//
//   node scripts/gen-gift-video.mjs            # 全部
//   node scripts/gen-gift-video.mjs --force    # 重跑已有的
//
//   产物只有两类进仓库：压过的 mp4 与它的封面 jpg。
import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from './comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'gifts');
const WORK = join(ROOT, 'tmp', 'gifts');
const PLAN = join(ROOT, 'scripts', 'gift-plan.json');
const CHAR_SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar-full.png');
const ROOM_SRC = join(ROOT, 'tmp', 'house', 'living', 'base.png');

const ASPECT = '3:2 (Photo)';
const MEGAPIXELS = '0.5';

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** 压视频：H.264 + yuv420p + faststart。 */
function compressVideo(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    ['-y', '-i', src, '-vf', 'scale=720:-2', '-c:v', 'libx264', '-crf', '26',
      '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', dest],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 压视频失败：${res.stderr?.slice(-300)}`);
}

/** 从视频里截第一帧做封面。 */
function extractPoster(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    ['-y', '-i', src, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', dest],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 截封面失败：${res.stderr?.slice(-300)}`);
}

function editPrompt(gift) {
  return [
    'Put the girl from the second image into the room of the first image.',
    gift.place,
    'Keep the camera position, framing, angle and lens exactly as in the first image, and keep the',
    'furniture and the layout of the room unchanged — change only what she is doing.',
    'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
    'white shorts, white socks.',
  ].join(' ');
}

function videoPrompt(gift) {
  return [
    'Single continuous shot. The camera is completely locked off: fixed position, fixed angle,',
    'fixed focal length, no pan, no tilt, no zoom, no camera movement at all for the entire shot.',
    gift.act,
    'The framing and the room never change.',
    'Natural motion, film grain, no cuts.',
  ].join(' ');
}

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  const force = process.argv.includes('--force');

  const plan = JSON.parse(await readFile(PLAN, 'utf8'));
  const charName = await uploadImage(CHAR_SRC, host, port);
  await mkdir(OUT, { recursive: true });
  await mkdir(WORK, { recursive: true });

  // 底图跟「家」的客厅共用：先跑一遍 gen-house-video.mjs 才有。
  if (!(await exists(ROOM_SRC))) {
    throw new Error(`没有客厅底图：${ROOM_SRC}（先跑 scripts/gen-house-video.mjs --room living）`);
  }
  const roomName = await uploadImage(ROOM_SRC, host, port);

  const gifts = [];
  for (const gift of plan.gifts) {
    const stillPath = join(WORK, `${gift.id}.png`);
    const rawVideo = join(WORK, `${gift.id}.raw.mp4`);
    const videoPath = join(OUT, `${gift.id}.mp4`);
    const posterPath = join(OUT, `${gift.id}.jpg`);

    if (force || !(await exists(stillPath))) {
      console.log(`首帧 ${gift.id}…`);
      const png = await runTemplate(
        'image_qwen_image_2_1_image_edit',
        {
          '470.image': roomName,
          '475.image': charName,
          '459.prompt': editPrompt(gift),
          '459.negative_prompt':
            'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting, tiny figure, distant, different camera angle, changed room',
          '459.switch_1': 'false',
          '459.steps': '25',
        },
        { host, port, timeout: 2400 },
      );
      await writeFile(stillPath, png);
      console.log('  →', stillPath);
    }

    if (force || !(await exists(videoPath))) {
      console.log(`视频 ${gift.id}…`);
      if (force || !(await exists(rawVideo))) {
        const frame = await uploadImage(stillPath, host, port);
        const env = await runTemplateEnvelope(
          'video_minimax_h3_i2v',
          {
            '114.image': frame,
            '105.prompt': videoPrompt(gift),
            '115.aspect_ratio': ASPECT,
            '115.megapixels': MEGAPIXELS,
          },
          { host, port, timeout: 3600 },
        );
        const outputs = env?.data?.outputs || [];
        if (!outputs.length) throw new Error(`没有产物：${gift.id}`);
        const first = outputs[0];
        const url = typeof first === 'string' ? first : first.url;
        const buf = await fetchBinary(url);
        await writeFile(rawVideo, buf);
      }
      compressVideo(rawVideo, videoPath);
      extractPoster(rawVideo, posterPath);
      console.log('  →', videoPath);
    }

    gifts.push({
      id: gift.id,
      label: gift.label,
      line: gift.line,
      file: `gifts/${gift.id}.mp4`,
      cover: `gifts/${gift.id}.jpg`,
    });
  }

  const manifestPath = join(OUT, 'manifest.json');
  await writeFile(manifestPath, `${JSON.stringify({ gifts }, null, 2)}\n`);
  console.log('清单：', manifestPath);
}

await main();
