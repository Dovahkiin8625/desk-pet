// 调试控制台的端到端验证。
//
// 验的是**用户在界面上真能办的事**：
// - 面板形态只给一句「请在独立窗口中打开」，点按钮真能开出独立窗口；
// - 独立窗口里六个域都能进，Agent 的工具列表不是空的，
//   插件的「看技能」能读出正文（这两个都出过「列表为空」的 bug）；
// - 没配 API Key 时试跑要给出说人话的错，而不是空白。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-debug-console');

/** 调试台是「仅调试模式可见」的插件，测试要先把它打开。 */
async function prepareUserData() {
  await rm(USER_DATA, { recursive: true, force: true });
  await mkdir(USER_DATA, { recursive: true });
  await writeFile(
    join(USER_DATA, 'settings.json'),
    JSON.stringify({ version: 1, debugMode: true }),
    'utf8'
  );
}

/** 往调试缓冲里塞一批事件（模拟攒了一整轮调试记录）。 */
async function seedEvents(count) {
  const events = [];
  for (let i = 0; i < count; i += 1) {
    events.push({
      id: `seed-${i}`,
      ts: 1700000000000 + i,
      type: 'llm.call',
      ok: true,
      durationMs: 10,
      text: i === count - 1 ? 'zzz-needle 只在最老的一条里' : `第 ${i} 条`,
    });
  }
  await mkdir(join(USER_DATA, 'debug'), { recursive: true });
  await writeFile(
    join(USER_DATA, 'debug', 'events.json'),
    JSON.stringify({ version: 1, events }),
    'utf8'
  );
}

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

