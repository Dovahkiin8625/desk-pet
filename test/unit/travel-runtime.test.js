import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTravel, parseNote, parsePlan } from '../../src/main/travel.js';
import { defaultTravelState, destinationsByProvince, TRIP_DURATION_MS } from '../../src/shared/travel.js';
import { defaultAffection } from '../../src/shared/affection.js';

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
    if (href.includes('img.example.com')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'image/jpeg' },
        arrayBuffer: async () => new Uint8Array(9000).buffer,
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

/** 模型那一次调用的假实现：回一段台词 JSON。 */
function fakeLlmFetch(content) {
  return async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content } }] }),
  });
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
  assert.deepEqual(store.state.travel.notes[0].photos, []);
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
  await travel.photosReady();
  clock = TRIP_DURATION_MS + 1;
  await travel.tick();
  const photo = store.state.travel.notes[0].photos[0].url;
  assert.match(photo, /^\/__travel__\/hunan-zhangjiajie-\d+-\d+\.jpg$/);
  const file = join(dir, 'travel-photos', photo.split('/').pop());
  assert.ok(existsSync(file), '照片没落盘');
  await rm(dir, { recursive: true, force: true });
});

test('模型写的台词：路上讲的就是它备好的那几句', async () => {
  const store = fakeStore();
  const said = [];
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: (text) => said.push(text),
    fetchImpl: fakeLlmFetch(
      JSON.stringify({
        lines: ['车窗外的山一座接一座', '路边的油菜花开得正闹', '有点饿了', '快到了吧'],
        quoteLeads: ['忽然想起一句：', '这里有句话：'],
      }),
    ),
    getLlmConfig: async () => ({
      apiKey: 'k',
      model: 'm',
      baseUrls: ['https://llm.test/v1'],
    }),
  });
  await travel.start('hunan-zhangjiajie');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(store.state.travel.active.plan.lines.length, 4);
  clock = 9 * 60 * 1000;
  await travel.tick();
  assert.ok(said.some((s) => s.includes('车窗外的山一座接一座')));
});

test('没有模型时也有话说：清单里的句子套上开场', async () => {
  const store = fakeStore();
  const said = [];
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: (text) => said.push(text),
    getLlmConfig: async () => null,
  });
  await travel.start('hunan-zhangjiajie');
  await new Promise((r) => setTimeout(r, 20));
  clock = 9 * 60 * 1000;
  await travel.tick();
  assert.ok(said.some((s) => s.includes('刚到张家界')));
});

test('路上捡到一件小玩意：进背包，也记进这一趟的手账', async () => {
  const state = { travel: defaultTravelState(0), affection: defaultAffection() };
  const store = {
    state,
    getState: () => state,
    updateState: async (fn) => {
      Object.assign(state, fn(state));
    },
  };
  const said = [];
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: (text) => said.push(text),
    getLlmConfig: async () => null,
    fetchImpl: fakeFetch(),
  });
  await travel.start('hunan-zhangjiajie');
  clock = 47 * 60 * 1000;
  await travel.tick();

  const found = state.affection.found;
  assert.equal(found.length, 1);
  assert.equal(found[0].place, '张家界');
  assert.ok(found[0].word.includes('张家界'));

  const trinkets = state.travel.active.trinkets;
  assert.equal(trinkets.length, 1);
  assert.equal(trinkets[0].place, '张家界');
  assert.ok(said.some((s) => s.includes('捡到了')));

  // 回来之后，这件小玩意写进旅行手账。
  clock = TRIP_DURATION_MS + 1;
  await travel.tick();
  const note = state.travel.notes[0];
  assert.equal(note.trinkets.length, 1);
  assert.equal(note.trinkets[0].place, '张家界');
});

test('中途结束：提前回家，留下一篇笔记', async () => {
  const store = fakeStore();
  const said = [];
  let clock = 0;
  let exp = 0;
  let affection = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: (text) => said.push(text),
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
  clock = 33 * 60 * 1000;
  await travel.tick();
  const r = await travel.cancel();
  assert.equal(r.ok, true);
  assert.equal(store.state.travel.active, null);
  assert.equal(store.state.travel.notes.length, 1);
  assert.equal(store.state.travel.notes[0].destinationId, 'hunan-zhangjiajie');
  assert.ok(exp > 0);
  assert.ok(affection > 0);
  assert.ok(said.some((s) => s.includes('回来')));
});

