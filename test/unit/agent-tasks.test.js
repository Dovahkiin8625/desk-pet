import test from 'node:test';
import assert from 'node:assert/strict';

import { createAgentTasks } from '../../src/main/assistant/agent/tasks.js';
import { TASK_STATUS } from '../../src/shared/assistant.js';

/**
 * 任务中枢：把运行时、闸门、后端、记录、通知缝在一起。
 *
 * 这是 L3 唯一「什么都碰」的地方，所以它必须**不引 electron**——
 * 这样整条链路（提交 → 审批 → 执行 → 记录 → 通知）都能在普通 node 里跑一遍。
 */

/** 等一拍，让队列与 promise 走完。 */
const tick = () => new Promise((r) => setTimeout(r, 0));

/** 造一个假后端：把要干的活记下来，按需调闸门。 */
function fakeBackend(actions = []) {
  return {
    id: 'agent',
    chat: async (ctx) => {
      actions.push({ type: 'chat', messages: ctx.messages, gate: ctx.gate });
      if (ctx.gate) {
        const v = await ctx.gate.request({
          tool: { name: 'shell.exec', risk: 'exec' },
          args: { command: 'ls' },
          risk: 'exec',
        });
        actions.push({ type: 'gate', allowed: v.allowed });
        if (!v.allowed) {
          return { text: '用户不让我跑', emotion: 'neutral', mood: 0, memories: [] };
        }
      }
      return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
    },
  };
}

/** 造一个永远不结束的后端：用来把后面的任务挤到队列里。 */
function neverEndingBackend() {
  return {
    id: 'agent',
    chat: () => new Promise(() => {}),
  };
}

test('中枢：提交一个任务，结果回来了', async () => {
  const tasks = createAgentTasks({ backend: fakeBackend() });
  const t = tasks.submit({ prompt: '查天气', messages: [{ role: 'user', content: '查天气' }] });
  assert.equal(t.ok, true);
  const result = await t.done;
  assert.equal(result.text, '做完了');
});

test('中枢：审批被拒绝时，工具不执行，但任务继续', async () => {
  const actions = [];
  const tasks = createAgentTasks({
    backend: fakeBackend(actions),
    getPolicy: () => 'graded',
    ask: async () => 'deny',
  });
  const t = tasks.submit({ prompt: '跑个命令', messages: [{ role: 'user', content: '跑个命令' }] });
  const result = await t.done;
  const gate = actions.find((a) => a.type === 'gate');
  assert.equal(gate.allowed, false);
  assert.equal(result.text, '用户不让我跑', '拒绝要喂回模型，而不是让任务崩掉');
});

test('中枢：审批通过时，任务照常做完', async () => {
  const actions = [];
  const tasks = createAgentTasks({
    backend: fakeBackend(actions),
    getPolicy: () => 'graded',
    ask: async () => 'allow',
  });
  const t = tasks.submit({ prompt: '跑个命令', messages: [{ role: 'user', content: '跑个命令' }] });
  const result = await t.done;
  assert.equal(actions.find((a) => a.type === 'gate').allowed, true);
  assert.equal(result.text, '做完了');
});

test('中枢：任务状态变化写进记录', async () => {
  const records = [];
  const tasks = createAgentTasks({
    backend: fakeBackend(),
    appendRecord: (entry) => records.push(entry),
  });
  const t = tasks.submit({ prompt: '查天气', messages: [] });
  await t.done;
  const kinds = records.map((r) => r.kind);
  assert.ok(kinds.includes('task'), '要有任务状态记录');
  assert.equal(records[0].meta.status, TASK_STATUS.QUEUED);
});

test('中枢：审批留一笔记录', async () => {
  const records = [];
  const tasks = createAgentTasks({
    backend: fakeBackend(),
    getPolicy: () => 'graded',
    ask: async () => 'allow',
    appendRecord: (entry) => records.push(entry),
  });
  const t = tasks.submit({ prompt: '跑个命令', messages: [] });
  await t.done;
  const approval = records.find((r) => r.kind === 'approval' && r.meta.decision === 'allow');
  assert.ok(approval, '要有审批记录');
  assert.equal(approval.meta.decision, 'allow');
});

