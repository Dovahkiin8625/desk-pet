import test from 'node:test';
import assert from 'node:assert/strict';

import createDebugConsolePlugin from '../../plugins/debug-console/main.js';

/**
 * 调试控制台（主进程侧）。
 */

function fakeCtx(overrides = {}) {
  const calls = {
    update: [],
    say: [],
    chat: [],
    runTool: [],
    openWindow: [],
    setEnabled: [],
    setAgentEnabled: [],
    writePluginSkill: [],
    savedPrompt: [],
    resetPrompt: [],
  };
  const ctx = {
    assistant: {
      getState: () => ({
        llm: {
          model: 'm1',
          baseUrl: 'https://a/v1',
          temperature: 0.7,
          maxTokens: 800,
          maxTokensField: 'max_tokens',
        },
        agent: { dispatch: 'auto', approval: { policy: 'graded' } },
      }),
      statusView: () => ({ text: '一切正常', cpu: 3 }),
      update: (patch) => {
        calls.update.push(patch);
        return { ok: true };
      },
      say: (text, options) => calls.say.push({ text, options }),
      agentTools: {
        listAll: () => [
          {
            name: 'fs.read',
            label: '读文件',
            description: '读一个文件',
            parameters: { type: 'object', properties: { path: { type: 'string' } } },
            returns: '文本',
            risk: 'read',
            owner: 'builtin',
            enabled: true,
            run: () => '不该被带出去',
          },
          {
            name: 'scheduler.run',
            label: '跑任务',
            description: '执行调度任务',
            parameters: { type: 'object', properties: { id: { type: 'string' } } },
            returns: '结果',
            risk: 'exec',
            owner: 'scheduler',
            enabled: true,
            run: () => '不该被带出去',
          },
        ],
      },
      agentSkills: { list: () => [{ name: 'scheduler', description: '管定时任务' }] },
      debug: {
        enabled: () => true,
        chat: async (params) => {
          calls.chat.push(params);
          return { ok: true, text: '好', durationMs: 12, request: params, response: { raw: 1 } };
        },
        keyStatus: async () => ({
          llm: { configured: true, mask: '****8f2a' },
        }),
        listEvents: async (query) => {
          calls.listEvents = query;
          return { items: [{ id: '1', ts: 1, type: 'llm.call' }], total: 1 };
        },
        clearEvents: async () => ({ ok: true }),
        onEvent: () => () => {},
        listPrompts: () => [
          { key: 'chat.system', label: '普通对话系统提示词', text: '原文', default: '原文', overridden: false, placeholders: [] },
        ],
        savePrompt: async (key, text) => {
          calls.savedPrompt.push({ key, text });
          return { ok: true };
        },
        resetPrompt: async (key) => {
          calls.resetPrompt.push(key);
          return { ok: true };
        },
        runTool: async (params) => {
          calls.runTool.push(params);
          return { ok: true, result: '结果' };
        },
      },
    },
    agent: {
      run: async (prompt) => ({ ok: true, taskId: 'task-1', prompt }),
      steer: async (taskId, note) => ({ ok: true, taskId, note }),
      archive: async (taskId) => ({ ok: true, taskId }),
      cancel: async (taskId) => ({ ok: true, taskId }),
      tasks: async () => [{ taskId: 'task-1', title: '干活', status: 'running', steps: [] }],
      approvals: async () => [{ id: 'a1', title: '删文件', risk: 'exec' }],
      answerApproval: async (id, decision) => ({ ok: true, id, decision }),
      history: () => [{ kind: 'chat', text: '你好' }],
      onEvent: () => () => {},
    },
    host: {
      listAll: () => [
        {
          id: 'scheduler',
          name: '定时任务',
          description: '管理定时任务',
          enabled: true,
          agentEnabled: true,
          hasAgent: true,
          tools: [{ name: 'scheduler.run', label: '跑任务', description: '执行', parameters: { type: 'object', properties: {} }, returns: '', risk: 'exec' }],
          skill: { name: 'scheduler', description: '管定时任务' },
          source: 'bundled',
        },
      ],
      setEnabled: async (id, enabled) => {
        calls.setEnabled.push({ id, enabled });
        return { ok: true };
      },
      setAgentEnabled: async (id, enabled) => {
        calls.setAgentEnabled.push({ id, enabled });
        return { ok: true };
      },
      getPluginConfig: (id) => ({ plugin: id, notify: true }),
      readPluginSkill: async (id) => ({
        ok: true,
        name: 'scheduler',
        description: '管定时任务',
        file: 'skill.md',
        content: '技能正文',
      }),
      writePluginSkill: async (id, content) => {
        calls.writePluginSkill.push({ id, content });
        return { ok: true, name: 'scheduler', description: '管定时任务', file: 'skill.md', content };
      },
      openWindow: (id, mode) => {
        calls.openWindow.push({ id, mode });
        return { ok: true };
      },
    },
    push: () => {},
    ...overrides,
  };
  return { ctx, calls };
}

