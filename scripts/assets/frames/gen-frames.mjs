// 生成成长系统的头像框：全框（整环）与半框（底部那道弧）。
//
// 出图走本机 ComfyUI 的官方 moss 模板，用的是带**版面框**的那张
// （image_moss_image_t2i_bboxes）：给模型一个方框，它就只在那块地方画，
// 画出来的东西小、完整、不出血——不然它只会给你画一座占满画面的拱门。
//
// 背景是纯色绿幕：moss 对纯色背景服从得很好，再用色度键抠成透明 PNG。
// 半框不另画：从整环上截下半圈，那道弧就落在头像下方（英雄联盟那种托底）。
//
// 产物是 assets/frames/<id>.png（512×512 透明底），进仓库；
// 运行时只读这些图片，不连 ComfyUI——生成是离线的一次性动作。
//
//   node scripts/avatar/gen-frames.mjs              # 生成缺的
//   node scripts/avatar/gen-frames.mjs --force
//   node scripts/avatar/gen-frames.mjs --only arc-vine
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodePng, encodePng } from '../lib/png.js';
import { downsample } from '../icons/gen-icon.mjs';
import { runTemplate } from '../lib/comfy-runner.mjs';

/** 落盘的边长。 */
const OUT_SIZE = 512;
/** 画面留白：整环占画面的比例。 */
const FILL = 0.94;
/** 每个框最多试几个种子。 */
const MAX_TRIES = 3;
/** 闭合度到多少才算整环。 */
const GOOD_CLOSURE = 0.7;
/** 半框要够宽（占画面的比例）。 */
const GOOD_WIDTH = 0.6;

/**
 * 头像框。
 *
 * kind：full = 完整闭合的整环；half = 只有底部那道弧。
 * key：抠图用的幕布色。画面本身是绿的（翡翠、藤蔓）就用洋红幕，反之绿幕。
 * subject：画什么；其余由下面的模板句拼出。
 */
