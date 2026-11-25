// 三个新统计口径：深夜次数、连续答对、同主题天数。
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  achievementProgress,
  defaultGrowthState,
  grantQuiz,
  noteNight,
  noteThemeUsage,
  sanitizeGrowthState,
} from '../../src/shared/growth.js';

/** 某个本地时刻的毫秒数（凌晨 3 点 / 下午 3 点）。 */
function at(hour, day = 20) {
  return new Date(2026, 10, day, hour, 30, 0).getTime();
}

test('深夜次数：0–5 点记一次，一天只记一次', () => {
  let s = defaultGrowthState(at(3));
  s = noteNight(s, at(3)).state;
  assert.equal(s.night.count, 1);
  s = noteNight(s, at(4)).state;
  assert.equal(s.night.count, 1, '同一天不该再记');
  s = noteNight(s, at(3, 21)).state;
  assert.equal(s.night.count, 2, '第二天该再记一次');
});

test('深夜次数：白天不记', () => {
  const s = noteNight(defaultGrowthState(at(15)), at(15)).state;
  assert.equal(s.night.count, 0);
});

test('连续答对：答对累加，答错清零，最好成绩留着', () => {
  let s = defaultGrowthState(0);
  s = grantQuiz(s, true, 0).state;
  s = grantQuiz(s, true, 0).state;
  s = grantQuiz(s, true, 0).state;
  assert.equal(s.quiz.streak, 3);
  assert.equal(s.quiz.bestStreak, 3);
  s = grantQuiz(s, false, 0).state;
  assert.equal(s.quiz.streak, 0);
  assert.equal(s.quiz.bestStreak, 3);
});

test('同主题天数：换主题归 1，隔一天 +1', () => {
  let s = defaultGrowthState(at(10, 20));
  s = noteThemeUsage(s, 'warm', at(10, 20)).state;
  assert.equal(s.theme.days, 1);
  s = noteThemeUsage(s, 'warm', at(10, 20)).state;
  assert.equal(s.theme.days, 1, '同一天不加');
  s = noteThemeUsage(s, 'warm', at(10, 21)).state;
  assert.equal(s.theme.days, 2);
  s = noteThemeUsage(s, 'cool', at(10, 22)).state;
  assert.equal(s.theme.days, 1, '换了主题归 1');
  assert.equal(s.theme.id, 'cool');
});

test('进度：新口径能从状态里读出来', () => {
  const s = {
    ...defaultGrowthState(0),
    night: { count: 4, lastDate: '2026-11-20' },
    quiz: { asked: 3, answered: 3, correct: 3, streak: 3, bestStreak: 3 },
    theme: { id: 'warm', sinceDate: '2026-11-20', days: 5 },
  };
  const p = achievementProgress(s, at(3));
  assert.equal(p.night3, 4);
  assert.equal(p.qstreak5, 3);
  assert.equal(p.theme3, 5);
});

test('老存档：没有新字段也读得进来', () => {
  const s = sanitizeGrowthState({ exp: 100, level: 1, createdAt: 1 }, 0);
  assert.equal(s.night.count, 0);
  assert.equal(s.quiz.streak, 0);
  assert.equal(s.theme.days, 0);
});
