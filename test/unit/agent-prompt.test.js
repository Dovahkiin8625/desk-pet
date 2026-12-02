import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_AGENT_CONTEXT_CHARS,
  MAX_AGENT_CONTEXT_STEPS,
  MAX_AGENT_TOOL_RESULT_CHARS,
  buildAgentSystemPrompt,
  compactAgentMessages,
  compactionNote,
  truncateToolResult,
} from '../../src/main/assistant/agent/prompt.js';

/** 两只工具：一读一执行。 */
const TOOLS = [
  {
    name: 'fs.read',
    label: '读文件',
    description: '读一个文本文件。',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: '文件路径' } },
      required: ['path'],
    },
    risk: 'read',
  },
  {
    name: 'shell.exec',
    label: '执行命令',
    description: '执行一条命令。',
    parameters: {
      type: 'object',
      properties: { command: { type: 'string', description: '要执行的命令' } },
      required: ['command'],
    },
    risk: 'exec',
  },
];

/** 造一轮工具调用：assistant(tool_calls) + 一条 tool 结果。 */
function round(index, size = 10) {
  return [
    {
      role: 'assistant',
      content: '',
      tool_calls: [
        { id: `c${index}`, type: 'function', function: { name: 'fs.read', arguments: '{}' } },
      ],
    },
    { role: 'tool', tool_call_id: `c${index}`, content: 'x'.repeat(size) },
  ];
}

/** 上下文里所有 assistant 的 tool_calls 都要有对应的 tool 结果。 */
function assertToolMessagesMatch(messages) {
  const ids = messages.filter((m) => m.role === 'tool').map((m) => m.tool_call_id);
  for (const m of messages) {
    if (m.role !== 'assistant' || !Array.isArray(m.tool_calls)) continue;
    for (const c of m.tool_calls) {
      assert.ok(ids.includes(c.id), `缺 tool 结果：${c.id}`);
    }
  }
}

test('提示词：工作区、审批策略、人设、记忆都在里面', () => {
  const prompt = buildAgentSystemPrompt({
    persona: { name: 'Miya', style: '活泼、亲切', backstory: '' },
    facts: ['用户喜欢喝美式'],
    tools: TOOLS,
    workspace: 'E:/project/desk-pet',
    approval: { policy: 'graded', allowAlways: ['fs.read'] },
    now: new Date('2026-11-07T10:00:00'),
  });
  assert.match(prompt, /Miya/);
  assert.match(prompt, /活泼、亲切/);
  assert.match(prompt, /E:\/project\/desk-pet/);
  assert.match(prompt, /graded/);
  assert.match(prompt, /用户喜欢喝美式/);
  assert.match(prompt, /<<META>>/);
});

test('提示词：工具表不进提示词（请求的 tools 字段里已经有了）', () => {
  // 抄一遍只是让每一步多花一份 token，抄的那份还比 schema 丢信息。
  // 顺带少一个泄漏口：提示词里没有工具名，「不要提工具名」才好守。
  const prompt = buildAgentSystemPrompt({ tools: TOOLS });
  assert.doesNotMatch(prompt, /fs\.read/, '工具名不该出现在系统提示词里');
  assert.doesNotMatch(prompt, /shell\.exec/);
  assert.doesNotMatch(prompt, /你有的工具/);
});

test('提示词：长内容分次写、工具失败别自己重写一套', () => {
  const prompt = buildAgentSystemPrompt({ tools: TOOLS });
  // 这两条是「东西交不出去」时最常踩的坑：
  // 一次写太长 → 参数被截断；工具挂了 → 自己另写一套抓取脚本。
  assert.match(prompt, /分几次写/);
  assert.match(prompt, /别自己再写一套抓取脚本/);
});

test('提示词：一个工具都没有时要说清楚', () => {
  const prompt = buildAgentSystemPrompt({ tools: [] });
  assert.match(prompt, /没有可用的工具/);
});

test('提示词：工作区为空时说清楚是用户主目录', () => {
  const prompt = buildAgentSystemPrompt({ tools: TOOLS, workspace: '' });
  assert.match(prompt, /用户主目录/);
});

test('提示词：告诉模型绝对路径能去任何地方', () => {
  const prompt = buildAgentSystemPrompt({ tools: TOOLS, workspace: 'E:/project/desk-pet' });
  assert.match(prompt, /绝对路径/);
});

test('提示词：一个工具都没有时，不列工具表', () => {
  const prompt = buildAgentSystemPrompt({ tools: [] });
  assert.doesNotMatch(prompt, /shell\.exec/);
});

