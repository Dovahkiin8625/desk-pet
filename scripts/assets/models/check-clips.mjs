// 体检一批动作片段：尺寸、背景绿、主体有没有被裁掉。
//
//   node scripts/model/check-clips.mjs --model=miya_v2
//
// 判据：
//   - 尺寸必须是 544×960；
//   - 绿幕原片四角的像素要够绿（背景没跑偏）；
//   - 透明 WebM 里主体的包围盒要够高（人物被裁成半身或特写时这里会变小）。
import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const MODEL_ID = arg('model', 'miya_new');
const MODEL_DIR = join(ROOT, 'assets', 'models', MODEL_ID);
const spec = JSON.parse(await readFile(join(ROOT, 'scripts', 'assets', 'models', 'prompts.json'), 'utf8'));
const { width, height } = spec.video;

/** 主体包围盒高度占比低于这个值，判为「人物被裁小/裁掉」。 */
const MIN_BODY_RATIO = 0.55;

async function walk(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, out);
    else out.push(full);
  }
  return out;
}

function probeSize(file) {
  const res = spawnSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  );
  const [w, h] = String(res.stdout || '').trim().split(',').map(Number);
  return { w, h };
}

/** 取 webm 若干帧的 alpha 包围盒（webm 的 alpha 要用 libvpx-vp9 才解得出来）。 */
function alphaBox(file) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-v', 'error', '-c:v', 'libvpx-vp9', '-i', file,
      '-vf', "select='eq(n\\,10)+eq(n\\,60)+eq(n\\,110)'",
      '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
    ],
    { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 },
  );
  const buf = res.stdout;
  if (!buf || !buf.length) return null;
  const frameSize = width * height * 4;
  const frames = Math.floor(buf.length / frameSize);
  if (!frames) return null;
  let minY = height;
  let maxY = -1;
  for (let f = 0; f < frames; f += 1) {
    for (let y = 0; y < height; y += 1) {
      let rowHas = false;
      for (let x = 0; x < width; x += 1) {
        if (buf[f * frameSize + (y * width + x) * 4 + 3] > 16) {
          rowHas = true;
          break;
        }
      }
      if (rowHas) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxY < 0) return { ratio: 0, minY: -1, maxY: -1 };
  return { ratio: (maxY - minY + 1) / height, minY, maxY };
}

/** 四角取样，确认背景是绿的。 */
function cornerGreen(file) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-v', 'error', '-i', file,
      '-vf', "select='eq(n\\,30)'", '-fps_mode', 'passthrough',
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ],
    { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 },
  );
  const buf = res.stdout;
  if (!buf || buf.length < width * height * 3) return null;
  const at = (x, y) => {
    const i = (y * width + x) * 3;
    return [buf[i], buf[i + 1], buf[i + 2]];
  };
  const corners = [at(2, 2), at(width - 3, 2), at(2, height - 3), at(width - 3, height - 3)];
  return corners.every(([r, g, b]) => g > 120 && g > r + 40 && g > b + 40);
}

const webms = (await walk(join(MODEL_DIR, 'webm'))).filter((f) => f.endsWith('.webm'));
const problems = [];

for (const file of webms) {
  const name = relative(MODEL_DIR, file);
  const { w, h } = probeSize(file);
  if (w !== width || h !== height) problems.push(`${name} 尺寸 ${w}x${h}`);

  const mp4 = join(MODEL_DIR, 'mp4', name.replace(/\.webm$/, '.mp4'));
  const green = cornerGreen(mp4);
  if (green === false) problems.push(`${name} 背景不是绿的`);

  const box = alphaBox(file);
  if (!box) problems.push(`${name} 读不出画面`);
  else if (box.ratio < MIN_BODY_RATIO) problems.push(`${name} 主体只占 ${(box.ratio * 100).toFixed(0)}% 高度（可能被裁小）`);
}

console.log(`检查 ${webms.length} 个片段，问题 ${problems.length} 个`);
for (const p of problems) console.log(p);
