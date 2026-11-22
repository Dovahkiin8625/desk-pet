/**
 * 成长系统的纯函数：经验曲线、签到、答题判分、成就判定、解锁表。
 *
 * 这个模块**不引 electron，也不碰文件系统**——主进程、渲染层都能用，
 * 单测也能直接跑。落盘与定时器在 `src/main/growth.js`。
 */

import { BUILTIN_MIYA_CLIP_ID_LIST } from './growthClipIds.js';

/** 挂机经验：每分钟。 */
export const IDLE_EXP_PER_MINUTE = 2;
/** 离线最多补算的时长（分钟）——一周不回来不该直接满级。 */
export const MAX_OFFLINE_MINUTES = 480;
/** 签到基础经验。 */
export const CHECKIN_EXP = 30;
/** 连续签到每多一天额外给的经验。 */
export const CHECKIN_STREAK_BONUS = 5;
/** 连续签到的额外经验上限。 */
export const MAX_STREAK_BONUS = 50;
/** 答对一题的经验。 */
export const QUIZ_CORRECT_EXP = 20;
/** 答错一题的经验。 */
export const QUIZ_WRONG_EXP = 5;
/** 出题节流：这段时间内不再出题。 */
export const QUIZ_THROTTLE_MS = 30 * 60 * 1000;
/** 答题卡的时限：到点没人答就撤掉（卡片是阻塞的，不撤会堵住后面的消息）。 */
export const QUIZ_CARD_TTL_MS = 2 * 60 * 1000;

/** 主题解锁等级。 */
export const THEME_UNLOCKS = Object.freeze({
  warm: 1,
  cool: 5,
  ink: 10,
  salt: 15,
  sakura: 20,
  moss: 25,
  night: 30,
});

/** Lv.1 免费保留的待机片段（spec §8 点名的三个）。 */
const FREE_IDLE_IDS = Object.freeze(['idle-1', 'idle-tilt', 'idle-think']);

/** 解锁池里分类的先后顺序（spec §8）：先补待机，再按这个顺序放动作。 */
const CATEGORY_ORDER = Object.freeze([
  '开心与喜悦',
  '害羞与心动',
  '困倦与放松',
  '问候与礼仪',
  '舞蹈与律动',
  '卖萌与搞怪',
  '音乐自娱',
  '惊讶与疑惑',
  '闹别扭与生气',
  '低落与委屈',
  '撒娇与祈求',
  '生活小动作',
]);

/** 升到 level+1 需要的累计经验。 */
export function levelThreshold(level) {
  const l = Math.max(1, Math.floor(level) || 1);
  const k = l - 1;
  return 100 + 50 * k + 10 * k * k;
}

/** 累计到 level 级一共要多少经验。 */
function cumulativeExp(level) {
  let sum = 0;
  for (let i = 1; i < level; i += 1) sum += levelThreshold(i);
  return sum;
}

/** 经验 → 等级与进度。 */
export function levelFromExp(exp) {
  const total = Math.max(0, Math.floor(exp) || 0);
  let level = 1;
  while (cumulativeExp(level + 1) <= total) level += 1;
  const need = levelThreshold(level);
  const into = total - cumulativeExp(level);
  return { level, into, need, ratio: need > 0 ? Math.min(1, into / need) : 0 };
}

/** 等级档位：每 5 级一档，图标名对应 shared/icons.js 里的线条 SVG。 */
export const LEVEL_TIERS = Object.freeze([
  { min: 1, icon: 'level-seed', label: '种子' },
  { min: 6, icon: 'level-sprout', label: '芽' },
  { min: 11, icon: 'level-leaves', label: '双叶' },
  { min: 16, icon: 'level-bud', label: '花苞' },
  { min: 21, icon: 'level-bloom', label: '开花' },
  { min: 26, icon: 'level-fruit', label: '结果' },
  { min: 31, icon: 'level-tree', label: '满枝' },
]);

/** 等级落在哪一档。等级非法时退回第一档。 */
export function levelTier(level) {
  const lv = Math.floor(Number(level));
  if (!Number.isFinite(lv) || lv < 1) return LEVEL_TIERS[0];
  let hit = LEVEL_TIERS[0];
  for (const t of LEVEL_TIERS) if (lv >= t.min) hit = t;
  return hit;
}

/** 该等级的档位图标名。 */
export function levelIconName(level) {
  return levelTier(level).icon;
}

