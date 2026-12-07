/**
 * 定位：家在哪儿，景点在哪儿。
 *
 * 自动定位按 IP 查（能查到城市，精度到市区就够算路程了）；
 * 手动设置按地名查经纬度。
 *
 * 这个模块不引 electron，单元测试能直接跑。
 */

import { geocode } from './assistant/weather.js';

/** 查位置的超时：查不着就算了，不能把出发卡住。 */
const TIMEOUT_MS = 4000;

/** 按 IP 定位的地址。 */
const IP_LOOKUP_URL = 'http://ip-api.com/json/?lang=zh-CN';

/**
 * 自动定位：按 IP 找出现在在哪个城市。
 *
 * 查不到就返回 null（没网、或这个 IP 查不出来）。
 */
export async function autoLocate(fetchImpl = fetch) {
  const res = await fetchImpl(IP_LOOKUP_URL, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data || data.status !== 'success') return null;
  const latitude = Number(data.lat);
  const longitude = Number(data.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return {
    name: String(data.city || data.regionName || '').trim(),
    latitude,
    longitude,
  };
}

/**
 * 按地名查经纬度：手动设置家的时候用，景点坐标也走这里。
 */
export async function geocodePlace(name, fetchImpl = fetch) {
  const q = String(name || '').trim();
  if (!q) return null;
  const withTimeout = (url) => fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  try {
    const hit = await geocode(q, withTimeout);
    if (!hit) return null;
    return { name: hit.name || q, latitude: hit.latitude, longitude: hit.longitude };
  } catch {
    return null;
  }
}