test('中枢：审批请求一发出就写一条「等你点头」的记录', async () => {
  // 规格 §15：记录里要有审批项，用户才知道任务还卡着。
  const records = [];
  const tasks = createAgentTasks({
    backend: fakeBackend(),
    getPolicy: () => 'graded',
    ask: async () => 'allow',
    appendRecord: (entry) => records.push(entry),
  });
  const t = tasks.submit({ prompt: '跑个命令', messages: [] });
  await t.done;
  const approvals = records.filter((r) => r.kind === 'approval');
  assert.ok(
    approvals.some((r) => r.meta.decision === 'pending'),
    '要有一条还在等的记录'
  );
  assert.ok(
    approvals.some((r) => r.meta.decision === 'allow'),
    '决议也要有一条'
  );
});

test('中枢：用户点「取消」时，任务真的停了', async () => {
  const tasks = createAgentTasks({
    backend: fakeBackend(),
    getPolicy: () => 'graded',
    ask: async () => 'cancel',
  });
  const t = tasks.submit({ prompt: '跑个命令', messages: [] });
  await assert.rejects(() => t.done, /取消/);
  assert.equal(tasks.list()[0].status, TASK_STATUS.CANCELLED);
});

test('中枢：后台任务做完了要通知用户', async () => {
  const notices = [];
  const tasks = createAgentTasks({
    backend: fakeBackend(),
    notify: (n) => notices.push(n),
  });
  const t = tasks.submit({ prompt: '查天气', messages: [] });
  await t.done;
  await tick();
  assert.equal(notices.length, 1);
  assert.match(notices[0].summary, /做完了/);
});

test('任务做完了：通知里带着任务号', async () => {
  // 页面要靠任务号把后台的结果归回发起它的那一块，
  // 所以完成通知里必须带着它（规格 §7.3）。
  const seen = [];
  const tasks = createAgentTasks({
    backend: { chat: async () => ({ text: '干完了' }) },
    getMessages: () => [],
    appendRecord: () => {},
    notify: (payload) => seen.push(payload),
    now: () => 1,
  });
  const res = await tasks.submit({ prompt: '查视频', title: '查视频', config: {} });
  await res.done;
  assert.equal(seen.length, 1);
  assert.equal(seen[0].taskId, res.taskId);
});

test('任务做砸了：也要通知用户', async () => {
  // **失败与成功一样要通知**：不然用户等半天，
  // 什么也没等到，还以为任务还在跑。
  const seen = [];
  const tasks = createAgentTasks({
    backend: {
      chat: async () => {
        throw new Error('后端炸了');
      },
    },
    getMessages: () => [],
    appendRecord: () => {},
    notify: (payload) => seen.push(payload),
  });
  const res = await tasks.submit({ prompt: '查视频', title: '查视频' });
  await assert.rejects(() => res.done, /后端炸了/);
  await tick();
  assert.equal(seen.length, 1, '失败也要发一条通知');
  assert.equal(seen[0].ok, false);
  assert.match(seen[0].reason, /后端炸了/);
});

test('任务做砸了：错误是后端抛的原样那个', async () => {
  // 后端抛的可能不是 Error（字符串、数字都有）。
  // 取消标记不能挂在原值上——严格模式下挂属性会抛 TypeError，
  // 把真实原因换成一句看不懂的报错。原错误要用 `cause` 保住。
  const seen = [];
  const tasks = createAgentTasks({
    backend: {
      chat: async () => {
        throw '后端炸了';
      },
    },
    getMessages: () => [],
    appendRecord: () => {},
    notify: (payload) => seen.push(payload),
  });
  const res = await tasks.submit({ prompt: '查视频', title: '查视频' });
  // **原样**：消息就是后端抛的那句，不多不少。
  await assert.rejects(
    () => res.done,
    (err) => {
      assert.equal(err.message, '后端炸了');
      assert.equal(err.cause, '后端炸了', '原错误要留在 cause 里');
      return true;
    }
  );
  await tick();
  assert.equal(seen.length, 1, '字符串错误也要通知');
  assert.equal(seen[0].ok, false);
  assert.equal(seen[0].reason, '后端炸了');
});

test('中枢：事件带着任务号转发出去', async () => {
  const events = [];
  const tasks = createAgentTasks({
    backend: fakeBackend(),
    onEvent: (e) => events.push(e),
  });
  const t = tasks.submit({ prompt: '查天气', messages: [] });
  await t.done;
  assert.ok(events.length > 0);
  assert.ok(
    events.every((e) => e.taskId === t.taskId),
    '每个事件都要带任务号'
  );
});