export const FRAMES = Object.freeze([
  ['arc-vine', '藤花环', 'full', 'green', 8201,
    'green ivy vines, small oak leaves and tiny white daisies, soft watercolor with visible paper grain, loose painterly brushwork'],
  ['arc-moth', '蝶纹环', 'full', 'green', 8202,
    'pale moths, curling poppies and fine gold filigree, art nouveau, delicate ink linework with dusty rose and cream washes'],
  ['arc-phoenix', '朱雀环', 'full', 'green', 8203,
    'plum branches, bamboo leaves and a cinnabar red phoenix, Chinese ink wash, sweeping brush strokes on rice paper'],
  ['arc-pearl', '珠玉环', 'full', 'green', 8204,
    'gold filigree set with pearls and faceted amethyst, baroque jewellery, polished metal highlights'],
  ['arc-crystal', '棱晶环', 'full', 'green', 8205,
    'cut crystal shards and faceted amethyst with pale gold, refracting soft rainbow light, jewel-like'],
  ['arc-ember', '流火环', 'full', 'green', 8206,
    'ember-orange and gold flame feathers curling upward, glowing sparks and embers'],
  ['arc-frost', '霜羽环', 'full', 'green', 8207,
    'frost-white feathers rimed with ice crystals and pale mist, cold blue and silver'],
  ['arc-thorn', '荆棘环', 'full', 'green', 8208,
    'dark thorny brambles interwoven with black feathers, sharp twisted thorns, moody'],
  ['arc-astral', '星轨环', 'full', 'green', 8209,
    'pale blue feathers scattered with tiny stars and fine constellation lines, deep night sky'],
  ['arc-rainbow', '虹羽环', 'full', 'green', 8210,
    'iridescent butterfly wings in violet, teal and gold, fine veins and dew drops'],
  ['arc-jade', '翡玉环', 'full', 'magenta', 8211,
    'translucent jade feathers and carved bamboo with gold wire veins, oriental elegance'],
  ['arc-obsidian', '黑曜环', 'full', 'green', 8212,
    'jagged black obsidian shards with glossy faceted edges and thin gold veins'],
  ['arc-cloud', '云絮环', 'full', 'green', 8213,
    'soft white cloud feathers with pale golden light bleeding through, airy'],
  ['arc-rose', '蔷薇环', 'full', 'green', 8214,
    'climbing roses, thorny stems and velvety petals in deep crimson and blush'],
  ['arc-leviathan', '蛟鳞环', 'full', 'green', 8215,
    'bronze dragon wings and overlapping scales with small horns, eastern fantasy metalwork'],
  ['arc-angel', '天羽环', 'full', 'green', 8216,
    'luminous white and pale gold angel wings, layered soft down feathers, celestial light'],
  ['arc-rune', '符咒环', 'full', 'green', 8217,
    'deep violet feathers etched with glowing golden runes and arcane sigils'],
  ['arc-opal', '琉璃环', 'full', 'green', 8218,
    'swirling opal and abalone shell spirals, pearlescent turquoise and rose'],
  ['arc-sakura', '樱吹雪环', 'full', 'green', 8219,
    'pink cherry blossom branches with a flowing silk ribbon and drifting petals'],
  ['arc-lantern', '宫灯环', 'full', 'green', 8220,
    'traditional Chinese palace lanterns, red silk and gold tassels, warm festive glow'],
  ['arc-moon', '月华环', 'full', 'green', 8221,
    'pale silver moonlight, thin crescent moons and drifting silver dust'],
  ['arc-dune', '沙丘环', 'full', 'green', 8222,
    'wind-carved sandstone arches and gold desert dust, warm ochre and amber'],
  ['arc-neon', '霓虹环', 'full', 'green', 8223,
    'ornate art deco filigree of glowing neon tubing in magenta and cyan, chrome fittings, tiny lightbulbs, vaporwave glow'],
  ['arc-biolume', '幽光环', 'full', 'green', 8224,
    'bioluminescent mushrooms and glowing lichen in teal and violet, dark forest enchantment'],
  ['arc-tide', '潮汐环', 'full', 'green', 8225,
    'coral branches, spiral sea shells and trailing kelp in turquoise and coral pink, underwater light'],
  ['arc-sumie', '墨禅环', 'full', 'green', 8226,
    'sumi-e brush strokes of bamboo and reeds with a vermilion seal, minimal ink painting'],

  ['half-vine', '藤花座', 'half', 'green', 8301,
    'a shallow curved cradle arc of green ivy vines, small oak leaves and tiny white daisies, soft watercolor with visible paper grain'],
  ['half-moth', '蝶影座', 'half', 'green', 8302,
    'an art nouveau border of pale moths, curling poppies and fine gold filigree, dusty rose and cream washes'],
  ['half-phoenix', '朱雀座', 'half', 'green', 8303,
    'a Chinese ink wash border of plum branches and a cinnabar red phoenix, sweeping brush strokes'],
  ['half-pearl', '珠玉座', 'half', 'green', 8304,
    'a jewel-encrusted gold filigree border set with pearls and faceted amethyst, baroque metalwork'],
  ['half-crystal', '棱晶座', 'half', 'green', 8305,
    'a border of cut crystal shards, faceted amethyst and pale gold, refracting soft rainbow light'],
  ['half-ember', '流火座', 'half', 'green', 8306,
    'a border of ember-orange and gold flame feathers curling upward with glowing sparks'],
  ['half-frost', '霜华座', 'half', 'green', 8307,
    'a border of frost-white feathers rimed with ice crystals and pale mist, cold blue and silver'],
  ['half-thorn', '荆棘座', 'half', 'green', 8308,
    'a border of dark thorny brambles interwoven with black feathers, sharp twisted thorns'],
  ['half-astral', '星轨座', 'half', 'green', 8309,
    'a border of pale blue feathers scattered with tiny stars and constellation lines'],
  ['half-rainbow', '虹羽座', 'half', 'green', 8310,
    'a border of iridescent butterfly wings in violet teal and gold, fine veins and dew drops'],
  ['half-jade', '翡玉座', 'half', 'magenta', 8311,
    'a border of translucent jade green feathers and carved bamboo with gold wire veins'],
  ['half-lantern', '宫灯座', 'half', 'green', 8312,
    'a border of traditional Chinese palace lanterns, red silk and gold tassels, warm festive glow'],
]);

/** 幕布色：画面本身偏绿的用洋红幕，其余用绿幕。 */
const KEY_COLORS = {
  green: { r: 0, g: 255, b: 0 },
  magenta: { r: 255, g: 0, b: 255 },
};

