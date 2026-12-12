// 「小窝」窗口的端到端验证。
//
// 覆盖几件事：
//   1. 成长页的「家」页只是个入口，点它打开小窝窗口；
//   2. 小窝窗口里画出的是一间客厅，不是空白；
//   3. 背包里的装饰能拖进屋里，摆件按它自己的挂载面落位
//      （挂画的 y 在后墙上，不会掉到地板）；
//   4. 台灯能开关，唱片机挑得到唱片。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { cumulativeExp } from '../../src/shared/growth.js';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-house');

/** 启动应用（E2E 模式：不抢单实例锁，用临时 userData）。 */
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

/** 在所有窗口里按 URL 找某一个。 */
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

/** 打开成长窗口，返回那个窗口。 */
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

/** 直接把小窝窗口开出来。 */
async function openHouse(app) {
  await app.evaluate(() => globalThis.__e2eHouse?.open?.());
  const house = await findWindow(app, '/renderer/house/index.html');
  if (!house) throw new Error('小窝窗口没有出现');
  await house.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  return house;
}

/** 打开道具背包：抽屉是滑出来的，得等它滑到位再拖。 */
async function openBag(house) {
  await house.click('#btn-bag');
  await house.waitForFunction(
    () => document.getElementById('drawer').classList.contains('open'),
    null,
    { timeout: 5000 },
  );
  await house.waitForTimeout(400);
}

/** 写一份成长档案：等级给足，装饰才都解锁。 */
async function seedProfile(dir, level = 12) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const now = Date.now();
  await writeFile(
    join(dir, 'growth.json'),
    JSON.stringify({
      version: 1,
      exp: cumulativeExp(level),
      level,
      createdAt: now,
      lastSettleAt: now,
      runtimeMs: 0,
      checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
      quiz: { asked: 0, answered: 0, correct: 0, streak: 0 },
      achievements: {},
      unlocked: {},
      unlockLevels: {},
    }),
    'utf8',
  );
}

test.describe('小窝', () => {
  test.beforeAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await mkdir(USER_DATA, { recursive: true });
  });

  test.afterAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test('成长页：家页是入口，点它打开小窝窗口', async () => {
    const dir = join(ROOT, '.tmp-e2e-house-entry');
    await seedProfile(dir);
    const { app, pet } = await launch(dir);
    try {
      const growth = await openGrowth(app, pet);
      await growth.click('.tab[data-tab="house"]');
      await expect(growth.locator('#panel-house')).toBeVisible();

      await growth.click('#house-open');
      const house = await findWindow(app, '/renderer/house/index.html');
      if (!house) throw new Error('小窝窗口没有出现');
      await house.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('小窝窗口：画的是一间客厅，背包里解锁的装饰都在', async () => {
    const dir = join(ROOT, '.tmp-e2e-house-scene');
    await seedProfile(dir);
    const { app, pet } = await launch(dir);
    try {
      const house = await openHouse(app);

      // 画布不是空的。
      await house.waitForFunction(
        () => {
          const px = window.__housePixels?.();
          if (!px?.length) return false;
          for (let i = 3; i < px.length; i += 4000) {
            if (px[i] > 0) return true;
          }
          return false;
        },
        null,
        { timeout: 20000 },
      );

      // 背包里解锁的装饰都摆出来了：一级两件墙面地板，每级一件家具。
      await openBag(house);
      await expect(house.locator('#bag-body .bag-chip')).toHaveCount(13);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('小窝窗口：挂画拖进去还是挂在墙上', async () => {
    const dir = join(ROOT, '.tmp-e2e-house-picture');
    await seedProfile(dir);
    const { app, pet } = await launch(dir);
    try {
      const house = await openHouse(app);
      await openBag(house);

      const chip = house.locator('#bag-body .bag-chip[title="挂画"]');
      await expect(chip).toHaveCount(1);

      // 拖到场景中间偏上：挂画落在后墙上，不会掉到地板。
      const box = await chip.boundingBox();
      const stage = await house.locator('#stage').boundingBox();
      await house.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await house.mouse.down();
      await house.mouse.move(stage.x + stage.width * 0.5, stage.y + stage.height * 0.4, { steps: 8 });
      await house.mouse.up();

      await house.waitForFunction(
        () => {
          const s = window.__houseState?.();
          const pic = s?.props?.find((p) => p.id === 'picture');
          return !!pic && pic.y < 0.84;
        },
        null,
        { timeout: 15000 },
      );
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('小窝窗口：台灯能开关，唱片机挑得到唱片', async () => {
    const dir = join(ROOT, '.tmp-e2e-house-use');
    await seedProfile(dir);
    const { app, pet } = await launch(dir);
    try {
      const house = await openHouse(app);
      await openBag(house);

      // 台灯点一下就亮。
      const lamp = house.locator('#bag-body .bag-chip[title="落地灯"]');
      await expect(lamp).toHaveCount(1);
      const lampBox = await lamp.boundingBox();
      const stage = await house.locator('#stage').boundingBox();
      await house.mouse.move(lampBox.x + lampBox.width / 2, lampBox.y + lampBox.height / 2);
      await house.mouse.down();
      await house.mouse.move(stage.x + stage.width * 0.3, stage.y + stage.height * 0.75, { steps: 8 });
      await house.mouse.up();

      await house.waitForFunction(
        () => !!window.__houseState?.().props?.find((p) => p.id === 'floor_lamp'),
        null,
        { timeout: 15000 },
      );

      // 点一下台灯：它灭了；再点一下：又亮了。
      const lampAt = await house.evaluate(() => window.__housePropAt?.('floor_lamp'));
      expect(lampAt).not.toBeNull();
      const lampOn = () => house.evaluate(() => window.__houseState?.().props?.find((p) => p.id === 'floor_lamp')?.on);
      expect(await lampOn()).toBe(true);
      await house.mouse.click(lampAt.x, lampAt.y);
      await house.waitForFunction(
        () => window.__houseState?.().props?.find((p) => p.id === 'floor_lamp')?.on === false,
        null,
        { timeout: 10000 },
      );
      await house.mouse.click(lampAt.x, lampAt.y);
      await house.waitForFunction(
        () => window.__houseState?.().props?.find((p) => p.id === 'floor_lamp')?.on === true,
        null,
        { timeout: 10000 },
      );

      // 唱片机：点它挑一张唱片。
      const player = house.locator('#bag-body .bag-chip[title="老式唱片机"]');
      const playerBox = await player.boundingBox();
      await house.mouse.move(playerBox.x + playerBox.width / 2, playerBox.y + playerBox.height / 2);
      await house.mouse.down();
      await house.mouse.move(stage.x + stage.width * 0.7, stage.y + stage.height * 0.8, { steps: 8 });
      await house.mouse.up();

      await house.waitForFunction(
        () => !!window.__houseState?.().props?.find((p) => p.id === 'record_player'),
        null,
        { timeout: 15000 },
      );

      // 点一下唱片机：弹出挑唱片的框。
      const at = await house.evaluate(() => window.__housePropAt?.('record_player'));
      expect(at).not.toBeNull();
      await house.mouse.click(at.x, at.y);
      await expect(house.locator('#record-picker')).toBeVisible();
      await expect(house.locator('#record-picker .record-list button')).not.toHaveCount(0);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
