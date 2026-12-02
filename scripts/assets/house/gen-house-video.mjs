// 生成「家」页签的场景视频。
//
//   每个房间：1 张 moss 全景底图（同一机位，白天与夜晚共用）
//   每个时段：qwen 改图（改光 + 放 Miya 到前景）→ H3 图生视频
//
//   白天与夜晚之间只改光，**机位不变**：底图共用，qwen 提示词写死
//   "camera position, framing, angle and lens exactly as in the first image"，
//   i2v 提示词写死"the camera is completely locked off"。
//
//   node scripts/video/gen-house-video.mjs                    # 全部
//   node scripts/video/gen-house-video.mjs --room living      # 只做客厅
//   node scripts/video/gen-house-video.mjs --actions water,rake   # 只做这几个动作
//   node scripts/video/gen-house-video.mjs --force            # 重跑已有的
//   node scripts/video/gen-house-video.mjs --force-clips      # 只重做片子，底图不动
//   node scripts/video/gen-house-video.mjs --frames-only      # 只出首帧
//
// 产物只有两类进仓库：压过的 mp4 与它的原图 png（原图就是视频的第一帧）。
// 底图（base.png）与未压缩的原始视频留在 tmp/——它们是生成过程的中间物。
import { spawnSync } from 'node:child_process';
import { access, copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'assets', 'house');
const WORK = join(ROOT, 'tmp', 'house');
const PLAN = join(ROOT, 'scripts', 'assets', 'house', 'house-plan.json');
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
 *
 * 机器内存紧张时 ffmpeg 会被系统直接杀掉（stderr 是空的），
 * 所以失败重试几次——重试时内存通常已经腾出来了。
 */
