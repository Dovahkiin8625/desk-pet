import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HOUSE_PERIODS,
  houseCondition,
  houseClipKey,
  houseRoomsFor,
  nextHouseClip,
  periodForHour,
  pickHouseLook,
} from '../../src/shared/house.js';

const LOOKS = [
  { id: 'day', period: 'day', clips: [{ id: 'day--tea' }] },
  { id: 'night', period: 'night', clips: [{ id: 'night--tea' }] },
];

test('时段：小时落在白天还是夜晚', () => {
  assert.equal(periodForHour(0), 'night');
  assert.equal(periodForHour(6), 'night');
  assert.equal(periodForHour(7), 'day');
  assert.equal(periodForHour(13), 'day');
  assert.equal(periodForHour(17), 'day');
  assert.equal(periodForHour(18), 'night');
  assert.equal(periodForHour(23), 'night');
  // 非法值退回白天，不抛错
  assert.equal(periodForHour(NaN), 'day');
  assert.equal(periodForHour('abc'), 'day');
});

test('此刻的时段', () => {
  assert.deepEqual(houseCondition({ hour: 10 }), { period: 'day' });
  assert.deepEqual(houseCondition({ hour: 22 }), { period: 'night' });
});

test('挑画面档：时段对上的那档', () => {
  assert.equal(pickHouseLook(LOOKS, { hour: 10 }).id, 'day');
  assert.equal(pickHouseLook(LOOKS, { hour: 22 }).id, 'night');
  // 没有对得上的就拿第一档
  const only = [{ id: 'night', period: 'night', clips: [{ id: 'x' }] }];
  assert.equal(pickHouseLook(only, { hour: 10 }).id, 'night');
  assert.equal(pickHouseLook([], { hour: 10 }), null);
  assert.equal(pickHouseLook(null, { hour: 10 }), null);
});

test('房间表：一段都没解锁的房间不进表', () => {
  const manifest = {
    rooms: [
      { id: 'living', label: '客厅', looks: LOOKS },
      { id: 'study', label: '书房', looks: LOOKS },
    ],
  };
  const rooms = houseRoomsFor(manifest, {
    hour: 22,
    isUnlocked: (key) => key === houseClipKey('living', 'night', 'night--tea'),
  });
  assert.equal(rooms.length, 1);
  assert.equal(rooms[0].id, 'living');
  assert.equal(rooms[0].current.lookId, 'night');
  // 场景跟着解锁的那一段一起出来
  assert.equal(rooms[0].looks.length, 1);
  assert.equal(rooms[0].looks[0].clips.length, 1);
});

test('房间表：一段都没解锁的时段不进表', () => {
  const manifest = { rooms: [{ id: 'living', label: '客厅', looks: LOOKS }] };
  const rooms = houseRoomsFor(manifest, {
    hour: 22,
    isUnlocked: (key) => key === houseClipKey('living', 'day', 'day--tea'),
  });
  assert.equal(rooms.length, 1);
  assert.equal(rooms[0].looks.length, 1);
  assert.equal(rooms[0].looks[0].id, 'day');
  // 夜里没有解锁的片，就落到还解锁着的那一档
  assert.equal(rooms[0].current.lookId, 'day');
});

test('房间表：清单为空时给出空表', () => {
  assert.deepEqual(houseRoomsFor(null, { hour: 3 }), []);
  assert.deepEqual(houseRoomsFor({}, { hour: 3 }), []);
});

test('时段档：只有白天与夜晚', () => {
  assert.deepEqual([...HOUSE_PERIODS], ['day', 'night']);
});

test('下一段片：候选只有一段时接着放它', () => {
  // 书房夜里只有「灯下读书」一段——挑不出别的就不换，
  // 画面才不会定在最后一帧不动。
  const one = [{ id: 'night--lampread' }];
  assert.equal(nextHouseClip(one, 'night--lampread').id, 'night--lampread');
  assert.equal(nextHouseClip(one, '').id, 'night--lampread');
});

test('下一段片：不挑刚放过的那个', () => {
  const clips = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  for (let i = 0; i < 50; i++) {
    assert.notEqual(nextHouseClip(clips, 'a').id, 'a');
  }
});

test('下一段片：候选为空时没有下一段', () => {
  assert.equal(nextHouseClip([], 'a'), null);
  assert.equal(nextHouseClip(null, 'a'), null);
});
