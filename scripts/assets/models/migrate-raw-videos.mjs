// 把老的动作原片搬进统一的原片库，并补上生成记录。
//
//   node scripts/assets/models/migrate-raw-videos.mjs [--prune]
//
// 老原片散在 assets/models/miya/<服装>/mp4/<类目>/<名字>.mp4，
// 没有记录，也没法按动作 id 找。现在统一放进
// .assets/models/miya/raw/<服装id>/<动作id>/<版本号>.mp4，
// 旁边写一份 json：当时的提示词与参数。
//
// 提示词是按 prompts.json 重新拼出来的——那套提示词拼法没变过，
// 拼出来的就是当初发出去的那一整段。
//
// --prune：搬完把老的 mp4 目录删掉。
import { access, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pick } from './lib/lang.mjs';
import { buildPrompt, characterLine } from './lib/pipeline.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const MIYA_DIR = join(ROOT, 'assets', 'models', 'miya');
const RAW_DIR = join(ROOT, '.assets', 'models', 'miya', 'raw');
const PRUNE = process.argv.includes('--prune');

const manifest = JSON.parse(await readFile(join(MIYA_DIR, 'avatar.json'), 'utf8'));
const spec = JSON.parse(await readFile(join(ROOT, 'scripts', 'assets', 'models', 'prompts.json'), 'utf8'));

/** 文件时间戳 → 版本号。 */
function versionIdOf(date) {
  const p = (n) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    p(date.getMonth() + 1),
    p(date.getDate()),
    '-',
    p(date.getHours()),
    p(date.getMinutes()),
    p(date.getSeconds()),
  ].join('');
}

/** 一个目录下的所有 mp4，按文件名索引。 */
async function indexMp4(dir) {
  const index = new Map();
  let cats = [];
  try {
    cats = await readdir(dir);
  } catch {
    return index;
  }
  for (const cat of cats) {
    const catDir = join(dir, cat);
    let files = [];
    try {
      files = await readdir(catDir);
    } catch {
      continue;
    }
    for (const file of files) {
      if (!file.endsWith('.mp4')) continue;
      const full = join(catDir, file);
      if (!index.has(file)) index.set(file, full);
    }
  }
  return index;
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** 这套服装在动作片里的样子。 */
function characterOf(outfit, clip) {
  const travel = clip.id.startsWith('travel-');
  return characterLine(pick(outfit.clothes, 'en'), travel, spec, 'en');
}

let moved = 0;
let skipped = 0;
const missing = [];

for (const outfit of manifest.outfits) {
  const index = await indexMp4(join(MIYA_DIR, outfit.dir || outfit.id, 'mp4'));
  const backup = await indexMp4(join(ROOT, '.assets', 'models', 'miya', outfit.dir || outfit.id, 'mp4'));
  for (const [name, file] of backup) {
    if (!index.has(name)) index.set(name, file);
  }

  for (const clip of manifest.clips) {
    const want = `${basename(clip.file).replace(/\.webm$/, '')}.mp4`;
    const source = index.get(want);
    if (!source) {
      missing.push(`${outfit.id}/${clip.id}`);
      continue;
    }
    const info = await stat(source);
    const id = versionIdOf(info.mtime);
    const dir = join(RAW_DIR, outfit.id, clip.id);
    const dest = join(dir, `${id}.mp4`);
    if (await exists(dest)) {
      skipped += 1;
      continue;
    }
    const action = spec.actions[clip.id] || { action: { zh: '', en: '' }, sound: { zh: '', en: '' } };
    const prompt = buildPrompt(spec, action, characterOf(outfit, clip), 'en');
    await mkdir(dir, { recursive: true });
    await copyFile(source, dest);
    await writeFile(
      join(dir, `${id}.json`),
      `${JSON.stringify(
        {
          kind: 'clip',
          outfitId: outfit.id,
          clipId: clip.id,
          prompt,
          action: action.action,
          sound: action.sound,
          seed: 100000 + manifest.clips.indexOf(clip) * 7919,
          params: {
            template: 'video_minimax_h3_i2v',
            aspectRatio: spec.video.aspectRatio,
            megapixels: spec.video.megapixels,
            frames: spec.video.frames,
            fps: spec.video.fps,
          },
          createdAt: info.mtime.toISOString(),
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    moved += 1;
  }

  if (PRUNE) {
    for (const dir of [
      join(MIYA_DIR, outfit.dir || outfit.id, 'mp4'),
      join(ROOT, '.assets', 'models', 'miya', outfit.dir || outfit.id, 'mp4'),
    ]) {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

console.log(`搬入原片库 ${moved} 个，已存在跳过 ${skipped} 个，没有原片 ${missing.length} 个`);
if (missing.length) console.log(missing.join('\n'));
