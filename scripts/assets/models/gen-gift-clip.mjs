// 生成 Miya 送礼的动作片段（透明 WebM）。
//
//   绿幕全身图（assets/models/miya/avatar.png）
//   → qwen 改图（手里换成礼物盒）→ H3 图生视频 → 抠绿幕 → 透明 WebM
//
//   产物两处：assets/models/miya/mp4/14. 送礼与互动/（绿幕原片，留着预览与重抠）
//             assets/models/miya/webm/14. 送礼与互动/（运行时播的透明片）
//
//   node scripts/video/gen-gift-clip.mjs [--force]
import { spawnSync } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WORK = join(ROOT, 'tmp', 'gift');
const OUT_WEBM = join(ROOT, 'assets', 'models', 'miya', 'webm', '14. 送礼与互动');
const OUT_MP4 = join(ROOT, 'assets', 'models', 'miya', 'mp4', '14. 送礼与互动');
const SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar.png');

const NAME = '01_双手奉上';

/** 视频规格：与 Miya 现有的片段一致。 */
const WIDTH = 480;
const HEIGHT = 864;
const FPS = 24;
const FRAMES = 124;

/** 抠像参数：绿幕的颜色、相似度、羽化。 */
const KEY_COLOR = '0x1BE600';
const KEY_SIMILARITY = 0.12;
const KEY_BLEND = 0.06;

/** 存原片用的绿幕色：与 Miya 其他片段的原片一致，预览图脚本按它抠。 */
const SCREEN_COLOR = '0x18E300';

const EDIT_PROMPT = [
  'Replace the plush cat toy in her arms with a small square gift box wrapped in cream paper',
  'with a red ribbon, held in both hands in front of her chest and extended slightly toward',
  'the viewer, as if she is offering it as a present.',
  'Keep everything else exactly the same: the same solid green background, the same character,',
  'the same face, the same long white hair, the same cream off-shoulder sweater, the same shorts',
  'and socks, the same pose, the same framing and the same flat lighting.',
].join(' ');

const EDIT_NEGATIVE =
  'blurry, deformed hands, extra fingers, extra limbs, text, watermark, plush toy, cat toy, ' +
  'changed background, cropped, zoomed, different character, different clothes';

const VIDEO_PROMPT = [
  'Single continuous shot. The camera is completely locked off: fixed position, fixed angle,',
  'fixed focal length, no pan, no tilt, no zoom, no camera movement at all for the entire shot.',
  'The framing stays exactly as in the first image: her whole body from head to feet stays fully',
  'visible in the frame at the same size, she never comes closer to the camera.',
  'She holds the gift box with both hands in front of her chest, lifts it a little higher, tilts',
  'her head and smiles brightly at the viewer, then bows a little. The red ribbon on the box',
  'stirs slightly, her long white hair and the loose sleeves of her sweater drift in a faint breeze.',
  'The framing never changes.',
  'Natural motion, film grain, no cuts.',
].join(' ');

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** 抠绿幕并转成透明 WebM。 */
function keyOut(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y', '-i', src,
      '-vf',
      [
        `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
        `crop=${WIDTH}:${HEIGHT}`,
        `fps=${FPS}`,
        `trim=duration=${FRAMES / FPS}`,
        `setpts=PTS-STARTPTS`,
        `format=rgba`,
        `chromakey=${KEY_COLOR}:${KEY_SIMILARITY}:${KEY_BLEND}`,
        'despill=type=green:mix=0.7',
      ].join(','),
      '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0',
      '-crf', '34', '-b:v', '0', '-an', dest,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 抠像失败：${res.stderr?.slice(-300)}`);
}

/**
 * 存一份绿幕原片：抠掉原片的绿，再铺到标准绿幕上。
 *
 * 预览图脚本按标准绿幕抠这张原片，色不一样就抠不干净。
 */
function screenMp4(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y', '-i', src,
      '-filter_complex',
      [
        `[0:v]scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,crop=${WIDTH}:${HEIGHT},fps=${FPS},trim=duration=${FRAMES / FPS},setpts=PTS-STARTPTS,format=rgba,chromakey=${KEY_COLOR}:${KEY_SIMILARITY}:${KEY_BLEND},despill=type=green:mix=0.7[fg]`,
        `color=c=${SCREEN_COLOR}:s=${WIDTH}x${HEIGHT}[bg]`,
        '[bg][fg]overlay=shortest=1:format=auto,format=yuv420p[v]',
      ].join(';'),
      '-map', '[v]',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'slow',
      '-movflags', '+faststart', '-an', dest,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 存原片失败：${res.stderr?.slice(-300)}`);
}

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  const force = process.argv.includes('--force');

  await mkdir(WORK, { recursive: true });
  await mkdir(OUT_WEBM, { recursive: true });
  await mkdir(OUT_MP4, { recursive: true });

  const stillPath = join(WORK, 'still.png');
  const rawVideo = join(WORK, 'raw.mp4');
  const mp4Path = join(OUT_MP4, `${NAME}.mp4`);
  const webmPath = join(OUT_WEBM, `${NAME}.webm`);

  if (force || !(await exists(stillPath))) {
    console.log('首帧：给她手里换个礼物盒…');
    const miya = await uploadImage(SRC, host, port);
    const png = await runTemplate(
      'image_qwen_image_2_1_image_edit',
      {
        '470.image': miya,
        '475.image': miya,
        '459.prompt': EDIT_PROMPT,
        '459.negative_prompt': EDIT_NEGATIVE,
        '459.switch_1': 'false',
        '459.steps': '25',
      },
      { host, port, timeout: 2400 },
    );
    await writeFile(stillPath, png);
    console.log('  →', stillPath);
  }

  if (force || !(await exists(rawVideo))) {
    console.log('图生视频：双手奉上…');
    const still = await uploadImage(stillPath, host, port);
    const env = await runTemplateEnvelope(
      'video_minimax_h3_i2v',
      {
        '114.image': still,
        '105.prompt': VIDEO_PROMPT,
        '115.aspect_ratio': '2:3 (Portrait Photo)',
        '115.megapixels': '0.5',
      },
      { host, port, timeout: 3600 },
    );
    const outputs = env?.data?.outputs || [];
    if (!outputs.length) throw new Error('没有产物');
    const first = outputs[0];
    const url = typeof first === 'string' ? first : first.url;
    await writeFile(rawVideo, await fetchBinary(url));
    console.log('  →', rawVideo);
  }

  console.log('抠绿幕…');
  screenMp4(rawVideo, mp4Path);
  keyOut(rawVideo, webmPath);
  console.log('  →', mp4Path);
  console.log('  →', webmPath);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exitCode = 1;
});
