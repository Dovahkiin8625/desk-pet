// 后台任务插件的端到端验证（规格 §5 T3/T4、§6）。
//
// 验的是**用户在任务界面上真能办的事**：
// - 独立窗口的板上看得见派出去的任务与它的状态；
// - 在板上答「允许」→ 工具真的执行了（文件写出来了）；
// - 在板上把任务停掉；
// - 从列表移除后任务从板上消失，但记录还留着；
// - 面板里是一张状态卡（详细的调试在独立窗口里）；
// - 小部件窗口能开出来，显示同一份数据。
//
// 桩模型照 approval-bubble.spec.js 那一套：
// 靠**请求里的工具表**分辨前台与后台（前台带 task.run）。
import { test, expect, _electron as electron } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-tasks');
/** 工作区：审批放行之后，文件写到这里。 */
const WORKSPACE = join(ROOT, '.tmp-e2e-tasks-workspace');

/**
 * 桩接口。
 *
 * @param {object} options
 * @param {Function} options.interaction 前台（带着 task.run 的那一层）
 * @param {Function} options.execution 执行层
 * @param {number} [options.executionDelayMs] 执行层慢一拍
 */
async function startStubLlm({ interaction, execution, executionDelayMs = 1500 }) {
  const timers = new Set();
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      const names = (body.tools || []).map((t) => t?.function?.name || '');
      const isExecution = !names.includes('task.run');
      // 执行层可以「不吭声」：任务就一直跑着，够我们点「停掉」。
      if (isExecution && execution === null) return;
      const reply = isExecution ? execution(body) : interaction(body);
      const wait = isExecution ? executionDelayMs : 50;
      const timer = setTimeout(() => {
        timers.delete(timer);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(reply));
      }, wait);
      timers.add(timer);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    close: () =>
      new Promise((resolve) => {
        for (const t of timers) clearTimeout(t);
        timers.clear();
        server.closeAllConnections?.();
        server.close(resolve);
      }),
  };
}

/** 造一句「调工具」的响应。 */
function toolCall(name, args = {}) {
  return {
    choices: [
      {
        message: {
          tool_calls: [
            { id: `c-${name}`, type: 'function', function: { name, arguments: JSON.stringify(args) } },
          ],
        },
      },
    ],
  };
}

/** 造一句「说点什么」的响应。 */
function say(text) {
  return { choices: [{ message: { content: text } }] };
}

/** 摆一份助理状态：对话开着、语音关着、能派单、工作区指着临时目录。 */
async function writeAssistantState(dir) {
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, 'assistant.json'),
    JSON.stringify(
      {
        greeting: { enabled: false },
        tts: { enabled: false, voiceId: 'female-shaonv', speed: 1, vol: 1, pitch: 0, host: '' },
        tapTalk: { enabled: false, modelSound: false, lines: [] },
        llm: { enabled: true, model: 'stub-model', temperature: 0.7, maxTokens: 800 },
        // 审批策略是 graded：只读放行，写入要问——
        // 所以执行层写文件时一定会弹审批。
        agent: { dispatch: 'auto', workspace: WORKSPACE },
      },
      null,
      2
    )
  );
}

/** 启动 Miya。 */
async function launch(userData, baseUrl) {
  return electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: userData,
      DESK_PET_E2E: '1',
      DESK_PET_LLM_BASE_URL: baseUrl,
      LLM_API_KEY: 'stub-key',
    },
  });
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
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

/** 打开面板。 */
async function openPanel(app, pet) {
  await pet.evaluate(() => window.pet.openPanel());
  const panel = await findWindow(app, '/renderer/panel/index.html');
  expect(panel, '面板窗口没有出现').toBeTruthy();
  await panel.waitForLoadState('domcontentloaded');
  return panel;
}

/** 在面板里搜到「后台任务」并打开它，返回装着插件页面的 iframe。 */
async function openTasksPlugin(panel) {
  await panel.fill('#query', '后台任务');
  await panel.waitForFunction(() => window.__panel?.resultIds?.includes('tasks'), null, {
    timeout: 10000,
  });
  await panel.click('#results li:has-text("后台任务")');
  await panel.waitForFunction(() => window.__panel?.pluginId === 'tasks', null, { timeout: 10000 });
  return panel.frameLocator('#plugin-frame');
}

/**
 * 打开独立窗口，返回装着插件页面的 iframe。
 *
 * 详细的调试都在独立窗口里（面板只留一张状态卡）。
 */
async function openTasksWindow(app, panel) {
  await openTasksPlugin(panel);
  await panel.click('#detach');
  const win = await findWindow(app, 'plugin-window/index.html');
  expect(win, '独立窗口没有出现').toBeTruthy();
  await win.waitForLoadState('domcontentloaded');
  return win.frameLocator('#plugin-frame');
}

/** 读工作区里的文件（没有就返回 null）。 */
async function readWorkspaceFile(name) {
  try {
    return await readFile(join(WORKSPACE, name), 'utf8');
  } catch {
    return null;
  }
}

