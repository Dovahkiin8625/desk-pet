// 「家」页的好感度与小玩意：端到端验证。
//
// 覆盖两件事：
//   1. 家页的架子上摆着十二件小玩意，没找到的压成剪影；
//   2. 好感度到了哪一档，架子上能点开哪几件。
import { openIslandActivity } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-house-affection');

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

test('背包页：只摆已经翻出来的小玩意', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    // 种一份好感度：找到一件，阶段给到「依赖」。
    await app.evaluate(() =>
      globalThis.__e2eGrowth.apply({ affection: { points: 300, found: ['shell'] } }),
    );

    const growth = await openGrowth(app, pet);

    // 小玩意不在场景里，只在背包里。
    await expect(growth.locator('#panel-house')).toHaveCount(0);

    // 顶部那颗心：悬停看亲密度。
    await expect(growth.locator('#affection-chip')).toBeVisible();
    await growth.locator('#affection-chip').hover();
    await expect(growth.locator('#affection-tip-stage')).toHaveText('依赖');
    await expect(growth.locator('#affection-tip-count')).toHaveText('小玩意 1 / 32');

    await openIslandActivity(growth, 'backpack');
    await growth.locator('#backpack-tabs .backpack-tab', { hasText: '小玩意' }).click();
    await growth.waitForSelector('#trinket-shelf .trinket-slot');

    // 背包里只摆已经翻出来的那些（数量是全背包的：外加一级就有的那套衣服）。
    const slots = growth.locator('#trinket-shelf .trinket-slot');
    await expect(slots).toHaveCount(1);
    await expect(growth.locator('#trinket-shelf .trinket-slot .name').first()).toHaveText('贝壳');
    await expect(growth.locator('#backpack-stage')).toHaveText('依赖');
    await expect(growth.locator('#backpack-count')).toHaveText('7 / 78');
    await expect(growth.locator('#backpack-empty')).toBeHidden();

    // 点开它：卡片上是那句发现的话。
    await growth.locator('#trinket-shelf .trinket-slot').first().click();
    await expect(growth.locator('#item-name')).toHaveText('贝壳');
    await expect(growth.locator('#item-word')).toContainText('窗台');
    await expect(growth.locator('#item-image')).toHaveAttribute('src', /backpack\/trinkets\/shell\.png/);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
