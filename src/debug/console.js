/**
 * 调试控制台的主进程逻辑。
 *
 * 它是**宿主的模块**，不是插件：不占插件目录、不进插件清单、
 * 也不进面板的搜索框——调试模式开着时从右键菜单进（见 src/main/menuTemplate.js）。
 *
 * 这一层只做两件事：给界面一份**快照**、执行界面发来的**动作**。
 * 调优参数是草稿：只跟着调试请求发出去，Miya 的生效设置一个字段都不动。
 *
 * 依赖都是**递进来的**：宿主（助理、插件宿主、成长系统）自己知道这些，
 * 这里不 import 它们——调试台是旁观者，不该牵动被看的东西。
 */

import { diffDraft } from '../shared/debug/drafts.js';

/** 能落盘的 LLM 字段。 */
const LLM_SAVE_KEYS = ['model', 'baseUrl', 'temperature', 'maxTokens'];

/** 接口不在时统一这么回。 */
function notReady() {
  return { ok: false, error: '未就绪' };
}

/**
 * 造一个调试控制台。
 *
 * @param {object} deps
 * @param {object} deps.assistant 助理（提供 debug 接口、状态、工具表）
 * @param {object} deps.plugins 插件宿主（清单、开关、技能正文）
 * @param {object} deps.growthDebug 成长系统的调试接口（看 / 改 / 重置）
 */
export function createDebugConsole({ assistant = null, plugins = null, growthDebug = null } = {}) {
  /** 助理的调试接口。 */
  const debug = assistant?.debug || null;
  /** agent 的门面（跑任务、看审批）。 */
  const agent = assistant?.agent || null;

  /** 宿主接口的「有没有」。 */
  function capabilities() {
    return {
      chat: typeof debug?.chat === 'function',
      keyStatus: typeof debug?.keyStatus === 'function',
      runTool: typeof debug?.runTool === 'function',
      listEvents: typeof debug?.listEvents === 'function',
      clearEvents: typeof debug?.clearEvents === 'function',
      readPluginSkill: typeof plugins?.readPluginSkill === 'function',
      writePluginSkill: typeof plugins?.writePluginSkill === 'function',
      setAgentEnabled: typeof plugins?.setAgentEnabled === 'function',
      getPluginConfig: typeof plugins?.getConfig === 'function',
      prompts: typeof debug?.listPrompts === 'function',
      agent: Boolean(agent),
      update: typeof assistant?.update === 'function',
      growth: typeof growthDebug?.view === 'function',
    };
  }

  /** 工具清单：注册表的 run 是函数，带不出进程。 */
  function toolsOf() {
    const list = assistant?.agentTools?.listAll?.();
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
  function pluginsOf() {
    const list = plugins?.listAll?.();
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
  async function snapshot() {
    if (!assistant) return { ok: false, error: '调试接口未就绪' };
    const state = assistant.getState?.() || {};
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
      tools: toolsOf(),
      skills: (assistant.agentSkills?.list?.() || []).map((skill) => ({
        name: String(skill?.name || ''),
        description: String(skill?.description || ''),
      })),
      plugins: pluginsOf(),
      events: { items: Array.isArray(events.items) ? events.items : [], total: Number(events.total || 0) },
      agentTasks: await safe(() => agent?.tasks?.()),
      agentApprovals: await safe(() => agent?.approvals?.()),
      agentHistory: await safe(() => agent?.history?.()),
      status: assistant.statusView?.() || {},
      growth: growthDebug?.view?.() || null,
      capabilities: capabilities(),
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
  async function act(actionId, payload = {}) {
    const action = String(actionId || '');

    switch (action) {
      case 'llm:chat': {
        if (typeof debug?.chat !== 'function') return notReady();
        return debug.chat(
          pickDefined(payload, ['prompt', 'system', 'model', 'baseUrl', 'temperature', 'maxTokens'])
        );
      }

      case 'llm:save': {
        if (typeof assistant?.update !== 'function') return notReady();
        const patch = pick(payload, LLM_SAVE_KEYS);
        const base = assistant.getState?.()?.llm || {};
        const diff = diffDraft(base, patch);
        await assistant.update({ llm: patch });
        return { ok: true, diff, state: { ...base, ...patch } };
      }

      case 'agent:run': {
        if (typeof agent?.run !== 'function') return notReady();
        return agent.run(String(payload?.prompt || ''));
      }

      case 'agent:steer': {
        if (typeof agent?.steer !== 'function') return notReady();
        return agent.steer(String(payload?.taskId || ''), String(payload?.note || ''));
      }

      case 'agent:archive': {
        if (typeof agent?.archive !== 'function') return notReady();
        return agent.archive(String(payload?.taskId || ''));
      }

      case 'agent:cancel': {
        if (typeof agent?.cancel !== 'function') return notReady();
        return agent.cancel(String(payload?.taskId || ''));
      }

      case 'agent:approval': {
        if (typeof agent?.answerApproval !== 'function') return notReady();
        return agent.answerApproval(String(payload?.id || ''), String(payload?.decision || ''));
      }

      case 'tool:run': {
        if (typeof debug?.runTool !== 'function') return notReady();
        return debug.runTool({
          name: String(payload?.name || ''),
          args: payload?.args && typeof payload.args === 'object' ? payload.args : {},
        });
      }

      case 'plugin:setEnabled': {
        if (typeof plugins?.setEnabled !== 'function') return notReady();
        return plugins.setEnabled(String(payload?.id || ''), Boolean(payload?.enabled));
      }

      case 'plugin:setAgentEnabled': {
        if (typeof plugins?.setAgentEnabled !== 'function') return notReady();
        return plugins.setAgentEnabled(String(payload?.id || ''), Boolean(payload?.enabled));
      }

      case 'plugin:config': {
        if (typeof plugins?.getConfig !== 'function') return notReady();
        return { ok: true, config: plugins.getConfig(String(payload?.id || '')) };
      }

      case 'plugin:skill': {
        if (typeof plugins?.readPluginSkill !== 'function') return notReady();
        const skill = await plugins.readPluginSkill(String(payload?.id || ''));
        return skill ? { ok: true, skill } : { ok: false, error: '没有这个技能' };
      }

      case 'plugin:writeSkill': {
        if (typeof plugins?.writePluginSkill !== 'function') return notReady();
        return plugins.writePluginSkill(String(payload?.id || ''), String(payload?.content ?? ''));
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

      case 'growth:apply': {
        if (typeof growthDebug?.apply !== 'function') return notReady();
        const result = await growthDebug.apply(payload?.patch || {});
        return { ok: true, growth: result };
      }

      case 'growth:reset': {
        if (typeof growthDebug?.reset !== 'function') return notReady();
        const result = await growthDebug.reset();
        return { ok: true, growth: result };
      }

      default:
        return { ok: false, error: `未知动作：${action}` };
    }
  }

  return { snapshot, act };
}
