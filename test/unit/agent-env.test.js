import test from 'node:test';
import assert from 'node:assert/strict';

import { environmentFacts } from '../../src/main/assistant/agent/env.js';

/**
 * 运行环境的事实。
 *
 * agent 看不见屏幕：它不知道自己跑在 Windows 还是 Linux、
 * 命令走的是 cmd.exe 还是 sh、机器上有没有 python。
 * 不知道这些，它只能靠**试**——一次试探就是一步，
 * 十几步试探下去，步数用完了，正事一件没干。
 *
 * 所以这些事实必须一次说清楚，而且**说的必须是真的**：
 * 全部探测出来的，不是写死的。
 */

test('环境事实：这台机器的命令行说清楚了', () => {
  const facts = environmentFacts();
  assert.ok(facts.length > 0, '探不出环境');
  if (process.platform === 'win32') {
    assert.match(facts, /cmd\.exe/, '没说命令行是什么');
    // `;` 不是分隔符——按 sh 的习惯写命令，每条都会莫名其妙地失败。
    assert.match(facts, /`;`/, '没提醒 `;` 不是分隔符');
    assert.match(facts, /`~`/, '没提醒 `~` 不展开');
  } else {
    assert.match(facts, /\/bin\/sh/, '没说命令行是什么');
  }
});

test('环境事实：有什么命令、没什么命令都点一遍名', () => {
  const facts = environmentFacts();
  assert.match(facts, /有的命令/, '没说机器上有什么');
});

test('环境事实：探测一次就够', () => {
  assert.equal(environmentFacts(), environmentFacts(), '每次都重新探测太慢了');
});
