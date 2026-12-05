import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { folderOf, listCategories, moveClipToCategory } from '../../assets-tools/lib/categories.mjs';
import {
  addCategory,
  addClip,
  findClip,
  findOutfit,
  removeCategory,
  removeClip,
  removeOutfit,
  setClipCategory,
  updateClip,
  upsertOutfit,
} from '../../assets-tools/lib/model.mjs';
import { setAction } from '../../assets-tools/lib/prompts.mjs';
import { addCandidate, removeCandidate, updateCandidate } from '../../assets-tools/lib/candidates.mjs';
import { listRecords, removeRecord, writeRecord } from '../../scripts/assets/models/lib/records.mjs';
import { snapshot, listSnapshots, versionId } from '../../assets-tools/lib/store.mjs';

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

test('服装：登记、更新、删除', () => {
  const model = { outfits: [], clips: [] };
  upsertOutfit(model, { id: 'default', name: '米白毛衣', unlockLevel: 1, clothes: 'sweater' });
  assert.equal(model.outfits.length, 1);
  assert.equal(findOutfit(model, 'default').name, '米白毛衣');
  upsertOutfit(model, { id: 'default', name: '改过的', unlockLevel: 3 });
  assert.equal(model.outfits.length, 1);
  assert.equal(findOutfit(model, 'default').unlockLevel, 3);
  removeOutfit(model, 'default');
  assert.equal(model.outfits.length, 0);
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
  addCategory(model, '睡觉');
  assert.deepEqual(model.categories, ['睡觉']);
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
  const spec = { candidates: [], negatives: {} };
  addCandidate(spec, { id: 'velvet', name: '晚礼服', style: '华丽', source: 'miya_new', clothes: 'a gown' });
  assert.equal(spec.candidates.length, 1);
  updateCandidate(spec, 'velvet', { name: '午夜蓝' });
  assert.equal(spec.candidates[0].name, '午夜蓝');
  assert.equal(spec.candidates[0].style, '华丽');
  removeCandidate(spec, 'velvet');
  assert.equal(spec.candidates.length, 0);
});

test('版本快照：存一份能列出来', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'miya-ver-'));
  const version = await snapshot(dir, { a: 1 });
  const list = await listSnapshots(dir);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, version.id);
  assert.ok(versionId().match(/^\d{8}-\d{6}$/));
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
