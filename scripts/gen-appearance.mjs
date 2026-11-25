// 生成外观素材：形象背景。
//
//   node scripts/gen-appearance.mjs              # 生成缺的
//   node scripts/gen-appearance.mjs --force
//   node scripts/gen-appearance.mjs --only backgrounds
//
// 头像框不在这里——它们走 scripts/gen-frames.mjs（moss 出图）。
// 形象背景是竖幅的一张图，垫在总览页那张全身像后面。
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from './png.js';
import { generateOne } from './zimage.mjs';

/** 形象背景的边长（竖幅 2:3）。 */
const BG_WIDTH = 640;
const BG_HEIGHT = 960;

/** 5 张形象背景。 */
const BACKGROUNDS = Object.freeze([
  {
    id: 'sakura',
    label: '春樱',
    seed: 2301,
    prompt:
      'A tranquil garden under cherry blossom trees, soft pink petals drifting, ' +
      'blurred bokeh background, dreamy pale daylight, painterly, no people',
  },
  {
    id: 'rain',
    label: '雨夜',
    seed: 2302,
    prompt:
      'Rain running down a window at night, blurred city lights beyond, deep blue and ' +
      'warm amber bokeh, moody cinematic, no people',
  },
  {
    id: 'starry',
    label: '星海',
    seed: 2303,
    prompt:
      'A night sky with a milky way and a dense field of stars, deep indigo and faint ' +
      'nebula clouds, quiet and vast, painterly, no people',
  },
  {
    id: 'moss',
    label: '苔穴',
    seed: 2304,
    prompt:
      'The inside of a mossy cave, glowing mushrooms and ferns, emerald green, ' +
      'soft light from above, painterly, no people',
  },
  {
    id: 'sunset',
    label: '黄昏',
    seed: 2305,
    prompt:
      'A quiet rooftop at sunset, warm orange and pink sky over a distant skyline, ' +
      'dreamy haze, painterly, no people',
  },
]);

/** 30 张形象背景。 */
const BG_SET = Object.freeze([
  ['bamboo-rain', '竹雨', 2401, 'a misty bamboo grove in the rain, wet green leaves, droplets falling, soft grey light'],
  ['dune', '沙丘', 2402, 'golden desert dunes at dusk with wind-blown sand, warm hazy horizon'],
  ['library', '书阁', 2403, 'a tall old library with wooden shelves full of books, warm lamp light, dust in the air'],
  ['aurora-field', '极光原野', 2404, 'green and violet aurora over a wide snowy plain, distant pine trees'],
  ['underwater', '深海', 2405, 'deep blue underwater scene with drifting light rays and tiny fish'],
  ['neon-alley', '霓虹巷', 2406, 'a narrow rainy back alley lit by neon signs, puddles reflecting pink and cyan'],
  ['volcano', '火山岩', 2407, 'black volcanic rock with glowing orange cracks, ember sparks in the air'],
  ['snow-mountain', '雪山', 2408, 'a snow-covered mountain peak under a pale blue sky, cold mist below'],
  ['lavender', '薰衣草', 2409, 'rows of lavender flowers in soft purple haze, warm late afternoon light'],
  ['mirror-lake', '镜月', 2410, 'a perfectly still lake reflecting a full moon and scattered stars'],
  ['greenhouse', '温室', 2411, 'a glass greenhouse full of tropical leaves and hanging vines, humid golden light'],
  ['platform', '月台', 2412, 'an empty train platform at dawn, long shadows, distant blue train'],
  ['autumn', '秋林', 2413, 'an autumn forest path covered in orange and red leaves, golden shafts of light'],
  ['reef', '珊瑚礁', 2414, 'a bright coral reef in clear turquoise water, sunlight caustics on the sand'],
  ['fireflies', '萤火', 2415, 'a summer meadow at night with hundreds of fireflies glowing, deep blue sky'],
  ['torii', '鸟居', 2416, 'a red torii gate on a hill at sunrise, misty mountains behind'],
  ['fog-mountain', '雾山', 2417, 'layered mountain ridges fading into thick white fog, ink wash mood'],
  ['cotton', '棉田', 2418, 'a field of white cotton under a bright summer sky, soft fluffy texture'],
  ['clock-tower', '钟楼', 2419, 'an old stone clock tower in the evening, warm light in the clock face'],
  ['cathedral', '彩窗', 2420, 'the interior of a cathedral with stained glass casting colored light on stone'],
  ['terrace', '梯田', 2421, 'green rice terraces on a hillside at dawn, thin layered water mirrors'],
  ['meteor', '流星原', 2422, 'a barren desert plain under a sky full of falling meteors, violet night'],
  ['cloud-sea', '云海', 2423, 'a sea of clouds below a mountain summit at sunrise, golden rim light'],
  ['jellyfish', '水母', 2424, 'glowing translucent jellyfish floating in a dark blue abyss'],
  ['wheat', '麦田', 2425, 'a golden wheat field swaying in the wind, warm summer afternoon'],
  ['castle', '废墟', 2426, 'the ruins of an old stone castle with ivy, overcast sky, quiet mood'],
  ['sakura-tunnel', '樱道', 2427, 'a tunnel of pink cherry blossom branches arching overhead, soft daylight'],
  ['salt-flat', '盐湖', 2428, 'a mirror-like salt flat reflecting a pastel sunrise sky'],
  ['bonsai', '盆景', 2429, 'a quiet zen garden with raked sand and small bonsai trees, soft morning light'],
  ['night-market', '夜市', 2430, 'a lively night market street with paper lanterns and warm glowing stalls'],
]);

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  return process.argv[i + 1] || fallback;
}

/** 一张形象背景：竖幅的一张图，不抠透明。 */
async function makeBackground(item, host) {
  const raw = await generateOne(host, item.prompt, item.seed, BG_WIDTH, BG_HEIGHT);
  const img = decodePng(raw);
  return encodePng(img.width, img.height, img.data);
}

export async function main() {
  const host = argValue('--host', '127.0.0.1:8188');
  const force = process.argv.includes('--force');
  const only = argValue('--only', '').trim();

  const bgDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'backgrounds');
  await mkdir(bgDir, { recursive: true });

  const jobs = [];
  if (!only || only === 'backgrounds') {
    for (const item of BACKGROUNDS) {
      jobs.push({ item, dir: bgDir, make: () => makeBackground(item, host) });
    }
    for (const [id, label, seed, scene] of BG_SET) {
      const item = { id, label, seed, prompt: `${scene}, vertical composition, painterly, no people` };
      jobs.push({ item, dir: bgDir, make: () => makeBackground(item, host) });
    }
  }

  let done = 0;
  let skipped = 0;
  for (const job of jobs) {
    const file = join(job.dir, `${job.item.id}.png`);
    if (!force) {
      try {
        await access(file);
        console.log(`跳过 ${job.item.id}（已存在）`);
        skipped += 1;
        continue;
      } catch {
        /* 没有就生成 */
      }
    }
    try {
      const png = await job.make();
      await writeFile(file, png);
      console.log(`生成 ${job.item.id}（${job.item.label}，${png.length} 字节）`);
      done += 1;
    } catch (err) {
      console.error(`${job.item.id} 生成失败：${err?.message || err}`);
      process.exitCode = 1;
    }
  }
  console.log(`生成 ${done} 张，跳过 ${skipped} 张`);
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
