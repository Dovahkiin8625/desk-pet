import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';
import { focusGrowthWindow } from './helpers/island.js';

test('小岛 · 隐藏界面时用快捷键打开需要鼠标的界面会自动叫回界面', async () => {
  test.setTimeout(120000);
  const data = await mkdtemp(join(tmpdir(), 'island-clean-'));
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
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island, null, { timeout: 90000 });
    await focusGrowthWindow(app, page);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const clean = () => island.evaluate(() => document.body.classList.contains('clean'));
    const hideUI = async () => {
      await island.evaluate(() => document.getElementById('view').focus());
      await page.keyboard.press('KeyH');
      await expect.poll(clean).toBe(true);
    };

    // L：岛上生活面板不能藏在隐藏界面后面，也不能被恢复视角重新关掉。
    await hideUI();
    await page.keyboard.press('KeyL');
    await expect(island.locator('#islePanel')).toBeVisible();
    await expect.poll(clean).toBe(false);
    await island.click('#islePanel header button');
    await expect(island.locator('#islePanel')).toBeHidden();

    // B：背包在外层窗口，打开时小岛界面也要回来，鼠标才能用；再按一次关闭。
    await hideUI();
    await page.keyboard.press('KeyB');
    await expect(page.locator('#trinket-shelf')).toBeVisible();
    await expect.poll(clean).toBe(false);
    await page.keyboard.press('KeyB');
    await expect(page.locator('#sheet')).toBeHidden();

    // J：日记，再按一次关闭。
    await hideUI();
    await page.keyboard.press('KeyJ');
    await expect(page.locator('#daily-entry')).toBeVisible();
    await expect.poll(clean).toBe(false);
    if (await page.locator('#card-close').isVisible()) await page.click('#card-close');
    await page.keyboard.press('KeyJ');
    await expect(page.locator('#sheet')).toBeHidden();

    // K：成就，再按一次关闭。
    await hideUI();
    await page.keyboard.press('KeyK');
    await expect(page.locator('#panel-badges')).toBeVisible();
    await expect.poll(clean).toBe(false);
    await page.keyboard.press('KeyK');
    await expect(page.locator('#sheet')).toBeHidden();
  } finally {
    await app?.close();
    await rm(data, { recursive: true, force: true });
  }
});
