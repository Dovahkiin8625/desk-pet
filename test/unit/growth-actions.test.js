import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { menuTemplate } from '../../src/main/menuTemplate.js';
import { filterClipsByUnlock } from '../../src/shared/growth.js';
import { BUILTIN_MIYA_CLIP_ID_LIST } from '../../src/shared/growthClipIds.js';

const ROOT = join(import.meta.dirname, '..', '..');

function baseActions(overrides = {}) {
  return {
    toggleVisible() {},
    openSettings() {},
    quit() {},
    toggleClickThrough() {},
    isClickThrough: () => false,
    isDocked: () => false,
    ...overrides,
  };
}

function motionItem(items) {
  return items.find((i) => i.label === '动作');
}

test('动作解锁：菜单里只出现已解锁的动作', () => {
  const items = menuTemplate(
    baseActions({
      listMotions: () => [
        { group: 'idle-1', motions: [{ index: 0, label: '呼吸' }] },
        { group: 'idle-tilt', motions: [{ index: 0, label: '歪头' }] },
        { group: 'dance-1', motions: [{ index: 0, label: '跳舞' }] },
      ],
      isActionUnlocked: (id) => id !== 'dance-1',
      playMotion() {},
    }),
  );
  const motion = motionItem(items);
  assert.deepEqual(
    motion.submenu.map((i) => i.label),
    ['呼吸', '歪头'],
  );
});

test('动作解锁：宿主没提供判断时全部动作都可用', () => {
  const items = menuTemplate(
    baseActions({
      listMotions: () => [{ group: 'dance-1', motions: [{ index: 0, label: '跳舞' }] }],
      playMotion() {},
    }),
  );
  assert.deepEqual(
    motionItem(items).submenu.map((i) => i.label),
    ['跳舞'],
  );
});

test('菜单：成长系统开着时有「Miya 的小日子」项，关掉时没有', () => {
  const on = menuTemplate(baseActions({ isGrowthEnabled: () => true, openGrowth() {} }));
  assert.ok(on.some((i) => i.label === 'Miya 的小日子'), '开着时应有「Miya 的小日子」');

  const off = menuTemplate(baseActions({ isGrowthEnabled: () => false, openGrowth() {} }));
  assert.ok(!off.some((i) => i.label === 'Miya 的小日子'), '关掉时不应有该项');
});

test('菜单：「Miya 的小日子」在人设名改了之后跟着改', () => {
  const items = menuTemplate(
    baseActions({ isGrowthEnabled: () => true, personaName: () => '小樱', openGrowth() {} }),
  );
  assert.ok(items.some((i) => i.label === '小樱 的小日子'));
});

test('动作解锁：内置 Miya 的片段清单与 avatar.json 一致', async () => {
  const manifest = JSON.parse(await readFile(join(ROOT, 'assets/models/miya/avatar.json'), 'utf8'));
  const ids = manifest.clips.map((c) => c.id);
  assert.deepEqual(BUILTIN_MIYA_CLIP_ID_LIST, ids);
});

test('动作解锁：过滤片段时，未解锁的不进表', () => {
  const clips = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const out = filterClipsByUnlock(clips, (id) => id !== 'b');
  assert.deepEqual(out.map((c) => c.id), ['a', 'c']);
});
