import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HOUSE_PHASES,
  HOUSE_WEATHERS,
  houseRoomsFor,
  isHouseRoomUnlocked,
  phaseForHour,
  pickHouseVariant,
  weatherKindForCode,
} from '../../src/shared/house.js';

const VARIANTS = [
  { id: 'spring-morning-clear', season: 'spring', phase: 'morning', weather: 'clear', file: 'a.mp4' },
  { id: 'summer-noon-clear', season: 'summer', phase: 'noon', weather: 'clear', file: 'b.mp4' },
  { id: 'autumn-dusk-rain', season: 'autumn', phase: 'dusk', weather: 'rain', file: 'c.mp4' },
  { id: 'winter-night-snow', season: 'winter', phase: 'night', weather: 'snow', file: 'd.mp4' },
  { id: 'cloudy-afternoon-overcast', season: 'spring', phase: 'afternoon', weather: 'overcast', file: 'e.mp4' },
  { id: 'summer-night-clear', season: 'summer', phase: 'night', weather: 'clear', file: 'f.mp4' },
];

test('时段：小时落在哪一段', () => {
  assert.equal(phaseForHour(0), 'night');
  assert.equal(phaseForHour(4), 'night');
  assert.equal(phaseForHour(5), 'morning');
  assert.equal(phaseForHour(9), 'morning');
  assert.equal(phaseForHour(10), 'noon');
  assert.equal(phaseForHour(14), 'noon');
  assert.equal(phaseForHour(15), 'afternoon');
  assert.equal(phaseForHour(17), 'afternoon');
  assert.equal(phaseForHour(18), 'dusk');
  assert.equal(phaseForHour(20), 'dusk');
  assert.equal(phaseForHour(21), 'night');
  assert.equal(phaseForHour(23), 'night');
  // 非法值退回清晨，不抛错
  assert.equal(phaseForHour(NaN), 'morning');
  assert.equal(phaseForHour('abc'), 'morning');
});

test('天气档：WMO 代码归到四种天气', () => {
  assert.equal(weatherKindForCode(0), 'clear');
  assert.equal(weatherKindForCode(61), 'rain');
  assert.equal(weatherKindForCode(95), 'rain');
  assert.equal(weatherKindForCode(73), 'snow');
  assert.equal(weatherKindForCode(3), 'overcast');
  assert.equal(weatherKindForCode(45), 'overcast');
  // 没有天气数据时按晴天
  assert.equal(weatherKindForCode(null), 'clear');
  assert.equal(weatherKindForCode(undefined), 'clear');
});

test('挑片：季节时段天气全中的那条排第一', () => {
  const picked = pickHouseVariant(VARIANTS, { month: 10, hour: 19, code: 63 });
  assert.equal(picked.id, 'autumn-dusk-rain');
});

test('挑片：天气对不上的按时段与季节挨个退', () => {
  // 冬夜晴天：先命中夏夜晴（时段+天气），季节不中
  const winterNight = pickHouseVariant(VARIANTS, { month: 0, hour: 22, code: 0 });
  assert.equal(winterNight.id, 'summer-night-clear');
  // 雨天的下午：只有阴·午后那条的时段中
  const rainyAfternoon = pickHouseVariant(VARIANTS, { month: 3, hour: 16, code: 61 });
  assert.equal(rainyAfternoon.id, 'cloudy-afternoon-overcast');
});

test('挑片：一条都没有就返回 null', () => {
  assert.equal(pickHouseVariant([], { month: 3, hour: 9, code: 0 }), null);
  assert.equal(pickHouseVariant(null, { month: 3, hour: 9, code: 0 }), null);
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
      { id: 'living', label: '客厅', level: 1, variants: VARIANTS },
      { id: 'study', label: '书房', level: 9, variants: VARIANTS },
    ],
  };
  const rooms = houseRoomsFor(manifest, { level: 5, month: 10, hour: 19, code: 63 });
  assert.equal(rooms.length, 2);
  assert.equal(rooms[0].unlocked, true);
  assert.equal(rooms[1].unlocked, false);
  assert.equal(rooms[0].current.id, 'autumn-dusk-rain');
  // 没解锁的房也照样给一条当前片，界面上只是不给点
  assert.equal(rooms[1].current.id, 'autumn-dusk-rain');
});

test('房间表：清单为空时给出空表', () => {
  assert.deepEqual(houseRoomsFor(null, { level: 3 }), []);
  assert.deepEqual(houseRoomsFor({}, { level: 3 }), []);
});

test('时段与天气档：只有素材里有的那几种', () => {
  for (const p of HOUSE_PHASES) assert.equal(typeof p, 'string');
  for (const w of HOUSE_WEATHERS) assert.equal(typeof w, 'string');
});
