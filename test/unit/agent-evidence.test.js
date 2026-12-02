import test from 'node:test';
import assert from 'node:assert/strict';

import { mkdtemp, mkdir, readdir, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readEvidence, verifyEvidence } from '../../src/main/assistant/agent/evidence.js';
import { createAgentBackend } from '../../src/main/assistant/chat/agent.js';
import { createToolRegistry } from '../../src/main/assistant/agent/tools/registry.js';

/**
 * 证据核验。
 *
 * 模型说「我做完了」不算数——它报了什么，宿主就自己去看看。
 */

/** 造一个临时工作区。 */
async function workspace() {
  return mkdtemp(join(tmpdir(), 'miya-evidence-'));
}

/** 造一个只返回固定回复的假接口。 */
function fakeFetch(reply) {
  return async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
}

/** 造一个工具表。 */
function registryWithTool() {
  const registry = createToolRegistry();
  registry.register({
    name: 'fs.read',
    label: '读文件',
    description: '读文件',
    parameters: { type: 'object', properties: { path: { type: 'string' } } },
    risk: 'read',
    async run() {
      return { text: '文件内容' };
    },
  });
  return registry;
}

const CONFIG = {
  apiKey: 'k',
  model: 'm',
  baseUrls: ['https://example.test/v1'],
  temperature: 0.7,
  maxTokens: 800,
  maxTokensField: 'max_tokens',
};

test('证据清单：认不出来的条目不算证据', () => {
  const items = readEvidence([
    { path: 'a.txt', check: 'exists' },
    { path: '   ', check: 'exists' },
    { path: 'b.txt', check: '读一下' },
    { path: 'c', check: 'count' },
    { path: 'd', check: 'count', count: '2' },
    '乱写',
    null,
  ]);
  assert.deepEqual(items, [
    { path: 'a.txt', check: 'exists', count: 0 },
    { path: 'd', check: 'count', count: 2 },
  ]);
});

test('证据清单：不是数组就没有清单', () => {
  assert.deepEqual(readEvidence(undefined), []);
  assert.deepEqual(readEvidence('a.txt'), []);
});

test('核验：该在的东西不在，就是没过', async () => {
  const dir = await workspace();
  await writeFile(join(dir, 'a.txt'), 'x');
  const ok = await verifyEvidence([{ path: 'a.txt', check: 'exists' }], { getWorkspace: () => dir });
  assert.equal(ok.ok, true);
  assert.equal(ok.checked, 1);

  const bad = await verifyEvidence([{ path: 'nope.txt', check: 'exists' }], { getWorkspace: () => dir });
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /找不到/);
});

test('核验：该不在的东西还在，就是没过', async () => {
  const dir = await workspace();
  const ok = await verifyEvidence([{ path: 'gone.txt', check: 'absent' }], { getWorkspace: () => dir });
  assert.equal(ok.ok, true);

  await writeFile(join(dir, 'a.txt'), 'x');
  const bad = await verifyEvidence([{ path: 'a.txt', check: 'absent' }], { getWorkspace: () => dir });
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /还在/);
});

test('核验：动过没有看的是修改时间', async () => {
  const dir = await workspace();
  const file = join(dir, 'a.txt');
  await writeFile(file, 'x');
  const since = Date.now();

  const touched = await verifyEvidence([{ path: 'a.txt', check: 'changed' }], {
    getWorkspace: () => dir,
    since,
  });
  assert.equal(touched.ok, true, '刚写的文件算动过');

  // 把它的时间戳挪到很久以前：这回它没被这一轮动过。
  const old = new Date(since - 60 * 60 * 1000);
  await utimes(file, old, old);
  const untouched = await verifyEvidence([{ path: 'a.txt', check: 'changed' }], {
    getWorkspace: () => dir,
    since,
  });
  assert.equal(untouched.ok, false);
  assert.match(untouched.reason, /没有被改动过/);
});

