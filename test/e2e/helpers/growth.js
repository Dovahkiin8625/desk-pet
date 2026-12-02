/**
 * 给 e2e 的应用种一份成长档案。
 *
 * 成长系统按等级随机解锁动作与主题：跑别的功能的用例时不该被这把锁挡住，
 * 所以在启动前把动作与主题全部解锁，并把等级种上去。
 *
 * 顺带把「等级到了就会解锁」的徽章先标成已解锁：
 * 不然启动时会连着弹一串徽章气泡，干扰那些盯着气泡的用例。
 *
 * 每一级都标成「发过了」：不然启动时又会随机开出一批藏品，
 * 冒出送礼气泡。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { levelFromExp } from '../../../src/shared/growth.js';
import { MIYA_CLIPS, THEME_ITEMS } from '../../../src/shared/growthConfig.js';

/** 这些徽章是靠等级与收集数解锁的——种档案时一并标成已解锁。 */
const LEVEL_BADGES = [
  'meet',
  'lv5',
  'lv10',
  'lv20',
  'lv25',
  'act10',
  'act30',
  'themes7',
  'night',
];

/** 全部解锁的动作与主题。 */
const UNLOCKED = [
  ...THEME_ITEMS.map((t) => `theme:${t.id}`),
  ...MIYA_CLIPS.map((c) => `action:${c.id}`),
];

/**
 * 在 userData 里写一份成长数据。
 *
 * @param {string} userDataDir e2e 用的 userData 目录
 * @param {object} [opts] { exp } —— 经验值决定等级（默认够解锁全部动作与主题）
 */
export async function seedGrowth(userDataDir, { exp = 250000 } = {}) {
  await mkdir(userDataDir, { recursive: true });
  const now = Date.now();
  const achievements = {};
  for (const id of LEVEL_BADGES) achievements[id] = now;
  const level = levelFromExp(exp).level;
  await writeFile(
    join(userDataDir, 'growth.json'),
    JSON.stringify({
      version: 1,
      exp,
      level,
      createdAt: now,
      lastSettleAt: now,
      runtimeMs: 0,
      checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
      quiz: { asked: 0, answered: 0, correct: 0, streak: 0, bestStreak: 0 },
      achievements,
      unlocked: Object.fromEntries(UNLOCKED.map((key) => [key, 1])),
      unlockLevels: Object.fromEntries(
        Array.from({ length: level }, (_, i) => [i + 1, 0]),
      ),
    }),
    'utf8',
  );
}
