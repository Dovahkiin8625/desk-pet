import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TRIP_DURATION_MS,
  MIN_TRIP_DURATION_MS,
  TRIP_DURATION_MS,
  completeProvinceCount,
  defaultTravelState,
  destinationsByProvince,
  distanceKm,
  provinceComplete,
  provinceNames,
  startTrip,
  tripDurationMs,
  tripSchedule,
} from '../../src/shared/travel.js';

const BEIJING = { latitude: 39.9042, longitude: 116.4074 };
const SHANGHAI = { latitude: 31.2304, longitude: 121.4737 };

test('算得出两地之间的公里数', () => {
  const d = distanceKm(BEIJING, SHANGHAI);
  assert.ok(d > 1000 && d < 1300, `北京到上海应该是 1000 上下，实际 ${d}`);
  assert.equal(distanceKm(BEIJING, BEIJING), 0);
});

test('坐标不全就算不出距离', () => {
  assert.equal(distanceKm(BEIJING, null), null);
  assert.equal(distanceKm(BEIJING, { latitude: 30 }), null);
});

test('离家越远这趟待得越久', () => {
  const near = tripDurationMs(50);
  const far = tripDurationMs(3000);
  assert.ok(near < far);
  assert.ok(near >= MIN_TRIP_DURATION_MS);
  assert.ok(far <= MAX_TRIP_DURATION_MS);
});

test('行程时长夹在上下限之间', () => {
  assert.equal(tripDurationMs(0), MIN_TRIP_DURATION_MS);
  assert.equal(tripDurationMs(100000), MAX_TRIP_DURATION_MS);
});

test('时长定了，各时刻按比例排开', () => {
  const duration = 4 * 60 * 60 * 1000;
  const active = { startedAt: 0, endsAt: duration };
  const s = tripSchedule(active);
  assert.ok(s.intro.every((at) => at <= duration));
  assert.ok(s.photoWindow[0] >= 0 && s.photoWindow[1] <= duration);
  // 走得越久，说得越晚。
  const short = tripSchedule({ startedAt: 0, endsAt: TRIP_DURATION_MS });
  assert.ok(s.intro[0] > short.intro[0]);
});

test('传了时长就按那个时长结束', () => {
  const s = defaultTravelState(0);
  const duration = 3 * 60 * 60 * 1000;
  const r = startTrip(s, 'hunan-zhangjiajie', 1000, duration);
  assert.equal(r.state.active.endsAt - r.state.active.startedAt, duration);
});

test('省里的景点没收齐就不算点亮', () => {
  const s = defaultTravelState(0);
  const list = destinationsByProvince('北京');
  assert.ok(list.length >= 2);
  const partial = {
    ...s,
    visited: { 北京: { count: 1, at: 1, destinations: [list[0].id] } },
  };
  assert.equal(provinceComplete(partial, '北京'), false);
  const full = {
    ...s,
    visited: {
      北京: { count: list.length, at: 1, destinations: list.map((d) => d.id) },
    },
  };
  assert.equal(provinceComplete(full, '北京'), true);
});

test('统计只数收齐了的省', () => {
  const s = defaultTravelState(0);
  assert.equal(completeProvinceCount(s), 0);
  const bj = destinationsByProvince('北京');
  const state = {
    ...s,
    visited: {
      北京: { count: bj.length, at: 1, destinations: bj.map((d) => d.id) },
      湖南: { count: 1, at: 1, destinations: ['hunan-zhangjiajie'] },
    },
  };
  assert.equal(completeProvinceCount(state), 1);
  for (const p of provinceNames()) {
    assert.equal(typeof provinceComplete(state, p), 'boolean');
  }
});
