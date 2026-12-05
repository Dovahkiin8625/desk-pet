import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, mkdtemp, mkdir, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodePng } from '../../scripts/assets/lib/png.js';
import { importModelDir, readMergedRegistry } from '../../src/main/live2dModels.js';

const ROOT = process.cwd();

test('头像：内置 Miya 的注册表条目带着头像 png', async () => {
  const reg = JSON.parse(await readFile(join(ROOT, 'assets/models/index.json'), 'utf8'));
  const miya = reg.models.find((m) => m.id === 'miya');
  // 头像跟着第一套服装走。
  assert.equal(miya.avatar, 'default/avatar-head.png');
  assert.ok(existsSync(join(ROOT, 'assets/models/miya/default/avatar-head.png')));
});

test('头像：生成的头像是正方形 png', async () => {
  const { width, height } = decodePng(await readFile(join(ROOT, 'assets/models/miya/default/avatar-head.png')));
  assert.equal(width, height);
  assert.ok(width >= 128);
});

test('头像：没有绿边残留，中心是脸', async () => {
  const { width, height, data } = decodePng(
    await readFile(join(ROOT, 'assets/models/miya/default/avatar-head.png')),
  );
  // 任何一个像素都不该是「绿过头」的——绿幕没抠干净就会露绿毛刺。
  for (let i = 0; i < width * height; i++) {
    const s = i * 4;
    const r = data[s];
    const g = data[s + 1];
    const b = data[s + 2];
    assert.ok(
      !(g > r + 40 && g > b + 40),
      `第 ${i} 个像素还是绿的（${r},${g},${b}）`,
    );
  }
  // 中心是脸：不透明。
  const c = ((Math.floor(height / 2) * width) + Math.floor(width / 2)) * 4;
  assert.ok(data[c + 3] > 200, '中心应当是不透明的脸');
});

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
