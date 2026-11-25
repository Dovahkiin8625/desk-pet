/**
 * 成长系统的纯函数：经验曲线、打卡、答题判分、成就判定、解锁表。
 *
 * 这个模块**不引 electron，也不碰文件系统**——主进程、渲染层都能用，
 * 单测也能直接跑。落盘与定时器在 `src/main/growth.js`。
 */

import { BUILTIN_MIYA_CLIP_ID_LIST } from './growthClipIds.js';
import { pickQuote } from './growthQuotes.js';
import { sanitizeGiftList } from './gifts.js';
import {
  ACHIEVEMENTS,
  ACTION_UNLOCK,
  APPEARANCE_AVATARS,
  APPEARANCE_BACKGROUNDS,
  APPEARANCE_FRAMES,
  BADGE_GROUPS,
  BADGE_TIERS,
  unlockLevelFor,
} from './growthConfig.js';

/** 外观、徽章与动作解锁的配置都在 `growth.config.json` 里，这里转出去。 */
export {
  ACHIEVEMENTS,
  ACTION_UNLOCK,
  APPEARANCE_AVATARS,
  APPEARANCE_BACKGROUNDS,
  APPEARANCE_FRAMES,
  BADGE_GROUPS,
  BADGE_TIERS,
};

/** 挂机经验：每分钟。 */
export const IDLE_EXP_PER_MINUTE = 2;
/** 离线最多补算的时长（分钟）——一周不回来不该直接满级。 */
export const MAX_OFFLINE_MINUTES = 480;
/** 打卡基础经验。 */
export const CHECKIN_EXP = 30;
/** 连续打卡每多一天额外给的经验。 */
export const CHECKIN_STREAK_BONUS = 5;
/** 连续打卡的额外经验上限。 */
export const MAX_STREAK_BONUS = 50;
/** 答对一题的经验。 */
export const QUIZ_CORRECT_EXP = 20;
/** 答错一题的经验。 */
export const QUIZ_WRONG_EXP = 5;
/** 经验倍数的上限（调试用）。 */
export const EXP_MULTIPLIER_MAX = 50;
/** 日记最多留多少条。 */
export const DIARY_MAX_ENTRIES = 200;

/** 状态里的经验倍数：缺省或非法都按 1 算。 */
export function expMultiplierOf(state) {
  const m = Math.floor(Number(state?.expMultiplier));
  if (!Number.isFinite(m) || m < 1) return 1;
  return Math.min(EXP_MULTIPLIER_MAX, m);
}

/** 出题节流：这段时间内不再出题。 */
export const QUIZ_THROTTLE_MS = 30 * 60 * 1000;
/** 答题卡的时限：到点没人答就撤掉（卡片是阻塞的，不撤会堵住后面的消息）。 */
export const QUIZ_CARD_TTL_MS = 2 * 60 * 1000;

/** 主题解锁等级。 */
export const THEME_UNLOCKS = Object.freeze({
  warm: 1,
  cool: 8,
  ink: 16,
  salt: 25,
  sakura: 35,
  moss: 46,
  night: 58,
});

/**
 * 外观解锁表：头像、头像框、形象背景。
 *
 * 外观是**全局**的：不跟形象绑死，导入的其它形象也能用这一套。
 * 空串（未选）表示用默认——形象自带的头像 / 无框 / 无背景。
 */

/** 外观的三个种类：头像、头像框、形象背景。 */
export const APPEARANCE_KINDS = Object.freeze(['avatar', 'frame', 'background']);

/** 某一类的外观表。 */
export function appearanceList(kind) {
  if (kind === 'avatar') return APPEARANCE_AVATARS;
  if (kind === 'frame') return APPEARANCE_FRAMES;
  if (kind === 'background') return APPEARANCE_BACKGROUNDS;
  return [];
}

/** 某个外观条目是不是已解锁（按等级）。 */
export function isAppearanceUnlocked(state, item) {
  if (!item) return false;
  const level = Math.max(1, Number(state?.level) || 1);
  return level >= (Number(item.level) || 1);
}

/** 升到 level+1 需要的累计经验。 */
export function levelThreshold(level) {
  const l = Math.max(1, Math.floor(level) || 1);
  const k = l - 1;
  return 100 + 90 * k + 35 * k * k;
}

