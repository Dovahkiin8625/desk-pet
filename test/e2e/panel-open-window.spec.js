// 搜索列表里每个插件条目右端的「在新窗口打开」。
//
// 点它直接开一个独立窗口，**面板留着**（还能接着搜下一个）。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-open-window');

async function launch() {
  const app = await electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: USER_DATA,
      DESK_PET_E2E: '1',
    },
  });
  const pet = await app.firstWindow();
  await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
  return { app, pet };
}

/** 在所有窗口里按 URL 找某一个。 */
async function findWindow(app, part, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const w of app.windows()) {
      try {
        if (w.url().includes(part)) return w;
      } catch {
        /* 窗口刚关掉 */
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

test.describe('面板里的「新窗口打开」按钮', () => {
  test.beforeAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await mkdir(USER_DATA, { recursive: true });
  });

  test.afterAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test('点插件条目右端的按钮能直接开独立窗口，面板不关', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      expect(panel).toBeTruthy();
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });

      await panel.fill('#query', '音乐');
      await panel.waitForFunction(() => window.__panel?.resultIds?.includes('music-player'), null, {
        timeout: 10000,
      });

      const row = panel.locator('#results li[data-plugin-id="music-player"]');
      await expect(row.locator('.open-window')).toBeVisible();
      await row.locator('.open-window').click();

      const win = await findWindow(app, '/renderer/plugin-window/index.html');
      expect(win).toBeTruthy();
      expect(win.url()).toContain('plugin=music-player');
      // 面板还开着：还能接着搜下一个。
      expect(await panel.evaluate(() => window.__panel?.view)).toBeTruthy();
    } finally {
      await app.close();
    }
  });
});
