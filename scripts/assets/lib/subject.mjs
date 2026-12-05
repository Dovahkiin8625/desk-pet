// 从透明帧里量主体：包围盒、剪影面积、头宽、头的位置。
import { spawnSync } from 'node:child_process';

const ALPHA_THRESHOLD = 16;

/**
 * 解一段透明帧，逐帧量主体。
 * @returns {Array<{minX,maxX,minY,maxY,area,headW,headCx,headCy,cropped}>}
 */
export function measureFrames(buf, w, h, frameCount) {
  const frameSize = w * h * 4;
  const out = [];
  for (let f = 0; f < frameCount; f += 1) {
    out.push(measureFrame(buf.subarray(f * frameSize, (f + 1) * frameSize), w, h));
  }
  return out;
}

function measureFrame(pix, w, h) {
  const rowLo = new Int32Array(h);
  const rowHi = new Int32Array(h);
  const rowRun = new Int32Array(h);
  const rowMid = new Int32Array(h);
  const rowCount = new Int32Array(h);
  for (let y = 0; y < h; y += 1) {
    let lo = w;
    let hi = -1;
    let count = 0;
    let best = 0;
    let bestMid = 0;
    let cur = 0;
    let curMid = 0;
    for (let x = 0; x < w; x += 1) {
      if (pix[(y * w + x) * 4 + 3] > ALPHA_THRESHOLD) {
        count += 1;
        if (x < lo) lo = x;
        hi = x;
        cur += 1;
        if (cur === 1) curMid = x;
        if (cur > best) {
          best = cur;
          bestMid = curMid + Math.floor(cur / 2);
        }
      } else {
        cur = 0;
      }
    }
    rowLo[y] = lo;
    rowHi[y] = hi;
    rowCount[y] = count;
    rowRun[y] = best;
    rowMid[y] = bestMid;
  }

  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  let area = 0;
  for (let y = 0; y < h; y += 1) {
    area += rowCount[y];
    // 只有寥寥几个像素的行是抠像噪点，不算主体。
    if (rowHi[y] < 0 || rowCount[y] < 3) continue;
    if (rowLo[y] < minX) minX = rowLo[y];
    if (rowHi[y] > maxX) maxX = rowHi[y];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (maxY < 0) return null;

  // 主体顶部那一段里的连续像素宽度当作头的宽度。
  // 取各行的中位数而不是最大值：抬手、抱拳、扶额时手会贴着头连成一片，
  // 最大值会把手臂算进去，中位数只反映头本身。
  const headRows = Math.max(4, Math.round((maxY - minY + 1) * 0.12));
  const runs = [];
  for (let y = minY; y < Math.min(h, minY + headRows); y += 1) runs.push(rowRun[y]);
  runs.sort((a, b) => a - b);
  const headW = runs[Math.floor(runs.length / 2)] || 0;
  let headCx = 0;
  let bestDelta = Infinity;
  for (let y = minY; y < Math.min(h, minY + headRows); y += 1) {
    const delta = Math.abs(rowRun[y] - headW);
    if (delta < bestDelta) {
      bestDelta = delta;
      headCx = rowMid[y];
    }
  }
  if (headW < 8) return null;
  const headCy = minY + headRows / 2;
  return {
    minX,
    maxX,
    minY,
    maxY,
    area,
    headW,
    headCx,
    headCy,
    cropped: minX <= 2 || maxX >= w - 3 || minY <= 2 || maxY >= h - 3,
  };
}

/** 解一段 webm 的透明帧。alpha 必须用 libvpx-vp9 才解得出来。 */
export function decodeAlpha(file, w, h) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-v', 'error', '-c:v', 'libvpx-vp9', '-i', file,
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
    ],
    { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 },
  );
  if (res.status !== 0 || !res.stdout || !res.stdout.length) return null;
  return { buf: res.stdout, frames: Math.floor(res.stdout.length / (w * h * 4)) };
}
