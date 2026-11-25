import test from 'node:test';
import assert from 'node:assert/strict';

import { PET_STATE, petStateFor } from '../../src/shared/assistant.js';

/**
 * Miya 的忙闲状态机。
 *
 * 「在想」与「在动手」是两回事：托腮沉思与搓手干活是两种样子，
 * 混成一个「忙」，Miya 就只会一直做同一个动作。
 */

test('没事干：待机', () => {
  assert.equal(petStateFor(0, false), PET_STATE.IDLE);
});

test('刚开始干：在想', () => {
  assert.equal(petStateFor(1, false), PET_STATE.THINKING);
});

test('动手了：在动手', () => {
  assert.equal(petStateFor(1, true), PET_STATE.WORKING);
});

test('正在动手时又开了一轮：还是「在动手」', () => {
  // 后台任务还在跑，前台又开始了一轮——它确实在动手，
  // 不该退回「在想」。
  assert.equal(petStateFor(2, true), PET_STATE.WORKING);
});

test('计数归零：回到待机', () => {
  assert.equal(petStateFor(0, true), PET_STATE.IDLE);
});