function compressVideo(src, dest) {
  for (let attempt = 1; ; attempt++) {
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

/** 片子 id 是「时段--动作」，后半截就是计划里的动作 id。 */
function actionIdOf(lookId, clipId) {
  const prefix = `${lookId}--`;
  return clipId.startsWith(prefix) ? clipId.slice(prefix.length) : '';
}

function editPrompt(room, look, action) {
  /** 同一档里两张底图的机位不同，光的方向也可能不一样：lights 按底图序号给光。 */
  const light = action.light || look.lights?.[String(action.base || 1)] || look.light;
  return [
    'Put the girl from the second image into the room of the first image.',
    action.place,
    light,
    room.lightNote || '',
    'Her size is correct for an adult woman standing in this room: the furniture around her is',
    'normal sized, she is the same height as the furniture would suggest, and she is not larger',
    'than the objects beside her.',
    'Light her with the light of the room: the same direction, colour and softness, so her skin,',
    'hair and clothes carry the highlights and shadows of that light, and she casts a soft shadow',
    'on the floor where she stands.',
    'Keep the camera position, framing, angle and lens exactly as in the first image, and keep the',
    'furniture and the layout of the room unchanged — change only the light.',
    'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
    'white shorts, white socks.',
  ].join(' ');
}

/** 首帧的负面提示词：挡掉比例失调和「贴纸感」。 */
const NEGATIVE_PROMPT = [
  'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting,',
  'tiny figure, distant, different camera angle, changed room, water on the ground, water spilling',
  'on the floor, oversized person, person larger than the furniture, cut off at the bottom of the frame,',
  'pasted cutout, harsh studio lighting on the person, mismatched lighting on the person',
].join(' ');

function videoPrompt(room, look, action) {
  const motion = look.motion || 'the light shifts very gently';
  return [
    'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.',
    '',
    'integrated_multimodal_description: [Shot 1] 2D-animated, painterly anime illustration with fine film grain.',
    'A static wide shot holds the whole room exactly as it is framed in <Picture 1>, with the camera locked off:',
    'fixed position, fixed angle, fixed focal length, no pan, no tilt, no zoom, no camera movement at all for the',
    'entire shot. The girl keeps her appearance and her clothing from <Picture 1> exactly: long white hair,',
    'amber eyes, cream knit off-shoulder sweater, white shorts, white socks, with the small white cat plush',
    'beside her. Her size stays the same relative to the furniture as in <Picture 1>, and she is lit by the',
    'light of the room, so her skin, hair and clothes carry the highlights and shadows of that light.',
    `[0s-5s] ${action.act}`,
    `${motion}. Her long white hair and the loose sleeves of her sweater drift gently, she blinks and breathes.`,
    'The framing, the furniture and the room never change.',
    '',
    `overall_soundscape: ${room.soundscape} ${action.sound}`,
    '',
    'non_diegetic_music: N/A',
  ].join('\n');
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
      /**
       * 计划里还要的动作就是允许的：只跑了一部分（--actions）或中途断了时，
       * 别把先前跑出来的抹掉；计划里已经不要的动作片才丢掉。
       */
      const planned = new Set((room.looks.find((l) => l.id === look.id)?.actions || []).map((a) => a.id));
      const clips = new Map(
        (prev?.clips || [])
          .filter((k) => planned.has(actionIdOf(look.id, k.id)))
          .map((k) => [k.id, k]),
      );
      for (const clip of look.clips) clips.set(clip.id, clip);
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

    /**
     * 一间房可以有好几张底图：第 1 张是 `_base.png`，第 2 张是 `_base2.png`。
     *
     * 底图是「这张片子里的房间长什么样」：同一间房换一张底图就是换了个机位，
     * 所以底图一换，同一间房的机位就和别的片子对不上了。
     * 房间自己的底图放这儿就复用，不再重新生成。
     */
    async function prepareBase(variant) {
      const fileName = variant > 1 ? `_base${variant}.png` : '_base.png';
      const workBase = join(work, variant > 1 ? `base${variant}.png` : 'base.png');
      const localBase = join(dir, fileName);
      if (force || !(await exists(workBase))) {
        if (!force && (await exists(localBase))) {
          await copyFile(localBase, workBase);
          console.log(`底图 ${room.id}#${variant}：用 assets/house/${room.id}/${fileName}`);
        } else {
          const spec = room.bases?.[String(variant)] || {};
          console.log(`底图 ${room.id}#${variant}（moss 全景）…`);
          const png = await runTemplate(
            'image_moss_image_t2i',
            {
              '18.value': spec.scene || room.scene,
              '18.seed': spec.seed ?? room.seed ?? 7700 + room.id.length * 7,
              '19.aspect_ratio': ASPECT,
              '19.megapixels': 1,
            },
            { host, port, timeout: 2400 },
          );
          await writeFile(workBase, png);
          await writeFile(localBase, png);
          console.log('  →', workBase);
        }
      } else {
        console.log(`底图 ${room.id}#${variant} 已存在`);
      }
      return { workBase, localBase };
    }

    /** 这间房要用哪几张底图：动作里写的 base，加上房间自己声明的那几张。 */
    const variants = new Set(Object.keys(room.bases || {}).map(Number));
    for (const look of room.looks) {
      if (onlyLooks.length && !onlyLooks.includes(look.id)) continue;
      for (const action of look.actions) {
        if (onlyActions.length && !onlyActions.includes(action.id)) continue;
        variants.add(action.base || 1);
      }
    }
    const bases = new Map();
    for (const variant of [...variants].sort((a, b) => a - b)) {
      bases.set(variant, await prepareBase(variant));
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
        const variant = action.base || 1;
        const basePath = bases.get(variant).workBase;
        const stillPath = join(work, `${name}.png`);
        const imagePath = join(dir, `${name}.png`);
        const rawVideo = join(work, `${name}.raw.mp4`);
        const videoPath = join(dir, `${name}.mp4`);
        const posterPath = join(dir, `${name}.jpg`);
        const clip = {
          id: name,
          label: action.label,
          video: `house/${room.id}/${name}.mp4`,
          image: `house/${room.id}/${name}.png`,
        };

        // 片子已经在就不用重做——改名过来的老片子靠这条跳过。
        if (!force && !forceClips && (await exists(videoPath))) {
          // 原图不在这儿就拿封面顶着：原图只跟视频一起落盘，保证两者是同一张。
          if (!(await exists(imagePath)) && (await exists(posterPath))) {
            clip.image = `house/${room.id}/${name}.jpg`;
          }
          clips.push(clip);
          continue;
        }

        if (force || forceClips || !(await exists(stillPath))) {
          console.log(`  首帧 ${room.id}/${name}…`);
          /** 上传的名字要带房间和底图序号，否则两个房间的底图会互相覆盖。 */
          const baseName = await uploadImage(
            basePath, host, port,
            `base-${room.id}${variant > 1 ? `-${variant}` : ''}.png`,
          );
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
            const frame = await uploadImage(stillPath, host, port, `${room.id}-${name}.png`);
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
          console.log('    →', videoPath);
        }

        // 原图进仓库：清单里的 image 指的就是它。
        await copyFile(stillPath, imagePath);
        // 原图有了，封面就多余了。
        if (await exists(posterPath)) await unlink(posterPath);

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

    /** 只出首帧时不动清单：那时候还没有 mp4，写进去会指向不存在的文件。 */
    if (!framesOnly) await writeManifest(room, looks);
  }
}

await main();
