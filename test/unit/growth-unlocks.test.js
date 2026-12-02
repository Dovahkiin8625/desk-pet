import assert from 'node:assert/strict';
import test from 'node:test';

import { collectible, collectibleKey, grantUnlocks, unlockedKeys } from '../../src/shared/unlocks.js';

const POOL = [
  ...Array.from({ length: 4 }, (_, i) => collectible('avatar', `a${i}`, `头像${i}`)),
  ...Array.from({ length: 4 }, (_, i) => collectible('frame', `f${i}`, `框${i}`)),
  ...Array.from({ length: 4 }, (_, i) => collectible('wallpaper', `w${i}`, `壁纸${i}`)),
  ...Array.from({ length: 4 }, (_, i) => collectible('theme', `t${i}`, `主题${i}`)),
  ...Array.from({ length: 4 }, (_, i) => collectible('action', `c${i}`, `动作${i}`)),
  ...Array.from({ length: 4 }, (_, i) => collectible('house', `h${i}`, `场景${i}`)),
];

const SEED = 12345;

function state(unlocked = {}, unlockLevels = {}) {
  return { unlockSeed: SEED, unlocked, unlockLevels };
}

test('解锁：1 级是起点，什么也不开', () => {
  const r = grantUnlocks(state(), POOL, 1);
  assert.deepEqual(r.granted, []);
});

test('解锁：每级开一两件', () => {
  const r = grantUnlocks(state(), POOL, 2);
  assert.ok(r.granted.length >= 1 && r.granted.length <= 2, `开出来的件数不对：${r.granted.length}`);
});

test('解锁：等级越高开得越多', () => {
  const r = grantUnlocks(state(), POOL, 10);
  assert.ok(r.granted.length >= 9, `十级至少开九件，实际 ${r.granted.length}`);
  assert.ok(r.granted.length <= 18, `十级最多开十八件，实际 ${r.granted.length}`);
});

test('解锁：六类轮着来，不会全开在同一种上', () => {
  const r = grantUnlocks(state(), POOL, 6);
  const kinds = new Set(r.granted.map((g) => g.kind));
  assert.ok(kinds.size >= 5, `六级至少该碰到五类，实际 ${[...kinds].join(',')}`);
});

test('解锁：同一份存档重放结果一样', () => {
  const a = grantUnlocks(state(), POOL, 8);
  const b = grantUnlocks(state(), POOL, 8);
  assert.deepEqual(
    a.granted.map((g) => g.key),
    b.granted.map((g) => g.key),
  );
});

test('解锁：种子不同抽到的也不同', () => {
  const a = grantUnlocks(state(), POOL, 8);
  const b = grantUnlocks({ unlockSeed: 999, unlocked: {} }, POOL, 8);
  assert.notDeepEqual(
    a.granted.map((g) => g.key),
    b.granted.map((g) => g.key),
  );
});

test('解锁：开过的不再开第二次', () => {
  const first = grantUnlocks(state(), POOL, 5);
  const again = grantUnlocks(state(first.unlocked, first.unlockLevels), POOL, 5);
  assert.deepEqual(again.granted, []);
  assert.deepEqual(Object.keys(first.unlocked).sort(), Object.keys(again.unlocked).sort());
});

test('解锁：升一级才多一件', () => {
  const first = grantUnlocks(state(), POOL, 3);
  const more = grantUnlocks(state(first.unlocked, first.unlockLevels), POOL, 4);
  assert.ok(more.granted.length >= 1);
  assert.ok(more.granted.every((g) => g.level === 4));
});

test('解锁：抽到的不会重复', () => {
  const r = grantUnlocks(state(), POOL, 12);
  const keys = r.granted.map((g) => g.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('解锁：池子抽空了就停', () => {
  const r = grantUnlocks(state(), POOL, 100);
  assert.equal(r.granted.length, POOL.length);
});

test('解锁：空池子什么也不开', () => {
  const r = grantUnlocks(state(), [], 5);
  assert.deepEqual(r.granted, []);
  assert.deepEqual(r.unlocked, {});
});

test('解锁：按种类查已解锁的', () => {
  const r = grantUnlocks(state(), POOL, 3);
  const avatars = unlockedKeys({ unlocked: r.unlocked }, 'avatar');
  assert.ok(avatars.length >= 1);
  assert.ok(avatars.every((k) => k.startsWith('avatar:')));
  assert.equal(collectibleKey('avatar', 'a0'), 'avatar:a0');
});
