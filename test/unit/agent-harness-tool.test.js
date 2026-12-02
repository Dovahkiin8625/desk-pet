import test from 'node:test';
import assert from 'node:assert/strict';

import { createBuiltinTools } from '../../src/main/assistant/agent/tools/builtin.js';
import { TOOL_RISK } from '../../src/shared/assistant.js';

/**
 * `harness.run` 工具（规格 §9）。
 *
 * 它跟别的内置工具不一样：**等到外部助手跑完才返回**。
 * 没跑完就没有结果——不许模型凭空编一个。
 */

function findTool(tools, name) {
  return tools.find((t) => t.name === name) || null;
}

/**
 * 假的外部助手。
 *
 * @param {object} [opts]
 * @param {string} [opts.text] 跑完的结论
 * @param {Error} [opts.error] 跑砸的原因
 */
function fakeHarness({ text = '改完了。', error = null, onRun = null } = {}) {
  return {
    run: async (opts) => {
      onRun?.(opts);
      return {
        ok: true,
        agent: opts.agent || 'claude',
        label: 'claude code',
        logPath: 'x.log',
        done: error ? Promise.reject(error) : Promise.resolve({ ok: true, code: 0, text }),
      };
    },
  };
}

test('工具表里有 harness.run，且是执行级', () => {
  const tools = createBuiltinTools({});
  const tool = findTool(tools, 'harness.run');
  assert.ok(tool, '工具表里没有 harness.run');
  assert.equal(tool.risk, TOOL_RISK.EXEC);
  assert.deepEqual(tool.parameters.required, ['prompt']);
});

test('工具等到外部助手跑完才返回，返回的是它的结论', async () => {
  const tools = createBuiltinTools({
    getWorkspace: () => '',
    harness: fakeHarness({ text: 'README 已经改短了。' }),
  });
  const tool = findTool(tools, 'harness.run');
  const out = await tool.run({ prompt: '把 README 改短一点' }, {});
  assert.equal(out.text, 'README 已经改短了。');
  assert.equal(out.data.agent, 'claude');
});

test('外部助手跑砸了要抛出去，错误回到模型那里', async () => {
  const tools = createBuiltinTools({
    harness: fakeHarness({ error: new Error('claude code 退出了（退出码 1）') }),
  });
  const tool = findTool(tools, 'harness.run');
  await assert.rejects(
    () => tool.run({ prompt: '干活' }, {}),
    /退出码 1/
  );
});

test('跑完了但没留下结论，要说清楚', async () => {
  const tools = createBuiltinTools({
    harness: fakeHarness({ text: '   ' }),
  });
  const tool = findTool(tools, 'harness.run');
  const out = await tool.run({ prompt: '干活' }, {});
  assert.match(out.text, /没留下结论/);
});

test('没有 prompt 就报错', async () => {
  const tools = createBuiltinTools({ harness: fakeHarness() });
  const tool = findTool(tools, 'harness.run');
  await assert.rejects(() => tool.run({ prompt: '   ' }, {}), /prompt/);
});

test('没接上外部助手时说不接上了', async () => {
  const tools = createBuiltinTools({});
  const tool = findTool(tools, 'harness.run');
  await assert.rejects(() => tool.run({ prompt: '干活' }, {}), /还没接上/);
});

test('审批档位翻译成 CLI 的权限模式', async () => {
  const seen = [];
  const tools = createBuiltinTools({
    harness: fakeHarness({ onRun: (opts) => seen.push(opts.permissionMode) }),
    getPolicy: () => 'auto',
  });
  const tool = findTool(tools, 'harness.run');
  await tool.run({ prompt: '干活' }, {});
  assert.deepEqual(seen, ['bypassPermissions']);
});

test('任务号与事件一起送过去', async () => {
  const events = [];
  let captured = null;
  const tools = createBuiltinTools({
    harness: fakeHarness({
      onRun: (opts) => {
        captured = opts;
        opts.onEvent({ kind: 'text', label: 'claude code 说了一句', result: '在干了' });
      },
    }),
  });
  const tool = findTool(tools, 'harness.run');
  await tool.run({ prompt: '干活' }, {
    taskId: 'task-7',
    onEvent: (e) => events.push(e),
  });
  assert.equal(captured.taskId, 'task-7');
  assert.equal(events.length, 1);
  assert.equal(events[0].tool, 'harness.run');
  assert.equal(events[0].label, 'claude code 说了一句');
  assert.equal(events[0].result, '在干了');
});

test('工作目录：相对路径按工作区解析，绝对路径原样用', async () => {
  const seen = [];
  const tools = createBuiltinTools({
    getWorkspace: () => 'C:\\work',
    harness: fakeHarness({ onRun: (opts) => seen.push(opts.cwd) }),
  });
  const tool = findTool(tools, 'harness.run');
  await tool.run({ prompt: '干活' }, {});
  await tool.run({ prompt: '干活', cwd: 'sub' }, {});
  await tool.run({ prompt: '干活', cwd: 'D:\\other' }, {});
  assert.equal(seen[0], 'C:\\work');
  assert.equal(seen[1], 'C:\\work\\sub');
  assert.equal(seen[2], 'D:\\other');
});

test('超时：模型给的优先，没给就用设置里的上限', async () => {
  const seen = [];
  const tools = createBuiltinTools({
    getTimeoutMs: () => 60000,
    harness: fakeHarness({ onRun: (opts) => seen.push(opts.timeoutMs) }),
  });
  const tool = findTool(tools, 'harness.run');
  await tool.run({ prompt: '干活' }, {});
  await tool.run({ prompt: '干活', timeout: 5000 }, {});
  assert.deepEqual(seen, [60000, 5000]);
});
