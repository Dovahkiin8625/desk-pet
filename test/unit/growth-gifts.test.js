import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { appendGift, giftLine, pickGiftClip, sanitizeGiftList } from '../../src/shared/gifts.js';
import { createGrowth } from '../../src/main/growth.js';
import { cumulativeExp, defaultGrowthState, sanitizeGrowthState } from '../../src/shared/growth.js';

const ROOT = join(import.meta.dirname, '..', '..');

const CLIPS = [{ id: 'dance-1', label: '跳舞', category: '舞蹈与律动', semantic: 'dance' }];

/** 十五个同一类的动作：解锁等级依次是 2、2、2、3、3、3…最后三个是 6 级。 */
const CLIPS6 = Array.from({ length: 15 }, (_, i) => ({
  id: `dance-${i + 1}`,
  label: `跳舞 ${i + 1}`,
  category: '舞蹈与律动',
  semantic: 'dance',
}));

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'growth-gift-'));
}

test('礼物：同一个东西只送一次', () => {
  const s0 = defaultGrowthState(0);
  const a = appendGift(s0, { id: 'action:dance-1', label: '跳舞', kind: 'action' });
  assert.equal(a.ok, true);
  const b = appendGift(a.state, { id: 'action:dance-1', label: '跳舞', kind: 'action' });
  assert.equal(b.ok, false);
  assert.equal(b.state.gifts.received.length, 1);
});

test('礼物：读盘时把坏数据丢掉', () => {
  const list = sanitizeGiftList([
    { id: 'action:dance-1', label: '跳舞', kind: 'action', at: 5 },
    { id: '', label: '没 id' },
    { id: 'x', label: '' },
    null,
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'action:dance-1');
});

test('礼物：轮着挑片段', () => {
  const clips = [{ id: 'a' }, { id: 'b' }];
  assert.equal(pickGiftClip(clips, 0).id, 'a');
  assert.equal(pickGiftClip(clips, 1).id, 'b');
  assert.equal(pickGiftClip(clips, 2).id, 'a');
  assert.equal(pickGiftClip([], 0), null);
});

test('送礼的那句话：把东西的名字填进去', () => {
  assert.equal(giftLine({ line: '给你的，收好。' }, '跳舞'), '送你「跳舞」！给你的，收好。');
  assert.equal(giftLine(null, '跳舞'), '送你「跳舞」！');
});

test('状态里没有 gifts 字段的旧存档：读出来是空的', () => {
  const s = sanitizeGrowthState({ exp: 0, level: 1 }, 0);
  assert.deepEqual(s.gifts.received, []);
  assert.equal(s.gifts.sinceLevel, 1);
});

test('解锁动作时：Miya 把它当礼物送出去', async () => {
  const dir = await tempDir();
  const sent = [];
  const g = createGrowth({
    userDataDir: dir,
    rootDir: ROOT,
    now: () => 1000,
    getClips: () => CLIPS,
    onGift: (gifts) => sent.push(...gifts),
  });
  await g.init();
  await g.addExp(100);

  const received = g.state().gifts.received;
  assert.equal(received.length, 1);
  assert.equal(received[0].id, 'action:dance-1');
  assert.equal(received[0].label, '跳舞');
  assert.equal(received[0].clipId, 'offer');
  assert.equal(sent.length, 1);

  const view = g.view();
  assert.equal(view.gifts.received.length, 1);
  assert.equal(view.gifts.received[0].url, '/assets/gifts/offer.mp4');
  assert.match(view.gifts.received[0].line, /跳舞/);
});

test('旧存档：之前解锁的不补送，之后解锁的才送', async () => {
  const dir = await tempDir();
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, 'growth.json'),
    JSON.stringify({ version: 1, exp: cumulativeExp(5), level: 5, createdAt: 0, lastSettleAt: 0 }),
    'utf8',
  );
  const g = createGrowth({
    userDataDir: dir,
    rootDir: ROOT,
    now: () => 1000,
    getClips: () => CLIPS6,
  });
  await g.init();
  assert.equal(g.state().gifts.sinceLevel, 5);
  assert.equal(g.state().gifts.received.length, 0);

  await g.addExp(cumulativeExp(6) - cumulativeExp(5));
  const received = g.state().gifts.received;
  assert.ok(received.some((x) => x.id === 'action:dance-15'), '新解锁的动作要送');
  // 1 级就有的东西不补送。
  assert.ok(!received.some((x) => x.id === 'avatar:cat-nap'), '早先解锁的不补送');
});
