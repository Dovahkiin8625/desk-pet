// 按已生成的片段写新形象的清单（avatar.json）与解锁规则。
//
//   node scripts/model/write-manifest.mjs --model=miya_v2 --src=miya
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const SRC_ID = arg('src', 'miya');
const MODEL_ID = arg('model', 'miya_new');
const SRC_DIR = join(ROOT, 'assets', 'models', SRC_ID);
const MODEL_DIR = join(ROOT, 'assets', 'models', MODEL_ID);

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

const source = JSON.parse(await readFile(join(SRC_DIR, 'avatar.json'), 'utf8'));
const clips = [];
const missing = [];
for (const clip of source.clips) {
  const name = clip.file.replace(/^webm\//, '').replace(/\.webm$/, '');
  if (await exists(join(MODEL_DIR, 'webm', `${name}.webm`))) clips.push(clip);
  else missing.push(clip.id);
}

const manifest = { ...source, id: MODEL_ID, name: arg('name', MODEL_ID), clips };
await mkdir(MODEL_DIR, { recursive: true });
await writeFile(join(MODEL_DIR, 'avatar.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
await copyFile(join(SRC_DIR, 'unlock.json'), join(MODEL_DIR, 'unlock.json'));

console.log(`写入 ${clips.length} 个片段，缺 ${missing.length} 个`);
if (missing.length) console.log(missing.join(' '));