test('中枢：任务列表带上了步数与出错原因', async () => {
  // 界面要靠这两个字段画「跑到第几步了」「为什么没做成」。
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({
          type: 'step',
          index: 2,
          tool: 'fs.write',
          args: {},
          result: 'ok',
          error: '',
        });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '写个文件', messages: [] });
  await t.done;
  const row = tasks.list()[0];
  assert.equal(row.stepIndex, 2);
  assert.equal(row.lastStep, 'fs.write');
  assert.equal(row.error, '');
});

test('任务清单：给的是人话标签（lastStepLabel），工具名照旧留在 lastStep', async () => {
  // 提示词里不能有工具名——Miya 嘴里说的是「列目录」，不是「fs.list」。
  // 但看板是排查用的调试面板，lastStep 照旧留工具名。
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({
          type: 'step',
          index: 1,
          tool: 'fs.list',
          label: '列目录',
          args: {},
          result: 'ok',
          error: '',
        });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '列个目录', messages: [] });
  await t.done;
  const row = tasks.list()[0];
  assert.equal(row.lastStep, 'fs.list', '看板还要看得见工具名');
  assert.equal(row.lastStepLabel, '列目录');
});

test('最近一步失败时 lastStepLabel 是空串（不装作成功）', async () => {
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({
          type: 'step',
          index: 1,
          tool: 'fs.list',
          label: '列目录',
          args: {},
          result: '',
          error: '目录读不了',
        });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '列个目录', messages: [] });
  await t.done;
  const row = tasks.list()[0];
  assert.match(row.lastStep, /出错/);
  assert.equal(row.lastStepLabel, '', '没做成的事不能说成做成了');
});

test('中枢：看板视图带上了步骤时间线', async () => {
  // 详情页那条竖线要的：每一步说了什么工具、动了什么参数、结果是什么。
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({
          type: 'step',
          index: 1,
          tool: 'fs.read',
          args: { path: 'a.md' },
          result: '读到了 3 行',
          error: '',
        });
        ctx.onEvent?.({
          type: 'step',
          index: 2,
          tool: 'fs.write',
          args: { path: 'b.md' },
          result: '',
          error: '写不了',
        });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '写个文件', messages: [] });
  await t.done;
  const row = tasks.board()[0];
  assert.equal(row.taskId, t.taskId);
  assert.equal(row.createdAt > 0, true, '详情页要说得清它是什么时候来的');
  assert.equal(row.steps.length, 2);
  assert.equal(row.steps[0].tool, 'fs.read');
  assert.equal(row.steps[0].args.path, 'a.md');
  assert.equal(row.steps[0].result, '读到了 3 行');
  assert.equal(row.steps[1].error, '写不了');
  assert.equal(row.result, '做完了', '详情页要看到整句话');
});

test('中枢：给模型看的那份列表不带步骤', async () => {
  // 模型要的是「到哪一步了」——整条时间线只会撑爆它的上下文。
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({ type: 'step', index: 1, tool: 'fs.read', args: {}, result: 'ok' });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '读个文件', messages: [] });
  await t.done;
  const row = tasks.list()[0];
  assert.equal(row.steps, undefined, '简报里不该有步骤');
  assert.equal(row.createdAt, undefined, '简报里不该有那些界面才要的字段');
  assert.equal(row.stepIndex, 1);
});

test('中枢：归档之后那个任务的步骤清单也不留了', async () => {
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({ type: 'step', index: 1, tool: 'fs.read', args: {}, result: 'ok' });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '读个文件', messages: [] });
  await t.done;
  assert.equal(tasks.board().length, 1);
  assert.equal(tasks.archive(t.taskId).ok, true);
  assert.equal(tasks.board().length, 0, '归档了就不再出现在看板上');
});

test('中枢：任务失败时，列表里说得清为什么', async () => {
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async () => {
        throw new Error('后端炸了');
      },
    },
  });
  const t = tasks.submit({ prompt: '查视频', messages: [] });
  await assert.rejects(() => t.done, /后端炸了/);
  assert.equal(tasks.list()[0].error, '后端炸了');
});

test('中枢：取消一个任务', async () => {
  const tasks = createAgentTasks({ backend: fakeBackend() });
  const t = tasks.submit({ prompt: '查天气', messages: [] });
  assert.equal(tasks.cancel(t.taskId).ok, true);
});

