import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKPACK_CATEGORIES,
  BACKPACK_ITEMS,
  backpackKey,
  backpackUnlocksAtLevel,
  defaultBackpack,
  grantBackpackUnlocks,
  sanitizeBackpack,
  sortBackpackKeys,
} from '../../src/shared/backpack.js';

test('背包分五类', () => {
  assert.deepEqual(
    BACKPACK_CATEGORIES.map((c) => c.label),
    ['全部', '唱片', '照片', '小玩意', '笔记'],
  );
});

test('背包里每一类都有东西', () => {
  const count = (category) => BACKPACK_ITEMS.filter((it) => it.category === category).length;
  assert.equal(count('record'), 20);
  assert.equal(count('photo'), 20);
  assert.equal(count('trinket'), 32);
});

test('唱片带着封面、背景片和音频', () => {
  for (const item of BACKPACK_ITEMS.filter((it) => it.category === 'record')) {
    assert.match(item.cover, /^\/assets\/backpack\/records\/r\d+\.jpg$/);
    assert.match(item.image, /^\/assets\/backpack\/records\/r\d+\.webp$/);
    assert.match(item.media, /^\/assets\/backpack\/records\/r\d+\.mp3$/);
    assert.equal(item.video, '/assets/backpack/videos/miya-listening.mp4');
    assert.equal(item.poster, '/assets/backpack/videos/miya-listening.jpg');
  }
});

test('每一级开两张唱片、两张写真', () => {
  const at2 = backpackUnlocksAtLevel(2);
  assert.equal(at2.length, 4);
  assert.equal(at2.filter((k) => k.startsWith('record:')).length, 2);
  assert.equal(at2.filter((k) => k.startsWith('photo:')).length, 2);
  assert.deepEqual(backpackUnlocksAtLevel(1), []);
});

test('解锁不会重复发', () => {
  const first = grantBackpackUnlocks({ backpack: defaultBackpack() }, 3);
  assert.equal(Object.keys(first.unlocked).length, 8);
  const second = grantBackpackUnlocks({ backpack: { unlocked: first.unlocked } }, 3);
  assert.equal(second.granted.length, 0);
  assert.equal(Object.keys(second.unlocked).length, 8);
});

test('存档里不认识的键一律丢掉', () => {
  const s = sanitizeBackpack({
    unlocked: { 'record:r01': 2, 'record:nope': 2, '': 3 },
    order: ['photo:p01', 'record:r01', 'bogus', 'photo:p01'],
  });
  assert.deepEqual(Object.keys(s.unlocked), ['record:r01']);
  assert.deepEqual(s.order, ['photo:p01', 'record:r01']);
});

test('整理按分类分组，同类按得到的时间', () => {
  const items = [
    { category: 'trinket', id: 't2' },
    { category: 'record', id: 'r2' },
    { category: 'trinket', id: 't1' },
    { category: 'record', id: 'r1' },
  ];
  const foundAt = new Map([
    [backpackKey('trinket', 't1'), 10],
    [backpackKey('trinket', 't2'), 20],
    [backpackKey('record', 'r1'), 30],
    [backpackKey('record', 'r2'), 40],
  ]);
  assert.deepEqual(sortBackpackKeys(items, foundAt), [
    'record:r1',
    'record:r2',
    'trinket:t1',
    'trinket:t2',
  ]);
});
