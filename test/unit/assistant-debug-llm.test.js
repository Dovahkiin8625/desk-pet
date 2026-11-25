import test from 'node:test';
import assert from 'node:assert/strict';

import { debugChat } from '../../src/main/assistant/debug/llm.js';

/**
 * 调试台的 LLM 试跑。
 *
 * 盯的是**看得见的东西**：耗时、请求全文、响应全文、错误原文。
 * 试跑不进聊天记录、不弹气泡、不出声。
 */

function okFetch(payload) {
  return async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload),
  });
}

const BASE = {
  apiKey: 'sk-test',
  model: 'test-model',
  baseUrls: ['https://llm.test/v1'],
  fetchImpl: okFetch({ choices: [{ message: { content: '你好' } }] }),
};

test('没有内容时不发请求', async () => {
  const result = await debugChat({ ...BASE, prompt: '   ' });
  assert.equal(result.ok, false);
  assert.equal(result.error.message, '没内容');
});

test('没有 API Key 时明确说出来', async () => {
  const result = await debugChat({ ...BASE, apiKey: '', prompt: '嗨' });
  assert.equal(result.ok, false);
  assert.match(result.error.message, /API Key/);
});

test('试跑成功时回传正文、请求与响应', async () => {
  const result = await debugChat({ ...BASE, prompt: '嗨', temperature: 0.3, maxTokens: 128 });
  assert.equal(result.ok, true);
  assert.equal(result.text, '你好');
  assert.equal(result.request.model, 'test-model');
  assert.equal(result.request.temperature, 0.3);
  assert.equal(result.request.maxTokens, 128);
  assert.equal(result.response.choices[0].message.content, '你好');
  assert.ok(result.durationMs >= 0);
});

test('带 system 时它排在最前面', async () => {
  const result = await debugChat({ ...BASE, prompt: '嗨', system: '你是 Miya' });
  assert.equal(result.request.messages[0].role, 'system');
  assert.equal(result.request.messages[0].content, '你是 Miya');
  assert.equal(result.request.messages[1].role, 'user');
});

test('不带 system 时第一条就是用户消息', async () => {
  const result = await debugChat({ ...BASE, prompt: '嗨' });
  assert.equal(result.request.messages[0].role, 'user');
  assert.equal(result.request.messages[0].content, '嗨');
});

test('接口报错时回传错误码与原文', async () => {
  const result = await debugChat({
    ...BASE,
    prompt: '嗨',
    fetchImpl: async () => ({ ok: false, status: 400, text: async () => '参数不对' }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.status, 400);
  assert.match(result.error.body, /参数不对/);
});