test('提示词：技能只列名字与说明，正文不进提示词', () => {
  const prompt = buildAgentSystemPrompt({
    tools: TOOLS,
    skills: [{ name: 'weather', description: '查当前天气' }],
  });
  assert.match(prompt, /weather/);
  assert.match(prompt, /查当前天气/);
  assert.match(prompt, /skill\.read/, '要告诉模型有 skill.read 这个工具');
});

test('提示词：没有技能就不提技能', () => {
  const prompt = buildAgentSystemPrompt({ tools: TOOLS, skills: [] });
  assert.doesNotMatch(prompt, /skill\.read/);
});

test('提示词：技能清单里写清「读完能用哪些动作」', () => {
  const prompt = buildAgentSystemPrompt({
    tools: TOOLS,
    skills: [
      { name: 'frontier', description: '查 GitHub 热门项目', actions: ['frontier.github'] },
    ],
  });
  assert.match(prompt, /frontier\.github/);
});

test('提示词：已经读过的说明书，正文直接给出来', () => {
  const prompt = buildAgentSystemPrompt({
    tools: TOOLS,
    skills: [{ name: 'frontier', description: '查 GitHub 热门项目', actions: ['frontier.github'] }],
    openedSkills: [{ name: 'frontier', body: '正文：用 frontier.github 查热门仓库。' }],
  });
  assert.match(prompt, /用 frontier\.github 查热门仓库/);
  assert.match(prompt, /不用再读一遍/);
  assert.match(prompt, /说明书已读/);
});

test('提示词：临时产物有地方放，别丢在工作目录', () => {
  const prompt = buildAgentSystemPrompt({ tools: TOOLS });
  assert.match(prompt, /临时产物/);
  assert.match(prompt, /miya-scratch/);
});

test('工具结果超长要截断，而且要留痕', () => {
  const out = truncateToolResult('x'.repeat(MAX_AGENT_TOOL_RESULT_CHARS + 200));
  assert.ok(out.length < MAX_AGENT_TOOL_RESULT_CHARS + 200);
  // 中间省了多少要写出来：不然模型以为那就是全部。
  assert.match(out, /中间省略了/);
});

test('工具结果超长时：头尾都留着', () => {
  // 末尾往往正是要紧的地方（结论、报错都在那儿）。
  const text = `开头${'x'.repeat(4000)}结尾`;
  const out = truncateToolResult(text);
  assert.ok(out.startsWith('开头'), '开头没了');
  assert.ok(out.endsWith('结尾'), '结尾没了');
});

test('工具结果不长就原样返回', () => {
  assert.equal(truncateToolResult('短短一句话'), '短短一句话');
});

test('上下文压缩：轮数超上限就丢最老的轮', () => {
  const messages = [{ role: 'user', content: '帮我看看' }, ...round(1), ...round(2), ...round(3)];
  const { messages: out, dropped } = compactAgentMessages(messages, { maxSteps: 2 });
  assert.equal(dropped, 1);
  assert.equal(out[0].role, 'user');
  assert.equal(out.filter((m) => m.role === 'tool').length, 2);
  assertToolMessagesMatch(out);
});

test('上下文压缩：不能留下孤零零的 tool 消息', () => {
  const messages = [{ role: 'user', content: '帮我看看' }, ...round(1), ...round(2), ...round(3)];
  const { messages: out } = compactAgentMessages(messages, { maxSteps: 1 });
  assert.equal(out.filter((m) => m.role === 'tool').length, 1);
  assertToolMessagesMatch(out);
  // 第一条绝不能是 tool：接口看到开头的 tool 消息会直接报错。
  assert.notEqual(out[0].role, 'tool');
});

test('上下文压缩：字数超上限也要压下去', () => {
  const messages = [{ role: 'user', content: 'x' }, ...round(1, 5000), ...round(2, 5000)];
  const { messages: out } = compactAgentMessages(messages, { maxSteps: 8, maxChars: 6000 });
  const chars = out.reduce((n, m) => n + String(m.content || '').length, 0);
  assert.ok(chars <= 6000, `还有 ${chars} 字没压下去`);
  assertToolMessagesMatch(out);
});

test('上下文压缩：本来就不超就什么都不动', () => {
  const messages = [{ role: 'user', content: 'x' }, ...round(1)];
  const { messages: out, dropped } = compactAgentMessages(messages, {});
  assert.equal(dropped, 0);
  assert.equal(out.length, messages.length);
});

