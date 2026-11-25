// 统一 agent 的端到端验证。
//
// 盯的是四件事：
//   1. **交出去 → 完成通知**：用户发一句要动手的话，Miya 先应一句，
//      做完再冒出一条结果；
//   2. **中途搭话不丢结果**：任务跑着的时候用户又说话，
//      两句答复都要在（这是旧版最硬的那条 bug）；
//   3. **说「停掉刚才那个」**：任务真的停了；
//   4. **模型不认工具**：退回普通对话，而且把这件事告诉用户。
//
// 桩接口靠**请求里的工具表**分辨前台与后台：
// 前台带着 task.run（它管得住任务），后台不带。
//
// **两边的延时是分开的**：前台要秒级回应（几十毫秒），
// 后台可以慢慢跑（几秒）——这样才能造出「任务还在跑」的窗口。
import { test, expect, _electron as electron } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// 退回普通对话时要对用户说的那句话（规格 §10.4）。
//
// **从源码里取**，不在这儿抄一份：抄的那份会跟改坏的那份一起悄悄过期。
import { FALLBACK_NOTICE } from '../../src/main/assistant/layer/foreground.js';
// 过程播报的短句也是从源码里取：抄的那份会跟改坏的那份一起悄悄过期。
import { PROGRESS_LINES } from '../../src/shared/assistant.js';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-two-layer');

/**
 * 桩接口。
 *
 * @param {object} handlers
 * @param {Function} handlers.foreground 前台怎么回（拿到请求体）
 * @param {Function} handlers.background  后台怎么回
 * @param {number} [handlers.delayMs] 前台的延时
 * @param {number} [handlers.backgroundDelayMs] 后台的延时
 *
 * **处理器可以回「出错」**：回 `{ status, body }` 就按那个状态码与原文回，
 * 不用回正常响应。用来造「模型不认工具调用」那种 400（规格 §10.4 的退路）。
 */
async function startStubLlm({
  foreground,
  background,
  delayMs = 50,
  backgroundDelayMs = 50,
}) {
  // 挂起的定时器：关服时一并清掉，否则进程要等它们跑完才退。
  const timers = new Set();
  // 记下每一次请求：断言「模型为了回答多花了几次往返」要用。
  const seen = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      const names = (body.tools || []).map((t) => t?.function?.name || '');
      const isBackground = !names.includes('task.run');
      seen.push({ isBackground, body });
      const reply = isBackground ? background(body) : foreground(body);
      // 回 `{ status, body }` = 这个请求要出错。
      const isError = Boolean(reply) && typeof reply === 'object' && 'status' in reply;
      const wait = isBackground ? backgroundDelayMs : delayMs;
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (isError) {
          res.writeHead(reply.status, { 'content-type': 'application/json' });
          res.end(String(reply.body ?? ''));
          return;
        }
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
    seen,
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

/** 摆一份助理状态：对话开着、语音关着、能派单。 */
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
        // **这个字段 Task 6 才读得到**：状态的清洗会把 `agent` 整块换掉，
        // Task 6 之前这个键存不住（读出来是 undefined）。
        // 现在派单本来就是开着的（`dispatchEnabled()` 恒为 true），
        // 所以照样跑得通——Task 6 之后这里才真的起作用。
        agent: { dispatch: 'auto' },
      },
      null,
      2
    )
  );
}

/** 启动 Miya。 */
async function launch(userData, baseUrl, extraEnv = {}) {
  return electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: userData,
      DESK_PET_E2E: '1',
      DESK_PET_LLM_BASE_URL: baseUrl,
      LLM_API_KEY: 'stub-key',
      ...extraEnv,
    },
  });
}

