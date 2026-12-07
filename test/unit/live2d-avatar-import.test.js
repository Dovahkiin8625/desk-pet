import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importModelDir, readMergedRegistry } from '../../src/main/live2dModels.js';

/** 摆一个够用的内置注册表目录。 */
async function makeRoot() {
  const root = await mkdtemp(join(tmpdir(), 'desk-pet-avatar-root-'));
  const dir = join(root, 'assets', 'models');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'index.json'), JSON.stringify({ models: [] }, null, 2));
  return root;
}

test('导入：形象目录里带 avatar.png 时注册表条目记着它', async () => {
  const src = await mkdtemp(join(tmpdir(), 'desk-pet-avatar-src-'));
  await mkdir(join(src, 'videos'), { recursive: true });
  await writeFile(join(src, 'videos', 'idle.webm'), Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  await writeFile(join(src, 'avatar.png'), Buffer.from([0x89, 0x50]));
  await writeFile(
    join(src, 'avatar.json'),
    JSON.stringify(
      {
        type: 'video',
        viewport: { width: 300, height: 560 },
        fit: { scale: 1, anchor: [0.5, 1], offset: [0, 0] },
        clips: [{ id: 'idle', file: 'videos/idle.webm', label: '待机', semantic: 'idle' }],
      },
      null,
      2,
    ),
  );
  const root = await makeRoot();
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-avatar-ud-'));

  const model = await importModelDir({ sourceDir: src, rootDir: root, userDataDir: userData });
  assert.equal(model.avatar, 'avatar.png');
  // 文件也真的拷过去了。
  assert.ok((await readdir(join(userData, 'models', model.id))).includes('avatar.png'));
  const registry = await readMergedRegistry(root, userData);
  assert.equal(registry.find((m) => m.id === model.id).avatar, 'avatar.png');
});

test('导入：目录里没有 avatar.png 时注册表条目不带头像', async () => {
  const src = await mkdtemp(join(tmpdir(), 'desk-pet-avatar-src2-'));
  await mkdir(join(src, 'videos'), { recursive: true });
  await writeFile(join(src, 'videos', 'idle.webm'), Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  await writeFile(
    join(src, 'avatar.json'),
    JSON.stringify(
      {
        type: 'video',
        viewport: { width: 300, height: 560 },
        fit: { scale: 1, anchor: [0.5, 1], offset: [0, 0] },
        clips: [{ id: 'idle', file: 'videos/idle.webm', label: '待机', semantic: 'idle' }],
      },
      null,
      2,
    ),
  );
  const root = await makeRoot();
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-avatar-ud2-'));

  const model = await importModelDir({ sourceDir: src, rootDir: root, userDataDir: userData });
  assert.equal(model.avatar, undefined);
});
