// 给一张静态场景图配一条动作视频（minimax H3 图生视频）。
//
//   node scripts/video/gen-scene-video.mjs <首帧.png> "<动作描述>" [输出名]
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBinary, runTemplateEnvelope, uploadImage } from '../lib/comfy-runner.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'tmp', 'scene');

const still = process.argv[2];
const prompt = process.argv[3];
const name = process.argv[4] || 'scene-video';
if (!still || !prompt) throw new Error('用法：gen-scene-video.mjs <首帧> "<动作>" [名字]');

const host = '127.0.0.1';
const port = 8188;
await mkdir(OUT, { recursive: true });

const frame = await uploadImage(still, host, port);
const env = await runTemplateEnvelope(
  'video_minimax_h3_i2v',
  {
    '114.image': frame,
    '105.prompt': prompt,
    '115.aspect_ratio': '2:3 (Portrait Photo)',
    '115.megapixels': '0.5',
  },
  { host, port, timeout: 1800 },
);
const outputs = env?.data?.outputs || [];
if (!outputs.length) throw new Error('没有产物');
const first = outputs[0];
const url = typeof first === 'string' ? first : first.url;
const buf = await fetchBinary(url);
const path = join(OUT, `${name}.mp4`);
await writeFile(path, buf);
console.log(path, buf.length, '字节');
