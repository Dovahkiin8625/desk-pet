// 动作片的出片管线：提示词拼装、抠像、转码、预览图。
//
// 脚本（make-outfit.mjs）与可视化工具（assets-tools）共用这一份，
// 免得两边的抠像参数与提示词写法走偏。
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { decodePng, encodePng } from '../../lib/png.js';
import { fetchBinary, runTemplateEnvelope, uploadImage } from '../../lib/comfy-runner.mjs';
import { downsample } from '../../icons/gen-icon.mjs';
import { keyOutGreen } from '../gen-avatar.mjs';
import { pick } from './lang.mjs';

/**
 * 人物设定句：这身穿什么。
 *
 * 动作片与送礼那帧的提示词都要用它，换服装时只改 clothes。
 * 句子的模板在提示词库里（character），中英文各一份。
 */
export function characterLine(clothes, travel = false, spec = {}, lang = 'en') {
  const gear = travel ? `${pick(spec.travelGear, lang)} ` : '';
  return pick(spec.character, lang)
    .replace('{clothes}', clothes || '')
    .replace('{gear}', gear);
}

/** 送礼那帧的改图提示词：模板在提示词库里（giftEdit），{clothes} 是这身穿什么。 */
export function giftPrompt(spec, clothes, lang = 'en') {
  return pick(spec.giftEdit.prompt, lang).replace('{clothes}', clothes || '');
}

/**
 * 换装的提示词：模板在提示词库里（candidate.template），{clothes} 是这条候选的服装描述。
 */
export function candidatePrompt(spec, candidate, lang = 'en') {
  const template = pick(spec.candidate?.template, lang) || 'Change her clothes into {clothes}.';
  return template.replace('{clothes}', pick(candidate.clothes, lang));
}

/**
 * 拼一条提示词：把通用模板里的四个洞填上。
 *
 * 模板在提示词库里（action.template），复用给所有动作：
 * {duration} 时长、{character} 人物设定句、{action} 动作句、{sound} 声音句。
 */
export function buildPrompt(spec, action, character, lang = 'en') {
  const { fps, frames } = spec.video;
  const values = {
    duration: (frames / fps).toFixed(2),
    character,
    action: pick(action.action, lang),
    sound: pick(action.sound, lang),
  };
  return pick(spec.action.template, lang).replace(/\{(\w+)\}/g, (match, key) =>
    key in values ? values[key] : match,
  );
}

/**
 * 把首帧也接到末帧上，镜头就被钉死在同一构图里。
 *
 * 光靠提示词压不住：模型会一边演一边把镜头推近。让它首尾都对着同一张图，
 * 它就只能在原地演完再回到原样——动作片于是正好是个能循环的片段。
 */
export function lockCameraToFirstFrame(wf) {
  const id = wf.last_link_id + 1;
  wf.last_link_id = id;
  wf.links.push([id, 114, 0, 105, 1, 'IMAGE']);
  wf.nodes.find((n) => n.id === 105).inputs.find((i) => i.name === 'last_frame').link = id;
  wf.nodes.find((n) => n.id === 114).outputs[0].links.push(id);
}

/** 文件在不在。 */
async function existsFile(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * 首帧改图：把怀里的猫换成礼物盒，或给她背上出行的包。
 *
 * 改好的首帧缓存在 tmp/gen/ 下，名字固定：同一套服装不重复改。
 */
export async function editedStill(edit, stillName, host, port, cacheDir) {
  const out = join(cacheDir, `${edit.name}-${stillName}.png`);
  if (!(await existsFile(out))) {
    const slots = {};
    for (const [slot, value] of Object.entries(edit.slots)) {
      if (value === '@still') slots[slot] = stillName;
      else if (value === '@prompt') slots[slot] = edit.prompt;
      else if (value === '@negative') slots[slot] = edit.negative;
      else slots[slot] = value;
    }
    const env = await runTemplateEnvelope(edit.template, slots, { host, port, timeout: 2400 });
    const first = env?.data?.outputs?.[0];
    if (!first) throw new Error('改图没有产物');
    const url = typeof first === 'string' ? first : first.url;
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, await fetchBinary(url));
  }
  return uploadImage(out, host, port, `${edit.name}-${stillName}.png`);
}

