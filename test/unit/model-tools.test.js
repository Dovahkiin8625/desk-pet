import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { folderOf, listCategories, moveClipToCategory } from '../../assets-tools/lib/categories.mjs';
import {
  addCategory,
  addClip,
  checkNewOutfitId,
  findClip,
  findOutfit,
  removeCategory,
  removeClip,
  setClipCategory,
  updateClip,
  validClipId,
  validOutfitId,
} from '../../assets-tools/lib/model.mjs';
import { listOutfitDirs } from '../../src/shared/outfits.js';
import {
  deleteActionVersion,
  listActionVersions,
  readActionVersion,
  saveActionVersion,
  setAction,
} from '../../assets-tools/lib/prompts.mjs';
import { VERSIONS_DIR } from '../../assets-tools/lib/paths.mjs';
import { applyOutfitImage } from '../../assets-tools/lib/apply.mjs';
import { addCandidate, removeCandidate, updateCandidate } from '../../assets-tools/lib/candidates.mjs';
import { listRecords, removeRecord, writeRecord } from '../../scripts/assets/models/lib/records.mjs';

const clips = [
  { id: 'idle-1', file: 'webm/1. 待机与呼吸/01_呼吸起伏.webm', label: '待机', category: '待机与呼吸' },
  { id: 'gift', file: 'webm/0.系统动作/01_双手奉上.webm', label: '送礼', category: '0.系统动作' },
];

test('类目表：内置在前，自定义的按声明顺序接在后面', () => {
  const list = listCategories(clips, ['睡觉']);
  const names = list.map((c) => c.name);
  assert.equal(names[0], '0.系统动作');
  assert.ok(names.includes('睡觉'));
  assert.equal(list.find((c) => c.name === '待机与呼吸').order, 1);
  assert.equal(list.find((c) => c.name === '睡觉').folder, '14. 睡觉');
});

test('类目表：清单里用了但没声明的类目也算数', () => {
  const list = listCategories([...clips, { id: 'x', category: '临时', file: 'webm/临时/x.webm' }], []);
  assert.ok(list.some((c) => c.name === '临时'));
});

test('类目名 → 素材文件夹名', () => {
  assert.equal(folderOf('待机与呼吸', clips, []), '1. 待机与呼吸');
  assert.equal(folderOf('0.系统动作', clips, []), '0.系统动作');
});

test('改类目：素材跟着搬到新文件夹', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'miya-cat-'));
  const miya = join(dir, 'miya');
  await mkdir(join(miya, 'default', 'webm', '1. 待机与呼吸'), { recursive: true });
  const from = join(miya, 'default', 'webm', '1. 待机与呼吸', '01_呼吸起伏.webm');
  await writeFile(from, 'x');
  const clip = { ...clips[0] };
  const next = await moveClipToCategory(clip, '困倦与放松', clips, [], ['default'], miya);
  assert.equal(next, 'webm/2. 困倦与放松/01_呼吸起伏.webm');
  await assert.rejects(rename(from, from), /ENOENT/);
});

test('服装：配置写在它自己的目录里', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'miya-outfit-'));
  const outfitDir = join(dir, 'default');
  await mkdir(outfitDir, { recursive: true });
  await writeFile(join(outfitDir, 'avatar-head.png'), 'x');

  // 目录里有约定的头像就算一套服装，缺的按约定补齐。
  let outfits = await listOutfitDirs(dir);
  assert.equal(outfits.length, 1);
  assert.equal(outfits[0].id, 'default');
  assert.equal(outfits[0].name, 'default');
  assert.equal(outfits[0].unlockLevel, 1);
  assert.equal(outfits[0].avatar, 'avatar-head.png');

  // 写上配置就按配置来。
  await writeFile(
    join(outfitDir, 'outfit.json'),
    JSON.stringify({ name: '米白毛衣', unlockLevel: 3, clothes: { zh: '毛衣', en: 'sweater' } }),
  );
  outfits = await listOutfitDirs(dir);
  assert.equal(outfits.length, 1);
  assert.equal(outfits[0].name, '米白毛衣');
  assert.equal(outfits[0].unlockLevel, 3);
  assert.equal(outfits[0].clothes.zh, '毛衣');

  // 既没有配置也没有约定的头像，就不是一套服装。
  await mkdir(join(dir, 'empty'), { recursive: true });
  outfits = await listOutfitDirs(dir);
  assert.equal(outfits.length, 1);

  await rm(dir, { recursive: true, force: true });
});

test('动作：加、改元信息、删', () => {
  const model = { outfits: [], clips: [], categories: [] };
  addClip(model, { id: 'idle-9', label: '新待机', category: '待机与呼吸' });
  assert.equal(model.clips.length, 1);
  updateClip(model, 'idle-9', { label: '待机九', loop: true });
  assert.equal(findClip(model, 'idle-9').label, '待机九');
  assert.equal(findClip(model, 'idle-9').loop, true);
  removeClip(model, 'idle-9');
  assert.equal(model.clips.length, 0);
});

test('删类目：连带这个类目下的动作一起删', () => {
  const model = { outfits: [], clips: [...clips], categories: [] };
  const removed = removeCategory(model, '待机与呼吸');
  assert.equal(removed.length, 1);
  assert.equal(model.clips.length, 1);
  assert.equal(model.clips[0].id, 'gift');
});

