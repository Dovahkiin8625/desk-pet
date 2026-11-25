/**
 * 成长系统的配置：外观（头像 / 头像框 / 背景）、徽章、动作解锁。
 *
 * 数据都在同目录的 `growth.config.json` 里——改内容不用动代码。
 * 这个模块把 JSON 规整成冻结的表，主进程与渲染层共用同一份。
 */

import raw from './growth.config.json' with { type: 'json' };

/** 外观的一类：id、名字、解锁等级、图片路径。 */
function appearanceItems(list) {
  return Object.freeze(
    (Array.isArray(list) ? list : [])
      .filter((it) => it && typeof it.id === 'string' && it.id)
      .map((it) => ({
        id: it.id,
        label: String(it.label || it.id),
        level: Math.max(1, Math.floor(Number(it.level)) || 1),
        image: String(it.image || ''),
      }))
      .sort((a, b) => a.level - b.level),
  );
}

/** 头像。 */
export const APPEARANCE_AVATARS = appearanceItems(raw.appearance?.avatars);
/** 头像框：中心透明的环，叠在头像上。 */
export const APPEARANCE_FRAMES = appearanceItems(raw.appearance?.frames);
/** 形象背景：贴在总览页那张全身像后面。 */
export const APPEARANCE_BACKGROUNDS = appearanceItems(raw.appearance?.backgrounds);

/** 徽章档位：铁 → 银 → 金 → 钻 → 王，rarity 越高越难得。 */
export const BADGE_TIERS = Object.freeze(
  (Array.isArray(raw.badges?.tiers) ? raw.badges.tiers : [])
    .filter((t) => t && typeof t.key === 'string' && t.key)
    .map((t) => ({ key: t.key, label: String(t.label || t.key) })),
);

/** 徽章分组，顺序即页面上的分区顺序。 */
export const BADGE_GROUPS = Object.freeze(
  (Array.isArray(raw.badges?.groups) ? raw.badges.groups : []).map((g) => String(g)),
);

/** 成就目录。`tier` 是徽章档位，人工按稀有度定。 */
export const ACHIEVEMENTS = Object.freeze(
  (Array.isArray(raw.badges?.achievements) ? raw.badges.achievements : [])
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
const BADGE_IMAGE_TEMPLATE = String(raw.badges?.imageTemplate || '/assets/badges/{id}.png');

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
    (Array.isArray(raw.actionUnlock?.freeIdleIds) ? raw.actionUnlock.freeIdleIds : []).map((s) =>
      String(s),
    ),
  ),
  /** Lv.1 一共保留几个待机片段。 */
  freeIdleCount: Math.max(0, Math.floor(Number(raw.actionUnlock?.freeIdleCount)) || 0),
  /** 解锁池里分类的先后顺序。 */
  categoryOrder: Object.freeze(
    (Array.isArray(raw.actionUnlock?.categoryOrder) ? raw.actionUnlock.categoryOrder : []).map((s) =>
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
    (Array.isArray(raw.actionUnlock?.levelRules) ? raw.actionUnlock.levelRules : []).map((r) => ({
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
