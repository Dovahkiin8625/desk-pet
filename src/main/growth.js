import { readJson, writeJson } from './store.js';
import {
  ACHIEVEMENTS,
  THEME_UNLOCKS,
  achievementProgress,
  buildActionUnlockPlan,
  dateKey,
  defaultGrowthState,
  doCheckin,
  evaluateAchievements,
  grantExp,
  grantQuiz,
  isThemeUnlocked as themeUnlockedOf,
  levelFromExp,
  noteQuizAsked as noteQuizAskedState,
  sanitizeGrowthState,
  settleIdle,
  unlockedActionIds as unlockedIdsOf,
} from '../shared/growth.js';

const FILE = 'growth.json';
/** 结算心跳：成长系统自带的唯一定时器（60 秒）。 */
const TICK_MS = 60 * 1000;

/**
 * 成长系统的运行时：读盘、结算、升级事件、给界面看的视图。
 *
 * 这个模块不引 electron（`src/main/store.js` 只用 node:fs），所以能直接单测。
 */
export function createGrowth(opts = {}) {
  const userDataDir = opts.userDataDir;
  const isEnabled = typeof opts.isEnabled === 'function' ? opts.isEnabled : () => true;
  const getClips = typeof opts.getClips === 'function' ? opts.getClips : () => [];
  const listThemes = typeof opts.listThemes === 'function' ? opts.listThemes : () => [];
  const onChange = typeof opts.onChange === 'function' ? opts.onChange : () => {};
  const onLevelUp = typeof opts.onLevelUp === 'function' ? opts.onLevelUp : () => {};
  const onAchievement = typeof opts.onAchievement === 'function' ? opts.onAchievement : () => {};
  const onUnlock = typeof opts.onUnlock === 'function' ? opts.onUnlock : () => {};
  const now = typeof opts.now === 'function' ? opts.now : () => Date.now();

  let state = defaultGrowthState(now());
  let timer = null;

  async function persist() {
    await writeJson(userDataDir, FILE, state);
  }

  /** 把新状态落盘，并把该通知外面的都通知一遍。 */
  async function commit(next) {
    const before = state;
    state = next;

    // 新解锁的动作：记进数据，升级后菜单与渲染层才知道。
    const plan = buildActionUnlockPlan(getClips());
    const unlockedActions = [];
    for (const [id, need] of Object.entries(plan.levels)) {
      if (state.level >= need && !before.unlockedActions[id]) {
        state.unlockedActions[id] = state.level;
        unlockedActions.push(id);
      }
    }
    const unlockedThemes = Object.keys(THEME_UNLOCKS).filter((id) => {
      const need = THEME_UNLOCKS[id];
      return state.level >= need && before.level < need;
    });

    const evaluated = evaluateAchievements(state, now());
    state = evaluated.state;

    await persist();
    onChange(state);
    if (state.level > before.level) {
      onLevelUp({ level: state.level, unlockedActions, unlockedThemes });
    }
    if (evaluated.unlocked.length) onAchievement(evaluated.unlocked);
    if (unlockedActions.length || state.level > before.level) onUnlock(unlockedActionIds());
    return { unlockedActions, unlockedThemes, achievements: evaluated.unlocked };
  }

  /** 结算一次挂机经验。`offline` 表示这是启动时补算的离线时长。 */
  async function settle({ offline = false } = {}) {
    if (!isEnabled()) return { gained: 0, levels: [] };
    const r = settleIdle(state, now(), { offline });
    if (r.gained > 0 || offline) await commit(r.state);
    else state = r.state;
    return { gained: r.gained, levels: r.levels };
  }

  /** 加经验（外部奖励、测试用）。 */
  async function addExp(amount) {
    const r = grantExp(state, amount, now());
    await commit(r.state);
    return { gained: r.gained, levels: r.levels };
  }

  /** 每日签到。 */
  async function checkin() {
    if (!isEnabled()) return { ok: false, reason: 'disabled', gained: 0 };
    const r = doCheckin(state, now(), now());
    if (!r.ok) return { ok: false, reason: r.reason, gained: 0 };
    await commit(r.state);
    return { ok: true, reason: '', gained: r.gained };
  }

  /** 记一次作答。 */
  async function recordQuiz(correct) {
    if (!isEnabled()) return { gained: 0 };
    const r = grantQuiz(state, correct, now());
    await commit(r.state);
    return { gained: r.gained };
  }

  /** 记一次出题（模型出了题、卡片弹了）。 */
  async function recordQuizAsked() {
    if (!isEnabled()) return;
    const r = noteQuizAskedState(state, now());
    await commit(r.state);
  }

  /** 当前解锁的动作 id。 */
  function unlockedActionIds() {
    return unlockedIdsOf(state, getClips());
  }

  /** 主题是否已解锁。 */
  function isThemeUnlocked(themeId) {
    return themeUnlockedOf(state, themeId);
  }

  /** 下一档解锁物（动作与主题各一个）。 */
  function nextRewards() {
    const out = [];
    const clips = getClips();
    const labelOf = new Map(clips.map((c) => [c.id, c.label || c.id]));
    const plan = buildActionUnlockPlan(clips);
    let best = null;
    for (const [id, need] of Object.entries(plan.levels)) {
      if (state.level >= need || state.unlockedActions[id]) continue;
      if (!best || need < best.level) best = { kind: 'action', label: labelOf.get(id) || id, level: need };
    }
    if (best) out.push(best);

    const themeNames = new Map(listThemes().map((t) => [t.id, t.label || t.id]));
    let theme = null;
    for (const [id, need] of Object.entries(THEME_UNLOCKS)) {
      if (state.level >= need) continue;
      if (!theme || need < theme.level) {
        theme = { kind: 'theme', label: themeNames.get(id) || id, level: need };
      }
    }
    if (theme) out.push(theme);
    return out;
  }

  /** 给界面看的快照。 */
  function view() {
    const s = state;
    const lvl = levelFromExp(s.exp);
    const progress = achievementProgress(s, now());
    return {
      enabled: isEnabled(),
      level: s.level,
      exp: s.exp,
      into: lvl.into,
      need: lvl.need,
      ratio: lvl.ratio,
      runtimeMs: s.runtimeMs,
      createdAt: s.createdAt,
      checkin: {
        ...s.checkin,
        canCheckin: isEnabled() && s.checkin.lastDate !== dateKey(now()),
      },
      quiz: { ...s.quiz },
      achievements: ACHIEVEMENTS.map((a) => ({
        id: a.id,
        name: a.name,
        group: a.group,
        hint: a.hint,
        progress: progress[a.id] || 0,
        goal: a.goal,
        unlocked: Boolean(s.achievements[a.id]),
        unlockedAt: s.achievements[a.id] || 0,
      })),
      unlockedActionCount: Object.keys(s.unlockedActions || {}).length,
      nextRewards: nextRewards(),
    };
  }

  /** 起心跳。 */
  function start() {
    if (timer || !isEnabled()) return;
    timer = setInterval(() => {
      settle().catch((err) => console.warn('[miya] 成长结算失败：', err?.message));
    }, TICK_MS);
    if (typeof timer.unref === 'function') timer.unref();
  }

  /** 停心跳。 */
  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  /** 读盘并补算离线经验。 */
  async function init() {
    const raw = await readJson(userDataDir, FILE, null, FILE);
    state = sanitizeGrowthState(raw, now());
    await settle({ offline: true });
    return state;
  }

  return {
    init,
    state: () => state,
    view,
    settle,
    addExp,
    checkin,
    recordQuiz,
    recordQuizAsked,
    unlockedActionIds,
    isThemeUnlocked,
    nextRewards,
    setEnabled: async (on) => {
      if (!on) {
        stop();
        return;
      }
      // 重新打开：先把关掉的这段时间按**离线**补算一次——
      // 经验照上限给，陪伴时长不算（那段时间用户没在用）。
      await settle({ offline: true });
      start();
    },
    start,
    stop,
    dispose: stop,
  };
}

