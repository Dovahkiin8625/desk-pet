import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTravel } from '../../src/main/travel.js';
import {
  defaultTravelState,
  TRIP_DURATION_MS,
  travelNoteItems,
  travelPhotoItems,
} from '../../src/shared/travel.js';

/** 一个能跑的假存档：整个状态放在内存里。 */
function fakeStore() {
  const state = { travel: defaultTravelState(0) };
  return {
    state,
    getState: () => state,
    updateState: async (fn) => {
      const next = fn(state);
      state.travel = next.travel;
    },
  };
}

/** 联网的假实现：维基摘要、图片搜索与图片下载。 */
function fakeFetch() {
  return async (url) => {
    const href = String(url);
    if (href.includes('rest_v1/page/summary')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ title: '张家界', extract: '石英砂岩峰林。' }),
      };
    }
    if (href.includes('bing.com/images/async')) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          '<a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example.com/a.jpg&quot;,&quot;turl&quot;:&quot;https://ts.example.com/t.jpg&quot;,&quot;t&quot;:&quot;张家界风光&quot;}"></a>',
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => new Uint8Array(9000).buffer,
    };
  };
}

/** 起一趟去张家界的旅行，时钟归零。 */
async function tripToZhangjiajie(extra = {}) {
  const store = fakeStore();
  const said = [];
  let clock = 0;
  const dir = await mkdtemp(join(tmpdir(), 'miya-travel-'));
  const travel = createTravel({
    ...store,
    now: () => clock,
    userDataDir: dir,
    say: (text) => said.push(text),
    fetchImpl: fakeFetch(),
    getLlmConfig: async () => null,
    ...extra,
  });
  await travel.start('hunan-zhangjiajie');
  await travel.photosReady();
  return {
    store,
    said,
    dir,
    travel,
    setClock: (v) => {
      clock = v;
    },
  };
}

test('照片在出发时就搜好，到点了才算找到', async () => {
  const ctx = await tripToZhangjiajie();
  const plan = ctx.store.state.travel.active.photoPlan;
  assert.ok(plan.length >= 1);
  assert.ok(ctx.store.state.travel.photos.length === 0, '还没到点就不该有照片');

  ctx.setClock(plan[0].at);
  await ctx.travel.tick();
  const photos = ctx.store.state.travel.photos;
  assert.equal(photos.length, 1);
  assert.match(photos[0].url, /^\/__travel__\//);
  assert.equal(photos[0].place, '张家界');

  const items = travelPhotoItems(ctx.store.state.travel);
  assert.equal(items.length, 1);
  assert.equal(items[0].category, 'photo');
  assert.equal(items[0].image, photos[0].url);
  await rm(ctx.dir, { recursive: true, force: true });
});

test('没到点不翻出照片', async () => {
  const ctx = await tripToZhangjiajie();
  const plan = ctx.store.state.travel.active.photoPlan;
  ctx.setClock(plan[0].at - 1);
  await ctx.travel.tick();
  assert.equal(ctx.store.state.travel.photos.length, 0);
  await rm(ctx.dir, { recursive: true, force: true });
});

test('路上到点记一句当地的名句', async () => {
  const ctx = await tripToZhangjiajie();
  ctx.setClock(33 * 60 * 1000);
  await ctx.travel.tick();
  const quotes = ctx.store.state.travel.active.quotes;
  assert.equal(quotes.length, 1);
  assert.ok(quotes[0].text);
  assert.ok(quotes[0].source);
  assert.ok(ctx.said.some((s) => s.includes(quotes[0].text)));
  await rm(ctx.dir, { recursive: true, force: true });
});

test('回来时笔记带上照片、摘句和路上记下的几句', async () => {
  const ctx = await tripToZhangjiajie();
  ctx.setClock(33 * 60 * 1000);
  await ctx.travel.tick();
  ctx.setClock(TRIP_DURATION_MS + 1);
  await ctx.travel.tick();

  const note = ctx.store.state.travel.notes[0];
  assert.ok(note.photos.length >= 1);
  assert.ok(note.photos[0].url.startsWith('/__travel__/'));
  assert.equal(note.quotes.length, 1);
  assert.ok(note.lines.length >= 1);

  const item = travelNoteItems(ctx.store.state.travel)[0];
  assert.equal(item.category, 'note');
  assert.equal(item.photos.length, note.photos.length);
  assert.equal(item.quotes.length, 1);
  assert.ok(item.lines.length >= 1);
  await rm(ctx.dir, { recursive: true, force: true });
});

test('坏存档里的新字段也规整成合法的', async () => {
  const { sanitizeTravelState } = await import('../../src/shared/travel.js');
  const s = sanitizeTravelState(
    {
      active: {
        destinationId: 'hunan-zhangjiajie',
        startedAt: 1,
        endsAt: 2,
        introIndex: -3,
        photoCount: 'x',
        quoteCount: 2,
        photoIds: ['a', 5],
        lines: ['看雾', ''],
        quotes: [{ text: '一句', source: '出处' }, { source: '没有正文' }],
      },
      photos: [{ id: 'p1', url: '/__travel__/a.jpg' }, { id: 'p2' }],
    },
    0,
  );
  assert.equal(s.active.photoCount, 0);
  assert.equal(s.active.quoteCount, 2);
  assert.deepEqual(s.active.photoIds, ['a', '5']);
  assert.deepEqual(s.active.lines, ['看雾']);
  assert.deepEqual(s.active.quotes, [{ text: '一句', source: '出处' }]);
  assert.equal(s.photos.length, 1);
});
