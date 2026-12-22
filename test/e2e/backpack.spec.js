// 背包：分类页签、拖拽排序、一键整理。
import { openIslandActivity } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-backpack');

async function launch(userData = USER_DATA) {
  const app = await electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: userData,
      DESK_PET_E2E: '1',
    },
  });
  const pet = await app.firstWindow();
  await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
  return { app, pet };
}

async function findWindow(app, part) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    for (const w of app.windows()) {
      if (w.url().includes(part)) return w;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

async function openGrowth(app, pet) {
  await pet.evaluate(() => window.pet.openPanel());
  const panel = await findWindow(app, '/renderer/panel/index.html');
  await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
  await panel.evaluate(() => document.querySelector('#pet-avatar').click());
  const growth = await findWindow(app, '/renderer/growth/index.html');
  if (!growth) throw new Error('成长窗口没有出现');
  await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, { timeout: 15000 });
  return growth;
}

test('背包：分类页签、唱片能放、整理能存住', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    // 等级给到 3：2 级与 3 级各开两张唱片、两张照片。
    await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 3 }));
    const growth = await openGrowth(app, pet);

    await openIslandActivity(growth, 'backpack');
    await growth.waitForSelector('#trinket-shelf .trinket-slot');

    // 页签齐了。
    const tabs = growth.locator('#backpack-tabs .backpack-tab');
    await expect(tabs).toHaveCount(7);
    await expect(tabs.nth(0)).toContainText('全部');
    await expect(tabs.nth(1)).toContainText('唱片');
    await expect(tabs.nth(2)).toContainText('照片');
    await expect(tabs.nth(3)).toContainText('小玩意');
    await expect(tabs.nth(4)).toContainText('服装');
    await expect(tabs.nth(5)).toContainText('木屋装饰');
    await expect(tabs.nth(6)).toContainText('生活图鉴');

    // 唱片页里是那两张。
    await growth.locator('#backpack-tabs .backpack-tab').nth(1).click();
    await expect(growth.locator('#trinket-shelf .trinket-slot')).toHaveCount(4);

    // 点开一张唱片：封面在前，听唱片的片子在后，还有能放的声音。
    await growth.locator('#trinket-shelf .trinket-slot').first().click();
    await expect(growth.locator('#item-player')).toBeVisible();
    await expect(growth.locator('#item-audio')).toHaveAttribute('src', /backpack\/records\/r\d+\.mp3/);
    await expect(growth.locator('#item-video')).toBeVisible();
    await expect(growth.locator('#item-video')).toHaveAttribute('src', /backpack\/videos\/miya-listening\.mp4/);
    await expect(growth.locator('#item-image')).toHaveAttribute('src', /backpack\/records\/r\d+\.jpg/);
    await growth.click('#item-close');

    // 一键整理：顺序写回存档，重开后还在。
    await growth.click('#backpack-tidy');
    const order = await app.evaluate(() => globalThis.__e2eGrowth.view().backpack.order);
    expect(order.length).toBeGreaterThan(0);

    // 拖一下：把第一件拖到第二件后面，顺序跟着变。
    const before = [...order];
    const slots = growth.locator('#trinket-shelf .trinket-slot');
    await slots.nth(0).dragTo(slots.nth(1));
    const after = await app.evaluate(() => globalThis.__e2eGrowth.view().backpack.order);
    expect(after.join(',')).not.toBe(before.join(','));
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('背包：垃圾桶能丢能拿，内置的丢不干净', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 3 }));
    const growth = await openGrowth(app, pet);

    await openIslandActivity(growth, 'backpack');
    await growth.waitForSelector('#trinket-shelf .trinket-slot');
    await growth.locator('#backpack-tabs .backpack-tab').nth(1).click();
    const slots = growth.locator('#trinket-shelf .trinket-slot');
    await expect(slots).toHaveCount(4);

    // 丢一件进垃圾桶：背包里少一件。
    await growth.locator('#trinket-shelf .trinket-cell .trinket-trash').first().click();
    await expect(slots).toHaveCount(3);

    // 垃圾桶里能看见它：内置的不给「彻底丢弃」。
    await growth.locator('#backpack-tabs .backpack-tab', { hasText: '恢复旧藏品' }).click();
    const rows = growth.locator('#trash-list .trash-row');
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.trash-btn--danger')).toHaveCount(0);

    // 拿回来：垃圾桶空了，背包里又是一件。
    await rows.first().locator('.trash-btn').first().click();
    await expect(growth.locator('#trash-list .trash-row')).toHaveCount(0);
    await growth.locator('#backpack-tabs .backpack-tab').nth(1).click();
    await expect(slots).toHaveCount(4);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('唱片：自己就放、能换背景、能加进音乐播放器的歌单', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 3 }));
    const growth = await openGrowth(app, pet);
    await openIslandActivity(growth, 'backpack');
    await growth.locator('#backpack-tabs .backpack-tab').nth(1).click();
    await growth.locator('#trinket-shelf .trinket-slot').first().click();

    // 打开就自己放起来了。
    await growth.waitForFunction(
      () => {
        const a = document.querySelector('#item-audio');
        return a && !a.paused && a.currentTime > 0;
      },
      null,
      { timeout: 15000 }
    );

    // 换背景：封面铺满整张卡，片子收到左下角的小框里。
    await growth.click('#item-cover-toggle');
    await expect(growth.locator('#item-card')).toHaveClass(/item-card--cover/);
    const coverBg = await growth.evaluate(
      () => getComputedStyle(document.querySelector('#item-card')).backgroundImage
    );
    expect(coverBg).toMatch(/backpack\/records\/r\d+\.jpg/);

    // 加进音乐播放器的歌单。
    await growth.click('#item-playlist');
    await growth.waitForFunction(
      () => document.body.innerText.includes('加到「Miya的唱片」了'),
      null,
      { timeout: 15000 }
    );
    const playlists = JSON.parse(await readFile(join(dir, 'music-playlists.json'), 'utf8'));
    const miya = playlists.playlists.find((p) => p.id === 'miya-records');
    expect(miya).toBeTruthy();
    expect(miya.tracks.length).toBe(1);
    expect(miya.tracks[0].file).toMatch(/backpack[\\/]records[\\/]r\d+\.mp3/);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('唱片：声音能拖进度，背景片正放完倒放', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 3 }));
    const growth = await openGrowth(app, pet);
    await openIslandActivity(growth, 'backpack');
    await growth.locator('#backpack-tabs .backpack-tab').nth(1).click();
    await growth.locator('#trinket-shelf .trinket-slot').first().click();

    // 声音：能拖进度条（资源要支持区间请求，否则整段被当成不可 seek）。
    const seeked = await growth.evaluate(async () => {
      const a = document.querySelector('#item-audio');
      if (!a.readyState) {
        await new Promise((resolve) => a.addEventListener('loadedmetadata', resolve, { once: true }));
      }
      if (!a.duration) return { ok: false, reason: 'no-duration' };
      const target = a.duration / 2;
      a.currentTime = target;
      await new Promise((resolve) => a.addEventListener('seeked', resolve, { once: true }));
      return { ok: Math.abs(a.currentTime - target) < 1, duration: a.duration, currentTime: a.currentTime };
    });
    expect(seeked.ok).toBe(true);

    // 背景片：正放到底接倒放片，倒放完再接回正放片。
    const video = await growth.evaluate(async () => {
      const v = document.querySelector('#item-video');
      const rev = document.querySelector('#item-video-rev');
      if (!v.readyState) {
        await new Promise((resolve) => v.addEventListener('loadedmetadata', resolve, { once: true }));
      }
      v.currentTime = Math.max(0, v.duration - 0.3);
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 8000);
        v.addEventListener('ended', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
      await new Promise((r) => setTimeout(r, 500));
      const revOnTop = rev.style.zIndex === '1';
      const revPlaying = !rev.paused && rev.currentTime > 0;
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 15000);
        rev.addEventListener('ended', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
      await new Promise((r) => setTimeout(r, 300));
      return { revOnTop, revPlaying, forwardBack: v.style.zIndex === '1' && v.currentTime < 1 };
    });
    expect(video.revOnTop).toBe(true);
    expect(video.revPlaying).toBe(true);
    expect(video.forwardBack).toBe(true);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
