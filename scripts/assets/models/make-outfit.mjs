// 把一张绿幕全身像变成一整套服装目录。
//
//   node scripts/assets/models/make-outfit.mjs --avatar=tmp/outfit-candidates/<服装id>.png --output=assets/models/miya/<服装id>
//
// 候选图先用 gen-outfit-candidates.mjs 批量出，挑中哪张就把哪张当 --avatar 传进来。
//
// 参数：
//   --avatar=<png>   绿幕全身像，必填。可以是候选图，也可以是已有的 avatar.png。
//   --output=<目录>  产物目录，必填。目录名就是形象 id。
//   --character=<英文服装描述>  这身穿什么（英文），写进动作片与送礼那帧的提示词。
//   --name=<显示名>  清单里的名字，默认用目录名。
//   --style=<风格>   风格标签，只作记录。
//   --unlock=<等级>  解锁等级，默认接在现有服装后面。
//   --only=<id,...>  只出这几条动作片。
//   --skip-video     只出图（头像、全身像），不出动作片。
//   --force          预览图已经存在也重出。
//
// 已有的动作片与预览图直接跳过：中断后重跑同一条命令即可，不会把出好的重做一遍。
// 环境变量：SEED_OFFSET=7919 换一批 seed 重出某几条；COMFY_HOST / COMFY_PORT 指向 ComfyUI。
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';
import { versionId } from './lib/fsutil.mjs';
import { CLIP_RAW_DIR, MIYA_DIR } from './lib/layout.mjs';
import { listRecords, writeRecord } from './lib/records.mjs';
import {
  buildPrompt,
  characterLine,
  editedStill,
  giftPrompt,
  keyOutWebm,
  lockCameraToFirstFrame,
  makeOutfitThumb,
  makePortraitFiles,
  makePreviewGif,
} from './lib/pipeline.mjs';
import { bilingual, pick } from './lib/lang.mjs';
import { GIFT_CLIP_ID } from '../../../src/shared/gifts.js';
import { isSystemAction } from '../../../src/shared/video.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HERE = join(ROOT, 'scripts', 'assets', 'models');
const MANIFEST = join(MIYA_DIR, 'avatar.json');

const HOST = process.env.COMFY_HOST || '127.0.0.1';
const PORT = Number(process.env.COMFY_PORT || 8188);

