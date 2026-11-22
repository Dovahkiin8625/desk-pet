import assert from 'node:assert/strict';
import test from 'node:test';

test('徽章：24 枚都有 SVG', async () => {
  const { BADGE_SVG } = await import('../../src/renderer/growth/badges.js');
  assert.equal(Object.keys(BADGE_SVG).length, 24);
  for (const [id, svg] of Object.entries(BADGE_SVG)) {
    assert.ok(svg.includes('<svg'), `${id} 不是 svg`);
    assert.ok(svg.includes('viewBox'), `${id} 没有 viewBox`);
  }
});

test('徽章：与成就目录一一对应', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_SVG } = await import('../../src/renderer/growth/badges.js');
  assert.deepEqual(Object.keys(BADGE_SVG).sort(), ACHIEVEMENTS.map((a) => a.id).sort());
});

test('徽章：不用 emoji、不用文字', async () => {
  const { BADGE_SVG } = await import('../../src/renderer/growth/badges.js');
  for (const [id, svg] of Object.entries(BADGE_SVG)) {
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(svg), `${id} 里有 emoji`);
    assert.ok(!/<text[\s>]/.test(svg), `${id} 里有文字`);
  }
});
