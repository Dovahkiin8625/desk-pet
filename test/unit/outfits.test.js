import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readOutfits, outfitAssetUrl } from '../../src/main/outfits.js';
import { sanitizeSettings } from '../../src/main/settings.js';

const ROOT = process.cwd();
const CTX = { rootDir: ROOT, userDataDir: join(ROOT, '.tmp-outfits') };

/** 内置 Miya 的注册表条目。 */
async function miyaEntry() {
  const reg = JSON.parse(await readFile(join(ROOT, 'assets/models/index.json'), 'utf8'));
  const entry = reg.models.find((m) => m.id === 'miya');
  return { ...entry, base: '/assets/models', source: 'bundled' };
}

test('服装：模型级清单里读得出服装表', async () => {
  const outfits = await readOutfits(await miyaEntry(), CTX);
  assert.ok(outfits.length >= 2);
  assert.equal(outfits[0].id, 'default');
  assert.equal(outfits[0].name, '米白毛衣');
  // 每套服装都有自己的解锁等级：第一套永远能穿。
  assert.equal(outfits[0].unlockLevel, 1);
  for (const o of outfits) {
    assert.ok(o.dir, `${o.id} 少了目录`);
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
  const outfits = await readOutfits(
    { id: 'x', base: '/assets/models', manifest: '../../package.json', source: 'bundled' },
    CTX,
  );
  assert.deepEqual(outfits, []);
});

test('服装：图地址拼在形象目录下面', async () => {
  const entry = await miyaEntry();
  const url = outfitAssetUrl(entry, { avatar: 'default/avatar-head.png' }, 'avatar');
  assert.equal(url, '/assets/models/miya/default/avatar-head.png');
  // 写了形象 id 前缀也一样（注册表里两种写法都有）。
  const url2 = outfitAssetUrl(entry, { avatar: 'miya/default/avatar-head.png' }, 'avatar');
  assert.equal(url2, '/assets/models/miya/default/avatar-head.png');
  assert.equal(outfitAssetUrl(entry, {}, 'avatar'), '');
});

test('服装：设置里存得住 outfit id', () => {
  assert.equal(sanitizeSettings({ outfitId: 'suit' }).outfitId, 'suit');
  // 空串合法：空串就是「穿第一套」。
  assert.equal(sanitizeSettings({ outfitId: '' }).outfitId, '');
  // 太长的不是 id，是路径。
  assert.equal(sanitizeSettings({ outfitId: 'x'.repeat(65) }).outfitId, '');
});
