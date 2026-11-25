import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readJson, writeJson } from './store.js';
import { houseRoomsFor } from '../shared/house.js';
import {
  ACHIEVEMENTS,
  APPEARANCE_KINDS,
  THEME_UNLOCKS,
  achievementGoal,
  achievementProgress,
  appearanceList,
  appendDiaryEntry,
  buildActionUnlockPlan,
  cumulativeExp,
  dateKey,
  defaultGrowthState,
  doCheckin,
  evaluateAchievements,
  EXP_MULTIPLIER_MAX,
  expMultiplierOf,
  grantExp,
  grantQuiz,
  isThemeUnlocked as themeUnlockedOf,
  levelFromExp,
  levelThreshold,
  noteNight,
  noteQuizAsked as noteQuizAskedState,
  noteThemeUsage,
  sanitizeGrowthState,
  settleIdle,
  unlockedActionIds as unlockedIdsOf,
} from '../shared/growth.js';
import { appendGift, giftLine, pickGiftClip } from '../shared/gifts.js';
import { diaryPrompt } from '../shared/growthDiary.js';
import { pickQuote } from '../shared/growthQuotes.js';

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
  const getThemeId = typeof opts.getThemeId === 'function' ? opts.getThemeId : () => '';
  const onChange = typeof opts.onChange === 'function' ? opts.onChange : () => {};
  const onLevelUp = typeof opts.onLevelUp === 'function' ? opts.onLevelUp : () => {};
  const onAchievement = typeof opts.onAchievement === 'function' ? opts.onAchievement : () => {};
  const onUnlock = typeof opts.onUnlock === 'function' ? opts.onUnlock : () => {};
  const onGift = typeof opts.onGift === 'function' ? opts.onGift : () => {};
  const now = typeof opts.now === 'function' ? opts.now : () => Date.now();
  const rootDir = opts.rootDir || '';
  const getWeather = typeof opts.getWeather === 'function' ? opts.getWeather : () => null;
  const getPersonaName = typeof opts.getPersonaName === 'function' ? opts.getPersonaName : () => '';
  // 写日记要用模型：一次单发调用，不走向 agent。
  const llmComplete = typeof opts.llmComplete === 'function' ? opts.llmComplete : null;

  let state = defaultGrowthState(now());
  let timer = null;
  let houseManifest = { rooms: [] };
  let giftManifest = { gifts: [] };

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
      if (state.level >= need && !before.unlockedActions[id] && !state.lockedActions?.[id]) {
        state.unlockedActions[id] = state.level;
        unlockedActions.push(id);
      }
    }
    const unlockedThemes = Object.keys(THEME_UNLOCKS).filter((id) => {
      const need = THEME_UNLOCKS[id];
      return state.level >= need && before.level < need;
    });
    // 达级的主题记进数据：解锁过一次就一直是解锁的。
    for (const id of unlockedThemes) {
      if (state.lockedThemes?.[id]) continue;
      state.unlockedThemes = { ...(state.unlockedThemes || {}), [id]: state.level };
    }

    // 送礼：这次新解锁的东西，Miya 当面送给你。
    const gifts = [];
    const sinceLevel = Math.max(1, Number(state.gifts?.sinceLevel) || 1);
    const pushGift = (kind, itemId, label, level) => {
      if (!itemId || !label || level <= sinceLevel) return;
      gifts.push({ id: `${kind}:${itemId}`, at: now(), kind, itemId, label });
    };
    const clipLabels = new Map(getClips().map((c) => [c.id, c.label || c.id]));
    for (const id of unlockedActions) {
      pushGift('action', id, clipLabels.get(id) || id, plan.levels[id] || 1);
    }
    const themeLabels = new Map(listThemes().map((t) => [t.id, t.label || t.id]));
    for (const id of unlockedThemes) {
      pushGift('theme', id, themeLabels.get(id) || id, THEME_UNLOCKS[id] || 1);
    }
    for (const kind of APPEARANCE_KINDS) {
      for (const item of appearanceList(kind)) {
        if (item.level > before.level && item.level <= state.level) {
          pushGift(kind, item.id, item.label, item.level);
        }
      }
    }
    for (let i = 0; i < gifts.length; i += 1) {
      const clip = pickGiftClip(
        giftManifest.gifts,
        (state.gifts?.received?.length || 0) + i,
      );
      gifts[i].clipId = clip?.id || '';
      const r = appendGift(state, gifts[i]);
      if (r.ok) state = r.state;
    }

    const evaluated = evaluateAchievements(state, now());
    state = evaluated.state;

    await persist();
    onChange(state);
    if (state.level > before.level) {
      onLevelUp({ level: state.level, unlockedActions, unlockedThemes });
    }
    if (evaluated.unlocked.length) onAchievement(evaluated.unlocked);
    if (unlockedActions.length || state.level > before.level) onUnlock(unlockedActionIds());
    if (gifts.length) onGift(gifts);
    return { unlockedActions, unlockedThemes, achievements: evaluated.unlocked, gifts };
  }

  /** 结算一次挂机经验。`offline` 表示这是启动时补算的离线时长。 */
  async function settle({ offline = false } = {}) {
    if (!isEnabled()) return { gained: 0, levels: [] };
    const r = settleIdle(state, now(), { offline });
    let next = r.state;
    let counted = false;
    // 离线补算不算「在场」：那段时间用户根本没在用。
    if (!offline) {
      const night = noteNight(next, now());
      if (night.state !== next) {
        next = night.state;
        counted = true;
      }
      const theme = noteThemeUsage(next, getThemeId(), now());
      if (theme.state !== next) {
        next = theme.state;
        counted = true;
      }
    }
    if (r.gained > 0 || offline || counted) await commit(next);
    else state = next;
    return { gained: r.gained, levels: r.levels };
  }

  /** 加经验（外部奖励、测试用）。 */
  async function addExp(amount) {
    const r = grantExp(state, amount, now());
    await commit(r.state);
    return { gained: r.gained, levels: r.levels };
  }

  /** 每日打卡。抽一句语录记在今天名下。 */
  async function checkin() {
    if (!isEnabled()) return { ok: false, reason: 'disabled', gained: 0 };
    const quote = pickQuote();
    const r = doCheckin(state, now(), now(), quote);
    if (!r.ok) return { ok: false, reason: r.reason, gained: 0 };
    await commit(r.state);
    return { ok: true, reason: '', gained: r.gained, record: quote };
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

  /** 今天有没有写过日记。 */
  function diaryToday() {
    const key = dateKey(now());
    return (state.diary?.entries || []).find((e) => e.date === key) || null;
  }

  /**
   * 写今天的日记。
   *
   * 一次单发模型调用（不走向 agent、不进聊天记录）。
   * 同一天不重写：已经有就直接把旧的返回。
   */
  async function writeDiary() {
    if (!isEnabled()) return { ok: false, message: '成长系统没开' };
    const existing = diaryToday();
    if (existing) return { ok: true, entry: existing, generated: false };
    if (!llmComplete) return { ok: false, message: '还没配 API Key' };
    const records = state.checkin?.records || [];
    const last = records[records.length - 1];
    const { system, prompt } = diaryPrompt({
      name: getPersonaName() || 'Miya',
      level: state.level,
      streak: state.checkin?.streak || 0,
      weather: getWeather()?.condition || '',
      quote: last?.text || '',
      date: dateKey(now()),
    });
    const res = await llmComplete(prompt, { system, temperature: 0.8 });
    if (!res?.ok || !res.text) return { ok: false, message: res?.message || '没写成' };
    const r = appendDiaryEntry(state, dateKey(now()), res.text);
    if (!r.ok) return { ok: false, message: '日期不对' };
    await commit(r.state);
    return { ok: true, entry: { date: dateKey(now()), text: res.text }, generated: true };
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
      diary: {
        entries: s.diary?.entries || [],
        today: dateKey(now()),
        hasToday: Boolean(diaryToday()),
      },
      achievements: ACHIEVEMENTS.map((a) => ({
        id: a.id,
        name: a.name,
        group: a.group,
        hint: a.hint,
        tier: a.tier,
        metric: a.metric,
        progress: progress[a.id] || 0,
        goal: achievementGoal(a),
        unlocked: Boolean(s.achievements[a.id]),
        unlockedAt: s.achievements[a.id] || 0,
      })),
      unlockedActionCount: Object.keys(s.unlockedActions || {}).length,
      nextRewards: nextRewards(),
      house: houseView(),
      gifts: giftView(),
    };
  }

  /**
   * 送礼的清单：内置的片段 + 已经收到过的礼物。
   */
  function giftView() {
    const clips = giftManifest.gifts.map((c) => ({
      id: String(c.id || ''),
      label: String(c.label || ''),
      line: String(c.line || ''),
      url: c.file ? `/assets/${c.file}` : '',
      posterUrl: c.cover ? `/assets/${c.cover}` : '',
    }));
    const byId = new Map(clips.map((c) => [c.id, c]));
    const received = (state.gifts?.received || []).map((g) => {
      const clip = byId.get(g.clipId) || null;
      return {
        ...g,
        url: clip?.url || '',
        posterUrl: clip?.posterUrl || '',
        line: giftLine(clip, g.label),
      };
    });
    return { clips, received };
  }

  /**
   * 「家」的场景表：按当前时间与真实天气给每间房选好该播的那条。
   */
  function houseView() {
    const d = new Date(now());
    const rooms = houseRoomsFor(houseManifest, {
      level: state.level,
      month: d.getMonth(),
      hour: d.getHours(),
      code: getWeather()?.code,
    });
    return {
      rooms: rooms.map((room) => {
        const variants = room.variants.map((v) => ({
          ...v,
          url: `/assets/${v.file}`,
          posterUrl: `/assets/${v.cover}`,
        }));
        return {
          ...room,
          variants,
          current: variants.find((v) => v.id === room.current?.id) || null,
        };
      }),
    };
  }

  /** 调试：每个动作解锁到几级、现在是不是解锁了。 */
  function debugActions() {
    const clips = getClips();
    const labels = new Map(clips.map((c) => [c.id, c.label || c.id]));
    const plan = buildActionUnlockPlan(clips);
    const level = Math.max(1, Number(state.level) || 1);
    const out = [];
    const seen = new Set();
    const push = (id, need, free) => {
      if (seen.has(id)) return;
      seen.add(id);
      const locked = Boolean(state.lockedActions?.[id]);
      out.push({
        id,
        label: labels.get(id) || id,
        level: need,
        free,
        locked,
        unlocked: !locked && (Boolean(state.unlockedActions?.[id]) || level >= need),
      });
    };
    for (const [id, need] of Object.entries(plan.levels)) push(id, need, false);
    for (const id of plan.free) push(id, 1, true);
    return out;
  }

  /** 调试：给界面看的一份完整状态。 */
  function debugView() {
    const themeLabels = new Map(listThemes().map((t) => [t.id, t.label || t.id]));
    return {
      enabled: isEnabled(),
      level: state.level,
      exp: state.exp,
      into: levelFromExp(state.exp).into,
      need: levelThreshold(state.level),
      nextExp: cumulativeExp(state.level + 1),
      runtimeMs: state.runtimeMs,
      createdAt: state.createdAt,
      expMultiplier: expMultiplierOf(state),
      checkin: { ...state.checkin },
      quiz: { ...state.quiz },
      night: { ...state.night },
      theme: { ...state.theme },
      actions: debugActions(),
      themes: Object.keys(THEME_UNLOCKS).map((id) => ({
        id,
        label: themeLabels.get(id) || id,
        level: THEME_UNLOCKS[id],
        unlocked: themeUnlockedOf(state, id),
      })),
      achievements: ACHIEVEMENTS.map((a) => ({
        id: a.id,
        name: a.name,
        group: a.group,
        tier: a.tier,
        unlocked: Boolean(state.achievements[a.id]),
      })),
    };
  }

  /** 打卡记录规整成合法的样子。 */
  function debugRecords(list) {
    return (Array.isArray(list) ? list : [])
      .filter((r) => r && typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
      .map((r) => ({
        date: r.date,
        text: String(r.text || ''),
        source: String(r.source || ''),
        image: String(r.image || ''),
      }));
  }

  /**
   * 调试：改状态。
   *
   * 给的键才动，没给的键原样留着。
   */
  async function debugApply(patch) {
    const p = patch && typeof patch === 'object' ? patch : {};
    const next = {
      ...state,
      checkin: { ...state.checkin },
      quiz: { ...state.quiz },
      night: { ...state.night },
      theme: { ...state.theme },
      achievements: { ...state.achievements },
      unlockedActions: { ...state.unlockedActions },
      lockedActions: { ...state.lockedActions },
      unlockedThemes: { ...state.unlockedThemes },
    };

    if (p.exp !== undefined) {
      next.exp = Math.max(0, Math.floor(Number(p.exp)) || 0);
      next.level = levelFromExp(next.exp).level;
    }
    if (p.level !== undefined) {
      const lv = Math.max(1, Math.floor(Number(p.level)) || 1);
      next.exp = cumulativeExp(lv);
      next.level = lv;
    }
    if (p.addExp !== undefined) {
      const applied = grantExp(next, Math.floor(Number(p.addExp)) || 0, now());
      next.exp = applied.state.exp;
      next.level = applied.state.level;
    }
    if (p.runtimeMs !== undefined) {
      next.runtimeMs = Math.max(0, Math.floor(Number(p.runtimeMs)) || 0);
    }
    if (p.expMultiplier !== undefined) {
      next.expMultiplier = Math.min(
        EXP_MULTIPLIER_MAX,
        Math.max(1, Math.floor(Number(p.expMultiplier)) || 1),
      );
    }

    if (p.checkin && typeof p.checkin === 'object') {
      const c = p.checkin;
      if (c.streak !== undefined) next.checkin.streak = Math.max(0, Math.floor(Number(c.streak)) || 0);
      if (c.bestStreak !== undefined) {
        next.checkin.bestStreak = Math.max(0, Math.floor(Number(c.bestStreak)) || 0);
      }
      if (c.total !== undefined) next.checkin.total = Math.max(0, Math.floor(Number(c.total)) || 0);
      if (c.lastDate !== undefined) next.checkin.lastDate = String(c.lastDate || '');
      if (c.records !== undefined) next.checkin.records = debugRecords(c.records);
      // 补一次今天的打卡：先把「今天打过」抹掉，再照常走一遍打卡。
      if (c.forceToday) {
        const r = doCheckin({ ...next, checkin: { ...next.checkin, lastDate: '' } }, now(), now(), pickQuote());
        next.checkin = r.state.checkin;
        next.exp = r.state.exp;
        next.level = r.state.level;
      }
    }

    if (p.quiz && typeof p.quiz === 'object') {
      const q = p.quiz;
      if (q.asked !== undefined) next.quiz.asked = Math.max(0, Math.floor(Number(q.asked)) || 0);
      if (q.answered !== undefined) next.quiz.answered = Math.max(0, Math.floor(Number(q.answered)) || 0);
      if (q.correct !== undefined) next.quiz.correct = Math.max(0, Math.floor(Number(q.correct)) || 0);
      if (q.streak !== undefined) next.quiz.streak = Math.max(0, Math.floor(Number(q.streak)) || 0);
      if (q.bestStreak !== undefined) {
        next.quiz.bestStreak = Math.max(0, Math.floor(Number(q.bestStreak)) || 0);
      }
    }

    if (p.night && typeof p.night === 'object' && p.night.count !== undefined) {
      next.night.count = Math.max(0, Math.floor(Number(p.night.count)) || 0);
    }
    if (p.theme && typeof p.theme === 'object') {
      if (p.theme.id !== undefined) next.theme.id = String(p.theme.id || '');
      if (p.theme.days !== undefined) next.theme.days = Math.max(0, Math.floor(Number(p.theme.days)) || 0);
      if (p.theme.sinceDate !== undefined) next.theme.sinceDate = String(p.theme.sinceDate || '');
    }

    // 成就与解锁物：给的是**完整名单**，不是增量。
    if (Array.isArray(p.achievements)) {
      next.achievements = {};
      for (const id of p.achievements) {
        const key = String(id || '');
        if (key) next.achievements[key] = Number(state.achievements[key]) || now();
      }
    }
    if (Array.isArray(p.unlockedActions)) {
      next.unlockedActions = {};
      for (const id of p.unlockedActions) {
        const key = String(id || '');
        if (key) next.unlockedActions[key] = now();
      }
    }
    if (Array.isArray(p.lockedActions)) {
      next.lockedActions = {};
      for (const id of p.lockedActions) {
        const key = String(id || '');
        if (key) next.lockedActions[key] = now();
      }
    }
    if (Array.isArray(p.unlockedThemes)) {
      next.unlockedThemes = {};
      for (const id of p.unlockedThemes) {
        const key = String(id || '');
        if (key) next.unlockedThemes[key] = now();
      }
    }
    if (Array.isArray(p.lockedThemes)) {
      next.lockedThemes = {};
      for (const id of p.lockedThemes) {
        const key = String(id || '');
        if (key) next.lockedThemes[key] = now();
      }
    }

    await commit(next);
    return debugView();
  }

  /** 调试：全部清空，回到新档。 */
  async function debugReset() {
    await commit(defaultGrowthState(now()));
    return debugView();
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
    const legacy = !raw || typeof raw !== 'object' || !raw.gifts;
    state = sanitizeGrowthState(raw, now());
    // 老存档：从装上这个版本起才开始送礼，之前解锁的不补。
    if (legacy) state.gifts = { ...state.gifts, sinceLevel: state.level };
    await loadHouse();
    await loadGifts();
    await settle({ offline: true });
    return state;
  }

  /** 读「家」的场景清单：素材是离线生成的，运行时只读文件。 */
  async function loadHouse() {
    if (!rootDir) return;
    try {
      const raw = await readFile(join(rootDir, 'assets', 'house', 'manifest.json'), 'utf8');
      const parsed = JSON.parse(raw);
      houseManifest = { rooms: Array.isArray(parsed?.rooms) ? parsed.rooms : [] };
    } catch {
      houseManifest = { rooms: [] };
    }
  }

  /** 读送礼的片段清单：素材是离线生成的，运行时只读文件。 */
  async function loadGifts() {
    if (!rootDir) return;
    try {
      const raw = await readFile(join(rootDir, 'assets', 'gifts', 'manifest.json'), 'utf8');
      const parsed = JSON.parse(raw);
      giftManifest = { gifts: Array.isArray(parsed?.gifts) ? parsed.gifts : [] };
    } catch {
      giftManifest = { gifts: [] };
    }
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
    writeDiary,
    unlockedActionIds,
    isThemeUnlocked,
    // 调试控制台用：看状态、改状态、清空重来。
    debug: { view: debugView, apply: debugApply, reset: debugReset },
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
    // 预览用的颜色：主进程从主题 css 里解析出来的。
    palette: t.palette && typeof t.palette === 'object' ? t.palette : null,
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
