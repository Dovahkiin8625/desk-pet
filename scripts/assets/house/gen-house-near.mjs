// 「家」场景的宽景+近景变体：房间仍是全景，Miya 站到前景、占画面高度约六成。
//
//   node scripts/video/gen-house-near.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplate, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'tmp', 'scene');
const SCENE_SRC = join(OUT, 'scene-living.png');
const CHAR_SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar-full.png');

const PUT = [
  'Put the girl from the second image into the room of the first image.',
  'She stands in the foreground on the right side of the frame, close to the camera,',
  'full body visible from head to feet, her figure filling about two thirds of the height of the frame,',
  'three-quarter view, holding a warm mug with both hands at her chest, looking toward the window.',
  'The room stays fully visible around and behind her: the sofa, the low table, the bookshelf,',
  'the paper lantern, the big open window with the starry night.',
  'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
  'white shorts, white socks, a small white cat plush tucked under her arm.',
].join(' ');

const VIDEO = [
  'Single continuous cinematic shot. She lifts the mug a little, steam curls up from the cup,',
  'she blinks, breathes, her long white hair and the loose sleeves of her sweater drift in a faint breeze,',
  'she turns her eyes toward the window and smiles softly.',
  'The paper lantern flickers warmly, the stars outside twinkle and drift slowly, warm rim light on her hair,',
  'the camera very slowly pushes in toward her.',
  'Shallow depth of field on her, the room behind stays soft, film grain, steady camera, no cuts.',
].join(' ');

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  await mkdir(OUT, { recursive: true });

  console.log('首帧（宽景 + 前景人物）…');
  const sceneName = await uploadImage(SCENE_SRC, host, port);
  const charName = await uploadImage(CHAR_SRC, host, port);
  const still = await runTemplate(
    'image_qwen_image_2_1_image_edit',
    {
      '470.image': sceneName,
      '475.image': charName,
      '459.prompt': PUT,
      '459.negative_prompt':
        'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting, tiny figure, distant',
      '459.switch_1': 'false',
      '459.steps': '25',
    },
    { host, port, timeout: 1200 },
  );
  const stillPath = join(OUT, 'first-living-near.png');
  await writeFile(stillPath, still);
  console.log('  首帧：', stillPath);

  console.log('  视频…');
  const frame = await uploadImage(stillPath, host, port);
  const env = await runTemplateEnvelope(
    'video_minimax_h3_i2v',
    {
      '114.image': frame,
      '105.prompt': VIDEO,
      '115.aspect_ratio': '3:2 (Photo)',
      '115.megapixels': '1',
    },
    { host, port, timeout: 3600 },
  );
  const outputs = env?.data?.outputs || [];
  if (!outputs.length) throw new Error('没有产物');
  const first = outputs[0];
  const url = typeof first === 'string' ? first : first.url;
  const buf = await fetchBinary(url);
  const videoPath = join(OUT, 'house-living-near.mp4');
  await writeFile(videoPath, buf);
  console.log('  视频：', videoPath, buf.length, '字节');
}

await main();
