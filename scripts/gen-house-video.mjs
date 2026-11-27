// 生成「家」页签的场景视频。
//
//   每个房间：1 张 moss 全景底图（同一机位，白天与夜晚共用）
//   每个时段：qwen 改图（改光 + 放 Miya 到前景）→ H3 图生视频
//
//   白天与夜晚之间只改光，**机位不变**：底图共用，qwen 提示词写死
//   "camera position, framing, angle and lens exactly as in the first image"，
//   i2v 提示词写死"the camera is completely locked off"。
//
//   node scripts/gen-house-video.mjs                    # 全部
//   node scripts/gen-house-video.mjs --room living      # 只做客厅
//   node scripts/gen-house-video.mjs --actions water,rake   # 只做这几个动作
//   node scripts/gen-house-video.mjs --force            # 重跑已有的
//
// 产物只有两类进仓库：压过的 mp4 与它的封面 jpg。
// 底图（base.png）与首帧（.png）留在 tmp/——它们是生成过程的中间物，
// 各自 1.4MB 起，30 个变体光首帧就 50MB。
import { spawnSync } from 'node:child_process';
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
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

function editPrompt(room, look, action) {
  return [
    'Put the girl from the second image into the room of the first image.',
    action.place,
    look.light,
    room.lightNote || '',
    'Keep the camera position, framing, angle and lens exactly as in the first image, and keep the',
    'furniture and the layout of the room unchanged — change only the light.',
    'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
    'white shorts, white socks.',
    'Keep her body proportions exactly as in the second image: the same head-to-body ratio, the',
    'same limb length, the same build. Do not stretch, lengthen, slim or widen her.',
    'Scale her to the room: she stands as tall as the furniture around her, not a giant and not a',
    'doll in the foreground.',
    'Light her with the light of the room — the same direction, the same brightness, the same warm',
    'or cool colour — and cast her shadow on the floor in the same direction as the room shadows.',
    'Match the colour grading of the scene: her skin, hair and clothes sit in the same palette as',
    'the room, with no cut-out edge around her silhouette.',
  ].join(' ');
}

/** 首帧的负面提示词：挡掉比例失调和「贴纸感」。 */
const NEGATIVE_PROMPT = [
  'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting,',
  'tiny figure, distant, different camera angle, changed room, water on the ground, water spilling',
  'on the floor, distorted body, stretched body, elongated legs, oversized head, oversized,',
  'undersized, mismatched lighting, wrong shadow direction, cut-out, pasted on, oversaturated,',
  'glowing outline, halo around the figure',
].join(' ');