function arg(name, fallback = '') {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

function has(name) {
  return process.argv.includes(`--${name}`);
}

/** 相对路径按工程根目录算。 */
function dirArg(name, fallback = '') {
  const value = arg(name, fallback);
  if (!value) return '';
  return isAbsolute(value) ? value : join(ROOT, value);
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

// ── 全身像与服装条目 ──────────────────────────────────────────────

const AVATAR = resolve(ROOT, arg('avatar') || '');
const OUT_DIR = dirArg('output');
if (!arg('avatar')) throw new Error('要哪张全身像？加 --avatar=<png>');
if (!arg('output')) throw new Error('产物放哪？加 --output=<目录>');

const OUTFIT_ID = basename(OUT_DIR);
const NAME = arg('name');
const STYLE = arg('style', '');

const spec = JSON.parse(await readFile(join(HERE, 'prompts.json'), 'utf8'));

/** 模型级清单：服装表与动作模板都在这一份里。 */
async function readManifest() {
  return JSON.parse(await readFile(MANIFEST, 'utf8'));
}

/**
 * 候选款式：文件名就是款式 id，描述与名字都在 outfit-candidates.json 里。
 *
 * 拿候选图当全身像时，款式信息跟着图一起走，不用再写一遍。
 */
async function readCandidate() {
  const id = basename(AVATAR).replace(/\.png$/i, '');
  try {
    const cand = JSON.parse(await readFile(join(HERE, 'outfit-candidates.json'), 'utf8'));
    return cand.candidates.find((c) => c.id === id) || null;
  } catch {
    return null;
  }
}

/**
 * 把这套服装登记进模型级清单。
 *
 * 服装只有配置（名字、风格、穿什么、解锁等级），素材在它自己的目录里；
 * 动作是模型级的一份模板，所有服装共用同一套。
 */
async function writeOutfit() {
  const manifest = await readManifest();
  const registered = manifest.outfits.find((o) => o.id === OUTFIT_ID);
  const level =
    Number(arg('unlock', '')) ||
    registered?.unlockLevel ||
    Math.max(0, ...manifest.outfits.map((o) => o.unlockLevel || 0)) + 1;
  const candidate = await readCandidate();
  const row = {
    id: OUTFIT_ID,
    name: NAME || candidate?.name || registered?.name || OUTFIT_ID,
    dir: OUTFIT_ID,
    avatar: `${OUTFIT_ID}/avatar-head.png`,
    portrait: `${OUTFIT_ID}/avatar-full.png`,
    unlockLevel: level,
    style: STYLE || candidate?.style || registered?.style || '',
    clothes: bilingual(arg('character') || candidate?.clothes || registered?.clothes),
  };
  manifest.outfits = manifest.outfits.filter((o) => o.id !== OUTFIT_ID);
  manifest.outfits.push(row);
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return row;
}

// ── 动作片 ────────────────────────────────────────────────────────

const { aspectRatio, megapixels } = spec.video;

async function makeVideos(outfit) {
  const manifest = await readManifest();
  const only = arg('only');
  const picked = only ? new Set(only.split(',')) : null;
  const clips = picked ? manifest.clips.filter((c) => picked.has(c.id)) : manifest.clips;
  // 服装自带的提示词优先：换了衣服，人物设定与送礼那一帧都要跟着改。
  // 没写这身穿什么就用默认那套（奶油色露肩毛衣）。
  const clothes = pick(outfit.clothes, 'en');
  const character = characterLine(clothes, false, spec, 'en');
  // 出门那几片：背上包、挂上相机。
  const travelCharacter = characterLine(clothes, true, spec, 'en');
  const giftEdit = {
    ...spec.giftEdit,
    prompt: giftPrompt(spec, clothes, 'en'),
    negative: pick(spec.giftEdit.negative, 'en'),
  };

  const still = await uploadImage(join(OUT_DIR, 'avatar.png'), HOST, PORT, `miya_${OUTFIT_ID}.png`);

  let done = 0;
  let failed = 0;
  for (const clip of clips) {
    const name = clip.file.replace(/^webm\//, '').replace(/\.webm$/, '');
    const webmPath = join(OUT_DIR, 'webm', `${name}.webm`);
    const rawDir = join(CLIP_RAW_DIR, OUTFIT_ID, clip.id);
    const rawId = versionId();
    const rawPath = join(rawDir, `${rawId}.mp4`);

    // 已经有了就跳过：脚本中断后重跑同一条命令，不会把出好的片子重做一遍。
    if (await exists(webmPath)) {
      done += 1;
      console.log(`[跳过] ${clip.id} ${name}`);
      continue;
    }

    const action = spec.actions[clip.id];
    if (!action) {
      failed += 1;
      console.error(`[缺提示词] ${clip.id}`);
      continue;
    }

    try {
      const isTravel = clip.id.startsWith('travel-');
      const firstFrame =
        clip.id === GIFT_CLIP_ID
          ? await editedStill(giftEdit, still, HOST, PORT, join(ROOT, 'tmp', 'gen'))
          : isTravel
            ? await editedStill(spec.travelEdit, still, HOST, PORT, join(ROOT, 'tmp', 'gen'))
            : still;
      const prompt = buildPrompt(spec, action, isTravel ? travelCharacter : character, 'en');
      // seed 从完整清单里的序号算，--only 筛过之后也还是同一条片子的同一个 seed。
      const seed = 100000 + manifest.clips.indexOf(clip) * 7919 + (Number(process.env.SEED_OFFSET) || 0);

      // 机位靠提示词与首尾帧约束，镜头有小幅漂移也不重出。
      const env = await runTemplateEnvelope(
        'video_minimax_h3_i2v',
        {
          '114.image': firstFrame,
          '105.prompt': prompt,
          '105.noise_seed': String(seed),
          '115.aspect_ratio': aspectRatio,
          '115.megapixels': megapixels,
        },
        { host: HOST, port: PORT, timeout: 3600, mutate: lockCameraToFirstFrame },
      );
      const outputs = env?.data?.outputs || [];
      if (!outputs.length) throw new Error('没有产物');
      const url = typeof outputs[0] === 'string' ? outputs[0] : outputs[0].url;

      await mkdir(dirname(rawPath), { recursive: true });
      await writeFile(rawPath, await fetchBinary(url));
      await writeRecord(rawDir, rawId, {
        kind: 'clip',
        outfitId: OUTFIT_ID,
        clipId: clip.id,
        prompt,
        action: action.action,
        sound: action.sound,
        seed,
        params: {
          template: 'video_minimax_h3_i2v',
          aspectRatio,
          megapixels,
          frames: spec.video.frames,
          fps: spec.video.fps,
        },
        createdAt: new Date().toISOString(),
      });
      await mkdir(dirname(webmPath), { recursive: true });
      await keyOutWebm(spec, rawPath, webmPath);
      done += 1;
      console.log(`[${done}/${clips.length}] ${clip.id} ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`[失败] ${clip.id}: ${err?.message || err}`);
    }
  }
  console.log(`动作片完成 ${done}，失败 ${failed}`);
}

// ── 动作预览图 ────────────────────────────────────────────────────

async function makePreviews() {
  const manifest = await readManifest();
  const outDir = join(OUT_DIR, 'preview');
  await mkdir(outDir, { recursive: true });

  let made = 0;
  for (const clip of manifest.clips) {
    // 系统内置动作不进动作表，preview 里也不给它留图。
    if (isSystemAction(clip)) continue;
    const raws = await listRecords(join(CLIP_RAW_DIR, OUTFIT_ID, clip.id), '.mp4');
    const webm = join(OUT_DIR, clip.file);
    const source = raws.length ? { file: raws[0].file, key: 'raw' } : existsSync(webm) ? { file: webm, key: 'black' } : null;
    if (!source) {
      console.warn(`跳过 ${clip.id}：找不到素材`);
      continue;
    }
    // 已经有预览图就跳过：改了动作视频想重出，加 --force。
    if (!has('force') && existsSync(join(outDir, `${clip.id}.gif`))) {
      console.log(`[跳过] ${clip.id}`);
      continue;
    }
    await makePreviewGif(source.file, source.key, join(outDir, `${clip.id}.gif`));
    made += 1;
    process.stdout.write(`[${made}/${manifest.clips.length}] ${clip.id}\n`);
  }
  await writeFile(
    join(outDir, 'README.md'),
    [
      '# 动作预览图',
      '',
      '由 `scripts/assets/models/make-outfit.mjs` 生成：把动作视频截成几帧，抠掉绿幕后缩成小图存成 GIF。',
      '改了动作视频之后重跑一次脚本即可（加 --force 覆盖已有的）。',
      '',
    ].join('\n'),
    'utf8',
  );
  console.log(`预览图 ${made} 张`);
}

// ── 主流程 ────────────────────────────────────────────────────────

async function main() {
  if (!(await exists(AVATAR))) throw new Error(`找不到全身像：${AVATAR}`);

  await mkdir(OUT_DIR, { recursive: true });
  const avatarPath = join(OUT_DIR, 'avatar.png');
  if (resolve(AVATAR) !== resolve(avatarPath)) await copyFile(AVATAR, avatarPath);
  const outfit = await writeOutfit();
  console.log(`[1/4] 全身像与服装设定 ${OUTFIT_ID}（Lv${outfit.unlockLevel}）`);

  await makePortraitFiles(join(OUT_DIR, 'avatar.png'), OUT_DIR);
  await makeOutfitThumb(join(OUT_DIR, 'avatar-full.png'), join(OUT_DIR, 'outfit-thumb.png'));
  console.log('[2/4] 头像与全身像');

  if (!has('skip-video')) {
    await makeVideos(outfit);
    console.log('[3/4] 动作片');
    await makePreviews();
    console.log('[4/4] 预览图');
  } else {
    console.log('[3/4] 跳过动作片');
    console.log('[4/4] 跳过预览图');
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exitCode = 1;
});
