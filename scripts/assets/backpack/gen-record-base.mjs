// 生成唱片的「实物底图」：左边是 CD 盒子，右边是抽出一半的碟片。
//
//   node scripts/assets/backpack/gen-record-base.mjs
//   node scripts/assets/backpack/gen-record-base.mjs --force
//
// 底图只做一张：把封面那块压成纯洋红，之后每张唱片各自把封面贴进去
// （见 gen-record-cases.mjs）。原始产物留在 .assets/backpack/records/。
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runTemplate, uploadImage } from '../lib/comfy-runner.mjs';
import { HOST, PORT, RAW, ROOT, ensureDir, parseArgs } from './lib.mjs';

const DIR = 'records';

/** 构图参考：一张 CD 实物照片。 */
const REF_SRC = join(ROOT, '.assets', '临时素材', '204f3016066f9602288e01b644dd104d.jpg');

const NEGATIVE_PROMPT = [
  'artwork, painting, illustration, picture on the cover,',
  'text, letters, words, barcode numbers, logo, watermark, signature, sticker, price tag,',
  'cd mockup, mockup label, writing on the disc, text on the disc label',
  'blurry, low resolution, jpeg artifacts, distorted, warped, skewed, human hands, people'
].join(' ');

const PROMPT = [
  'Edit <image1> in place.',
  'On the front cover of the CD jewel case, erase the printed album artwork completely and fill the',
  'whole printed artwork area with a perfectly flat uniform solid magenta rectangle, edge to edge,',
  'inside the black plastic frame. The rectangle must have one single flat colour with no picture,',
  'no gradient and no texture.',
  'Delete the white price sticker with the barcode on the top right of the cover and the small blue',
  'oval sticker on the lower left of the cover.',
  'Make the black centre label of the CD disc plain solid black with absolutely no writing on it,',
  'just a small clear hub hole in the middle.',
  'Everything else stays exactly the same: the case, the disc, the clear plastic tray, the dark navy',
  'background, the lighting, the shadows, the shrink wrap, the camera angle.'
].join(' ');

/** 抠背景：BiRefNet 出前景遮罩，取反后当 alpha 贴回原图。 */
const CUT_WORKFLOW = {
  1: { class_type: 'LoadImage', inputs: { image: '' } },
  2: { class_type: 'LoadBackgroundRemovalModel', inputs: { bg_removal_name: 'birefnet.safetensors' } },
  3: { class_type: 'RemoveBackground', inputs: { image: ['1', 0], bg_removal_model: ['2', 0] } },
  4: { class_type: 'InvertMask', inputs: { mask: ['3', 0] } },
  5: { class_type: 'JoinImageWithAlpha', inputs: { image: ['1', 0], alpha: ['4', 0] } },
  6: { class_type: 'SaveImage', inputs: { images: ['5', 0], filename_prefix: 'record-base-cut' } },
};

async function runCutWorkflow(imageName) {
  const nodes = structuredClone(CUT_WORKFLOW);
  nodes[1].inputs.image = imageName;
  const res = await fetch(`http://${HOST}:${PORT}/prompt`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt: nodes }),
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message || '提交失败');
  for (let i = 0; i < 200; i += 1) {
    const hist = await (await fetch(`http://${HOST}:${PORT}/history/${body.prompt_id}`)).json();
    const out = hist[body.prompt_id]?.outputs?.['6']?.images?.[0];
    if (out) return out.filename;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error('抠背景跑完但没出图');
}

async function fetchOutput(filename) {
  const res = await fetch(`http://${HOST}:${PORT}/view?filename=${filename}&type=output`);
  if (!res.ok) throw new Error(`取产物返回 ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const args = parseArgs();
  const rawDir = await ensureDir(join(RAW, DIR));
  const cleanPath = join(rawDir, 'base.clean.png');
  const cutPath = join(rawDir, 'base.cut.png');

  if (!args.force) {
    const { access } = await import('node:fs/promises');
    let done = false;
    try {
      await access(cutPath);
      done = true;
    } catch {
      done = false;
    }
    if (done) {
      console.log('底图已有，跳过');
      return;
    }
  }

  console.log('实物底图…');
  const refName = await uploadImage(REF_SRC, HOST, PORT, 'cd-case-ref.jpg');
  const cleanPng = await runTemplate(
    'image_qwen_image_2_1_image_edit',
    {
      '470.image': refName,
      '475.image': refName,
      '459.prompt': PROMPT,
      '459.negative_prompt': NEGATIVE_PROMPT,
      '459.switch': 'true',
      '459.switch_1': 'false',
      '459.width': '1280',
      '459.height': '832',
      '459.resolution': '2048',
      '459.steps': '25',
    },
    { host: HOST, port: PORT, timeout: 3600 },
  );
  await writeFile(cleanPath, cleanPng);

  console.log('抠背景…');
  const cutName = await uploadImage(cleanPath, HOST, PORT, 'record-base-clean.png');
  await writeFile(cutPath, await fetchOutput(await runCutWorkflow(cutName)));
  console.log(`  → ${cutPath}`);
}

await main();
