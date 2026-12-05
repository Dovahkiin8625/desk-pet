// 体检一批动作片段：尺寸、背景绿、主体有没有被裁掉。
//
//   node scripts/assets/models/check-clips.mjs --model=miya/miya_new
//
// 判据：
//   - 尺寸必须与 prompts.json 里写的一致；
//   - 绿幕原片四角的像素要够绿（背景没跑偏）；
//   - 透明 WebM 里主体的包围盒要够高（人物被裁成半身或特写时这里会变小）。
//
// 不查镜头漂移：机位由提示词约束，个别片段的镜头有小幅漂移是可接受的。
import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeAlpha, measureFrames } from '../lib/subject.mjs';
import { listRecords } from './lib/records.mjs';
import { CLIP_RAW_DIR } from './lib/layout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const MODEL_ID = arg('model', 'miya/default');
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

/** 四角取样，确认背景是绿的。 */
function cornerGreen(file, w, h) {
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
  if (!buf || buf.length < w * h * 3) return null;
  const at = (x, y) => {
    const i = (y * w + x) * 3;
    return [buf[i], buf[i + 1], buf[i + 2]];
  };
  const corners = [at(2, 2), at(w - 3, 2), at(2, h - 3), at(w - 3, h - 3)];
  return corners.every(([r, g, b]) => g > 120 && g > r + 40 && g > b + 40);
}

const webms = (await walk(join(MODEL_DIR, 'webm'))).filter((f) => f.endsWith('.webm'));
const problems = [];

const manifest = JSON.parse(await readFile(join(ROOT, 'assets', 'models', 'miya', 'avatar.json'), 'utf8'));
const outfitId = MODEL_ID.split('/').pop();
const clipByFile = new Map(
  manifest.clips.filter((c) => c.file).map((c) => [c.file.split('\\').join('/'), c.id]),
);

for (const file of webms) {
  const name = relative(MODEL_DIR, file);
  const { w, h } = probeSize(file);
  if (w !== width || h !== height) problems.push(`${name} 尺寸 ${w}x${h}`);

  const clipId = clipByFile.get(name.split('\\').join('/'));
  const raws = clipId ? await listRecords(join(CLIP_RAW_DIR, outfitId, clipId), '.mp4') : [];
  if (raws.length) {
    const green = cornerGreen(raws[0].file, w, h);
    if (green === false) problems.push(`${name} 背景不是绿的`);
  }

  const decoded = decodeAlpha(file, w, h);
  if (!decoded) {
    problems.push(`${name} 读不出画面`);
    continue;
  }
  const sizes = measureFrames(decoded.buf, w, h, decoded.frames).filter(Boolean);
  if (!sizes.length) {
    problems.push(`${name} 找不到主体`);
    continue;
  }
  const first = sizes[0];
  const bodyRatio = (s) => (s.maxY - s.minY + 1) / h;
  if (bodyRatio(first) < MIN_BODY_RATIO) {
    problems.push(`${name} 主体只占 ${(bodyRatio(first) * 100).toFixed(0)}% 高度（可能被裁小）`);
  }
  }

console.log(`检查 ${webms.length} 个片段，问题 ${problems.length} 个`);
for (const p of problems) console.log(p);
