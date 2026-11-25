import test from 'node:test';
import assert from 'node:assert/strict';

import { QUOTES, pickQuote } from '../../src/shared/growthQuotes.js';

test('语录：每条都有正文、出处与背景图', () => {
  assert.ok(QUOTES.length >= 20);
  for (const q of QUOTES) {
    assert.ok(q.text && q.text.length > 4, '要有正文');
    assert.ok(q.source && q.source.length > 1, '要有出处');
    assert.match(q.image, /^\/assets\/backgrounds\/.+\.png$/);
  }
});

test('抽语录：random 定住时结果定住', () => {
  assert.equal(pickQuote(() => 0).text, QUOTES[0].text);
  assert.equal(pickQuote(() => 0.999).text, QUOTES[QUOTES.length - 1].text);
  assert.ok(QUOTES.some((q) => q.text === pickQuote(() => 0.5).text));
});
