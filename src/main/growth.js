import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readJson, writeJson } from './store.js';
import { houseClipKey, houseImageVariant, houseRoomsFor } from '../shared/house.js';
import {
  ACHIEVEMENTS,
  achievementGoal,
  achievementProgress,
  appearanceList,
  cumulativeExp,
  dateKey,
  defaultGrowthState,
  doCheckin,
  evaluateAchievements,
  EXP_MULTIPLIER_MAX,
  expMultiplierOf,
  freeIdleClipIds,
  grantExp,
  grantQuiz,
  isThemeUnlocked as themeUnlockedOf,
  levelFromExp,
  levelThreshold,
  noteNight,
  noteQuizAsked as noteQuizAskedState,
  noteThemeUsage,
  normalizeBadgePicks,
  sanitizeGrowthState,
  settleIdle,
  unlockedActionIds as unlockedIdsOf,
} from '../shared/growth.js';
import { MIYA_CLIPS } from '../shared/growthConfig.js';
import { collectible, collectibleKey, grantUnlocks, isUnlocked } from '../shared/unlocks.js';
import {
  accrueAffection,
  affectionStage,
  CHECKIN_AFFECTION,
  FOCUS_PER_FIND,
  grantAffection,
  QUIZ_AFFECTION,
  visitHouse as visitHouseAffection,
} from '../shared/affection.js';
import { TRINKETS } from '../shared/trinkets.js';
import {
  BACKPACK_CATEGORIES,
  BACKPACK_ITEMS,
  addToTrash,
  backpackKey,
  grantBackpackUnlocks,
  isTrashed,
  removeFromTrash,
} from '../shared/backpack.js';
import { deletePhotoFile } from './travelPhoto.js';
import { isSystemAction } from '../shared/video.js';
import { pickQuote } from '../shared/growthQuotes.js';
import {
  defaultTravelState,
  sanitizeTravelState,
  travelNoteItems,
  travelPhotoItems,
} from '../shared/travel.js';
import { WALLPAPERS } from '../shared/wallpaper.js';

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
  const listOutfits = typeof opts.listOutfits === 'function' ? opts.listOutfits : () => [];
  const getThemeId = typeof opts.getThemeId === 'function' ? opts.getThemeId : () => '';
  const onChange = typeof opts.onChange === 'function' ? opts.onChange : () => {};
  const onLevelUp = typeof opts.onLevelUp === 'function' ? opts.onLevelUp : () => {};
  const onAchievement = typeof opts.onAchievement === 'function' ? opts.onAchievement : () => {};
  const onUnlock = typeof opts.onUnlock === 'function' ? opts.onUnlock : () => {};
  const onGift = typeof opts.onGift === 'function' ? opts.onGift : () => {};
  const now = typeof opts.now === 'function' ? opts.now : () => Date.now();
  const rootDir = opts.rootDir || '';

  let state = defaultGrowthState(now());
  let timer = null;
  let houseManifest = { rooms: [] };

  async function persist() {
    await writeJson(userDataDir, FILE, state);
  }

  /**
   * 藏品池：六类全放进来，抽到哪件算哪件。
   *
   * 动作取内置 Miya 的清单，不看当前形象——换形象不该换掉已经开出来的东西。
   */
  function collectiblePool() {
    const pool = [];
    for (const item of appearanceList('avatar')) pool.push(collectible('avatar', item.id, item.label));
    for (const item of appearanceList('frame')) pool.push(collectible('frame', item.id, item.label));
    for (const item of WALLPAPERS) pool.push(collectible('wallpaper', item.id, item.label));
    for (const item of listThemes()) pool.push(collectible('theme', item.id, item.label));
    const free = new Set(freeIdleClipIds(MIYA_CLIPS));
    for (const clip of MIYA_CLIPS) {
      if (free.has(clip.id) || isSystemAction(clip)) continue;
      pool.push(collectible('action', clip.id, clip.label));
    }
    for (const room of houseManifest.rooms || []) {
      for (const look of room.looks || []) {
        for (const clip of look.clips || []) {
          pool.push(
            collectible(
              'house',
              houseClipKey(room.id, look.id, clip.id),
              `${room.label} · ${look.label} · ${clip.label}`,
            ),
          );
        }
      }
    }
    return pool;
  }

  /** 把新状态落盘，并把该通知外面的都通知一遍。 */
  async function commit(next) {
    const before = state;
    state = next;

    // 每升一级随机开出一两件藏品：开过的等级会跳过，不会重复发。
    const { unlocked, unlockLevels, granted } = grantUnlocks(state, collectiblePool(), state.level);
    state = { ...state, unlocked, unlockLevels };

    // 背包里按等级开出来的东西（唱片、照片）：开过的不会重复开。
    const backpack = grantBackpackUnlocks(state, state.level, now());
    state = {
      ...state,
      backpack: {
        ...state.backpack,
        unlocked: backpack.unlocked,
        unlockLevels: backpack.unlockLevels,
      },
    };

    const evaluated = evaluateAchievements(state, now());
    state = evaluated.state;

    await persist();
    onChange(state);
    if (state.level > before.level) {
      onLevelUp({ level: state.level, granted });
    }
    if (evaluated.unlocked.length) onAchievement(evaluated.unlocked);
    if (granted.some((g) => g.kind === 'action')) onUnlock(unlockedActionIds());
    if (granted.length) onGift(granted);
    return { granted, achievements: evaluated.unlocked };
  }

  /** 结算一次挂机经验。`offline` 表示这是启动时补算的离线时长。 */
  async function settle({ offline = false } = {}) {
    if (!isEnabled()) return { gained: 0, levels: [], found: [] };
    const t = now();
    const elapsed = Math.max(0, t - (Number(state.lastSettleAt) || 0));
    const r = settleIdle(state, t, { offline });
    let next = r.state;
    let counted = false;
    const found = [];
    // 离线补算不算「在场」：那段时间用户根本没在用。
    if (!offline) {
      const night = noteNight(next, t);
      if (night.state !== next) {
        next = night.state;
        counted = true;
      }
      const theme = noteThemeUsage(next, getThemeId(), t);
      if (theme.state !== next) {
        next = theme.state;
        counted = true;
      }
      // 在场的每一分钟都算好感度，攒够了 Miya 会翻出一件小玩意。
      const aff = accrueAffection(next, Math.floor(elapsed / 60000), t);
      if (aff.state !== next) {
        next = aff.state;
        counted = true;
        found.push(...aff.found);
      }
    }
    if (r.gained > 0 || offline || counted) await commit(next);
    else state = next;
    return { gained: r.gained, levels: r.levels, found };
  }

  /** 加经验（外部奖励、测试用）。 */
  async function addExp(amount) {
    const r = grantExp(state, amount, now());
    await commit(r.state);
    return { gained: r.gained, levels: r.levels };
  }

  /**
   * 改存档：给的是整个状态，回来的是整个状态。
   *
   * 别的系统（旅游）要往存档里写自己的字段时走这里，
   * 免得各自去拼一份新的状态把别的字段弄丢。
   */
  async function update(fn) {
    if (typeof fn !== 'function') return state;
    const next = fn(state);
    if (!next || next === state) return state;
    await commit(next);
    return state;
  }

  /** 每日打卡。抽一句语录记在今天名下。 */
  async function checkin() {
    if (!isEnabled()) return { ok: false, reason: 'disabled', gained: 0 };
    const quote = pickQuote(Math.random, dateKey(now()));
    const r = doCheckin(state, now(), now(), quote);
    if (!r.ok) return { ok: false, reason: r.reason, gained: 0 };
    const aff = grantAffection(r.state, CHECKIN_AFFECTION, now());
    await commit(aff.state);
    return { ok: true, reason: '', gained: r.gained, record: quote };
  }

  /** 记一次作答。 */
  async function recordQuiz(correct) {
    if (!isEnabled()) return { gained: 0 };
    const r = grantQuiz(state, correct, now());
    const aff = correct ? grantAffection(r.state, QUIZ_AFFECTION, now()) : { state: r.state };
    await commit(aff.state);
    return { gained: r.gained };
  }

  /** 打开一次家页：好感度加一点，冷却期内不加。 */
  async function visitHouse() {
    if (!isEnabled()) return { gained: 0, cooled: true };
    const r = visitHouseAffection(state, now());
    if (!r.gained) return { gained: 0, cooled: true };
    await commit(r.state);
    return { gained: r.gained, cooled: false };
  }

  /** 记一次出题（模型出了题、卡片弹了）。 */
  async function recordQuizAsked() {
    if (!isEnabled()) return;
    const r = noteQuizAskedState(state, now());
    await commit(r.state);
  }

  /**
   * 当前解锁的动作 id。
   *
   * 成长模式关着的时候全放行：没有等级，也没有小窝，动作不该锁着。
   */
  function unlockedActionIds() {
    const clips = getClips();
    if (!isEnabled()) return clips.map((c) => c.id);
    return unlockedIdsOf(state, clips);
  }

  /**
   * 改头图那条徽章带的展示名单。
   *
   * 给的是**完整名单**，顺序即用户点的先后；主进程只留已解锁的、最多十个。
   */
  async function setBadgePicks(ids) {
    const picks = normalizeBadgePicks(ids, (id) => Boolean(state.achievements[id]));
    state = { ...state, badgePicks: picks };
    await persist();
    onChange(state);
    return picks;
  }

  /** 主题是否已解锁。成长模式关着时全放行。 */
  function isThemeUnlocked(themeId) {
    if (!isEnabled()) return true;
    return themeUnlockedOf(state, themeId);
  }

  /** 某件藏品解锁了没。 */
  function isUnlockedCollectible(kind, id) {
    return isUnlocked(state, collectibleKey(kind, id));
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
      badgePicks: [...(s.badgePicks || [])],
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
      unlockedActionCount: Object.keys(s.unlocked || {}).filter((k) => k.startsWith('action:')).length,
      unlockedCount: Object.keys(s.unlocked || {}).length,
      house: houseView(),
      affection: affectionView(),
      backpack: backpackView(),
    };
  }

  /** 背包：给界面看的。 */
  function backpackView() {
    return {
      categories: BACKPACK_CATEGORIES.map((c) => ({ ...c })),
      items: backpackItems(),
      order: [...(state.backpack?.order || [])],
    };
  }

  /**
   * 背包里的每一件东西。
   *
   * 每件东西都带着「解锁了没有」与「什么时候解锁的」。
   * 小玩意靠好感度翻出来，唱片与照片靠等级开出来，
   * 服装来自当前形象的清单——等级不够的压根不列出来。
   *
   * `builtin` 是 Miya 自带的那些，`trashed` 是已经丢进垃圾桶的。
   */
  function backpackItems() {
    const foundMap = new Map((state.affection?.found || []).map((f) => [f.id, f]));
    const unlocked = state.backpack?.unlocked || {};
    // 每一级是什么时候到的：唱片与照片按等级解锁，得到日期靠它。
    const unlockLevels = state.backpack?.unlockLevels || {};
    const builtin = BACKPACK_ITEMS.map((it) => {
      const key = backpackKey(it.category, it.id);
      const found = it.category === 'trinket' ? foundMap.get(it.id) : null;
      const foundAt = found?.at || 0;
      const unlockedAt =
        it.category === 'trinket' ? foundAt : unlockLevels[unlocked[key]] || 0;
      return {
        key,
        id: it.id,
        category: it.category,
        label: it.label,
        word: (found?.word || it.word) || '',
        place: (found?.place || it.place) || '',
        image: it.image,
        cover: it.cover || '',
        video: it.video || '',
        reverseVideo: it.reverseVideo || '',
        poster: it.poster || '',
        media: it.media || '',
        mediaType: it.mediaType || '',
        unlocked: Boolean(unlockedAt),
        unlockedAt,
      };
    });
    const runtime = [...travelNoteItems(state.travel), ...travelPhotoItems(state.travel)];
    const runtimeKeys = new Set(runtime.map((it) => it.key));
    const trash = new Set(state.backpack?.trash || []);
    return [...builtin, ...runtime, ...outfitItems()].map((it) => ({
      ...it,
      builtin: !runtimeKeys.has(it.key),
      trashed: trash.has(it.key),
    }));
  }

  /** 服装：当前形象的每一套衣服就是背包里的一件东西。 */
  function outfitItems() {
    const level = Math.max(1, Math.floor(Number(state.level)) || 1);
    return listOutfits()
      .filter((o) => level >= (Math.floor(Number(o.unlockLevel)) || 1))
      .map((o) => ({
        key: backpackKey('outfit', o.id),
        id: o.id,
        category: 'outfit',
        label: o.name || o.id,
        word: '',
        place: '',
        image: o.image || '',
        cover: '',
        video: '',
        reverseVideo: '',
        poster: '',
        media: '',
        mediaType: '',
        unlocked: true,
        unlockedAt: 0,
        equipped: Boolean(o.equipped),
      }));
  }

  /** 服装的键：模型自己的，静态清单里没有。 */
  function outfitKeys() {
    return listOutfits().map((o) => backpackKey('outfit', o.id));
  }

  /**
   * 记下玩家自己排的背包顺序。
   *
   * 渲染层不是可信边界：认不出的键一律丢掉。
   */
  async function setBackpackOrder(keys) {
    const known = new Set([
      ...BACKPACK_ITEMS.map((it) => backpackKey(it.category, it.id)),
      ...outfitKeys(),
    ]);
    const order = (Array.isArray(keys) ? keys : [])
      .filter((key) => typeof key === 'string' && known.has(key));
    state = { ...state, backpack: { ...state.backpack, order: [...new Set(order)] } };
    await commit(state);
    return { ok: true, order: state.backpack.order };
  }

  /**
   * 丢进垃圾桶。
   *
   * 内置的东西照样留着，只是先从背包里收起来，还能拿回来。
   */
  async function throwToTrash(key) {
    const item = backpackItems().find((it) => it.key === key);
    if (!item) return { ok: false, reason: 'unknown' };
    if (!item.unlocked) return { ok: false, reason: 'locked' };
    if (item.trashed) return { ok: false, reason: 'trashed' };
    state = { ...state, backpack: addToTrash(state.backpack, key) };
    await commit(state);
    return { ok: true };
  }

  /** 从垃圾桶里拿回来。 */
  async function restoreFromTrash(key) {
    if (!isTrashed(state.backpack, key)) return { ok: false, reason: 'not-trashed' };
    state = { ...state, backpack: removeFromTrash(state.backpack, key) };
    await commit(state);
    return { ok: true };
  }

  /**
   * 彻底丢弃：只给运行时产生的东西——旅行拍的照片与写的笔记。
   *
   * 内置的东西是 Miya 自带的，不许删。照片连文件一起删，
   * 笔记里的照片墙也要把这一张撤下来。
   */
  async function purgeFromTrash(key) {
    const item = backpackItems().find((it) => it.key === key);
    if (!item || !item.trashed) return { ok: false, reason: 'unknown' };
    if (item.builtin) return { ok: false, reason: 'builtin' };
    const travel = state.travel || {};
    if (item.category === 'photo') {
      const photo = (travel.photos || []).find((p) => p.id === item.id);
      state = {
        ...state,
        travel: {
          ...travel,
          photos: (travel.photos || []).filter((p) => p.id !== item.id),
          notes: (travel.notes || []).map((n) => ({
            ...n,
            photos: (n.photos || []).filter((p) => p.id !== item.id),
          })),
        },
      };
      if (photo?.url) await deletePhotoFile(userDataDir, photo.url);
    } else if (item.category === 'note') {
      state = {
        ...state,
        travel: { ...travel, notes: (travel.notes || []).filter((n) => n.id !== item.id) },
      };
    }
    state = { ...state, backpack: removeFromTrash(state.backpack, key) };
    await commit(state);
    return { ok: true };
  }

  /**
   * 好感度与小玩意：给界面看的。
   *
   * `found` 是找到过的（带发现时间），`trinkets` 是整份目录——
   * 没找到的那几件也画出来，只是压成剪影。
   */
  function affectionView() {
    const aff = state.affection || { points: 0, focus: 0, found: [] };
    const stage = affectionStage(aff.points);
    const foundMap = new Map((aff.found || []).map((f) => [f.id, f]));
    return {
      points: aff.points,
      stage: stage.index,
      stageName: stage.name,
      nextName: stage.nextName,
      into: stage.into,
      need: stage.need,
      ratio: stage.ratio,
      max: stage.max,
      focus: aff.focus,
      focusNeed: FOCUS_PER_FIND,
      focusRatio: Math.min(1, aff.focus / FOCUS_PER_FIND),
      foundCount: foundMap.size,
      total: TRINKETS.length,
      trinkets: TRINKETS.map((t) => ({
        ...t,
        found: foundMap.has(t.id),
        foundAt: foundMap.get(t.id)?.at || 0,
        place: foundMap.get(t.id)?.place || t.place,
      })),
    };
  }

  /**
   * 「家」的场景表：只留解锁了的，并按当前时间给每间房选好该播的那条。
   */
  function houseView() {
    const d = new Date(now());
    const rooms = houseRoomsFor(houseManifest, {
      hour: d.getHours(),
      isUnlocked: (key) => isUnlocked(state, collectibleKey('house', key)),
    });
    return {
      rooms: rooms.map((room) => ({
        ...room,
        baseImage: `/assets/house/${room.id}/_base.webp`,
        looks: room.looks.map((look) => ({
          ...look,
          clips: look.clips.map((clip) => ({
            ...clip,
            url: `/assets/${clip.video}`,
            posterUrl: `/assets/${clip.image}`,
            thumbUrl: `/assets/${houseImageVariant(clip.image, 'thumbs')}`,
            previewUrl: `/assets/${houseImageVariant(clip.image, 'preview')}`,
          })),
        })),
      })),
    };
  }

  /** 调试：整份藏品池，标出每件解锁了没。 */
  function debugCollectibles() {
    return collectiblePool().map((item) => ({
      ...item,
      unlocked: isUnlocked(state, item.key),
      level: Number(state.unlocked?.[item.key]) || 0,
    }));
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
      collectibles: debugCollectibles(),
      affection: { ...state.affection },
      backpack: { ...state.backpack, unlocked: { ...(state.backpack?.unlocked || {}) } },
      themes: Object.keys(state.unlocked || {})
        .filter((k) => k.startsWith('theme:'))
        .map((k) => {
          const id = k.slice('theme:'.length);
          return { id, label: themeLabels.get(id) || id, unlocked: true };
        }),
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
      unlocked: { ...state.unlocked },
      unlockLevels: { ...state.unlockLevels },
      affection: { ...state.affection, found: [...(state.affection?.found || [])] },
      travel: { ...(state.travel || {}) },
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
        const r = doCheckin(
          { ...next, checkin: { ...next.checkin, lastDate: '' } },
          now(),
          now(),
          pickQuote(Math.random, dateKey(now())),
        );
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

    if (p.affection && typeof p.affection === 'object') {
      if (p.affection.points !== undefined) {
        next.affection.points = Math.max(0, Math.floor(Number(p.affection.points)) || 0);
      }
      if (p.affection.focus !== undefined) {
        next.affection.focus = Math.max(0, Math.floor(Number(p.affection.focus)) || 0);
      }
      if (Array.isArray(p.affection.found)) {
        next.affection.found = p.affection.found
          .map((id) => ({ id: String(id || ''), at: now() }))
          .filter((f) => f.id);
      }
    }

    if (p.travel && typeof p.travel === 'object') {
      next.travel = sanitizeTravelState(
        {
          ...(state.travel || {}),
          ...p.travel,
        },
        now(),
      );
    }

    // 成就与藏品：给的是**完整名单**，不是增量。
    if (Array.isArray(p.achievements)) {
      next.achievements = {};
      for (const id of p.achievements) {
        const key = String(id || '');
        if (key) next.achievements[key] = Number(state.achievements[key]) || now();
      }
    }
    if (Array.isArray(p.unlocked)) {
      next.unlocked = {};
      for (const key of p.unlocked) {
        const k = String(key || '');
        if (k) next.unlocked[k] = next.level;
      }
      // 藏品是直接指定的：每一级都算发过了，别再自动补发。
      next.unlockLevels = {};
      for (let l = 1; l <= next.level; l += 1) next.unlockLevels[l] = 0;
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
    state = sanitizeGrowthState(raw, now(), outfitKeys());
    await loadHouse();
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

  return {
    init,
    state: () => state,
    view,
    settle,
    addExp,
    update,
    checkin,
    recordQuiz,
    visitHouse,
    recordQuizAsked,
    unlockedActionIds,
    setBadgePicks,
    setBackpackOrder,
    backpackItem: (key) => backpackItems().find((it) => it.key === key) || null,
    throwToTrash,
    restoreFromTrash,
    purgeFromTrash,
    isThemeUnlocked,
    isUnlockedCollectible,
    // 调试控制台用：看状态、改状态、清空重来。
    debug: { view: debugView, apply: debugApply, reset: debugReset },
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

/** 主题清单（成长页的「收藏」用）。 */
export function themeList(themes, isUnlocked) {
  const list = Array.isArray(themes) ? themes : [];
  return list.map((t) => ({
    id: t.id,
    label: t.label || t.id,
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
