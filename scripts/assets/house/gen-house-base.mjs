// 把每间房的底图压成运行时能读的那一份。
//
//   node scripts/assets/house/gen-house-base.mjs
//
// 原图是 4K 的 PNG，一张十几 MB，铺在界面上会拖垮窗口。
// 压好的放在 assets/house/<房间>/_base.webp，运行时只读这一份。
import { access, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const HOUSE = join(ROOT, 'assets', 'house');

/** 长边缩到 1280，够铺满房间那点画面。 */
const LONG_EDGE = 1280;

/**
 * 底图的比例要和房间里的动作片一样。
 *
 * 动作片是 896×576，底图原图却是 3840×2160，直接铺上去上下会多出两条灰边。
 * 所以先按动作片的比例把宽裁掉，再缩。
 */
const CLIP_RATIO = 896 / 576;

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** PNG 裁成动作片的比例后压成 WebP。 */
function toWebp(src, dest) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      src,
      '-vf',
      `crop='min(iw,ih*${CLIP_RATIO})':'ih',scale='if(gt(iw,ih),${LONG_EDGE},-2)':'if(gt(iw,ih),-2,${LONG_EDGE})'`,
      '-c:v',
      'libwebp',
      '-q:v',
      '82',
      dest,
    ],
    { encoding: 'utf8' },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 压图失败：${res.stderr?.slice(-400)}`);
}

const rooms = (await readdir(HOUSE, { withFileTypes: true }))
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

for (const room of rooms) {
  const src = join(HOUSE, room, '_base.png');
  const dest = join(HOUSE, room, '_base.webp');
  if (!(await exists(src))) continue;
  await mkdir(join(HOUSE, room), { recursive: true });
  toWebp(src, dest);
  console.log(`底图 ${room} → assets/house/${room}/_base.webp`);
}
