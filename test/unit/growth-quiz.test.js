import test from 'node:test';
import assert from 'node:assert/strict';

import { parseReply, buildPetSystemPrompt, buildSystemPrompt } from '../../src/main/assistant/chat/prompt.js';
import { isQuizCorrect, parseQuizMeta } from '../../src/shared/growth.js';

test('答题元数据：parseReply 认得出 quiz', () => {
  const r = parseReply(
    '好的～\n<<META>>{"emotion":"happy","quiz":{"question":"q","options":["a","b"],"answer":"b"}}',
  );
  assert.deepEqual(r.quiz, { question: 'q', options: ['a', 'b'], answer: 'b' });
  assert.equal(r.text, '好的～');
  assert.equal(r.emotion, 'happy');
});

test('答题元数据：格式不对时 quiz 为 null，正文不受影响', () => {
  const r = parseReply('正文\n<<META>>{"quiz":{"question":"q","options":["a"],"answer":"a"}}');
  assert.equal(r.quiz, null);
  assert.equal(r.text, '正文');
});

test('答题元数据：没有 quiz 字段时是 null', () => {
  const r = parseReply('正文\n<<META>>{"emotion":"happy"}');
  assert.equal(r.quiz, null);
});

test('答题判定：答对答错都在本地算', () => {
  const quiz = { question: 'q', options: ['a', 'b'], answer: 'b' };
  assert.equal(isQuizCorrect(quiz, 'b'), true);
  assert.equal(isQuizCorrect(quiz, 'a'), false);
  assert.equal(isQuizCorrect(quiz, ''), false);
});

test('搭话提示词：告诉模型可以出题，格式写清楚', () => {
  for (const trigger of ['proactive', 'ambient']) {
    const tpl = buildPetSystemPrompt({ trigger });
    assert.ok(tpl.includes('quiz'), `${trigger} 的提示词里没有出题说明`);
    assert.ok(tpl.includes('options'), `${trigger} 的提示词里没写清选项格式`);
  }
});

test('普通对话提示词：不要求出题（用户问什么答什么）', () => {
  const tpl = buildSystemPrompt({});
  assert.ok(!tpl.includes('quiz'));
});

test('答题元数据：parseQuizMeta 认题目对象本身', () => {
  assert.deepEqual(parseQuizMeta({ question: 'q', options: ['a', 'b'], answer: 'a' }), {
    question: 'q',
    options: ['a', 'b'],
    answer: 'a',
  });
});
