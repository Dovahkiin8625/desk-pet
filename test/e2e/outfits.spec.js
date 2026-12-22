// 服装：背包里的服装页签、格子跟别的东西一样大、穿上就换。
import { openIslandActivity } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-outfits');

async function launch(userData) {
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
  await openIslandActivity(growth, 'backpack');
  await growth.waitForSelector('#backpack-tabs .backpack-tab');
  return growth;
}

/** 打开服装页签。 */
async function openOutfitTab(growth) {
  await growth.locator('#backpack-tabs .backpack-tab', { hasText: '服装' }).click();
  await growth.waitForSelector('#trinket-shelf .trinket-slot');
}

test('服装：跟别的东西一个格子，等级不够的不出现', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 1 }));
    const growth = await openGrowth(app, pet);

    // 服装页签里列着当前形象的服装。
    await openOutfitTab(growth);
    // 等级够的那套在；等级不够的不在（数量随本机的服装目录变，不写死）。
    const first = growth.locator('#trinket-shelf .trinket-slot[title="米白毛衣"]');
    await expect(first).toHaveCount(1);
    await expect(growth.locator('#trinket-shelf .trinket-slot[title="米白毛衣·新绘"]')).toHaveCount(0);

    // 格子跟别的东西一样：图就那么大。
    const outfitImg = first.locator('img');
    await expect(outfitImg).toHaveAttribute('src', /outfit-thumb\.png$/);
    const box = await outfitImg.boundingBox();
    expect(Math.round(box.width)).toBe(40);
    expect(Math.round(box.height)).toBe(40);

    // 全部页签里也有它。
    await growth.locator('#backpack-tabs .backpack-tab').nth(0).click();
    await expect(growth.locator('#trinket-shelf .trinket-slot[title="米白毛衣"]')).toHaveCount(1);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('服装：等级够了才出现，穿上就换', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 2 }));
    const growth = await openGrowth(app, pet);
    await openOutfitTab(growth);

    // 点开新绘那套：详情里有「前往衣柜」。
    const newer = growth.locator('#trinket-shelf .trinket-slot[title="米白毛衣·新绘"]');
    await expect(newer).toHaveCount(1);
    await newer.click();
    await expect(growth.locator('#item-modal')).toBeVisible();
    await expect(growth.locator('#item-wear')).toBeVisible();
    await expect(growth.locator('#item-wear')).toHaveText('前往衣柜');
    await growth.click('#item-wear');

    // 「前往衣柜」先跳到衣橱并选中这套，再在衣橱里确认换装。
    await expect(growth.locator('#closet')).toBeVisible();
    await expect(growth.locator('#fit-name')).toHaveText('米白毛衣·新绘');
    await growth.click('#wear');

    await pet.waitForFunction(() => window.__pet?.manifest?.outfit === 'miya_new', null, { timeout: 20000 });

    // 存档里记下了穿的是哪套。
    const saved = await pet.evaluate(() => window.pet.getSettings().then((s) => s.outfitId));
    expect(saved).toBe('miya_new');

    // 背包里那件标成穿着中的。
    await openIslandActivity(growth, 'backpack');
    await openOutfitTab(growth);
    const equipped = growth.locator('#trinket-shelf .trinket-slot.equipped');
    await expect(equipped).toHaveCount(1);
    await expect(equipped).toHaveAttribute('title', '米白毛衣·新绘');

    // 再点开它：卡片还是预览，按钮仍能跳到衣橱。
    await equipped.click();
    await expect(growth.locator('#item-wear')).toHaveText('前往衣柜');
    await expect(growth.locator('#item-wear')).toBeEnabled();
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
