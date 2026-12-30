import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createGrowth } from '../../src/main/growth.js';
import { FOCUS_PER_FIND } from '../../src/shared/affection.js';

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'growth-affection-'));
}

/** 一个可控时钟的成长系统。 */
function makeGrowth(dir) {
  let t = Date.now();
  const g = createGrowth({ userDataDir: dir, now: () => t });
  return { g, advance: (ms) => { t += ms; } };
}

test('在场会攒好感度，离线不算', async () => {
  const dir = await tempDir();
  const { g, advance } = makeGrowth(dir);
  await g.init();
  assert.equal(g.state().affection.points, 0);

  advance(30 * 60_000);
  await g.settle();
  assert.equal(g.state().affection.points, 30);
});

test('攒够进度会翻出一件小玩意', async () => {
  const dir = await tempDir();
  const { g, advance } = makeGrowth(dir);
  await g.init();

  advance((FOCUS_PER_FIND + 2) * 60_000);
  await g.settle();

  const view = g.view();
  assert.equal(view.affection.foundCount, 1);
  assert.equal(view.affection.total, 32);
  const found = view.affection.trinkets.filter((t) => t.found);
  assert.equal(found.length, 1);
  assert.ok(found[0].image.startsWith('/assets/backpack/trinkets/'));
});

test('打卡与答对题会加快好感度', async () => {
  const dir = await tempDir();
  const { g } = makeGrowth(dir);
  await g.init();
  await g.checkin();
  const afterCheckin = g.state().affection.points;
  assert.ok(afterCheckin > 0);

  await g.recordQuiz(true);
  assert.ok(g.state().affection.points > afterCheckin);
});

test('打开家页有冷却，不会一直加', async () => {
  const dir = await tempDir();
  const { g } = makeGrowth(dir);
  await g.init();
  const first = await g.visitHouse();
  assert.ok(first.gained > 0);
  const second = await g.visitHouse();
  assert.equal(second.gained, 0);
});

test('端菜给 Miya 会加亲密度，菜从背包里消失', async () => {
  const dir = await tempDir();
  const { g } = makeGrowth(dir);
  await g.init();
  await g.gatherFood('kelp');
  await g.gatherFood('silver', { size: 'l' });
  const cooked = await g.cookFood([{ id: 'kelp' }, { id: 'silver' }]);
  assert.equal(cooked.ok, true);
  assert.equal(cooked.dish.name, '海带银纹汤');
  const before = g.state().affection.points;
  const served = await g.serveFood(cooked.dish.uid, 'miya');
  assert.equal(served.heart, 16);
  assert.equal(g.state().affection.points, before + 16);
  assert.equal(g.view().food.dishes.length, 0);
});