test('提前回家不点亮地图', async () => {
  const store = fakeStore();
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: () => {},
    addExp: async () => {},
    grantAffection: async () => {},
    fetchImpl: fakeFetch(),
    getLlmConfig: async () => null,
  });
  await travel.start('hunan-zhangjiajie');
  clock = 10 * 60 * 1000;
  await travel.cancel();
  assert.deepEqual(store.state.travel.visited, {});
});

test('待不满半小时不记笔记', async () => {
  const store = fakeStore();
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: () => {},
    addExp: async () => {},
    grantAffection: async () => {},
    fetchImpl: fakeFetch(),
    getLlmConfig: async () => null,
  });
  await travel.start('hunan-zhangjiajie');
  clock = 30 * 60 * 1000;
  await travel.cancel();
  assert.equal(store.state.travel.notes.length, 0);
});

test('走完一趟点亮地图上的这个省', async () => {
  const store = fakeStore();
  let clock = 0;
  const travel = createTravel({
    ...store,
    now: () => clock,
    say: () => {},
    addExp: async () => {},
    grantAffection: async () => {},
    fetchImpl: fakeFetch(),
    getLlmConfig: async () => null,
  });
  await travel.start('hunan-zhangjiajie');
  clock = TRIP_DURATION_MS + 1;
  await travel.tick();
  const visited = store.state.travel.visited;
  assert.ok(visited['湖南']);
  assert.ok(visited['湖南'].destinations.includes('hunan-zhangjiajie'));
});

test('不在路上时结束旅行没有结果', async () => {
  const store = fakeStore();
  const travel = createTravel({ ...store, now: () => 1000 });
  const r = await travel.cancel();
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'none');
});

test('模型给的台词拆成句子与开头', () => {
  const plan = parsePlan(
    '好的：\n```json\n{"lines":["一","二"],"quoteLeads":["想起一句："]}\n```',
    { name: '张家界' },
  );
  assert.deepEqual(plan.lines, ['一', '二']);
  assert.deepEqual(plan.quoteLeads, ['想起一句：']);
  assert.equal(parsePlan('没有 JSON', { name: '张家界' }), null);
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

test('选定省份出发：随机解锁该省一个地点', async () => {
  const store = fakeStore();
  const said = [];
  const travel = createTravel({
    ...store,
    now: () => 1000,
    say: (text) => said.push(text),
    rng: () => 0, // 总是选第一个候选地点
  });
  const r = await travel.startByProvince('湖南');
  assert.equal(r.ok, true);
  assert.equal(r.province, '湖南');
  assert.equal(r.destination.id, 'hunan-zhangjiajie');
  assert.ok(store.state.travel.active);
  assert.ok(said.some((s) => s.includes('张家界')));

  // 把这趟行程结束，张家界算去过，再次出发应优先去没去过的（凤凰古城）。
  store.state.travel.active = null;
  store.state.travel.visited['湖南'] = { count: 1, at: 1000, destinations: ['hunan-zhangjiajie'] };
  const r2 = await travel.startByProvince('湖南');
  assert.equal(r2.ok, true);
  assert.equal(r2.destination.id, 'hunan-fenghuang');

  // 全省都去过了：从全省里随机，算复刻游玩，只出发不结束，次数不变。
  store.state.travel.active = null;
  store.state.travel.visited['湖南'].destinations = destinationsByProvince('湖南').map((d) => d.id);
  const r3 = await travel.startByProvince('湖南');
  assert.equal(r3.ok, true);
  assert.equal(r3.destination.id, 'hunan-zhangjiajie');
  assert.equal(store.state.travel.visited['湖南'].count, 1);
});

test('选定省份出发：没有景点的省不接', async () => {
  const store = fakeStore();
  const travel = createTravel({ ...store, now: () => 1000, rng: () => 0 });
  const r = await travel.startByProvince('火星');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'none');
  assert.equal(store.state.travel.active, null);
});

test('盲盒出行：随机省份，随机地点', async () => {
  const store = fakeStore();
  const said = [];
  let calls = 0;
  const travel = createTravel({
    ...store,
    now: () => 1000,
    say: (text) => said.push(text),
    rng: () => {
      calls += 1;
      return 0; // 第一个省北京，北京的第一个地点故宫
    },
  });
  const r = await travel.startBlindBox();
  assert.equal(r.ok, true);
  assert.equal(r.province, '北京');
  assert.equal(r.destination.id, 'beijing-gugong');
  assert.equal(calls, 2);
  assert.ok(said.some((s) => s.includes('故宫')));
});
