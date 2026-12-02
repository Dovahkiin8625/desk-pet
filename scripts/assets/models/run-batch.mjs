// 用一张新的绿幕全身像（avatar.png）批量生成一个视频形象的 101 条动作片段。
//
//   node scripts/model/run-batch.mjs --model=miya_v2
//   node scripts/model/run-batch.mjs --model=miya_v2 --only=idle-1,laugh
//
// 可续跑：已经存在的 webm 直接跳过。
// 环境变量：SEED_OFFSET=7919 换一批 seed 重出某几条；COMFY_HOST / COMFY_PORT 指向 ComfyUI。
import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HERE = join(ROOT, 'scripts', 'assets', 'models');
const RAW_DIR = join(ROOT, 'tmp', 'gen', 'raw');

const HOST = process.env.COMFY_HOST || '127.0.0.1';
const PORT = Number(process.env.COMFY_PORT || 8188);

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const SRC_MODEL = arg('src', 'miya');
const MODEL_ID = arg('model', 'miya_new');
const SRC_DIR = join(ROOT, 'assets', 'models', SRC_MODEL);
const MODEL_DIR = join(ROOT, 'assets', 'models', MODEL_ID);

const spec = JSON.parse(await readFile(join(HERE, 'prompts.json'), 'utf8'));
const { width, height, fps, frames, aspectRatio, megapixels } = spec.video;
const { color: keyColor, similarity, blend, screenColor } = spec.keying;

/** 拼一条提示词：固定机位 + 固定构图 + 人物设定 + 动作。 */
function buildPrompt(action, framing) {
  return [
    ...spec.shot.prefix,
    framing,
    spec.character,
    action,
    ...spec.shot.suffix,
  ].join(' ');
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** 抠绿幕并转成透明 WebM（带原声）。 */
function keyOut(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y', '-v', 'error', '-i', src,
      '-vf',
      [
        `fps=${fps}`,
        `trim=duration=${frames / fps}`,
        'setpts=PTS-STARTPTS',
        'format=rgba',
        `chromakey=${keyColor}:${similarity}:${blend}`,
        'despill=type=green:mix=0.7',
      ].join(','),
      '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-row-mt', '1',
      '-crf', '34', '-b:v', '0',
      '-c:a', 'libopus', '-b:a', '64k',
      dest,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 抠像失败：${res.stderr?.slice(-400)}`);
}

/** 存一份绿幕原片：抠掉原片的绿，再铺到标准绿幕上。 */
function screenMp4(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y', '-v', 'error', '-i', src,
      '-filter_complex',
      [
        `[0:v]fps=${fps},trim=duration=${frames / fps},setpts=PTS-STARTPTS,format=rgba,` +
          `chromakey=${keyColor}:${similarity}:${blend},despill=type=green:mix=0.7[fg]`,
        `color=c=${screenColor}:s=${width}x${height}[bg]`,
        '[bg][fg]overlay=shortest=1:format=auto,format=yuv420p[v]',
      ].join(';'),
      '-map', '[v]', '-map', '0:a?',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast',
      '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      dest,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 存原片失败：${res.stderr?.slice(-400)}`);
}

/** 首帧改图：把怀里的猫换成礼物盒。 */
async function giftFrame(still) {
  const giftStill = join(ROOT, 'tmp', 'gen', 'gift-still.png');
  if (!(await exists(giftStill))) {
    const env = await runTemplateEnvelope(
      spec.giftEdit.template,
      {
        '470.image': still,
        '475.image': still,
        '459.prompt': spec.giftEdit.prompt,
        '459.negative_prompt': spec.giftEdit.negative,
        '459.switch_1': 'false',
        '459.steps': '25',
      },
      { host: HOST, port: PORT, timeout: 2400 },
    );
    const first = env?.data?.outputs?.[0];
    if (!first) throw new Error('改图没有产物');
    const url = typeof first === 'string' ? first : first.url;
    await mkdir(dirname(giftStill), { recursive: true });
    await writeFile(giftStill, await fetchBinary(url));
  }
  return uploadImage(giftStill, HOST, PORT, 'miya_gift.png');
}

async function main() {
  const manifest = JSON.parse(await readFile(join(SRC_DIR, 'avatar.json'), 'utf8'));
  const only = process.argv.find((a) => a.startsWith('--only='));
  const picked = only ? new Set(only.slice('--only='.length).split(',')) : null;
  const clips = picked ? manifest.clips.filter((c) => picked.has(c.id)) : manifest.clips;
  const still = await uploadImage(join(MODEL_DIR, 'avatar.png'), HOST, PORT, 'miya.png');
  await mkdir(RAW_DIR, { recursive: true });

  let done = 0;
  let failed = 0;
  for (const clip of clips) {
    const name = clip.file.replace(/^webm\//, '').replace(/\.webm$/, '');
    const webmPath = join(MODEL_DIR, 'webm', `${name}.webm`);
    const mp4Path = join(MODEL_DIR, 'mp4', `${name}.mp4`);
    const rawPath = join(RAW_DIR, `${name}.mp4`);

    if (await exists(webmPath)) {
      done += 1;
      continue;
    }

    const action = spec.actions[clip.id];
    if (!action) {
      failed += 1;
      console.error(`[缺提示词] ${clip.id}`);
      continue;
    }

    try {
      const firstFrame = clip.id === 'gift' ? await giftFrame(still) : still;
      const framingName = spec.perClipFraming?.[clip.id] || 'default';
      const prompt = buildPrompt(action, spec.framing[framingName]);
      const seed = 100000 + clips.indexOf(clip) * 7919 + (Number(process.env.SEED_OFFSET) || 0);

      const env = await runTemplateEnvelope(
        'video_minimax_h3_i2v',
        {
          '114.image': firstFrame,
          '105.prompt': prompt,
          '105.noise_seed': String(seed),
          '115.aspect_ratio': aspectRatio,
          '115.megapixels': megapixels,
        },
        { host: HOST, port: PORT, timeout: 3600 },
      );
      const outputs = env?.data?.outputs || [];
      if (!outputs.length) throw new Error('没有产物');
      const url = typeof outputs[0] === 'string' ? outputs[0] : outputs[0].url;
      await mkdir(dirname(rawPath), { recursive: true });
      await writeFile(rawPath, await fetchBinary(url));

      await mkdir(dirname(mp4Path), { recursive: true });
      await mkdir(dirname(webmPath), { recursive: true });
      screenMp4(rawPath, mp4Path);
      keyOut(rawPath, webmPath);
      done += 1;
      console.log(`[${done}/${clips.length}] ${clip.id} ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`[失败] ${clip.id}: ${err?.message || err}`);
    }
  }
  console.log(`完成 ${done}，失败 ${failed}`);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exitCode = 1;
});
