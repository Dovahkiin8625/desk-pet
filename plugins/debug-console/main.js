/**
 * 调试控制台（内置插件，仅调试模式可见）。
 *
 * 该插件不声明 tools/skill，不会提供给 agent。
 *
 * 主进程这边只做两件事：给界面一份**快照**、执行界面发来的**动作**。
 * 调优参数是草稿：只跟着调试请求发出去，桌宠的生效设置一个字段都不动。
 */

import { diffDraft } from './lib/drafts.js';

/** 能落盘的 LLM 字段。 */
const LLM_SAVE_KEYS = ['model', 'baseUrl', 'temperature', 'maxTokens'];

/** 接口不在时统一这么回。 */
function notReady() {
  return { ok: false, error: '未就绪' };
}

/** 宿主接口的「有没有」。 */
function capabilities(ctx) {
  const debug = ctx?.assistant?.debug;
  return {
    chat: typeof debug?.chat === 'function',
    keyStatus: typeof debug?.keyStatus === 'function',
    runTool: typeof debug?.runTool === 'function',
    listEvents: typeof debug?.listEvents === 'function',
    clearEvents: typeof debug?.clearEvents === 'function',
    readPluginSkill: typeof ctx?.host?.readPluginSkill === 'function',
    writePluginSkill: typeof ctx?.host?.writePluginSkill === 'function',
    setAgentEnabled: typeof ctx?.host?.setAgentEnabled === 'function',
    getPluginConfig: typeof ctx?.host?.getPluginConfig === 'function',
    setEnabled: typeof ctx?.host?.setEnabled === 'function',
    openWindow: typeof ctx?.host?.openWindow === 'function',
    prompts: typeof debug?.listPrompts === 'function',
    agent: Boolean(ctx?.agent),
    update: typeof ctx?.assistant?.update === 'function',
  };
}

/** 工具清单：注册表的 run 是函数，带不出进程。 */
function toolsOf(ctx) {
  const list = ctx?.assistant?.agentTools?.listAll?.();
  if (!Array.isArray(list)) return [];
  return list.map((tool) => ({
    name: String(tool?.name || ''),
    label: String(tool?.label || tool?.name || ''),
    description: String(tool?.description || ''),
    parameters: tool?.parameters || null,
    returns: String(tool?.returns || ''),
    risk: String(tool?.risk || ''),
    owner: String(tool?.owner || ''),
    enabled: Boolean(tool?.enabled),
  }));
}

/** 插件清单。 */
function pluginsOf(ctx) {
  const list = ctx?.host?.listAll?.();
  if (!Array.isArray(list)) return [];
  return list.map((plugin) => ({
    id: String(plugin?.id || ''),
    name: String(plugin?.name || plugin?.id || ''),
    description: String(plugin?.description || ''),
    enabled: Boolean(plugin?.enabled),
    agentEnabled: Boolean(plugin?.agentEnabled),
    hasAgent: Boolean(plugin?.hasAgent),
    tools: Array.isArray(plugin?.tools)
      ? plugin.tools.map((t) => ({
          name: String(t?.name || ''),
          label: String(t?.label || t?.name || ''),
          description: String(t?.description || ''),
          parameters: t?.parameters || null,
          returns: String(t?.returns || ''),
          risk: String(t?.risk || ''),
        }))
      : [],
    skill: plugin?.skill || null,
    source: String(plugin?.source || ''),
  }));
}

/** 给界面的一份快照。 */
async function snapshot(ctx) {
  if (!ctx?.assistant) return { ok: false, error: '调试接口未就绪' };
  const state = ctx.assistant.getState?.() || {};
  const debug = ctx.assistant.debug;
  let events = { items: [], total: 0 };
  try {
    events = (await debug?.listEvents?.({ limit: 200 })) || events;
  } catch {
    events = { items: [], total: 0 };
  }
  let keys = { llm: { configured: false, mask: '' } };
  try {
    const next = await debug?.keyStatus?.();
    if (next?.llm) keys = { llm: next.llm };
  } catch {
    keys = { llm: { configured: false, mask: '' } };
  }
  const agent = ctx.agent;
  return {
    ok: true,
    at: Date.now(),
    debugMode: Boolean(debug?.enabled?.()),
    keys,
    llm: {
      model: String(state?.llm?.model || ''),
      baseUrl: String(state?.llm?.baseUrl || ''),
      temperature: Number(state?.llm?.temperature ?? 0),
      maxTokens: Number(state?.llm?.maxTokens ?? 0),
      maxTokensField: String(state?.llm?.maxTokensField || ''),
    },
    agent: {
      dispatch: String(state?.agent?.dispatch || ''),
      approvalPolicy: String(state?.agent?.approval?.policy || ''),
    },
    tools: toolsOf(ctx),
    skills: (ctx.assistant.agentSkills?.list?.() || []).map((skill) => ({
      name: String(skill?.name || ''),
      description: String(skill?.description || ''),
    })),
    plugins: pluginsOf(ctx),
    events: { items: Array.isArray(events.items) ? events.items : [], total: Number(events.total || 0) },
    agentTasks: await safe(() => agent?.tasks?.()),
    agentApprovals: await safe(() => agent?.approvals?.()),
    agentHistory: await safe(() => agent?.history?.()),
    status: ctx.assistant.statusView?.() || {},
    capabilities: capabilities(ctx),
  };
}

