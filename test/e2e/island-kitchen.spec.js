// 厨房：自由下锅、出锅揭晓、端给 Miya。
import { clickBook } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('小岛 · 厨房下锅、出锅与端菜', async () => {
  test.setTimeout(120000);
  const data = await mkdtemp(join(tmpdir(), 'island-kitchen-'));
  let app;
  try {
    await seedGrowth(data);
    app = await electron.launch({
      args: [process.cwd()],
      env: { ...process.env, DESK_PET_USER_DATA: data, DESK_PET_E2E: '1' },
    });
    const desktop = await app.firstWindow();
    await desktop.waitForFunction(() => window.__pet?.modelLoaded);
    await desktop.evaluate(() => window.pet.openPanel());
    const find = name => app.windows().find(w => w.url().includes('/renderer/' + name + '/index.html'));
    await expect.poll(() => !!find('panel')).toBe(true);
    await find('panel').click('#pet-avatar');
    await expect.poll(() => !!find('growth')).toBe(true);
    const page = find('growth');
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));

    // 备料：一份海带、一条大银纹鱼。
    await island.evaluate(async () => {
      for (const [id, opts] of [['kelp'], ['silver', { size: 'l' }]]) {
        const r = await parent.pet.growthFoodGather(id, opts);
        if (!r?.ok) throw Error('采不到 ' + id);
      }
    });

    // 挑两样下锅，搅拌三次等出锅。
    const scene = page.frameLocator('#island');
    await scene.locator('#isleButton').click();
    await scene.locator('[data-play="food"]').click();
    await scene.locator('.chip[data-part="kelp"]').click();
    await scene.locator('.chip', { hasText: '银纹鱼' }).click();
    await scene.locator('#lightFire').click();
    for (let i = 0; i < 3; i++) {
      await scene.locator('#stirPot').click();
      await page.waitForTimeout(450);
    }
    await expect(scene.locator('#openPack')).toBeVisible({ timeout: 30000 });
    await expect(scene.locator('.noticeBar').first()).toContainText('海带银纹汤 · 招牌菜');

    // 菜进了背包，端给 Miya。
    await scene.locator('#openPack').click();
    await page.locator('#backpack-tabs .backpack-tab', { hasText: '食物' }).click();
    await page.locator('#trinket-shelf .trinket-slot', { hasText: '海带银纹汤' }).click();
    await page.click('#serve-miya');
    await expect(page.locator('.miya-toast')).toContainText('亲密度 +16');
    await page.click('#sheet-close');
    await scene.locator('#quitPlay').click();
    await clickBook(page, 'calendar');
    await expect(page.locator('#daily-entry')).toContainText('做了海带银纹汤');
    await expect(page.locator('#daily-entry')).toContainText('给 Miya 端菜');
  } finally {
    await app?.close();
    await rm(data, {recursive:true,force:true});
  }
});