/** 本地时区的日期键（'YYYY-MM-DD'）。签到按本地日历天算。 */
export function dateKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 日期键的前一天（用于判断是否连续）。 */
function previousDateKey(ts) {
  return dateKey(new Date(ts).getTime() - 24 * 60 * 60 * 1000);
}

/** 新的成长数据。 */
export function defaultGrowthState(now) {
  const t = Number(now) || 0;
  return {
    version: 1,
    exp: 0,
    level: 1,
    createdAt: t,
    lastSettleAt: t,
    runtimeMs: 0,
    checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
    quiz: { asked: 0, answered: 0, correct: 0 },
    achievements: {},
    unlockedActions: {},
  };
}

/** 把读到的（可能损坏的）数据规整成合法状态。读坏了就当新档，不抛错。 */
export function sanitizeGrowthState(raw, now) {
  const base = defaultGrowthState(now);
  if (!raw || typeof raw !== 'object') return base;
  const src = raw;
  const out = { ...base };
  out.version = 1;
  out.exp = Math.max(0, Math.floor(Number(src.exp)) || 0);
  out.level = Math.max(1, Math.floor(Number(src.level)) || 1);
  out.createdAt = Number(src.createdAt) || base.createdAt;
  out.lastSettleAt = Number(src.lastSettleAt) || base.lastSettleAt;
  out.runtimeMs = Math.max(0, Number(src.runtimeMs) || 0);
  const c = src.checkin || {};
  out.checkin = {
    lastDate: typeof c.lastDate === 'string' ? c.lastDate : '',
    streak: Math.max(0, Math.floor(Number(c.streak)) || 0),
    bestStreak: Math.max(0, Math.floor(Number(c.bestStreak)) || 0),
    total: Math.max(0, Math.floor(Number(c.total)) || 0),
  };
  const q = src.quiz || {};
  out.quiz = {
    asked: Math.max(0, Math.floor(Number(q.asked)) || 0),
    answered: Math.max(0, Math.floor(Number(q.answered)) || 0),
    correct: Math.max(0, Math.floor(Number(q.correct)) || 0),
  };
  out.achievements =
    src.achievements && typeof src.achievements === 'object' ? { ...src.achievements } : {};
  out.unlockedActions =
    src.unlockedActions && typeof src.unlockedActions === 'object' ? { ...src.unlockedActions } : {};
  // 等级以经验为准：数据被手改过时等级要跟得上。
  out.level = levelFromExp(out.exp).level;
  return out;
}

/**
 * 结算挂机经验。
 *
 * `opts.offline` 为真表示这次是启动时补算的离线时长——离线时间**不算陪伴时长**。
 */
export function settleIdle(state, now, opts = {}) {
  const s = state || defaultGrowthState(now);
  const t = Number(now) || 0;
  const last = Number(s.lastSettleAt) || 0;
  // 时钟被往回调时 elapsed 会是负数：这次不补经验，也不把 lastSettleAt 拨回去。
  const elapsed = Math.max(0, t - last);
  const minutes = Math.min(MAX_OFFLINE_MINUTES, Math.floor(elapsed / 60000));
  const gained = minutes * IDLE_EXP_PER_MINUTE;
  const next = {
    ...s,
    lastSettleAt: Math.max(last, t),
    runtimeMs: s.runtimeMs + (opts.offline ? 0 : elapsed),
  };
  const applied = grantExp(next, gained, t);
  return { state: applied.state, gained: applied.gained, levels: applied.levels };
}

/** 加经验并重算等级。 */
export function grantExp(state, amount, now) {
  const s = state || defaultGrowthState(now);
  const gained = Math.max(0, Math.floor(Number(amount)) || 0);
  const exp = Math.max(0, (Number(s.exp) || 0) + gained);
  const before = Math.max(1, Number(s.level) || 1);
  const after = levelFromExp(exp).level;
  const levels = [];
  for (let l = before + 1; l <= after; l += 1) levels.push(l);
  return { state: { ...s, exp, level: after }, gained, levels };
}

/**
 * 每日签到。
 *
 * `ts` 是用来判日期的时间戳（测试里可以传任意一天），`now` 是当前时刻。
 */
