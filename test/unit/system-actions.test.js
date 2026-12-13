import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isSystemAction } from '../../src/shared/video.js';
import { unlockedActionIds } from '../../src/shared/growth.js';
import { createGrowth } from '../../src/main/growth.js';

const ROOT = join(import.meta.dirname, '..', '..');

test('系统内置动作：靠序号 0 的一级目录认', () => {
  assert.equal(isSystemAction({ id: 'gift', file: 'webm/0. 系统动作/1. 送礼/01_双手奉上.webm' }), true);
  assert.equal(isSystemAction({ id: 'gift', dirs: [{ order: 0, name: '系统动作' }] }), true);
  assert.equal(isSystemAction({ id: 'idle-1', file: 'webm/1. 平静/1. 待机与呼吸/01_呼吸起伏.webm' }), false);
  assert.equal(isSystemAction({ id: 'idle-1' }), false);
  assert.equal(isSystemAction(null), false);
});

test('系统内置动作一直能播', () => {
  const clips = [
    { id: 'idle-1', label: '待机', dirs: [{ order: 1, name: '平静' }], semantic: 'idle' },
    { id: 'dance-bounce', label: '跳舞', dirs: [{ order: 2, name: '欢快' }] },
    { id: 'gift', label: '送礼', dirs: [{ order: 0, name: '系统动作' }] },
    { id: 'travel-look', label: '张望', dirs: [{ order: 0, name: '系统动作' }] },
  ];
  const ids = unlockedActionIds({ level: 1, unlocked: {} }, clips);
  assert.ok(ids.includes('gift'));
  assert.ok(ids.includes('travel-look'));
  assert.ok(!ids.includes('dance-bounce'));
});

test('系统内置动作不进解锁池', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'growth-system-'));
  const g = createGrowth({
    userDataDir: dir,
    rootDir: ROOT,
    now: () => 1000,
    getClips: () => [],
  });
  await g.init();
  await g.addExp(100000);
  const unlocked = g.state().unlocked || {};
  assert.equal(unlocked['action:gift'], undefined);
  assert.equal(unlocked['action:travel-look'], undefined);
  assert.ok(Object.keys(unlocked).length > 0, '别的东西照常解锁');
});
