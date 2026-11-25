// 人设名的替换：占位符换名 + 中英文之间的空格。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PERSONA_NAME, fillName, personaText } from '../../src/shared/personaName.js';

test('默认人设名是 Miya', () => {
  assert.equal(DEFAULT_PERSONA_NAME, 'Miya');
});

test('{name} 换成当前人设名', () => {
  assert.equal(personaText('点{name}时说话'), '点 Miya 时说话');
});

test('拉丁字母的人设名：与汉字之间留空格', () => {
  assert.equal(fillName('点{name}时说话', 'Miya'), '点 Miya 时说话');
  assert.equal(fillName('{name}能做什么', 'Miya'), 'Miya 能做什么');
  assert.equal(fillName('呼出 / 隐藏{name}', 'Miya'), '呼出 / 隐藏 Miya');
});

test('中文的人设名：与汉字之间不留空格', () => {
  assert.equal(fillName('点{name}时说话', '小黑'), '点小黑时说话');
  assert.equal(fillName('{name}能做什么', '小黑'), '小黑能做什么');
});

test('人设名旁边的标点不受影响', () => {
  assert.equal(fillName('「{name}」在吗', 'Miya'), '「Miya」在吗');
  assert.equal(fillName('{name}，在吗', 'Miya'), 'Miya，在吗');
});

test('一段文字里出现多次也全换掉', () => {
  assert.equal(fillName('{name}说话，{name}在吗', 'Miya'), 'Miya 说话，Miya 在吗');
});
