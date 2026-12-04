import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_OFFSETS,
  TRIP_DURATION_MS,
  TRAVEL_DESTINATIONS,
  defaultTravelState,
  destinationById,
  destinationsByProvince,
  finishTrip,
  markIntroSpoken,
  pendingIntro,
  provinceNames,
  sanitizeTravelState,
  startTrip,
  travelNoteItems,
  tripStatus,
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