export function doCheckin(state, ts, now) {
  const s = state || defaultGrowthState(now);
  const t = Number(now) || 0;
  const key = dateKey(ts);
  if (s.checkin.lastDate === key) {
    return { state: s, ok: false, reason: 'already', gained: 0 };
  }
  const continuous = s.checkin.lastDate === previousDateKey(ts);
  const prevStreak = continuous ? s.checkin.streak : 0;
  const streak = prevStreak + 1;
  const gained =
    CHECKIN_EXP + Math.min(prevStreak, MAX_STREAK_BONUS / CHECKIN_STREAK_BONUS) * CHECKIN_STREAK_BONUS;
  const next = {
    ...s,
    checkin: {
      lastDate: key,
      streak,
      bestStreak: Math.max(s.checkin.bestStreak, streak),
      total: s.checkin.total + 1,
    },
  };
  const applied = grantExp(next, gained, t);
  return { state: applied.state, ok: true, reason: '', gained: applied.gained, levels: applied.levels };
}

/** 记一次出题（模型出了题并弹了卡）。 */
export function noteQuizAsked(state, now) {
  const s = state || defaultGrowthState(now);
  return { state: { ...s, quiz: { ...s.quiz, asked: s.quiz.asked + 1 } } };
}

/** 记一次作答并给经验。 */
export function grantQuiz(state, correct, now) {
  const s = state || defaultGrowthState(now);
  const t = Number(now) || 0;
  const gained = correct ? QUIZ_CORRECT_EXP : QUIZ_WRONG_EXP;
  const next = {
    ...s,
    quiz: {
      ...s.quiz,
      answered: s.quiz.answered + 1,
      correct: s.quiz.correct + (correct ? 1 : 0),
    },
  };
  const applied = grantExp(next, gained, t);
  return { state: applied.state, gained: applied.gained, levels: applied.levels };
}

/** 成就目录（24 枚）。 */
export const ACHIEVEMENTS = Object.freeze([
  { id: 'meet', name: '初次相遇', group: '陪伴', hint: '启用成长系统', metric: 'enabled', goal: 1 },
  { id: 'hour1', name: '陪伴一小时', group: '陪伴', hint: '累计陪伴 1 小时', metric: 'runtimeMs', goal: 3600000 },
  { id: 'day1', name: '陪伴一天', group: '陪伴', hint: '累计陪伴 1 天', metric: 'runtimeMs', goal: 86400000 },
  { id: 'day7', name: '陪伴七天', group: '陪伴', hint: '累计陪伴 7 天', metric: 'runtimeMs', goal: 604800000 },
  { id: 'day30', name: '陪伴三十天', group: '陪伴', hint: '累计陪伴 30 天', metric: 'runtimeMs', goal: 2592000000 },
  { id: 'night', name: '深夜陪伴', group: '陪伴', hint: '凌晨 0–5 点在一起', metric: 'night', goal: 1 },
  { id: 'streak3', name: '连续三天', group: '签到', hint: '连续签到 3 天', metric: 'streak', goal: 3 },
  { id: 'streak7', name: '连续一周', group: '签到', hint: '连续签到 7 天', metric: 'streak', goal: 7 },
  { id: 'streak30', name: '连续一个月', group: '签到', hint: '连续签到 30 天', metric: 'streak', goal: 30 },
  { id: 'check10', name: '累计十天', group: '签到', hint: '累计签到 10 天', metric: 'checkinTotal', goal: 10 },
  { id: 'check50', name: '累计五十天', group: '签到', hint: '累计签到 50 天', metric: 'checkinTotal', goal: 50 },
  { id: 'quiz1', name: '第一次答题', group: '答题', hint: '答完第一道题', metric: 'quizAnswered', goal: 1 },
  { id: 'quiz10', name: '答对十题', group: '答题', hint: '答对 10 题', metric: 'quizCorrect', goal: 10 },
  { id: 'quiz50', name: '答对五十题', group: '答题', hint: '答对 50 题', metric: 'quizCorrect', goal: 50 },
  { id: 'quiz100', name: '百题斩', group: '答题', hint: '答题 100 题', metric: 'quizAnswered', goal: 100 },
  { id: 'rate80', name: '八成正确率', group: '答题', hint: '正确率 80%（至少答 10 题）', metric: 'quizRate', goal: 80 },
  { id: 'lv5', name: 'Lv.5', group: '等级', hint: '升到 Lv.5', metric: 'level', goal: 5 },
  { id: 'lv10', name: 'Lv.10', group: '等级', hint: '升到 Lv.10', metric: 'level', goal: 10 },
  { id: 'lv20', name: 'Lv.20', group: '等级', hint: '升到 Lv.20', metric: 'level', goal: 20 },
  { id: 'lv30', name: 'Lv.30', group: '等级', hint: '升到 Lv.30', metric: 'level', goal: 30 },
  { id: 'act10', name: '十个小动作', group: '收集', hint: '解锁 10 个动作', metric: 'unlockedActions', goal: 10 },
  { id: 'act30', name: '三十个小动作', group: '收集', hint: '解锁 30 个动作', metric: 'unlockedActions', goal: 30 },
  { id: 'themes7', name: '全部主题', group: '收集', hint: '解锁全部 7 个主题', metric: 'themes', goal: 7 },
  { id: 'all24', name: '全徽章收集', group: '收集', hint: '集齐 24 枚徽章', metric: 'allBadges', goal: 24 },
]);

