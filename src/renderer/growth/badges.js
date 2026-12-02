/**
 * 徽章的图片路径与分组顺序。
 *
 * 素材由 `scripts/assets/badges/gen-badges.mjs` 用 ComfyUI 的 z-image 工作流生成
 * （离线跑一次，产物进仓库）。运行时只读文件，不连 ComfyUI。
 *
 * 徽章按稀有度分五档（黑铁 / 白银 / 黄金 / 钻石 / 王者），外圈金属色随档位变；
 * 徽章是固定色，不跟主题换色；未解锁靠 CSS 变灰表达。
 *
 * 清单与分组顺序都在 `assets/badges/manifest.json` 里。
 */

import { BADGE_GROUPS, BADGE_IMG } from '../../shared/growthConfig.js';

export { BADGE_GROUPS, BADGE_IMG };
