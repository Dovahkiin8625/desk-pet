import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createGrowth } from '../../src/main/growth.js';
import { TRAVEL_DESTINATIONS } from '../../src/shared/travel.js';

const DEST = TRAVEL_DESTINATIONS[0];
const PHOTO_ID = 'p-1';
const NOTE_ID = 'n-1';

async function tempDir() {
  return mkdtemp(join(tmpdir(), 'backpack-trash-'));
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** 造一份存档：三级，外加一趟旅行的照片与笔记。 */
async function seed(dir, { travel = false } = {}) {
  await mkdir(dir, { recursive: true });
  const data = {
    version: 1,
    exp: 300,
    level: 3,
    createdAt: 1000,
    lastSettleAt: 1000,
  };
  if (travel) {
    await mkdir(join(dir, 'travel-photos'), { recursive: true });
    await writeFile(join(dir, 'travel-photos', `${PHOTO_ID}.jpg`), 'photo', 'utf8');
    data.travel = {
      photos: [
        {
          id: PHOTO_ID,
          url: `/__travel__/${PHOTO_ID}.jpg`,
          title: '湖',
          place: '西湖',
          province: '浙江省',
          at: 1000,
        },
      ],
      notes: [
        {
          id: NOTE_ID,
          destinationId: DEST.id,
          province: DEST.province,
          title: '一日',
          text: '走了走',
          photos: [{ id: PHOTO_ID, url: `/__travel__/${PHOTO_ID}.jpg`, title: '湖' }],
          at: 1000,
        },
      ],
    };
  }
  await writeFile(join(dir, 'growth.json'), JSON.stringify(data), 'utf8');
}

function item(g, key) {
  return g.view().backpack.items.find((it) => it.key === key) || null;
}

test('内置的东西丢进垃圾桶：标成 trashed，还能拿回来', async () => {
  const dir = await tempDir();
  await seed(dir);
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();

  assert.equal(item(g, 'record:r01').unlocked, true);
  assert.equal((await g.throwToTrash('record:r01')).ok, true);
  assert.equal(item(g, 'record:r01').trashed, true);
  assert.equal(item(g, 'record:r01').builtin, true);

  assert.equal((await g.restoreFromTrash('record:r01')).ok, true);
  assert.equal(item(g, 'record:r01').trashed, false);
});

test('内置的不许彻底丢弃', async () => {
  const dir = await tempDir();
  await seed(dir);
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();

  await g.throwToTrash('record:r01');
  assert.deepEqual(await g.purgeFromTrash('record:r01'), { ok: false, reason: 'builtin' });
  assert.equal(item(g, 'record:r01').trashed, true);
});

test('旅行的照片能彻底丢弃：照片没了，文件也删了，笔记里的照片墙跟着撤', async () => {
  const dir = await tempDir();
  await seed(dir, { travel: true });
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();

  assert.equal(item(g, `photo:${PHOTO_ID}`).builtin, false);
  await g.throwToTrash(`photo:${PHOTO_ID}`);
  assert.equal((await g.purgeFromTrash(`photo:${PHOTO_ID}`)).ok, true);

  assert.equal(item(g, `photo:${PHOTO_ID}`), null);
  assert.equal(await exists(join(dir, 'travel-photos', `${PHOTO_ID}.jpg`)), false);
  assert.deepEqual(g.view().backpack.items.find((it) => it.key === `note:${NOTE_ID}`).photos, []);
});

test('旅行的笔记能彻底丢弃', async () => {
  const dir = await tempDir();
  await seed(dir, { travel: true });
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();

  await g.throwToTrash(`note:${NOTE_ID}`);
  assert.equal((await g.purgeFromTrash(`note:${NOTE_ID}`)).ok, true);
  assert.equal(item(g, `note:${NOTE_ID}`), null);
});

test('垃圾桶里的东西存过重启还在', async () => {
  const dir = await tempDir();
  await seed(dir, { travel: true });
  const g = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g.init();
  await g.throwToTrash(`photo:${PHOTO_ID}`);

  const g2 = createGrowth({ userDataDir: dir, now: () => 1000 });
  await g2.init();
  assert.equal(item(g2, `photo:${PHOTO_ID}`).trashed, true);
});
