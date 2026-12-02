import assert from 'node:assert/strict';
import test from 'node:test';

test('徽章提示词：与成就目录一一对应', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_PROMPTS } = await import('../../scripts/assets/badges/badge-prompts.mjs');
  assert.deepEqual(
    Object.keys(BADGE_PROMPTS).sort(),
    ACHIEVEMENTS.map((a) => a.id).sort(),
  );
});

test('徽章提示词：不为空、不含 emoji、不含换行', async () => {
  const { BADGE_PROMPTS } = await import('../../scripts/assets/badges/badge-prompts.mjs');
  for (const [id, s] of Object.entries(BADGE_PROMPTS)) {
    assert.ok(typeof s === 'string' && s.length > 3, `${id} 的主体词太短`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s), `${id} 里有 emoji`);
    assert.ok(!s.includes('\n'), `${id} 里有换行`);
  }
});
