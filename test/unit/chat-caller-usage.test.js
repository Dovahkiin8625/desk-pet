import test from 'node:test';
import assert from 'node:assert/strict';

import { usageTokens } from '../../src/main/assistant/chat/caller.js';

/**
 * 一次调用用了多少 token。
 *
 * **不同服务端的字段名不一样**（OpenAI 那一套 vs Anthropic 那一套），
 * 都认一下；都认不出来就当 0——宁可不算，也不能把预算算歪。
 */
test('用量：认得 OpenAI 那一套的字段名', () => {
  assert.equal(usageTokens({ total_tokens: 1234 }), 1234);
  assert.equal(usageTokens({ prompt_tokens: 1000, completion_tokens: 234 }), 1234);
});

test('用量：认得 Anthropic 那一套的字段名', () => {
  assert.equal(usageTokens({ input_tokens: 800, output_tokens: 120 }), 920);
});

test('用量：认不出来就当 0', () => {
  assert.equal(usageTokens(null), 0);
  assert.equal(usageTokens(undefined), 0);
  assert.equal(usageTokens({}), 0);
  assert.equal(usageTokens({ foo: 5 }), 0);
});