test('上下文压缩：系统提示词与工具定义占掉的要算进预算', () => {
  // 只算对话的话，整个请求会悄悄超窗——超窗是 400，任务当场就死。
  const messages = [{ role: 'user', content: 'x' }, ...round(1, 5000), ...round(2, 5000)];
  const budget = 6000;
  const plain = compactAgentMessages(messages, { maxChars: budget, reserve: 0 });
  const reserved = compactAgentMessages(messages, { maxChars: budget, reserve: 4000 });
  const chars = (list) => list.reduce((n, m) => n + String(m.content || '').length, 0);
  assert.ok(chars(plain.messages) <= budget);
  assert.ok(chars(reserved.messages) <= budget - 4000, '预留的字数要从对话的预算里扣掉');
});

test('上下文压缩：字太多时抹掉老轮的结果，但留着「做过什么」', () => {
  // 抹结果不是丢整轮：assistant 那条（调了哪个工具、传了什么参数）要留着，
  // 模型才知道自己已经做过什么，不会重做一遍。
  const messages = [
    { role: 'user', content: 'x' },
    ...round(1, 5000),
    ...round(2, 5000),
    ...round(3, 5000),
    ...round(4, 5000),
  ];
  const { messages: out, dropped } = compactAgentMessages(messages, { maxChars: 18000 });
  assert.equal(dropped, 0, '抹结果就够了，不该丢轮');
  const toolMessages = out.filter((m) => m.role === 'tool');
  assert.ok(toolMessages.some((m) => m.content.includes('已省略')), '老轮的结果该被抹掉');
  const calls = out.filter((m) => m.role === 'assistant' && m.tool_calls?.length);
  assert.equal(calls.length, 4, '调用痕迹要留着');
  assertToolMessagesMatch(out);
});

test('压缩说明：丢了几轮就说几轮', () => {
  assert.equal(compactionNote(0), '');
  assert.match(compactionNote(3), /3/);
});

test('执行层提示词：答复按 Miya 口吻，不许提工具名', () => {
  const sys = buildAgentSystemPrompt({ persona: {}, tools: [], skills: [] });
  assert.ok(sys.includes('这是 Miya 回给用户的一句话'), sys);
  assert.ok(sys.includes('不要提任何工具名'), sys);
  // 旧的 agent 口径（「做了什么事、结果如何」）要换掉。
  assert.ok(!sys.includes('120 字'), sys);
});

test('执行层提示词：用插件的工具之前要先读技能的说明书', () => {
  const sys = buildAgentSystemPrompt({
    persona: {},
    tools: [],
    skills: [{ name: 'weather', description: '问天气时用' }],
  });
  assert.ok(sys.includes('先读'), sys);
  assert.ok(sys.includes('skill.read'), sys);
  assert.ok(sys.includes('没读过就不许调'), sys);
});

test('agent 提示词：带上上一轮做完的事', () => {
  const system = buildAgentSystemPrompt({
    workingMemory: { summary: '把 README 改短了', skills: ['docs'] },
  });
  assert.match(system, /上一轮做完的事：把 README 改短了/);
  assert.match(system, /已经读过说明书的技能：docs/);
});

test('agent 提示词：没有工作记忆就不带那一段', () => {
  const system = buildAgentSystemPrompt({});
  assert.doesNotMatch(system, /上一轮做完的事/);
  assert.doesNotMatch(system, /已经读过说明书的技能/);
});

test('工具结果是一份清单时：按行切，不把一条记录拦腰截断', () => {
  // 榜单、目录、表格都是一行一条记录。
  // 从中间切一刀的话，那条记录只剩半截（半条链接、半句话），
  // 模型看了也不知道那是啥。
  const lines = [];
  for (let i = 1; i <= 400; i += 1) {
    lines.push(`${i}. https://example.com/item/${i} 标题${i}`);
  }
  const out = truncateToolResult(lines.join('\n'));
  assert.match(out, /中间省略了/);
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    if (line.includes('…（中间省略了')) continue;
    // 留下来的每一行都得是完整的一条（序号与链接成对）。
    const m = line.match(/^(\d+)\. (https:\/\/\S+) 标题(\d+)$/);
    assert.ok(m, `半条记录：${line}`);
    assert.equal(m[1], m[3], `序号与标题对不上：${line}`);
  }
});

test('提示词：说得清这台机器的命令怎么执行', () => {
  // agent 看不见屏幕：不知道自己是 Windows 还是 Linux，
  // 它只能靠试——一次试探就是一步。
  const prompt = buildAgentSystemPrompt({ tools: TOOLS });
  if (process.platform === 'win32') {
    assert.match(prompt, /cmd\.exe/);
  } else {
    assert.match(prompt, /\/bin\/sh/);
  }
});
