import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACHIEVEMENTS,
  CHECKIN_EXP,
  CHECKIN_STREAK_BONUS,
  IDLE_EXP_PER_MINUTE,
  MAX_OFFLINE_MINUTES,
  QUIZ_CORRECT_EXP,
  QUIZ_WRONG_EXP,
  buildActionUnlockPlan,
  defaultGrowthState,
  doCheckin,
  evaluateAchievements,
  grantQuiz,
  isThemeUnlocked,
  levelFromExp,
  levelThreshold,
  parseQuizMeta,
  settleIdle,
  unlockedActionIds,
} from '../../src/shared/growth.js';

test('等级门槛：L1→2 要 100 点，之后逐级递增', () => {
  assert.equal(levelThreshold(1), 100);
  assert.equal(levelThreshold(2), 160);
  assert.ok(levelThreshold(10) > levelThreshold(9));
});

test('经验换等级：跨过门槛升一级，一次涨很多会连升', () => {
  assert.equal(levelFromExp(0).level, 1);
  assert.equal(levelFromExp(99).level, 1);
  assert.equal(levelFromExp(100).level, 2);
  assert.equal(levelFromExp(100 + levelThreshold(2) + levelThreshold(3)).level, 4);
  const v = levelFromExp(150);
  assert.equal(v.level, 2);
  assert.equal(v.into, 50);
  assert.equal(v.need, levelThreshold(2));
});

test('挂机经验：按分钟算', () => {
  const s = defaultGrowthState(0);
  const r = settleIdle({ ...s, lastSettleAt: 0 }, 10 * 60 * 1000);
  assert.equal(r.gained, 20);
});

test('挂机经验：离线最多补 8 小时', () => {
  const s = defaultGrowthState(0);
  const r = settleIdle({ ...s, lastSettleAt: 0 }, 100 * 60 * 60 * 1000);
  assert.equal(r.gained, IDLE_EXP_PER_MINUTE * MAX_OFFLINE_MINUTES);
});

test('挂机经验：时钟往回拨不凭空多经验，经验也不会变负', () => {
  const s = { ...defaultGrowthState(1000), exp: 200, level: 2, lastSettleAt: 1000 };
  const r = settleIdle(s, 500); // 时钟被拨回了 500
  assert.equal(r.gained, 0);
  assert.equal(r.state.exp, 200);
  assert.equal(r.state.level, 2);
  assert.ok(r.state.exp >= 0);
});

test('签到：第一次 +30，第二次同一天无效', () => {
  const s = defaultGrowthState(0);
  const a = doCheckin(s, 1000, 1000);
  assert.equal(a.ok, true);
  assert.equal(a.gained, CHECKIN_EXP);
  assert.equal(a.state.checkin.streak, 1);
  const b = doCheckin(a.state, 1000, 1000);
  assert.equal(b.ok, false);
  assert.equal(b.reason, 'already');
});

test('签到：连续第二天多拿 5，漏一天后连续归零、累计不减', () => {
  const s = defaultGrowthState(0);
  const day1 = new Date(2026, 10, 22, 10, 0, 0).getTime();
  const day2 = new Date(2026, 10, 23, 10, 0, 0).getTime();
  const day4 = new Date(2026, 10, 25, 10, 0, 0).getTime();
  const a = doCheckin(defaultGrowthState(0), day1, day1);
  const b = doCheckin(a.state, day2, day2);
  assert.equal(b.gained, CHECKIN_EXP + CHECKIN_STREAK_BONUS);
  const c = doCheckin(b.state, day4, day4);
  assert.equal(c.state.checkin.streak, 1);
  assert.equal(c.state.checkin.total, 3);
});

test('答题：答对 +20，答错 +5', () => {
  assert.equal(grantQuiz(defaultGrowthState(0), true, 0).gained, QUIZ_CORRECT_EXP);
  assert.equal(grantQuiz(defaultGrowthState(0), false, 0).gained, QUIZ_WRONG_EXP);
});

test('成就：24 枚，每枚有名字与指标；达成才解锁', () => {
  assert.equal(ACHIEVEMENTS.length, 24);
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.id && a.name && a.hint && a.metric && a.goal > 0);
  }
  const s = { ...defaultGrowthState(0), checkin: { lastDate: '', streak: 7, bestStreak: 7, total: 7 } };
  const r = evaluateAchievements(s, 0);
  assert.ok(r.unlocked.includes('streak7'));
});

test('动作解锁表：Lv.1 只放 3 个待机，其余按级排开', () => {
  const clips = [
    { id: 'i1', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i2', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i3', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i4', category: '待机与呼吸', semantic: 'idle' },
    { id: 'h1', category: '开心与喜悦', semantic: '' },
  ];
  const plan = buildActionUnlockPlan(clips);
  assert.deepEqual(plan.free, ['i1', 'i2', 'i3']);
  assert.equal(plan.levels.i4, 2);
  assert.equal(plan.levels.h1, 2);
});

test('动作解锁表：前 18 个每级 2 个，之后每级 3 个', () => {
  const clips = Array.from({ length: 24 }, (_, i) => ({
    id: `c${i}`,
    category: '舞蹈与律动',
    semantic: '',
  }));
  const plan = buildActionUnlockPlan(clips);
  assert.equal(plan.levels.c0, 2);
  assert.equal(plan.levels.c1, 2);
  assert.equal(plan.levels.c17, 10);
  assert.equal(plan.levels.c18, 11);
  assert.equal(plan.levels.c20, 11);
  assert.equal(plan.levels.c21, 12);
});

test('动作解锁表：不是内置 Miya 的模型全部可用', () => {
  const ids = unlockedActionIds(defaultGrowthState(0), [{ id: 'x', category: 'c', semantic: '' }]);
  assert.deepEqual(ids, ['x']);
});

test('主题解锁：warm 默认，cool 要 Lv.5', () => {
  const s = defaultGrowthState(0);
  assert.equal(isThemeUnlocked(s, 'warm'), true);
  assert.equal(isThemeUnlocked(s, 'cool'), false);
  assert.equal(isThemeUnlocked({ ...s, level: 5 }, 'cool'), true);
});

test('答题元数据：格式对了才认，缺项一律不认', () => {
  assert.equal(parseQuizMeta(null), null);
  assert.equal(parseQuizMeta({ question: 'q', options: ['a'], answer: 'a' }), null);
  assert.equal(parseQuizMeta({ question: 'q', options: ['a', 'b'], answer: 'c' }), null);
  const ok = parseQuizMeta({ question: 'q', options: ['a', 'b'], answer: 'b' });
  assert.deepEqual(ok, { question: 'q', options: ['a', 'b'], answer: 'b' });
});
