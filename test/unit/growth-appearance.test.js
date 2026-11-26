import assert from 'node:assert/strict';
import test from 'node:test';
import avatars from '../../assets/avatars/manifest.json' with { type: 'json' };
import backgrounds from '../../assets/backgrounds/manifest.json' with { type: 'json' };
import frames from '../../assets/frames/manifest.json' with { type: 'json' };
import {
  APPEARANCE_AVATARS,
  APPEARANCE_BACKGROUNDS,
  APPEARANCE_FRAMES,
  appearanceList,
  defaultGrowthState,
  isAppearanceUnlocked,
} from '../../src/shared/growth.js';

test('外观表：头像 40 张、头像框 38 张、形象背景 35 张', () => {
  assert.equal(APPEARANCE_AVATARS.length, 40);
  assert.equal(APPEARANCE_FRAMES.length, 38);
  assert.equal(APPEARANCE_BACKGROUNDS.length, 35);
});

test('外观表：id 不重复，解锁等级是不倒退的正整数', () => {
  for (const list of [APPEARANCE_AVATARS, APPEARANCE_FRAMES, APPEARANCE_BACKGROUNDS]) {
    const ids = new Set();
    let prev = 0;
    for (const item of list) {
      assert.ok(!ids.has(item.id), `id 重复：${item.id}`);
      ids.add(item.id);
      assert.ok(Number.isInteger(item.level) && item.level >= 1, `${item.id} 的解锁等级不对`);
      assert.ok(item.level >= prev, `${item.id} 的解锁等级倒退了`);
      prev = item.level;
      assert.ok(item.image.startsWith('/assets/'), `${item.id} 的图片路径不对`);
    }
  }
});

test('外观解锁：等级由名次与步长算出来，清单里不写等级', () => {
  const pools = [
    [avatars, APPEARANCE_AVATARS],
    [frames, APPEARANCE_FRAMES],
    [backgrounds, APPEARANCE_BACKGROUNDS],
  ];
  for (const [manifest, list] of pools) {
    assert.ok(manifest.items.every((it) => it.level === undefined), '清单里不该有解锁等级');
    list.forEach((item, i) => {
      assert.equal(item.level, i * manifest.step + 1);
    });
    // 顺序是打乱的：跟清单里的顺序不一样。
    assert.notDeepEqual(
      list.map((item) => item.id),
      manifest.items.map((item) => item.id),
    );
  }
});

test('外观解锁：等级到了才解锁', () => {
  const state = { ...defaultGrowthState(0), level: 1 };
  assert.equal(isAppearanceUnlocked(state, APPEARANCE_AVATARS[0]), true);
  assert.equal(isAppearanceUnlocked(state, APPEARANCE_AVATARS[7]), false);
  const up = { ...state, level: 20 };
  assert.equal(isAppearanceUnlocked(up, APPEARANCE_AVATARS[7]), true);
  assert.equal(isAppearanceUnlocked(up, APPEARANCE_FRAMES[4]), true);
  assert.equal(isAppearanceUnlocked(up, APPEARANCE_BACKGROUNDS[4]), true);
});

test('外观解锁：等级非法时退回 Lv.1 那一档', () => {
  const state = { ...defaultGrowthState(0), level: 0 };
  const lv2 = APPEARANCE_AVATARS.find((item) => item.level === 2);
  assert.equal(isAppearanceUnlocked(state, APPEARANCE_AVATARS[0]), true);
  assert.equal(isAppearanceUnlocked(state, lv2), false);
});

test('外观清单：按种类取对应的表', () => {
  assert.deepEqual(appearanceList('avatar'), APPEARANCE_AVATARS);
  assert.deepEqual(appearanceList('frame'), APPEARANCE_FRAMES);
  assert.deepEqual(appearanceList('background'), APPEARANCE_BACKGROUNDS);
  assert.deepEqual(appearanceList('nope'), []);
});