async function findWindow(app, part, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const win of app.windows()) {
      try {
        if (win.url().includes(part)) return win;
      } catch {
        /* 窗口刚关掉 */
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

async function openPanel(app, pet) {
  await pet.evaluate(() => window.pet.openPanel());
  const panel = await findWindow(app, '/renderer/panel/index.html');
  expect(panel, '面板窗口没有出现').toBeTruthy();
  await panel.waitForLoadState('domcontentloaded');
  return panel;
}

/** 在面板里搜到「调试控制台」并打开它，返回装着插件页面的 iframe。 */
async function openDebugConsole(panel) {
  await panel.fill('#query', '调试');
  await panel.waitForFunction(() => window.__panel?.resultIds?.includes('debug-console'), null, {
    timeout: 10000,
  });
  await panel.click('#results li:has-text("调试控制台")');
  await panel.waitForFunction(() => window.__panel?.pluginId === 'debug-console', null, {
    timeout: 10000,
  });
  return panel.frameLocator('#plugin-frame');
}

test.describe('调试控制台', () => {
  test.beforeEach(async () => {
    await prepareUserData();
  });

  test('面板形态只提示去独立窗口，点按钮能开出独立窗口', async () => {
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);
      const frame = await openDebugConsole(panel);

      // 面板形态：一句提示 + 一个按钮，没有那套界面。
      await expect(frame.locator('#panel-hint')).toBeVisible({ timeout: 10000 });
      await expect(frame.locator('#shell')).toBeHidden();

      // 点了真能开出独立窗口。
      await frame.locator('#open-window').click();
      const win = await findWindow(app, '/renderer/plugin-window/index.html');
      expect(win, '调试台的独立窗口没有出现').toBeTruthy();
      await win.waitForLoadState('domcontentloaded');
      const winFrame = win.frameLocator('#plugin-frame');
      await expect(winFrame.locator('#shell')).toBeVisible({ timeout: 15000 });
      await expect(winFrame.locator('#panel-hint')).toBeHidden();
    } finally {
      await app.close();
    }
  });

  test('六个域都能进；工具列表非空，「看技能」读得出正文', async () => {
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);
      const frame = await openDebugConsole(panel);
      await frame.locator('#open-window').click();
      const win = await findWindow(app, '/renderer/plugin-window/index.html');
      expect(win, '调试台的独立窗口没有出现').toBeTruthy();
      await win.waitForLoadState('domcontentloaded');
      const winFrame = win.frameLocator('#plugin-frame');
      await expect(winFrame.locator('#shell')).toBeVisible({ timeout: 15000 });

      const nav = winFrame.locator('#nav .nav-item');
      await expect(nav).toHaveCount(6);
      for (const key of ['overview', 'llm', 'voice', 'agent', 'plugins', 'events']) {
        await expect(winFrame.locator(`#nav .nav-item[data-nav=${key}]`)).toBeVisible();
        await winFrame.locator(`#nav .nav-item[data-nav=${key}]`).click();
        await expect(winFrame.locator(`#sec-${key}`)).toBeVisible();
      }

      // Agent 域：工具列表以前是空的（registry.describe 的 bug）。
      await winFrame.locator('#nav .nav-item[data-nav=agent]').click();
      await expect
        .poll(async () => await winFrame.locator('#agent-tools .item').count(), { timeout: 15000 })
        .toBeGreaterThan(0);

      // 插件域：点「看技能」，正文要读得出来。
      await winFrame.locator('#nav .nav-item[data-nav=plugins]').click();
      const skillBtn = winFrame.locator('#plugins-table .dp-button', { hasText: '看技能' }).first();
      await skillBtn.click();
      await expect
        .poll(async () => (await winFrame.locator('#plugin-detail').textContent())?.trim().length ?? 0, {
          timeout: 15000,
        })
        .toBeGreaterThan(0);
    } finally {
      await app.close();
    }
  });

  test('没配 API Key 时试跑给出错误，事件列表在', async () => {
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);
      const frame = await openDebugConsole(panel);
      await frame.locator('#open-window').click();
      const win = await findWindow(app, '/renderer/plugin-window/index.html');
      expect(win, '调试台的独立窗口没有出现').toBeTruthy();
      await win.waitForLoadState('domcontentloaded');
      const winFrame = win.frameLocator('#plugin-frame');
      await expect(winFrame.locator('#shell')).toBeVisible({ timeout: 15000 });

      await winFrame.locator('#nav .nav-item[data-nav=llm]').click();
      await winFrame.locator('#llm-prompt').fill('你好');
      await winFrame.locator('#llm-run').click();
      await expect(winFrame.locator('#llm-result')).toContainText('API Key', { timeout: 20000 });

      await winFrame.locator('#nav .nav-item[data-nav=events]').click();
      await expect(winFrame.locator('#event-list')).toBeVisible();
      // 事件域要报出缓冲里一共有多少条，别让人以为看到的就是全部。
      await expect(winFrame.locator('#event-list')).toContainText('缓冲里共');
    } finally {
      await app.close();
    }
  });

  test('事件域拿的是缓冲里的全部，不只是最近的两百条', async () => {
    await seedEvents(300);
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);
      const frame = await openDebugConsole(panel);
      await frame.locator('#open-window').click();
      const win = await findWindow(app, '/renderer/plugin-window/index.html');
      expect(win, '调试台的独立窗口没有出现').toBeTruthy();
      await win.waitForLoadState('domcontentloaded');
      const winFrame = win.frameLocator('#plugin-frame');
      await expect(winFrame.locator('#shell')).toBeVisible({ timeout: 15000 });

      await winFrame.locator('#nav .nav-item[data-nav=events]').click();
      await expect(winFrame.locator('#event-list')).toContainText('缓冲里共 300 条', { timeout: 15000 });

      // 最老的那一条也在搜索范围内。
      await winFrame.locator('#event-search').fill('zzz-needle');
      await expect(winFrame.locator('#event-list')).toContainText('符合 1 条', { timeout: 15000 });
    } finally {
      await app.close();
    }
  });

  test('「准备调用」只开参数表单，不直接执行工具', async () => {
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);
      const frame = await openDebugConsole(panel);
      await frame.locator('#open-window').click();
      const win = await findWindow(app, '/renderer/plugin-window/index.html');
      expect(win, '调试台的独立窗口没有出现').toBeTruthy();
      await win.waitForLoadState('domcontentloaded');
      const winFrame = win.frameLocator('#plugin-frame');
      await expect(winFrame.locator('#shell')).toBeVisible({ timeout: 15000 });

      await winFrame.locator('#nav .nav-item[data-nav=agent]').click();
      const prepare = winFrame.locator('#agent-tools .tool-run').first();
      await expect(prepare).toBeVisible({ timeout: 15000 });
      await prepare.click();

      // 参数表单出来了，但工具还没跑。
      await expect(winFrame.locator('#tool-args .dp-button.primary')).toBeVisible();
      await expect(winFrame.locator('#tool-args')).not.toContainText('结果');
    } finally {
      await app.close();
    }
  });
});
