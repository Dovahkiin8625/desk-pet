import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_OFFSETS,
  TRIP_DURATION_MS,
  TRAVEL_DESTINATIONS,
  TRAVEL_ROADS,
  defaultTravelState,
  destinationById,
  destinationsByProvince,
  finishTrip,
  markIntroSpoken,
  pendingIntro,
  pendingPhoto,
  photoSchedule,
  recordPhoto,
  revealAllPhotos,
  provinceNames,
  pickDestination,
  provinceUnlocked,
  roadForDestination,
  sanitizeTravelState,
  startBlindBox,
  startTrip,
  startTripByProvince,
  travelNoteItems,
  tripStatus,
  unvisitedDestinations,
} from '../../src/shared/travel.js';

test('目的地覆盖三十四个省级单位', () => {
  const provinces = provinceNames();
  assert.equal(provinces.length, 34);
  for (const name of provinces) {
    assert.ok(destinationsByProvince(name).length >= 1, `${name} 没有目的地`);
  }
});

test('每个目的地都有简介、导览词与插画', () => {
  for (const dest of TRAVEL_DESTINATIONS) {
    assert.ok(dest.brief, `${dest.id} 没有简介`);
    assert.ok(dest.intros.length >= 2, `${dest.id} 的导览词太少`);
    assert.match(dest.image, /^\/assets\/travel\/art\/[\w-]+\.webp$/);
  }
});

test('出发两小时后才回来', () => {
  const r = startTrip(defaultTravelState(1000), 'hunan-zhangjiajie', 1000);
  assert.equal(r.ok, true);
  assert.equal(r.state.active.endsAt - r.state.active.startedAt, TRIP_DURATION_MS);
});

test('已经在路上就不给再出发', () => {
  const first = startTrip(defaultTravelState(1000), 'hunan-zhangjiajie', 1000);
  const second = startTrip(first.state, 'sichuan-jiuzhaigou', 2000);
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'busy');
});

test('不认识的地方不接', () => {
  const r = startTrip(defaultTravelState(1000), 'nowhere', 1000);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'unknown');
});

test('路上的几句话按时刻来，没到点不说话', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  assert.equal(pendingIntro(r.state, 0), null);
  const first = INTRO_OFFSETS[0];
  const intro = pendingIntro(r.state, first);
  assert.ok(intro);
  assert.equal(intro.index, 0);
  assert.equal(intro.line, destinationById('hunan-zhangjiajie').intros[0]);
});

test('同一句话不会讲两遍', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  const spoken = markIntroSpoken(r.state, 0);
  assert.equal(pendingIntro(spoken, INTRO_OFFSETS[0] + 1), null);
  assert.ok(pendingIntro(spoken, INTRO_OFFSETS[1] + 1));
});

test('拍照的时刻随机排开，彼此不挨着', () => {
  const offsets = photoSchedule(3, () => 0.5);
  assert.equal(offsets.length, 3);
  for (let i = 1; i < offsets.length; i += 1) {
    assert.ok(offsets[i] > offsets[i - 1]);
    assert.ok(offsets[i] - offsets[i - 1] > 5 * 60 * 1000);
  }
  assert.ok(offsets[0] > 0);
  assert.ok(offsets[offsets.length - 1] < TRIP_DURATION_MS);
});

test('没排到就不排', () => {
  assert.deepEqual(photoSchedule(0, () => 0.5), []);
});

test('照片到点了才算找到，没到点不算', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  const at = 30 * 60 * 1000;
  const planned = {
    ...r.state,
    active: { ...r.state.active, photoPlan: [{ url: '/a.jpg', source: 'https://img/a.jpg', title: '峰林', at }] },
  };
  assert.equal(pendingPhoto(planned, at - 1), null);
  const due = pendingPhoto(planned, at);
  assert.equal(due.url, '/a.jpg');
});