test('核验：条数对不上就是没过', async () => {
  const dir = await workspace();
  const out = join(dir, 'out');
  await mkdir(out);
  await writeFile(join(out, '1.mp3'), 'x');
  await writeFile(join(out, '2.mp3'), 'x');
  assert.equal((await readdir(out)).length, 2);

  const ok = await verifyEvidence([{ path: 'out', check: 'count', count: 2 }], { getWorkspace: () => dir });
  assert.equal(ok.ok, true);

  const bad = await verifyEvidence([{ path: 'out', check: 'count', count: 3 }], { getWorkspace: () => dir });
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /只有 2 项/);
});

test('核验：相对路径按工作区解析，绝对路径按原样', async () => {
  const dir = await workspace();
  await writeFile(join(dir, 'a.txt'), 'x');
  const relative = await verifyEvidence([{ path: 'a.txt', check: 'exists' }], { getWorkspace: () => dir });
  assert.equal(relative.ok, true);

  const absolute = await verifyEvidence([{ path: join(dir, 'a.txt'), check: 'exists' }], {
    getWorkspace: () => tmpdir(),
  });
  assert.equal(absolute.ok, true);
});

test('核验：没有证据就不核', async () => {
  const out = await verifyEvidence([], { getWorkspace: () => '' });
  assert.equal(out.ok, true);
  assert.equal(out.checked, 0);
});

test('核验：好几处对不上，全都要说出来', async () => {
  const dir = await workspace();
  const bad = await verifyEvidence(
    [
      { path: 'x.txt', check: 'exists' },
      { path: 'y.txt', check: 'exists' },
    ],
    { getWorkspace: () => dir }
  );
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /x\.txt/);
  assert.match(bad.reason, /y\.txt/);
});

test('agent：模型说做完了，但东西不在，就当没做完', async () => {
  const dir = await workspace();
  const reply =
    '搞定了\n<<META>>{"emotion":"happy","mood":5,"memories":[],"evidence":[{"path":"out.mp3","check":"exists"}]}';
  const backend = createAgentBackend({
    fetchImpl: fakeFetch(reply),
    getTools: () => registryWithTool(),
    getGate: () => null,
    getWorkspace: () => dir,
  });
  const result = await backend.chat({
    messages: [{ role: 'user', content: '转一个视频' }],
    config: CONFIG,
    onDelta: () => {},
  });
  assert.equal(result.ok, false, '核验不过就不算做成');
  assert.match(result.text, /没能做完/);
  assert.match(result.text, /out\.mp3/);
  assert.match(result.reason, /找不到/);
  assert.equal(result.emotion, 'sad', '说了没做完，就别配一张高兴的脸');
  assert.equal(result.mood, 0);
});

test('agent：证据对得上，就照常算做成', async () => {
  const dir = await workspace();
  await writeFile(join(dir, 'out.mp3'), 'x');
  const reply =
    '搞定了\n<<META>>{"emotion":"happy","mood":5,"memories":[],"evidence":[{"path":"out.mp3","check":"exists"}]}';
  const backend = createAgentBackend({
    fetchImpl: fakeFetch(reply),
    getTools: () => registryWithTool(),
    getGate: () => null,
    getWorkspace: () => dir,
  });
  const result = await backend.chat({
    messages: [{ role: 'user', content: '转一个视频' }],
    config: CONFIG,
    onDelta: () => {},
  });
  assert.equal(result.ok, true);
  assert.equal(result.text, '搞定了');
  assert.equal(result.reason, '');
});

test('agent：没报证据就不受影响', async () => {
  const backend = createAgentBackend({
    fetchImpl: fakeFetch('搞定了\n<<META>>{"emotion":"happy","mood":5,"memories":[]}'),
    getTools: () => registryWithTool(),
    getGate: () => null,
  });
  const result = await backend.chat({
    messages: [{ role: 'user', content: '你好' }],
    config: CONFIG,
    onDelta: () => {},
  });
  assert.equal(result.ok, true);
  assert.equal(result.text, '搞定了');
});
