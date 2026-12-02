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
export async function listCategory(categoryId) {
  const category = CATEGORY_MAP.get(categoryId);
  if (!category) throw new Error(`未知分类 ${categoryId}`);
  const rawFiles = await walk(join(RAW_DIR, categoryId));
  const outFiles = new Map((await walk(join(OUT_DIR, categoryId))).map((f) => [f.rel, f]));
  const map = await namingMap(category);

  const visible = rawFiles.filter((file) => !isCompanion(category, file.rel));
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

/** 壁纸的缩略图由主图带出来，单独列出来只会碍眼。 */
function isCompanion(category, rel) {
  return category.id === 'wallpapers' && rel.startsWith('thumbs/');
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
  return results;
}

/**
 * 清单同步：应用完素材后，把清单里指向原图的路径改成产物路径。
 * 素材信息由页面上的配置负责，这里只管路径。
 */
async function syncManifest(category) {
  if (!category.manifest) return;
  const manifest = await readManifest(category);
  if (!manifest) return;
  await writeManifest(category, manifest.data);
}

/** 清单两份一起写：.assets 原样，assets 里的路径按产物名改写。 */
async function writeManifest(category, data) {
  const text = `${JSON.stringify(data, null, 2)}
`;
  await writeFile(join(RAW_DIR, category.id, category.manifest.file), text, 'utf8');
  await writeFile(
    join(OUT_DIR, category.id, category.manifest.file),
    `${JSON.stringify(rewritePaths(category, data), null, 2)}
`,
    'utf8',
  );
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
  await writeManifest(category, data);
  return data;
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

/** 上传原始素材。 */
export async function upload(categoryId, files) {
  const dir = join(RAW_DIR, categoryId);
  await mkdir(dir, { recursive: true });
  const saved = [];
  for (const file of files) {
    const name = sanitize(file.name);
    const target = join(dir, name);
    await writeFile(target, Buffer.from(file.data));
    saved.push(name);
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

  await writeManifest(category, data);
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
