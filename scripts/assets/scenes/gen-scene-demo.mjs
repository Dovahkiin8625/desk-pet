// 「家」场景页签的美术 demo：静态场景图 vs 图生视频。
//
// 目的不是产出正式素材，是让「静态够不够 / 视频值不值」有个能看的对比。
//
//   路线 A（生成静态）：starry.png 作场景底图，qwen image 2.1 改图把 Miya 放进去
//   路线 B（生成视频）：A 的输出当首帧，minimax H3 图生视频
//
//   node scripts/video/gen-scene-demo.mjs              # A + B
//   node scripts/video/gen-scene-demo.mjs --skip-video
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'tmp', 'scene');

const SCENE_SRC = join(ROOT, 'assets', 'backgrounds', 'starry.png');
const CHAR_SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar-full.png');

const EDIT_PROMPT = [
  'Put the girl from the second image into the scene of the first image, standing in the foreground,',
  'full body, facing the viewer. Turn the starry sky into a cosy loft room open to the night:',
  'a warm wooden floor, a large open window or terrace looking onto the stars, a paper lantern',
  'and a small lamp casting warm light, a low table with a teacup, cushions and a bookshelf.',
  'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
  'white shorts, white socks, holding a small white cat plush toy.',
  'Painterly anime illustration, soft warm interior light against the deep blue starry sky, gentle bokeh.',
].join(' ');

const VIDEO_PROMPT = [
  'The camera slowly pushes in.',
  'Her long white hair and the loose sleeves of her sweater sway gently in a soft breeze.',
  'She blinks, tilts her head slightly and smiles; the white cat plush in her arms shifts a little.',
  'The starry sky beyond the window twinkles slowly, the lantern and lamp light flicker softly,',
  'dust motes drift through the beam of warm light.',
  'The scene stays continuous for the whole shot, no cuts, no new objects appear.',
].join(' ');

async function runRouteA(host, port, stillPath) {
  console.log('上传素材…');
  const sceneName = await uploadImage(SCENE_SRC, host, port);
  const charName = await uploadImage(CHAR_SRC, host, port);

  console.log('路线 A：qwen image 2.1 改图（静态场景）…');
  const still = await runTemplate(
    'image_qwen_image_2_1_image_edit',
    {
      '470.image': sceneName,
      '475.image': charName,
      '459.prompt': EDIT_PROMPT,
      '459.negative_prompt': 'blurry, deformed hands, extra limbs, text, watermark, green screen',
      '459.switch_1': 'false',
      '459.steps': '25',
    },
    { host, port, timeout: 1200 },
  );
  await writeFile(stillPath, still);
  console.log('静态场景：', stillPath, still.length, '字节');
}

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  await mkdir(OUT, { recursive: true });

  const stillPath = join(OUT, 'scene-static.png');
  if (!process.argv.includes('--force')) {
    try {
      await readFile(stillPath);
      console.log('静态场景已存在，跳过路线 A（--force 可重跑）');
    } catch {
      await runRouteA(host, port, stillPath);
    }
  } else {
    await runRouteA(host, port, stillPath);
  }

  if (process.argv.includes('--skip-video')) return;

  console.log('路线 B：minimax H3 图生视频…');
  const firstFrame = await uploadImage(stillPath, host, port);
  const env = await runTemplateEnvelope(
    'video_minimax_h3_i2v',
    {
      '114.image': firstFrame,
      '105.prompt': VIDEO_PROMPT,
      '115.aspect_ratio': '2:3 (Portrait Photo)',
      '115.megapixels': '0.5',
    },
    { host, port, timeout: 1800 },
  );
  const outputs = env?.data?.outputs || [];
  if (!outputs.length) throw new Error('视频跑完了但没有产物');
  const first = outputs[0];
  const url = typeof first === 'string' ? first : first.url;
  const video = await fetchBinary(url);
  const videoPath = join(OUT, 'scene-video.mp4');
  await writeFile(videoPath, video);
  console.log('视频：', videoPath, video.length, '字节');
}

await main();
