// 素材库读写：扫描 .assets 与 assets，执行「应用到项目」的预设处理。
import { readdir, readFile, writeFile, mkdir, rm, rename, stat, copyFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative } from 'node:path';
import { nativeImage } from 'electron';
import { basenameNoExt, CATEGORY_MAP, mediaKind, METRICS, outputRel, thumbRule } from './catalog.mjs';

const ROOT = join(import.meta.dirname, '..', '..', '..');
export const RAW_DIR = join(ROOT, '.assets');
export const OUT_DIR = join(ROOT, 'assets');

/** 递归列出目录下的文件。 */
async function walk(dir, base = dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const entry of entries) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walk(abs, base)));
    } else if (entry.isFile()) {
      const info = await stat(abs);
      out.push({
        rel: relative(base, abs).replace(/\\/g, '/'),
        abs,
        size: info.size,
        mtime: info.mtimeMs,
      });
    }
  }
  return out;
}

/** 清单条目：id → 条目。 */
async function readManifest(category) {
  if (!category.manifest) return null;
  const path = join(RAW_DIR, category.id, category.manifest.file);
  try {
    const raw = await readFile(path, 'utf8');
    return { path, raw, data: JSON.parse(raw) };
  } catch {
    return null;
  }
}

/**
 * 小窝的产物文件名由项目清单决定（同一段素材有的是 png 有的是 jpg），
 * 这里从 assets 的清单里读出这张对照表。
 */
