import test from 'node:test';
import assert from 'node:assert/strict';

import { LEVEL_TIERS, levelIconName, levelTier } from '../../src/shared/growth.js';
import { ICONS } from '../../src/shared/icons.js';

test('档位表是七档且按门槛升序', () => {
  assert.equal(LEVEL_TIERS.length, 7);
  assert.deepEqual(
    LEVEL_TIERS.map((t) => t.min),
    [1, 6, 11, 16, 21, 26, 31]
  );
});

test('等级落在哪一档', () => {
  assert.equal(levelTier(1).icon, 'level-seed');
  assert.equal(levelTier(5).icon, 'level-seed');
  assert.equal(levelTier(6).icon, 'level-sprout');
  assert.equal(levelTier(10).icon, 'level-sprout');
  assert.equal(levelTier(11).icon, 'level-leaves');
  assert.equal(levelTier(15).icon, 'level-leaves');
  assert.equal(levelTier(16).icon, 'level-bud');
  assert.equal(levelTier(20).icon, 'level-bud');
  assert.equal(levelTier(21).icon, 'level-bloom');
  assert.equal(levelTier(25).icon, 'level-bloom');
  assert.equal(levelTier(26).icon, 'level-fruit');
  assert.equal(levelTier(30).icon, 'level-fruit');
  assert.equal(levelTier(31).icon, 'level-tree');
  assert.equal(levelTier(99).icon, 'level-tree');
});

test('非法等级退回第一档，不崩', () => {
  for (const bad of [0, -5, NaN, undefined, null, 'abc', {}]) {
    assert.equal(levelTier(bad).icon, 'level-seed');
  }
});

test('档位图标名与档位一致', () => {
  assert.equal(levelIconName(12), 'level-leaves');
  assert.equal(levelIconName(31), 'level-tree');
});

test('七个档位图标都在图标集里，且是线条 SVG 标记', () => {
  for (const t of LEVEL_TIERS) {
    const markup = ICONS[t.icon];
    assert.ok(markup, `缺少图标 ${t.icon}`);
    assert.ok(!markup.includes('<svg'), '图标标记里不该带 <svg> 外壳');
  }
});