/** 拿不到就当空数组——界面不该因为一个接口没了而崩。 */
async function safe(fn) {
  try {
    const value = await fn();
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** 只取payload 里真的给了的键。 */
function pick(payload, keys) {
  const out = {};
  for (const key of keys) {
    if (payload && Object.prototype.hasOwnProperty.call(payload, key)) out[key] = payload[key];
  }
  return out;
}

/** 只取 payload 里给了且不是 undefined 的键。 */
function pickDefined(payload, keys) {
  const out = {};
  for (const key of keys) {
    if (payload && payload[key] !== undefined) out[key] = payload[key];
  }
  return out;
}

/** 执行一个动作。 */
async function act(ctx, actionId, payload = {}) {
  const action = String(actionId || '');
  const debug = ctx?.assistant?.debug;

  switch (action) {
    case 'llm:chat': {
      if (typeof debug?.chat !== 'function') return notReady();
      return debug.chat(
        pickDefined(payload, ['prompt', 'system', 'model', 'baseUrl', 'temperature', 'maxTokens'])
      );
    }

    case 'llm:save': {
      if (typeof ctx?.assistant?.update !== 'function') return notReady();
      const patch = pick(payload, LLM_SAVE_KEYS);
      const base = ctx.assistant.getState?.()?.llm || {};
      const diff = diffDraft(base, patch);
      await ctx.assistant.update({ llm: patch });
      return { ok: true, diff, state: { ...base, ...patch } };
    }

    case 'agent:run': {
      if (typeof ctx?.agent?.run !== 'function') return notReady();
      return ctx.agent.run(String(payload?.prompt || ''));
    }

    case 'agent:steer': {
      if (typeof ctx?.agent?.steer !== 'function') return notReady();
      return ctx.agent.steer(String(payload?.taskId || ''), String(payload?.note || ''));
    }

    case 'agent:archive': {
      if (typeof ctx?.agent?.archive !== 'function') return notReady();
      return ctx.agent.archive(String(payload?.taskId || ''));
    }

    case 'agent:cancel': {
      if (typeof ctx?.agent?.cancel !== 'function') return notReady();
      return ctx.agent.cancel(String(payload?.taskId || ''));
    }

    case 'agent:approval': {
      if (typeof ctx?.agent?.answerApproval !== 'function') return notReady();
      return ctx.agent.answerApproval(String(payload?.id || ''), String(payload?.decision || ''));
    }

    case 'tool:run': {
      if (typeof debug?.runTool !== 'function') return notReady();
      return debug.runTool({
        name: String(payload?.name || ''),
        args: payload?.args && typeof payload.args === 'object' ? payload.args : {},
      });
    }

    case 'plugin:setEnabled': {
      if (typeof ctx?.host?.setEnabled !== 'function') return notReady();
      return ctx.host.setEnabled(String(payload?.id || ''), Boolean(payload?.enabled));
    }

    case 'plugin:setAgentEnabled': {
      if (typeof ctx?.host?.setAgentEnabled !== 'function') return notReady();
      return ctx.host.setAgentEnabled(String(payload?.id || ''), Boolean(payload?.enabled));
    }

    case 'plugin:config': {
      if (typeof ctx?.host?.getPluginConfig !== 'function') return notReady();
      return { ok: true, config: ctx.host.getPluginConfig(String(payload?.id || '')) };
    }

    case 'plugin:skill': {
      if (typeof ctx?.host?.readPluginSkill !== 'function') return notReady();
      const skill = await ctx.host.readPluginSkill(String(payload?.id || ''));
      return skill ? { ok: true, skill } : { ok: false, error: '没有这个技能' };
    }

    case 'plugin:writeSkill': {
      if (typeof ctx?.host?.writePluginSkill !== 'function') return notReady();
      return ctx.host.writePluginSkill(String(payload?.id || ''), String(payload?.content ?? ''));
    }

    case 'plugin:openWindow': {
      if (typeof ctx?.host?.openWindow !== 'function') return notReady();
      return ctx.host.openWindow('debug-console', 'window');
    }

    case 'events:list': {
      if (typeof debug?.listEvents !== 'function') return notReady();
      const events = await debug.listEvents({
        limit: Number(payload?.limit) || 200,
        type: String(payload?.type || ''),
      });
      return { ok: true, events: events || { items: [], total: 0 } };
    }

    case 'events:clear': {
      if (typeof debug?.clearEvents !== 'function') return notReady();
      await debug.clearEvents();
      return { ok: true };
    }

    case 'prompt:list': {
      if (typeof debug?.listPrompts !== 'function') return notReady();
      return { ok: true, prompts: debug.listPrompts() };
    }

    case 'prompt:save': {
      if (typeof debug?.savePrompt !== 'function') return notReady();
      return debug.savePrompt(String(payload?.key || ''), String(payload?.text ?? ''));
    }

    case 'prompt:reset': {
      if (typeof debug?.resetPrompt !== 'function') return notReady();
      return debug.resetPrompt(String(payload?.key || ''));
    }

    default:
      return { ok: false, error: `未知动作：${action}` };
  }
}

export default function createDebugConsolePlugin(ctx) {
  // 调试事件新增时实时推送给页面。
  try {
    ctx?.assistant?.debug?.onEvent?.((event) => {
      ctx.push({ kind: 'event', event });
    });
  } catch {
    /* 宿主没有这个接口就算了 */
  }
  // agent 的动静也推过去：任务看板与审批队列要实时刷新。
  try {
    ctx?.agent?.onEvent?.((event) => {
      ctx.push({ kind: 'agent', event });
    });
  } catch {
    /* 同上 */
  }

  return {
    meta: () => ({
      title: '调试控制台',
      subtitle: 'LLM/Agent/插件（仅调试模式）',
      status: 'debug',
    }),
    data: () => snapshot(ctx),
    act: (_ctx, actionId, payload = {}) => act(ctx, actionId, payload),
  };
}
