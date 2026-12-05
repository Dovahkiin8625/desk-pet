/**
 * 成长系统的配置：外观（头像 / 头像框）、主题、徽章、动作清单。
 *
 * 清单都在 assets 下各自的目录里：assets/avatars|frames|themes|badges/manifest.json，
 * 动作清单在 assets/models/miya/avatar.json（模型级那一份，所有服装共用）。改内容不用动代码。
 * 这个模块把 JSON 规整成冻结的表，主进程与渲染层共用同一份。
 *
 * 解锁不再按等级写死：藏品由 `shared/unlocks.js` 随机发放，
 * 这里只负责「有哪些」。
 */

import avatarsManifest from '../../assets/avatars/manifest.json' with { type: 'json' };
import framesManifest from '../../assets/frames/manifest.json' with { type: 'json' };
import themesManifest from '../../assets/themes/manifest.json' with { type: 'json' };
import badgesManifest from '../../assets/badges/manifest.json' with { type: 'json' };
import miyaManifest from '../../assets/models/miya/avatar.json' with { type: 'json' };
import actionUnlockRaw from '../../assets/models/miya/unlock.json' with { type: 'json' };

/** 清单里的条目：id、名字，图片可选。 */
function manifestItems(manifest) {
  return (Array.isArray(manifest?.items) ? manifest.items : [])
    .filter((it) => it && typeof it.id === 'string' && it.id)
    .map((it) => ({
      id: it.id,
      label: String(it.label || it.id),
      image: String(it.image || ''),
    }));
}

/** 头像。 */
export const APPEARANCE_AVATARS = Object.freeze(manifestItems(avatarsManifest));
/** 头像框：中心透明的环，叠在头像上。 */
export const APPEARANCE_FRAMES = Object.freeze(manifestItems(framesManifest));

/** 主题：id、名字。 */
export const THEME_ITEMS = Object.freeze(
  (Array.isArray(themesManifest?.items) ? themesManifest.items : [])
    .filter((it) => it && typeof it.id === 'string' && it.id)
    .map((it) => ({ id: it.id, label: String(it.label || it.id) })),
);

/** 徽章档位：铁 → 银 → 金 → 钻 → 王，rarity 越高越难得。 */
export const BADGE_TIERS = Object.freeze(
  (Array.isArray(badgesManifest?.tiers) ? badgesManifest.tiers : [])
    .filter((t) => t && typeof t.key === 'string' && t.key)
    .map((t) => ({ key: t.key, label: String(t.label || t.key) })),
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

/** 内置 Miya 的片段：id、名字、分类、语义。 */
export const MIYA_CLIPS = Object.freeze(
  (Array.isArray(miyaManifest?.clips) ? miyaManifest.clips : [])
    .filter((c) => c && typeof c.id === 'string' && c.id)
    .map((c) => ({
      id: c.id,
      label: String(c.label || c.id),
      category: String(c.category || ''),
      semantic: String(c.semantic || ''),
    })),
);

/**
 * 动作的免解锁名单。
 *
 * 待机片段不参与随机解锁：一件都没有的话，桌宠就没法呼吸了。
 */
export const ACTION_UNLOCK = Object.freeze({
  /** 点名的免费待机片段（存在就用它们）。 */
  freeIdleIds: Object.freeze(
    (Array.isArray(actionUnlockRaw?.freeIdleIds) ? actionUnlockRaw.freeIdleIds : []).map((s) =>
      String(s),
    ),
  ),
  /** 一共保留几个待机片段。 */
  freeIdleCount: Math.max(0, Math.floor(Number(actionUnlockRaw?.freeIdleCount)) || 0),
  /** 分类的先后顺序（藏品页里的分组按它排）。 */
  categoryOrder: Object.freeze(
    (Array.isArray(actionUnlockRaw?.categoryOrder) ? actionUnlockRaw.categoryOrder : []).map((s) =>
      String(s),
    ),
  ),
});
