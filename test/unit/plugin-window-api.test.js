import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createPluginHost } from '../../src/main/plugins/host.js';

/**
 * 插件自己开窗口的那条路（`ctx.window`）。
 *
 * 窗口控制器要 Electron，跑不了；这一层测的是**宿主这一侧**：
 * 插件喊一声，宿主把该带的都带给窗口控制器。
 */

async function makePlugin(root, id, manifest, main) {
  const dir = join(root, 'plugins', id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'plugin.json'), JSON.stringify(manifest, null, 2), 'utf8');
  if (main) await writeFile(join(dir, 'main.js'), main, 'utf8');
  return dir;
}

function fakeAssistant() {
  return { todosView: () => ({ items: [], pending: 0, total: 0 }) };
}

/** 造一个宿主 + 一个会喊话的插件。 */
async function setup(manifest = { id: 'w', name: '窗口' }, main = null) {
  const root = await mkdtemp(join(tmpdir(), 'desk-pet-plugins-'));
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-userdata-'));
  await makePlugin(root, 'w', manifest, main ?? 'export default (ctx) => ({ page: () => null });');
  const host = await createPluginHost({
    rootDir: root,
    userDataDir: userData,
    assistant: fakeAssistant(),
    openSettings: () => {},
  });
  await host.load();
  return {
    host,
    root,
    userData,
    async cleanup() {
      await rm(root, { recursive: true, force: true });
      await rm(userData, { recursive: true, force: true });
    },
  };
}

test('ctx.window.open 把插件 id 与规格一起交给窗口控制器', async () => {
  const { host, cleanup } = await setup(
    { id: 'w', name: '窗口' },
    `export default function create(ctx) {
       return {
         page: () => null,
         openOne: (spec) => ctx.window.open(spec),
       };
     }`
  );
  try {
    const calls = [];
    host.attachWindows({
      openExtra: (pluginId, spec) => {
        calls.push({ pluginId, spec });
        return { ok: true, id: 'x1' };
      },
    });
    const record = host.get('w');
    const result = record.instance.openOne({ id: 'capture', page: 'pages/cap.html' });
    assert.deepEqual(calls, [
      { pluginId: 'w', spec: { id: 'capture', page: 'pages/cap.html' } },
    ]);
    assert.deepEqual(result, { ok: true, id: 'x1' });
  } finally {
    await cleanup();
  }
});

test('ctx.window.close 与 list 也走窗口控制器', async () => {
  const { host, cleanup } = await setup(
    { id: 'w', name: '窗口' },
    `export default function create(ctx) {
       return {
         page: () => null,
         closeOne: (winId) => ctx.window.close(winId),
         listAll: () => ctx.window.list(),
       };
     }`
  );
  try {
    const closed = [];
    host.attachWindows({
      close: (pluginId, winId) => {
        closed.push({ pluginId, winId });
        return { ok: true };
      },
      listWindows: () => [{ id: 'main', mode: 'window' }],
    });
    const record = host.get('w');
    record.instance.closeOne('capture');
    assert.deepEqual(closed, [{ pluginId: 'w', winId: 'capture' }]);
    assert.deepEqual(record.instance.listAll(), [{ id: 'main', mode: 'window' }]);
  } finally {
    await cleanup();
  }
});

test('窗口控制器还没接上时：ctx.window 各项都不炸', async () => {
  const { host, cleanup } = await setup(
    { id: 'w', name: '窗口' },
    `export default function create(ctx) {
       return {
         page: () => null,
         openOne: (spec) => ctx.window.open(spec),
         closeOne: (winId) => ctx.window.close(winId),
         listAll: () => ctx.window.list(),
       };
     }`
  );
  try {
    const record = host.get('w');
    assert.deepEqual(record.instance.openOne({}), { ok: false });
    assert.deepEqual(record.instance.closeOne('x'), { ok: false });
    assert.deepEqual(record.instance.listAll(), []);
  } finally {
    await cleanup();
  }
});

test('关掉插件：它的所有窗口一起关掉', async () => {
  const { host, cleanup } = await setup();
  try {
    const closed = [];
    host.attachWindows({
      closeAll: (pluginId) => {
        closed.push(pluginId);
        return { ok: true, closed: 3 };
      },
    });
    await host.setEnabled('w', false);
    assert.deepEqual(closed, ['w']);
  } finally {
    await cleanup();
  }
});

test('页面在不在：插件目录里的文件算数，跑到外面去的路径不算', async () => {
  const { host, root, cleanup } = await setup();
  try {
    await writeFile(join(root, 'plugins', 'w', 'pages', 'cap.html'), '<html></html>', 'utf8').catch(
      async () => {
        await mkdir(join(root, 'plugins', 'w', 'pages'), { recursive: true });
        await writeFile(join(root, 'plugins', 'w', 'pages', 'cap.html'), '<html></html>', 'utf8');
      }
    );
    assert.equal(host.pageExists('w', 'pages/cap.html'), true);
    assert.equal(host.pageExists('w', 'pages/nope.html'), false);
    // `..` 那种能跑到插件目录外面去：不算。
    assert.equal(host.pageExists('w', '../other/page.html'), false);
    assert.equal(host.pageExists('w', '/etc/passwd'), false);
  } finally {
    await cleanup();
  }
});
