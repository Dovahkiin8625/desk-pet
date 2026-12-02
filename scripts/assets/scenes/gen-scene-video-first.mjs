// 「家」页签的视频优先 demo：3:2 横版、人物拉近、分辨率拉高。
//
//   node scripts/video/gen-scene-video-first.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'tmp', 'scene');

const BASE = join(OUT, 'base-3x2.png');
const CHAR = join(OUT, 'miya-medium.png');

const SHOTS = [
  {
    id: 'tea',
    still: 'The girl from the second image is now in the room of the first image. Medium shot from the waist up, she stands in the right third of the frame, turned three-quarters toward the open window, holding a warm mug with both hands at her chest, calm half-smile, eyes on the stars. The room reads clearly: wooden floor, warm paper lantern, low table, bookshelf on the left, the big open window with the deep blue starry night. Painterly anime illustration, cinematic, warm interior key light against the cold blue starfield, shallow depth of field, film still, 35mm.',
    video: 'Single continuous cinematic shot. She lifts the mug slightly, breathes, steam curls up from the cup, her long white hair and the loose sleeve of her sweater drift in a faint breeze, she blinks and her smile deepens, then she turns her eyes to the window. The paper lantern flickers warmly, the stars outside twinkle and drift, warm rim light on her hair, slow subtle push-in on her face. Shallow depth of field, film grain, steady camera, no cuts.',
  },
  {
    id: 'shelf',
    still: 'The girl from the second image is now in the room of the first image. Medium shot from the waist up, she stands at a wooden bookshelf on the left side of the frame, reaching up to place a book on the top shelf, one arm raised, looking up at the shelf. The room reads clearly: warm paper lantern, low table with a teacup, the big open window with the deep blue starry night on the right. Painterly anime illustration, cinematic, warm interior key light against the cold blue starfield, shallow depth of field, film still, 35mm.',
    video: 'Single continuous cinematic shot. She slides the book onto the shelf, her arm lowers, she brushes her hair back, she turns her head toward the window and smiles. Her long white hair and loose sleeves drift in a faint breeze, the paper lantern flickers warmly, the stars outside twinkle and drift, warm rim light on her hair, slow subtle push-in. Shallow depth of field, film grain, steady camera, no cuts.',
  },
];

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  await mkdir(OUT, { recursive: true });

  const baseName = await uploadImage(BASE, host, port);
  const charName = await uploadImage(CHAR, host, port);

  for (const shot of SHOTS) {
    console.log(`首帧 ${shot.id}…`);
    const still = await runTemplate(
      'image_qwen_image_2_1_image_edit',
      {
        '470.image': baseName,
        '475.image': charName,
        '459.prompt': shot.still,
        '459.negative_prompt': 'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting, cartoon',
        '459.switch_1': 'false',
        '459.steps': '25',
      },
      { host, port, timeout: 1200 },
    );
    const stillPath = join(OUT, `first-${shot.id}.png`);
    await writeFile(stillPath, still);
    console.log('  首帧：', stillPath);

    console.log(`  视频 ${shot.id}…`);
    const frame = await uploadImage(stillPath, host, port);
    const env = await runTemplateEnvelope(
      'video_minimax_h3_i2v',
      {
        '114.image': frame,
        '105.prompt': shot.video,
        '115.aspect_ratio': '3:2 (Photo)',
        '115.megapixels': '1',
      },
      { host, port, timeout: 1800 },
    );
    const outputs = env?.data?.outputs || [];
    if (!outputs.length) throw new Error(`没有产物：${shot.id}`);
    const first = outputs[0];
    const url = typeof first === 'string' ? first : first.url;
    const buf = await fetchBinary(url);
    const videoPath = join(OUT, `house-${shot.id}.mp4`);
    await writeFile(videoPath, buf);
    console.log('  视频：', videoPath, buf.length, '字节');
  }
}

await main();
