// 从 assets/models/miya/default/avatar.png 生成面板与成长页用的头像。
//
// 源图是 1088×1920 的全身渲染图（绿幕底）。头像要的是**头**：
// 裁一块正方形、抠掉绿幕、缩到 256×256 的透明底 png。
//
// 想换形象照：换掉 avatar.png，按源图里的位置改下面三个比例
// （HEAD_X / HEAD_Y / HEAD_SIZE 都是相对源图尺寸的比例，不是像素）。
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from '../lib/png.js';
import { downsample } from '../icons/gen-icon.mjs';

/** 头在源图里的位置（比例）。 */
const HEAD_X = 0.372; // 左边界
const HEAD_Y = 0.031; // 上边界
const HEAD_SIZE = 0.257; // 正方形的边长（相对宽度）

/** 输出尺寸。 */
const OUT_SIZE = 256;

/** 绿幕判定：绿比红蓝都高出这么多就算绿。 */
const GREEN_EXCESS_MIN = 20;
const GREEN_EXCESS_MAX = 60;

/** 从源图里裁一块正方形。 */
function cropSquare({ width, height, data }, x0, y0, size) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const sy = y0 + y;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < size; x++) {
      const sx = x0 + x;
      if (sx < 0 || sx >= width) continue;
      const s = (sy * width + sx) * 4;
      const d = (y * size + x) * 4;
      out[d] = data[s];
      out[d + 1] = data[s + 1];
      out[d + 2] = data[s + 2];
      out[d + 3] = data[s + 3];
    }
  }
  return { width: size, height: size, data: out };
}

/**
 * 抠绿幕。
 *
 * 硬判绿（绿得过头就整个透明）会在头发边缘留下一圈绿毛刺，
 * 所以按「绿过头多少」给一个过渡：越绿越透明，
 * 同时把绿色从颜色里减掉——半绿的像素留下的是发色，不是绿。
 */
export function keyOutGreen({ width, height, data }) {
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * 4;
    const r = data[s];
    const g = data[s + 1];
    const b = data[s + 2];
    const a = data[s + 3];
    const excess = g - Math.max(r, b);
    if (excess <= GREEN_EXCESS_MIN) {
      out[s] = r;
      out[s + 1] = g;
      out[s + 2] = b;
      out[s + 3] = a;
      continue;
    }
    if (excess >= GREEN_EXCESS_MAX) {
      out[s + 3] = 0;
      continue;
    }
    // 半绿：按比例去掉多余的绿，alpha 同步降下来。
    const t = (excess - GREEN_EXCESS_MIN) / (GREEN_EXCESS_MAX - GREEN_EXCESS_MIN);
    out[s] = r;
    out[s + 1] = Math.max(0, g - excess * t);
    out[s + 2] = b;
    out[s + 3] = Math.round(a * (1 - t));
  }
  return { width, height, data: out };
}

/**
 * 抠白幕。
 *
 * 头像框是**环**：环中间那个洞在抠背景之后还是一块白，
 * 白幕抠掉之后整个环就浮起来了。
 *
 * 光靠「白到什么程度」一刀切会留下两种毛病：
 *   - 环下面那圈**投影**（灰的，不是纯白）留着一块灰云；
 *   - 珠子上那点**高光**（纯白的）被当成背景，珠子上多了个洞。
 *
 * 所以这里按「连通块」分：挨着画面边缘、或者大到占画面一片的近白区域
 * 是背景（小而封闭的近白块是身上的高光，留着）。
 *
 * 背景像素的不透明度按「白幕上有多暗」算：纯白全透，灰影留一点，
 * 影子的浓淡就是它自己的深浅。
 */
export function keyOutWhite({ width, height, data }) {
  /** 近白：最暗的那个通道到这个亮度就算候选。 */
  const NEAR_WHITE = 170;
  /** 灰度（无彩色）：白幕与投影都没有颜色。 */
  const NEAR_GREY = 34;
  /** 这么大一片的近白块当背景（环中间那个洞算在里面）。 */
  const BIG_BLOCK = width * height * 0.08;

  const total = width * height;
  const cand = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const s = i * 4;
    const r = data[s];
    const g = data[s + 1];
    const b = data[s + 2];
    const w = Math.min(r, g, b);
    const chroma = Math.max(r, g, b) - w;
    if (w >= NEAR_WHITE && chroma <= NEAR_GREY) cand[i] = 1;
  }

  // 连通块：找出每一片近白区域，并看它是不是背景。
  const label = new Int32Array(total).fill(-1);
  const stack = [];
  const isBg = new Uint8Array(total);
  for (let start = 0; start < total; start += 1) {
    if (!cand[start] || label[start] !== -1) continue;
    const id = start;
    let size = 0;
    let touchesEdge = false;
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      size += 1;
      const x = i % width;
      const y = (i / width) | 0;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesEdge = true;
      const push = (j) => {
        if (cand[j] && label[j] === -1) {
          label[j] = id;
          stack.push(j);
        }
      };
      if (x > 0) push(i - 1);
      if (x < width - 1) push(i + 1);
      if (y > 0) push(i - width);
      if (y < height - 1) push(i + width);
    }
    if (touchesEdge || size >= BIG_BLOCK) {
      for (let i = 0; i < total; i += 1) if (label[i] === id) isBg[i] = 1;
    }
  }

  const out = Buffer.alloc(total * 4);
  for (let i = 0; i < total; i += 1) {
    const s = i * 4;
    const r = data[s];
    const g = data[s + 1];
    const b = data[s + 2];
    const a = data[s + 3];
    out[s] = r;
    out[s + 1] = g;
    out[s + 2] = b;
    out[s + 3] = a;
    if (!isBg[i]) continue;
    const w = Math.min(r, g, b);
    // 影子的浓淡就是它自己的深浅：纯白全透，灰影留一点。
    out[s + 3] = Math.round(a * ((255 - w) / 255));
  }
  return { width, height, data: out };
}

export async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const MODEL_DIR = join(ROOT, 'assets', 'models', 'miya', 'default');
  const source = decodePng(await readFile(join(MODEL_DIR, 'avatar.png')));

  const size = Math.round(source.width * HEAD_SIZE);
  const x0 = Math.round(source.width * HEAD_X);
  const y0 = Math.round(source.height * HEAD_Y);
  const head = keyOutGreen(cropSquare(source, x0, y0, size));
  const png = encodePng(OUT_SIZE, OUT_SIZE, downsample(head, OUT_SIZE));

  await writeFile(join(MODEL_DIR, 'avatar-head.png'), png);
  console.log(
    `已生成 assets/models/miya/default/avatar-head.png (${OUT_SIZE}x${OUT_SIZE}, ${png.length} 字节)`,
  );
}

// 只有作为入口直接运行时才写文件；被 import 时不应产生副作用。
const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