/** 累计到 level 级一共要多少经验。 */
export function cumulativeExp(level) {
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

/** 本地时区的日期键（'YYYY-MM-DD'）。打卡按本地日历天算。 */
export function dateKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 一个月的日历格子（周一起始，六行七列）。
 *
 * 每格是 { day, date, inMonth, checked }：`checked` 是那天打过卡。
 */
export function monthGrid(year, month, days) {
  const set = new Set(Array.isArray(days) ? days : []);
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(year, month, 1 - offset + i);
    const key = dateKey(d.getTime());
    cells.push({
      day: d.getDate(),
      date: key,
      inMonth: d.getMonth() === month,
      checked: set.has(key),
    });
  }
  return cells;
}

/** 日期键的前一天（用于判断是否连续）。 */
function previousDateKey(ts) {
  return dateKey(new Date(ts).getTime() - 24 * 60 * 60 * 1000);
}

/** 这串东西是不是一个真的存在的日期（2026-13-40 不算）。 */
function isDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** 新的成长数据。 */
export function defaultGrowthState(now) {
  const t = Number(now) || 0;
  return {
    version: 1,
    exp: 0,
    level: 1,
    expMultiplier: 1,
    createdAt: t,
    lastSettleAt: t,
    runtimeMs: 0,
    checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0, records: [] },
    diary: { entries: [] },
    gifts: { received: [], sinceLevel: 1 },
    quiz: { asked: 0, answered: 0, correct: 0, streak: 0, bestStreak: 0 },
    night: { count: 0, lastDate: '' },
    theme: { id: '', sinceDate: '', days: 0 },
    achievements: {},
    unlockedActions: {},
    lockedActions: {},
    unlockedThemes: {},
    lockedThemes: {},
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
  out.expMultiplier = expMultiplierOf(src);
  out.createdAt = Number(src.createdAt) || base.createdAt;
  out.lastSettleAt = Number(src.lastSettleAt) || base.lastSettleAt;
  out.runtimeMs = Math.max(0, Number(src.runtimeMs) || 0);
  const c = src.checkin || {};
  // 打卡记录：每一天的日期 + 那一句话。日历点回去时要显示它。
  const records = (Array.isArray(c.records) ? c.records : [])
    .filter(
      (r) =>
        r &&
        typeof r.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
        typeof r.text === 'string' &&
        r.text,
    )
    .map((r) => ({
      date: r.date,
      text: r.text,
      source: typeof r.source === 'string' ? r.source : '',
      image: typeof r.image === 'string' ? r.image : '',
    }));
  // 老存档只存了打卡日期（`days`），没有那句话：给每一天补一句。
  const known = new Set(records.map((r) => r.date));
  for (const d of Array.isArray(c.days) ? c.days : []) {
    if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || known.has(d)) continue;
    known.add(d);
    records.push({ date: d, ...pickQuote() });
  }
  // 连日期都没了（`days` 也丢了）就按连续天数反推最近这几天。
  const streak = Math.max(0, Math.floor(Number(c.streak)) || 0);
  const last = typeof c.lastDate === 'string' ? c.lastDate : '';
  const lastMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(last);
  if (lastMatch) {
    const base = new Date(Number(lastMatch[1]), Number(lastMatch[2]) - 1, Number(lastMatch[3]), 12, 0, 0);
    for (let i = 0; i < Math.min(streak, 30); i += 1) {
      const d = dateKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i, 12, 0, 0).getTime());
      if (known.has(d)) continue;
      known.add(d);
      records.push({ date: d, ...pickQuote() });
    }
  }
  records.sort((a, b) => (a.date < b.date ? -1 : 1));
  out.checkin = {
    lastDate: typeof c.lastDate === 'string' ? c.lastDate : '',
    streak: Math.max(0, Math.floor(Number(c.streak)) || 0),
    bestStreak: Math.max(0, Math.floor(Number(c.bestStreak)) || 0),
    total: Math.max(0, Math.floor(Number(c.total)) || 0),
    records: records.slice(-200),
  };
  const d = src.diary || {};
  const entries = (Array.isArray(d.entries) ? d.entries : [])
    .filter(
      (e) =>
        e &&
        typeof e.date === 'string' &&
        isDateKey(e.date) &&
        typeof e.text === 'string' &&
        e.text.trim(),
    )
    .map((e) => ({ date: e.date, text: e.text.trim() }));
  entries.sort((a, b) => (a.date < b.date ? -1 : 1));
  out.diary = { entries: entries.slice(-DIARY_MAX_ENTRIES) };
  const g = src.gifts || {};
  out.gifts = {
    received: sanitizeGiftList(g.received),
    sinceLevel: Math.max(1, Math.floor(Number(g.sinceLevel)) || 1),
  };
  const q = src.quiz || {};
  out.quiz = {
    asked: Math.max(0, Math.floor(Number(q.asked)) || 0),
    answered: Math.max(0, Math.floor(Number(q.answered)) || 0),
    correct: Math.max(0, Math.floor(Number(q.correct)) || 0),
    streak: Math.max(0, Math.floor(Number(q.streak)) || 0),
    bestStreak: Math.max(0, Math.floor(Number(q.bestStreak)) || 0),
  };
  const n = src.night || {};
  out.night = {
    count: Math.max(0, Math.floor(Number(n.count)) || 0),
    lastDate: typeof n.lastDate === 'string' ? n.lastDate : '',
  };
  const th = src.theme || {};
  out.theme = {
    id: typeof th.id === 'string' ? th.id : '',
    sinceDate: typeof th.sinceDate === 'string' ? th.sinceDate : '',
    days: Math.max(0, Math.floor(Number(th.days)) || 0),
  };
  out.achievements =
    src.achievements && typeof src.achievements === 'object' ? { ...src.achievements } : {};
  out.unlockedActions =
    src.unlockedActions && typeof src.unlockedActions === 'object' ? { ...src.unlockedActions } : {};
  out.lockedActions =
    src.lockedActions && typeof src.lockedActions === 'object' ? { ...src.lockedActions } : {};
  out.unlockedThemes =
    src.unlockedThemes && typeof src.unlockedThemes === 'object' ? { ...src.unlockedThemes } : {};
  out.lockedThemes =
    src.lockedThemes && typeof src.lockedThemes === 'object' ? { ...src.lockedThemes } : {};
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
  const gained = Math.floor(minutes * IDLE_EXP_PER_MINUTE * expMultiplierOf(s));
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
 * 每日打卡。
 *
 * `ts` 是用来判日期的时间戳（测试里可以传任意一天），`now` 是当前时刻。
 * `record` 是这次打卡抽到的那句话（日期由这里定）。
 */
