import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createDebugRecorder } from '../../src/main/debug/recorder.js';

/**
 * 调试事件记录器。
 *
 * LLM 调试要看的是**完整**的 request / response ——
 * 截断上限就是这套工具能不能用的分界线。
 */

async function makeRecorder() {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-debug-'));
  return createDebugRecorder({ userDataDir: dir, isEnabled: () => true });
}

test('深对象不被截断', async () => {
  const recorder = await makeRecorder();
  await recorder.record({ type: 'deep', data: { a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } } } });
  const { items } = await recorder.list({ limit: 10 });
  assert.equal(items.length, 1);
  assert.equal(items[0].data.a.b.c.d.e.f.g.h, 1);
});

test('大数组不被截断', async () => {
  const recorder = await makeRecorder();
  await recorder.record({ type: 'arr', list: Array.from({ length: 300 }, (_, i) => i) });
  const { items } = await recorder.list({ limit: 10 });
  assert.equal(items[0].list.length, 300);
});

test('大字符串不被截断', async () => {
  const recorder = await makeRecorder();
  await recorder.record({ type: 'str', text: 'x'.repeat(50000) });
  const { items } = await recorder.list({ limit: 10 });
  assert.equal(items[0].text.length, 50000);
});

test('事件条数封顶 2000', async () => {
  const recorder = await makeRecorder();
  for (let i = 0; i < 2100; i += 1) {
    await recorder.record({ type: 'tick', i });
  }
  const { items } = await recorder.list({ limit: 2000 });
  assert.equal(items.length, 2000);
});
