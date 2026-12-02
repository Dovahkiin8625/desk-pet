// 「家」场景页签的 demo：静态图能不能让 Miya 在场景里**做事**。
//
// 做法：先从 starry.png 改出「空房间」（不出现角色），再拿这张空房间
// 当底图，反复用「空房间 + Miya 立绘」改出同一个房间里的不同瞬间。
// 房间一致，才像「同一个家里的不同一刻」。
//
//   node scripts/video/gen-scene-moments.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTemplate, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'tmp', 'scene');
const SCENE_SRC = join(ROOT, 'assets', 'backgrounds', 'starry.png');
const CHAR_SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar-full.png');

const ROOM_PROMPT = [
  'Turn the starry sky into a cosy loft room open to the night: a warm wooden floor,',
  'a large open window or terrace looking onto the stars, a paper lantern and a small lamp',
  'casting warm light, a low table with a teacup, a linen sofa with cushions, a bookshelf,',
  'a small potted plant on the windowsill. No people, empty room, painterly anime illustration,',
  'soft warm interior light against the deep blue starry sky, gentle bokeh.',
].join(' ');

const MOMENTS = [
  ['read', 'The girl from the second image is sitting on the linen sofa in the room, curled up reading an open book, legs tucked under her, a cup of tea on the low table beside her, warm lamplight on her face.'],
  ['water', 'The girl from the second image is standing at the windowsill in the room, watering the small potted plant with a small watering can, seen from behind and slightly to the side, her long white hair falling down her back.'],
  ['nap', 'The girl from the second image is dozing on the sofa in the room, lying on her side with her head on a cushion, the white cat plush tucked beside her, blanket over her legs, night sky and warm lamp.'],
];

async function edit(host, port, sceneName, charName, prompt) {
  return runTemplate(
    'image_qwen_image_2_1_image_edit',
    {
      '470.image': sceneName,
      '475.image': charName,
      '459.prompt': prompt,
      '459.negative_prompt': 'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen',
      '459.switch_1': 'false',
      '459.steps': '25',
    },
    { host, port, timeout: 1200 },
  );
}

async function main() {
  const host = '127.0.0.1';
  const port = 8188;
  await mkdir(OUT, { recursive: true });

  const sceneName = await uploadImage(SCENE_SRC, host, port);
  const charName = await uploadImage(CHAR_SRC, host, port);

  console.log('空房间…');
  const room = await edit(host, port, sceneName, charName, ROOM_PROMPT);
  const roomPath = join(OUT, 'room-empty.png');
  await writeFile(roomPath, room);
  console.log('房间：', roomPath);

  const roomUploaded = await uploadImage(roomPath, host, port);
  for (const [id, prompt] of MOMENTS) {
    console.log(`瞬间 ${id}…`);
    const img = await edit(host, port, roomUploaded, charName, prompt);
    const p = join(OUT, `moment-${id}.png`);
    await writeFile(p, img);
    console.log('  →', p);
  }
}

await main();
