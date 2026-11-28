import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HOUSE_PERIODS,
  houseCondition,
  houseRoomsFor,
  isHouseRoomUnlocked,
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

test('房间解锁：等级够了才开', () => {
  const room = { id: 'living', level: 5 };
  assert.equal(isHouseRoomUnlocked(room, 4), false);
  assert.equal(isHouseRoomUnlocked(room, 5), true);
  assert.equal(isHouseRoomUnlocked(room, 9), true);
  assert.equal(isHouseRoomUnlocked(null, 9), false);
  // 等级缺省按 1 算
  assert.equal(isHouseRoomUnlocked({ id: 'x' }, 1), true);
});

test('房间表：标出解锁与否，并给每间房选好当前该播的那条', () => {
  const manifest = {
    rooms: [
      { id: 'living', label: '客厅', level: 1, looks: LOOKS },
      { id: 'study', label: '书房', level: 9, looks: LOOKS },
    ],
  };
  const rooms = houseRoomsFor(manifest, { level: 5, hour: 22 });
  assert.equal(rooms.length, 2);
  assert.equal(rooms[0].unlocked, true);
  assert.equal(rooms[1].unlocked, false);
  assert.equal(rooms[0].current.lookId, 'night');
  // 没解锁的房也照样给一条当前片，界面上只是不给点
  assert.equal(rooms[1].current.lookId, 'night');
});

test('房间表：按解锁等级从低到高排', () => {
  const manifest = {
    rooms: [
      { id: 'garden', label: '花园', level: 20, looks: LOOKS },
      { id: 'living', label: '客厅', level: 1, looks: LOOKS },
      { id: 'study', label: '书房', level: 9, looks: LOOKS },
    ],
  };
  const rooms = houseRoomsFor(manifest, { level: 1, hour: 10 });
  assert.deepEqual(rooms.map((r) => r.id), ['living', 'study', 'garden']);
});

test('房间表：清单为空时给出空表', () => {
  assert.deepEqual(houseRoomsFor(null, { level: 3 }), []);
  assert.deepEqual(houseRoomsFor({}, { level: 3 }), []);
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
