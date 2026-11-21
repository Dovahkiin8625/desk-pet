import test from 'node:test';
import assert from 'node:assert/strict';

import {
  callSourceLabel,
  errorText,
  extractDetail,
  isLongText,
  messageText,
  parseTriggeredActions,
  stringifyJson,
  tokenText,
} from '../../plugins/debug-console/lib/page.js';

test('调用来源文案', () => {
  assert.equal(callSourceLabel({ trigger: 'user' }), '用户触发');
  assert.equal(callSourceLabel({ trigger: 'proactive' }), '搭话触发');
  assert.equal(callSourceLabel({ trigger: 'ambient' }), '自发反应');
  assert.equal(callSourceLabel({ trigger: 'task' }), '任务触发');
  assert.equal(callSourceLabel({ source: 'plain' }), '系统调用');
  assert.equal(callSourceLabel({}), '—');
});

test('token 文案支持常见 usage 字段', () => {
  assert.equal(tokenText({ response: { usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } } }), '输入 10 / 输出 5 / 共 15');
  assert.equal(tokenText({ usage: { input_tokens: 7, output_tokens: 3, total_tokens: 10 } }), '输入 7 / 输出 3 / 共 10');
  assert.equal(tokenText({ response: { usage: { total_tokens: 9 } } }), '共 9');
  assert.equal(tokenText({}), '—');
});

test('messageText 兼容字符串与结构化内容', () => {
  assert.equal(messageText({ content: 'hi' }), 'hi');
  assert.equal(messageText({ content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] }), 'ab');
  assert.equal(messageText({ content: { text: 'obj' } }), 'obj');
});

test('parseTriggeredActions 提取 META 动作信息', () => {
  const actions = parseTriggeredActions('你好\n\n<<META>>{"emotion":"happy","mood":3,"action":"wave","memories":[{"text":"x"}]}');
  assert.deepEqual(actions, { action: 'wave', emotion: 'happy', mood: 3, memories: [{ text: 'x' }] });
  assert.equal(parseTriggeredActions('没有 meta'), null);
});

test('extractDetail 拆分系统提示词、messages、工具与回复信息', () => {
  const detail = extractDetail({
    id: '1',
    ts: 1700000000000,
    ok: true,
    durationMs: 1234,
    trigger: 'user',
    request: {
      model: 'm1',
      temperature: 0.7,
      maxTokens: 800,
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'u1' },
        { role: 'assistant', content: 'a1' },
      ],
      tools: [{ type: 'function', function: { name: 'weather.get' } }],
    },
    response: {
      text: 'reply\n<<META>>{"action":"nod"}',
      toolCalls: [{ id: 'c1', function: { name: 'clock.now', arguments: '{}' } }],
      usage: { total_tokens: 20 },
    },
  });
  assert.equal(detail.source, '用户触发');
  assert.equal(detail.systemPrompt, 'sys');
  assert.equal(detail.messages.length, 2);
  assert.equal(detail.messages[0].role, 'user');
  assert.equal(detail.tools.length, 1);
  assert.equal(detail.calledTools.length, 1);
  assert.equal(detail.otherParams.model, 'm1');
  assert.equal(detail.triggeredActions.action, 'nod');
  assert.equal(detail.reply.includes('reply'), true);
  assert.equal(detail.tokens, '共 20');
});

test('isLongText 对长文本与多行文本返回 true', () => {
  assert.equal(isLongText('short'), false);
  assert.equal(isLongText('x'.repeat(300)), true);
  assert.equal(isLongText(Array.from({ length: 9 }, () => 'line').join('\n')), true);
});

test('stringifyJson 与 errorText', () => {
  assert.equal(stringifyJson({ a: 1 }), '{\n  "a": 1\n}');
  assert.equal(errorText('未就绪'), '未就绪');
  assert.equal(errorText({ message: '没配 Key' }), '没配 Key');
  assert.equal(errorText(null), '');
});
