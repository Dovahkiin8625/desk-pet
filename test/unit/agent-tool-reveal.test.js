import test from 'node:test';
import assert from 'node:assert/strict';

import { createToolReveal } from '../../src/main/assistant/agent/tools/reveal.js';
import { createAgentBackend } from '../../src/main/assistant/chat/agent.js';
import { createToolRegistry } from '../../src/main/assistant/agent/tools/registry.js';
import { createSkillRegistry, createSkillTools } from '../../src/main/assistant/agent/skills.js';

/** 宿主工具：没有 owner，一直带着。 */
const HOST = [
  { name: 'fs.read', owner: '', risk: 'read' },
  { name: 'skill.read', owner: '', risk: 'read' },
];

/** 插件的工具：owner 是插件 id。 */
const PLUGIN = [
  { name: 'weather.get', owner: 'weather', risk: 'read' },
  { name: 'weather.city.set', owner: 'weather', risk: 'write' },
  { name: 'todos.list', owner: 'todos', risk: 'read' },
  { name: 'legacy.do', owner: 'legacy', risk: 'write' },
];

/** 技能表：name + owner。 */
const SKILLS = [
  { name: 'weather', owner: 'weather', description: '查天气' },
  { name: 'todos', owner: 'todos', description: '看待办' },
];

function reveal(tools = [...HOST, ...PLUGIN], skills = SKILLS) {
  return createToolReveal({ listTools: () => tools, listSkills: () => skills });
}

test('披露：宿主工具一直带着，插件工具先收起来', () => {
  const names = reveal().tools().map((t) => t.name);
  assert.ok(names.includes('fs.read'));
  assert.ok(names.includes('skill.read'));
  assert.ok(!names.includes('weather.get'), '没读过说明书的动作不该在请求里');
  assert.ok(!names.includes('todos.list'));
});

test('披露：读过说明书，那个插件的动作就进来了', () => {
  const r = reveal();
  assert.equal(r.reveal('weather'), true);
  const names = r.tools().map((t) => t.name);
  assert.ok(names.includes('weather.get'));
  assert.ok(names.includes('weather.city.set'));
  assert.ok(!names.includes('todos.list'), '别的插件不该跟着进来');
});

test('披露：没有说明书的插件，动作一直带着', () => {
  // 它的动作没有别的入口（读不到说明书），收起来就等于没了。
  const names = reveal().tools().map((t) => t.name);
  assert.ok(names.includes('legacy.do'));
});

test('披露：对不上技能名就什么也不做', () => {
  const r = reveal();
  assert.equal(r.reveal('没这个技能'), false);
  assert.equal(r.reveal(''), false);
  assert.ok(!r.tools().some((t) => t.name === 'weather.get'));
});

test('披露：披露状态是对话的函数（读过说明书的对话能推出来）', () => {
  const r = reveal();
  const convo = [
    { role: 'user', content: '天气怎么样' },
    {
      role: 'assistant',
      content: '',
      tool_calls: [toolCall('skill.read', { skill: 'weather' }, 'c1')],
    },
    { role: 'tool', tool_call_id: 'c1', content: '查天气的说明书' },
  ];
  assert.deepEqual(r.revealFromConvo(convo), ['weather']);
  assert.ok(r.tools().some((t) => t.name === 'weather.get'));
  assert.deepEqual(r.revealedSkills(), ['weather']);
});

test('披露：对话里没有 skill.read，就推不出什么', () => {
  const r = reveal();
  const convo = [
    { role: 'user', content: '天气怎么样' },
    {
      role: 'assistant',
      content: '',
      tool_calls: [toolCall('weather.get', { city: '北京' }, 'c1')],
    },
  ];
  assert.deepEqual(r.revealFromConvo(convo), []);
  assert.ok(!r.tools().some((t) => t.name === 'weather.get'));
});

test('披露：没有技能表时，插件工具全部带着', () => {
  // skill.read 被关掉 → 模型没有读说明书的入口 → 动作不能收起来。
  const names = reveal([...HOST, ...PLUGIN], []).tools().map((t) => t.name);
  assert.ok(names.includes('weather.get'));
  assert.ok(names.includes('todos.list'));
});

/**
 * 造一个带插件的完整工具环境。
 *
 * 插件的动作先收起来（读过说明书才给），
 * 宿主工具一直带着。
 */