test('中枢：第二个任务知道自己排第 2 位', async () => {
  // 规格 §7.2：排队时要告诉用户「排第 N 位」。
  // 所以中枢得把位置算出来——不然界面上只能说「排队中」。
  // 只跑一个任务，第二个才排得上队（默认并发是 2）。
  const tasks = createAgentTasks({ backend: neverEndingBackend(), getMaxConcurrent: () => 1 });
  const first = tasks.submit({ prompt: '甲', messages: [] });
  const second = tasks.submit({ prompt: '乙', messages: [] });
  assert.equal(first.queued, false, '第一个任务直接开跑');
  assert.equal(second.queued, true, '第二个任务要排队');
  assert.equal(second.position, 2, '第二个任务排第 2 位');
});

test('中枢：排队的任务不算「已排队」，跑着的才算', async () => {
  const tasks = createAgentTasks({ backend: neverEndingBackend() });
  const first = tasks.submit({ prompt: '甲', messages: [] });
  assert.equal(first.queued, false);
  assert.equal(first.position, 1, '第一个任务就是第 1 位');
});

test('任务做完了：通知里带着情绪与记忆（Miya 自己要接住）', async () => {
  // 后台任务学到的东西，Miya 自己得知道：
  // 情绪决定表情，记忆进长期记忆。
  const notices = [];
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async () => ({
        text: '找到了，F 盘里有 3 个视频',
        emotion: 'happy',
        mood: 2,
        memories: [{ text: '他的视频都放在 F 盘', kind: 'fact' }],
      }),
    },
    notify: (n) => notices.push(n),
  });
  const t = tasks.submit({ prompt: '找视频', messages: [] });
  await t.done;
  await tick();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].emotion, 'happy');
  assert.equal(notices[0].mood, 2);
  assert.deepEqual(notices[0].memories, [{ text: '他的视频都放在 F 盘', kind: 'fact' }]);
});

test('任务没做成：通知里没有情绪也没有记忆', async () => {
  const notices = [];
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async () => {
        throw new Error('盘读不出来');
      },
    },
    notify: (n) => notices.push(n),
  });
  const t = tasks.submit({ prompt: '找视频', messages: [] });
  await assert.rejects(() => t.done);
  await tick();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].ok, false);
  assert.equal(notices[0].emotion, '');
  assert.deepEqual(notices[0].memories, []);
});

test('任务没交卷：通知按失败报，不按成功报', async () => {
  // 模型一个有用的字都没吐（工具调了半天，最后什么也没说）。
  // 兜底句「我没能完成这件事」是说给用户听的话，**不是成果**——
  // 报成成功的话，用户看到的是一句自认失败的话配着「做完了」的口气。
  const notices = [];
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async () => ({
        text: '我没能完成这件事。',
        ok: false,
        reason: '模型没有给出答复',
      }),
    },
    notify: (n) => notices.push(n),
  });
  const t = tasks.submit({ prompt: '放首歌', messages: [] });
  await assert.rejects(() => t.done);
  await tick();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].ok, false, '没交卷就不是做成了');
  assert.equal(notices[0].reason, '模型没有给出答复');
  assert.equal(notices[0].summary, '', '失败没有结论');
});

test('cancelAll：未结束的任务全被停掉', async () => {
  // 一个 running、一个 queued、一个 done。
  const tasks = createAgentTasks({
    backend: { id: 'agent', chat: () => new Promise(() => {}) },
    getMaxConcurrent: () => 1,
  });
  tasks.submit({ prompt: '找视频', messages: [] });
  tasks.submit({ prompt: '查天气', messages: [] });
  await tick();
  const before = tasks.list();
  assert.equal(before.length, 2);
  assert.ok(before.some((t) => t.status === 'running'), '第一个该在跑');
  assert.ok(before.some((t) => t.status === 'queued'), '第二个该在排队');

  const res = tasks.cancelAll();
  assert.equal(res.stopped, 2);
  for (const t of tasks.list()) {
    assert.equal(t.status, 'cancelled', `${t.taskId} 该停掉`);
  }
});

test('cancelAll：已经结束的任务不动', async () => {
  const tasks = createAgentTasks({ backend: fakeBackend() });
  const t = tasks.submit({ prompt: '查天气', messages: [] });
  await t.done;
  await tick();
  assert.equal(tasks.list()[0].status, 'done');

  const res = tasks.cancelAll();
  assert.equal(res.stopped, 0);
  assert.equal(tasks.list()[0].status, 'done');
});

test('cancelAll：没有任务时返回 stopped: 0', () => {
  const tasks = createAgentTasks({ backend: fakeBackend() });
  assert.deepEqual(tasks.cancelAll(), { stopped: 0 });
});

