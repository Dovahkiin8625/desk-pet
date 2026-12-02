import test from 'node:test';
import assert from 'node:assert/strict';

import { decodeCommandOutput } from '../../src/main/assistant/decode.js';

/**
 * 命令输出的解码。
 *
 * **一段坏字节不许拖垮整段输出**：输出超长被截断时，断口常常正好切在
 * 一个多字节字符中间。早先的「UTF-8 失败就整段按 GBK 解」会把
 * 整段中文变成乱码——模型读不懂，只能把命令换个写法再来一遍。
 */

test('解码：完整的 UTF-8 原样出来', () => {
  const bytes = Buffer.from('中文 hello', 'utf8');
  assert.equal(decodeCommandOutput(bytes), '中文 hello');
});

test('解码：GBK 的中文照样读得懂', () => {
  // 「中文测」的 GBK 字节。
  const bytes = Buffer.from([0xd6, 0xd0, 0xce, 0xc4, 0xb2, 0xe2]);
  assert.equal(decodeCommandOutput(bytes), '中文测');
});

test('解码：尾巴被截断的多字节字符，只丢那一个字符', () => {
  const bytes = Buffer.from('中文测试', 'utf8');
  // 少最后一个字节：最后那个「试」只剩两个字节。
  const out = decodeCommandOutput(bytes.subarray(0, bytes.length - 1));
  assert.equal(out, '中文测');
  // **关键**：不能整段变成乱码。
  assert.ok(!out.includes('锛'), out);
});

test('解码：长输出被截断时，中文还是中文', () => {
  const text = `${'A'.repeat(100)}${'中文'.repeat(50)}`;
  const bytes = Buffer.from(text, 'utf8');
  const out = decodeCommandOutput(bytes.subarray(0, bytes.length - 1));
  assert.match(out, /中文中文/);
  assert.ok(!out.includes('锛'), out);
});

test('解码：空输出就是空字符串', () => {
  assert.equal(decodeCommandOutput(Buffer.alloc(0)), '');
});
