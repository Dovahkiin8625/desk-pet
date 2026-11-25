import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DIARY_MAX_ENTRIES,
  appendDiaryEntry,
  dateKey,
  defaultGrowthState,
  sanitizeGrowthState,
} from '../../src/shared/growth.js';
import { diaryPrompt } from '../../src/shared/growthDiary.js';

test('日记：同一天只留一条，重写就是覆盖', () => {
  const s0 = defaultGrowthState(0);
  const a = appendDiaryEntry(s0, '2026-11-25', '今天写了第一篇。');
  const b = appendDiaryEntry(a.state, '2026-11-25', '今天改了第二遍。');
  assert.equal(b.ok, true);
  assert.equal(b.state.diary.entries.length, 1);
  assert.equal(b.state.diary.entries[0].text, '今天改了第二遍。');
});

test('日记：按日期排序，留最近若干条', () => {
  let s = defaultGrowthState(0);
  for (let i = 0; i < DIARY_MAX_ENTRIES + 5; i += 1) {
    const d = dateKey(new Date(2026, 0, 1 + i).getTime());
    s = appendDiaryEntry(s, d, `第 ${i} 天`).state;
  }
  assert.equal(s.diary.entries.length, DIARY_MAX_ENTRIES);
  const dates = s.diary.entries.map((e) => e.date);
  assert.deepEqual([...dates].sort(), dates);
});

test('日记：日期不合法或正文为空就不写', () => {
  const s0 = defaultGrowthState(0);
  assert.equal(appendDiaryEntry(s0, '2026-13-40', '坏日期').ok, false);
  assert.equal(appendDiaryEntry(s0, '2026-11-25', '   ').ok, false);
  assert.equal(appendDiaryEntry(s0, '2026-11-25', '   ').state.diary.entries.length, 0);
});

test('日记：读盘时把坏数据丢掉', () => {
  const s = sanitizeGrowthState(
    {
      diary: {
        entries: [
          { date: '2026-11-25', text: '好的一条' },
          { date: '不是日期', text: '坏日期' },
          { date: '2026-11-24', text: '' },
          { text: '没有日期' },
        ],
      },
    },
    0,
  );
  assert.equal(s.diary.entries.length, 1);
  assert.equal(s.diary.entries[0].text, '好的一条');
});

test('日记：老存档没有 diary 字段也能读', () => {
  const s = sanitizeGrowthState({ exp: 0, level: 1 }, 0);
  assert.deepEqual(s.diary, { entries: [] });
});

test('日记提示词：把等级、连续天数、天气与那句话带上', () => {
  const { system, prompt } = diaryPrompt({
    name: 'Miya',
    level: 3,
    streak: 5,
    weather: '小雨',
    quote: '慢慢来，比较快。',
    date: '2026-11-25',
  });
  assert.match(system, /Miya/);
  assert.match(prompt, /2026-11-25/);
  assert.match(prompt, /Lv\.3/);
  assert.match(prompt, /5 天/);
  assert.match(prompt, /小雨/);
  assert.match(prompt, /慢慢来，比较快。/);
});