/** 正确率（百分数）。没答过题算 0。 */
function quizRate(state) {
  const answered = state?.quiz?.answered || 0;
  if (answered <= 0) return 0;
  return ((state.quiz.correct || 0) / answered) * 100;
}

/** 已解锁的主题个数。 */
function unlockedThemeCount(state) {
  const level = Math.max(1, Number(state?.level) || 1);
  return Object.values(THEME_UNLOCKS).filter((lv) => level >= lv).length;
}

/** 每一枚成就的当前进度。 */
export function achievementProgress(state, now) {
  const s = state || defaultGrowthState(now);
  const out = {};
  for (const a of ACHIEVEMENTS) {
    switch (a.metric) {
      case 'enabled':
        out[a.id] = s.createdAt > 0 ? 1 : 0;
        break;
      case 'runtimeMs':
        out[a.id] = Math.max(0, Number(s.runtimeMs) || 0);
        break;
      case 'streak':
        out[a.id] = Math.max(0, s.checkin?.streak || 0);
        break;
      case 'checkinTotal':
        out[a.id] = Math.max(0, s.checkin?.total || 0);
        break;
      case 'quizAnswered':
        out[a.id] = Math.max(0, s.quiz?.answered || 0);
        break;
      case 'quizCorrect':
        out[a.id] = Math.max(0, s.quiz?.correct || 0);
        break;
      case 'quizRate':
        out[a.id] = s.quiz?.answered >= 10 ? quizRate(s) : 0;
        break;
      case 'level':
        out[a.id] = Math.max(1, Number(s.level) || 1);
        break;
      case 'unlockedActions':
        out[a.id] = Object.keys(s.unlockedActions || {}).length;
        break;
      case 'themes':
        out[a.id] = unlockedThemeCount(s);
        break;
      case 'allBadges':
        out[a.id] = Object.keys(s.achievements || {}).length;
        break;
      case 'night': {
        const hour = new Date(Number(now) || 0).getHours();
        out[a.id] = hour >= 0 && hour < 6 ? 1 : 0;
        break;
      }
      default:
        out[a.id] = 0;
    }
  }
  return out;
}

/** 判定并解锁达成的成就。 */
export function evaluateAchievements(state, now) {
  const s = state || defaultGrowthState(now);
  const progress = achievementProgress(s, now);
  const achievements = { ...(s.achievements || {}) };
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (achievements[a.id]) continue;
    if ((progress[a.id] || 0) >= a.goal) {
      achievements[a.id] = Number(now) || 0;
      unlocked.push(a.id);
    }
  }
  return { state: { ...s, achievements }, unlocked };
}

/** 分类排序用的次序表（未知分类排在后面，按首次出现顺序）。 */
function categoryRank(category) {
  const i = CATEGORY_ORDER.indexOf(category);
  return i === -1 ? CATEGORY_ORDER.length : i;
}

/**
 * 解锁表：Lv.1 免费的几个 + 其余动作各解锁到哪一级。
 *
 * 顺序：先补齐剩下的待机，再按分类顺序排后面的。
 */