function videoPrompt(room, look, action) {
  const motion = look.motion || 'the light shifts very gently';
  return [
    'Single continuous shot. The camera is completely locked off: fixed position, fixed angle,',
    'fixed focal length, no pan, no tilt, no zoom, no camera movement at all for the entire shot.',
    action.act,
    motion + '.',
    'The framing and the room never change.',
    'Natural motion, film grain, no cuts.',
  ].join(' ');
}

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  const force = process.argv.includes('--force');
  /** 只重做片子、不动底图：底图一换，同一间房的机位就和别的片子对不上了。 */
  const forceClips = process.argv.includes('--force-clips');
  /** 只出首帧，不出视频：先审首帧，合成不对就别浪费一次图生视频。 */
  const framesOnly = process.argv.includes('--frames-only');
  const baseOnly = process.argv.includes('--base-only');
  const onlyRoom = argValue('--room');
  const onlyLooks = argValue('--looks')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const onlyActions = argValue('--actions')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const plan = JSON.parse(await readFile(PLAN, 'utf8'));
  const charName = await uploadImage(CHAR_SRC, host, port);
  const manifestPath = join(OUT, 'manifest.json');

  /**
   * 把已经生成出来的房间并进清单：每间房做完就写一次。
   *
   * 时段按 id 合并、动作片按 id 合并：只跑了一部分时，别把先前跑出来的抹掉；
   * 计划里已经不要的动作片直接丢掉，免得清单指向不存在的文件。
   */
  async function writeManifest(room, looks) {
    let manifest = { rooms: [] };
    try {
      manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    } catch {
      /* 没有就新建 */
    }
    const byId = new Map(manifest.rooms.map((r) => [r.id, r]));
    const old = byId.get(room.id);
    const allowedLooks = new Set(room.looks.map((l) => l.id));
    const merged = new Map((old?.looks || []).filter((l) => allowedLooks.has(l.id)).map((c) => [c.id, c]));
    for (const look of looks) {
      const prev = merged.get(look.id);
      const allowed = new Set(look.clips.map((c) => c.action));
      const clips = new Map((prev?.clips || []).filter((k) => allowed.has(k.action)).map((k) => [k.action, k]));
      for (const clip of look.clips) clips.set(clip.action, clip);
      merged.set(look.id, { ...prev, ...look, clips: [...clips.values()] });
    }
    byId.set(room.id, { id: room.id, label: room.label, level: room.level, looks: [...merged.values()] });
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
    /** 房间自己的底图：放这儿就复用，不再重新生成，机位跟别的片子才对得上。 */
    const localBase = join(dir, '_base.png');
    if (force || !(await exists(basePath))) {
      if (!force && (await exists(localBase))) {
        await copyFile(localBase, basePath);
        console.log(`底图 ${room.id}：用 assets/house/${room.id}/_base.png`);
      } else {
        console.log(`底图 ${room.id}（moss 全景）…`);
        const png = await runTemplate(
          'image_moss_image_t2i',
          {
            '18.value': room.scene,
            '18.seed': room.seed ?? 7700 + room.id.length * 7,
            '19.aspect_ratio': ASPECT,
            '19.megapixels': 1,
          },
          { host, port, timeout: 2400 },
        );
        await writeFile(basePath, png);
        await writeFile(localBase, png);
        console.log('  →', basePath);
      }
    } else {
      console.log(`底图 ${room.id} 已存在`);
    }

    if (baseOnly) {
      console.log(`只做底图：${room.id} 完成`);
      continue;
    }

    const looks = [];
    for (const look of room.looks) {
      if (onlyLooks.length && !onlyLooks.includes(look.id)) continue;
      const clips = [];
      for (const action of look.actions) {
        if (onlyActions.length && !onlyActions.includes(action.id)) continue;
        const name = `${look.id}--${action.id}`;
        const stillPath = join(work, `${name}.png`);
        const rawVideo = join(work, `${name}.raw.mp4`);
        const videoPath = join(dir, `${name}.mp4`);
        const posterPath = join(dir, `${name}.jpg`);
        const clip = {
          id: name,
          action: action.id,
          actionLabel: action.label,
          file: `house/${room.id}/${name}.mp4`,
          cover: `house/${room.id}/${name}.jpg`,
        };

        // 片子已经在就不用重做——改名过来的老片子靠这条跳过。
        if (!force && !forceClips && (await exists(videoPath))) {
          clips.push(clip);
          continue;
        }

        if (force || forceClips || !(await exists(stillPath))) {
          console.log(`  首帧 ${room.id}/${name}…`);
          const baseName = await uploadImage(basePath, host, port);
          const png = await runTemplate(
            'image_qwen_image_2_1_image_edit',
            {
              '470.image': baseName,
              '475.image': charName,
              '459.prompt': editPrompt(room, look, action),
              '459.negative_prompt': NEGATIVE_PROMPT,
              '459.switch_1': 'false',
              '459.steps': '25',
            },
            { host, port, timeout: 2400 },
          );
          await writeFile(stillPath, png);
          console.log('    →', stillPath);
        }

        if (framesOnly) {
          clips.push(clip);
          continue;
        }

        if (force || forceClips || !(await exists(videoPath))) {
          console.log(`  视频 ${room.id}/${name}…`);
          if (force || forceClips || !(await exists(rawVideo))) {
            const frame = await uploadImage(stillPath, host, port);
            const env = await runTemplateEnvelope(
              'video_minimax_h3_i2v',
              {
                '114.image': frame,
                '105.prompt': videoPrompt(room, look, action),
                '115.aspect_ratio': ASPECT,
                '115.megapixels': MEGAPIXELS,
              },
              { host, port, timeout: 3600 },
            );
            const outputs = env?.data?.outputs || [];
            if (!outputs.length) throw new Error(`没有产物：${room.id}/${name}`);
            const first = outputs[0];
            const url = typeof first === 'string' ? first : first.url;
            const buf = await fetchBinary(url);
            await writeFile(rawVideo, buf);
          }
          compressVideo(rawVideo, videoPath);
          extractPoster(rawVideo, posterPath);
          console.log('    →', videoPath);
        }

        clips.push(clip);
      }
      if (!clips.length) continue;
      looks.push({
        id: look.id,
        label: look.label,
        period: look.id,
        clips,
      });
    }

    await writeManifest(room, looks);
  }
}

await main();