/** 在所有窗口里按 URL 找某一个。 */
async function findWindow(app, part, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const w of app.windows()) {
      if (w.url().includes(part)) return w;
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

/** 记下气泡里**依次**出现过哪些字。 */
async function recordBubble(bubble) {
  await bubble.evaluate(() => {
    window.__seen = [];
    const record = () => {
      // **每次重新找元素**：气泡窗口刚打开时里面可能还没那个节点，
      // 抓住一次就再也不动了，记出来的会是空的。
      const el = document.getElementById('text');
      const t = (el?.textContent || '').trim();
      if (t && window.__seen.at(-1) !== t) window.__seen.push(t);
    };
    record();
    window.__recorder = setInterval(record, 30);
  });
}

/** 读助理状态文件。 */
async function readState() {
  try {
    return JSON.parse(await readFile(join(USER_DATA, 'assistant.json'), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * 等状态文件里出现某条记录。
 *
 * 落盘是防抖的（300ms），所以只能等，不能直接读一次。
 */
async function waitForState(pick, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = await readState();
    const hit = state ? pick(state) : null;
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

test.describe('统一 agent', () => {
  test.beforeAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test.afterAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test('派单 → 完成通知：两句都在', async () => {
    const stub = await startStubLlm({
      foreground: (body) => {
        // 前台：第一轮派单，第二轮给答复。
        const already = (body.messages || []).some((m) => m.role === 'tool');
        return already ? say('我去看看。') : toolCall('task.run', { goal: '查视频', done_when: '列出所有视频' });
      },
      background: () => say('video 下有 3 个视频。'),
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', 'video 下有什么');
      await panel.press('#query', 'Control+Enter');

      const bubble = await findWindow(app, '/src/renderer/bubble/index.html', 10000);
      expect(bubble, '气泡窗口没有出现').toBeTruthy();
      await bubble.waitForLoadState('domcontentloaded');
      await recordBubble(bubble);

      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('3 个视频')),
        null,
        { timeout: 30000 }
      );
      const seen = await bubble.evaluate(() => window.__seen);

      // 派单时先应一句。
      expect(seen.some((t) => t.includes('我去看看')), `没看到派单时的答复：${JSON.stringify(seen)}`).toBe(true);
      // 做完之后是结果句。
      expect(seen.at(-1)).toContain('3 个视频');

      // **这一轮是两轮**：派单占一轮、答复占一轮。
      //
      // **按分类挑记录，不按文案挑**：文案一改，断言就变成「找不到记录」，
      // 报错指错方向。前台答复是唯一「kind 为 reply 且没有任务号」的那条。
      const reply = await waitForState((s) => {
        const list = (s?.chat?.messages || []).filter(
          (m) => m.kind === 'reply' && !m.meta?.taskId
        );
        return list[list.length - 1] || null;
      });
      expect(reply, '状态文件里没有前台答复的记录').toBeTruthy();
      expect(reply.meta.rounds, `轮数不对：${JSON.stringify(reply.meta)}`).toBe(2);
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('问「那个怎么样了」：状态写在提示词里，模型不用调工具', async () => {
    // 用户的要求就是「随时能问 Miya 某某工作怎么样了」——
    // 这道防线落在**提示词**上：状态块在提示词里，模型一眼就能答，
    // 一次工具往返都不用花。
    const stub = await startStubLlm({
      foreground: (body) => {
        const msgs = body.messages || [];
        const last = String(msgs.at(-1)?.content || '');
        if (last.includes('怎么样了')) {
          // 第二问：**直接答**，一个工具都不调。
          return say('还在跑，我盯着呢。');
        }
        const already = msgs.some((m) => m.role === 'tool');
        return already ? say('我去看看。') : toolCall('task.run', { goal: '查视频', done_when: '列出所有视频' });
      },
      background: () => say('video 下有 3 个视频。'),
      // 后台拖着：让那件事在第二问时还在跑。
      backgroundDelayMs: 8000,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', 'video 下有什么');
      await panel.press('#query', 'Control+Enter');

      // 等派单落地、也等第一句答复落地。
      await waitForState((s) =>
        (s?.chat?.messages || []).find((m) => m.kind === 'dispatch' && m.meta?.taskId)
      );
      const bubble = await findWindow(app, '/src/renderer/bubble/index.html', 10000);
      expect(bubble, '气泡窗口没有出现').toBeTruthy();
      await bubble.waitForLoadState('domcontentloaded');
      await recordBubble(bubble);
      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('我去看看')),
        null,
        { timeout: 30000 }
      );

      const before = stub.seen.filter((r) => !r.isBackground).length;
      await panel.fill('#query', '那个怎么样了');
      await panel.press('#query', 'Control+Enter');

      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('盯着呢')),
        null,
        { timeout: 30000 }
      );

      // **只发了一次请求**：模型没有为了回答而调工具。
      const asked = stub.seen.filter((r) => !r.isBackground).length;
      expect(asked - before, `回答「怎么样了」多花了几次模型请求：${asked - before}`).toBe(1);

      // 状态块在提示词里：模型看得到那件事在忙什么。
      const system = stub.seen.filter((r) => !r.isBackground).at(-1)?.body?.messages?.[0]?.content || '';
      expect(system, '提示词里没有状态块').toContain('你手头在做的事');
      expect(system, '状态块里没有那件事的标题').toContain('查视频');
      // **工具在请求的 tools 字段里，不在提示词里**：
      // 抄一份进提示词只是让每一步多花一份 token（而且抄的那份是丢信息的）。
      const lastBody = stub.seen.filter((r) => !r.isBackground).at(-1)?.body || {};
      const toolNames = (lastBody.tools || []).map((t) => t?.function?.name || '');
      expect(toolNames, '请求里没有工具表').toContain('task.run');
      expect(system, '提示词里不该再抄一遍工具表').not.toContain('task.run');
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('真对话写出过程记录：状态文件里有一条模型原话', async () => {
    // **这道防线只能落在 e2e 上**：
    // 前台的记录靠 `index.js` 里的 `appendRecord: appendChatRecord` 接上，
    // 而后端的默认值是 `appendRecord = () => {}`——
    // 接线一没，前台就静默地什么都不记，页面上「模型说了什么」永远是空的，
    // **而且不报错**。`index.js` 依赖 electron，node --test 跑不了。
    const stub = await startStubLlm({
      foreground: () => say('我先看看。'),
      background: () => say('不该走到的后台。'),
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '说点什么');
      await panel.press('#query', 'Control+Enter');

      // 落盘有 300ms 防抖，得等。
      const model = await waitForState((s) =>
        (s?.chat?.messages || []).find(
          (m) => m.kind === 'model' && m.meta?.layer === 'interaction'
        )
      );
      expect(
        model,
        '前台的过程记录没写出来：生产接线（index.js 的 appendRecord）漏了吧'
      ).toBeTruthy();
      expect(model.text, `模型原话不对：${JSON.stringify(model)}`).toContain('我先看看');
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('任务跑着的时候用户又说话：两句答复都在', async () => {
    const stub = await startStubLlm({
      foreground: (body) => {
        const msgs = body.messages || [];
        const last = msgs.at(-1) || {};
        // 轮内的后续调用（工具结果刚回来）：给个答复。
        if (last.role === 'tool') return say('我去看看。');
        // **按用户那句话分辨**：插话那句直接答，其余派单。
        //
        // 以前这里是「请求里有没有 role:'tool' 的消息」——
        // 可历史里根本没有 tool 消息（只有 user/assistant），
        // 于是插话那句也被当成派单，派出第二个任务：
        // 「查完了」就不知道是哪个任务的结果，这条用例也白写了。
        const asked = String(last.content || '');
        if (asked.includes('顺便')) return say('顺便说一句。');
        return toolCall('task.run', { goal: '查视频', done_when: '列出所有视频' });
      },
      // 后台慢一点：留出用户插话的时间。
      background: () => say('查完了。'),
      // **前台也要慢**：第一轮得还没答完，用户就说了第二句——
      // 上一轮的答复这时才回来（它不能被这一轮顶掉）。
      delayMs: 600,
      backgroundDelayMs: 1500,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', 'video 下有什么');
      await panel.press('#query', 'Control+Enter');

      const bubble = await findWindow(app, '/src/renderer/bubble/index.html', 10000);
      expect(bubble, '气泡窗口没有出现').toBeTruthy();
      await bubble.waitForLoadState('domcontentloaded');
      await recordBubble(bubble);

      // 任务还在跑：用户又说话了。
      await panel.fill('#query', '顺便问一句');
      await panel.press('#query', 'Control+Enter');

      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('顺便说一句')),
        null,
        { timeout: 30000 }
      );
      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('查完了')),
        null,
        { timeout: 30000 }
      );
      const seen = await bubble.evaluate(() => window.__seen);

      // **三句都在**：派单的答复、插话的答复、任务的结果。
      expect(seen.some((t) => t.includes('我去看看')), `派单的答复丢了：${JSON.stringify(seen)}`).toBe(true);
      expect(seen.some((t) => t.includes('顺便说一句')), `插话的答复丢了：${JSON.stringify(seen)}`).toBe(true);
      expect(seen.some((t) => t.includes('查完了')), `任务的结果丢了：${JSON.stringify(seen)}`).toBe(true);

      // **只派了一个任务**：插话那句不该再派一个单。
      // 不钉住这个，「查完了」就不知道是哪个任务的结果，
      // 上面的断言也就跟着含糊了。
      const state = await readState();
      const dispatches = (state?.chat?.messages || []).filter((m) => m.kind === 'dispatch');
      expect(dispatches.length, `不该派出第二个任务：${JSON.stringify(dispatches)}`).toBe(1);
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('说「停掉刚才那个」：任务真的停了', async () => {
    const stub = await startStubLlm({
      foreground: (body) => {
        const msgs = body.messages || [];
        const last = msgs.at(-1) || {};
        // 轮内的后续调用（工具结果刚回来）：给个答复。
        if (last.role === 'tool') {
          const toolText = String(last.content || '');
          return say(toolText.includes('停掉') ? '好，停掉了。' : '我去看看。');
        }
        const asked = String(last.content || '');
        if (asked.includes('停掉')) {
          // **从对话里找任务号**：真实的模型就是这么知道该停哪个的——
          // 前台看得见自己派过的单（dispatch 记录，规格 §6）。
          // 找不到就说明那条记录没进上下文，这条 e2e 正是要抓这个。
          const all = msgs.map((m) => String(m.content || '')).join('\n');
          // 派单记录现在写的是「开始做：查视频 <编号>」。
          const at = all.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/);
          if (!at) return say('我不知道要停哪个任务。');
          return toolCall('task.cancel', { taskId: at[1] });
        }
        return toolCall('task.run', { goal: '查视频', done_when: '列出所有视频' });
      },
      background: () => say('video 下有 3 个视频。'),
      // 后台拖着：留出用户喊停的窗口。
      backgroundDelayMs: 8000,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', 'video 下有什么');
      await panel.press('#query', 'Control+Enter');

      // 等派单落地：任务号写进状态里了。
      const dispatched = await waitForState((s) =>
        (s?.chat?.messages || []).find((m) => m.kind === 'dispatch' && m.meta?.taskId)
      );
      expect(dispatched, '没有派单记录').toBeTruthy();

      // **先把气泡记录器装上再喊停**：不然「好，停掉了」可能一闪而过。
      const bubble = await findWindow(app, '/src/renderer/bubble/index.html', 10000);
      expect(bubble, '气泡窗口没有出现').toBeTruthy();
      await bubble.waitForLoadState('domcontentloaded');
      await recordBubble(bubble);

      await panel.fill('#query', '停掉刚才那个');
      await panel.press('#query', 'Control+Enter');

      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('好，停掉了')),
        null,
        { timeout: 30000 }
      );

      // **任务真的停了**：状态文件里这个任务的状态是「已取消」。
      const cancelled = await waitForState((s) =>
        (s?.chat?.messages || []).find(
          (m) =>
            m.kind === 'task' &&
            m.meta?.taskId === dispatched.meta.taskId &&
            m.meta?.status === 'cancelled'
        )
      );
      expect(cancelled, `任务没有被取消：${dispatched.meta.taskId}`).toBeTruthy();

      // 取消的任务**不该**再冒出一条「这件事没做成」。
      //
      // **查记录，不查气泡**：失败通知要是真来了，会排在 15 秒的
      // 聊天回复后面（气泡一次只显示一条）——那时候它还没上屏，
      // 断言气泡等于什么都没断言。记录才是证据：通知是**先写记录、
      // 再说话**的，所以记录里有就说明它说过了。
      // 落盘有 300ms 的防抖，给它一点时间。
      await new Promise((r) => setTimeout(r, 1500));
      const state = await readState();
      const failures = (state?.chat?.messages || []).filter((m) =>
        String(m.text || '').includes('没做成')
      );
      expect(
        failures.map((m) => m.text),
        '取消的任务不该记一条「没做成」'
      ).toHaveLength(0);
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('前台答复的记录：带轮数与模型名', async () => {
    const stub = await startStubLlm({
      foreground: () => say('这条答复带了轮数。'),
      background: () => say('不该走到的后台。'),
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '记录一下');
      await panel.press('#query', 'Control+Enter');

      // **只挑前台答复那一条**：状态文件里还有别的 assistant 记录
      // （派单、任务状态、完成通知、模型原话），它们不是这一轮。
      // 前台答复是唯一「kind 为 reply 且没有任务号」的那条——
      // **不按文案挑**：桩文案一改，断言就变成「找不到记录」，报错指错方向。
      const reply = await waitForState((s) => {
        const list = (s?.chat?.messages || []).filter(
          (m) => m.kind === 'reply' && !m.meta?.taskId
        );
        return list[list.length - 1] || null;
      });
      expect(reply, '状态文件里没有前台答复的记录').toBeTruthy();

      expect(reply.meta.rounds, `轮数不对：${JSON.stringify(reply.meta)}`).toBe(1);
      expect(reply.meta.model, `模型名不对：${JSON.stringify(reply.meta)}`).toBe('stub-model');
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('模型不认工具：退回普通对话，而且告诉用户', async () => {
    const stub = await startStubLlm({
      foreground: (body) => {
        const asked = String(body.messages?.at(-1)?.content || '');
        // 这个模型不认工具调用：回 400，**原文里提到工具**。
        // （要提到工具，主进程才认得出这是「不支持工具」而不是别的错——
        //  上下文超长、key 不对也都是 400。）
        if (asked.includes('工具')) {
          return {
            status: 400,
            body: '{"error":{"message":"tools are not supported by this model"}}',
          };
        }
        return say('你好。');
      },
      // 退回之后走的是**普通对话**（请求里不带 tools），
      // 桩接口把它当后台那支处理，回一句普通答复。
      background: () => say('普通对话的答复。'),
      backgroundDelayMs: 1500,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      // **先来一句普通的**：把气泡窗口开出来、等它就绪。
      // 不然那句「退回」的话可能赶上气泡页还没加载完，
      // 跟答案挤在同一次补发里——它一闪就没了，压根测不出来。
      await panel.fill('#query', '你好');
      await panel.press('#query', 'Control+Enter');

      const bubble = await findWindow(app, '/src/renderer/bubble/index.html', 10000);
      expect(bubble, '气泡窗口没有出现').toBeTruthy();
      await bubble.waitForLoadState('domcontentloaded');
      await recordBubble(bubble);
      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('你好')),
        null,
        { timeout: 30000 }
      );

      // 这一句模型不认工具：接口回 400。
      await panel.fill('#query', '你支持工具调用吗');
      await panel.press('#query', 'Control+Enter');

      await bubble.waitForFunction(
        (notice) => (window.__seen || []).some((t) => t.includes(notice)),
        FALLBACK_NOTICE,
        { timeout: 30000 }
      );
      await bubble.waitForFunction(
        () => (window.__seen || []).some((t) => t.includes('普通对话的答复')),
        null,
        { timeout: 30000 }
      );
      const seen = await bubble.evaluate(() => window.__seen);

      // **气泡上真的出现了那句退回的话**（规格 §10.4：用户被告知）。
      expect(
        seen.some((t) => t.includes(FALLBACK_NOTICE)),
        `气泡上没有那句退回的话：${JSON.stringify(seen)}`
      ).toBe(true);
      // 也真的按普通对话答了。
      expect(
        seen.some((t) => t.includes('普通对话的答复')),
        `没有普通对话的答复：${JSON.stringify(seen)}`
      ).toBe(true);
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('干活的时候 Miya 有个样子，做完了就闲下来', async () => {
    const stub = await startStubLlm({
      foreground: (body) => {
        // 第一轮动手（派出去），第二轮才把话说完。
        const already = (body.messages || []).some((m) => m.role === 'tool');
        return already
          ? say('交出去了。')
          : toolCall('task.run', { goal: '做点事', done_when: '做完' });
      },
      background: () => say('做完了。'),
      // **慢一点**：够断言「模型还在跑的时候 Miya 在忙」。
      delayMs: 2500,
    });
    await writeAssistantState(USER_DATA);
    const app = await launch(USER_DATA, stub.baseUrl);
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '做点事');
      await panel.press('#query', 'Control+Enter');

      // 模型还在跑、还没动手：Miya 在「在想」。
      await pet.waitForFunction(() => window.__pet?.state === 'thinking', null, { timeout: 15000 });
      // 动手了：Miya 换成「在动手」的样子。
      await pet.waitForFunction(() => window.__pet?.state === 'working', null, { timeout: 15000 });
      // 全都干完了：回到待机。
      await pet.waitForFunction(() => window.__pet?.state === 'idle', null, { timeout: 30000 });
    } finally {
      await app.close();
      await stub.close();
    }
  });

  test('事情还在做：气泡上说一句「还在干嘛」', async () => {
    const stub = await startStubLlm({
      foreground: () => say('这条答复慢一点。'),
      background: () => say('不该走到的后台。'),
      delayMs: 4000,
    });
    await writeAssistantState(USER_DATA);
    // 过程播报默认十分钟一句——等不起。测试里把它调密。
    const app = await launch(USER_DATA, stub.baseUrl, { DESK_PET_PROGRESS_INTERVAL_MS: '600' });
    try {
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      const panel = await openPanel(app, pet);

      await panel.fill('#query', '做点事');
      await panel.press('#query', 'Control+Enter');

      const bubble = await findWindow(app, '/src/renderer/bubble/index.html', 10000);
      expect(bubble, '气泡窗口没有出现').toBeTruthy();
      await bubble.waitForLoadState('domcontentloaded');
      await recordBubble(bubble);

      // **只认过程播报的那几句**：「先应一声」的话不算——
      // 那是另一个机制（见 chat/ack.js），认错了就白测了。
      const lines = [...PROGRESS_LINES.thinking, ...PROGRESS_LINES.working];
      await bubble.waitForFunction(
        (pool) => (window.__seen || []).some((t) => pool.includes(t.trim())),
        lines,
        { timeout: 30000 }
      );
    } finally {
      await app.close();
      await stub.close();
    }
  });
});
