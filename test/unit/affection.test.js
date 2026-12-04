import test from 'node:test';
import assert from 'node:assert/strict';

import {
  accrueAffection,
  affectionStage,
  CHECKIN_AFFECTION,
  defaultAffection,
  FOCUS_PER_FIND,
  grantAffection,
  sanitizeAffection,
  VISIT_AFFECTION,
  VISIT_COOLDOWN_MS,
  visitHouse,
} from '../../src/shared/affection.js';
import { TRINKETS } from '../../src/shared/trinkets.js';

const state = (affection = defaultAffection()) => ({ affection });

test('阶段按点数分档', () => {
  assert.equal(affectionStage(0).index, 0);
  assert.equal(affectionStage(0).name, '陌生');
  assert.equal(affectionStage(59).index, 0);
  assert.equal(affectionStage(60).index, 1);
  assert.equal(affectionStage(60).name, '熟悉');
  assert.equal(affectionStage(100000).max, true);
});

test('阶段进度是本档里的占比', () => {
  const s = affectionStage(90);
  assert.equal(s.into, 30);
  assert.equal(s.need, 180);
  assert.ok(s.ratio > 0 && s.ratio < 1);
});

test('在场每分钟加一点', () => {
  const r = accrueAffection(state(), 10, 1000);
  assert.equal(r.state.affection.points, 10);
});

test('攒够进度才翻出一件小玩意', () => {
  const early = accrueAffection(state(), FOCUS_PER_FIND - 1, 1000);
  assert.equal(early.found.length, 0);

  const r = accrueAffection(state(), FOCUS_PER_FIND, 1000);
  assert.equal(r.found.length, 1);
  assert.equal(r.state.affection.found.length, 1);
  assert.equal(r.state.affection.focus, 0);
});

test('阶段不够时翻不出后面的东西', () => {
  const r = accrueAffection(state(), FOCUS_PER_FIND, 1000, () => 0.99);
  const found = r.found[0];
  assert.ok(found);
  assert.equal(found.stage, 0);
});

test('翻出来的东西不会重复', () => {
  let seed = 0;
  const rand = () => {
    seed += 0.37;
    return seed % 1;
  };
  let s = state();
  const seen = new Set();
  for (let i = 0; i < 3; i += 1) {
    const r = accrueAffection(s, FOCUS_PER_FIND, 1000 + i, rand);
    s = r.state;
    for (const f of r.found) {
      assert.equal(seen.has(f.id), false);
      seen.add(f.id);
    }
  }
  assert.equal(s.affection.found.length, seen.size);
});

test('好感度阶段高了才抽得到后面的东西', () => {
  const base = { affection: { ...defaultAffection(), points: 720 } };
  const r = accrueAffection(base, FOCUS_PER_FIND, 1000, () => 0.99);
  assert.ok(r.found[0]);
  assert.ok(r.found[0].stage <= 3);
});

test('互动加分', () => {
  const r = grantAffection(state(), CHECKIN_AFFECTION, 1000);
  assert.equal(r.state.affection.points, CHECKIN_AFFECTION);
});

test('打开家页有冷却', () => {
  const first = visitHouse(state(), 1000);
  assert.equal(first.gained, VISIT_AFFECTION);
  const second = visitHouse(first.state, 1000 + VISIT_COOLDOWN_MS - 1);
  assert.equal(second.gained, 0);
  const third = visitHouse(first.state, 1000 + VISIT_COOLDOWN_MS);
  assert.equal(third.gained, VISIT_AFFECTION);
});

test('坏数据会被规整掉', () => {
  const aff = sanitizeAffection({ points: -5, focus: 'x', found: [{ id: 'nope' }, { id: 'shell', at: 3 }] });
  assert.equal(aff.points, 0);
  assert.equal(aff.focus, 0);
  assert.equal(aff.found.length, 1);
  assert.equal(aff.found[0].id, 'shell');
});

test('三十二件小玩意都有图与文案', () => {
  assert.equal(TRINKETS.length, 32);
  for (const t of TRINKETS) {
    assert.ok(t.id && t.label && t.word && t.place);
    assert.match(t.image, /^\/assets\/backpack\/trinkets\/.+\.png$/);
  }
});
