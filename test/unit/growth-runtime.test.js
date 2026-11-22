import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createGrowth } from '../../src/main/growth.js';

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'growth-'));
}

/** 造一份「上次结算在 hours 小时前」的成长数据。 */
async function seedSettled(dir, hours) {
  await mkdir(dir, { recursive: true });
  const now = Date.now();
  await writeFile(
    join(dir, 'growth.json'),
    JSON.stringify({
      version: 1,
      exp: 0,
      level: 1,
      createdAt: now - hours * 3600_000,
      lastSettleAt: now - hours * 3600_000,
    }),
    'utf8',
  );
}

const CLIPS = [
  { id: 'idle-1', label: '呼吸', category: '待机与呼吸', semantic: 'idle' },
  { id: 'idle-tilt', label: '歪头', category: '待机与呼吸', semantic: 'idle' },
  { id: 'idle-think', label: '沉思', category: '待机与呼吸', semantic: 'idle' },
  { id: 'idle-nod', label: '点头', category: '待机与呼吸', semantic: 'idle' },
  { id: 'dance-1', label: '跳舞', category: '舞蹈与律动', semantic: '' },
];

test('成长数据：写盘后读回来一样', async () => {
  const dir = await tempDir();
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();
  await g.addExp(120);

  const g2 = createGrowth({ userDataDir: dir, now: () => 2000 });
  await g2.init();
  assert.equal(g2.state().exp, 120);
  assert.equal(g2.state().level, 2);
});

test('成长数据：文件坏了当新档，不抛错', async () => {
  const dir = await tempDir();
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'growth.json'), '{ 这不是 json', 'utf8');
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();
  assert.equal(g.state().level, 1);
  assert.equal(g.state().exp, 0);
});

test('结算：启动时把离线时长折算进经验，且不超过 8 小时', async () => {
  const dir = await tempDir();
  await seedSettled(dir, 100);
  const g = createGrowth({ userDataDir: dir });
  await g.init();
  assert.equal(g.state().exp, 960);
});

test('结算：离线时间不算陪伴时长', async () => {
  const dir = await tempDir();
  await seedSettled(dir, 1);
  const g = createGrowth({ userDataDir: dir });
  await g.init();
  await g.settle({ offline: true });
  assert.equal(g.state().runtimeMs, 0);
});

test('升级：跨过门槛会回调一次，并把等级写进数据', async () => {
  const dir = await tempDir();
  const levels = [];
  const g = createGrowth({ userDataDir: dir, now: () => 1000, onLevelUp: (e) => levels.push(e) });
  await g.init();
  await g.addExp(150);
  assert.deepEqual(levels.map((e) => e.level), [2]);
  const raw = JSON.parse(await readFile(join(dir, 'growth.json'), 'utf8'));
  assert.equal(raw.level, 2);
});

test('签到：写进连续天数，第二次同一天返回「今天已经签过」', async () => {
  const dir = await tempDir();
  const day = new Date(2026, 10, 22, 10, 0, 0).getTime();
  const g = createGrowth({ userDataDir: dir, now: () => day });
  await g.init();
  const a = await g.checkin();
  assert.equal(a.ok, true);
  assert.equal(a.gained, 30);
  assert.equal(g.state().checkin.streak, 1);
  const b = await g.checkin();
  assert.equal(b.ok, false);
  assert.equal(b.reason, 'already');
});

test('关掉再打开成长系统：关掉期间不算陪伴时长', async () => {
  const dir = await tempDir();
  let enabled = true;
  let t = 1000;
  const g = createGrowth({
    userDataDir: dir,
    now: () => t,
    isEnabled: () => enabled,
    getClips: () => CLIPS,
  });
  await g.init();

  enabled = false;
  await g.setEnabled(false);
  t = 1000 + 24 * 3600_000; // 关了一天
  enabled = true;
  await g.setEnabled(true);
  await g.settle(); // 重新打开后的第一次结算

  assert.equal(g.state().runtimeMs, 0, '关掉的那段时间不该算陪伴时长');
  assert.ok(g.state().exp <= 960, '经验按 8 小时封顶');
});

test('关掉成长系统：经验不再涨，已解锁的动作仍然可用', async () => {
  const dir = await tempDir();
  let enabled = true;
  const g = createGrowth({
    userDataDir: dir,
    now: () => 1000,
    isEnabled: () => enabled,
    getClips: () => CLIPS,
  });
  await g.init();
  await g.addExp(150); // → Lv.2，解锁 idle-nod
  assert.ok(g.unlockedActionIds().includes('idle-nod'));

  enabled = false;
  await g.setEnabled(false);
  const r = await g.settle({ offline: true });
  assert.equal(r.gained, 0);
  assert.equal(g.state().exp, 150);
  assert.ok(g.unlockedActionIds().includes('idle-nod'));
});
