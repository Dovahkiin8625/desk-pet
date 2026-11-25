// 调试控制台的端到端验证。
//
// 它现在是**宿主的一个模块**（不是插件）：
// 不在面板的搜索框里，调试模式开着时从右键菜单进。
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

/**
 * 打开调试台。
 *
 * 右键菜单是原生的，自动化点不着——这里走同一条主进程通道
 * （右键菜单那一项点的也是它）。
 */
async function openConsoleWindow(app, pet) {
  await pet.evaluate(() => window.pet.openDebugConsole());
  const win = await findWindow(app, '/renderer/debug/console.html');
  expect(win, '调试台的窗口没有出现').toBeTruthy();
  await win.waitForLoadState('domcontentloaded');
  await expect(win.locator('#shell')).toBeVisible({ timeout: 15000 });
  return win;
}

test.describe('调试控制台', () => {
  test.beforeEach(async () => {
    await prepareUserData();
  });

  test('不在面板的搜索框里，但能打开自己的窗口', async () => {
    const { app, pet } = await launch();
    try {
      // 面板的搜索框里搜不到它。
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      expect(panel, '面板窗口没有出现').toBeTruthy();
      await panel.waitForLoadState('domcontentloaded');
      await panel.fill('#query', '调试');
      await panel.waitForTimeout(500);
      const ids = await panel.evaluate(() => window.__panel?.resultIds || []);
      expect(ids).not.toContain('debug-console');

      // 但窗口能开。
      const win = await openConsoleWindow(app, pet);
      await expect(win.locator('#nav .nav-item')).toHaveCount(7);
    } finally {
      await app.close();
    }
  });

  test('七个域都能进；Agent 只保留任务输入与执行过程', async () => {
    const { app, pet } = await launch();
    try {
      const win = await openConsoleWindow(app, pet);

      const nav = win.locator('#nav .nav-item');
      await expect(nav).toHaveCount(7);
      for (const key of ['overview', 'llm', 'agent', 'plugins', 'prompts', 'events', 'growth']) {
        await expect(win.locator(`#nav .nav-item[data-nav=${key}]`)).toBeVisible();
        await win.locator(`#nav .nav-item[data-nav=${key}]`).click();
        await expect(win.locator(`#sec-${key}`)).toBeVisible();
      }

      await win.locator('#nav .nav-item[data-nav=agent]').click();
      await expect(win.locator('#agent-prompt')).toBeVisible();
      await expect(win.locator('#agent-run')).toBeVisible();
      await expect(win.locator('#agent-process')).toBeVisible();
      await expect(win.locator('#agent-tools')).toHaveCount(0);
      await expect(win.locator('#agent-approvals')).toHaveCount(0);
      await expect(win.locator('#agent-history')).toHaveCount(0);
    } finally {
      await app.close();
    }
  });

  test('成长分区能看数据，也能改等级与打卡', async () => {
    const { app, pet } = await launch();
    try {
      const win = await openConsoleWindow(app, pet);
      await win.locator('#nav .nav-item[data-nav=growth]').click();
      const root = win.locator('#growth');
      await expect(root).toBeVisible({ timeout: 15000 });

      // 六张卡：等级与经验、打卡、答题、陪伴、藏品解锁、重置。
      await expect(root.locator('.growth-card')).toHaveCount(6);
      const titles = await root.locator('.growth-card .ov-title').allInnerTexts();
      expect(titles).toEqual(
        expect.arrayContaining(['等级与经验', '打卡', '答题', '陪伴', '藏品解锁', '重置']),
      );

      // 等级：填 5，点「设为该等级」，界面上的当前等级跟着变。
      const levelCard = root.locator('.growth-card').first();
      await levelCard.locator('input[type="number"]').first().fill('5');
      await levelCard.locator('button[data-act="level"]').click();
      await expect(levelCard.locator('.muted-text')).toContainText('当前 Lv.5', { timeout: 15000 });

      // 打卡：连续天数改成 7 再保存。
      const checkinCard = root.locator('.growth-card').nth(1);
      await checkinCard.locator('input[type="number"]').first().fill('7');
      await checkinCard.locator('button[data-act="checkin"]').click();
      await expect
        .poll(async () => await checkinCard.locator('input[type="number"]').first().inputValue(), {
          timeout: 15000,
        })
        .toBe('7');
    } finally {
      await app.close();
    }
  });

  test('插件页可选择插件并调试技能与工具', async () => {
    const { app, pet } = await launch();
    try {
      const win = await openConsoleWindow(app, pet);
      await win.locator('#nav .nav-item[data-nav=plugins]').click();

      const select = win.locator('#plugin-select');
      await expect(select).toBeVisible({ timeout: 15000 });
      await expect
        .poll(async () => await select.locator('option').count(), { timeout: 15000 })
        .toBeGreaterThan(0);
      await expect(win.locator('#plugin-info')).toBeVisible();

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
      await expect(win.locator('#plugin-tools')).toBeVisible();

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
        await expect(win.locator('#plugin-skill-body')).toBeVisible({ timeout: 15000 });
        const editor = win.locator('#skill-editor');
        await expect(editor).toBeVisible();
        const original = await editor.inputValue();
        await editor.fill(original + '\n\n<!-- debug-console-e2e -->');
        await win.locator('#skill-tab-preview').click();
        await expect(win.locator('#skill-preview')).toBeVisible();
        await expect(win.locator('#skill-preview')).toContainText('debug-console-e2e');
        await win.locator('#skill-tab-edit').click();
        await win.locator('#skill-save').click();
        await expect(win.locator('#skill-status')).toContainText('已保存', { timeout: 15000 });
        // 还原内容
        await editor.fill(original);
        await win.locator('#skill-save').click();
        await expect(win.locator('#skill-status')).toContainText('已保存', { timeout: 15000 });
      }

      // 打开一个工具的调试抽屉
      if (toolOptionValue) {
        await select.selectOption(toolOptionValue);
        const tools = win.locator('#plugin-tools .tool-row');
        const count = await tools.count();
        if (count > 0) {
          await tools.first().click();
          const drawer = win.locator('.dp-drawer');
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
      const win = await openConsoleWindow(app, pet);

      await win.locator('#nav .nav-item[data-nav=llm]').click();
      await expect(win.locator('#sec-llm')).toContainText('LLM调用记录', { timeout: 15000 });
      await expect(win.locator('#llm-records')).toContainText('还没有 LLM 调用记录', { timeout: 15000 });
      await expect(win.locator('#llm-detail')).toContainText('暂无可展示的调用信息');
      await expect(win.locator('#llm-refresh')).toBeVisible();

      await win.locator('#nav .nav-item[data-nav=events]').click();
      await expect(win.locator('#event-list')).toBeVisible();
      await expect(win.locator('#event-list')).toContainText('缓冲里共');
    } finally {
      await app.close();
    }
  });

  test('提示词页能列出提示词并保存改动', async () => {
    const { app, pet } = await launch();
    try {
      const win = await openConsoleWindow(app, pet);
      await win.locator('#nav .nav-item[data-nav=prompts]').click();

      const select = win.locator('#prompt-select');
      await expect(select).toBeVisible({ timeout: 15000 });
      await expect
        .poll(async () => await select.locator('option').count(), { timeout: 15000 })
        .toBeGreaterThan(0);

      const editor = win.locator('#prompt-editor');
      await expect(editor).toBeVisible();
      const original = await editor.inputValue();
      await editor.fill(`${original}\n<!-- debug-console-e2e -->`);
      await win.locator('#prompt-save').click();
      await expect(win.locator('#prompt-status')).toContainText('已保存', { timeout: 15000 });

      await win.locator('#prompt-reset').click();
      await expect(win.locator('#prompt-status')).toContainText('已恢复默认', { timeout: 15000 });
      await expect(editor).toHaveValue(original);
    } finally {
      await app.close();
    }
  });

  test('事件域拿的是缓冲里的全部，不只是最近的两百条', async () => {
    await seedEvents(300);
    const { app, pet } = await launch();
    try {
      const win = await openConsoleWindow(app, pet);

      await win.locator('#nav .nav-item[data-nav=llm]').click();
      await expect(win.locator('#llm-records .llm-record')).toHaveCount(300, { timeout: 15000 });

      await win.locator('#nav .nav-item[data-nav=events]').click();
      await expect(win.locator('#event-list')).toContainText('缓冲里共 300 条', { timeout: 15000 });

      await win.locator('#event-search').fill('zzz-needle');
      await expect(win.locator('#event-list')).toContainText('符合 1 条', { timeout: 15000 });
    } finally {
      await app.close();
    }
  });
});