test('新增类目：声明一次就留着', () => {
  const model = { outfits: [], clips: [], categories: [] };
  addCategory(model, '睡觉');
  assert.deepEqual(model.categories, ['睡觉']);
  assert.throws(() => addCategory(model, '睡觉'), /已经有/);
});

test('新建服装：id 不合法或已经有这套就建不了', () => {
  const model = { outfits: [{ id: 'default' }] };
  assert.equal(checkNewOutfitId(model, 'new_outfit'), 'new_outfit');
  assert.throws(() => checkNewOutfitId(model, 'default'), /已经有/);
  assert.throws(() => checkNewOutfitId(model, 'Bad-Id'), /只能用/);
  assert.equal(validOutfitId('ok_1'), true);
  assert.equal(validOutfitId('Bad'), false);
});

test('新增动作：id 不合法或已经有这条就加不进去', () => {
  const model = { outfits: [], clips: [...clips], categories: [] };
  assert.equal(validClipId('idle-1'), true);
  assert.equal(validClipId('Bad Id'), false);
  assert.throws(() => addClip(model, { id: 'idle-1', label: '又一个' }), /已经有/);
  assert.throws(() => addClip(model, { id: 'Bad Id', label: '新的' }), /只能用/);
  assert.equal(model.clips.length, clips.length);
});

test('新增类目：空名字或者带路径符号的都不行', () => {
  const model = { outfits: [], clips: [], categories: [] };
  assert.throws(() => addCategory(model, '  '), /不能为空/);
  assert.throws(() => addCategory(model, 'a/b'), /不能有/);
});

test('新增候选：id 不合法或已经有这个就加不进去', () => {
  const spec = { candidates: [{ id: 'velvet' }] };
  assert.throws(() => addCandidate(spec, { id: 'velvet' }), /已经有/);
  assert.throws(() => addCandidate(spec, { id: 'Velvet-1' }), /只能用/);
  assert.equal(spec.candidates.length, 1);
});

test('改类目：清单里的文件跟着改', async () => {
  const model = { outfits: [], clips: [{ ...clips[0] }], categories: [] };
  await setClipCategory(model, 'idle-1', '0.系统动作');
  assert.equal(model.clips[0].category, '0.系统动作');
  assert.equal(model.clips[0].file, 'webm/0.系统动作/01_呼吸起伏.webm');
});

test('提示词：改一条动作', () => {
  const spec = { actions: {} };
  setAction(spec, 'idle-1', { zh: '她站着不动', en: 'She stands still' }, { zh: '很安静', en: 'Very quiet' });
  assert.equal(spec.actions['idle-1'].action.zh, '她站着不动');
  assert.equal(spec.actions['idle-1'].action.en, 'She stands still');
  setAction(spec, 'idle-1', { zh: '她换个重心', en: 'She shifts her weight' });
  assert.equal(spec.actions['idle-1'].sound.zh, '很安静');
});

test('候选：加、改、删', () => {
  const spec = { candidates: [] };
  addCandidate(spec, { id: 'velvet', name: '晚礼服', style: '华丽', source: 'miya_new', clothes: 'a gown' });
  assert.equal(spec.candidates.length, 1);
  updateCandidate(spec, 'velvet', { name: '午夜蓝' });
  assert.equal(spec.candidates[0].name, '午夜蓝');
  assert.equal(spec.candidates[0].style, '华丽');
  removeCandidate(spec, 'velvet');
  assert.equal(spec.candidates.length, 0);
});

test('应用服装图：已经有这套就不许再写进去', async () => {
  await assert.rejects(() => applyOutfitImage('nonexistent.png', { id: 'default' }), /已经有/);
});

test('版本快照：一个动作存一版，能列出来也能删掉', async () => {
  const id = 'test-version-snapshot';
  const dir = join(VERSIONS_DIR, 'prompts', id);
  await rm(dir, { recursive: true, force: true });
  const row = { version: 2, action: { zh: '她站着不动', en: 'She stands still' }, sound: { zh: '', en: '' } };
  const version = await saveActionVersion(id, row);
  const list = await listActionVersions(id);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, version.id);
  assert.equal(list[0].data.action.action.zh, '她站着不动');
  const read = await readActionVersion(id, version.id);
  assert.equal(read.action.version, 2);
  await deleteActionVersion(id, version.id);
  assert.equal((await listActionVersions(id)).length, 0);
  await rm(dir, { recursive: true, force: true });
});

test('生成记录：提示词与参数跟着产物一起存', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'miya-rec-'));
  await writeFile(join(dir, '20260101-101010.mp4'), 'x');
  await writeRecord(dir, '20260101-101010', { prompt: '她在呼吸', seed: 100000 });
  const list = await listRecords(dir, '.mp4');
  assert.equal(list.length, 1);
  assert.equal(list[0].meta.prompt, '她在呼吸');
  assert.equal(list[0].meta.seed, 100000);
  await removeRecord(dir, '20260101-101010.mp4');
  assert.equal((await listRecords(dir, '.mp4')).length, 0);
});
