import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTravel, parseNote } from '../../src/main/travel.js';
import { defaultTravelState, TRIP_DURATION_MS } from '../../src/shared/travel.js';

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

/** 联网的假实现：维基摘要与共享资源各给一条。 */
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
    if (href.includes('commons.wikimedia.org')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          query: {
            pages: {
              1: { title: 'Zhangjiajie.jpg', imageinfo: [{ thumburl: 'https://x/y.jpg', width: 1600 }] },
            },
          },
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    };
  };
}

test('出发以后状态里就有一趟行程', async () => {
  const store = fakeStore();
  const said = [];
  const travel = createTravel({
    ...store,
    now: () => 1000,
    say: (text) => said.push(text),
  });
  const r = await travel.start('hunan-zhangjiajie');
  assert.equal(r.ok, true);
  assert.ok(store.state.travel.active);
  assert.equal(store.state.travel.active.destinationId, 'hunan-zhangjiajie');
  assert.ok(said.some((s) => s.includes('张家界')));
});

test('在路上的时候讲一句当地的事', async () => {
  const store = fakeStore();
  const said = [];
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: (text) => said.push(text),
  });
  await travel.start('hunan-zhangjiajie');
  clock = 9 * 60 * 1000;
  await travel.tick();
  assert.equal(store.state.travel.active.introIndex, 1);
  assert.ok(said.some((s) => s.includes('雾在峰林之间')));
});

test('到点回来：留下笔记、给经验与好感度', async () => {
  const store = fakeStore();
  let clock = 0;
  let exp = 0;
  let affection = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    addExp: async (n) => {
      exp += n;
    },
    grantAffection: async (n) => {
      affection += n;
    },
    fetchImpl: fakeFetch(),
    getLlmConfig: async () => null,
  });
  await travel.start('hunan-zhangjiajie');
  clock = TRIP_DURATION_MS + 1;
  await travel.tick();
  const notes = store.state.travel.notes;
  assert.equal(notes.length, 1);
  assert.equal(notes[0].destinationId, 'hunan-zhangjiajie');
  assert.equal(notes[0].province, '湖南');
  assert.ok(notes[0].text);
  assert.equal(store.state.travel.active, null);
  assert.equal(store.state.travel.visited['湖南'].count, 1);
  assert.ok(exp > 0);
  assert.ok(affection > 0);
});

test('抓不到照片也不影响留下笔记', async () => {
  const store = fakeStore();
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    userDataDir: '',
    fetchImpl: async () => {
      throw new Error('没网');
    },
    getLlmConfig: async () => null,
  });
  await travel.start('sichuan-jiuzhaigou');
  clock = TRIP_DURATION_MS + 1;
  await travel.tick();
  assert.equal(store.state.travel.notes.length, 1);
  assert.equal(store.state.travel.notes[0].photo, '');
});

test('联网抓来的照片存进用户数据目录', async () => {
  const store = fakeStore();
  let clock = 0;
  const dir = await mkdtemp(join(tmpdir(), 'miya-travel-'));
  const travel = createTravel({
    ...store,
    now: () => clock,
    userDataDir: dir,
    fetchImpl: fakeFetch(),
    getLlmConfig: async () => null,
  });
  await travel.start('hunan-zhangjiajie');
  clock = TRIP_DURATION_MS + 1;
  await travel.tick();
  const photo = store.state.travel.notes[0].photo;
  assert.match(photo, /^\/__travel__\/hunan-zhangjiajie-\d+\.jpg$/);
  const file = join(dir, 'travel-photos', photo.split('/').pop());
  assert.ok(existsSync(file), '照片没落盘');
  await rm(dir, { recursive: true, force: true });
});

test('模型给的回复拆成标题与正文', () => {
  const dest = { name: '张家界' };
  assert.deepEqual(parseNote('雾里的峰林\n\n今天走了很久。', dest), {
    title: '雾里的峰林',
    text: '今天走了很久。',
  });
  assert.deepEqual(parseNote('一句话的笔记', dest), {
    title: '张家界的旅行笔记',
    text: '一句话的笔记',
  });
  assert.equal(parseNote('', dest), null);
});
