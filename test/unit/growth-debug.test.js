import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createGrowth } from '../../src/main/growth.js';
import { cumulativeExp, levelFromExp } from '../../src/shared/growth.js';

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'growth-debug-'));
}

const CLIPS = [
  { id: 'idle-1', label: '呼吸', category: '待机与呼吸', semantic: 'idle' },
  { id: 'idle-tilt', label: '歪头', category: '待机与呼吸', semantic: 'idle' },
  { id: 'idle-nod', label: '点头', category: '待机与呼吸', semantic: 'idle' },
  { id: 'sleepy', label: '犯困', category: '困倦与放松', semantic: '' },
];

/** 造一个带片段清单的成长运行时。 */
async function makeGrowth(now = () => Date.now()) {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now, getClips: () => CLIPS });
  await g.init();
  return g;
}

test('调试：看得到等级、经验与藏品池', async () => {
  const g = await makeGrowth();
  const view = g.debug.view();
  assert.equal(view.level, 1);
  assert.equal(view.exp, 0);
  assert.equal(view.need, 100);
  assert.ok(view.collectibles.length >= 1);
  assert.ok(view.collectibles.some((c) => c.kind === 'avatar'));
  assert.ok(view.collectibles.every((c) => c.key && c.label));
});

test('调试：设为某一级，经验跟着走', async () => {
  const g = await makeGrowth();
  await g.debug.apply({ level: 5 });
  assert.equal(g.state().level, 5);
  assert.equal(g.state().exp, cumulativeExp(5));
  assert.equal(g.debug.view().level, 5);
});

test('调试：设为某一份经验，等级按经验算', async () => {
  const g = await makeGrowth();
  await g.debug.apply({ exp: 500 });
  assert.equal(g.state().level, levelFromExp(500).level);
  assert.equal(g.state().exp, 500);
});

test('调试：加经验', async () => {
  const g = await makeGrowth();
  await g.debug.apply({ addExp: 120 });
  assert.equal(g.state().exp, 120);
  assert.equal(g.state().level, 2);
});

test('调试：打卡可以补今天的，也能清空', async () => {
  const g = await makeGrowth();
  await g.debug.apply({ checkin: { forceToday: true } });
  assert.equal(g.state().checkin.total, 1);
  assert.equal(g.state().checkin.records.length, 1);
  assert.ok(g.state().checkin.lastDate);

  await g.debug.apply({ checkin: { streak: 0, total: 0, lastDate: '', records: [] } });
  assert.equal(g.state().checkin.total, 0);
  assert.equal(g.state().checkin.records.length, 0);
});

test('调试：答题与陪伴数据可以改', async () => {
  const g = await makeGrowth();
  await g.debug.apply({
    quiz: { asked: 3, answered: 2, correct: 1, streak: 1 },
    runtimeMs: 3600_000,
    night: { count: 3 },
    theme: { id: 'night', days: 5 },
  });
  assert.equal(g.state().quiz.answered, 2);
  assert.equal(g.state().runtimeMs, 3600_000);
  assert.equal(g.state().night.count, 3);
  assert.equal(g.state().theme.days, 5);
});

test('调试：藏品可以直接指定开哪些', async () => {
  const g = await makeGrowth();
  await g.debug.apply({ level: 30, unlocked: ['action:sleepy'] });
  const ids = g.unlockedActionIds();
  assert.ok(ids.includes('idle-1'));
  assert.ok(ids.includes('sleepy'));
  // 指定的名单就是全部：不会再自动补发。
  assert.equal(Object.keys(g.state().unlocked).length, 1);
});

test('调试：解锁的动作在等级不够时也能用', async () => {
  const g = await makeGrowth();
  await g.debug.apply({ unlocked: ['action:sleepy'] });
  assert.ok(g.unlockedActionIds().includes('sleepy'));
});

test('调试：主题可以单独解锁与锁定', async () => {
  const g = await makeGrowth();
  assert.equal(g.isThemeUnlocked('night'), false);
  await g.debug.apply({ unlocked: ['theme:night'] });
  assert.equal(g.isThemeUnlocked('night'), true);
  await g.debug.apply({ unlocked: [] });
  assert.equal(g.isThemeUnlocked('night'), false);
});

test('调试：徽章可以成批解锁', async () => {
  const g = await makeGrowth();
  const ids = g.debug.view().achievements.map((a) => a.id);
  await g.debug.apply({ achievements: [ids[0]] });
  assert.ok(g.state().achievements[ids[0]]);
  assert.equal(g.debug.view().achievements.find((a) => a.id === ids[0]).unlocked, true);
});

test('调试：重置回到新档', async () => {
  const g = await makeGrowth();
  await g.debug.apply({ level: 10, quiz: { answered: 5 } });
  await g.debug.reset();
  assert.equal(g.state().level, 1);
  assert.equal(g.state().exp, 0);
  assert.equal(g.state().quiz.answered, 0);
});