/**
 * 抠绿幕：按"绿得多"算透明度，不管幕色是纯绿还是被压暗的绿。
 *
 * chromakey 认的是幕色本身，一旦模型给出的绿偏灰偏暗就抠不干净；
 * 改成看像素的绿度，主体只要不是绿的（白、粉、肤色）就留着。
 */
const GREEN_MATTE =
  "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':"
  + "a='255*clip(1-(g(X,Y)-max(r(X,Y),b(X,Y))-20)/25,0,1)'";

/** 抠绿幕并转成透明 WebM（带原声）。 */
export async function keyOutWebm(spec, src, dest) {
  const { fps, frames } = spec.video;
  try {
    await run('ffmpeg', [
      '-y', '-v', 'error', '-i', src,
      '-vf',
      [
        `fps=${fps}`,
        `trim=duration=${frames / fps}`,
        'setpts=PTS-STARTPTS',
        'format=rgba',
        GREEN_MATTE,
        'despill=type=green:mix=0.7',
      ].join(','),
      '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-row-mt', '1',
      '-crf', '34', '-b:v', '0',
      '-c:a', 'libopus', '-b:a', '64k',
      dest,
    ]);
  } catch (err) {
    throw new Error(`ffmpeg 抠像失败：${err.message}`);
  }
}

/** 预览图宽（像素）。高度按片段比例算。 */
const PREVIEW_WIDTH = 104;
/** 取片段的前几秒。 */
const PREVIEW_SECONDS = 3;
/** 每秒几帧。 */
const PREVIEW_FPS = 5;
/** 调色板颜色数。 */
const PREVIEW_COLORS = 48;

/**
 * 抠像参数。
 *
 * 原片按绿度抠，透明 WebM 按黑幕抠。
 */
function previewKey(sourceKey) {
  if (sourceKey === 'black') return 'colorkey=0x160900:0.25:0.05';
  return GREEN_MATTE;
}

/** 跑一条命令。 */
export function run(cmd, args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => {
      err += String(d);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`${cmd} 退出码 ${code}\n${err.slice(-800)}`));
    });
  });
}

/**
 * 把一段动作片截成小图 GIF。
 *
 * sourceKey 是抠像用的幕色：原片用 'raw'，透明 WebM 用 'black'。
 */
export async function makePreviewGif(sourceFile, sourceKey, dest) {
  const filter = [
    `[0:v]trim=duration=${PREVIEW_SECONDS},setpts=PTS-STARTPTS,fps=${PREVIEW_FPS},scale=${PREVIEW_WIDTH}:-1:flags=lanczos,format=rgba,${previewKey(sourceKey)},despill=type=green:mix=0.7,split[a][b]`,
    `[a]palettegen=max_colors=${PREVIEW_COLORS}:reserve_transparent=1[p]`,
    '[b][p]paletteuse=dither=bayer:bayer_scale=3',
  ].join(';');
  await run('ffmpeg', ['-y', '-v', 'error', '-i', sourceFile, '-filter_complex', filter, '-loop', '0', dest]);
}

/** 头在源图里的位置（比例）。 */
const HEAD_X = 0.372;
const HEAD_Y = 0.031;
const HEAD_SIZE = 0.257;
/** 头像输出尺寸。 */
const HEAD_OUT = 256;
/** 全身像的宽度。 */
const FULL_WIDTH = 420;

