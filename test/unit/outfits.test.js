import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readOutfits, readOutfitClips, outfitAssetUrl } from '../../src/main/outfits.js';
import { sanitizeSettings } from '../../src/main/settings.js';

const ROOT = process.cwd();
const CTX = { rootDir: ROOT, userDataDir: join(ROOT, '.tmp-outfits') };

/** 内置 Miya 的注册表条目。 */
async function miyaEntry() {
  const reg = JSON.parse(await readFile(join(ROOT, 'assets/models/index.json'), 'utf8'));
  const entry = reg.models.find((m) => m.id === 'miya');
  return { ...entry, base: '/assets/models', source: 'bundled' };
}

test('服装：模型目录下每个服装目录就是一套服装', async () => {
  const outfits = await readOutfits(await miyaEntry(), CTX);
  const entry = await miyaEntry();
  const manifest = JSON.parse(await readFile(join(ROOT,'assets/models/miya/avatar.json'),'utf8'));
  const dirs = await (await import('../../src/shared/outfits.js')).listOutfitDirs(join(ROOT,'assets/models/miya'));
  const playable = [];
  for(const item of dirs) {
    const available = await readOutfitClips(entry,item,CTX);
    if(available.length)playable.push(item.id);
  }
  assert.deepEqual(outfits.map(o=>o.id), playable);
  assert.equal(outfits[0].isDefault, true);
  assert.ok(outfits[0].name);
  assert.ok(manifest.clips.some(c=>c.id==='move-front'));
  // 每套服装都有自己的解锁等级：第一套永远能穿。
  assert.equal(outfits[0].unlockLevel, 1);
  for (const o of outfits) {
    assert.ok(o.dir, `${o.id} 少了目录`);
    // 图是相对服装目录的路径。
    assert.ok(!o.avatar.includes('/'), `${o.id} 的头像路径不该带目录`);
  }
});

test('服装：没有服装表的形象读出空表', async () => {
  const outfits = await readOutfits(
    { id: 'x', base: '/assets/models', manifest: 'x/avatar.json', source: 'bundled' },
    CTX,
  );
  assert.deepEqual(outfits, []);
});

test('服装：清单路径跑不出模型目录', async () => {
  const clips = await readOutfitClips(
    { id: 'x', base: '/assets/models', manifest: '../../package.json', source: 'bundled' },
    { id: 'default', dir: 'default' },
    CTX,
  );
  assert.deepEqual(clips, []);
});

test('服装：图地址拼在服装目录下面', async () => {
  const entry = await miyaEntry();
  // 图是相对服装目录的路径，目录是服装自己的目录名。
  const url = outfitAssetUrl(entry, { dir: 'default', avatar: 'avatar-head.png' }, 'avatar');
  assert.equal(url, '/assets/models/miya/default/avatar-head.png');
  assert.equal(outfitAssetUrl(entry, {}, 'avatar'), '');
});

test('服装：设置里存得住 outfit id', () => {
  assert.equal(sanitizeSettings({ outfitId: 'suit' }).outfitId, 'suit');
  // 空串合法：空串就是「穿第一套」。
  assert.equal(sanitizeSettings({ outfitId: '' }).outfitId, '');
  // 太长的不是 id，是路径。
  assert.equal(sanitizeSettings({ outfitId: 'x'.repeat(65) }).outfitId, '');
});
