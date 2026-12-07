import test from 'node:test';
import assert from 'node:assert/strict';

import { createJobs } from '../../assets-tools/lib/jobs.mjs';

/** 等到队列里没有正在跑的任务为止。 */
async function settle(jobs) {
  for (let i = 0; i < 50; i++) {
    const list = jobs.list();
    if (!list.some((j) => j.status === 'running' || j.status === 'queued')) return;
    await new Promise((r) => setTimeout(r, 10));
  }
}

test('任务：一个一个跑，跑完一条才跑下一条', async () => {
  const events = [];
  const jobs = createJobs((e) => events.push(e));
  const order = [];
  jobs.add([
    { label: '甲', fn: async () => { order.push('甲'); } },
    { label: '乙', fn: async () => { order.push('乙'); } },
  ]);
  await settle(jobs);
  assert.deepEqual(order, ['甲', '乙']);
  assert.deepEqual(jobs.list().map((j) => j.status), ['done', 'done']);
});

test('任务：抛错的那条记成失败，后面的照跑', async () => {
  const jobs = createJobs(() => {});
  let reached = false;
  jobs.add([
    { label: '坏的', fn: async () => { throw new Error('炸了'); } },
    { label: '好的', fn: async () => { reached = true; } },
  ]);
  await settle(jobs);
  const list = jobs.list();
  assert.equal(list[0].status, 'failed');
  assert.equal(list[0].error, '炸了');
  assert.equal(list[1].status, 'done');
  assert.equal(reached, true);
});

test('任务：取消排队的，它不会再跑', async () => {
  const jobs = createJobs(() => {});
  let secondRan = false;
  jobs.add([
    { label: '甲', fn: async () => { await new Promise((r) => setTimeout(r, 40)); } },
    { label: '乙', fn: async () => { secondRan = true; } },
  ]);
  const ids = jobs.list().map((j) => j.id);
  assert.equal(jobs.cancel(ids[1]), true);
  await settle(jobs);
  assert.equal(secondRan, false);
  assert.equal(jobs.list()[1].status, 'cancelled');
});

test('任务：取消跑着的，中断信号会到，prompt_id 也会交出去取消', async () => {
  const cancelled = [];
  const jobs = createJobs(() => {}, { cancelPrompt: (id) => cancelled.push(id) });
  let aborted = false;
  jobs.add([
    {
      label: '慢的',
      fn: async ({ signal, onPromptId }) => {
        onPromptId('prompt-1');
        await new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('已取消'));
          });
        });
      },
    },
  ]);
  await new Promise((r) => setTimeout(r, 20));
  const id = jobs.list()[0].id;
  assert.equal(jobs.cancel(id), true);
  await settle(jobs);
  assert.equal(aborted, true);
  assert.deepEqual(cancelled, ['prompt-1']);
  assert.equal(jobs.list()[0].status, 'cancelled');
});

test('任务：完事的清掉，跑着的留着', async () => {
  const jobs = createJobs(() => {});
  jobs.add([{ label: '甲', fn: async () => {} }]);
  await settle(jobs);
  jobs.add([
    {
      label: '乙',
      fn: async ({ signal }) => {
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('已取消'))));
      },
    },
  ]);
  await new Promise((r) => setTimeout(r, 20));
  jobs.clear();
  const list = jobs.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].label, '乙');
});

test('任务：发出去的东西是纯数据，发 IPC 才发得过去', async () => {
  const events = [];
  const jobs = createJobs((e) => events.push(e));
  jobs.add([{ label: '甲', fn: async () => ({ file: 'http://x/a.png' }) }]);
  await settle(jobs);
  // 事件里混进函数或者 AbortController，整个消息就发不到渲染层。
  for (const event of events) {
    assert.doesNotThrow(() => structuredClone(event), `这条发不过去：${event.kind}`);
  }
  assert.deepEqual(events.map((e) => e.kind), ['queued', 'running', 'done']);
  assert.equal(events[2].job.result.file, 'http://x/a.png');
});

test('任务：kind 与 target 一起发出去，双击才跳得回去', async () => {
  const events = [];
  const jobs = createJobs((e) => events.push(e));
  jobs.add([
    { label: '甲', kind: 'candidate', target: { view: 'candidates', id: 'c1' }, fn: async () => {} },
  ]);
  await settle(jobs);
  const last = events[events.length - 1];
  assert.equal(last.job.kind, 'candidate');
  assert.deepEqual(last.job.target, { view: 'candidates', id: 'c1' });
  assert.doesNotThrow(() => structuredClone(last));
});

test('任务：进度往外发，跑着的那条带着进度', async () => {
  const events = [];
  const jobs = createJobs((e) => events.push(e));
  jobs.add([
    {
      label: '甲',
      fn: async ({ onProgress }) => {
        onProgress({ label: 'KSampler', completed: 5, total: 25 });
        onProgress({ label: 'KSampler', completed: 25, total: 25 });
      },
    },
  ]);
  await settle(jobs);
  const progress = events.filter((e) => e.kind === 'progress');
  assert.equal(progress.length, 2);
  assert.equal(progress[0].job.status, 'running');
  assert.equal(progress[0].job.progress.label, 'KSampler');
  assert.equal(progress[0].job.progress.completed, 5);
  assert.equal(progress[0].job.progress.total, 25);
  assert.ok(progress[0].job.startedAt > 0);
});

test('任务：换了步骤就往外发一次，不等节流', async () => {
  const events = [];
  const jobs = createJobs((e) => events.push(e));
  jobs.add([
    {
      label: '甲',
      fn: async ({ onProgress }) => {
        onProgress({ label: 'Load VAE', completed: 0, total: 0 });
        onProgress({ label: 'KSampler', completed: 1, total: 25 });
      },
    },
  ]);
  await settle(jobs);
  const progress = events.filter((e) => e.kind === 'progress');
  assert.deepEqual(progress.map((e) => e.job.progress.label), ['Load VAE', 'KSampler']);
});

test('任务：全部取消，排队与跑着的都停下来', async () => {
  const jobs = createJobs(() => {});
  let secondRan = false;
  jobs.add([
    { label: '甲', fn: async ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('已取消')))) },
    { label: '乙', fn: async () => { secondRan = true; } },
  ]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(jobs.cancelAll(), 2);
  await settle(jobs);
  assert.equal(secondRan, false);
  assert.deepEqual(jobs.list().map((j) => j.status), ['cancelled', 'cancelled']);
});

