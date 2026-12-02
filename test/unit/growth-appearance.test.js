import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPEARANCE_AVATARS,
  APPEARANCE_FRAMES,
  appearanceList,
  defaultGrowthState,
  isAppearanceUnlocked,
} from '../../src/shared/growth.js';
import { collectibleKey } from '../../src/shared/unlocks.js';

test('外观表：头像 40 张、头像框 38 张', () => {
  assert.equal(APPEARANCE_AVATARS.length, 40);
  assert.equal(APPEARANCE_FRAMES.length, 38);
});

test('外观表：id 不重复，都有图片路径', () => {
  for (const list of [APPEARANCE_AVATARS, APPEARANCE_FRAMES]) {
    const ids = new Set();
    for (const item of list) {
      assert.ok(!ids.has(item.id), `id 重复：${item.id}`);
      ids.add(item.id);
      assert.ok(item.image.startsWith('/assets/'), `${item.id} 的图片路径不对`);
    }
  }
});

test('外观解锁：解锁了才算解锁', () => {
  const state = defaultGrowthState(0);
  const avatar = APPEARANCE_AVATARS[0];
  const frame = APPEARANCE_FRAMES[0];
  assert.equal(isAppearanceUnlocked(state, 'avatar', avatar), false);
  assert.equal(isAppearanceUnlocked(state, 'frame', frame), false);

  const up = {
    ...state,
    unlocked: {
      [collectibleKey('avatar', avatar.id)]: 3,
      [collectibleKey('frame', frame.id)]: 4,
    },
  };
  assert.equal(isAppearanceUnlocked(up, 'avatar', avatar), true);
  assert.equal(isAppearanceUnlocked(up, 'frame', frame), true);
  // 头像解锁了不代表头像框解锁了。
  assert.equal(isAppearanceUnlocked(up, 'frame', APPEARANCE_FRAMES[1]), false);
});

test('外观清单：按种类取对应的表', () => {
  assert.deepEqual(appearanceList('avatar'), APPEARANCE_AVATARS);
  assert.deepEqual(appearanceList('frame'), APPEARANCE_FRAMES);
  assert.deepEqual(appearanceList('nope'), []);
});