/** 出图：moss 带版面框的模板，方图 1:1。 */
async function generate(desc, prompt, seed, host, port) {
  const box = [
    {
      x: 262,
      y: 0,
      width: 500,
      height: 500,
      metadata: { type: 'obj', text: '', desc },
    },
  ];
  return runTemplate(
    'image_moss_image_t2i_bboxes',
    {
      '25.editor_state': JSON.stringify(box),
      '27.prompt': prompt,
      '18.seed': seed,
      '18.switch': false,
      '19.aspect_ratio': '1:1 (Square)',
      '19.megapixels': 1,
    },
    { host, port },
  );
}

/** 版面框里的描述：模型照着这块地方画。 */
function buildDesc(subject, key, kind) {
  const bg =
    key === 'magenta'
      ? 'isolated on a completely flat solid pure chroma-key magenta background RGB 255 0 255'
      : 'isolated on a completely flat solid pure chroma-key green background RGB 0 255 0';
  if (kind === 'half') {
    return (
      `one wide shallow curved band of ${subject}, shaped like a wide smiling bow, ` +
      'spanning the whole region from the left edge to the right edge, its two ends sweeping ' +
      'downward toward the lower left and the lower right, drawn entirely inside this region, ' +
      'the space above the band is completely empty, ' +
      `${bg}, absolutely uniform flat colour behind the band, no shadow on the background, no ` +
      'gradient, no vignette, no character, no face, no logo, no text, premium game UI asset, ' +
      'intricate detail, elegant and refined'
    );
  }
  return (
    `one complete small circular ring of ${subject}, ` +
    'the ring is a whole unbroken circle seen from the front, drawn entirely inside this region ' +
    'with a clear empty margin all around it, the very middle of the ring is completely empty, ' +
    `${bg}, absolutely uniform flat colour behind the ring, no shadow on the background, no ` +
    'gradient, no vignette, no character, no face, no logo, no text, premium game UI asset, ' +
    'intricate detail, elegant and refined'
  );
}

/** 整体提示词。 */
function buildPrompt(subject, kind) {
  if (kind === 'half') {
    return (
      `An ornate game avatar frame crest: a wide shallow curved band of ${subject}, ` +
      'like a bow or a cradle, the two ends sweeping down toward the lower corners, ' +
      'plain flat chroma-key green background behind it'
    );
  }
  return (
    `An ornate game avatar frame border: a small complete circle of ${subject}, ` +
    'seen from the front, the whole circle fully visible with wide empty margin around it, ' +
    'the centre of the circle completely empty, plain flat chroma-key green background behind it'
  );
}

/**
 * 抠幕布：按色度算不透明度，顺手去掉溢到边缘上的幕布色。
 *
 * 幕布色与画面色的分离度靠「比另一路高出多少」判断：
 * 绿幕看绿比红蓝高出多少，洋红幕看红蓝比绿高出多少。
 * 高出 110 以上全透明，55 以下全实，中间线性过渡当柔边。
 */
function keyOut({ width, height, data }, key) {
  const HI = 110;
  const LO = 55;
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * 4;
    const r = data[s];
    const g = data[s + 1];
    const b = data[s + 2];
    const a0 = data[s + 3];
    const excess = key === 'magenta' ? Math.max(r, b) - g : g - Math.max(r, b);
    let a = 255;
    if (excess >= HI) a = 0;
    else if (excess > LO) a = Math.round((255 * (HI - excess)) / (HI - LO));
    let nr = r;
    let ng = g;
    let nb = b;
    if (a < 255) {
      // 幕布色溢到边缘的像素：把多出来的那一路压回画面色。
      if (key === 'magenta') {
        const cut = Math.round((Math.max(r, b) - g) * (1 - a / 255));
        nr = r - cut;
        nb = b - cut;
      } else {
        const cut = Math.round((g - Math.max(r, b)) * (1 - a / 255));
        ng = g - cut;
      }
    }
    out[s] = nr;
    out[s + 1] = ng;
    out[s + 2] = nb;
    out[s + 3] = Math.round((a * a0) / 255);
  }
  return { width, height, data: out };
}

/** 有画的范围（按不透明像素算）。 */
function artBox({ width, height, data }) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x0, y0, x1, y1 };
}

/**
 * 把画出来的那块抠下来，缩放居中到画布上。
 *
 * 模型爱把东西放在画面的角上，这一步把位置和大小都收拾干净。
 */
