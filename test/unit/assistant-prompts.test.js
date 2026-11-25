// 系统提示词模板与覆盖存储的单元测试。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  listPrompts,
  loadPrompts,
  renderTemplate,
  resetPrompt,
  savePrompt,
} from '../../src/main/assistant/prompts.js';
import { buildSystemPrompt } from '../../src/main/assistant/chat/prompt.js';
import { buildAgentSystemPrompt } from '../../src/main/assistant/agent/prompt.js';

/** 临时数据目录。 */
async function tempDir() {
  return mkdtemp(join(tmpdir(), 'desk-pet-prompts-'));
}

test('renderTemplate：占位符换成值，没给值的原样留着', () => {
  const out = renderTemplate('你好，{name}。\n未知的：{nope}', { name: 'Miya' });
  assert.equal(out, '你好，Miya。\n未知的：{nope}');
});

test('renderTemplate：空的行去掉', () => {
  const out = renderTemplate('第一行\n\n第二行\n', { name: 'x' });
  assert.equal(out, '第一行\n第二行');
});

test('提示词清单：四条都带着默认文本与占位符说明', async () => {
  await loadPrompts(await tempDir());
  const items = listPrompts();
  assert.deepEqual(
    items.map((item) => item.key),
    ['chat.system', 'chat.proactive.system', 'chat.ambient.system', 'agent.system']
  );
  for (const item of items) {
    assert.ok(item.label, `${item.key} 要有名字`);
    assert.equal(item.text, item.default);
    assert.equal(item.overridden, false);
  }
  const chat = items.find((item) => item.key === 'chat.system');
  assert.ok(chat.placeholders.some((ph) => ph.name === 'name'));
});

test('覆盖：改过的提示词立刻生效', async () => {
  await loadPrompts(await tempDir());
  await savePrompt('chat.system', '你叫「{name}」。');
  const system = buildSystemPrompt({ persona: { name: 'Miya' } });
  assert.equal(system, '你叫「Miya」。');
  assert.equal(listPrompts().find((item) => item.key === 'chat.system').overridden, true);
});

test('覆盖：agent 的提示词也走同一套模板', async () => {
  await loadPrompts(await tempDir());
  await savePrompt('agent.system', '干活去，{name}。');
  const system = buildAgentSystemPrompt({ persona: { name: 'Miya' } });
  assert.equal(system, '干活去，Miya。');
});

test('覆盖：写盘后重开还在，恢复默认就回去了', async () => {
  const dir = await tempDir();
  await loadPrompts(dir);
  await savePrompt('chat.proactive.system', '换一句');
  const raw = JSON.parse(await readFile(join(dir, 'prompts.json'), 'utf8'));
  assert.equal(raw['chat.proactive.system'], '换一句');

  await loadPrompts(dir);
  assert.equal(listPrompts().find((item) => item.key === 'chat.proactive.system').text, '换一句');

  await resetPrompt('chat.proactive.system');
  const item = listPrompts().find((entry) => entry.key === 'chat.proactive.system');
  assert.equal(item.overridden, false);
  assert.equal(item.text, item.default);
});

test('覆盖：磁盘上的坏数据不影响默认值', async () => {
  const dir = await tempDir();
  await writeFile(join(dir, 'prompts.json'), '{ 这不是 JSON', 'utf8');
  await loadPrompts(dir);
  const item = listPrompts().find((entry) => entry.key === 'chat.system');
  assert.equal(item.overridden, false);
  assert.equal(item.text, item.default);
});

test('覆盖：不认识的键不认', async () => {
  await loadPrompts(await tempDir());
  const saved = await savePrompt('chat.nope', 'x');
  assert.equal(saved.ok, false);
  const reset = await resetPrompt('chat.nope');
  assert.equal(reset.ok, false);
});
