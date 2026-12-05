// 把全国省级边界转成 SVG 路径：assets/travel/map.json。
//
//   node scripts/assets/travel/build-map.mjs
//
// 数据来自 geojson.cn（公开的省级行政区边界）。转换在构建期做一次，
// 运行时只读产出的 map.json，不联网。
//
// 投影用 Albers 等积圆锥（中央经线 105°，标准纬线 25°/47°）——
// 中国地图的通用投影，等积保证面积不失真，圆锥保证东西向不被拉宽。
// 画布尺寸由投影后的实际范围决定，不留空白。
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const OUT_DIR = join(ROOT, 'assets', 'travel');

const SOURCE = 'https://geojson.cn/api/china/1.6.2/china.json';

/** 画布宽度。高度由内容决定。 */
const WIDTH = 1000;
/** 四周留白（像素）。 */
const PAD = 10;

/** 南海诸岛插图：右下角一个小框，跟正式地图一样。 */
const INSET_W = 132;
const INSET_H = 176;
const INSET_GAP = 26;

/** 边界上两点靠得太近就合并——省界点太密会让文件大得没必要。 */
const MIN_STEP = 1.5;

const RAD = Math.PI / 180;

/**
 * Albers 等积圆锥投影。
 *
 * @param {number} lng 经度
 * @param {number} lat 纬度
 * @returns {[number, number]} 平面坐标（x 向东，y 向北）
 */
function albers(lng, lat) {
  const lon0 = 105 * RAD;
  const lat1 = 25 * RAD;
  const lat2 = 47 * RAD;
  const lat0 = 35 * RAD;
  const n = (Math.sin(lat1) + Math.sin(lat2)) / 2;
  const c = Math.cos(lat1) ** 2 + 2 * n * Math.sin(lat1);
  const rho = Math.sqrt(c - 2 * n * Math.sin(lat * RAD)) / n;
  const rho0 = Math.sqrt(c - 2 * n * Math.sin(lat0)) / n;
  const theta = n * (lng * RAD - lon0);
  return [rho * Math.sin(theta), rho0 - rho * Math.cos(theta)];
}

async function fetchGeo() {
  const res = await fetch(SOURCE);
  if (!res.ok) throw new Error(`拉地图失败：${res.status}`);
  return res.json();
}

/** 一圈坐标 → 一段 SVG path。 */
function ringToPath(ring, project) {
  let d = '';
  let last = null;
  for (const [lng, lat] of ring) {
    const p = project(lng, lat);
    if (!p) continue;
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < MIN_STEP) continue;
    d += `${d ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    last = p;
  }
  return d ? `${d}Z` : '';
}

/** 一块地（省）→ 一段 path。它可能是多块（岛），所以是数组。 */
function polygonToPaths(polygon, project) {
  const out = [];
  for (const ring of polygon || []) {
    const d = ringToPath(ring, project);
    if (d) out.push(d);
  }
  return out;
}

/** 一块地的所有环（多边形 + 内环）。 */
function geometryPaths(geometry, project) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return polygonToPaths(geometry.coordinates, project);
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.flatMap((poly) => polygonToPaths(poly, project));
  }
  return [];
}

/** 一条折线 → 一段 SVG path（不闭合）。 */
function lineToPath(line, project) {
  let d = '';
  let last = null;
  for (const [lng, lat] of line) {
    const p = project(lng, lat);
    if (!p) continue;
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < MIN_STEP) continue;
    d += `${d ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    last = p;
  }
  return d;
}