function makeEnv() {
  const registry = createToolRegistry();
  const skills = createSkillRegistry();

  registry.register({
    name: 'fs.read',
    label: '读文件',
    description: '读文件',
    parameters: { type: 'object', properties: { path: { type: 'string' } } },
    risk: 'read',
    async run() {
      return { text: '文件内容' };
    },
  });

  registry.registerAll(
    createSkillTools({
      registry: skills,
      getOwnerActions: (name) =>
        name === 'weather' ? ['weather.get', 'weather.city.set'] : [],
    })
  );

  // 插件的动作：属于插件（owner），所以默认收起来。
  registry.register(
    {
      name: 'weather.get',
      label: '查天气',
      description: '查天气',
      parameters: { type: 'object', properties: { city: { type: 'string' } } },
      risk: 'read',
      async run() {
        return { text: '晴 25 度' };
      },
    },
    { owner: 'weather' }
  );

  skills.register(
    {
      name: 'weather',
      description: '用户问天气时用它',
      read: async () => '查天气的说明书：weather.get(city)。',
    },
    { owner: 'weather' }
  );

  return { registry, skills };
}

const CONFIG = {
  apiKey: 'k',
  model: 'm',
  baseUrls: ['https://example.test/v1'],
  temperature: 0.7,
  maxTokens: 800,
  maxTokensField: 'max_tokens',
};