/**
 * 已解锁的动作清单（成长页的「收藏」用）。
 *
 * 过滤口径与右键菜单一致：isActionUnlocked(group)。
 */
export function unlockedMotionList(motions, isUnlocked) {
  const list = Array.isArray(motions) ? motions : [];
  const out = [];
  for (const g of list) {
    if (!g || typeof g.group !== 'string' || !g.group) continue;
    if (typeof isUnlocked === 'function' && isUnlocked(g.group) === false) continue;
    for (const m of g.motions || []) {
      if (!m || !Number.isInteger(m.index)) continue;
      out.push({
        group: g.group,
        index: m.index,
        label: typeof m.label === 'string' && m.label ? m.label : g.group,
        category: typeof g.category === 'string' ? g.category : '',
      });
    }
  }
  return out;
}

/** 主题清单（成长页的「收藏」用）：带上解锁等级与是否已解锁。 */
export function themeList(themes, isUnlocked) {
  const list = Array.isArray(themes) ? themes : [];
  return list.map((t) => ({
    id: t.id,
    label: t.label || t.id,
    unlockLevel: Number(t.unlockLevel) || 1,
    unlocked: typeof isUnlocked === 'function' ? isUnlocked(t.id) !== false : true,
  }));
}

/**
 * 这个动作现在能不能播。
 *
 * 渲染层不是可信边界：group 与 index 都得在当前形象上报的清单里，
 * 而且动作已经解锁——两道门都要过。
 */
export function canPlayMotion(motions, group, index, isUnlocked) {
  if (typeof group !== 'string' || !group) return false;
  if (!Number.isInteger(index)) return false;
  const list = Array.isArray(motions) ? motions : [];
  const g = list.find((m) => m && m.group === group);
  if (!g) return false;
  if (!Array.isArray(g.motions) || !g.motions.some((m) => m && m.index === index)) {
    return false;
  }
  if (typeof isUnlocked === 'function' && isUnlocked(group) === false) return false;
  return true;
}
