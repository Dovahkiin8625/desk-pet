import test from 'node:test';
import assert from 'node:assert/strict';

import { AGENT_OUTCOME, createAgentLoop } from '../../src/main/assistant/agent/loop.js';

/** 造一个只读的假工具。 */
function readTool(onRun = () => {}) {
  return {
    name: 'fs.read',
    label: '读文件',
    description: '读文件',
    parameters: { type: 'object', properties: {} },
    risk: 'read',
    async run(args) {
      onRun(args);
      return { text: '文件内容', data: { args } };
    },
  };
}

/** 造一个写文件的工具。 */
function writeTool(onRun = () => {}) {
  return {
    name: 'fs.write',
    label: '写文件',
    description: '写文件',
    parameters: { type: 'object', properties: {} },
    risk: 'write',
    async run(args) {
      onRun(args);
      return { text: '写好了', data: { args } };
    },
  };
}

/** 造一个必失败的工具。 */
function brokenTool(message = '文件不存在') {
  return {
    name: 'fs.read',
    label: '读文件',
    description: '读文件',
    parameters: { type: 'object', properties: {} },
    risk: 'read',
    async run() {
      throw new Error(message);
    },
  };
}

/** 一轮工具调用的剧本。 */
function call(name, args = {}, id = 'call_1') {
  return {
    id,
    type: 'function',
    function: { name, arguments: JSON.stringify(args) },
  };
}

/** 假模型：按剧本一轮轮返回。 */
function fakeModel(script) {
  const seen = [];
  const toolLists = [];
  let i = 0;
  return {
    seen,
    toolLists,
    async callModel({ messages, tools, onDelta }) {
      seen.push(messages);
      toolLists.push(tools);
      const step = script[Math.min(i, script.length - 1)];
      i += 1;
      if (step.text) onDelta?.(step.text);
      return { text: step.text || '', toolCalls: step.toolCalls || [] };
    },
  };
}

/** 把一次调用接成循环。 */
function loop(
  model,
  { tools = [], gate = null, maxSteps = 20, summarize = true, converge = false } = {}
) {
  return createAgentLoop({
    callModel: model.callModel,
    resolveTool: (name) => tools.find((t) => t.name === name) || null,
    gate,
    maxSteps,
    summarize,
    converge,
  });
}

test('多步循环：调工具 → 拿结果 → 再调 → 出结论', async () => {
  const runs = [];
  const tool = readTool((args) => runs.push(args));
  const model = fakeModel([
    { toolCalls: [call('fs.read', { path: 'a.txt' })] },
    { toolCalls: [call('fs.read', { path: 'b.txt' })] },
    { text: '两个文件都读完了' },
  ]);
  const result = await loop(model, { tools: [tool] }).run({
    system: '你是 Miya',
    messages: [{ role: 'user', content: '读一下' }],
  });

  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  assert.equal(result.text, '两个文件都读完了');
  assert.equal(runs.length, 2);
  assert.deepEqual(runs[0], { path: 'a.txt' });
  assert.equal(result.steps, 3);
});