test('快照：工具、插件、事件与能力都在', async () => {
  const { ctx } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  const snap = await plugin.data(ctx);
  assert.equal(snap.ok, true);
  assert.equal(snap.tools.length, 2);
  assert.equal(snap.tools[0].name, 'fs.read');
  assert.equal(snap.plugins[0].id, 'scheduler');
  assert.equal(snap.plugins[0].description, '管理定时任务');
  assert.equal(snap.plugins[0].tools[0].name, 'scheduler.run');
  assert.equal(snap.events.total, 1);
  assert.equal(snap.agentTasks.length, 1);
  assert.equal(snap.agentApprovals.length, 1);
  assert.equal(snap.agentHistory.length, 1);
  assert.equal(snap.capabilities.chat, true);
  assert.equal(snap.capabilities.writePluginSkill, true);
  assert.equal(snap.keys.llm.mask, '****8f2a');
  assert.equal('voices' in snap, false);
  assert.equal('tts' in snap, false);
});

test('快照：工具的 run 函数不能带出去', async () => {
  const { ctx } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  const snap = await plugin.data(ctx);
  assert.equal(typeof snap.tools[0].run, 'undefined');
});

test('快照：宿主接口不在时能力标成未就绪', async () => {
  const { ctx } = fakeCtx();
  ctx.assistant.debug.chat = undefined;
  ctx.host.writePluginSkill = undefined;
  const plugin = createDebugConsolePlugin(ctx);
  const snap = await plugin.data(ctx);
  assert.equal(snap.capabilities.chat, false);
  assert.equal(snap.capabilities.writePluginSkill, false);
});

test('快照：整个助理不在时不炸', async () => {
  const { ctx } = fakeCtx({ assistant: undefined });
  const plugin = createDebugConsolePlugin(ctx);
  const snap = await plugin.data(ctx);
  assert.equal(snap.ok, false);
  assert.match(snap.error, /未就绪/);
});

test('试跑：参数原样交给宿主', async () => {
  const { ctx, calls } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  const params = {
    prompt: '嗨',
    system: '你是桌宠',
    model: 'm2',
    baseUrl: 'https://b/v1',
    temperature: 0.2,
    maxTokens: 100,
  };
  const result = await plugin.act(ctx, 'llm:chat', params);
  assert.equal(result.ok, true);
  assert.deepEqual(calls.chat[0], params);
});

test('试跑：宿主接口不在时说不就绪', async () => {
  const { ctx } = fakeCtx();
  ctx.assistant.debug.chat = undefined;
  const plugin = createDebugConsolePlugin(ctx);
  const result = await plugin.act(ctx, 'llm:chat', { prompt: '嗨' });
  assert.equal(result.ok, false);
  assert.match(result.error, /未就绪/);
});

test('试跑不动用户的设置', async () => {
  const { ctx, calls } = fakeCtx();
  const before = ctx.assistant.getState();
  const plugin = createDebugConsolePlugin(ctx);
  await plugin.act(ctx, 'llm:chat', { prompt: '嗨', model: '别的模型' });
  assert.equal(calls.update.length, 0);
  assert.deepEqual(ctx.assistant.getState(), before);
});

test('保存：只写该写的字段，并列出差异', async () => {
  const { ctx, calls } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  const result = await plugin.act(ctx, 'llm:save', {
    model: 'm2',
    baseUrl: 'https://a/v1',
    temperature: 0.3,
    maxTokens: 800,
  });
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(calls.update[0].llm).sort(), [
    'baseUrl',
    'maxTokens',
    'model',
    'temperature',
  ]);
  assert.equal(result.diff.length, 2);
  assert.deepEqual(result.diff.map((d) => d.key).sort(), ['model', 'temperature']);
});

test('agent 的动作各自转发', async () => {
  const { ctx } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  assert.equal((await plugin.act(ctx, 'agent:run', { prompt: '干活' })).taskId, 'task-1');
  assert.equal((await plugin.act(ctx, 'agent:steer', { taskId: 't1', note: '快点' })).ok, true);
  assert.equal((await plugin.act(ctx, 'agent:archive', { taskId: 't1' })).ok, true);
  assert.equal((await plugin.act(ctx, 'agent:cancel', { taskId: 't1' })).ok, true);
  const approval = await plugin.act(ctx, 'agent:approval', { id: 'a1', decision: 'allow' });
  assert.equal(approval.decision, 'allow');
});

