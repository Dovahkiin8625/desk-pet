// 生成「家」页签的场景视频。
//
//   每个房间：1 张 moss 全景底图（同一机位，所有变体共用）
//   每个变体：qwen 改图（换季节/时段/天气 + 放 Miya 到前景）→ H3 图生视频
//
//   变体之间只改光、天气、季节，**机位不变**：底图共用，qwen 提示词写死
//   "camera position, framing, angle and lens exactly as in the first image"，
//   i2v 提示词写死"the camera is completely locked off"。
//
//   node scripts/gen-house-video.mjs                    # 全部
//   node scripts/gen-house-video.mjs --room living      # 只做客厅
//   node scripts/gen-house-video.mjs --force            # 重跑已有的
//
// 产物只有两类进仓库：压过的 mp4 与它的封面 jpg。
// 底图（base.png）与首帧（.png）留在 tmp/——它们是生成过程的中间物，
// 各自 1.4MB 起，30 个变体光首帧就 50MB。
import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from './comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'house');
const WORK = join(ROOT, 'tmp', 'house');
const PLAN = join(ROOT, 'scripts', 'house-plan.json');
const CHAR_SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar-full.png');

const ASPECT = '3:2 (Photo)';
/**
 * 视频分辨率。
 *
 * 成长页里的画面最大也就 600×400 出头，0.5MP（3:2 下约 864×576）
 * 绰绰有余，而 1MP 一条要跑 16 分钟——30 条就是八小时。
 */
const MEGAPIXELS = '0.5';

/** 天气在视频里的运动。 */
const WEATHER_MOTION = {
  clear: 'the light shifts very gently, dust motes drift slowly through it',
  rain: 'rain runs down the window and falls past it, the wet light flickers slightly',
  snow: 'snow falls steadily past the window, the cold light pulses very slightly',
  overcast: 'the flat grey daylight breathes slowly, a thin drizzle drifts past the window',
};

function argValue(name, fallback = '') {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : process.argv[i + 1] || fallback;
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * 压视频：H.264 + yuv420p + faststart。
 *
 * ComfyUI 出来的是画质很好但体积不小的 mp4，直接进仓库太重。
 * 成长页里的画面只有 600×400 出头，压到 720p 宽足够。
 */
function compressVideo(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    ['-y', '-i', src, '-vf', 'scale=720:-2', '-c:v', 'libx264', '-crf', '26',
      '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', dest],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 压视频失败：${res.stderr?.slice(-300)}`);
}

/** 从视频里截第一帧做封面（jpg，比 png 小一个量级）。 */
function extractPoster(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    ['-y', '-i', src, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', dest],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 截封面失败：${res.stderr?.slice(-300)}`);
}

function editPrompt(room, variant) {
  return [
    'Put the girl from the second image into the room of the first image.',
    room.place,
    variant.light,
    'Keep the camera position, framing, angle and lens exactly as in the first image, and keep the',
    'furniture and the layout of the room unchanged — change only the light, the weather and the season.',
    'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
    'white shorts, white socks, a small white cat plush tucked under her arm.',
  ].join(' ');
}