/** 从 RGBA 缓冲里裁一块正方形。 */
function cropSquare({ width, height, data }, x0, y0, size) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const sy = y0 + y;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < size; x += 1) {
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

/** 裁掉四周透明的留白。 */
function trim({ width, height, data }, margin = 4) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 8) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { width, height, data };
  x0 = Math.max(0, x0 - margin);
  y0 = Math.max(0, y0 - margin);
  x1 = Math.min(width - 1, x1 + margin);
  y1 = Math.min(height - 1, y1 + margin);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const s = ((y0 + y) * width + (x0 + x)) * 4;
      const d = (y * w + x) * 4;
      out[d] = data[s];
      out[d + 1] = data[s + 1];
      out[d + 2] = data[s + 2];
      out[d + 3] = data[s + 3];
    }
  }
  return { width: w, height: h, data: out };
}

/** 按宽度缩放（alpha 预乘再还原，边缘不脏）。 */
function scaleToWidth({ width, height, data }, target) {
  const w = Math.max(1, target);
  const h = Math.max(1, Math.round((target * height) / width));
  const out = Buffer.alloc(w * h * 4);
  for (let oy = 0; oy < h; oy += 1) {
    const y0 = Math.floor((oy * height) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * height) / h));
    for (let ox = 0; ox < w; ox += 1) {
      const x0 = Math.floor((ox * width) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * width) / w));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = (y * width + x) * 4;
          const alpha = data[i + 3] / 255;
          r += data[i] * alpha;
          g += data[i + 1] * alpha;
          b += data[i + 2] * alpha;
          a += alpha;
          n += 1;
        }
      }
      const o = (oy * w + ox) * 4;
      out[o] = a > 0 ? Math.round(r / a) : 0;
      out[o + 1] = a > 0 ? Math.round(g / a) : 0;
      out[o + 2] = a > 0 ? Math.round(b / a) : 0;
      out[o + 3] = Math.round((a / n) * 255);
    }
  }
  return { width: w, height: h, data: out };
}

/**
 * 从绿幕全身像出头像与全身像。
 *
 * head 是面板与成长页用的头像（正方形透明 png），
 * full 是全身像（去掉绿幕与四周留白）。
 */
export async function makePortraitFiles(sourcePath, outDir) {
  const source = decodePng(await readFile(sourcePath));
  const size = Math.round(source.width * HEAD_SIZE);
  const x0 = Math.round(source.width * HEAD_X);
  const y0 = Math.round(source.height * HEAD_Y);
  const head = keyOutGreen(cropSquare(source, x0, y0, size));
  await writeFile(join(outDir, 'avatar-head.png'), encodePng(HEAD_OUT, HEAD_OUT, downsample(head, HEAD_OUT)));
  const full = scaleToWidth(trim(keyOutGreen(source)), FULL_WIDTH);
  await writeFile(join(outDir, 'avatar-full.png'), encodePng(full.width, full.height, full.data));
}

/** 背包格子用的方图：从全身像顶部裁一块正方形，缩到 256×256。 */
export async function makeOutfitThumb(sourcePath, dest) {
  const png = decodePng(await readFile(sourcePath));
  const side = Math.min(png.width, png.height);
  const out = Buffer.alloc(256 * 256 * 4);
  for (let y = 0; y < 256; y += 1) {
    const y0 = Math.floor((y * side) / 256);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * side) / 256));
    for (let x = 0; x < 256; x += 1) {
      const x0 = Math.floor((x * side) / 256);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * side) / 256));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let sy = y0; sy < y1; sy += 1) {
        for (let sx = x0; sx < x1; sx += 1) {
          const s = (sy * png.width + sx) * 4;
          r += png.data[s];
          g += png.data[s + 1];
          b += png.data[s + 2];
          a += png.data[s + 3];
          n += 1;
        }
      }
      const d = (y * 256 + x) * 4;
      out[d] = Math.round(r / n);
      out[d + 1] = Math.round(g / n);
      out[d + 2] = Math.round(b / n);
      out[d + 3] = Math.round(a / n);
    }
  }
  await writeFile(dest, encodePng(256, 256, out));
}