function fitToCanvas(art, fill) {
  const box = artBox(art);
  if (!box) return null;
  const { width, height } = art;
  const bw = box.x1 - box.x0 + 1;
  const bh = box.y1 - box.y0 + 1;
  const scale = Math.min((width * fill) / bw, (height * fill) / bh);
  const dw = Math.max(1, Math.round(bw * scale));
  const dh = Math.max(1, Math.round(bh * scale));
  const out = Buffer.alloc(width * height * 4);
  blitArea(
    art,
    box,
    out,
    width,
    height,
    {
      x0: Math.round((width - dw) / 2),
      y0: Math.round((height - dh) / 2),
      x1: Math.round((width - dw) / 2) + dw - 1,
      y1: Math.round((height - dh) / 2) + dh - 1,
    },
  );
  return { width, height, data: out };
}

/**
 * 把源图里的一块按面积平均地贴到目标位置上。
 *
 * 缩小的时候要按面积平均——直接取最近的那个像素会把细密的枝叶抽成筛子。
 */
function blitArea(src, srcBox, dst, dstW, dstH, dstBox) {
  const sw = srcBox.x1 - srcBox.x0 + 1;
  const sh = srcBox.y1 - srcBox.y0 + 1;
  const dw = dstBox.x1 - dstBox.x0 + 1;
  const dh = dstBox.y1 - dstBox.y0 + 1;
  for (let y = 0; y < dh; y++) {
    const sy0 = srcBox.y0 + (y * sh) / dh;
    const sy1 = srcBox.y0 + ((y + 1) * sh) / dh;
    for (let x = 0; x < dw; x++) {
      const sx0 = srcBox.x0 + (x * sw) / dw;
      const sx1 = srcBox.x0 + ((x + 1) * sw) / dw;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let sy = Math.floor(sy0); sy < Math.max(Math.floor(sy0) + 1, Math.ceil(sy1)); sy++) {
        if (sy < srcBox.y0 || sy > srcBox.y1) continue;
        for (let sx = Math.floor(sx0); sx < Math.max(Math.floor(sx0) + 1, Math.ceil(sx1)); sx++) {
          if (sx < srcBox.x0 || sx > srcBox.x1) continue;
          const s = (sy * src.width + sx) * 4;
          const alpha = src.data[s + 3] / 255;
          r += src.data[s] * alpha;
          g += src.data[s + 1] * alpha;
          b += src.data[s + 2] * alpha;
          a += alpha;
          n += 1;
        }
      }
      if (!n) continue;
      const d = ((dstBox.y0 + y) * dstW + (dstBox.x0 + x)) * 4;
      if (a > 0) {
        dst[d] = Math.min(255, Math.round(r / a));
        dst[d + 1] = Math.min(255, Math.round(g / a));
        dst[d + 2] = Math.min(255, Math.round(b / a));
      }
      dst[d + 3] = Math.round((a / n) * 255);
    }
  }
}

/**
 * 半框：把画出来的那道弯整理成托在头像下方的弧。
 *
 * 模型爱把「弧」画成拱门（∩）。拱门上下翻过来就是摇篮（∪），
 * 正好是英雄联盟那种下半框。翻完再按宽度铺满、贴到画面底部。
 */
function toBottomArc(art) {
  const box = artBox(art);
  if (!box) return null;
  const flipped = isTopHeavy(art, box) ? flipVertical(art) : art;
  const fbox = artBox(flipped);
  if (!fbox) return null;
  const { width, height } = flipped;
  const bw = fbox.x1 - fbox.x0 + 1;
  const bh = fbox.y1 - fbox.y0 + 1;
  const scale = Math.min((width * 0.98) / bw, (height * 0.45) / bh);
  const dh = Math.max(1, Math.round(bh * scale));
  const out = Buffer.alloc(width * height * 4);
  const ox = Math.round((width - bw * scale) / 2);
  const oy = height - dh - Math.round(height * 0.02);
  blitArea(flipped, fbox, out, width, height, {
    x0: ox,
    y0: oy,
    x1: ox + Math.round(bw * scale) - 1,
    y1: oy + dh - 1,
  });
  return { width, height, data: out };
}

/** 画的重心是不是偏上（那就是拱门，该翻过来）。 */
function isTopHeavy(art, box) {
  let sum = 0;
  let wsum = 0;
  for (let y = box.y0; y <= box.y1; y++) {
    for (let x = box.x0; x <= box.x1; x++) {
      const a = art.data[(y * art.width + x) * 4 + 3];
      if (a <= 24) continue;
      sum += a * y;
      wsum += a;
    }
  }
  if (!wsum) return false;
  const cy = sum / wsum;
  return cy < (box.y0 + box.y1) / 2 - (box.y1 - box.y0) * 0.06;
}