test('直接调用工具', async () => {
  const { ctx, calls } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  const result = await plugin.act(ctx, 'tool:run', { name: 'fs.read', args: { path: 'a.txt' } });
  assert.equal(result.ok, true);
  assert.equal(calls.runTool[0].name, 'fs.read');
});

test('插件的配置、技能读取与写入', async () => {
  const { ctx, calls } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  await plugin.act(ctx, 'plugin:setEnabled', { id: 'scheduler', enabled: false });
  assert.deepEqual(calls.setEnabled[0], { id: 'scheduler', enabled: false });
  await plugin.act(ctx, 'plugin:setAgentEnabled', { id: 'scheduler', enabled: false });
  assert.deepEqual(calls.setAgentEnabled[0], { id: 'scheduler', enabled: false });
  const config = await plugin.act(ctx, 'plugin:config', { id: 'scheduler' });
  assert.equal(config.ok, true);
  assert.equal(config.config.notify, true);
  const skill = await plugin.act(ctx, 'plugin:skill', { id: 'scheduler' });
  assert.equal(skill.ok, true);
  assert.equal(skill.skill.content, '技能正文');
  const wrote = await plugin.act(ctx, 'plugin:writeSkill', { id: 'scheduler', content: '新技能' });
  assert.equal(wrote.ok, true);
  assert.equal(calls.writePluginSkill[0].content, '新技能');
});

test('事件：列表与清空', async () => {
  const { ctx } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  const list = await plugin.act(ctx, 'events:list', { limit: 50, type: 'llm' });
  assert.equal(list.ok, true);
  assert.equal(list.events.items.length, 1);
  assert.equal((await plugin.act(ctx, 'events:clear', {})).ok, true);
});

test('事件：要全量就按给的条数给（快照只带两百条，全量走这条）', async () => {
  const { ctx, calls } = fakeCtx();
  ctx.assistant.debug.listEvents = async (query) => {
    calls.listEvents = query;
    const items = Array.from({ length: query.limit }, (_, i) => ({ id: String(i), ts: i }));
    return { items, total: items.length };
  };
  const plugin = createDebugConsolePlugin(ctx);
  const list = await plugin.act(ctx, 'events:list', { limit: 2000 });
  assert.equal(calls.listEvents.limit, 2000);
  assert.equal(list.events.items.length, 2000);
});

test('提示词：列出来、保存与恢复默认都交给宿主', async () => {
  const { ctx, calls } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);

  const list = await plugin.act(ctx, 'prompt:list', {});
  assert.equal(list.ok, true);
  assert.equal(list.prompts[0].key, 'chat.system');

  const saved = await plugin.act(ctx, 'prompt:save', { key: 'chat.system', text: '新文案' });
  assert.equal(saved.ok, true);
  assert.deepEqual(calls.savedPrompt[0], { key: 'chat.system', text: '新文案' });

  const reset = await plugin.act(ctx, 'prompt:reset', { key: 'chat.system' });
  assert.equal(reset.ok, true);
  assert.deepEqual(calls.resetPrompt[0], 'chat.system');
});

test('未知动作要说清楚', async () => {
  const { ctx } = fakeCtx();
  const plugin = createDebugConsolePlugin(ctx);
  const result = await plugin.act(ctx, 'nope:nope', {});
  assert.equal(result.ok, false);
  assert.match(result.error, /未知动作/);
});

test('宿主接口全缺时不抛异常，只说未就绪', async () => {
  const { ctx } = fakeCtx({ assistant: undefined, agent: undefined, host: undefined });
  const plugin = createDebugConsolePlugin(ctx);
  for (const actionId of [
    'llm:chat',
    'llm:save',
    'agent:run',
    'tool:run',
    'plugin:setEnabled',
    'plugin:config',
    'plugin:skill',
    'plugin:writeSkill',
    'events:list',
    'events:clear',
    'prompt:list',
    'prompt:save',
    'prompt:reset',
  ]) {
    const result = await plugin.act(ctx, actionId, {});
    assert.equal(result.ok, false, `${actionId} 不该成功`);
    assert.match(result.error, /未就绪/, `${actionId} 该说未就绪`);
  }
});

test('清单：窗口要够宽（导航列吃宽度）', async () => {
  const { readFile } = await import('node:fs/promises');
  const manifest = JSON.parse(
    await readFile(new URL('../../plugins/debug-console/plugin.json', import.meta.url), 'utf8')
  );
  assert.ok(manifest.window.width >= 1100, `窗口太窄：${manifest.window.width}`);
  assert.ok(manifest.window.height >= 780, `窗口太矮：${manifest.window.height}`);
});
