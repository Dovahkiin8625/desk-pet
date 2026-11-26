/**
 * 成长系统的配置：外观（头像 / 头像框 / 背景）、主题、徽章、动作解锁。
 *
 * 清单都在 assets 下各自的目录里：assets/avatars|frames|backgrounds|themes|badges/manifest.json，
 * 动作解锁在 assets/models/miya/unlock.json。改内容不用动代码。
 * 这个模块把 JSON 规整成冻结的表，主进程与渲染层共用同一份。
 */

import avatarsManifest from '../../assets/avatars/manifest.json' with { type: 'json' };
import framesManifest from '../../assets/frames/manifest.json' with { type: 'json' };
import backgroundsManifest from '../../assets/backgrounds/manifest.json' with { type: 'json' };
import themesManifest from '../../assets/themes/manifest.json' with { type: 'json' };
import badgesManifest from '../../assets/badges/manifest.json' with { type: 'json' };
import actionUnlockRaw from '../../assets/models/miya/unlock.json' with { type: 'json' };

import { DEFAULT_THEME } from './theme.js';

/** 字符串的稳定散列，用来把解锁顺序打乱成「随机」但每次都一样。 */
function scatter(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * 解锁池：清单里不写等级，等级由打乱后的名次决定。
 *
 * `step` 是这一类每升多少级解锁一件；名次 i 的那件在 Lv.i*step+1 解锁。
 * `pinned` 那件一开始就可用，不占名次。
 */
function unlockPool(manifest, seed, pinned = '') {
  const step = Math.max(1, Math.floor(Number(manifest?.step)) || 1);
  const items = (Array.isArray(manifest?.items) ? manifest.items : [])
    .filter((it) => it && typeof it.id === 'string' && it.id)
    .map((it) => ({
      id: it.id,
      label: String(it.label || it.id),
      image: String(it.image || ''),
    }));
  const pinnedItem = items.find((it) => it.id === pinned) || null;
  const shuffled = items
    .filter((it) => it.id !== pinned)
    .sort((a, b) => {
      const d = scatter(`${seed}:${a.id}`) - scatter(`${seed}:${b.id}`);
      return d || (a.id < b.id ? -1 : 1);
    });
  const ordered = pinnedItem ? [{ ...pinnedItem }, ...shuffled] : shuffled;
  const levels = ordered.map((it, i) => ({ ...it, level: i * step + 1 }));
  return { step, items: levels };
}

const avatarPool = unlockPool(avatarsManifest, 'avatar');
const framePool = unlockPool(framesManifest, 'frame');
const backgroundPool = unlockPool(backgroundsManifest, 'background');
const themePool = unlockPool(themesManifest, 'theme', DEFAULT_THEME);

/** 头像。 */
export const APPEARANCE_AVATARS = Object.freeze(avatarPool.items);
/** 头像框：中心透明的环，叠在头像上。 */
export const APPEARANCE_FRAMES = Object.freeze(framePool.items);
/** 形象背景：贴在总览页那张全身像后面。 */
export const APPEARANCE_BACKGROUNDS = Object.freeze(backgroundPool.items);

/** 主题：id、名字、解锁等级。 */
export const THEME_ITEMS = Object.freeze(themePool.items);
/** 主题 id → 解锁等级。 */
export const THEME_LEVELS = Object.freeze(
  Object.fromEntries(themePool.items.map((t) => [t.id, t.level])),
);

/** 徽章档位：铁 → 银 → 金 → 钻 → 王，rarity 越高越难得。 */
export const BADGE_TIERS = Object.freeze(
  (Array.isArray(badgesManifest?.tiers) ? badgesManifest.tiers : [])
    .filter((t) => t && typeof t.key === 'string' && t.key)
    .map((t) => ({ key: t.key, label: String(t.label || t.key) })),
);

/**
 * 徽章墙默认按档位展示的优先级：数字越小越靠前。
 *
 * manifest 里的档位是低→高（铁…王），这里取反得到高→低，
 * 即默认优先展示 王者-钻石-黄金-白银-黑铁。
 */
export const BADGE_TIER_RANK = Object.freeze(
  Object.fromEntries(
    [...BADGE_TIERS].reverse().map((t, i) => [t.key, i]),
  ),
);

/** 徽章分组，顺序即页面上的分区顺序。 */
export const BADGE_GROUPS = Object.freeze(
  (Array.isArray(badgesManifest?.groups) ? badgesManifest.groups : []).map((g) => String(g)),
);

/** 成就目录。`tier` 是徽章档位，人工按稀有度定。 */
export const ACHIEVEMENTS = Object.freeze(
  (Array.isArray(badgesManifest?.achievements) ? badgesManifest.achievements : [])
    .filter((a) => a && typeof a.id === 'string' && a.id)
    .map((a) => ({
      id: a.id,
      name: String(a.name || a.id),
      group: String(a.group || ''),
      hint: String(a.hint || ''),
      metric: String(a.metric || ''),
      goal: Number(a.goal) || 0,
      tier: String(a.tier || BADGE_TIERS[0]?.key || 'iron'),
      image: String(a.image || ''),
    })),
);

/** 徽章图片路径模板，`{id}` 会被成就 id 替换。 */
const BADGE_IMAGE_TEMPLATE = String(badgesManifest?.imageTemplate || '/assets/badges/{id}.png');

/** 成就 id → 徽章图片路径。 */
export const BADGE_IMG = Object.freeze(
  Object.fromEntries(
    ACHIEVEMENTS.map((a) => [
      a.id,
      a.image || BADGE_IMAGE_TEMPLATE.replace('{id}', a.id),
    ]),
  ),
);

/** 动作解锁：Lv.1 免费的待机片段、分类顺序、等级规则。 */
export const ACTION_UNLOCK = Object.freeze({
  /** 点名的免费待机片段（存在就用它们）。 */
  freeIdleIds: Object.freeze(
    (Array.isArray(actionUnlockRaw?.freeIdleIds) ? actionUnlockRaw.freeIdleIds : []).map((s) =>
      String(s),
    ),
  ),
  /** Lv.1 一共保留几个待机片段。 */
  freeIdleCount: Math.max(0, Math.floor(Number(actionUnlockRaw?.freeIdleCount)) || 0),
  /** 解锁池里分类的先后顺序。 */
  categoryOrder: Object.freeze(
    (Array.isArray(actionUnlockRaw?.categoryOrder) ? actionUnlockRaw.categoryOrder : []).map((s) =>
      String(s),
    ),
  ),
  /**
   * 等级规则：按顺序吃下解锁池。
   *
   * 每条规则是 { count, start, step }——`count` 条动作各升一级（`count` 为 null 表示剩下的全归它），
   * 同一档里每 `step` 条动作升一级，起始等级 `start`。
   */
  levelRules: Object.freeze(
    (Array.isArray(actionUnlockRaw?.levelRules) ? actionUnlockRaw.levelRules : []).map((r) => ({
      count: r.count === null || r.count === undefined ? null : Math.max(0, Math.floor(Number(r.count)) || 0),
      start: Math.max(1, Math.floor(Number(r.start)) || 1),
      step: Math.max(1, Math.floor(Number(r.step)) || 1),
    })),
  ),
});

/** 解锁池里第 index 个动作解锁到几级。 */
export function unlockLevelFor(index) {
  let offset = Math.max(0, Math.floor(Number(index)) || 0);
  for (const rule of ACTION_UNLOCK.levelRules) {
    const count = rule.count === null ? Infinity : rule.count;
    if (offset < count) return rule.start + Math.floor(offset / rule.step);
    offset -= count;
  }
  return ACTION_UNLOCK.levelRules[0]?.start || 1;
}
