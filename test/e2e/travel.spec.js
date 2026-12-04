// 旅游页：地图、目的地与出发。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-travel');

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

test('旅游页：地图、目的地与出发', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    const growth = await openGrowth(app, pet);

    await growth.click('.tab[data-tab="travel"]');
    await growth.waitForSelector('#travel-map .travel-prov', { timeout: 15000 });

    // 三十四个省级单位都在地图上。
    const provinces = await growth.$$eval('#travel-map .travel-prov', (els) => els.length);
    expect(provinces).toBeGreaterThanOrEqual(34);

    // 点一个省：右边列出那个省的目的地。
    await growth.click('#travel-map .travel-prov[data-name="湖南"]');
    await growth.waitForSelector('.travel-card-title');
    const names = await growth.$$eval('.travel-card-title', (els) => els.map((e) => e.textContent));
    expect(names).toContain('张家界');

    // 出发：行程卡出现，地图上那个省被描边。
    await growth.click('.travel-go');
    await growth.waitForSelector('.travel-trip-card', { timeout: 15000 });
    await expect(growth.locator('.travel-trip-title')).toContainText('张家界');
    const current = await growth.$$eval('#travel-map .travel-prov.current', (els) =>
      els.map((e) => e.dataset.name),
    );
    expect(current).toContain('湖南');
  } finally {
    await app.close();
  }
});

test('背包的「笔记」页里有旅行笔记', async () => {
  const dir = join(ROOT, '.tmp-e2e-travel-note');
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    const growth = await openGrowth(app, pet);

    // 种一篇笔记进去。
    await app.evaluate(() =>
      globalThis.__e2eGrowth.apply({
        travel: {
          notes: [
            {
              id: 'n-e2e',
              destinationId: 'hunan-zhangjiajie',
              province: '湖南',
              name: '张家界',
              title: '雾里的峰林',
              text: '云在峰林之间来回走。',
              image: '/assets/travel/art/hunan-zhangjiajie.webp',
              photo: '',
              at: Date.now(),
            },
          ],
        },
      }),
    );

    await growth.click('.tab[data-tab="backpack"]');
    await growth.click('.backpack-tab:has-text("笔记")');
    await growth.waitForSelector('.trinket-slot');
    const labels = await growth.$$eval('.trinket-slot .name', (els) => els.map((e) => e.textContent));
    expect(labels).toContain('雾里的峰林');

    // 点开看正文。
    await growth.click('.trinket-slot');
    await growth.waitForSelector('#item-modal:not([hidden])');
    await expect(growth.locator('#item-word')).toContainText('云在峰林之间');
  } finally {
    await app.close();
  }
});
