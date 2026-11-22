// 成长系统的端到端验证。
//
// 覆盖两件事：
//   1. 面板输入框左侧挂着 Miya 的头像；
//   2. 点它能打开成长窗口，窗口里看得见等级。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-growth');

/** 启动应用（E2E 模式：不抢单实例锁，用临时 userData）。 */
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

/** 打开插件面板，返回那个窗口。 */
async function openPanel(app, pet) {
  await pet.evaluate(() => window.pet.openPanel());
  const panel = await findWindow(app, '/renderer/panel/index.html');
  if (!panel) throw new Error('面板窗口没有出现');
  await panel.waitForLoadState('domcontentloaded');
  await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
  return panel;
}

test.describe('成长系统', () => {
  test.beforeAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await mkdir(USER_DATA, { recursive: true });
  });

  test.afterAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test('面板：输入框左侧是头像，点它打开成长窗口', async () => {
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);

      const avatar = panel.locator('#pet-avatar');
      await expect(avatar).toHaveCount(1);
      await expect(avatar).toBeVisible();
      const src = await avatar.getAttribute('src');
      expect(String(src || '')).toContain('avatar');

      // 点头像 → 成长窗口。
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });
    } finally {
      await app.close();
    }
  });
});