async function main() {
  const geo = await fetchGeo();
  const features = (geo.features || []).filter((f) => f?.geometry);

  const mainland = features.filter(
    (f) => f.properties?.name !== '十段线' && f.properties?.name !== '南海诸岛',
  );
  const southSea = features.find((f) => f.properties?.name === '南海诸岛');
  const tenDash = features.find((f) => f.properties?.name === '十段线');

  // 先投影，算出实际范围，再决定画布多高——不留空白。
  const projected = new Map();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const f of mainland) {
    const pts = [];
    const eachRing = (ring) => {
      for (const [lng, lat] of ring) {
        const p = albers(lng, lat);
        pts.push(p);
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
    };
    const eachPolygon = (poly) => poly.forEach(eachRing);
    const eachGeometry = (g) => {
      if (g.type === 'Polygon') eachPolygon(g.coordinates);
      else if (g.type === 'MultiPolygon') g.coordinates.forEach(eachPolygon);
    };
    eachGeometry(f.geometry);
    projected.set(f, pts);
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const contentW = WIDTH - PAD * 2;
  const scale = contentW / spanX;
  const contentH = spanY * scale;

  // 插图排在右下角，主图右下本来就是海，不压陆地。
  const insetX = WIDTH - PAD - INSET_W;
  const insetY = PAD + contentH - INSET_H;
  const HEIGHT = Math.round(PAD * 2 + contentH);

  /** 主图投影：平面坐标 → 画布坐标。 */
  const project = (lng, lat) => {
    const [x, y] = albers(lng, lat);
    return [PAD + (x - minX) * scale, PAD + (maxY - y) * scale];
  };

  const provinces = [];
  for (const f of mainland) {
    const name = String(f.properties?.name || '');
    if (!name) continue;
    const paths = geometryPaths(f.geometry, project);
    if (!paths.length) continue;
    const center = f.properties?.center;
    provinces.push({
      name,
      code: String(f.properties?.code || ''),
      center: center
        ? project(center[0], center[1]).map((v) => Number(v.toFixed(1)))
        : null,
      paths,
    });
  }

  // 南海诸岛插图：单独一套缩放，十段线一起画进去。
  const inset = { x: insetX, y: insetY, w: INSET_W, h: INSET_H, islands: [], lines: [] };
  {
    const polys = (southSea?.geometry?.coordinates || []).filter((poly) => {
      // 最后两块是「缩略图」的框，不是岛。
      let a = Infinity;
      let b = -Infinity;
      let c = Infinity;
      let d = -Infinity;
      for (const ring of poly) {
        for (const [lng, lat] of ring) {
          if (lng < a) a = lng;
          if (lng > b) b = lng;
          if (lat < c) c = lat;
          if (lat > d) d = lat;
        }
      }
      return b - a < 6 && d - c < 6;
    });
    const lons = [];
    const lats = [];
    for (const poly of polys) {
      for (const ring of poly) {
        for (const [lng, lat] of ring) {
          lons.push(lng);
          lats.push(lat);
        }
      }
    }
    for (const line of tenDash?.geometry?.coordinates || []) {
      for (const [lng, lat] of line) {
        lons.push(lng);
        lats.push(lat);
      }
    }
    const lo0 = Math.min(...lons);
    const lo1 = Math.max(...lons);
    const la0 = Math.min(...lats);
    const la1 = Math.max(...lats);
    // 等比塞进插图框。
    const s = Math.min(
      (INSET_W - 14) / (lo1 - lo0),
      (INSET_H - 14) / (la1 - la0),
    );
    const insetProject = (lng, lat) => [
      inset.x + INSET_W / 2 + (lng - (lo0 + lo1) / 2) * s,
      inset.y + INSET_H / 2 - (lat - (la0 + la1) / 2) * s,
    ];
    for (const poly of polys) {
      const d = polygonToPaths(poly, insetProject);
      if (d.length) inset.islands.push(...d);
    }
    for (const line of tenDash?.geometry?.coordinates || []) {
      const d = lineToPath(line, insetProject);
      if (d) inset.lines.push(d);
    }
  }

  const out = { width: WIDTH, height: HEIGHT, provinces, inset };
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'map.json'), `${JSON.stringify(out)}\n`, 'utf8');
  console.log(
    `写出 ${provinces.length} 个省，画布 ${WIDTH}×${HEIGHT}，` +
      `${(JSON.stringify(out).length / 1024).toFixed(0)}KB`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
