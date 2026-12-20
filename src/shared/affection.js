/**
 * 好感度与小玩意：纯函数，不引 electron，可单测。
 *
 * 好感度靠「在场」攒：在线每分钟一点，互动另外加点。
 * 攒出的进度会让 Miya 翻出小玩意——阶段越高，能翻出的东西越稀有。
 */

import { TRINKETS, trinketById } from './trinkets.js';

/** 亲密度阶段：门槛是好感点数，够到就进下一档。 */
export const AFFECTION_STAGES = Object.freeze([
  { name: '陌生', need: 0 },
  { name: '熟悉', need: 60 },
  { name: '依赖', need: 240 },
  { name: '默契', need: 720 },
  { name: '唯一', need: 1800 },
]);

/** 在场一分钟加多少点。 */
export const AFFECTION_PER_MINUTE = 1;
/** 攒多少进度能翻出一件小玩意。 */
export const FOCUS_PER_FIND = 25;
/** 一次打卡的加分。 */
export const CHECKIN_AFFECTION = 20;
/** 答对一题的加分。 */
export const QUIZ_AFFECTION = 10;
/** 打开一次家页的加分。 */
export const VISIT_AFFECTION = 3;
/** 打开家页的冷却：这段时间里再打开也不加分。 */
export const VISIT_COOLDOWN_MS = 10 * 60 * 1000;

/** 新的好感度数据。 */
export function defaultAffection() {
  return { points: 0, focus: 0, lastVisitAt: 0, found: [] };
}

/** 把读到的（可能损坏的）好感度数据规整成合法状态。 */
export function sanitizeAffection(raw) {
  const base = defaultAffection();
  if (!raw || typeof raw !== 'object') return base;
  const found = (Array.isArray(raw.found) ? raw.found : [])
    .filter((f) => f && typeof f.id === 'string' && trinketById(f.id))
    .map((f) => ({
      id: String(f.id),
      at: Math.max(0, Math.floor(Number(f.at)) || 0),
      /** 在哪儿找到的：家里翻的 or 旅游路上捡的。 */
      place: String(f.place || ''),
      /** 找到时的那句话（旅游捡的会另写一句）。 */
      word: String(f.word || ''),
    }));
  const seen = new Set();
  return {
    points: Math.max(0, Math.floor(Number(raw.points)) || 0),
    focus: Math.max(0, Math.floor(Number(raw.focus)) || 0),
    ...(typeof raw.mealDay === 'string' ? {mealDay:raw.mealDay} : {}),
    lastVisitAt: Math.max(0, Math.floor(Number(raw.lastVisitAt)) || 0),
    found: found.filter((f) => (seen.has(f.id) ? false : seen.add(f.id))),
  };
}

/**
 * 记下一件找到过的小玩意。
 *
 * 小玩意有两种来路：在家翻出来的（`place` 是家里那个地方），
 * 或者是旅游路上捡的（`place` 是那个景点，`word` 另写一句）。
 */
export function addFoundTrinket(state, id, now, place = '', word = '') {
  const aff = sanitizeAffection(state?.affection);
  const trinketId = String(id || '');
  if (!trinketById(trinketId)) return state;
  if (aff.found.some((f) => f.id === trinketId)) return state;
  return {
    ...state,
    affection: {
      ...aff,
      found: [
        ...aff.found,
        {
          id: trinketId,
          at: Math.max(0, Math.floor(Number(now)) || 0),
          place: String(place || ''),
          word: String(word || ''),
        },
      ],
    },
  };
}

/**
 * 点数 → 阶段与进度。
 *
 * 最后一档没有下一段：need 为 0，进度算满。
 */
export function affectionStage(points) {
  const p = Math.max(0, Math.floor(Number(points)) || 0);
  let index = 0;
  for (let i = 0; i < AFFECTION_STAGES.length; i += 1) {
    if (p >= AFFECTION_STAGES[i].need) index = i;
  }
  const cur = AFFECTION_STAGES[index];
  const next = AFFECTION_STAGES[index + 1] || null;
  const need = next ? next.need - cur.need : 0;
  const into = need ? p - cur.need : 0;
  return {
    index,
    name: cur.name,
    nextName: next ? next.name : '',
    into,
    need,
    ratio: need ? Math.min(1, into / need) : 1,
    max: !next,
  };
}

/** 好感度点数与阶段。 */
export function affectionOf(state) {
  const aff = state?.affection || defaultAffection();
  return { ...affectionStage(aff.points), points: aff.points };
}

/**
 * 在场若干分钟：加点、攒进度，够进度就翻出一件小玩意。
 *
 * 一次最多翻三件：离线补算不会走这里，在场时长攒太狠也不好看。
 */
export function accrueAffection(state, minutes, now, rand = Math.random) {
  const aff = sanitizeAffection(state?.affection);
  const mins = Math.max(0, Math.floor(Number(minutes)) || 0);
  if (!mins) return { state, found: [] };

  const points = aff.points + mins * AFFECTION_PER_MINUTE;
  let focus = Math.min(FOCUS_PER_FIND, aff.focus + mins);
  const found = [];
  const owned = new Set(aff.found.map((f) => f.id));

  const stage = affectionStage(points).index;
  for (let i = 0; i < 3 && focus >= FOCUS_PER_FIND; i += 1) {
    const pool = TRINKETS.filter((t) => t.stage <= stage && !owned.has(t.id));
    if (!pool.length) break;
    const pick = pool[Math.floor(rand() * pool.length) % pool.length];
    owned.add(pick.id);
    found.push({ ...pick, at: Number(now) || 0 });
    focus -= FOCUS_PER_FIND;
  }

  return {
    state: {
      ...state,
      affection: {
        ...aff,
        points,
        focus,
        found: [...aff.found, ...found.map((f) => ({ id: f.id, at: f.at }))],
      },
    },
    found,
  };
}

/** 互动加分。 */
export function grantAffection(state, amount, now) {
  const aff = sanitizeAffection(state?.affection);
  const add = Math.max(0, Math.floor(Number(amount)) || 0);
  if (!add) return { state, points: aff.points, stageUp: false };
  const before = affectionStage(aff.points).index;
  const points = aff.points + add;
  return {
    state: {
      ...state,
      affection: { ...aff, points },
    },
    points,
    stageUp: affectionStage(points).index > before,
  };
}

/**
 * 打开家页：给点好感度，冷却期内不给。
 */
export function visitHouse(state, now) {
  const aff = sanitizeAffection(state?.affection);
  const t = Number(now) || 0;
  // 从没来过（lastVisitAt 为 0）就不算在冷却里。
  const since = aff.lastVisitAt > 0 ? t - aff.lastVisitAt : Infinity;
  if (since < VISIT_COOLDOWN_MS) {
    return { state, points: aff.points, gained: 0, cooled: true };
  }
  const r = grantAffection(state, VISIT_AFFECTION, t);
  return {
    state: {
      ...r.state,
      affection: { ...r.state.affection, lastVisitAt: t },
    },
    points: r.points,
    gained: VISIT_AFFECTION,
    cooled: false,
  };
}
