import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKPACK_CATEGORIES,
  BACKPACK_ITEMS,
  addToTrash,
  backpackKey,
  backpackUnlocksAtLevel,
  defaultBackpack,
  grantBackpackUnlocks,
  isTrashed,
  removeFromTrash,
  sanitizeBackpack,
  sortBackpackKeys,
} from '../../src/shared/backpack.js';

test('背包分九类', () => {
  assert.deepEqual(
    BACKPACK_CATEGORIES.map((c) => c.label),
    ['全部', '食材', '食物', '唱片', '照片', '小玩意', '笔记', '服装', '木屋装饰'],
  );
});

test('木屋装饰带上风格序号与解锁等级', () => {
  const decor = BACKPACK_ITEMS.filter((it) => it.category === 'decor');
  assert.equal(decor.length, 3);
  assert.deepEqual(decor.map((it) => it.styleIndex), [0, 1, 2]);
  assert.deepEqual(decor.map((it) => it.unlockLevel), [1, 5, 10]);
  for (const it of decor) assert.match(it.image, /^\/assets\/backpack\/decor\/.+\.svg$/);
});

test('背包里每一类都有东西', () => {
  const count = (category) => BACKPACK_ITEMS.filter((it) => it.category === category).length;
  assert.equal(count('record'), 26);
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

test('每一级解锁的时刻都记着（唱片与照片的得到日期靠它）', () => {
  const first = grantBackpackUnlocks({ backpack: defaultBackpack() }, 3, 1000);
  assert.equal(first.unlockLevels[2], 1000);
  assert.equal(first.unlockLevels[3], 1000);
  // 已经有记录的时刻不覆盖：重开应用再补算，日期还是那一天。
  const second = grantBackpackUnlocks(
    { backpack: { unlocked: first.unlocked, unlockLevels: first.unlockLevels } },
    3,
    9999
  );
  assert.equal(second.unlockLevels[2], 1000);
  assert.equal(second.unlockLevels[3], 1000);
});

test('存档里的解锁时刻要认，坏值丢掉', () => {
  const s = sanitizeBackpack({
    unlocked: { 'record:r01': 2 },
    unlockLevels: { 2: 1700000000000, 3: 0, x: 5, 4: 'soon' },
  });
  assert.deepEqual(s.unlockLevels, { 2: 1700000000000 });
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
    { category: 'dish', id: 'd1' },
    { category: 'trinket', id: 't1' },
    { category: 'record', id: 'r1' },
    { category: 'food', id: 'tomato' },
  ];
  const foundAt = new Map([
    [backpackKey('trinket', 't1'), 10],
    [backpackKey('trinket', 't2'), 20],
    [backpackKey('record', 'r1'), 30],
    [backpackKey('record', 'r2'), 40],
    [backpackKey('dish', 'd1'), 50],
    [backpackKey('food', 'tomato'), 60],
  ]);
  assert.deepEqual(sortBackpackKeys(items, foundAt), [
    'food:tomato',
    'dish:d1',
    'record:r1',
    'record:r2',
    'trinket:t1',
    'trinket:t2',
  ]);
});

test('新存档的垃圾桶是空的', () => {
  assert.deepEqual(defaultBackpack(), { unlocked: {}, unlockLevels: {}, order: [], trash: [] });
});

test('丢进垃圾桶与拿回来', () => {
  const bp = defaultBackpack();
  const trashed = addToTrash(bp, 'record:r01');
  assert.equal(isTrashed(trashed, 'record:r01'), true);
  assert.deepEqual(trashed.trash, ['record:r01']);
  assert.equal(isTrashed(addToTrash(trashed, 'record:r01'), 'record:r01'), true);
  assert.equal(addToTrash(trashed, 'record:r01').trash.length, 1);
  const back = removeFromTrash(trashed, 'record:r01');
  assert.deepEqual(back.trash, []);
  assert.equal(isTrashed(back, 'record:r01'), false);
});

test('垃圾桶里的东西能存过重启', () => {
  const s = sanitizeBackpack({
    unlocked: { 'record:r01': 2 },
    order: ['record:r01'],
    trash: ['record:r01', 'note:trip-1', 'photo:p-1', '乱写', 42],
  });
  assert.deepEqual(s.trash, ['record:r01', 'note:trip-1', 'photo:p-1']);
  assert.deepEqual(s.order, ['record:r01']);
});