export function buildActionUnlockPlan(clips) {
  const list = Array.isArray(clips) ? clips.filter((c) => c && typeof c.id === 'string') : [];
  const present = new Set(list.map((c) => c.id));

  const free = [];
  for (const id of FREE_IDLE_IDS) {
    if (present.has(id) && !free.includes(id)) free.push(id);
  }
  for (const c of list) {
    if (free.length >= 3) break;
    if (c.semantic === 'idle' && !free.includes(c.id)) free.push(c.id);
  }

  const pool = list.filter((c) => !free.includes(c.id));
  const indexed = pool.map((c, i) => ({ c, i }));
  indexed.sort((a, b) => {
    const ia = a.c.semantic === 'idle' ? 0 : 1;
    const ib = b.c.semantic === 'idle' ? 0 : 1;
    if (ia !== ib) return ia - ib;
    const ra = categoryRank(a.c.category);
    const rb = categoryRank(b.c.category);
    if (ra !== rb) return ra - rb;
    return a.i - b.i;
  });

  const levels = {};
  indexed.forEach((entry, i) => {
    const level = i < 18 ? 2 + Math.floor(i / 2) : 11 + Math.floor((i - 18) / 3);
    levels[entry.c.id] = level;
  });
  return { free, levels };
}

/**
 * 当前解锁的动作 id。
 *
 * 只有内置 Miya 的片段才受门禁管：用户导入的形象我们不知道它的语义，
 * 锁了就等于把它弄坏。
 */
export function unlockedActionIds(state, clips, isBuiltin = null) {
  const list = Array.isArray(clips) ? clips.filter((c) => c && typeof c.id === 'string') : [];
  const s = state || defaultGrowthState(0);
  const builtin =
    typeof isBuiltin === 'function'
      ? isBuiltin(list)
      : list.length > 0 && list.every((c) => isBuiltinMiyaClip(c.id));
  if (!builtin) return list.map((c) => c.id);

  const plan = buildActionUnlockPlan(list);
  const level = Math.max(1, Number(s.level) || 1);
  const granted = s.unlockedActions || {};
  return list
    .filter((c) => {
      if (plan.free.includes(c.id)) return true;
      if (granted[c.id]) return true;
      const need = plan.levels[c.id];
      return need === undefined || level >= need;
    })
    .map((c) => c.id);
}

/** 某个 id 是不是内置 Miya 的片段（门禁只管这些）。 */
export function isBuiltinMiyaClip(id) {
  return BUILTIN_MIYA_CLIP_IDS.has(id);
}

/** 内置 Miya 的片段 id 集合。 */
const BUILTIN_MIYA_CLIP_IDS = new Set(BUILTIN_MIYA_CLIP_ID_LIST);

/** 主题是否已解锁。 */
export function isThemeUnlocked(state, themeId) {
  const s = state || defaultGrowthState(0);
  const need = THEME_UNLOCKS[themeId];
  if (need === undefined) return true;
  return Math.max(1, Number(s.level) || 1) >= need;
}

/**
 * 按解锁状态过滤片段。
 *
 * `isUnlocked` 缺省（或不是函数）时一律放行——没接上门禁的形象不该被误伤。
 */
export function filterClipsByUnlock(clips, isUnlocked) {
  const list = Array.isArray(clips) ? clips.filter((c) => c && typeof c.id === 'string') : [];
  if (typeof isUnlocked !== 'function') return list;
  return list.filter((c) => isUnlocked(c.id) !== false);
}

/**
 * 本地判对错：不需要再问模型。
 */
export function isQuizCorrect(quiz, chosen) {
  if (!quiz || typeof quiz !== 'object') return false;
  const answer = typeof quiz.answer === 'string' ? quiz.answer : '';
  const pick = typeof chosen === 'string' ? chosen : '';
  return Boolean(answer) && answer === pick;
}

/**
 * 解析模型给出的题目。
 *
 * 三项都成立才算一道题：题目非空、选项 2–4 个非空字符串、答案命中其中一个选项。
 * 否则当作没出题（不弹卡、不扣分、不留痕）。
 */
export function parseQuizMeta(quiz) {
  if (!quiz || typeof quiz !== 'object') return null;
  const question = typeof quiz.question === 'string' ? quiz.question.trim() : '';
  if (!question) return null;
  const options = Array.isArray(quiz.options)
    ? quiz.options.filter((o) => typeof o === 'string' && o.trim() !== '')
    : [];
  if (options.length < 2 || options.length > 4) return null;
  const answer = typeof quiz.answer === 'string' ? quiz.answer.trim() : '';
  if (!answer || !options.includes(answer)) return null;
  return { question, options, answer };
}