test('找到一张就翻篇，下一张等自己的时刻', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  let state = {
    ...r.state,
    active: {
      ...r.state.active,
      photoPlan: [
        { url: '/a.jpg', source: '', title: '', at: 1000 },
        { url: '/b.jpg', source: '', title: '', at: 2000 },
      ],
    },
  };
  state = recordPhoto(state, { url: '/a.jpg', at: 1000 });
  assert.equal(pendingPhoto(state, 1500), null);
  assert.equal(pendingPhoto(state, 2000).url, '/b.jpg');
});

test('旅行走完，剩下没到点的照片也都翻出来了', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  const state = {
    ...r.state,
    active: {
      ...r.state.active,
      photoPlan: [
        { url: '/a.jpg', source: '', title: '', at: 1000 },
        { url: '/b.jpg', source: '', title: '', at: 2000 },
      ],
    },
  };
  const all = revealAllPhotos(state);
  assert.equal(all.photos.length, 2);
  assert.equal(all.active.photoCount, 2);
  assert.deepEqual(all.active.photoIds, ['tp-hunan-zhangjiajie-1000', 'tp-hunan-zhangjiajie-2000']);
});

test('回来以后点亮省份并留下笔记', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  const note = {
    id: 'n-1',
    destinationId: 'hunan-zhangjiajie',
    province: '湖南',
    name: '张家界',
    title: '雾里的峰林',
    text: '正文',
    image: '/assets/travel/art/hunan-zhangjiajie.webp',
    photo: '',
    at: 100,
  };
  const done = finishTrip(r.state, TRIP_DURATION_MS, note);
  assert.equal(done.state.active, null);
  assert.equal(done.state.notes.length, 1);
  assert.equal(done.state.visited['湖南'].count, 1);
  assert.deepEqual(done.state.visited['湖南'].destinations, ['hunan-zhangjiajie']);
  assert.equal(done.state.trips.length, 1);
});

test('笔记进背包的「笔记」分类', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  const note = {
    id: 'n-1',
    destinationId: 'hunan-zhangjiajie',
    province: '湖南',
    name: '张家界',
    title: '雾里的峰林',
    text: '正文',
    image: '/assets/travel/art/hunan-zhangjiajie.webp',
    photo: '',
    at: 100,
  };
  const done = finishTrip(r.state, TRIP_DURATION_MS, note);
  const items = travelNoteItems(done.state);
  assert.equal(items.length, 1);
  assert.equal(items[0].key, 'note:n-1');
  assert.equal(items[0].category, 'note');
  assert.equal(items[0].label, '雾里的峰林');
  assert.equal(items[0].unlocked, true);
});

test('同一个地方去两次，次数会累加', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  const first = finishTrip(r.state, 1, null);
  const second = startTrip(first.state, 'hunan-zhangjiajie', 2);
  const done = finishTrip(second.state, 3, null);
  assert.equal(done.state.visited['湖南'].count, 2);
});

test('坏存档读出来还是合法的', () => {
  const s = sanitizeTravelState({
    active: { destinationId: 'nowhere', startedAt: 1 },
    trips: [{ destinationId: 'nowhere' }, { destinationId: 'hunan-zhangjiajie', startedAt: 1 }],
    visited: { 湖南: { count: 0, at: 5 }, 火星: { count: 2 } },
    notes: [{ id: 'n-1', destinationId: 'nowhere' }, { id: 'n-2', destinationId: 'hunan-zhangjiajie' }],
  });
  assert.equal(s.active, null);
  assert.equal(s.trips.length, 1);
  assert.equal(s.visited['湖南'].count, 1);
  assert.equal(s.visited['火星'], undefined);
  assert.equal(s.notes.length, 1);
});

test('行程状态给出还剩多久', () => {
  const r = startTrip(defaultTravelState(0), 'hunan-zhangjiajie', 0);
  const status = tripStatus(r.state, 60 * 60 * 1000);
  assert.equal(status.active, true);
  assert.equal(status.remaining, TRIP_DURATION_MS - 60 * 60 * 1000);
  assert.ok(status.ratio > 0.4 && status.ratio < 0.6);
});

