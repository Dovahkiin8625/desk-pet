// 「只聊天」模式：普通对话后端与它的提示词。
import test from 'node:test';
import assert from 'node:assert/strict';

import { createPlainBackend } from '../../src/main/assistant/chat/plain.js';
import { createBackendRegistry, pickBackend } from '../../src/main/assistant/chat/backend.js';
import { buildSystemPrompt, buildPetSystemPrompt, buildChatMessages } from '../../src/main/assistant/chat/prompt.js';

const CONFIG = {
  apiKey: 'k',
  baseUrls: ['http://stub/v1'],
  model: 'stub-model',
  temperature: 0.7,
  maxTokens: 800,
  maxTokensField: 'max_tokens',
};

/** 造一个假接口：把请求记下来。 */
function fakeFetch(text = '你好呀。') {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { calls, fetchImpl };
}

test('普通对话：一次请求、一次答复、一轮', async () => {
  const { calls, fetchImpl } = fakeFetch('你好呀。');
  const backend = createPlainBackend({ fetchImpl });
  const result = await backend.chat({
    system: '你是 Miya',
    messages: [{ role: 'user', content: '你好呀' }],
    config: CONFIG,
  });
  assert.equal(calls.length, 1);
  assert.equal(result.text, '你好呀。');
  assert.equal(result.steps, 1, '一轮就是一次模型往返');
  assert.equal(calls[0].body.tools, undefined, '普通对话不该带工具');
});

test('普通对话的系统提示词：没有技能，也没有工具', () => {
  const system = buildSystemPrompt({ persona: { name: 'Miya' } });
  assert.doesNotMatch(system, /技能/);
  assert.doesNotMatch(system, /工具/);
});

test('搭话与自发反应：一个工具都不给，提示词里也不提工具', () => {
  for (const trigger of ['proactive', 'ambient']) {
    const messages = buildChatMessages({ history: [], trigger });
    assert.doesNotMatch(messages.at(-1).content, /工具/);
    const system = buildPetSystemPrompt({ trigger });
    assert.doesNotMatch(system, /工具/);
  }
});

test('后端选择：Miya 自己起头永远走普通对话', () => {
  const registry = createBackendRegistry();
  registry.register('chat', { id: 'chat' });
  registry.register('agent', { id: 'agent' });

  assert.equal(pickBackend(registry, { chatOnly: false, petInitiated: false }).id, 'agent');
  assert.equal(pickBackend(registry, { chatOnly: true, petInitiated: false }).id, 'chat');
  assert.equal(pickBackend(registry, { chatOnly: false, petInitiated: true }).id, 'chat');
  assert.equal(pickBackend(registry, { chatOnly: true, petInitiated: true }).id, 'chat');
});