/** 读助理状态文件。 */
async function readState() {
  try {
    return JSON.parse(await readFile(join(USER_DATA, 'assistant.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** 等工作区里出现某个文件（最多等这么久）。 */
async function waitForFile(name, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const content = await readWorkspaceFile(name);
    if (content !== null) return content;
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}

test.describe('后台任务插件', () => {
  test.beforeEach(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await rm(WORKSPACE, { recursive: true, force: true });
    await mkdir(WORKSPACE, { recursive: true });
  });

  test.afterAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await rm(WORKSPACE, { recursive: true, force: true });
  });

  test('在任务界面上答「允许」：工具真的执行了', async () => {
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('我去看看。');
        return toolCall('task.run', { goal: '写个文件', done_when: '在工作区写好 note.txt' });
      },
      execution: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('写好了。');
        return toolCall('fs.write', { path: 'note.txt', content: '任务界面放行的内容' });
      },
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '在工作区写个 note.txt');
      await panel.press('#query', 'Control+Enter');

      // 独立窗口的板上看得见这个任务：状态是「等你点头」。
      const frame = await openTasksWindow(app, panel);
      const card = frame.locator('#active .tcard[data-task]').first();
      await expect(card).toBeVisible({ timeout: 30000 });
      await expect(card.locator('.tc-tag')).toHaveText('等你点头');

      // 待答的审批也在板上（它与 Miya 气泡是同一份队列）。
      const appr = frame.locator('#pending .appr').first();
      await expect(appr).toBeVisible();
      await expect(appr.locator('.appr-text')).toContainText('写文件');

      // 在**任务界面**上点「允许」。
      await appr.locator('button[data-decision="allow"]').click();

      // 文件真的写了。
      const content = await waitForFile('note.txt');
      expect(content, '在任务界面上点了「允许」但文件没有写').toBe('任务界面放行的内容');
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('前台的审批在界面上说得清是谁要做的', async () => {
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('写好了。');
        // 前台自己写文件：写入要问用户——这张审批不属于任何后台任务。
        return toolCall('fs.write', { path: 'note.txt', content: '前台写的' });
      },
      execution: null,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '帮我写个 note.txt');
      await panel.press('#query', 'Control+Enter');

      const frame = await openTasksWindow(app, panel);
      const appr = frame.locator('#pending .appr').first();
      await expect(appr).toBeVisible({ timeout: 30000 });
      await expect(appr.locator('.appr-text')).toContainText('写文件');
      // 归属不能是空白：它来自当前这一轮对话。
      await expect(appr.locator('.appr-owner')).toHaveText('当前对话');
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('在任务界面上把任务停掉', async () => {
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('我去看看。');
        return toolCall('task.run', { goal: '慢慢查', done_when: '查到东西' });
      },
      // 执行层不吭声：任务一直跑着，够我们点「停掉」。
      execution: null,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '慢慢查点东西');
      await panel.press('#query', 'Control+Enter');

      const frame = await openTasksWindow(app, panel);
      const card = frame.locator('#active .tcard[data-task]').first();
      await expect(card).toBeVisible({ timeout: 30000 });

      await card.locator('button[data-act="cancel"]').click();
      await expect(frame.locator('#message')).toHaveText('停掉了');

      // 停掉的任务还在列表里，只是状态变了。
      const stopped = frame.locator('.tcard[data-task]').first();
      await expect(stopped).toBeVisible({ timeout: 10000 });
      await expect(stopped.locator('.tc-tag')).toHaveText('已取消');
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('从列表移除后任务消失，记录还留着', async () => {
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('我去看看。');
        return toolCall('task.run', { goal: '查完了', done_when: '查到东西' });
      },
      execution: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('查完了。');
        return say('查完了。');
      },
      executionDelayMs: 300,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '查点东西');
      await panel.press('#query', 'Control+Enter');

      const frame = await openTasksWindow(app, panel);
      const finished = frame.locator('.tcard[data-task]').first();
      await expect(finished).toBeVisible({ timeout: 30000 });
      const taskId = await finished.getAttribute('data-task');

      // 移除在详情页里：点开那个任务再移除。
      await finished.click();
      await expect(frame.locator('#detail-title')).toBeVisible();
      await frame.locator('#detail-remove').click();
      await expect(frame.locator('#message')).toHaveText('从列表里移走了');
      await expect(frame.locator('.tcard[data-task]')).toHaveCount(0);

      // 记录还留着（移除只是把它从列表里收起来）。
      await new Promise((r) => setTimeout(r, 1000));
      const state = await readState();
      const records = (state?.chat?.messages || []).filter(
        (m) => m.kind === 'task' && m.meta?.taskId === taskId
      );
      expect(records.length, '移除后记录不见了').toBeGreaterThan(0);
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('面板里是一张状态卡：点一下能开独立窗口', async () => {
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('我去看看。');
        return toolCall('task.run', { goal: '慢慢查', done_when: '查到东西' });
      },
      execution: null,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '慢慢查点东西');
      await panel.press('#query', 'Control+Enter');

      // 面板里只有状态卡：没有任务列表。
      const frame = await openTasksPlugin(panel);
      await expect(frame.locator('#panel-card')).toBeVisible({ timeout: 30000 });
      await expect(frame.locator('.tcard[data-task]')).toHaveCount(0);
      await expect(frame.locator('#pc-title')).toHaveText('慢慢查', { timeout: 30000 });

      // 卡上那个按钮把独立窗口开出来。
      await frame.locator('#pc-open').click();
      const win = await findWindow(app, 'plugin-window/index.html');
      expect(win, '独立窗口没有出现').toBeTruthy();
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('小部件窗口能开出来，显示同一份数据', async () => {
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('我去看看。');
        return toolCall('task.run', { goal: '慢慢查', done_when: '查到东西' });
      },
      execution: null,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '慢慢查点东西');
      await panel.press('#query', 'Control+Enter');

      await openTasksPlugin(panel);
      // 变成桌面小部件：页面原样加载，壳不参与。
      await panel.evaluate(() => document.querySelector('#widget')?.click());
      const widget = await findWindow(app, 'plugins/tasks/pages/board.html');
      expect(widget, '小部件窗口没有出现').toBeTruthy();
      await widget.waitForLoadState('domcontentloaded');

      // 小部件是个状态灯：环、当前任务名、状态字。
      await expect(widget.locator('#wg-ring')).toBeVisible({ timeout: 30000 });
      await expect(widget.locator('#wg-name')).toHaveText('慢慢查', { timeout: 30000 });

      // 小部件自己能收起：头上那个 ✕ 就是干这个的。
      const close = widget.locator('#wg-close');
      await expect(close).toBeVisible();
      await close.click();
      await expect.poll(() => widget.isClosed(), { timeout: 10000 }).toBe(true);
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('小部件实时刷新：开着它派个任务，它自己就看得见', async () => {
    // 以前小部件只有打开时那一份快照：任务后来派了，它一直不知道。
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('我去看看。');
        return toolCall('task.run', { goal: '慢慢查', done_when: '查到东西' });
      },
      execution: null,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      // 先把小部件开出来：这时候还没有任务。
      await openTasksPlugin(panel);
      await panel.evaluate(() => document.querySelector('#widget')?.click());
      const widget = await findWindow(app, 'plugins/tasks/pages/board.html');
      expect(widget, '小部件窗口没有出现').toBeTruthy();
      await widget.waitForLoadState('domcontentloaded');
      await expect(widget.locator('#wg-name')).toHaveText('现在没有在跑的任务');

      // 回到搜索视图：现在只有小部件这一个界面挂着这个插件。
      await panel.click('#back');

      // 派个任务。
      await panel.fill('#query', '慢慢查点东西');
      await panel.press('#query', 'Control+Enter');

      // 小部件自己就更新了——它每秒拿一份新的。
      await expect(widget.locator('#wg-name')).toHaveText('慢慢查', { timeout: 15000 });
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('点开任务看得见详情：创建时刻、耗时与每一步', async () => {
    const stub = await startStubLlm({
      interaction: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('我去看看。');
        return toolCall('task.run', { goal: '列个目录', done_when: '列出工作区里的东西' });
      },
      execution: (body) => {
        const last = (body.messages || []).at(-1) || {};
        if (last.role === 'tool') return say('列好了。');
        // 读文件不用点头：这一步会真的跑掉，详情页上就有了一步。
        return toolCall('fs.list', { path: '.' });
      },
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '列一下工作区');
      await panel.press('#query', 'Control+Enter');

      const frame = await openTasksWindow(app, panel);
      const card = frame.locator('.tcard[data-task]').first();
      await expect(card).toBeVisible({ timeout: 30000 });

      // 点开它：进详情。
      await card.click();
      await expect(frame.locator('#detail-title')).toHaveText('列个目录');
      await expect(frame.locator('#detail-meta')).toContainText('创建于');
      await expect(frame.locator('#detail-meta')).toContainText(/已用|耗时/);
      // 原始指令也在：任务到底让谁去干什么。
      await expect(frame.locator('#detail-prompt')).toContainText('列个目录');

      // 每一步：说的是调了什么工具。
      await expect(frame.locator('#detail-steps .sp-tool').first()).toHaveText('fs.list', {
        timeout: 30000,
      });
      // 人话标签改成悬停提示：看板是排查用的，悬停能看懂就行。
      await expect(frame.locator('#detail-steps .sp-tool').first()).toHaveAttribute(
        'title',
        '列目录',
      );

      // 回总览。
      await frame.locator('#detail-back').click();
      await expect(frame.locator('#overview')).toBeVisible();
      await expect(frame.locator('#detail')).toBeHidden();
    } finally {
      await app.close();
      await stub.close();
    }
  });
});