export function doCheckin(state, ts, now, record = null) {
  const s = state || defaultGrowthState(now);
  const t = Number(now) || 0;
  const key = dateKey(ts);
  if (s.checkin.lastDate === key) {
    return { state: s, ok: false, reason: 'already', gained: 0 };
  }
  const continuous = s.checkin.lastDate === previousDateKey(ts);
  const prevStreak = continuous ? s.checkin.streak : 0;
  const streak = prevStreak + 1;
  const gained = Math.floor(
    (CHECKIN_EXP +
      Math.min(prevStreak, MAX_STREAK_BONUS / CHECKIN_STREAK_BONUS) * CHECKIN_STREAK_BONUS) *
      expMultiplierOf(s),
  );
  const next = {
    ...s,
    checkin: {
      lastDate: key,
      streak,
      bestStreak: Math.max(s.checkin.bestStreak, streak),
      total: s.checkin.total + 1,
      records: [
        ...(s.checkin.records || []),
        {
          date: key,
          text: String(record?.text || ''),
          source: String(record?.source || ''),
          image: String(record?.image || ''),
        },
      ].slice(-200),
    },
  };
  const applied = grantExp(next, gained, t);
  return { state: applied.state, ok: true, reason: '', gained: applied.gained, levels: applied.levels };
}

/**
 * 写一条日记。
 *
 * 同一天只留一条：重写就是覆盖那一条。
 */