async function namingMap(category) {
  if (!category.manifestNaming) return null;
  try {
    const raw = await readFile(join(OUT_DIR, category.id, 'manifest.json'), 'utf8');
    const data = JSON.parse(raw);
    const map = new Map();
    for (const room of data.rooms || []) {
      for (const look of room.looks || []) {
        for (const clip of look.clips || []) {
          const base = `${room.id}/${clip.id}`;
          if (clip.image) map.set(`${base}.png`, clip.image.replace(/^house\//, ''));
          if (clip.video) map.set(`${base}.mp4`, clip.video.replace(/^house\//, ''));
        }
      }
    }
    return map;
  } catch {
    return null;
  }
}

/**
 * 原始素材对应的产物路径。
 * 同名产物已经存在就用同名，否则按项目清单里的命名（小窝的静帧是 jpg）。
 */
function outRel(category, rel, map, outSet) {
  if (outSet?.has(rel)) return rel;
  const named = map?.get(rel);
  if (named) return named;
  // 小窝的静帧是 jpg，原始素材可能是 png。
  if (category.manifestNaming) {
    const still = rel.replace(/\.png$/i, '.jpg');
    if (outSet?.has(still)) return still;
  }
  return outputRel(category, rel);
}

/**
 * 列出某个分类的素材，并标出每个素材的产出状态。
 * applied：产物存在且不比原图旧；stale：产物存在但已过期；pending：还没有产物。
 */
export async function listCategory(categoryId, scope = '') {
  const category = CATEGORY_MAP.get(categoryId);
  if (!category) throw new Error(`未知分类 ${categoryId}`);
  const rawFiles = await walk(join(RAW_DIR, categoryId));
  const outFiles = new Map((await walk(join(OUT_DIR, categoryId))).map((f) => [f.rel, f]));
  const map = await namingMap(category);

  const visible = rawFiles.filter(
    (file) => !isCompanion(category, file.rel) && inScope(category, file.rel, scope),
  );
  const items = [];
  for (const file of visible) {
    const outPath = outRel(category, file.rel, map, outFiles);
    const out = outFiles.get(outPath);
    let status = 'pending';
    if (out) status = out.mtime >= file.mtime ? 'applied' : 'stale';
    items.push({
      rel: file.rel,
      name: basename(file.rel),
      ext: extname(file.rel).toLowerCase(),
      kind: mediaKind(file.rel),
      size: file.size,
      mtime: file.mtime,
      outRel: outPath,
      outSize: out?.size ?? 0,
      outMtime: out?.mtime ?? 0,
      status,
    });
  }
  items.sort((a, b) => a.rel.localeCompare(b.rel, 'zh-CN'));

  return { id: categoryId, items };
}

/** 壁纸的缩略图由主图带出来，形象注册表与形象清单由模型卡片管着，单独列出来只会碍眼。 */
function isCompanion(category, rel) {
  if (category.id === 'wallpapers' && rel.startsWith('thumbs/')) return true;
  if (category.id === 'models' && (rel === 'index.json' || rel.endsWith('/avatar.json'))) return true;
  return false;
}

/**
 * 范围内：这个素材属于当前选中的房间或形象吗。
 * 小窝的房间素材散在 `<房间>/`、`preview/<房间>/`、`thumbs/<房间>/` 三处。
 */
function inScope(category, rel, scope) {
  if (!scope) return true;
  if (category.id === 'house') {
    return (
      rel.startsWith(`${scope}/`) ||
      rel.startsWith(`preview/${scope}/`) ||
      rel.startsWith(`thumbs/${scope}/`)
    );
  }
  return rel.startsWith(`${scope}/`);
}

/** 主图对应的缩略图原始素材。 */
function companionOf(category, rel) {
  if (category.id !== 'wallpapers' || rel.startsWith('thumbs/')) return null;
  return `thumbs/${rel.split('/').pop()}`;
}

/* ---------------------------------- 处理 ---------------------------------- */

/** 把原图处理成产物并写入 assets。 */
async function applyImage(category, file, outAbs, override) {
  const img = nativeImage.createFromPath(file.abs);
  if (img.isEmpty()) throw new Error('无法解码这张图');
  let out = img;
  const rule = override ?? category.rule.image;
  if (rule.trimSquare) out = trimSquare(out);
  if (rule.maxEdge) out = fitEdge(out, rule.maxEdge);
  const buf = rule.format === 'jpg' ? out.toJPEG(rule.quality ?? 85) : out.toPNG();
  await mkdir(dirname(outAbs), { recursive: true });
  await writeFile(outAbs, buf);
  return { width: out.getSize().width, height: out.getSize().height };
}

/** 裁掉四周透明留白成正方形。 */
function trimSquare(img) {
  const { width, height } = img.getSize();
  const bitmap = img.toBitmap();
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = bitmap[(y * width + x) * 4 + 3];
      if (alpha <= 8) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < x0) return img;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const side = Math.min(w, h);
  const cx = x0 + Math.floor((w - side) / 2);
  const cy = y0 + Math.floor((h - side) / 2);
  return img.crop({ x: cx, y: cy, width: side, height: side });
}

/** 限制最长边。 */
function fitEdge(img, maxEdge) {
  const { width, height } = img.getSize();
  const long = Math.max(width, height);
  if (long <= maxEdge) return img;
  const scale = maxEdge / long;
  return img.resize({
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    quality: 'good',
  });
}

/**
 * 应用一批素材。
 * 返回每条的结果：产物路径、大小变化、错误信息。
 */
export async function applyItems(categoryId, rels) {
  const category = CATEGORY_MAP.get(categoryId);
  if (!category) throw new Error(`未知分类 ${categoryId}`);
  const all = await walk(join(RAW_DIR, categoryId));
  const byRel = new Map(all.map((f) => [f.rel, f]));
  const outSet = new Set((await walk(join(OUT_DIR, categoryId))).map((f) => f.rel));
  const map = await namingMap(category);
  const queue = [];
  for (const rel of rels) {
    queue.push(rel);
    const companion = companionOf(category, rel);
    if (companion && byRel.has(companion)) queue.push(companion);
  }
  const results = [];

  for (const rel of queue) {
    const file = byRel.get(rel);
    if (!file) {
      results.push({ rel, ok: false, message: '原始素材已不存在' });
      continue;
    }
    try {
      const outPath = outRel(category, rel, map, outSet);
      const outAbs = join(OUT_DIR, categoryId, outPath);
      const kind = mediaKind(rel);
      let detail = '';

      if (kind === 'image' && category.rule.image) {
        const rule = thumbRule(category, rel) ?? category.rule.image;
        const dims = await applyImage(category, file, outAbs, rule);
        detail = `${dims.width}×${dims.height}`;
      } else {
        await mkdir(dirname(outAbs), { recursive: true });
        await copyFile(file.abs, outAbs);
        detail = '原样同步';
      }

      const info = await stat(outAbs);
      results.push({
        rel,
        ok: true,
        outRel: outPath,
        outSize: info.size,
        outMtime: info.mtimeMs,
        inSize: file.size,
        detail,
      });
    } catch (err) {
      results.push({ rel, ok: false, message: err.message });
    }
  }

  await syncManifest(category);
  return results;
}

/** 撤销应用：删掉产物。 */
export async function revertItems(categoryId, rels) {
  const category = CATEGORY_MAP.get(categoryId);
  if (!category) throw new Error(`未知分类 ${categoryId}`);
  const results = [];
  const queue = [...rels];
  for (const rel of rels) {
    const companion = companionOf(category, rel);
    if (companion) queue.push(companion);
  }
  const map = await namingMap(category);
  const outSet = new Set((await walk(join(OUT_DIR, categoryId))).map((f) => f.rel));
  for (const rel of queue) {
    const outPath = outRel(category, rel, map, outSet);
    const outAbs = join(OUT_DIR, categoryId, outPath);
    try {
      await rm(outAbs, { force: true });
      results.push({ rel, ok: true, outRel: outPath });
    } catch (err) {
      results.push({ rel, ok: false, message: err.message });
    }
  }
  await removeOutEntries(category, rels);
  return results;
}

/**
 * 撤销应用后，assets 那份清单里对应的条目也去掉，不留坏引用。
 * 素材信息留在 .assets，下次应用会带回去。
 */
async function removeOutEntries(category, rels) {
  if (!category.manifest) return;
  const manifest = await readOutManifest(category);
  if (!manifest) return;
  const list = manifest[category.manifest.list];
  if (!Array.isArray(list)) return;
  const ids = new Set(rels.map((rel) => basenameNoExt(rel)));
  const kept = list.filter((entry) => !ids.has(entry.id));
  if (kept.length === list.length) return;
  manifest[category.manifest.list] = kept;
  await writeOutManifest(category, manifest);
}

/**
 * 应用完素材后，把 .assets 的清单同步到 assets。
 * 页面上的配置只改 .assets，assets 那份是应用时的快照。
 */
async function syncManifest(category) {
  if (!category.manifest) return;
  const manifest = await readManifest(category);
  if (!manifest) return;
  await writeOutManifest(category, manifest.data);
}

/** 写 .assets 那份清单，页面上的配置只落到这里。 */
async function writeRawManifest(category, data) {
  const text = `${JSON.stringify(data, null, 2)}
`;
  await writeFile(join(RAW_DIR, category.id, category.manifest.file), text, 'utf8');
}

/** 写 assets 那份清单，资源路径按产物名改写。 */
async function writeOutManifest(category, data) {
  const text = `${JSON.stringify(rewritePaths(category, data), null, 2)}
`;
  await writeFile(join(OUT_DIR, category.id, category.manifest.file), text, 'utf8');
}

/** 清单里的资源路径改成产物文件名。 */
function rewritePaths(category, data) {
  const prefix = `/assets/${category.id}/`;
  const walkNode = (node) => {
    if (typeof node === 'string') {
      if (!node.includes(prefix)) return node;
      const tail = node.slice(node.indexOf(prefix) + prefix.length);
      return prefix + outputRel(category, tail);
    }
    if (Array.isArray(node)) return node.map(walkNode);
    if (node && typeof node === 'object') {
      for (const key of Object.keys(node)) node[key] = walkNode(node[key]);
    }
    return node;
  };
  return walkNode(JSON.parse(JSON.stringify(data)));
}

/**
 * 清单配置：页面上的表单直接对应 manifest.json。
 * 还能加进清单的素材，是原始目录里有、清单里还没有的图。
 */
export async function manifestConfig(categoryId) {
  const category = CATEGORY_MAP.get(categoryId);
  if (!category?.manifest) throw new Error('该分类没有清单');
  const manifest = await readManifest(category);
  return {
    schema: category.manifest,
    data: manifest?.data ?? {},
    metrics: METRICS,
  };
}

/**
 * 登记一个素材时的初始内容。
 * 资源路径按产物名填好，缩略图只在产物里确实存在时才填。
 */
export async function entryDraft(categoryId, rel) {
  const category = CATEGORY_MAP.get(categoryId);
  if (!category?.manifest) throw new Error('该分类没有清单');
  const manifest = await readManifest(category);
  const data = manifest?.data ?? {};
  const map = await namingMap(category);
  const outSet = new Set((await walk(join(OUT_DIR, categoryId))).map((f) => f.rel));
  const out = outRel(category, rel, map, outSet);
  const id = basenameNoExt(rel);

  const entry = { id };
  for (const field of category.manifest.fields) {
    if (field.readonly) continue;
    if (field.key === 'label' || field.key === 'name') entry[field.key] = id;
    else if (field.options === 'groups') entry[field.key] = data.groups?.[0] || '';
    else if (field.options === 'tiers') entry[field.key] = data.tiers?.[0]?.key || '';
    else if (field.options === 'metrics') entry[field.key] = METRICS[0]?.value || '';
    else if (field.type === 'number') entry[field.key] = 1;
    else entry[field.key] = '';
  }
  for (const key of category.manifest.paths || []) {
    if (key === 'thumb') {
      const thumb = [...outSet].find((item) => item.startsWith('thumbs/') && basenameNoExt(item) === basenameNoExt(out));
      if (thumb) entry.thumb = `/assets/${categoryId}/${thumb}`;
    } else {
      entry[key] = `/assets/${categoryId}/${out}`;
    }
  }
  return entry;
}

/** 保存清单配置（.assets 与 assets 两份一起更新）。 */
export async function saveManifestConfig(categoryId, data) {
  const category = CATEGORY_MAP.get(categoryId);
  if (!category?.manifest) throw new Error('该分类没有清单');
  const list = data[category.manifest.list];
  if (!Array.isArray(list)) throw new Error('清单内容不对');
  const ids = new Set();
  for (const entry of list) {
    if (!entry?.id) throw new Error('有一条素材没有标识');
    if (ids.has(entry.id)) throw new Error(`标识重复：${entry.id}`);
    ids.add(entry.id);
  }
  await writeRawManifest(category, data);
  return data;
}

/* ------------------------------ 卡片分组 ------------------------------ */

const HOUSE_ROLE_LABELS = { video: '视频', image: '图片', still: '静帧', preview: '预览图', thumb: '缩略图', file: '文件' };
const MODEL_ROLE_LABELS = { mp4: 'MP4', gif: 'GIF', webm: 'WEBM', avatar: '形象图', file: '文件' };

/**
 * 素材卡片。
 * 普通分类一张素材一张卡片；小窝把 mp4 与 png 合成一张；
 * 形象把同一个动作的 mp4、gif、webm 合成一张。
 */
export async function listCards(categoryId, scope = '') {
  const { items } = await listCategory(categoryId, scope);
  if (categoryId === 'house') return { cards: await houseCards(items) };
  if (categoryId === 'models') return { cards: await modelAssetCards(items) };
  return {
    cards: items.map((item) => ({
      key: item.rel,
      group: '',
      title: item.name,
      expect: [],
      variants: [item],
    })),
  };
}

/** 小窝：一段场景片是 mp4 加静帧，合成一张卡片。 */
async function houseCards(items) {
  const labels = await houseClipLabels();
  const cards = new Map();
  for (const item of items) {
    const part = housePart(item.rel);
    let card = cards.get(part.key);
    if (!card) {
      card = {
        key: part.key,
        group: part.group,
        groupOrder: part.groupOrder,
        title: labels.get(part.key) || basenameNoExt(part.key.split('/').pop()),
        expect: [],
        variants: [],
      };
      cards.set(part.key, card);
    }
    card.variants.push({ ...item, role: part.role, label: HOUSE_ROLE_LABELS[part.role] });
  }

  for (const card of cards.values()) {
    const stills = card.variants.filter((variant) => variant.role === 'still');
    const previews = card.variants.filter((variant) => variant.role === 'preview');
    const videos = card.variants.filter((variant) => variant.role === 'video');
    const chosen = stills.find((variant) => variant.ext === '.png') || stills[0] || previews[0];

    if (chosen) {
      chosen.role = 'image';
      chosen.label = HOUSE_ROLE_LABELS.image;
    }
    for (const variant of stills) {
      if (variant === chosen) continue;
      variant.role = 'file';
      variant.label = HOUSE_ROLE_LABELS.file;
    }
    for (const variant of previews) {
      if (variant === chosen) continue;
      variant.role = 'preview';
      variant.label = HOUSE_ROLE_LABELS.preview;
    }
    const base = card.key.split('/').pop();
    if (videos.length || /^(day|night)--/.test(base)) card.expect = ['video', 'image'];
  }
  return [...cards.values()];
}

/** 小窝素材属于哪一段场景片。 */
function housePart(rel) {
  let rest = rel;
  let role = 'still';
  if (rest.startsWith('preview/')) {
    rest = rest.slice('preview/'.length);
    role = 'preview';
  } else if (rest.startsWith('thumbs/')) {
    rest = rest.slice('thumbs/'.length);
    role = 'thumb';
  }
  const ext = extname(rest).toLowerCase();
  if (ext === '.mp4' || ext === '.webm') role = 'video';
  const base = basenameNoExt(rest);
  const dir = rest.includes('/') ? rest.slice(0, rest.lastIndexOf('/')) : '';
  const key = dir ? `${dir}/${base}` : base;
  const group = base.includes('night') ? '夜晚' : base.includes('day') ? '白天' : '其他';
  const groupOrder = { 白天: '1', 夜晚: '2', 其他: '3' }[group];
  return { key, role, group, groupOrder };
}

/** 小窝清单里的场景片名称。 */
async function houseClipLabels() {
  const labels = new Map();
  try {
    const raw = await readFile(join(RAW_DIR, 'house', 'manifest.json'), 'utf8');
    const data = JSON.parse(raw);
    for (const room of data.rooms || []) {
      for (const look of room.looks || []) {
        for (const clip of look.clips || []) {
          labels.set(`${room.id}/${clip.id}`, clip.label || clip.id);
        }
      }
    }
  } catch {
    /* 没有清单就用文件名 */
  }
  return labels;
}

/** 形象：一个动作的 mp4、gif、webm 合成一张卡片。 */
async function modelAssetCards(items) {
  const modelId = items[0]?.rel.split('/')[0] || '';
  const clips = await modelClips(modelId);
  const byId = new Map(clips.map((clip) => [clip.id, clip]));
  const byKey = new Map(clips.map((clip) => [actionKey(clip.file), clip]));
  const cards = new Map();

  for (const item of items) {
    const inside = item.rel.slice(modelId.length + 1);
    const part = modelPart(inside, byId, byKey);
    let card = cards.get(part.key);
    if (!card) {
      card = {
        key: part.key,
        group: part.group,
        groupOrder: part.groupOrder,
        title: part.title,
        expect: part.expect,
        variants: [],
      };
      cards.set(part.key, card);
    }
    card.variants.push({ ...item, role: part.role, label: MODEL_ROLE_LABELS[part.role] });
  }
  return [...cards.values()];
}

/** 形象里的一个文件属于哪个动作。 */
function modelPart(inside, byId, byKey) {
  if (inside.startsWith('preview/')) {
    const id = basenameNoExt(inside.slice(8));
    const clip = byId.get(id);
    return {
      key: clip ? actionKey(clip.file) : `preview/${id}`,
      group: clip?.category || '预览',
      groupOrder: clip ? dirOrder(dirOf(actionKey(clip.file))) : '999',
      title: clip?.label || id,
      role: 'gif',
      expect: ['mp4', 'gif', 'webm'],
    };
  }
  if (inside.startsWith('webm/') || inside.startsWith('mp4/')) {
    const rest = inside.slice(inside.indexOf('/') + 1);
    const dir = rest.includes('/') ? rest.slice(0, rest.lastIndexOf('/')) : '';
    const base = basenameNoExt(rest);
    const key = dir ? `${dir}/${base}` : base;
    const clip = byKey.get(key);
    return {
      key,
      group: clip?.category || stripOrder(dir),
      groupOrder: dirOrder(dir),
      title: clip?.label || base,
      role: inside.startsWith('webm/') ? 'webm' : 'mp4',
      expect: ['mp4', 'gif', 'webm'],
    };
  }
  if (basenameNoExt(inside).startsWith('avatar')) {
    return {
      key: inside,
      group: '形象',
      groupOrder: '0',
      title: basenameNoExt(inside),
      role: 'avatar',
      expect: [],
    };
  }
  return {
    key: inside,
    group: '配置',
    groupOrder: '999',
    title: basenameNoExt(inside),
    role: 'file',
    expect: [],
  };
}

/** 动作的归属键：去掉格式目录与扩展名。 */
function actionKey(file) {
  const rest = String(file || '').replace(/^(webm|mp4)\//, '');
  const base = basenameNoExt(rest);
  const dir = rest.includes('/') ? rest.slice(0, rest.lastIndexOf('/')) : '';
  return dir ? `${dir}/${base}` : base;
}

/** 分类目录名的排序键：序号补齐，字典序就等于顺序。 */
function dirOrder(dir) {
  const match = /^(\d+)\./.exec(dir || '');
  return match ? `${match[1].padStart(3, '0')}.${dir.slice(match[0].length)}` : '999';
}

/** 归属键里的目录部分。 */
function dirOf(key) {
  return key.includes('/') ? key.slice(0, key.lastIndexOf('/')) : '';
}

/** 分类目录名去掉序号前缀：「1. 待机与呼吸」→「待机与呼吸」。 */
function stripOrder(dir) {
  return dir.replace(/^\d+\.\s*/, '');
}

/** 形象清单里的动作。 */
async function modelClips(modelId) {
  if (!modelId) return [];
  try {
    const raw = await readFile(join(RAW_DIR, MODELS_ID, modelId, 'avatar.json'), 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data.clips) ? data.clips : [];
  } catch {
    return [];
  }
}

/* ------------------------------ 房间与形象 ------------------------------ */

const MODELS_ID = 'models';

/** 形象注册表：index.json。页面不直接编辑它，模型卡片的改动写回这里。 */
async function readModelIndex() {
  try {
    const raw = await readFile(join(RAW_DIR, MODELS_ID, 'index.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.models) ? parsed : { models: [] };
  } catch {
    return { models: [] };
  }
}

/** 写注册表：.assets 是源，assets 是工程实际用的那份，两份一起写。 */
async function writeModelIndex(data) {
  const text = `${JSON.stringify(data, null, 2)}
`;
  await mkdir(join(RAW_DIR, MODELS_ID), { recursive: true });
  await mkdir(join(OUT_DIR, MODELS_ID), { recursive: true });
  await writeFile(join(RAW_DIR, MODELS_ID, 'index.json'), text, 'utf8');
  await writeFile(join(OUT_DIR, MODELS_ID, 'index.json'), text, 'utf8');
}

/** 小窝的房间：清单里的房间为准，没有清单就按目录来。 */
export async function houseRooms() {
  let rooms = [];
  try {
    const raw = await readFile(join(RAW_DIR, 'house', 'manifest.json'), 'utf8');
    const data = JSON.parse(raw);
    rooms = (data.rooms || []).map((room) => ({ id: room.id, label: room.label || room.id }));
  } catch {
    /* 清单还没建，按目录来 */
  }
  if (!rooms.length) {
    const entries = await readdir(join(RAW_DIR, 'house'), { withFileTypes: true }).catch(() => []);
    rooms = entries.filter((entry) => entry.isDirectory()).map((entry) => ({ id: entry.name, label: entry.name }));
  }
  const category = CATEGORY_MAP.get('house');
  const files = await walk(join(RAW_DIR, 'house'));
  for (const room of rooms) {
    room.count = files.filter((file) => inScope(category, file.rel, room.id)).length;
  }
  return rooms;
}

/** 模型卡片：注册表里的每条，加上它自己的素材清单。 */
export async function modelCards() {
  const index = await readModelIndex();
  const models = [];
  for (const model of index.models) {
    const { items } = await listCategory(MODELS_ID, model.id);
    const manifests = items.filter((item) => item.ext === '.json').map((item) => item.rel);
    if (model.manifest && !manifests.includes(model.manifest)) manifests.push(model.manifest);
    models.push({ ...model, items, manifests });
  }
  return { models };
}

/** 新建一个形象：建目录、写一份空清单、注册表加一条。 */
export async function createModel({ id, name, type }) {
  const modelId = sanitizeId(id);
  if (!modelId) throw new Error('形象标识不能用');
  const index = await readModelIndex();
  if (index.models.some((model) => model.id === modelId)) throw new Error(`形象 ${modelId} 已经存在`);
  const modelName = String(name || '').trim() || modelId;
  const modelType = type === 'spine' ? 'spine' : 'video';

  const manifest = `${JSON.stringify({ id: modelId, name: modelName, type: modelType, clips: [] }, null, 2)}
`;
  for (const dir of [join(RAW_DIR, MODELS_ID, modelId), join(OUT_DIR, MODELS_ID, modelId)]) {
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'avatar.json'), manifest, 'utf8');
  }

  const model = {
    id: modelId,
    name: modelName,
    type: modelType,
    manifest: `${modelId}/avatar.json`,
    avatar: '',
    portrait: '',
  };
  index.models.push(model);
  await writeModelIndex(index);
  return model;
}

/** 改模型卡片：只动注册表里那几条字段。 */
export async function updateModel(id, patch) {
  const index = await readModelIndex();
  const model = index.models.find((item) => item.id === id);
  if (!model) throw new Error(`形象 ${id} 不存在`);
  for (const key of ['name', 'type', 'avatar', 'portrait', 'manifest']) {
    if (typeof patch?.[key] === 'string') model[key] = patch[key];
  }
  await writeModelIndex(index);
  return model;
}

/** 删掉一个形象：目录与注册表一起清。 */
export async function deleteModel(id) {
  const index = await readModelIndex();
  const at = index.models.findIndex((model) => model.id === id);
  if (at < 0) throw new Error(`形象 ${id} 不存在`);
  index.models.splice(at, 1);
  await rm(join(RAW_DIR, MODELS_ID, id), { recursive: true, force: true });
  await rm(join(OUT_DIR, MODELS_ID, id), { recursive: true, force: true });
  await writeModelIndex(index);
  return true;
}

/** 形象里的文件改名或删除后，注册表里指着它的路径跟着改。 */
async function syncModelRefs({ renamed = [], removed = [] }) {
  const index = await readModelIndex();
  let changed = false;
  for (const model of index.models) {
    for (const key of ['avatar', 'portrait', 'manifest']) {
      const value = model[key];
      if (typeof value !== 'string' || !value) continue;
      for (const [oldRel, newRel] of renamed) {
        const bare = oldRel.replace(/^[^/]+\//, '');
        if (value === oldRel || value === bare) {
          model[key] = newRel;
          changed = true;
        }
      }
      for (const rel of removed) {
        if (value === rel || value === rel.replace(/^[^/]+\//, '')) {
          model[key] = '';
          changed = true;
        }
      }
    }
  }
  if (changed) await writeModelIndex(index);
}

function sanitizeId(id) {
  return String(id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
}

/* ---------------------------------- 体检 ---------------------------------- */

/**
 * 体检：找出坏引用、孤儿产物与没应用的原始素材。
 * 坏引用：清单指向的文件不存在。孤儿产物：assets 里的文件没有对应的原始素材。
 */
export async function audit() {
  const report = [];
  for (const category of CATEGORY_MAP.values()) {
    const rawFiles = await walk(join(RAW_DIR, category.id));
    const outFiles = await walk(join(OUT_DIR, category.id));
    const map = await namingMap(category);

    const outSet = new Set(outFiles.map((file) => file.rel));
    const mapping = new Map();
    const outRels = new Set();
    for (const file of rawFiles) {
      const rel = outRel(category, file.rel, map, outSet);
      mapping.set(file.rel, rel);
      outRels.add(rel);
    }

    const orphans = outFiles
      .filter((file) => !outRels.has(file.rel))
      .map((file) => file.rel);

    const broken = [];
    const outManifest = await readOutManifest(category);
    if (outManifest) {
      for (const rel of collectRefs(outManifest, category.id)) {
        if (!outSet.has(rel)) broken.push(rel);
      }
    }

    const pending = rawFiles
      .filter((file) => !isCompanion(category, file.rel))
      .filter((file) => !outFiles.some((out) => out.rel === mapping.get(file.rel) && out.mtime >= file.mtime))
      .map((file) => file.rel);

    report.push({
      id: category.id,
      label: category.label,
      orphans,
      broken,
      pending,
    });
  }
  return report;
}

/** 项目实际使用的清单（在 assets 里）。 */
async function readOutManifest(category) {
  try {
    const raw = await readFile(join(OUT_DIR, category.id, category.manifest?.file ?? 'manifest.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** 清单里所有指向本分类资源的路径。 */
function collectRefs(node, categoryId, found = []) {
  if (typeof node === 'string') {
    const rel = refRel(node, categoryId);
    if (rel) found.push(rel);
    return found;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, categoryId, found);
    return found;
  }
  if (node && typeof node === 'object') {
    for (const key of Object.keys(node)) collectRefs(node[key], categoryId, found);
  }
  return found;
}

/** 把清单里的资源路径还原成 assets 里的相对路径，占位符不算引用。 */
function refRel(value, categoryId) {
  if (value.includes('{')) return null;
  const abs = `/assets/${categoryId}/`;
  const at = value.indexOf(abs);
  if (at >= 0) return value.slice(at + abs.length);
  const rel = `${categoryId}/`;
  return value.startsWith(rel) ? value.slice(rel.length) : null;
}

/* ---------------------------------- 增删改 ---------------------------------- */

/** 上传原始素材。scope 是子目录（房间或形象）。 */
export async function upload(categoryId, files, scope = '') {
  const dir = join(RAW_DIR, categoryId, scope);
  await mkdir(dir, { recursive: true });
  const saved = [];
  for (const file of files) {
    const name = sanitize(file.name);
    const target = join(dir, name);
    await writeFile(target, Buffer.from(file.data));
    saved.push(scope ? `${scope}/${name}` : name);
  }
  return saved;
}

/** 重命名原始素材，同时同步已存在的产物与清单。 */
export async function renameItem(categoryId, rel, nextName) {
  const category = CATEGORY_MAP.get(categoryId);
  const from = join(RAW_DIR, categoryId, rel);
  const name = sanitize(nextName);
  const parent = rel.split('/').slice(0, -1).join('/');
  const toRel = parent ? `${parent}/${name}` : name;
  const to = join(RAW_DIR, categoryId, toRel);
  if (toRel === rel) return toRel;
  await rename(from, to);
  const map = await namingMap(category);
  const outSet = new Set((await walk(join(OUT_DIR, categoryId))).map((f) => f.rel));

  const companion = companionOf(category, rel);
  if (companion) {
    const fromThumb = join(RAW_DIR, categoryId, companion);
    const thumbName = `thumbs/${name}`;
    await rename(fromThumb, join(RAW_DIR, categoryId, thumbName)).catch(() => {});
    await rename(
      join(OUT_DIR, categoryId, outRel(category, companion, map, outSet)),
      join(OUT_DIR, categoryId, outRel(category, thumbName, map, outSet)),
    ).catch(() => {});
  }

  const oldOut = join(OUT_DIR, categoryId, outRel(category, rel, map, outSet));
  const newOut = join(OUT_DIR, categoryId, outRel(category, toRel, map, outSet));
  try {
    await rename(oldOut, newOut);
  } catch {
    /* 产物还没生成，忽略 */
  }
  await syncEntries(category, { renamed: [[rel, toRel]] });
  if (category.id === MODELS_ID) await syncModelRefs({ renamed: [[rel, toRel]] });
  return toRel;
}

/** 替换原始素材内容，并让产物失效。 */
export async function replaceItem(categoryId, rel, data) {
  const target = join(RAW_DIR, categoryId, rel);
  await writeFile(target, Buffer.from(data));
  return true;
}

/** 删除原始素材（可选连带产物），清单里对应的那条也去掉。 */
export async function removeItems(categoryId, rels, withOutput = true) {
  const category = CATEGORY_MAP.get(categoryId);
  const map = await namingMap(category);
  const outSet = new Set((await walk(join(OUT_DIR, categoryId))).map((f) => f.rel));
  for (const rel of rels) {
    await rm(join(RAW_DIR, categoryId, rel), { force: true });
    if (withOutput) {
      await rm(join(OUT_DIR, categoryId, outRel(category, rel, map, outSet)), { force: true });
    }
  }
  await syncEntries(category, { removed: rels });
  if (category.id === MODELS_ID) await syncModelRefs({ removed: rels });
  return true;
}

/**
 * 素材改名或删除后，清单跟着改：
 * 改名改标识与资源路径，删除去掉那一条。
 */
async function syncEntries(category, { renamed = [], removed = [] }) {
  if (!category.manifest) return;
  const manifest = await readManifest(category);
  if (!manifest) return;
  const data = manifest.data;
  const list = data[category.manifest.list];
  if (!Array.isArray(list)) return;
  const map = await namingMap(category);

  for (const rel of removed) {
    const id = basenameNoExt(rel);
    const index = list.findIndex((entry) => entry.id === id);
    if (index >= 0) list.splice(index, 1);
  }

  for (const [oldRel, newRel] of renamed) {
    const entry = list.find((item) => item.id === basenameNoExt(oldRel));
    if (!entry) continue;
    entry.id = basenameNoExt(newRel);
    for (const key of Object.keys(entry)) {
      if (typeof entry[key] === 'string') {
        entry[key] = replacePath(entry[key], category, newRel, map);
      }
    }
  }

  await writeRawManifest(category, data);
  await writeOutManifest(category, data);
}

/** 清单里的资源路径换成新文件名的产物路径。 */
function replacePath(value, category, newRel, map) {
  const prefix = `/assets/${category.id}/`;
  const at = value.indexOf(prefix);
  if (at < 0) return value;
  const tail = value.slice(at + prefix.length);
  const file = outRel(category, newRel, map).split('/').pop();
  const next = tail.includes('/') ? tail.replace(/[^/]+$/, file) : file;
  return prefix + next;
}

function sanitize(name) {
  return basename(String(name).replace(/\\/g, '/')).replace(/[<>:"|?*]/g, '_');
}

/** 目录占用统计。 */
export async function usage() {
  const sizeOf = async (dir) => {
    let total = 0;
    for (const file of await walk(dir)) total += file.size;
    return total;
  };
  const per = {};
  for (const category of CATEGORY_MAP.keys()) {
    per[category] = {
      raw: await sizeOf(join(RAW_DIR, category)),
      out: await sizeOf(join(OUT_DIR, category)),
    };
  }
  return per;
}
