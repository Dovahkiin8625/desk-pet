import { test, expect, _electron as electron } from '@playwright/test';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-todos-draft');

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

async function findWindow(app, part) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    for (const win of app.windows()) {
      if (win.url().includes(part)) return win;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

async function openPanel(app, pet) {
  await pet.evaluate(() => window.pet.openPanel());
  const panel = await findWindow(app, '/renderer/panel/index.html');
  if (!panel) throw new Error('面板窗口没有出现');
  await panel.waitForLoadState('domcontentloaded');
  await panel.waitForFunction(() => window.__panel?.ready === true, null, {
    timeout: 15000,
  });
  await panel.locator('#query').waitFor({ state: 'visible' });
  return panel;
}

async function openTodos(panel) {
  await panel.fill('#query', 'daiban');
  await panel.waitForFunction(() => window.__panel?.resultIds?.includes('todos'), null, {
    timeout: 10000,
  });
  await panel.click('#results li:has-text("待办")');
  await panel.waitForFunction(() => window.__panel?.pluginId === 'todos', null, { timeout: 10000 });
}

test.describe('待办输入草稿', () => {
  test.beforeEach(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await mkdir(USER_DATA, { recursive: true });
  });

  test.afterEach(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test('输入到一半关闭面板，再打开时内容仍在输入框', async () => {
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);
      await openTodos(panel);

      const input = panel.locator('#plugin-body input[type="text"]');
      await input.fill('买牛奶');
      expect(await input.inputValue()).toBe('买牛奶');

      await pet.evaluate(() => window.pet.closePanel());
      await new Promise((r) => setTimeout(r, 300));

      await openPanel(app, pet);
      await openTodos(panel);
      const reopened = panel.locator('#plugin-body input[type="text"]');
      await expect(reopened).toHaveValue('买牛奶');

      await reopened.press('Enter');
      await panel.waitForFunction(() => document.querySelector('.block-list'), null, {
        timeout: 10000,
      });
      await expect(panel.locator('#plugin-body input[type="text"]')).toHaveValue('');

      await pet.evaluate(() => window.pet.closePanel());
      await new Promise((r) => setTimeout(r, 300));
      await openPanel(app, pet);
      await openTodos(panel);
      await expect(panel.locator('#plugin-body input[type="text"]')).toHaveValue('');
    } finally {
      await app.close();
    }
  });
});