export function appendDiaryEntry(state, date, text) {
  const s = state || defaultGrowthState(Date.now());
  const key = typeof date === 'string' ? date : dateKey(date);
  const body = String(text || '').trim();
  if (!isDateKey(key) || !body) return { state: s, ok: false };
  const rest = (s.diary?.entries || []).filter((e) => e.date !== key);
  const entries = [...rest, { date: key, text: body }].sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    state: { ...s, diary: { entries: entries.slice(-DIARY_MAX_ENTRIES) } },
    ok: true,
  };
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
  const gained = Math.floor((correct ? QUIZ_CORRECT_EXP : QUIZ_WRONG_EXP) * expMultiplierOf(s));
  const streak = correct ? (s.quiz?.streak || 0) + 1 : 0;
  const next = {
    ...s,
    quiz: {
      ...s.quiz,
      answered: s.quiz.answered + 1,
      correct: s.quiz.correct + (correct ? 1 : 0),
      streak,
      bestStreak: Math.max(s.quiz?.bestStreak || 0, streak),
    },
  };
  const applied = grantExp(next, gained, t);
  return { state: applied.state, gained: applied.gained, levels: applied.levels };
}

/**
 * 记一次深夜在场。
 *
 * 每个自然日最多记一次：0–5 点之间有心跳就算这一天的深夜陪伴。
 */
export function noteNight(state, now) {
  const s = state || defaultGrowthState(now);
  const t = Number(now) || 0;
  const hour = new Date(t).getHours();
  if (hour < 0 || hour >= 6) return { state: s };
  const today = dateKey(t);
  const n = s.night || { count: 0, lastDate: '' };
  if (n.lastDate === today) return { state: s };
  return { state: { ...s, night: { count: n.count + 1, lastDate: today } } };
}

/**
 * 记一次主题使用。
 *
 * 换了主题天数归 1；同一天重复心跳不加；隔天再心跳才 +1（最多 +1）。
 */
export function noteThemeUsage(state, themeId, now) {
  const s = state || defaultGrowthState(now);
  const id = String(themeId || '');
  if (!id) return { state: s };
  const today = dateKey(Number(now) || 0);
  const t = s.theme || { id: '', sinceDate: '', days: 0 };
  if (t.id !== id) return { state: { ...s, theme: { id, sinceDate: today, days: 1 } } };
  if (t.sinceDate === today) return { state: s };
  return { state: { ...s, theme: { id, sinceDate: today, days: t.days + 1 } } };
}

/** 徽章档位与成就目录在  里。 */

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

/**
 * 成就的目标值。
 *
 * 「全徽章收集」的目标是目录总数减自己——目录一改，它自己跟着改。
 */
export function achievementGoal(a) {
  if (a?.metric === 'allBadges') return ACHIEVEMENTS.length - 1;
  return Number(a?.goal) || 0;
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
      case 'nightCount':
        out[a.id] = Math.max(0, s.night?.count || 0);
        break;
      case 'quizStreak':
        out[a.id] = Math.max(0, s.quiz?.streak || 0);
        break;
      case 'themeDays':
        out[a.id] = Math.max(0, s.theme?.days || 0);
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
    if ((progress[a.id] || 0) >= achievementGoal(a)) {
      achievements[a.id] = Number(now) || 0;
      unlocked.push(a.id);
    }
  }
  return { state: { ...s, achievements }, unlocked };
}

/** 分类排序用的次序表（未知分类排在后面，按首次出现顺序）。 */
function categoryRank(category) {
  const i = ACTION_UNLOCK.categoryOrder.indexOf(category);
  return i === -1 ? ACTION_UNLOCK.categoryOrder.length : i;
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
  for (const id of ACTION_UNLOCK.freeIdleIds) {
    if (present.has(id) && !free.includes(id)) free.push(id);
  }
  for (const c of list) {
    if (free.length >= ACTION_UNLOCK.freeIdleCount) break;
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
    levels[entry.c.id] = unlockLevelFor(i);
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
  const locked = s.lockedActions || {};
  return list
    .filter((c) => {
      if (locked[c.id]) return false;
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
  if (s.lockedThemes && s.lockedThemes[themeId]) return false;
  if (s.unlockedThemes && s.unlockedThemes[themeId]) return true;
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
