// 调试控制台的端到端验证。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-debug-console');

async function prepareUserData() {
  await rm(USER_DATA, { recursive: true, force: true });
  await mkdir(USER_DATA, { recursive: true });
  await writeFile(
    join(USER_DATA, 'settings.json'),
    JSON.stringify({ version: 1, debugMode: true }),
    'utf8'
  );
}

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

async function openConsoleWindow(app, pet) {
  const panel = await openPanel(app, pet);
  const frame = await openDebugConsole(panel);
  await frame.locator('#open-window').click();
  const win = await findWindow(app, '/renderer/plugin-window/index.html');
  expect(win, '调试台的独立窗口没有出现').toBeTruthy();
  await win.waitForLoadState('domcontentloaded');
  const winFrame = win.frameLocator('#plugin-frame');
  await expect(winFrame.locator('#shell')).toBeVisible({ timeout: 15000 });
  return winFrame;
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
      await expect(frame.locator('#panel-hint')).toBeVisible({ timeout: 10000 });
      await expect(frame.locator('#open-window')).toBeVisible();
      await expect(frame.locator('#shell')).toBeHidden();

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

  test('六个域都能进；Agent 只保留任务输入与执行过程', async () => {
    const { app, pet } = await launch();
    try {
      const winFrame = await openConsoleWindow(app, pet);

      const nav = winFrame.locator('#nav .nav-item');
      await expect(nav).toHaveCount(6);
      for (const key of ['overview', 'llm', 'agent', 'plugins', 'prompts', 'events']) {
        await expect(winFrame.locator(`#nav .nav-item[data-nav=${key}]`)).toBeVisible();
        await winFrame.locator(`#nav .nav-item[data-nav=${key}]`).click();
        await expect(winFrame.locator(`#sec-${key}`)).toBeVisible();
      }

      await winFrame.locator('#nav .nav-item[data-nav=agent]').click();
      await expect(winFrame.locator('#agent-prompt')).toBeVisible();
      await expect(winFrame.locator('#agent-run')).toBeVisible();
      await expect(winFrame.locator('#agent-process')).toBeVisible();
      await expect(winFrame.locator('#agent-tools')).toHaveCount(0);
      await expect(winFrame.locator('#agent-approvals')).toHaveCount(0);
      await expect(winFrame.locator('#agent-history')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });

  test('插件页可选择插件并调试技能与工具', async () => {
    const { app, pet } = await launch();
    try {
      const winFrame = await openConsoleWindow(app, pet);
      await winFrame.locator('#nav .nav-item[data-nav=plugins]').click();

      const select = winFrame.locator('#plugin-select');
      await expect(select).toBeVisible({ timeout: 15000 });
      await expect.poll(async () => await select.locator('option').count(), { timeout: 15000 }).toBeGreaterThan(0);
      await expect(winFrame.locator('#plugin-info')).toBeVisible();

      // 先挑一个带可调试工具的插件：工具列表只在这个插件下才画得出来。
      const toolOptionValue = await select.evaluate((el) => {
        const want = ['scheduler', 'tasks', 'todos', 'reminders'];
        for (const id of want) {
          if ([...el.options].some((o) => o.value === id)) return id;
        }
        return el.options[0]?.value || '';
      });
      if (toolOptionValue) {
        await select.selectOption(toolOptionValue);
      }
      await expect(winFrame.locator('#plugin-tools')).toBeVisible();

      // 选择一个有技能的插件（若存在），验证编辑/预览与保存
      const skillOptionValue = await select.evaluate((el) => {
        const want = ['scheduler', 'tasks', 'system'];
        for (const id of want) {
          if ([...el.options].some((o) => o.value === id)) return id;
        }
        return '';
      });
      if (skillOptionValue) {
        await select.selectOption(skillOptionValue);
        await expect(winFrame.locator('#plugin-skill-body')).toBeVisible({ timeout: 15000 });
        const editor = winFrame.locator('#skill-editor');
        await expect(editor).toBeVisible();
        const original = await editor.inputValue();
        await editor.fill(original + '\n\n<!-- debug-console-e2e -->');
        await winFrame.locator('#skill-tab-preview').click();
        await expect(winFrame.locator('#skill-preview')).toBeVisible();
        await expect(winFrame.locator('#skill-preview')).toContainText('debug-console-e2e');
        await winFrame.locator('#skill-tab-edit').click();
        await winFrame.locator('#skill-save').click();
        await expect(winFrame.locator('#skill-status')).toContainText('已保存', { timeout: 15000 });
        // 还原内容
        await editor.fill(original);
        await winFrame.locator('#skill-save').click();
        await expect(winFrame.locator('#skill-status')).toContainText('已保存', { timeout: 15000 });
      }

      // 打开一个工具的调试抽屉
      if (toolOptionValue) {
        await select.selectOption(toolOptionValue);
        const tools = winFrame.locator('#plugin-tools .tool-row');
        const count = await tools.count();
        if (count > 0) {
          await tools.first().click();
          const drawer = winFrame.locator('.dp-drawer');
          await expect(drawer).toBeVisible({ timeout: 10000 });
          await expect(drawer).toContainText('调用');
        }
      }
    } finally {
      await app.close();
    }
  });

  test('LLM调用记录页可用，事件列表在', async () => {
    const { app, pet } = await launch();
    try {
      const winFrame = await openConsoleWindow(app, pet);

      await winFrame.locator('#nav .nav-item[data-nav=llm]').click();
      await expect(winFrame.locator('#sec-llm')).toContainText('LLM调用记录', { timeout: 15000 });
      await expect(winFrame.locator('#llm-records')).toContainText('还没有 LLM 调用记录', { timeout: 15000 });
      await expect(winFrame.locator('#llm-detail')).toContainText('暂无可展示的调用信息');
      await expect(winFrame.locator('#llm-refresh')).toBeVisible();

      await winFrame.locator('#nav .nav-item[data-nav=events]').click();
      await expect(winFrame.locator('#event-list')).toBeVisible();
      await expect(winFrame.locator('#event-list')).toContainText('缓冲里共');
    } finally {
      await app.close();
    }
  });

  test('提示词页能列出提示词并保存改动', async () => {
    const { app, pet } = await launch();
    try {
      const winFrame = await openConsoleWindow(app, pet);
      await winFrame.locator('#nav .nav-item[data-nav=prompts]').click();

      const select = winFrame.locator('#prompt-select');
      await expect(select).toBeVisible({ timeout: 15000 });
      await expect.poll(async () => await select.locator('option').count(), { timeout: 15000 }).toBeGreaterThan(0);

      const editor = winFrame.locator('#prompt-editor');
      await expect(editor).toBeVisible();
      const original = await editor.inputValue();
      await editor.fill(`${original}\n<!-- debug-console-e2e -->`);
      await winFrame.locator('#prompt-save').click();
      await expect(winFrame.locator('#prompt-status')).toContainText('已保存', { timeout: 15000 });

      await winFrame.locator('#prompt-reset').click();
      await expect(winFrame.locator('#prompt-status')).toContainText('已恢复默认', { timeout: 15000 });
      await expect(editor).toHaveValue(original);
    } finally {
      await app.close();
    }
  });

  test('事件域拿的是缓冲里的全部，不只是最近的两百条', async () => {
    await seedEvents(300);
    const { app, pet } = await launch();
    try {
      const winFrame = await openConsoleWindow(app, pet);

      await winFrame.locator('#nav .nav-item[data-nav=llm]').click();
      await expect(winFrame.locator('#llm-records .llm-record')).toHaveCount(300, { timeout: 15000 });

      await winFrame.locator('#nav .nav-item[data-nav=events]').click();
      await expect(winFrame.locator('#event-list')).toContainText('缓冲里共 300 条', { timeout: 15000 });

      await winFrame.locator('#event-search').fill('zzz-needle');
      await expect(winFrame.locator('#event-list')).toContainText('符合 1 条', { timeout: 15000 });
    } finally {
      await app.close();
    }
  });
});
