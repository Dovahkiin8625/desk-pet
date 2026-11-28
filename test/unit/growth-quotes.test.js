import test from 'node:test';
import assert from 'node:assert/strict';

import { QUOTES, pickQuote } from '../../src/shared/growthQuotes.js';
import { cardImageUrl } from '../../src/shared/cardImage.js';

test('语录：每条都有正文与出处', () => {
  assert.ok(QUOTES.length >= 20);
  for (const q of QUOTES) {
    assert.ok(q.text && q.text.length > 4, '要有正文');
    assert.ok(q.source && q.source.length > 1, '要有出处');
  }
});

test('抽语录：random 定住时结果定住', () => {
  assert.equal(pickQuote(() => 0).text, QUOTES[0].text);
  assert.equal(pickQuote(() => 0.999).text, QUOTES[QUOTES.length - 1].text);
  assert.ok(QUOTES.some((q) => q.text === pickQuote(() => 0.5).text));
});

test('抽语录：配图是在线免费图源里那天的图', () => {
  const q = pickQuote(() => 0, '2026-11-27');
  assert.equal(q.image, cardImageUrl('2026-11-27'));
  assert.match(q.image, /^https:\/\/picsum\.photos\/seed\/.+\/1200\/750$/);
});

test('卡片图：同一天永远是同一张', () => {
  assert.equal(cardImageUrl('2026-11-27'), cardImageUrl('2026-11-27'));
  assert.notEqual(cardImageUrl('2026-11-27'), cardImageUrl('2026-11-28'));
});
