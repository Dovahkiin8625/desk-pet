// 视频形象（type: 'video'）：清单解析、校验、导入。
//
// 视频形象 = avatar.json + 被引用到的视频文件。
// 缺失的视频条目不该让整个形象导不进去，但用户必须看得见缺了什么；
// 没有一条可用视频才算失败。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  scanModelDirs,
  importModelDir,
  readMergedRegistry,
} from '../../src/main/live2dModels.js';
import {
  normalizeClipList,
  deriveVideoMotions,
  buildClipSection,
  sanitizeReportedClips,
  parseClipDirs,
} from '../../src/shared/video.js';

/** 摆一个够用的内置注册表目录（根目录里要有 assets/models/index.json）。 */
async function makeRoot() {
  const root = await mkdtemp(join(tmpdir(), 'desk-pet-video-root-'));
  const dir = join(root, 'assets', 'models');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'index.json'), JSON.stringify({ models: [] }, null, 2));
  return root;
}

/** 摆一个视频形象目录：avatar.json + 若干假视频。 */
async function makeVideoAvatarDir(avatar, files = ['videos/idle.webm']) {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-video-'));
  await mkdir(join(dir, 'videos'), { recursive: true });
  for (const f of files) {
    await writeFile(join(dir, f), Buffer.from([0x1a, 0x45, 0xdf, 0xa3])); // webm 魔数
  }
  await writeFile(join(dir, 'avatar.json'), JSON.stringify(avatar, null, 2));
  return dir;
}

/**
 * 摆一个 miya 格式的视频形象目录：avatar.json + 服装子目录。
 *
 * outfits: { <目录名>: { name?, config?, files?: ['webm/…'], images?: ['avatar-head.png'] } }
 */
