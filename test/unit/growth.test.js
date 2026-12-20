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
  achievementGoal,
  defaultGrowthState,
  doCheckin,
  evaluateAchievements,
  expMultiplierOf,
  freeIdleClipIds,
  grantQuiz,
  isThemeUnlocked,
  levelFromExp,
  levelThreshold,
  parseQuizMeta,
  sanitizeGrowthState,
  settleIdle,
  unlockedActionIds,
} from '../../src/shared/growth.js';
import { collectibleKey } from '../../src/shared/unlocks.js';

test('等级门槛：L1→2 要 100 点，之后逐级递增', () => {
  assert.equal(levelThreshold(1), 100);
  assert.equal(levelThreshold(2), 225);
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

test('打卡：抽到的那句话被记在今天名下', () => {
  const day = new Date(2026, 10, 23, 10, 0, 0).getTime();
  const r = doCheckin(defaultGrowthState(0), day, day, {
    text: '一句话',
    source: '出处',
    image: '/a.png',
  });
  assert.equal(r.state.checkin.records.length, 1);
  assert.deepEqual(r.state.checkin.records[0], {
    date: '2026-11-23',
    text: '一句话',
    source: '出处',
    image: '/a.png',
  });
});

test('老存档：只有打卡日期时，给每一天补一句', () => {
  const s = sanitizeGrowthState(
    { checkin: { lastDate: '2026-11-23', streak: 2, total: 2, days: ['2026-11-22', '2026-11-23'] } },
    0,
  );
  assert.equal(s.checkin.records.length, 2);
  assert.deepEqual(
    s.checkin.records.map((r) => r.date),
    ['2026-11-22', '2026-11-23'],
  );
  assert.ok(s.checkin.records[0].text);
});

test('老存档：连日期都没了，按连续天数反推最近几天', () => {
  const s = sanitizeGrowthState({ checkin: { lastDate: '2026-11-23', streak: 2, total: 2 } }, 0);
  assert.deepEqual(
    s.checkin.records.map((r) => r.date),
    ['2026-11-22', '2026-11-23'],
  );
});

test('答题：答对 +20，答错 +5', () => {
  assert.equal(grantQuiz(defaultGrowthState(0), true, 0).gained, QUIZ_CORRECT_EXP);
  assert.equal(grantQuiz(defaultGrowthState(0), false, 0).gained, QUIZ_WRONG_EXP);
});

test('经验倍数：挂机、打卡、答题都按倍数给经验', () => {
  const s = { ...defaultGrowthState(0), expMultiplier: 10 };
  const idle = settleIdle({ ...s, lastSettleAt: 0 }, 10 * 60 * 1000);
  assert.equal(idle.gained, 20 * 10);
  const ci = doCheckin(s, 1000, 1000);
  assert.equal(ci.gained, CHECKIN_EXP * 10);
  assert.equal(grantQuiz(s, true, 0).gained, QUIZ_CORRECT_EXP * 10);
});

test('经验倍数：非法值按 1 算，上限 50', () => {
  assert.equal(expMultiplierOf({}), 1);
  assert.equal(expMultiplierOf({ expMultiplier: 0 }), 1);
  assert.equal(expMultiplierOf({ expMultiplier: 999 }), 50);
  assert.equal(expMultiplierOf({ expMultiplier: 3 }), 3);
});

test('经验倍数：老存档没有这一项时按 1 读', () => {
  const s = sanitizeGrowthState({ exp: 50, level: 1 }, 0);
  assert.equal(s.expMultiplier, 1);
});

test('成就：每枚有名字、指标与档位；达成才解锁', () => {
  assert.equal(ACHIEVEMENTS.length, 54);
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.id && a.name && a.hint && a.metric && a.tier);
  }
  const s = { ...defaultGrowthState(0), checkin: { lastDate: '', streak: 7, bestStreak: 7, total: 7 } };
  const r = evaluateAchievements(s, 0);
  assert.ok(r.unlocked.includes('streak7'));
});

test('成就：全徽章收集只统计在用徽章', () => {
  const all = ACHIEVEMENTS.find((a) => a.metric === 'allBadges');
  assert.equal(achievementGoal(all), ACHIEVEMENTS.filter(a=>!['themeDays','nightCount','allBadges'].includes(a.metric)).length);
});

test('待机片段：一律免解锁', () => {
  const clips = [
    { id: 'i1', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i2', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i3', category: '待机与呼吸', semantic: 'idle' },
    { id: 'i4', category: '待机与呼吸', semantic: 'idle' },
    { id: 'h1', category: '开心与喜悦', semantic: '' },
  ];
  assert.deepEqual(freeIdleClipIds(clips), ['i1', 'i2', 'i3']);
});

test('动作解锁：解锁了才在名单里', () => {
  const clips = [
    { id: 'idle-1', category: '待机与呼吸', semantic: 'idle' },
    { id: 'idle-2', category: '待机与呼吸', semantic: 'idle' },
    { id: 'idle-tilt', category: '待机与呼吸', semantic: 'idle' },
    { id: 'dance-spin', category: '舞蹈', semantic: '' },
  ];
  const s = defaultGrowthState(0);
  assert.deepEqual(unlockedActionIds(s, clips), ['idle-1', 'idle-2', 'idle-tilt']);
  const up = { ...s, unlocked: { [collectibleKey('action', 'dance-spin')]: 2 } };
  assert.ok(unlockedActionIds(up, clips).includes('dance-spin'));
});

test('动作解锁：不是内置 Miya 的模型全部可用', () => {
  const ids = unlockedActionIds(defaultGrowthState(0), [{ id: 'x', category: 'c', semantic: '' }]);
  assert.deepEqual(ids, ['x']);
});

test('主题解锁：默认主题一直有，别的要解锁过', () => {
  const s = defaultGrowthState(0);
  assert.equal(isThemeUnlocked(s, 'warm'), true);
  assert.equal(isThemeUnlocked(s, 'cool'), false);
  const up = { ...s, unlocked: { [collectibleKey('theme', 'cool')]: 3 } };
  assert.equal(isThemeUnlocked(up, 'cool'), true);
});

test('答题元数据：格式对了才认，缺项一律不认', () => {
  assert.equal(parseQuizMeta(null), null);
  assert.equal(parseQuizMeta({ question: 'q', options: ['a'], answer: 'a' }), null);
  assert.equal(parseQuizMeta({ question: 'q', options: ['a', 'b'], answer: 'c' }), null);
  const ok = parseQuizMeta({ question: 'q', options: ['a', 'b'], answer: 'b' });
  assert.deepEqual(ok, { question: 'q', options: ['a', 'b'], answer: 'b' });
});
