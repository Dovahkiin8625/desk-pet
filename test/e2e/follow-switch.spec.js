import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('跟拍下拉：跟拍、跟着我、离开三种方式', async () => {
  test.setTimeout(90000);
  const data = await mkdtemp(join(tmpdir(), 'follow-'));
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
    const find = part => app.windows().find(w => w.url().includes('/renderer/' + part + '/index.html'));
    await expect.poll(() => !!find('panel')).toBe(true);
    await find('panel').click('#pet-avatar');
    await expect.poll(() => !!find('growth')).toBe(true);
    const page = find('growth');
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));

    await expect(page.locator('#mEnter')).toHaveAttribute('data-mode', 'leave');
    await page.click('#mEnter');
    await page.click('#follow-menu [data-follow="companion"]');
    await expect(page.locator('#mEnter')).toHaveAttribute('data-mode', 'companion');
    await island.waitForFunction(() => window.island.status.mode === 'follow');
    await page.click('#mEnter');
    await page.click('#follow-menu [data-follow="leave"]');
    await expect(page.locator('#mEnter')).toHaveAttribute('data-mode', 'leave');
    await island.waitForFunction(() => window.island.status.mode !== 'follow');
    await page.click('#mEnter');
    await page.click('#follow-menu [data-follow="camera"]');
    await expect(page.locator('#mEnter')).toHaveAttribute('data-mode', 'camera');
    await island.waitForFunction(() => window.island.status.following === true);
  } finally {
    await app?.close();
    await rm(data, { recursive: true, force: true });
  }
});