test('未去过：全没解锁；去一部分：未全解锁；全去过：解锁完了', () => {
  const state = defaultTravelState(0);
  assert.equal(provinceUnlocked('湖南', state.visited), false);
  const list = destinationsByProvince('湖南');
  assert.deepEqual(
    unvisitedDestinations('湖南', state.visited).map((d) => d.id),
    list.map((d) => d.id),
  );

  const r1 = startTrip(state, list[0].id, 0);
  const first = finishTrip(r1.state, 1, null).state;
  assert.equal(provinceUnlocked('湖南', first.visited), false);
  assert.deepEqual(
    unvisitedDestinations('湖南', first.visited).map((d) => d.id),
    list.slice(1).map((d) => d.id),
  );

  let second = first;
  for (const d of list.slice(1)) {
    const r = startTrip(second, d.id, 2);
    second = finishTrip(r.state, 3, null).state;
  }
  assert.equal(provinceUnlocked('湖南', second.visited), true);
  assert.deepEqual(unvisitedDestinations('湖南', second.visited), []);
});

test('startTripByProvince 优先随机解锁省里还没去过的地点', () => {
  const orig = Math.random;
  Math.random = () => 0; // 总是选第一个候选
  try {
    const state = defaultTravelState(0);
    const list = destinationsByProvince('湖南');
    const r1 = startTripByProvince(state, '湖南', 0);
    assert.equal(r1.ok, true);
    assert.equal(r1.destination.id, list[0].id);

    let done = finishTrip(r1.state, 1, null).state;
    for (const d of list.slice(1)) {
      const r = startTripByProvince(done, '湖南', 2);
      assert.equal(r.destination.id, d.id);
      done = finishTrip(r.state, 3, null).state;
    }
    const allDone = done;
    const r3 = startTripByProvince(allDone, '湖南', 4);
    assert.equal(r3.ok, true);
    // 全都去过了就从全省里随机：第一个还是头一个（复刻游玩，次数不累加，只出发）
    assert.equal(r3.destination.id, list[0].id);
    assert.equal(allDone.visited['湖南'].count, list.length);
    assert.equal(r3.state.visited['湖南'].count, list.length);
  } finally {
    Math.random = orig;
  }
});

test('startTripByProvince 没景点的省不接', () => {
  const r = startTripByProvince(defaultTravelState(0), '火星', 0);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'none');
});

test('startBlindBox 随机选省再随机解锁地点', () => {
  const orig = Math.random;
  Math.random = () => 0; // 第一个省：北京；北京的第一个地点：故宫
  try {
    const r = startBlindBox(defaultTravelState(0), 0);
    assert.equal(r.ok, true);
    assert.equal(r.province, '北京');
    assert.equal(r.destination.id, 'beijing-gugong');
  } finally {
    Math.random = orig;
  }
});

test('pickDestination 能传入自定义随机', () => {
  const state = defaultTravelState(0);
  const list = destinationsByProvince('湖南');
  assert.equal(pickDestination('湖南', state.visited, () => 0).id, list[0].id);
  assert.equal(pickDestination('湖南', state.visited, () => 0.9).id, list[3].id);
});

test('路面底图：同一个地方每次都是同一条路', () => {
  assert.ok(TRAVEL_ROADS.length >= 3, '路得有几条');
  for (const road of TRAVEL_ROADS) {
    assert.ok(road.image.startsWith('/assets/travel/road/'), `${road.id} 的图不对`);
  }
  const a = roadForDestination('hunan-zhangjiajie');
  const b = roadForDestination('hunan-zhangjiajie');
  assert.deepEqual(a, b);
  assert.ok(TRAVEL_ROADS.includes(a), '配的路得在清单里');
});

test('路面底图：不同地方能配到不同的路', () => {
  const ids = TRAVEL_DESTINATIONS.map((d) => d.id);
  const used = new Set(ids.map((id) => roadForDestination(id)?.id));
  assert.ok(used.size >= 2, '别所有地方都一条路');
});
