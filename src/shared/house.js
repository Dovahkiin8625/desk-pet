/**
 * 「家」的场景片：选片逻辑。
 *
 * 一个房间有若干条视频，每条对应一种（季节 · 时段 · 天气）。
 * 打开成长页时按**当前时间与真实天气**挑一条最接近的播。
 *
 * 纯函数，不引 electron，可单测。
 */
import { isRainCode, isSnowCode, seasonForMonth } from './weatherEffect.js';

export { seasonForMonth };

/** 时段：按小时分。 */
export const HOUSE_PHASES = Object.freeze(['morning', 'noon', 'afternoon', 'dusk', 'night']);

/** 天气档：跟素材里的四种天气一一对应。 */
export const HOUSE_WEATHERS = Object.freeze(['clear', 'overcast', 'rain', 'snow']);

/**
 * 小时 → 时段。
 *
 * 夜里 21 点到凌晨 4 点是夜，5–9 点清晨，10–14 点正午，
 * 15–17 点午后，18–20 点黄昏。
 */
export function phaseForHour(hour) {
  const h = Math.floor(Number(hour));
  if (!Number.isFinite(h)) return 'morning';
  if (h >= 21 || h <= 4) return 'night';
  if (h <= 9) return 'morning';
  if (h <= 14) return 'noon';
  if (h <= 17) return 'afternoon';
  return 'dusk';
}

/**
 * WMO 天气代码 → 天气档。
 *
 * 没有天气数据（null）时按晴天算——总得给用户看点什么。
 */
export function weatherKindForCode(code) {
  const c = Number(code);
  if (!Number.isFinite(c)) return 'clear';
  if (isSnowCode(c)) return 'snow';
  if (isRainCode(c)) return 'rain';
  // 1/2/3 多云、45/48 雾：都算「阴」。
  if (c === 1 || c === 2 || c === 3 || c === 45 || c === 48) return 'overcast';
  return 'clear';
}

/**
 * 挑一条最合适的片子。
 *
 * 分数从高到低：季节+时段+天气全中 → 时段+天气 → 时段 → 天气 → 季节。
 * 全不中就拿第一条（每间房都至少有一条兜底）。
 */
export function pickHouseVariant(variants, { month, hour, code } = {}) {
  const list = Array.isArray(variants) ? variants.filter((v) => v && v.file) : [];
  if (!list.length) return null;
  const season = seasonForMonth(month);
  const phase = phaseForHour(hour);
  const weather = weatherKindForCode(code);

  let best = null;
  let bestScore = -1;
  for (const v of list) {
    let score = 0;
    if (v.phase === phase) score += 4;
    if (v.weather === weather) score += 2;
    if (v.season === season) score += 1;
    if (!best || score > bestScore) {
      best = v;
      bestScore = score;
    }
  }
  return best;
}

/**
 * 房间解锁：等级到了就是解锁了。
 *
 * 变体不单独设门槛——房间开了，屋里几种天气就都能看。
 */
export function isHouseRoomUnlocked(room, level) {
  if (!room) return false;
  const need = Math.max(1, Number(room.level) || 1);
  return Number(level || 1) >= need;
}

/**
 * 给界面用的房间表：标出解锁与否，并给每间房选好当前该播的那条。
 */
export function houseRoomsFor(manifest, { level = 1, month, hour, code } = {}) {
  const rooms = Array.isArray(manifest?.rooms) ? manifest.rooms : [];
  return rooms.map((room) => {
    const unlocked = isHouseRoomUnlocked(room, level);
    const variants = Array.isArray(room.variants) ? room.variants : [];
    const current = pickHouseVariant(variants, { month, hour, code });
    return {
      id: room.id,
      label: room.label,
      level: Math.max(1, Number(room.level) || 1),
      unlocked,
      variants,
      current,
    };
  });
}