/** 造一个按剧本返回的假接口（支持工具调用）。 */
function scriptedFetch(script) {
  const calls = [];
  let i = 0;
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const step = script[Math.min(i, script.length - 1)];
    i += 1;
    const message = step.toolCalls
      ? { content: step.text || '', tool_calls: step.toolCalls }
      : { content: step.text === undefined ? '好了' : step.text };
    return new Response(JSON.stringify({ choices: [{ message }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { calls, fetchImpl };
}

const toolCall = (name, args, id) => ({
  id,
  type: 'function',
  function: { name, arguments: JSON.stringify(args) },
});

test('插件工具：没读说明书时不在请求里', async () => {
  const { registry, skills } = makeEnv();
  const { calls, fetchImpl } = scriptedFetch([{ text: '好的' }]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  await backend.chat({
    messages: [{ role: 'user', content: '天气怎么样' }],
    config: CONFIG,
    onDelta: () => {},
  });
  const names = (calls[0].tools || []).map((t) => t.function.name);
  assert.ok(names.includes('fs.read'), '宿主工具一直带着');
  assert.ok(!names.includes('weather.get'), '没读过说明书的插件动作不该在请求里');
});

test('插件工具：读过说明书后就进请求了', async () => {
  const { registry, skills } = makeEnv();
  const { calls, fetchImpl } = scriptedFetch([
    { toolCalls: [toolCall('skill.read', { skill: 'weather' }, 'c1')] },
    { toolCalls: [toolCall('weather.get', { city: '北京' }, 'c2')] },
    { text: '北京晴，25 度' },
  ]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  const result = await backend.chat({
    messages: [{ role: 'user', content: '天气怎么样' }],
    config: CONFIG,
    onDelta: () => {},
  });
  assert.equal(result.text, '北京晴，25 度');
  const first = (calls[0].tools || []).map((t) => t.function.name);
  const second = (calls[1].tools || []).map((t) => t.function.name);
  assert.ok(!first.includes('weather.get'), '第一步还不该有');
  assert.ok(second.includes('weather.get'), '读完说明书就该有了');
});

test('插件工具：说明书里要告诉模型有哪些动作可调', async () => {
  const { registry, skills } = makeEnv();
  const { calls, fetchImpl } = scriptedFetch([
    { toolCalls: [toolCall('skill.read', { skill: 'weather' }, 'c1')] },
    { text: '好的' },
  ]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  await backend.chat({
    messages: [{ role: 'user', content: '天气怎么样' }],
    config: CONFIG,
    onDelta: () => {},
  });
  const toolMessage = calls[1].messages.find((m) => m.role === 'tool');
  assert.ok(toolMessage.content.includes('weather.get'), toolMessage.content);
});

test('插件工具：服务端不认没声明的工具时，带上全部工具重试一次', async () => {
  // 有些服务端见到请求里没声明的工具会直接 400。
  // 那就把工具全带上重试——模型想调的动作就有了，
  // 比整轮失败划算。
  const calls = [];
  let n = 0;
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    n += 1;
    if (n === 1) {
      return new Response(
        JSON.stringify({ error: { message: "tool 'weather.get' is not defined" } }),
        { status: 400, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: '晴' } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const { registry, skills } = makeEnv();
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  const result = await backend.chat({
    messages: [{ role: 'user', content: '天气怎么样' }],
    config: CONFIG,
    onDelta: () => {},
  });
  assert.equal(result.text, '晴');
  assert.equal(calls.length, 2, '应该重试一次');
  const names = (calls[1].tools || []).map((t) => t.function.name);
  assert.ok(names.includes('weather.get'), '重试时要把工具全带上');
});

test('插件工具：400 与工具无关时不要重试', async () => {
  // 上下文超长、参数不对也都是 400：换个工具表也一样，
  // 白白多花一次请求。
  let n = 0;
  const fetchImpl = async () => {
    n += 1;
    return new Response(JSON.stringify({ error: { message: 'context length exceeded' } }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  };
  const { registry, skills } = makeEnv();
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  await assert.rejects(
    () =>
      backend.chat({
        messages: [{ role: 'user', content: '天气怎么样' }],
        config: CONFIG,
        onDelta: () => {},
      })
  );
  assert.equal(n, 1, '不该重试');
});

/**
 * 前台把这件事交给后台（步数用尽时）。
 *
 * 交出去的是**这段对话**——后台接着往下干。
 */
async function escalateOnce() {
  const { registry, skills } = makeEnv();
  const { fetchImpl } = scriptedFetch([
    { toolCalls: [toolCall('skill.read', { skill: 'weather' }, 'c1')] },
    { toolCalls: [toolCall('weather.get', { city: '北京' }, 'c2')] },
  ]);
  let handed = null;
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  await backend.chat({
    messages: [{ role: 'user', content: '天气怎么样' }],
    config: CONFIG,
    onDelta: () => {},
    maxSteps: 2,
    canEscalate: true,
    escalate: async (payload) => {
      handed = payload;
      return { ok: true, taskId: 't1' };
    },
  });
  assert.ok(handed, '步数用尽时该交出去');
  return handed;
}

test('交接：前台读过的说明书，后台也得算数', async () => {
  const handed = await escalateOnce();
  assert.deepEqual(handed.revealed, ['weather'], '交出去时要带上读过的说明书');

  const { registry, skills } = makeEnv();
  const { calls, fetchImpl } = scriptedFetch([{ text: '北京晴' }]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  await backend.chat({
    messages: handed.convo,
    revealedSkills: handed.revealed,
    config: CONFIG,
    onDelta: () => {},
  });
  const names = (calls[0].tools || []).map((t) => t.function.name);
  assert.ok(names.includes('weather.get'), '后台要能调得着那个插件的动作');
});

test('交接：光靠对话也能推出来（披露状态是对话的函数）', async () => {
  // 后台拿到的是同一段对话——扫一遍就知道前台读过什么，
  // 不用再花一轮去读说明书。
  const handed = await escalateOnce();
  const { registry, skills } = makeEnv();
  const { calls, fetchImpl } = scriptedFetch([{ text: '北京晴' }]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  await backend.chat({
    messages: handed.convo,
    config: CONFIG,
    onDelta: () => {},
  });
  const names = (calls[0].tools || []).map((t) => t.function.name);
  assert.ok(names.includes('weather.get'), '对话里读过说明书，那个插件的动作就该在请求里');
});

test('模型没给答复：报失败，不报成功', async () => {
  // 工具调了半天，最后什么也没说（流是空的）。
  // 兜底句「我没能完成这件事」是说给用户听的话，不是成果——
  // 报成成功的话，用户看到的是一句自认失败的话配着「做完了」的口气。
  const { registry, skills } = makeEnv();
  const fetchImpl = async () =>
    new Response('data: {"choices":[{"delta":{}}]}\n\ndata: [DONE]\n\n', {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    });
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => registry,
    getSkills: () => skills.list(),
    getGate: () => null,
  });
  const result = await backend.chat({
    messages: [{ role: 'user', content: '天气怎么样' }],
    config: CONFIG,
    onDelta: () => {},
  });
  assert.equal(result.text, '我没能完成这件事。');
  assert.equal(result.ok, false, '没交卷就不是做成了');
  assert.equal(result.reason, '模型没有给出答复');
});