function videoPrompt(room, variant) {
  return [
    'Single continuous shot. The camera is completely locked off: fixed position, fixed angle,',
    'fixed focal length, no pan, no tilt, no zoom, no camera movement at all for the entire shot.',
    room.act,
    WEATHER_MOTION[variant.weather] + '.',
    'The framing and the room never change.',
    'Natural motion, film grain, no cuts.',
  ].join(' ');
}

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  const force = process.argv.includes('--force');
  const onlyRoom = argValue('--room');
  const onlyVariants = argValue('--variants')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const plan = JSON.parse(await readFile(PLAN, 'utf8'));
  const charName = await uploadImage(CHAR_SRC, host, port);
  const manifestPath = join(OUT, 'manifest.json');

  /** 把已经生成出来的房间并进清单：每间房做完就写一次。 */
  async function writeManifest(room) {
    let manifest = { rooms: [] };
    try {
      manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    } catch {
      /* 没有就新建 */
    }
    const byId = new Map(manifest.rooms.map((r) => [r.id, r]));
    // 变体按 id 合并：只跑了一部分变体时，别把先前跑出来的抹掉。
    const old = byId.get(room.id);
    const merged = new Map((old?.variants || []).map((v) => [v.id, v]));
    for (const v of room.variants) merged.set(v.id, v);
    byId.set(room.id, { ...old, ...room, variants: [...merged.values()] });
    manifest.rooms = [...byId.values()];
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log('清单：', manifestPath);
  }

  for (const room of plan.rooms) {
    if (onlyRoom && room.id !== onlyRoom) continue;
    const dir = join(OUT, room.id);
    const work = join(WORK, room.id);
    await mkdir(dir, { recursive: true });
    await mkdir(work, { recursive: true });

    const basePath = join(work, 'base.png');
    if (force || !(await exists(basePath))) {
      console.log(`底图 ${room.id}（moss 全景）…`);
      const png = await runTemplate(
        'image_moss_image_t2i',
        {
          '18.value': room.scene,
          '18.seed': 7700 + room.id.length * 7,
          '19.aspect_ratio': ASPECT,
          '19.megapixels': 1,
        },
        { host, port, timeout: 2400 },
      );
      await writeFile(basePath, png);
      console.log('  →', basePath);
    } else {
      console.log(`底图 ${room.id} 已存在`);
    }

    const variants = [];
    for (const variant of plan.variants) {
      if (onlyVariants.length && !onlyVariants.includes(variant.id)) continue;
      const stillPath = join(work, `${variant.id}.png`);
      const rawVideo = join(work, `${variant.id}.raw.mp4`);
      const videoPath = join(dir, `${variant.id}.mp4`);
      const posterPath = join(dir, `${variant.id}.jpg`);

      if (force || !(await exists(stillPath))) {
        console.log(`  首帧 ${room.id}/${variant.id}…`);
        const baseName = await uploadImage(basePath, host, port);
        const png = await runTemplate(
          'image_qwen_image_2_1_image_edit',
          {
            '470.image': baseName,
            '475.image': charName,
            '459.prompt': editPrompt(room, variant),
            '459.negative_prompt':
              'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting, tiny figure, distant, different camera angle, changed room',
            '459.switch_1': 'false',
            '459.steps': '25',
          },
          { host, port, timeout: 2400 },
        );
        await writeFile(stillPath, png);
        console.log('    →', stillPath);
      }

      if (force || !(await exists(videoPath))) {
        console.log(`  视频 ${room.id}/${variant.id}…`);
        if (force || !(await exists(rawVideo))) {
          const frame = await uploadImage(stillPath, host, port);
          const env = await runTemplateEnvelope(
            'video_minimax_h3_i2v',
            {
              '114.image': frame,
              '105.prompt': videoPrompt(room, variant),
              '115.aspect_ratio': ASPECT,
              '115.megapixels': MEGAPIXELS,
            },
            { host, port, timeout: 3600 },
          );
          const outputs = env?.data?.outputs || [];
          if (!outputs.length) throw new Error(`没有产物：${room.id}/${variant.id}`);
          const first = outputs[0];
          const url = typeof first === 'string' ? first : first.url;
          const buf = await fetchBinary(url);
          await writeFile(rawVideo, buf);
        }
        compressVideo(rawVideo, videoPath);
        extractPoster(rawVideo, posterPath);
        console.log('    →', videoPath);
      }

      variants.push({
        id: variant.id,
        label: variant.label,
        season: variant.season,
        phase: variant.phase,
        weather: variant.weather,
        file: `house/${room.id}/${variant.id}.mp4`,
        cover: `house/${room.id}/${variant.id}.jpg`,
      });
    }

    await writeManifest({ id: room.id, label: room.label, level: room.level, variants });
  }
}

await main();
