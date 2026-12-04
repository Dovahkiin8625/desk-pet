// 把全国省级边界转成 SVG 路径：assets/travel/map.json。
//
//   node scripts/assets/travel/build-map.mjs
//
// 数据来自 geojson.cn（公开的省级行政区边界）。转换在构建期做一次，
// 运行时只读产出的 map.json，不联网。
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const OUT_DIR = join(ROOT, 'assets', 'travel');

const SOURCE = 'https://geojson.cn/api/china/1.6.2/china.json';

/** 画布尺寸：竖着的中国地图用这个比例。 */
const WIDTH = 1000;
const HEIGHT = 820;
/** 四周留白（像素）。 */
const PAD = 12;

/** 边界上两点靠得太近就合并——省界点太密会让文件大得没必要。 */
const MIN_STEP = 0.0016;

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
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < MIN_STEP * WIDTH) continue;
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

async function main() {
  const geo = await fetchGeo();
  const features = (geo.features || []).filter((f) => f?.geometry);

  // 画布范围：所有陆地的外接矩形（十段线与南海诸岛单独处理）。
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  const eachRing = (ring) => {
    for (const [lng, lat] of ring) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  };
  const eachPolygon = (poly) => poly.forEach(eachRing);
  const eachGeometry = (g) => {
    if (g.type === 'Polygon') eachPolygon(g.coordinates);
    else if (g.type === 'MultiPolygon') g.coordinates.forEach(eachPolygon);
  };
  for (const f of features) {
    if (f.properties?.name === '十段线') continue;
    eachGeometry(f.geometry);
  }

  const spanLng = maxLng - minLng;
  const spanLat = maxLat - minLat;
  // 等比缩放：经度按 cos(纬度) 收缩，不然地图会被拉扁。
  const scale = Math.min((WIDTH - PAD * 2) / spanLng, (HEIGHT - PAD * 2) / spanLat);
  const project = (lng, lat) => [
    PAD + (lng - minLng) * scale,
    PAD + (maxLat - lat) * scale,
  ];

  const provinces = [];
  for (const f of features) {
    const name = String(f.properties?.name || '');
    if (!name || name === '十段线' || name === '南海诸岛') continue;
    const paths = geometryPaths(f.geometry, project);
    if (!paths.length) continue;
    provinces.push({
      name,
      code: String(f.properties?.code || ''),
      center: f.properties?.center
        ? project(f.properties.center[0], f.properties.center[1]).map((v) => Number(v.toFixed(1)))
        : null,
      paths,
    });
  }

  const out = {
    width: WIDTH,
    height: HEIGHT,
    provinces,
  };
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'map.json'), `${JSON.stringify(out)}\n`, 'utf8');
  console.log(`写出 ${provinces.length} 个省，${(JSON.stringify(out).length / 1024).toFixed(0)}KB`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
