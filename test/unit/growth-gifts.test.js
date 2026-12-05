import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GIFT_CLIP_ID, giftLine } from '../../src/shared/gifts.js';
import { SYSTEM_ACTION_CATEGORY } from '../../src/shared/video.js';
import { createGrowth } from '../../src/main/growth.js';
import { unlockedActionIds } from '../../src/shared/growth.js';

const ROOT = join(import.meta.dirname, '..', '..');

const CLIPS = [{ id: 'dance-1', label: '跳舞', category: '舞蹈与律动', semantic: 'dance' }];

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'growth-gift-'));
}

test('送礼的那句话：把东西的名字填进去', () => {
  assert.equal(giftLine([{ kind: 'action', label: '跳舞' }]), '送你新动作「跳舞」！');
  assert.equal(giftLine([{ kind: 'theme', label: '夜航' }]), '送你新主题「夜航」！');
  assert.equal(giftLine([]), '');
  assert.equal(giftLine(null), '');
});

test('一次解锁多样东西：一次念完', () => {
  const line = giftLine([
    { kind: 'action', label: '跳舞' },
    { kind: 'theme', label: '夜航' },
    { kind: 'avatar', label: '猫' },
  ]);
  assert.equal(line, '送你新动作「跳舞」、新主题「夜航」、新头像「猫」！');
});

test('东西太多：只念前几样，其余算个数', () => {
  const line = giftLine(
    Array.from({ length: 5 }, (_, i) => ({ kind: 'action', label: `动作${i + 1}` })),
  );
  assert.match(line, /新动作「动作1」、新动作「动作2」、新动作「动作3」/);
  assert.match(line, /共 5 样/);
});

test('解锁东西时：Miya 把它当礼物送出去', async () => {
  const dir = await tempDir();
  const sent = [];
  const g = createGrowth({
    userDataDir: dir,
    rootDir: ROOT,
    now: () => 1000,
    getClips: () => CLIPS,
    onGift: (items) => sent.push(...items),
  });
  await g.init();
  await g.addExp(100);

  assert.ok(sent.length > 0, '升级后应该有东西被送出来');
  assert.ok(sent.every((x) => x.label && x.kind));
});

test('送礼片段不是解锁物：它一直能播', () => {
  const clips = [
    { id: 'idle-1', label: '待机', category: '待机与呼吸', semantic: 'idle' },
    { id: 'idle-2', label: '待机', category: '待机与呼吸', semantic: 'idle' },
    { id: 'idle-3', label: '待机', category: '待机与呼吸', semantic: 'idle' },
    { id: GIFT_CLIP_ID, label: '送礼', category: SYSTEM_ACTION_CATEGORY },
  ];
  const ids = unlockedActionIds({ level: 1, unlocked: {} }, clips);
  assert.ok(ids.includes(GIFT_CLIP_ID));
});
