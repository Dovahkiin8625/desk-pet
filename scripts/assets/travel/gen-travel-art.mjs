// 生成旅游目的地的风景插画：z-image 文生图，一图一目的地。
//
//   node scripts/assets/travel/gen-travel-art.mjs
//   node scripts/assets/travel/gen-travel-art.mjs --id hunan-zhangjiajie
//   node scripts/assets/travel/gen-travel-art.mjs --force
//
// 原始产物留在 .assets/travel/art/，压好的进 assets/travel/art/。
import { access, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { generateOne } from '../lib/zimage.mjs';
import { TRAVEL_PROMPTS } from './prompts.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const OUT = join(ROOT, 'assets', 'travel', 'art');
const RAW = join(ROOT, '.assets', 'travel', 'art');

const HOST = process.env.COMFY_HOST || '127.0.0.1';
const PORT = Number(process.env.COMFY_PORT || 8188);
const ADDR = `${HOST}:${PORT}`;

/** 插画尺寸：横着 4:3。 */
const WIDTH = 1152;
const HEIGHT = 864;

/** 由 id 推一个稳定的种子：同一个 id 每次跑出来的图是一样的。 */
function seedFor(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000000007;
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** PNG 压成 WebP：长边缩到 1280，运行时只读这一份。 */
function toWebp(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      src,
      '-vf',
      "scale='if(gt(iw,ih),1280,-2)':'if(gt(iw,ih),-2,1280)'",
      '-quality',
      '82',
      dest,
    ],
    { encoding: 'utf8' },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 失败：${res.stderr || res.status}`);
}

function parseArgs(argv) {
  const out = { ids: [], force: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--force') out.force = true;
    else if (argv[i] === '--id') out.ids.push(argv[i + 1]);
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const ids = Object.keys(TRAVEL_PROMPTS).filter(
    (id) => !args.ids.length || args.ids.includes(id),
  );
  let done = 0;
  await mkdir(OUT, { recursive: true });
  await mkdir(RAW, { recursive: true });
  for (const id of ids) {
    const out = join(OUT, `${id}.webp`);
    if (!args.force && (await exists(out))) {
      console.log(`${id} 已有，跳过`);
      done += 1;
      continue;
    }
    console.log(`${id} 出图…`);
    const png = await generateOne(ADDR, TRAVEL_PROMPTS[id], seedFor(id), WIDTH, HEIGHT);
    const raw = join(RAW, `${id}.png`);
    await writeFile(raw, png);
    toWebp(raw, out);
    done += 1;
    console.log(`  → ${out}（${done}/${ids.length}）`);
  }
  console.log('旅游插画完成');
}

await main();
