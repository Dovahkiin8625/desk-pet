// 生成背包里的二十张写真：背景是 z-image 出的空景，Miya 是 qwen 改图放进去的。
//
//   node scripts/assets/backpack/gen-photos.mjs
//   node scripts/assets/backpack/gen-photos.mjs --id p01
//   node scripts/assets/backpack/gen-photos.mjs --force
//
// 原始产物留在 .assets/backpack/photos/，压好的进 assets/backpack/photos/。
import { access, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runTemplate, uploadImage } from '../lib/comfy-runner.mjs';
import { generateOne } from '../lib/zimage.mjs';
import { PHOTO_PROMPTS } from './prompts.mjs';
import {
  ADDR, HOST, OUT, PORT, RAW, ROOT, ensureDir, parseArgs, seedFor, toJpeg,
} from './lib.mjs';

const DIR = 'photos';
/** 角色的参照图：Miya 的全身立绘。 */
const CHAR_SRC = join(ROOT, 'assets', 'models', 'miya', 'avatar-full.png');

/** 写真的尺寸：竖着 3:4。 */
const WIDTH = 896;
const HEIGHT = 1152;

/** 首帧的负面提示词：挡掉比例失调和「贴纸感」。 */
const NEGATIVE_PROMPT = [
  'blurry, deformed hands, extra limbs, extra fingers, text, watermark, green screen, flat lighting,',
  'tiny figure, distant, different camera angle, changed scene, oversized person, person larger than',
  'the furniture, cut off at the bottom of the frame, pasted cutout, harsh studio lighting on the person,',
  'mismatched lighting on the person, plastic skin, cgi look',
].join(' ');

/** 把 Miya 放进空景里的提示词。 */
function photoPrompt(item) {
  return [
    'Put the girl from the second image into the scene of the first image.',
    item.pose + '.',
    'Her size is correct for an adult woman in this place: she is the same height as the furniture',
    'around her and she is not larger than the objects beside her.',
    'Light her with the light of the scene: the same direction, colour and softness, so her skin, hair',
    'and clothes carry the highlights and shadows of that light, and she casts a soft shadow where she is.',
    'Keep the camera position, framing, angle and lens exactly as in the first image, and keep the',
    'furniture and the layout unchanged.',
    'Keep her exact appearance: long white hair, amber eyes, cream knit off-shoulder sweater,',
    'white shorts, white socks.',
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

async function main() {
  const args = parseArgs();
  const outDir = await ensureDir(join(OUT, DIR));
  const rawDir = await ensureDir(join(RAW, DIR));
  const list = PHOTO_PROMPTS.filter((p) => !args.ids.length || args.ids.includes(p.id));

  for (const item of list) {
    const jpgOut = join(outDir, `${item.id}.jpg`);
    if (!args.force && (await exists(jpgOut))) {
      console.log(`${item.id} 已有，跳过`);
      continue;
    }

    console.log(`${item.id} 背景…`);
    const bgPng = await generateOne(
      ADDR,
      `${item.bg}, empty scene with no people and no figures, cinematic photograph, natural light, film grain`,
      seedFor(item.id, 3),
      WIDTH,
      HEIGHT,
    );
    const rawBg = join(rawDir, `${item.id}.bg.png`);
    await writeFile(rawBg, bgPng);

    console.log(`${item.id} 改图…`);
    const bgName = await uploadImage(rawBg, HOST, PORT, `photo-bg-${item.id}.png`);
    const charName = await uploadImage(CHAR_SRC, HOST, PORT, 'miya-char.png');
    const png = await runTemplate(
      'image_qwen_image_2_1_image_edit',
      {
        '470.image': bgName,
        '475.image': charName,
        '459.prompt': photoPrompt(item),
        '459.negative_prompt': NEGATIVE_PROMPT,
        '459.switch': 'true',
        '459.switch_1': 'false',
        '459.width': String(WIDTH),
        '459.height': String(HEIGHT),
        '459.steps': '25',
      },
      { host: HOST, port: PORT, timeout: 3600 },
    );
    const rawPng = join(rawDir, `${item.id}.png`);
    await writeFile(rawPng, png);
    await toJpeg(rawPng, jpgOut, 1600, 4);
    console.log(`  → ${jpgOut}`);
  }

  console.log('写真完成');
}

await main();
