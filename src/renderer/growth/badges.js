/**
 * 24 枚徽章的图片路径。
 *
 * 素材由 `scripts/gen-badges.mjs` 用 ComfyUI 的 z-image 工作流生成
 * （离线跑一次，产物进仓库）。运行时只读文件，不连 ComfyUI。
 *
 * 徽章是固定的金章配色，不跟主题换色；未解锁靠 CSS 变灰表达。
 */

/** 成就 id —— 与 `src/shared/growth.js` 的 ACHIEVEMENTS 一一对应。 */
const BADGE_IDS = Object.freeze([
  'meet', 'hour1', 'day1', 'day7', 'day30', 'night',
  'streak3', 'streak7', 'streak30', 'check10', 'check50',
  'quiz1', 'quiz10', 'quiz50', 'quiz100', 'rate80',
  'lv5', 'lv10', 'lv20', 'lv30',
  'act10', 'act30', 'themes7', 'all24',
]);

/** 成就 id → 徽章图片路径。 */
export const BADGE_IMG = Object.freeze(
  Object.fromEntries(BADGE_IDS.map((id) => [id, `/assets/badges/${id}.png`])),
);

/** 徽章分组，顺序即页面上的分区顺序。 */
export const BADGE_GROUPS = Object.freeze(['陪伴', '签到', '答题', '等级', '收集']);
