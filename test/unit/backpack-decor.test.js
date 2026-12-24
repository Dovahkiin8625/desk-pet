/**
 * 木屋装饰：像服装一样按各自的 unlockLevel 随等级实时解锁。
 *
 * 不被等级满足的装饰仍留在背包清单里（unlocked:false），
 * 界面据此隐藏或显示锁定态；解锁后带上来自 unlockLevels 的日期。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createGrowth } from '../../src/main/growth.js';

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'growth-decor-'));
}

function decorOf(g) {
  return g.view().backpack.items.filter((it) => it.category === 'decor');
}

test('木屋装饰：Lv.1 只解锁海岛木屋', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();

  const decor = decorOf(g);
  assert.deepEqual(decor.map((it) => it.unlockLevel), [1, 5, 10]);
  assert.deepEqual(decor.map((it) => it.unlocked), [true, false, false]);
  assert.equal(decor[0].unlockedAt, 0);
  assert.equal(decor[1].unlockedAt, 0);
});

test('木屋装饰：Lv.5 解锁海盐奶油，Lv.10 全解锁', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();

  await g.debug.apply({ level: 5 });
  assert.deepEqual(decorOf(g).map((it) => it.unlocked), [true, true, false]);
  assert.ok(decorOf(g)[1].unlockedAt > 0, '解锁时应该记下到达该等级的日期');

  await g.debug.apply({ level: 10 });
  assert.deepEqual(decorOf(g).map((it) => it.unlocked), [true, true, true]);
});

test('木屋装饰：升级不会把它们塞进随机解锁表', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();
  await g.debug.apply({ level: 10 });

  const keys = Object.keys(g.state().backpack.unlocked);
  assert.deepEqual(keys.filter((k) => k.startsWith('decor:')), []);
});
