// 生成「Miya 听唱片」的背景视频。
//
//   node scripts/assets/backpack/gen-record-video.mjs
//   node scripts/assets/backpack/gen-record-video.mjs --force
//
// 三步：moss 出一张空房间底图 → qwen 把 Miya 放进场景 → H3 图生视频。
// 原始产物留在 .assets/backpack/videos/，压好的 mp4 进 assets/backpack/videos/。
import { spawnSync } from 'node:child_process';
import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';
import { HOST, PORT, RAW, ROOT, ensureDir, parseArgs } from './lib.mjs';

const DIR = 'videos';
const CHAR_SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar-full.png');
const ASPECT = '3:2 (Photo)';
const MEGAPIXELS = '0.5';

const SCENE = [
  'Wide establishing shot of the corner of a cosy loft room at night, seen from one corner,',
  'warm wooden floor, a low wooden side table with a small vintage turntable on it and a black',
  'vinyl record on the turntable platter, a paper lantern glowing warm above the table, a stack of',
  'record sleeves on the table, a linen floor cushion with a knitted blanket, a potted plant on the',
  'windowsill. No people, empty room. Painterly anime illustration, cinematic wide angle, warm lamp',
  'light, deep shadows, film still.',
].join(' ');

const EDIT = [
  'Put the girl from the second image into the room of the first image.',
  'She sits cross-legged on the wooden floor right beside the side table with the turntable, turned',
  'slightly toward the turntable, her head tilted a little as she listens to the record, eyes closed,',
  'a soft smile on her face, one hand resting on her knee. Her size is correct for an adult woman',
  'sitting on that floor: the side table comes up to her shoulder when she sits, and she is not',
  'bigger than the table or the cushion beside her. The small white cat plush lies on the floor',
  'beside her legs.',
  'Light her with the light of the room: the same warm lantern light, the same direction and',
  'softness, so her skin, hair and clothes carry the highlights and shadows of that light, and she',
  'casts a soft shadow on the floor where she sits.',
  'Keep the camera position, framing, angle and lens exactly as in the first image, and keep the',
  'room and the furniture unchanged.',
  'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
  'white shorts, white socks.',
].join(' ');

const NEGATIVE = [
  'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting,',
  'tiny figure, distant, different camera angle, changed room, oversized person,',
  'person larger than the furniture, cut off at the bottom of the frame, pasted cutout,',
  'harsh studio lighting on the person, mismatched lighting on the person, standing, walking',
].join(' ');

const MOTION = [
  'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.',
  '',
  'integrated_multimodal_description: [Shot 1] 2D-animated, painterly anime illustration with fine film grain.',
  'A static shot holds the corner of the room exactly as it is framed in <Picture 1>, with the camera',
  'locked off: fixed position, fixed angle, fixed focal length, no pan, no tilt, no zoom, no camera',
  'movement at all for the entire shot. The girl keeps her appearance and her clothing from',
  '<Picture 1> exactly: long white hair, amber eyes, cream knit off-shoulder sweater, white shorts,',
  'white socks, with the small white cat plush on the floor beside her. Her size stays the same',
  'relative to the furniture as in <Picture 1>, and she is lit by the warm lantern light of the room,',
  'so her skin, hair and clothes carry the highlights and shadows of that light.',
  '[0s-5s] She listens to the record with her eyes closed, swaying her head very gently with the',
  'music, her long white hair and the loose sleeves of her sweater drifting, she breathes and',
  'blinks. The vinyl record turns on the turntable platter, the lantern light flickers faintly.',
  'The framing, the furniture and the room never change.',
  '',
  'overall_soundscape: A quiet room at night with a turntable playing a soft record, vinyl crackle.',
  '',
  'non_diegetic_music: N/A',
].join('\n');

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

function compressVideo(src, dest) {
  for (let attempt = 1; ; attempt += 1) {
    const res = spawnSync(
      'ffmpeg',
      ['-y', '-i', src, '-vf', 'scale=720:-2', '-c:v', 'libx264', '-crf', '26',
        '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', dest],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    if (res.status === 0) return;
    if (attempt >= 3) throw new Error(`ffmpeg 压视频失败：${res.stderr?.slice(-300)}`);
  }
}

async function main() {
  const args = parseArgs();
  const rawDir = await ensureDir(join(RAW, DIR));
  const outDir = await ensureDir(join(ROOT, 'assets', 'backpack', DIR));
  const basePath = join(rawDir, 'base.png');
  const stillPath = join(rawDir, 'still.png');
  const rawVideo = join(rawDir, 'listening.raw.mp4');
  const outVideo = join(outDir, 'miya-listening.mp4');
  const poster = join(outDir, 'miya-listening.jpg');

  if (!args.force && (await exists(outVideo))) {
    console.log('视频已有，跳过');
    return;
  }

  if (args.force || !(await exists(basePath))) {
    console.log('底图…');
    const png = await runTemplate(
      'image_moss_image_t2i',
      {
        '18.value': SCENE,
        '18.seed': '48217',
        '19.aspect_ratio': ASPECT,
        '19.megapixels': 1,
      },
      { host: HOST, port: PORT, timeout: 2400 },
    );
    await writeFile(basePath, png);
    console.log('  →', basePath);
  }

  if (args.force || !(await exists(stillPath))) {
    console.log('首帧…');
    const baseName = await uploadImage(basePath, HOST, PORT, 'record-video-base.png');
    const charName = await uploadImage(CHAR_SRC, HOST, PORT, 'record-video-char.png');
    const png = await runTemplate(
      'image_qwen_image_2_1_image_edit',
      {
        '470.image': baseName,
        '475.image': charName,
        '459.prompt': EDIT,
        '459.negative_prompt': NEGATIVE,
        '459.switch_1': 'false',
        '459.steps': '25',
      },
      { host: HOST, port: PORT, timeout: 2400 },
    );
    await writeFile(stillPath, png);
    console.log('  →', stillPath);
  }

  if (args.force || !(await exists(rawVideo))) {
    console.log('视频…');
    const frame = await uploadImage(stillPath, HOST, PORT, 'record-video-still.png');
    const env = await runTemplateEnvelope(
      'video_minimax_h3_i2v',
      {
        '114.image': frame,
        '105.prompt': MOTION,
        '115.aspect_ratio': ASPECT,
        '115.megapixels': MEGAPIXELS,
      },
      { host: HOST, port: PORT, timeout: 3600 },
    );
    const outputs = env?.data?.outputs || [];
    if (!outputs.length) throw new Error('没有产物');
    const first = outputs[0];
    const url = typeof first === 'string' ? first : first.url;
    await writeFile(rawVideo, await fetchBinary(url));
    console.log('  →', rawVideo);
  }

  compressVideo(rawVideo, outVideo);
  console.log('  →', outVideo);

  spawnSync('ffmpeg', [
    '-y', '-i', rawVideo, '-frames:v', '1', '-vf', 'scale=720:-2', '-q:v', '4', poster,
  ], { encoding: 'utf8' });
  console.log('  →', poster);

  await readFile(outVideo);
}

await main();