/** 上下翻转。 */
function flipVertical(art) {
  const out = Buffer.alloc(art.width * art.height * 4);
  for (let y = 0; y < art.height; y++) {
    const sy = art.height - 1 - y;
    for (let x = 0; x < art.width; x++) {
      const s = (sy * art.width + x) * 4;
      const d = (y * art.width + x) * 4;
      out[d] = art.data[s];
      out[d + 1] = art.data[s + 1];
      out[d + 2] = art.data[s + 2];
      out[d + 3] = art.data[s + 3];
    }
  }
  return { width: art.width, height: art.height, data: out };
}

/**
 * 评分：这个「洞」圆不圆。
 *
 * 从画面中心朝每个方向找第一处画，记下它的半径 r_enter。
 * 正圆环的话 r_enter 各方向差不多；拱门／马蹄形的话差别很大。
 * 另外中心不能有画（那是糊在头像脸上的东西）。
 */
function score({ width, height, data }) {
  const cx = width / 2;
  const cy = height / 2;
  const steps = 180;
  const enters = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    let r = null;
    for (let t = 0.04; t <= 0.6; t += 0.004) {
      const x = Math.round(cx + cos * t * width);
      const y = Math.round(cy + sin * t * height);
      if (x < 0 || y < 0 || x >= width || y >= height) break;
      if (data[(y * width + x) * 4 + 3] > 96) {
        r = t;
        break;
      }
    }
    enters.push(r);
  }
  const vals = enters.filter((v) => v !== null);
  if (vals.length < steps * 0.95) return 0;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (min < 0.1) return 0;
  return Math.max(0, 1 - (max / min - 1));
}

/** 半框的评分：画出来的东西够不够宽。 */
function wideScore(art) {
  const box = artBox(art);
  if (!box) return 0;
  return (box.x1 - box.x0 + 1) / art.width;
}

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  return process.argv[i + 1] || fallback;
}

export async function main() {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const OUT_DIR = argValue('--out', '') || join(ROOT, 'assets', 'frames');
  const host = argValue('--host', '127.0.0.1');
  const port = Number(argValue('--port', '8188'));
  const force = process.argv.includes('--force');
  const only = argValue('--only', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  await mkdir(OUT_DIR, { recursive: true });

  let done = 0;
  let skipped = 0;
  for (const [id, label, kind, key, seed, subject] of FRAMES) {
    if (only.length && !only.includes(id)) continue;
    const file = join(OUT_DIR, `${id}.png`);
    if (!force) {
      try {
        await access(file);
        console.log(`跳过 ${id}（已存在）`);
        skipped += 1;
        continue;
      } catch {
        /* 没有就生成 */
      }
    }
    try {
      // 模型有时给拱门，有时给整环：多试几个种子，挑最好的那张。
      let best = null;
      for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
        const raw = await generate(
          buildDesc(subject, key, kind),
          buildPrompt(subject, kind),
          seed + attempt * 137,
          host,
          port,
        );
        const art = keyOut(decodePng(raw), key);
        const fitted = fitToCanvas(art, FILL);
        if (!fitted) continue;
        const value = kind === 'half' ? wideScore(fitted) : score(fitted);
        console.log(`  ${id} 第 ${attempt + 1} 次：得分 ${value.toFixed(3)}`);
        if (!best || value > best.value) best = { value, art: fitted };
        if (value >= (kind === 'half' ? GOOD_WIDTH : GOOD_CLOSURE)) break;
      }
      if (!best) throw new Error('没找到画出来的东西');
      const shaped = kind === 'half' ? toBottomArc(best.art) : best.art;
      if (!shaped) throw new Error('没找到画出来的东西');
      const png = encodePng(OUT_SIZE, OUT_SIZE, downsample(shaped, OUT_SIZE));
      await writeFile(file, png);
      console.log(`生成 ${id}（${label}，${kind}，得分 ${best.value.toFixed(3)}，${png.length} 字节）`);
      done += 1;
    } catch (err) {
      console.error(`${id} 生成失败：${err?.message || err}`);
      process.exitCode = 1;
    }
  }
  console.log(`生成 ${done} 个，跳过 ${skipped} 个 → ${OUT_DIR}`);
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entry === import.meta.url) {
  await main();
}
