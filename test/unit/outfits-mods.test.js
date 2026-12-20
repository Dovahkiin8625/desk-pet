import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readOutfits, readOutfitClips, outfitAssetUrl } from '../../src/main/outfits.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const ENTRY = {
  id: 'miya',
  base: '/assets/models',
  manifest: 'miya/avatar.json',
  source: 'bundled',
};

/** 造一套服装包：<modRoot>/miya/<id>/outfit.json + 素材。 */
async function makeMod(modRoot, id, { clipFile = 'webm/1. 平静/1. 待机与呼吸/01_呼吸起伏.webm' } = {}) {
  const dir = join(modRoot, 'miya', id);
  await mkdir(join(dir, dirname(clipFile)), { recursive: true });
  await writeFile(join(dir, clipFile), 'x');
  await writeFile(
    join(dir, 'outfit.json'),
    JSON.stringify({ id, name: '测试服装', unlockLevel: 3, avatar: 'avatar-head.png' }),
    'utf8',
  );
  return dir;
}

test('服装包：装上就出现在服装列表里', async () => {
  const modRoot = await mkdtemp(join(tmpdir(), 'miya-mods-'));
  try {
    await makeMod(modRoot, 'bunny_hoodie');
    const ctx = { rootDir: ROOT, userDataDir: modRoot, modRoot };
    const outfits = await readOutfits(ENTRY, ctx);
    const mod = outfits.find((o) => o.id === 'bunny_hoodie');
    assert.ok(mod, '服装包应该出现在列表里');
    assert.equal(mod.source, 'mod');
    assert.equal(mod.unlockLevel, 3);
    // 内置的那几套照旧在列表里（开发态素材都在）。
    assert.ok(outfits.some((o) => o.isDefault && o.source === 'bundled'));
  } finally {
    await rm(modRoot, { recursive: true, force: true });
  }
});

test('服装包：动作按包里实际存在的文件过滤', async () => {
  const modRoot = await mkdtemp(join(tmpdir(), 'miya-mods-'));
  try {
    await makeMod(modRoot, 'bunny_hoodie');
    const ctx = { rootDir: ROOT, userDataDir: modRoot, modRoot };
    const outfits = await readOutfits(ENTRY, ctx);
    const mod = outfits.find((o) => o.id === 'bunny_hoodie');
    const clips = await readOutfitClips(ENTRY, mod, ctx);
    assert.equal(clips.length, 1);
    assert.equal(clips[0].id, 'idle-1');
  } finally {
    await rm(modRoot, { recursive: true, force: true });
  }
});

test('服装包：素材 URL 走自己的虚拟根', async () => {
  const modRoot = await mkdtemp(join(tmpdir(), 'miya-mods-'));
  try {
    await makeMod(modRoot, 'bunny_hoodie');
    const ctx = { rootDir: ROOT, userDataDir: modRoot, modRoot };
    const outfits = await readOutfits(ENTRY, ctx);
    const mod = outfits.find((o) => o.id === 'bunny_hoodie');
    assert.equal(outfitAssetUrl(ENTRY, mod, 'avatar'), '/__outfits__/miya/bunny_hoodie/avatar-head.png');
    const bundled = outfits.find((o) => o.isDefault && o.source === 'bundled');
    assert.equal(
      outfitAssetUrl(ENTRY, bundled, 'avatar'),
      '/assets/models/miya/' + bundled.dir + '/avatar-head.png',
    );
  } finally {
    await rm(modRoot, { recursive: true, force: true });
  }
});