test('工具的结果要作为 role:tool 的消息喂回模型', async () => {
  const model = fakeModel([{ toolCalls: [call('fs.read', {})] }, { text: '好了' }]);
  await loop(model, { tools: [readTool()] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const second = model.seen[1];
  const toolMsg = second.find((m) => m.role === 'tool');
  assert.ok(toolMsg, '模型没收到 tool 消息');
  assert.equal(toolMsg.content, '文件内容');
});

test('模型调了不存在的工具：不终止，把错误喂回模型', async () => {
  const model = fakeModel([
    { toolCalls: [call('weather.get', { city: '北京' })] },
    { text: '那个工具我确实没有' },
  ]);
  const result = await loop(model, { tools: [readTool()] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  const toolMsg = model.seen[1].find((m) => m.role === 'tool');
  assert.match(toolMsg.content, /没有这个工具/);
});

test('工具的参数不是合法 JSON：不终止，把错误喂回模型', async () => {
  const model = fakeModel([
    {
      toolCalls: [
        { id: 'c1', type: 'function', function: { name: 'fs.read', arguments: '{"path":' } },
      ],
    },
    { text: '我换个写法' },
  ]);
  const result = await loop(model, { tools: [readTool()] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  const toolMsg = model.seen[1].find((m) => m.role === 'tool');
  assert.match(toolMsg.content, /JSON/);
});

test('工具的参数被截断了：说清「太长，分几次写」', async () => {
  // 模型一次装不下这么多字：JSON 断在半路。
  const cut = '{"path":"E:/a.md","content":"# 日报这一行还没写完';
  const model = fakeModel([
    {
      toolCalls: [
        { id: 'c1', type: 'function', function: { name: 'fs.write', arguments: cut } },
      ],
    },
    { text: '我分几次写' },
  ]);
  const result = await loop(model, { tools: [readTool(), writeTool()] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  const toolMsg = model.seen[1].find((m) => m.role === 'tool');
  // 关键：它得知道**该怎么办**——原样重写一遍是白烧步数。
  assert.match(toolMsg.content, /截断/);
  assert.match(toolMsg.content, /分几次写|追加/);
});

test('工具报错：错误喂回模型，模型换条路就成功', async () => {
  let attempt = 0;
  const tool = {
    name: 'fs.read',
    risk: 'read',
    async run() {
      attempt += 1;
      if (attempt === 1) throw new Error('文件不存在');
      return { text: '找到了' };
    },
  };
  const model = fakeModel([
    { toolCalls: [call('fs.read', { path: 'x' })] },
    { toolCalls: [call('fs.read', { path: 'y' })] },
    { text: '好了' },
  ]);
  const result = await loop(model, { tools: [tool] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  assert.equal(result.text, '好了');
  const firstErr = model.seen[1].find((m) => m.role === 'tool');
  assert.match(firstErr.content, /出错/);
});

test('同一个错连着出三次：停下来并说明原因', async () => {
  const model = fakeModel([{ toolCalls: [call('fs.read', { path: 'x' })] }]);
  const result = await loop(model, { tools: [brokenTool('文件不存在')] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.REPEATED_ERRORS);
  assert.match(result.error, /文件不存在/);
});

test('步数用尽：停下来，且没有结论', async () => {
  const model = fakeModel([{ toolCalls: [call('fs.read', { path: 'x' })] }]);
  const result = await loop(model, { tools: [readTool()], maxSteps: 3 }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.MAX_STEPS);
  assert.equal(result.text, '');
  // 三步活干完，多出来的那一轮是「最后的机会」——
  // 模型还要动手的话，这一步就被跳过（交给后台接着做）。
  assert.equal(result.steps, 4);
});

test('步数只算干活的：读说明书不占预算', async () => {
  // 「读说明书」是协议的一部分：模型用不用这个插件都要走这一步。
  // 它不该把干活的预算吃掉——不然一步的预算还没动手就没了。
  const runs = [];
  const model = fakeModel([
    { toolCalls: [call('skill.read', { skill: 'weather' })] },
    { toolCalls: [call('fs.read', { path: 'a.txt' })] },
    { text: '好了' },
  ]);
  const result = await loop(
    model,
    { tools: [readTool((args) => runs.push(args))], maxSteps: 1, summarize: false }
  ).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  assert.equal(runs.length, 1, '读说明书之后还有一步干活的预算');
  assert.equal(result.text, '好了');
});

test('步数只算干活的：给用户的那句话不占预算', async () => {
  // 「好了」是收尾，不是干活——它不该算进预算里。
  const runs = [];
  const model = fakeModel([
    { toolCalls: [call('fs.read', { path: 'a.txt' })] },
    { toolCalls: [call('fs.read', { path: 'b.txt' })] },
    { text: '都读完了' },
  ]);
  const result = await loop(
    model,
    { tools: [readTool((args) => runs.push(args))], maxSteps: 2, summarize: false }
  ).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  assert.equal(runs.length, 2, '两步活都干完了');
  assert.equal(result.text, '都读完了');
});

test('读说明书读个没完：停下来', async () => {
  // 定位轮有它自己的上限：不然模型可以一直读说明书，预算形同虚设。
  const model = fakeModel([{ toolCalls: [call('skill.read', { skill: 'weather' })] }]);
  const result = await loop(model, { tools: [readTool()], maxSteps: 5 }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.MAX_STEPS);
  assert.equal(result.text, '');
});

test('没有审批闸门时：只读工具照常执行', async () => {
  let ran = 0;
  const model = fakeModel([{ toolCalls: [call('fs.read', {})] }, { text: '好了' }]);
  await loop(model, { tools: [readTool(() => { ran += 1; })] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(ran, 1);
});

test('没有审批闸门时：执行类工具不执行，理由喂回模型', async () => {
  let ran = 0;
  const execTool = {
    name: 'shell.exec',
    risk: 'exec',
    async run() {
      ran += 1;
      return { text: '不该出现' };
    },
  };
  const model = fakeModel([{ toolCalls: [call('shell.exec', { command: 'ls' })] }, { text: '好' }]);
  const result = await loop(model, { tools: [execTool] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(ran, 0);
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  const toolMsg = model.seen[1].find((m) => m.role === 'tool');
  assert.match(toolMsg.content, /审批|确认/);
});

test('闸门拒绝：工具不执行，拒绝是给模型的信号而不是终止', async () => {
  let ran = 0;
  const execTool = {
    name: 'shell.exec',
    risk: 'exec',
    async run() {
      ran += 1;
      return { text: '不该出现' };
    },
  };
  const model = fakeModel([{ toolCalls: [call('shell.exec', { command: 'ls' })] }, { text: '那算了' }]);
  const result = await loop(model, {
    tools: [execTool],
    gate: { request: async () => ({ decision: 'deny' }) },
  }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(ran, 0);
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  assert.equal(result.text, '那算了');
  const toolMsg = model.seen[1].find((m) => m.role === 'tool');
  assert.match(toolMsg.content, /拒绝/);
});

test('闸门的说法原样喂回模型', async () => {
  // 「没等到确认」与「用户拒绝」对模型是两回事：
  // 闸门给了哪句就用哪句，循环里不要一律改写成「拒绝」。
  const execTool = {
    name: 'shell.exec',
    risk: 'exec',
    async run() {
      return { text: '不该出现' };
    },
  };
  const model = fakeModel([{ toolCalls: [call('shell.exec', { command: 'ls' })] }, { text: '那算了' }]);
  await loop(model, {
    tools: [execTool],
    gate: {
      request: async () => ({
        decision: 'supersede',
        reason: '这次调用没有等到确认',
        userReason: '没能等到你的确认',
      }),
    },
  }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const toolMsg = model.seen[1].find((m) => m.role === 'tool');
  assert.match(toolMsg.content, /没有等到确认/);
  assert.doesNotMatch(toolMsg.content, /拒绝/, '用户没拒绝过，不能这么说');
});

test('闸门放行：工具照常执行', async () => {
  let ran = 0;
  const execTool = {
    name: 'shell.exec',
    risk: 'exec',
    async run() {
      ran += 1;
      return { text: '列出来了' };
    },
  };
  const model = fakeModel([{ toolCalls: [call('shell.exec', { command: 'ls' })] }, { text: '好' }]);
  await loop(model, {
    tools: [execTool],
    gate: { request: async () => ({ decision: 'allow' }) },
  }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(ran, 1);
});

test('一轮里调多个工具：每个都要有自己的 tool 结果', async () => {
  const model = fakeModel([
    {
      toolCalls: [call('fs.read', { path: 'a' }, 'c1'), call('fs.read', { path: 'b' }, 'c2')],
    },
    { text: '都读完了' },
  ]);
  await loop(model, { tools: [readTool()] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const toolMsgs = model.seen[1].filter((m) => m.role === 'tool');
  assert.equal(toolMsgs.length, 2);
  assert.deepEqual(toolMsgs.map((m) => m.tool_call_id), ['c1', 'c2']);
});

test('被取消：停下来，outcome 是 aborted', async () => {
  const controller = new AbortController();
  controller.abort();
  const model = fakeModel([{ text: '不该走到这' }]);
  const result = await loop(model, { tools: [] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
    signal: controller.signal,
  });
  assert.equal(result.outcome, AGENT_OUTCOME.ABORTED);
});

test('步骤事件：工具调用会发事件', async () => {
  const events = [];
  const model = fakeModel([{ toolCalls: [call('fs.read', { path: 'a' })] }, { text: '好了' }]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: (name) => (name === 'fs.read' ? readTool() : null),
    onEvent: (e) => events.push(e),
  });
  await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  const step = events.find((e) => e.type === 'step');
  assert.ok(step, '没发步骤事件');
  assert.equal(step.tool, 'fs.read');
});

test('步骤事件：带上工具的人话标签', async () => {
  // 提示词里不能出现工具名——Miya 嘴上要说的是「列目录」，不是「fs.list」。
  const events = [];
  const model = fakeModel([{ toolCalls: [call('fs.list', { path: 'a' })] }, { text: '好了' }]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => ({
      name: 'fs.list',
      label: '列目录',
      risk: 'read',
      run: async () => ({ text: 'a.txt' }),
    }),
    onEvent: (e) => events.push(e),
  });
  await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  const step = events.find((e) => e.type === 'step');
  assert.equal(step.label, '列目录');
});

test('步骤事件：工具没有标签时是空串', async () => {
  const events = [];
  const model = fakeModel([{ toolCalls: [call('fs.list', { path: 'a' })] }, { text: '好了' }]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => ({ name: 'fs.list', risk: 'read', run: async () => ({ text: 'a.txt' }) }),
    onEvent: (e) => events.push(e),
  });
  await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  const step = events.find((e) => e.type === 'step');
  assert.equal(step.label, '');
});

test('步骤事件：外部助手自带的那句说明不被工具标签盖掉', async () => {
  // 外部助手报的是「claude code 调了 Read」——比工具标签更具体。
  const events = [];
  const model = fakeModel([{ toolCalls: [call('harness.run', {})] }, { text: '好了' }]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => ({
      name: 'harness.run',
      label: '外部助手',
      risk: 'read',
      async run(args, ctx) {
        ctx.onEvent?.({ tool: 'harness.run', label: 'claude code 调了 Read', result: 'ok' });
        return { text: '已启动' };
      },
    }),
    onEvent: (e) => events.push(e),
  });
  await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  const fromHarness = events.find((e) => e.type === 'step' && e.label.includes('claude code'));
  assert.ok(fromHarness, '外部助手的那条事件没有转发出来');
  assert.equal(fromHarness.label, 'claude code 调了 Read');
});

test('步骤事件：带着工具返回的 data', async () => {
  const events = [];
  const model = fakeModel([{ toolCalls: [call('fs.read', { path: 'a' })] }, { text: '好了' }]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => readTool(),
    onEvent: (e) => events.push(e),
  });
  await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  const step = events.find((e) => e.type === 'step');
  assert.deepEqual(step.data, { args: { path: 'a' } });
});

test('工具调用没带 id 时：assistant 与 tool 消息必须用同一个 id', async () => {
  // 模型没给 id 的场合不少见（有些服务端不返回 id）。
  // **两处各算各的就会对不上号**：assistant 那条是 call_1_0，
  // tool 消息那边却是空串——接口直接 400。
  const model = fakeModel([
    { toolCalls: [{ type: 'function', function: { name: 'fs.read', arguments: '{}' } }] },
    { text: '好了' },
  ]);
  await loop(model, { tools: [readTool()] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const second = model.seen[1];
  const assistant = second.find((m) => m.role === 'assistant');
  const toolMsg = second.find((m) => m.role === 'tool');
  assert.ok(assistant.tool_calls[0].id, 'assistant 的 tool_call 没有 id');
  assert.equal(toolMsg.tool_call_id, assistant.tool_calls[0].id);
});

test('同一个错连着出三次停下时：这一轮剩下的调用也要有 tool 消息', async () => {
  // 少一条 tool 消息，接口就会因为「tool_calls 没有对应的结果」报错。
  const events = [];
  const calls = ['c1', 'c2', 'c3', 'c4'].map((id) => call('fs.read', { path: id }, id));
  const model = fakeModel([{ toolCalls: calls }]);
  const l = createAgentLoop({
    callModel: model.callModel,
    // **要确认的工具**：它们串行跑，「连错三次就停」才来得及生效
    // （只读的那些是并发跑的，一次就全跑完了）。
    resolveTool: () => ({ ...brokenTool(), risk: 'exec' }),
    gate: { request: async () => ({ decision: 'allow' }) },
    onEvent: (e) => events.push(e),
  });
  const result = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.equal(result.outcome, AGENT_OUTCOME.REPEATED_ERRORS);
  const skipped = events.filter((e) => e.type === 'step' && /已跳过/.test(e.error || ''));
  assert.equal(skipped.length, 1, '跳过的调用没有发事件');
});

test('只读的调用并发跑：要确认的串行', async () => {
  // 模型一轮里常同时要读几个文件：串行就是几倍的等待。
  // 但要用户点头的必须串行——审批气泡一次只能弹一张，
  // 运行时的挂起接口也只认一个等待者。
  const marks = [];
  const slow = (name, risk) => ({
    name,
    label: name,
    risk,
    async run() {
      marks.push({ name, at: Date.now() });
      await new Promise((r) => setTimeout(r, 60));
      return { text: `${name} 好了` };
    },
  });
  const asked = [];
  const model = fakeModel([
    {
      toolCalls: [
        call('fs.read', { path: 'a' }, 'c1'),
        call('fs.read', { path: 'b' }, 'c2'),
        call('fs.write', { path: 'c' }, 'c3'),
        call('fs.read', { path: 'd' }, 'c4'),
      ],
    },
    { text: '都好了' },
  ]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: (name) =>
      ({
        'fs.read': slow('fs.read', 'read'),
        'fs.write': slow('fs.write', 'write'),
      })[name] || null,
    gate: {
      wouldAsk: ({ tool }) => tool.risk !== 'read',
      request: async ({ tool }) => {
        // 只读的按「问一声」那档策略直接放行，不打扰用户。
        if (tool.risk === 'read') return { decision: 'allow' };
        asked.push(tool.name);
        return { decision: 'allow' };
      },
    },
  });
  const result = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  // 前两个只读的一起起跑（第二个开始时第一个还没结束）。
  const readMarks = marks.filter((m) => m.name === 'fs.read');
  assert.equal(readMarks.length, 3);
  assert.ok(readMarks[1].at - readMarks[0].at < 50, '两个只读的工具没有并发');
  // 要确认的那个单独问。
  assert.deepEqual(asked, ['fs.write']);
  // 结果按原顺序回填。
  const toolMsgs = model.seen[1].filter((m) => m.role === 'tool');
  assert.equal(toolMsgs.length, 4);
  assert.ok(toolMsgs[0].content.includes('fs.read'));
  assert.ok(toolMsgs[2].content.includes('fs.write'));
});

test('没有闸门而工具要确认时：给模型的话与给用户的话不是同一句', async () => {
  const execTool = {
    name: 'shell.exec',
    risk: 'exec',
    async run() {
      return { text: '不该出现' };
    },
  };
  const model = fakeModel([{ toolCalls: [call('shell.exec', { command: 'ls' })] }]);
  const result = await loop(model, { tools: [execTool] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  // 喂给模型的话要说清「没有确认渠道」，模型才知道该换条路。
  const toolMsg = model.seen[1].find((m) => m.role === 'tool');
  assert.match(toolMsg.content, /审批功能还没上线/);
  // 给用户的话里不该有内部黑话。
  assert.equal(result.outcome, AGENT_OUTCOME.REPEATED_ERRORS);
  assert.match(result.error, /需要你确认/);
  assert.doesNotMatch(result.error, /审批功能还没上线/);
});

test('工具出错时：留一行日志', async () => {
  // 用户只会看到「我停下了」，真正的原因在日志里。
  const lines = [];
  const model = fakeModel([{ toolCalls: [call('fs.read', { path: 'x' })] }]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => brokenTool(),
    logger: { warn: (m) => lines.push(m) },
  });
  await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.ok(lines.length >= 1, '工具出错时没有留日志');
  assert.match(lines[0], /fs\.read/);
});

test('中间轮的正文不把 META 那段带进上下文', async () => {
  // 模型被提示词要求「答完另起一行输出 <<META>>」，
  // 它在「好的，我来查一下」这种前言后面很可能也带一段——
  // 那段 JSON 进了历史，模型会以为这一轮已经出过答案了。
  const model = fakeModel([
    { text: '好的，我来查一下\n<<META>>{"emotion":"happy"}', toolCalls: [call('fs.read', {})] },
    { text: '好了' },
  ]);
  await loop(model, { tools: [readTool()] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const assistant = model.seen[1].find((m) => m.role === 'assistant');
  assert.doesNotMatch(assistant.content, /<<META>>/);
  assert.match(assistant.content, /好的，我来查一下/);
});

test('步数用尽：让模型用现在的上下文给个总结', async () => {
  // 规格 §12：步数用尽时**用当前上下文让模型给个总结**，
  // 而不是甩一句「我没做完」——用户至少要知道做到哪一步了。
  const model = fakeModel([
    { toolCalls: [call('fs.read', { path: 'x' })] },
    { text: '总结：我读了那个文件，它是空的' },
  ]);
  const result = await loop(model, { tools: [readTool()], maxSteps: 1 }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.MAX_STEPS);
  assert.equal(result.text, '总结：我读了那个文件，它是空的');
  // 总结时不能再调工具，否则就是又一轮循环。
  assert.deepEqual(model.toolLists[1], []);
});

test('每轮模型调用都交出正文', async () => {
  const rounds = [];
  const loop = createAgentLoop({
    callModel: async ({ messages }) => {
      const n = rounds.length + 1;
      return n === 1
        ? { text: '我先看看剪贴板', toolCalls: [{ id: 'c1', function: { name: 'clipboard.read', arguments: '{}' } }] }
        : { text: '在你剪贴板里', toolCalls: [] };
    },
    resolveTool: () => ({ name: 'clipboard.read', risk: 'read', run: async () => ({ text: '内容' }) }),
    maxSteps: 3,
    onRound: (r) => rounds.push(r),
  });
  await loop.run({ system: '', messages: [{ role: 'user', content: '在吗' }] });
  assert.equal(rounds.length, 2);
  assert.equal(rounds[0].text, '我先看看剪贴板');
  assert.deepEqual(rounds[0].toolCalls, ['clipboard.read']);
  assert.equal(rounds[1].text, '在你剪贴板里');
  // 轮次从 1 开始、连着排——记录里的「第几轮」靠它。
  assert.equal(rounds[0].index, 1);
  assert.equal(rounds[1].index, 2);
});

test('只调工具的那一轮照样交出来：正文是空串', async () => {
  const rounds = [];
  const loop = createAgentLoop({
    callModel: async () => ({
      text: '',
      toolCalls: [{ id: 'c1', function: { name: 'clipboard.read', arguments: '{}' } }],
    }),
    resolveTool: () => ({ name: 'clipboard.read', risk: 'read', run: async () => ({ text: '内容' }) }),
    maxSteps: 1,
    onRound: (r) => rounds.push(r),
  });
  await loop.run({ system: '', messages: [{ role: 'user', content: '在吗' }] });
  // 两轮：干活的那一轮 + 预算用完后的「最后的机会」那一轮。
  assert.equal(rounds.length, 2);
  assert.equal(rounds[0].text, '');
  assert.deepEqual(rounds[0].toolCalls, ['clipboard.read']);
});

test('交出去的正文里没有 META 那段', async () => {
  const rounds = [];
  const loop = createAgentLoop({
    callModel: async () => ({ text: '我先看看\n<<META>>{"emotion":"happy"}', toolCalls: [] }),
    resolveTool: () => null,
    maxSteps: 1,
    onRound: (r) => rounds.push(r),
  });
  await loop.run({ system: '', messages: [{ role: 'user', content: '在吗' }] });
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].text.includes('META'), false);
});

test('模型这一轮报错：没有正文，也就不交出去', async () => {
  const rounds = [];
  const loop = createAgentLoop({
    callModel: async () => {
      throw new Error('挂了');
    },
    resolveTool: () => null,
    maxSteps: 1,
    onRound: (r) => rounds.push(r),
  });
  await assert.rejects(
    () => loop.run({ system: '', messages: [{ role: 'user', content: '在吗' }] })
  );
  assert.equal(rounds.length, 0);
});

test('answerFromTool：工具带回的答复就是最终答复，不再问模型第二遍', async () => {
  const calls = [];
  const loop = createAgentLoop({
    answerFromTool: true,
    callModel: async ({ messages }) => {
      calls.push(messages);
      if (calls.length === 1) {
        return {
          text: '',
          toolCalls: [{ id: 'c1', function: { name: 'do.it', arguments: '{}' } }],
        };
      }
      throw new Error('不该有第二次模型调用');
    },
    resolveTool: () => ({
      name: 'do.it',
      risk: 'read',
      run: async () => ({ text: '做完了', data: { answer: '我去办' } }),
    }),
  });
  const run = await loop.run({ system: 's', messages: [{ role: 'user', content: '去办' }] });
  assert.equal(run.text, '我去办');
  assert.equal(run.outcome, AGENT_OUTCOME.DONE);
  assert.equal(calls.length, 1, '工具给了答复就不该再问模型');
});

test('answerFromTool：默认关闭时行为不变（工具的 data.answer 不算数）', async () => {
  // 同样的工具，但循环没开 answerFromTool：
  // 模型得自己再答一次，工具带的 answer 不能顶替它。
  const calls = [];
  const loop = createAgentLoop({
    callModel: async ({ messages }) => {
      calls.push(messages);
      if (calls.length === 1) {
        return {
          text: '',
          toolCalls: [{ id: 'c1', function: { name: 'do.it', arguments: '{}' } }],
        };
      }
      return { text: '我自己说的话', toolCalls: [] };
    },
    resolveTool: () => ({
      name: 'do.it',
      risk: 'read',
      run: async () => ({ text: '做完了', data: { answer: '我去办' } }),
    }),
  });
  const run = await loop.run({ system: 's', messages: [{ role: 'user', content: '去办' }] });
  assert.equal(run.text, '我自己说的话');
  assert.equal(run.outcome, AGENT_OUTCOME.DONE);
  assert.equal(calls.length, 2, '默认还是要把工具结果喂回模型再问一次');
});

test('answerFromTool：工具失败时不带答复，循环照常走下一轮', async () => {
  const calls = [];
  const loop = createAgentLoop({
    answerFromTool: true,
    callModel: async ({ messages }) => {
      calls.push(messages);
      if (calls.length === 1) {
        return {
          text: '',
          toolCalls: [{ id: 'c1', function: { name: 'do.it', arguments: '{}' } }],
        };
      }
      return { text: '出了点问题', toolCalls: [] };
    },
    resolveTool: () => ({
      name: 'do.it',
      risk: 'read',
      run: async () => {
        throw new Error('工具炸了');
      },
    }),
  });
  const run = await loop.run({ system: 's', messages: [{ role: 'user', content: '去办' }] });
  assert.equal(run.text, '出了点问题');
  assert.equal(run.outcome, AGENT_OUTCOME.DONE);
  assert.equal(calls.length, 2, '工具失败就该让模型再想一次');
});

test('answerFromTool：一个回合里多个工具给了答复：都收，最多取前两条', async () => {
  // 收集答复不能打断这一轮剩下的调用——
  // 少一条 tool 消息，接口就会因为「tool_calls 没有对应的结果」报错。
  const answers = ['甲', '乙', '丙'];
  let i = 0;
  const loop = createAgentLoop({
    answerFromTool: true,
    callModel: async () => {
      if (i >= answers.length) throw new Error('不该有第二次模型调用');
      return {
        text: '',
        toolCalls: answers.map((_, k) => ({
          id: `c${k + 1}`,
          function: { name: 'do.it', arguments: '{}' },
        })),
      };
    },
    resolveTool: () => ({
      name: 'do.it',
      risk: 'read',
      run: async () => {
        const answer = answers[i];
        i += 1;
        return { text: '做完了', data: { answer } };
      },
    }),
  });
  const run = await loop.run({
    system: 's',
    messages: [{ role: 'user', content: '去办' }],
  });
  assert.equal(run.toolCalls, 3, '这一轮剩下的调用不能被跳过');
  assert.equal(run.text, '甲 乙');
  assert.equal(run.outcome, AGENT_OUTCOME.DONE);
});

test('上下文太长时：让模型把做过的事总结成一段笔记', async () => {
  // 轮数多了以后，模型会忘掉「查到了什么」，只能重做一遍。
  // 所以要把旧的几轮换成一段笔记——笔记里留着结论。
  const calls = [];
  let round = 0;
  const model = {
    async callModel({ messages, tools, system }) {
      calls.push({ messages, tools, system });
      // 总结那一轮：系统提示词里带着「总结成一段笔记」那句话。
      if (String(system || '').includes('总结成一段笔记')) {
        return { text: '查了三个文件，都在 D:\a', toolCalls: [] };
      }
      round += 1;
      if (round > 8) return { text: '做完了', toolCalls: [] };
      return {
        text: '',
        toolCalls: [call('fs.read', { path: `f${round}.txt` }, `c${round}`)],
      };
    },
  };
  const agent = loop(model, { tools: [readTool()] });
  const run = await agent.run({
    system: '系统提示词',
    messages: [{ role: 'user', content: '帮我看看' }],
  });

  const summaryCalls = calls.filter((c) => String(c.system || '').includes('总结成一段笔记'));
  assert.equal(summaryCalls.length, 1, '该总结一次');
  assert.deepEqual(summaryCalls[0].tools, [], '总结时不能再调工具');
  assert.ok(run.convo.some((m) => m.content?.includes('（前面几步的笔记）')), '旧的几轮要换成笔记');
  assert.ok(run.convo.some((m) => m.content?.includes('查了三个文件')), '笔记里要留着结论');
  assert.equal(run.summarized, 1);
});

test('工具表可以是取值函数：每一步重新算', async () => {
  // 插件工具按需披露：读完说明书，那个插件的动作才进请求。
  const seen = [];
  let revealed = false;
  const model = {
    async callModel({ tools }) {
      seen.push(tools.map((t) => t.name).join(','));
      if (!revealed) {
        revealed = true;
        return { text: '', toolCalls: [call('skill.read', { skill: 'weather' }, 'c1')] };
      }
      return { text: '好了', toolCalls: [] };
    },
  };
  const agent = createAgentLoop({
    callModel: model.callModel,
    resolveTool: (name) =>
      [
        { name: 'skill.read', risk: 'read', run: async () => ({ text: '说明书' }) },
        { name: 'weather.get', risk: 'read', run: async () => ({ text: '晴' }) },
      ].find((t) => t.name === name) || null,
    maxSteps: 3,
  });
  await agent.run({
    system: 's',
    messages: [{ role: 'user', content: '天气' }],
    tools: () =>
      revealed
        ? [{ name: 'skill.read' }, { name: 'weather.get' }]
        : [{ name: 'skill.read' }],
  });
  assert.deepEqual(seen, ['skill.read', 'skill.read,weather.get']);
});

test('token 预算用完就停下来', async () => {
  // 以前 `maxTokensPerTask` 是个没人读的死配置。
  // 现在记账是真的：预算花完就停（在步骤边界停，不留悬空的 tool_calls）。
  let calls = 0;
  const model = {
    async callModel() {
      calls += 1;
      return {
        text: '',
        toolCalls: [call('fs.read', { path: 'a.txt' }, `c${calls}`)],
        usage: { total_tokens: 60 },
      };
    },
  };
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => readTool(),
    maxTokens: 100,
  });
  const run = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.equal(run.outcome, AGENT_OUTCOME.BUDGET);
  assert.equal(run.tokens, 120, '用掉的 token 要记在账上');
  assert.equal(calls, 2, '预算够就继续，不够就停');
});

test('token 预算不限时：不会因为用量停下', async () => {
  let calls = 0;
  const model = {
    async callModel() {
      calls += 1;
      if (calls > 2) return { text: '做完了', toolCalls: [], usage: { total_tokens: 9999 } };
      return {
        text: '',
        toolCalls: [call('fs.read', { path: 'a.txt' }, `c${calls}`)],
        usage: { total_tokens: 9999 },
      };
    },
  };
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => readTool(),
    maxTokens: 0,
  });
  const run = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.equal(run.outcome, AGENT_OUTCOME.DONE);
  assert.equal(run.tokens, 9999 * 3);
});

test('要等用户回话的工具：不跟别的调用并发', async () => {
  // `ask.user` 等的时候会让出并发槽，而挂起接口只认一个等待者——
  // 两个一起等，后一个会把前一个的「叫醒」盖掉，任务永远挂着。
  const marks = [];
  const ask = (name) => ({
    name,
    label: name,
    risk: 'read',
    waitsForUser: name === 'ask.user',
    async run() {
      marks.push({ name, at: Date.now() });
      await new Promise((r) => setTimeout(r, 60));
      return { text: `${name} 好了` };
    },
  });
  const model = fakeModel([
    {
      toolCalls: [
        call('fs.read', { path: 'a' }, 'c1'),
        call('ask.user', { question: 'q' }, 'c2'),
        call('fs.read', { path: 'b' }, 'c3'),
      ],
    },
    { text: '好了' },
  ]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: (name) => ask(name),
  });
  const result = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.equal(result.outcome, AGENT_OUTCOME.DONE);
  assert.equal(marks.length, 3);
  const readA = marks[0];
  const askAt = marks[1].at;
  const readB = marks[2].at;
  console.log("MARKS", JSON.stringify(marks.map(m=>m.name+"@"+m.at)), "diff1", askAt-readA.at, "diff2", readB.at-askAt);
  // 前一个只读的工具跑完（60ms）才轮到 ask.user：没有重叠。
  assert.ok(askAt - readA.at >= 40, 'ask.user 跟前面的调用重叠了');
  assert.ok(readB - askAt >= 40, 'ask.user 跟后面的调用重叠了');
});

test('同一个坑：报错里的时间戳与路径不同，也算同一个错', async () => {
  // 同一个错每次都带不一样的时间戳与路径——按全文比，
  // 每次都算「换了个错」，模型就能在同一个坑里绕到步数用尽。
  let n = 0;
  const tool = {
    name: 'fs.read',
    label: '读文件',
    description: '读文件',
    parameters: { type: 'object', properties: {} },
    risk: 'read',
    async run() {
      n += 1;
      throw new Error(`ENOENT: no such file, open 'C:\data\${n}.txt' at 2026-01-0${n}T10:00:0${n}`);
    },
  };
  const model = fakeModel([{ toolCalls: [call('fs.read', { path: 'x' })] }]);
  const result = await loop(model, { tools: [tool] }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.REPEATED_ERRORS);
  assert.equal(n, 3, `应该在第三次就停下来，实际调了 ${n} 次`);
});

test('真的换了错：不算同一个错，继续往下试', async () => {
  let n = 0;
  const tool = {
    name: 'fs.read',
    label: '读文件',
    description: '读文件',
    parameters: { type: 'object', properties: {} },
    risk: 'read',
    async run() {
      n += 1;
      throw new Error(n % 2 ? '文件不存在' : '权限不足');
    },
  };
  const model = fakeModel([{ toolCalls: [call('fs.read', { path: 'x' })] }]);
  const result = await loop(model, { tools: [tool], maxSteps: 5 }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  assert.equal(result.outcome, AGENT_OUTCOME.MAX_STEPS);
  assert.ok(n >= 4, `换错了就该继续试，实际只试了 ${n} 次`);
});

test('工具超时：算一次失败喂回模型，循环不等它', async () => {
  const model = fakeModel([
    { toolCalls: [call('fs.read')] },
    { text: '读不到就算了' },
  ]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => ({
      name: 'fs.read',
      label: '读文件',
      risk: 'read',
      // 卡住不动：只有超时才能把它从循环里拽出来。
      run: () => new Promise(() => {}),
    }),
    getToolTimeoutMs: () => 20,
  });
  const run = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.equal(run.outcome, AGENT_OUTCOME.DONE);
  // 超时要**喂回模型**：它得看得见这次失败。
  const toolMessage = run.convo.find((m) => m.role === 'tool');
  assert.ok(toolMessage, '没有 tool 消息');
  assert.match(toolMessage.content, /超时/);
});

test('工具自己声明的超时优先于统一上限', async () => {
  const model = fakeModel([
    { toolCalls: [call('fs.read')] },
    { text: '好了' },
  ]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => ({
      name: 'fs.read',
      label: '读文件',
      risk: 'read',
      timeoutMs: 20,
      run: () => new Promise(() => {}),
    }),
    getToolTimeoutMs: () => 60000,
  });
  const started = Date.now();
  const run = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  assert.ok(Date.now() - started < 5000, '用的不是工具自己声明的超时');
  const toolMessage = run.convo.find((m) => m.role === 'tool');
  assert.match(toolMessage.content, /超时/);
});

test('等用户回话的工具不包超时', async () => {
  const model = fakeModel([
    { toolCalls: [call('ask.user')] },
    { text: '问完了' },
  ]);
  const l = createAgentLoop({
    callModel: model.callModel,
    resolveTool: () => ({
      name: 'ask.user',
      label: '问用户',
      risk: 'read',
      waitsForUser: true,
      run: async () => ({ text: '用户选了：甲' }),
    }),
    getToolTimeoutMs: () => 20,
  });
  const run = await l.run({ system: 's', messages: [{ role: 'user', content: 'u' }] });
  const toolMessage = run.convo.find((m) => m.role === 'tool');
  assert.match(toolMessage.content, /用户选了/);
});

test('步数过半时催一句：先把产出落下来', async () => {
  const model = fakeModel([{ toolCalls: [call('fs.read', {})] }]);
  await loop(model, { tools: [readTool()], maxSteps: 8, converge: true }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const notes = model.seen
    .flat()
    .filter((m) => m.role === 'user' && /步数/.test(String(m.content || '')));
  assert.ok(notes.length, '没催收尾');
  assert.match(notes[0].content, /一半/, '没催「先把产出落下来」');
});

test('步数快用完时催一句：别再查了，交卷', async () => {
  const model = fakeModel([{ toolCalls: [call('fs.read', {})] }]);
  await loop(model, { tools: [readTool()], maxSteps: 8, converge: true }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const notes = model.seen
    .flat()
    .filter((m) => m.role === 'user' && /步数快用完了/.test(String(m.content || '')));
  assert.ok(notes.length, '没催收尾');
});

test('前台不催收尾（它做不完就交出去，不是草草答一句）', async () => {
  const model = fakeModel([{ toolCalls: [call('fs.read', {})] }]);
  await loop(model, { tools: [readTool()], maxSteps: 8, converge: false }).run({
    system: 's',
    messages: [{ role: 'user', content: 'u' }],
  });
  const notes = model.seen
    .flat()
    .filter((m) => m.role === 'user' && /步数/.test(String(m.content || '')));
  assert.equal(notes.length, 0, '不该催');
});
