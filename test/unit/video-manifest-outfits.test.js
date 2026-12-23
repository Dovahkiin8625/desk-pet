// 切换形象时，渲染层必须问「正在挂载的那个形象」的服装。
//
// 主进程要等回执才落盘 modelId：挂载新形象时落盘的 id 还是旧的，
// 按落盘的 id 问服装，屏幕上穿的就是上一个形象的衣服。
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadManifest } from '../../src/renderer/pet/manifest.js';

const REGISTRY = [
  { id: 'miya', name: 'Miya', type: 'video', manifest: 'miya/avatar.json', base: '/assets/models', source: 'bundled' },
  { id: 'miya2', name: 'Miya2', type: 'video', manifest: 'miya2/avatar.json', base: '/__models__', source: 'user' },
];

const OUTFITS = {
  miya: [{ id: 'silk', dir: 'miya/silk', clipBase: '/assets/models', source: 'bundled' }],
  miya2: [{ id: 'gothic_lolita', dir: 'miya2/gothic_lolita', clipBase: '/__models__', source: 'bundled' }],
};

const CLIPS = [{ id: 'idle-1', file: 'webm/idle.webm', label: '待机' }];

/** 摆一个够用的渲染层环境：主进程只按**问它的那个形象**回答。 */
function stubRenderer() {
  const calls = [];
  globalThis.window = {
    pet: {
      outfitInfos: async (modelId) => {
        calls.push({ name: 'outfitInfos', modelId });
        return OUTFITS[modelId] || [];
      },
      outfitInfo: async (outfitId, modelId) => {
        calls.push({ name: 'outfitInfo', outfitId, modelId });
        return (OUTFITS[modelId] || []).find((o) => o.id === outfitId) || null;
      },
      outfitClips: async (outfitId, modelId) => {
        calls.push({ name: 'outfitClips', outfitId, modelId });
        return (OUTFITS[modelId] || []).some((o) => o.id === outfitId) ? CLIPS : [];
      },
    },
  };
  globalThis.fetch = async (url) => {
    const id = String(url).split('/').filter(Boolean).find((seg) => seg in OUTFITS);
    return {
      ok: true,
      json: async () => ({
        id,
        name: id,
        type: 'video',
        clips: [{ id: 'idle-1', file: 'webm/idle.webm', label: '待机', semantic: 'idle', loop: true }],
      }),
    };
  };
  return calls;
}

test('挂载 miya2：服装与素材位置都来自 miya2，问的也是 miya2', async (t) => {
  const calls = stubRenderer();
  t.after(() => { delete globalThis.window; delete globalThis.fetch; });

  const manifest = await loadManifest('miya2', REGISTRY);

  assert.equal(manifest.id, 'miya2');
  assert.equal(manifest.outfit, 'gothic_lolita');
  assert.equal(manifest.dir, 'miya2/gothic_lolita');
  assert.equal(manifest.clipBase, '/__models__');
  assert.ok(calls.length > 0);
  for (const call of calls) assert.equal(call.modelId, 'miya2');
});

test('挂载 miya：不会拿到 miya2 的服装', async (t) => {
  const calls = stubRenderer();
  t.after(() => { delete globalThis.window; delete globalThis.fetch; });

  const manifest = await loadManifest('miya', REGISTRY);

  assert.equal(manifest.id, 'miya');
  assert.equal(manifest.outfit, 'silk');
  assert.equal(manifest.dir, 'miya/silk');
  assert.equal(manifest.clipBase, '/assets/models');
  for (const call of calls) assert.equal(call.modelId, 'miya');
});

test('指定要穿的服装时，问的也是正在挂载的那个形象', async (t) => {
  const calls = stubRenderer();
  t.after(() => { delete globalThis.window; delete globalThis.fetch; });

  const manifest = await loadManifest('miya', REGISTRY, { outfitId: 'silk' });

  assert.equal(manifest.outfit, 'silk');
  assert.deepEqual(
    calls.find((c) => c.name === 'outfitInfo'),
    { name: 'outfitInfo', outfitId: 'silk', modelId: 'miya' },
  );
});
