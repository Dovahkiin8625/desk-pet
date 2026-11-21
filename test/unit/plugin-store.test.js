// test/unit/plugin-store.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPluginStore, PLUGIN_DATA_DIR } from '../../src/main/plugins/store.js';

/** 一个临时 userData 目录。 */
async function tempDir() {
  return mkdtemp(join(tmpdir(), 'desk-pet-store-'));
}

test('存进去再读出来', async () => {
  const dir = await tempDir();
  try {
    const store = createPluginStore(dir, 'demo');
    await store.set('greeting', '你好');
    assert.equal(await store.get('greeting'), '你好');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('没有的键：给 fallback', async () => {
  const dir = await tempDir();
  try {
    const store = createPluginStore(dir, 'demo');
    assert.equal(await store.get('nope', '默认'), '默认');
    assert.equal(await store.get('nope'), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('落在 userData/plugin-data 下，不在插件目录里', async () => {
  const dir = await tempDir();
  try {
    const store = createPluginStore(dir, 'demo');
    await store.set('a', 1);
    assert.equal(store.path, join(dir, PLUGIN_DATA_DIR, 'demo.json'));
    const text = await readFile(store.path, 'utf8');
    assert.deepEqual(JSON.parse(text), { a: 1 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('重新造一个 store：读的是同一份文件', async () => {
  const dir = await tempDir();
  try {
    await createPluginStore(dir, 'demo').set('a', 1);
    const again = createPluginStore(dir, 'demo');
    assert.equal(await again.get('a'), 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('文件读坏了：当成空的，不该起不来', async () => {
  const dir = await tempDir();
  try {
    const target = join(dir, PLUGIN_DATA_DIR);
    await mkdir(target, { recursive: true });
    await writeFile(join(target, 'demo.json'), '{ 这不是 JSON', 'utf8');
    const store = createPluginStore(dir, 'demo');
    assert.deepEqual(await store.all(), {});
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('remove：删一个键', async () => {
  const dir = await tempDir();
  try {
    const store = createPluginStore(dir, 'demo');
    await store.set('a', 1);
    await store.set('b', 2);
    await store.remove('a');
    assert.deepEqual(await store.all(), { b: 2 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('replace：整份覆盖', async () => {
  const dir = await tempDir();
  try {
    const store = createPluginStore(dir, 'demo');
    await store.set('a', 1);
    await store.replace({ c: 3 });
    assert.deepEqual(await store.all(), { c: 3 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('写盘是原子的：不会留下 0 字节的中间文件', async () => {
  const dir = await tempDir();
  try {
    const store = createPluginStore(dir, 'demo');
    await store.set('a', 1);
    // 落盘用的临时文件不该留下来
    const { readdir } = await import('node:fs/promises');
    const files = await readdir(join(dir, PLUGIN_DATA_DIR));
    assert.deepEqual(files, ['demo.json']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
