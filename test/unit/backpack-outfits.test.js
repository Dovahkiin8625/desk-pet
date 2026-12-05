// 服装：当前形象的衣服就是背包里的一件东西。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createGrowth } from '../../src/main/growth.js';

const OUTFITS = [
  {
    id: 'default',
    name: '米白毛衣',
    image: '/assets/models/miya/default/outfit-thumb.png',
    unlockLevel: 1,
    equipped: true,
  },
  {
    id: 'miya_new',
    name: '米白毛衣·新绘',
    image: '/assets/models/miya/miya_new/outfit-thumb.png',
    unlockLevel: 2,
    equipped: false,
  },
];

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'growth-outfit-'));
}

test('服装：背包里有这一套，带着缩略图', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000, listOutfits: () => OUTFITS });
  await g.init();

  const outfit = g.view().backpack.items.find((it) => it.category === 'outfit');
  assert.ok(outfit, '背包里应该有服装');
  assert.equal(outfit.key, 'outfit:default');
  assert.equal(outfit.label, '米白毛衣');
  assert.equal(outfit.image, '/assets/models/miya/default/outfit-thumb.png');
  assert.equal(outfit.unlocked, true);
  assert.equal(outfit.equipped, true);
});

test('服装：等级不够的不列出来', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000, listOutfits: () => OUTFITS });
  await g.init();

  const ids = g.view().backpack.items.filter((it) => it.category === 'outfit').map((it) => it.id);
  assert.deepEqual(ids, ['default']);
});

test('服装：等级够了才出现', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000, listOutfits: () => OUTFITS });
  await g.init();
  await g.addExp(150); // → Lv.2

  const ids = g.view().backpack.items.filter((it) => it.category === 'outfit').map((it) => it.id);
  assert.deepEqual(ids, ['default', 'miya_new']);
});

test('服装：拖出来的顺序能存住', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000, listOutfits: () => OUTFITS });
  await g.init();

  const r = await g.setBackpackOrder(['outfit:miya_new', 'outfit:default']);
  assert.deepEqual(r.order, ['outfit:miya_new', 'outfit:default']);

  // 重开之后还在：服装的键也得认。
  const g2 = createGrowth({ userDataDir: dir, now: () => 2000, listOutfits: () => OUTFITS });
  await g2.init();
  assert.deepEqual(g2.view().backpack.order, ['outfit:miya_new', 'outfit:default']);
});
