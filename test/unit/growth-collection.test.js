import assert from 'node:assert/strict';
import test from 'node:test';

test('收藏：只留已解锁的动作', async () => {
  const { unlockedMotionList } = await import('../../src/main/growth.js');
  const motions = [
    { group: 'idle', dirs: [{ order: 1, name: '平静' }], motions: [{ index: 0, label: '呼吸' }] },
    { group: 'heart', dirs: [{ order: 3, name: '亲昵' }], motions: [{ index: 1, label: '心动' }] },
  ];
  const out = unlockedMotionList(motions, (g) => g === 'idle');
  assert.equal(out.length, 1);
  assert.equal(out[0].group, 'idle');
  assert.equal(out[0].label, '呼吸');
  assert.deepEqual(out[0].dirs, [{ order: 1, name: '平静' }]);
});

test('收藏：动作缺 index 的丢掉', async () => {
  const { unlockedMotionList } = await import('../../src/main/growth.js');
  assert.deepEqual(unlockedMotionList([{ group: 'a', motions: [{ label: 'x' }] }], () => true), []);
});

test('收藏：没给过滤函数时全放行', async () => {
  const { unlockedMotionList } = await import('../../src/main/growth.js');
  const out = unlockedMotionList([{ group: 'a', motions: [{ index: 0 }] }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].label, 'a');
});

test('收藏：主题带上解锁状态', async () => {
  const { themeList } = await import('../../src/main/growth.js');
  const out = themeList(
    [
      { id: 'warm', label: '暖阳' },
      { id: 'cool', label: '青岚' },
    ],
    (id) => id === 'warm',
  );
  assert.equal(out.length, 2);
  assert.equal(out[0].unlocked, true);
  assert.equal(out[1].unlocked, false);
  assert.equal(out[1].label, '青岚');
});

const MOTIONS = [
  { group: 'idle', dirs: [{ order: 1, name: '平静' }], motions: [{ index: 0, label: '呼吸' }] },
  { group: 'heart', dirs: [{ order: 3, name: '亲昵' }], motions: [{ index: 1, label: '心动' }] },
];

test('播放门禁：清单里的动作放行', async () => {
  const { canPlayMotion } = await import('../../src/main/growth.js');
  assert.equal(canPlayMotion(MOTIONS, 'idle', 0, () => true), true);
});

test('播放门禁：没解锁的不放行', async () => {
  const { canPlayMotion } = await import('../../src/main/growth.js');
  assert.equal(canPlayMotion(MOTIONS, 'heart', 1, (g) => g !== 'heart'), false);
});

test('播放门禁：清单里没有的组与越界的序号都不放行', async () => {
  const { canPlayMotion } = await import('../../src/main/growth.js');
  assert.equal(canPlayMotion(MOTIONS, 'evil', 0, () => true), false);
  assert.equal(canPlayMotion(MOTIONS, 'idle', 99, () => true), false);
  assert.equal(canPlayMotion(MOTIONS, 'idle', 'x', () => true), false);
  assert.equal(canPlayMotion(MOTIONS, '', 0, () => true), false);
});
