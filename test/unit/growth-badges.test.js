import assert from 'node:assert/strict';
import test from 'node:test';
import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

test('徽章：每一枚成就都有图片路径', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_IMG } = await import('../../src/renderer/growth/badges.js');
  assert.equal(Object.keys(BADGE_IMG).length, ACHIEVEMENTS.length);
  for (const [id, src] of Object.entries(BADGE_IMG)) {
    assert.equal(src, `/assets/badges/${id}.png`);
  }
});

test('徽章：每一枚成就都有档位', async () => {
  const { ACHIEVEMENTS, BADGE_TIERS } = await import('../../src/shared/growth.js');
  const keys = BADGE_TIERS.map((t) => t.key);
  for (const a of ACHIEVEMENTS) {
    assert.ok(keys.includes(a.tier), `${a.id} 的档位「${a.tier}」不在已知的档位里`);
  }
});

test('徽章：与成就目录一一对应', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_IMG } = await import('../../src/renderer/growth/badges.js');
  assert.deepEqual(Object.keys(BADGE_IMG).sort(), ACHIEVEMENTS.map((a) => a.id).sort());
});

test('徽章：分组正好五组，顺序固定', async () => {
  const { BADGE_GROUPS } = await import('../../src/renderer/growth/badges.js');
  assert.deepEqual(BADGE_GROUPS, ['陪伴', '打卡', '答题', '等级', '收集']);
});

test('徽章：成就的分组都在已知的分组里', async () => {
  const { ACHIEVEMENTS } = await import('../../src/shared/growth.js');
  const { BADGE_GROUPS } = await import('../../src/renderer/growth/badges.js');
  for (const a of ACHIEVEMENTS) {
    assert.ok(BADGE_GROUPS.includes(a.group), `${a.id} 的分组「${a.group}」不在已知的分组里`);
  }
});

test('徽章：素材文件都在仓库里', async () => {
  const { BADGE_IMG } = await import('../../src/renderer/growth/badges.js');
  for (const [id, src] of Object.entries(BADGE_IMG)) {
    const file = fileURLToPath(new URL(`../../${src.slice(1)}`, import.meta.url));
    await access(file).then(
      () => {},
      () => assert.fail(`素材缺失：${file}`),
    );
  }
});

test('徽章：头图那条带的名单按点的先后排', async () => {
  const { normalizeBadgePicks } = await import('../../src/shared/growth.js');
  const all = () => true;
  assert.deepEqual(normalizeBadgePicks(['day365', 'meet', 'hour1'], all), [
    'day365',
    'meet',
    'hour1',
  ]);
});

test('徽章：头图那条带的名单去重，丢掉不存在的', async () => {
  const { normalizeBadgePicks } = await import('../../src/shared/growth.js');
  const all = () => true;
  assert.deepEqual(normalizeBadgePicks(['meet', 'meet', '没这枚', '', 'hour1'], all), [
    'meet',
    'hour1',
  ]);
});

test('徽章：没解锁的不进头图那条带', async () => {
  const { normalizeBadgePicks } = await import('../../src/shared/growth.js');
  const unlocked = (id) => id === 'meet';
  assert.deepEqual(normalizeBadgePicks(['meet', 'hour1'], unlocked), ['meet']);
});

test('徽章：头图那条带最多十个，超了留最后挑的', async () => {
  const { ACHIEVEMENTS, normalizeBadgePicks, BADGE_PICK_LIMIT } = await import(
    '../../src/shared/growth.js'
  );
  assert.equal(BADGE_PICK_LIMIT, 10);
  const ids = ACHIEVEMENTS.slice(0, BADGE_PICK_LIMIT + 2).map((a) => a.id);
  const out = normalizeBadgePicks(ids, () => true);
  assert.equal(out.length, BADGE_PICK_LIMIT);
  assert.deepEqual(out, ids.slice(-BADGE_PICK_LIMIT));
});