test('中枢：快照里的步骤是预览，详情里才是全文', async () => {
  const long = 'x'.repeat(500);
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({ type: 'step', index: 1, tool: 'fs.read', args: {}, result: long, error: '' });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '读个文件', messages: [] });
  await t.done;
  const preview = tasks.board()[0].steps[0];
  assert.equal(preview.result.length < 200, true, '每秒推的快照不能带着全文');
  const full = tasks.detail(t.taskId).steps[0];
  assert.equal(full.result.length, 500, '详情里要看得到全文');
});

test('中枢：工具的原始输出被接住了', async () => {
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({
          type: 'step',
          index: 1,
          tool: 'shell.exec',
          args: { command: 'ls' },
          result: 'a.md',
          error: '',
          data: { stdout: 'a.md\nb.md', stderr: '' },
        });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '列个目录', messages: [] });
  await t.done;
  const step = tasks.detail(t.taskId).steps[0];
  assert.equal(step.stdout, 'a.md\nb.md');
  const preview = tasks.board()[0].steps[0];
  assert.equal(preview.hasOutput, true, '列表上要看得见这一步有原始输出');
  assert.equal(preview.stdout, undefined, '快照不带原始输出');
});

test('中枢：这一步用了多久', async () => {
  let clock = 1000;
  const tasks = createAgentTasks({
    now: () => (clock += 100),
    backend: {
      id: 'agent',
      chat: async (ctx) => {
        ctx.onEvent?.({ type: 'step', index: 1, tool: 'fs.read', args: {}, result: 'a', error: '' });
        ctx.onEvent?.({ type: 'step', index: 2, tool: 'fs.read', args: {}, result: 'b', error: '' });
        return { text: '做完了', emotion: 'happy', mood: 1, memories: [] };
      },
    },
  });
  const t = tasks.submit({ prompt: '读两个文件', messages: [] });
  await t.done;
  const steps = tasks.detail(t.taskId).steps;
  assert.equal(steps[0].durationMs, 0, '第一步前面没有别的步');
  assert.equal(steps[1].durationMs > 0, true, '第二步与上一步之间是有时间的');
});

test('中枢：计数里带着能同时跑几个', async () => {
  const tasks = createAgentTasks({ backend: fakeBackend(), getMaxConcurrent: () => 3 });
  assert.equal(tasks.counts().maxConcurrent, 3);
});

test('中枢：详情里说得清原始指令与它从哪儿来', async () => {
  const tasks = createAgentTasks({ backend: fakeBackend() });
  const withConvo = tasks.submit({ prompt: '查天气', messages: [{ role: 'user', content: '查天气' }] });
  await withConvo.done;
  const plain = tasks.submit({ prompt: '自己查' });
  await plain.done;
  assert.equal(tasks.detail(withConvo.taskId).prompt, '查天气');
  assert.equal(tasks.detail(withConvo.taskId).origin, 'chat', '前台把对话交过来了');
  assert.equal(tasks.detail(plain.taskId).origin, 'plugin', '插件自己派的只有一句 prompt');
});

test('中枢：后端说没做成，任务就是 failed（不能显示成「完成」）', async () => {
  const seen = [];
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async () => ({
        ok: false,
        text: '没能做完：步数用完了',
        reason: '步数用完了',
        emotion: '',
        mood: 0,
        memories: [],
      }),
    },
    notify: (payload) => seen.push(payload),
  });
  const t = tasks.submit({ prompt: '写一份日报' });
  await assert.rejects(() => t.done);
  const board = tasks.board();
  assert.equal(board[0].status, TASK_STATUS.FAILED, '没做成却显示成完成');
  assert.match(board[0].error, /步数用完了/);
  assert.equal(seen[0].ok, false, '通知也要说没做成');
});

test('中枢：没做成时，模型说到哪一步的那句话要留着', async () => {
  const tasks = createAgentTasks({
    backend: {
      id: 'agent',
      chat: async () => ({
        ok: false,
        text: '材料都整理好了，就差写文件这一步。',
        reason: '步数用完了',
        emotion: '',
        mood: 0,
        memories: [],
      }),
    },
    notify: () => {},
  });
  const t = tasks.submit({ prompt: '写一份日报' });
  await assert.rejects(() => t.done);
  assert.match(tasks.board()[0].result, /就差写文件/);
});