async function makeOutfitVideoDir({ avatar, outfits }) {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-video-outfit-'));
  await writeFile(join(dir, 'avatar.json'), JSON.stringify(avatar, null, 2));
  for (const [id, spec] of Object.entries(outfits)) {
    const outfitDir = join(dir, id);
    await mkdir(outfitDir, { recursive: true });
    if (spec.config !== false) {
      const config = { id, name: spec.name || id, ...(spec.config || {}) };
      await writeFile(join(outfitDir, 'outfit.json'), JSON.stringify(config, null, 2));
    }
    for (const f of spec.files || []) {
      const abs = join(outfitDir, f);
      await mkdir(dirname(abs), { recursive: true });
      await writeFile(abs, Buffer.from([0x1a, 0x45, 0xdf, 0xa3])); // webm 魔数
    }
    for (const f of spec.images || []) {
      await writeFile(join(outfitDir, f), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    }
  }
  return dir;
}

const BASE_AVATAR = {
  type: 'video',
  viewport: { width: 300, height: 560 },
  fit: { scale: 1.0, anchor: [0.5, 1.0], offset: [0, 0] },
  clips: [
    { id: 'idle', file: 'videos/idle.webm', label: '待机', category: 'idle', loop: true, semantic: 'idle' },
  ],
};

/** miya 那种：clips 是模板，file 相对每套服装目录。 */
const OUTFIT_AVATAR = {
  ...BASE_AVATAR,
  name: 'Miya 复制',
  clips: [
    { id: 'idle-1', file: 'webm/1. 平静/01_呼吸.webm', label: '待机（呼吸）', semantic: 'idle', loop: true },
    { id: 'laugh', file: 'webm/7. 情绪/01_大笑.webm', label: '开怀大笑' },
  ],
};

test('normalizeClipList：保留合法的、剔除重复 id 的', () => {
  const { clips } = normalizeClipList([
    { id: 'idle', file: 'a.webm', semantic: 'idle' },
    { id: 'idle', file: 'b.webm' },
    { id: '', file: 'c.webm' },
    '垃圾条目',
  ]);
  assert.equal(clips.length, 1);
  assert.equal(clips[0].file, 'a.webm');
});

test('normalizeClipList：情绪类的 semantic 键（应用不认）被丢弃，条目退回点播可见', () => {
  const { clips } = normalizeClipList([
    { id: 'a', file: 'a.webm', semantic: 'smile' },
    { id: 'b', file: 'b.webm', semantic: 'angry' },
    { id: 'c', file: 'c.webm', semantic: 'happy' },
    { id: 'd', file: 'd.webm', semantic: 'dance' },
  ]);
  assert.equal(clips[0].semantic, undefined);
  assert.equal(clips[1].semantic, undefined);
  assert.equal(clips[2].semantic, undefined);
  assert.equal(clips[3].semantic, undefined);
});

test('normalizeClipList：四个交互语义键都允许绑定多条组成池', () => {
  const { clips } = normalizeClipList([
    { id: 'idle-1', file: 'a.webm', semantic: 'idle' },
    { id: 'idle-2', file: 'b.webm', semantic: 'idle' },
    { id: 'head-1', file: 'c.webm', semantic: 'tapHead' },
    { id: 'head-2', file: 'd.webm', semantic: 'tapHead' },
    { id: 'body-1', file: 'e.webm', semantic: 'tapBody' },
    { id: 'body-2', file: 'f.webm', semantic: 'tapBody' },
    { id: 'drag-1', file: 'g.webm', semantic: 'drag' },
    { id: 'drag-2', file: 'h.webm', semantic: 'drag' },
  ]);
  assert.deepEqual(clips.filter((c) => c.semantic === 'idle').map((c) => c.id), ['idle-1', 'idle-2']);
  assert.deepEqual(clips.filter((c) => c.semantic === 'tapHead').map((c) => c.id), ['head-1', 'head-2']);
  assert.deepEqual(clips.filter((c) => c.semantic === 'tapBody').map((c) => c.id), ['body-1', 'body-2']);
  assert.deepEqual(clips.filter((c) => c.semantic === 'drag').map((c) => c.id), ['drag-1', 'drag-2']);
});

test('normalizeClipList：应用不认的语义键被丢弃，条目退回菜单/点播可见', () => {
  const { clips } = normalizeClipList([
    { id: 'a', file: 'a.webm', semantic: 'tapHead' },
    { id: 'b', file: 'b.webm', semantic: 'tapHead' },
    { id: 'c', file: 'c.webm', semantic: 'swing' },
  ]);
  assert.equal(clips[0].semantic, 'tapHead');
  assert.equal(clips[1].semantic, 'tapHead');
  assert.equal(clips[2].semantic, undefined);
});

test('parseClipDirs：目录名剥掉序号，最多三级', () => {
  assert.deepEqual(
    parseClipDirs('webm/2. 欢快/1. 开怀大笑/01_开怀大笑.webm'),
    [{ order: 2, name: '欢快' }, { order: 1, name: '开怀大笑' }],
  );
  // 没有序号的目录名照用，order 为 null。
  assert.deepEqual(parseClipDirs('webm/待机/a.webm'), [{ order: null, name: '待机' }]);
  // 超过三级只留前三级。
  assert.equal(parseClipDirs('webm/1/2/3/4/a.webm').length, 3);
  // 畸形路径不抛错。
  assert.deepEqual(parseClipDirs('a.webm'), []);
  assert.deepEqual(parseClipDirs(''), []);
  assert.deepEqual(parseClipDirs(null), []);
});

test('deriveVideoMotions：语义键映射到 group，菜单组名用 id；多条同语义组成池', () => {
  const { motions, motionGroups, motionNames } = deriveVideoMotions([
    { id: 'idle-1', file: 'a.webm', label: '待机', semantic: 'idle' },
    { id: 'idle-2', file: 'b.webm', label: '待机2', semantic: 'idle' },
    { id: 'laugh', file: 'c.webm', label: '大笑' },
  ]);
  assert.deepEqual(motions, { idle: { group: 'idle-1', index: 0, pool: ['idle-1', 'idle-2'] } });
  assert.deepEqual(motionGroups, { 'idle-1': 1, 'idle-2': 1, laugh: 1 });
  assert.deepEqual(motionNames.laugh, ['大笑']);
});

test('buildClipSection：按目录层级分组列出 id 与 label', () => {
  const section = buildClipSection([
    { id: 'idle-1', label: '待机（呼吸）', dirs: [{ order: 1, name: '平静' }, { order: 1, name: '待机与呼吸' }], semantic: 'idle' },
    { id: 'laugh', label: '开怀大笑', dirs: [{ order: 2, name: '欢快' }, { order: 1, name: '开怀大笑' }] },
    { id: 'greet', label: '挥手打招呼', dirs: [{ order: 3, name: '亲昵' }, { order: 3, name: '问候礼仪' }] },
  ]);
  assert.match(section, /你能做出的动作/);
  assert.match(section, /<id>/);
  assert.match(section, /平静 · 待机与呼吸：idle-1=待机（呼吸）/);
  assert.match(section, /欢快 · 开怀大笑：laugh=开怀大笑/);
  assert.match(section, /亲昵 · 问候礼仪：greet=挥手打招呼/);
  // 目录按清单里的先后顺序输出。
  assert.ok(section.indexOf('平静 · 待机与呼吸：') < section.indexOf('欢快 · 开怀大笑：'));
  assert.ok(section.indexOf('欢快 · 开怀大笑：') < section.indexOf('亲昵 · 问候礼仪：'));
});

test('buildClipSection：空清单返回空串', () => {
  assert.equal(buildClipSection([]), '');
  assert.equal(buildClipSection(null), '');
});

test('sanitizeReportedClips：去重、限长、目录与语义校验', () => {
  const out = sanitizeReportedClips([
    { id: ' a ', label: ' 待机 ', dirs: [{ order: 1, name: '平静' }], semantic: 'idle', loop: true },
    { id: 'a', label: '重复', dirs: [{ order: 1, name: '平静' }] },
    { id: 'x', label: 'q', dirs: [{ order: 9, name: '坏的' }, { order: null, name: '' }], semantic: 'happy' },
    '垃圾',
    { id: '', label: '空 id' },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].id, 'a');
  assert.equal(out[0].label, '待机');
  assert.equal(out[0].semantic, 'idle');
  assert.equal(out[0].loop, true);
  assert.deepEqual(out[0].dirs, [{ order: 1, name: '平静' }]);
  // 目录层最多三级，空名字丢掉；应用不认的语义（含情绪键）丢弃。
  assert.deepEqual(out[1].dirs, [{ order: 9, name: '坏的' }]);
  assert.equal(out[1].semantic, '');
});

test('视频目录被识别为视频形象', async () => {
  const dir = await makeVideoAvatarDir(BASE_AVATAR);
  const scan = await scanModelDirs(dir);
  assert.equal(scan.mode, 'single');
  await rm(dir, { recursive: true, force: true });
});

test('avatar.json 的 type 不是 video：给出可读的原因', async () => {
  const dir = await makeVideoAvatarDir({ ...BASE_AVATAR, type: 'live2d' });
  const scan = await scanModelDirs(dir);
  assert.equal(scan.mode, 'foreign');
  assert.match(scan.foreignDirs[0].reason, /type/);
  await rm(dir, { recursive: true, force: true });
});

test('导入：缺失的视频被跳过并报警告，其余照常导入', async () => {
  const dir = await makeVideoAvatarDir(
    {
      ...BASE_AVATAR,
      clips: [
        { id: 'idle', file: 'videos/idle.webm', label: '待机', category: 'idle', loop: true, semantic: 'idle' },
        { id: 'laugh', file: 'videos/laugh.webm', label: '大笑', category: 'emotion' },
        { id: 'todo', file: null, label: '还没做', category: 'action' },
      ],
    },
    ['videos/idle.webm'],
  );
  const root = await makeRoot();
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-video-ud-'));

  const model = await importModelDir({ sourceDir: dir, rootDir: root, userDataDir: userData });
  assert.equal(model.type, 'video');
  assert.ok(model.warnings.some((w) => w.includes('大笑')));
  assert.ok(model.warnings.some((w) => w.includes('还没做')));

  const modelDir = join(userData, 'models', model.id);
  const files = await readdir(modelDir);
  assert.deepEqual(files.sort(), ['avatar.json', 'videos']);

  const pet = JSON.parse(await readFile(join(modelDir, 'avatar.json'), 'utf8'));
  assert.equal(pet.type, 'video');
  assert.deepEqual(
    pet.clips.map((c) => c.id),
    ['idle'],
  );
  // 被跳过的视频没有拷进来。
  const registry = await readMergedRegistry(root, userData);
  assert.equal(registry.length, 1);
  assert.equal(registry[0].type, 'video');
  assert.equal(registry[0].manifest, `${model.id}/avatar.json`);

  await rm(dir, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
  await rm(userData, { recursive: true, force: true });
});

test('导入：一条可用视频都没有 → 失败且不写注册表', async () => {
  const dir = await makeVideoAvatarDir(
    {
      ...BASE_AVATAR,
      clips: [{ id: 'todo', file: null, label: '还没做', category: 'action' }],
    },
    [],
  );
  const root = await makeRoot();
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-video-ud-'));

  await assert.rejects(
    importModelDir({ sourceDir: dir, rootDir: root, userDataDir: userData }),
    /没有任何可用的视频/,
  );
  const registry = await readMergedRegistry(root, userData);
  assert.equal(registry.length, 0);

  await rm(dir, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
  await rm(userData, { recursive: true, force: true });
});

test('导入：越出目录的路径被拒绝（不外泄文件）', async () => {
  const dir = await makeVideoAvatarDir(
    {
      ...BASE_AVATAR,
      clips: [{ id: 'evil', file: '../outside.webm', label: '越界', category: 'action' }],
    },
    [],
  );
  const root = await makeRoot();
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-video-ud-'));

  await assert.rejects(
    importModelDir({ sourceDir: dir, rootDir: root, userDataDir: userData }),
    /没有任何可用的视频/,
  );

  await rm(dir, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
  await rm(userData, { recursive: true, force: true });
});

test('导入：miya 格式的服装目录（avatar.json + <服装>/webm）', async () => {
  const dir = await makeOutfitVideoDir({
    avatar: OUTFIT_AVATAR,
    outfits: {
      silk: {
        name: '丝绸',
        files: ['webm/1. 平静/01_呼吸.webm', 'webm/7. 情绪/01_大笑.webm'],
        images: ['avatar-head.png', 'avatar-full.png', 'outfit-thumb.png', 'island.gait'],
      },
      // 这套缺待机视频：只导入它有的那条，并在警告里点名。
      gothic: {
        name: '哥特',
        files: ['webm/7. 情绪/01_大笑.webm'],
        images: ['avatar-head.png'],
      },
    },
  });
  const root = await makeRoot();
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-video-ud-'));

  const model = await importModelDir({ sourceDir: dir, rootDir: root, userDataDir: userData });
  assert.equal(model.type, 'video');
  assert.ok(model.warnings.some((w) => w.includes('哥特') && w.includes('缺 1 条动作视频')));

  const modelDir = join(userData, 'models', model.id);
  // 动作清单是模板：缺片的条目不在清单里删，运行时按服装过滤。
  const pet = JSON.parse(await readFile(join(modelDir, 'avatar.json'), 'utf8'));
  assert.equal(pet.type, 'video');
  assert.deepEqual(pet.clips.map((c) => c.id), ['idle-1', 'laugh']);

  // 服装目录连同配置、图、岛上参数一起复制。
  for (const f of [
    'silk/outfit.json',
    'silk/avatar-head.png',
    'silk/avatar-full.png',
    'silk/outfit-thumb.png',
    'silk/island.gait',
    'silk/webm/1. 平静/01_呼吸.webm',
    'silk/webm/7. 情绪/01_大笑.webm',
    'gothic/outfit.json',
    'gothic/avatar-head.png',
    'gothic/webm/7. 情绪/01_大笑.webm',
  ]) {
    await access(join(modelDir, f));
  }
  // 这套服装里没有的视频不复制。
  await assert.rejects(access(join(modelDir, 'gothic/webm/1. 平静/01_呼吸.webm')));

  const registry = await readMergedRegistry(root, userData);
  assert.equal(registry.length, 1);
  assert.equal(registry[0].type, 'video');
  assert.equal(registry[0].manifest, `${model.id}/avatar.json`);

  await rm(dir, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
  await rm(userData, { recursive: true, force: true });
});

test('导入：服装目录里一条可用视频都没有 → 失败且不写注册表', async () => {
  const dir = await makeOutfitVideoDir({
    avatar: OUTFIT_AVATAR,
    outfits: {
      empty: { name: '空衣服', files: [], images: ['avatar-head.png'] },
    },
  });
  const root = await makeRoot();
  const userData = await mkdtemp(join(tmpdir(), 'desk-pet-video-ud-'));

  await assert.rejects(
    importModelDir({ sourceDir: dir, rootDir: root, userDataDir: userData }),
    /没有任何可用的视频/,
  );
  const registry = await readMergedRegistry(root, userData);
  assert.equal(registry.length, 0);

  await rm(dir, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
  await rm(userData, { recursive: true, force: true });
});
