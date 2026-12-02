import { APPROVAL_DECISION, TOOL_RISK } from '../../../shared/assistant.js';

/**
 * 审批闸门（规格 §8）。
 *
 * 闸门回答一个问题：**这个工具要不要用户点头。**
 *
 * ## 三个按钮的语义是不对称的，这是故意的
 *
 * - **允许**：本次放行这一次调用；
 * - **拒绝**：本次不给，**把「不给」喂回模型**——
 *   模型可以换个参数再试，而不是整个任务死掉；
 * - **自动**：本任务内，**这个工具**不再问。
 *
 * 「拒绝」不是终止任务：把它当异常抛出，
 * agent 就只会「失败」，而不会「换条路」。
 *
 * ## 「没等到确认」不等于「拒绝」
 *
 * 审批请求被别的东西顶掉了、或者任务在等的时候被取消了——
 * 用户压根没点过按钮。这种时候给模型的话不能说「用户拒绝」，
 * 记录里也不能写「已拒绝」（那是冤枉人）。
 * 所以决议里单列了 `supersede`（没等到）与 `cancel`（用户要取消）。
 */

/**
 * 判定一个工具要不要用户点头。
 *
 * @param {object} options
 * @param {'auto'|'graded'|'manual'} [options.policy]
 * @param {string[]} [options.allowAlways] 永久放行的工具名
 * @param {object} [options.tool] 工具描述符（取 name 与 risk）
 * @param {string} [options.risk] 生效的风险等级（工具表里已经算过）
 * @returns {'allow'|'ask'}
 */
export function decideApproval({ policy = 'graded', allowAlways = [], tool = {}, risk = '' } = {}) {
  const name = String(tool?.name || '');
  const level = String(risk || tool?.risk || TOOL_RISK.READ);
  // 永久放行：用户点过「信任这个工具」。
  if (Array.isArray(allowAlways) && allowAlways.includes(name)) return 'allow';
  const p = String(policy || 'graded');
  if (p === 'auto') return 'allow';
  if (p === 'manual') return 'ask';
  // graded：只读自动放行，写入与执行要问。
  return level === TOOL_RISK.READ ? 'allow' : 'ask';
}

/**
 * 「自动」的键：风险等级 + 工具名。
 *
 * 用户点的是「这个工具以后别问我」，不是「所有同等级的都别问」。
 */
function autoKey(tool, level) {
  return `${level}:${String(tool?.name || '')}`;
}

/**
 * 等多久还没答复，就当没等到（毫秒）。
 *
 * 用户可能开着气泡就不管了。任务不该永远挂在等他点——
 * 挂着的任务占着记录的位置，用户自己也会以为 Miya 死了。
 */
export const APPROVAL_TIMEOUT_MS = 300000;

/**
 * 答复与超时赛跑。
 *
 * 超时给的是「没等到」而不是「拒绝」：用户没点过按钮，
 * 说成拒绝是冤枉人。
 *
 * @param {Promise} pending 等答复的那个承诺
 * @param {number} ms 等多久（毫秒；0 或非数 = 不限时）
 * @param {*} fallback 超时给什么
 */
export function raceTimeout(pending, ms, fallback) {
  const limit = Number(ms);
  if (!Number.isFinite(limit) || limit <= 0) return pending;
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), limit);
    // **不吊着进程**：这个计时器只是兜底，
    // 不该让进程（或者测试）因为它多活五分钟。
    timer.unref?.();
    pending.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      }
    );
  });
}

/**
 * 造一个审批闸门。
 *
 * **一个闸门管一个任务**：「自动」是任务级的，
 * 所以「自动放行的风险等级」记在闸门实例里，不记在全局。
 *
 * @param {object} options
 * @param {Function} [options.getPolicy] 当前策略
 * @param {Function} [options.getAllowAlways] 永久放行的工具名
 * @param {Function} [options.ask]
 *   ({ taskId, tool, args, risk }) → Promise<'allow'|'deny'|'always'>
 *   问用户（审批气泡）。**没有它就一律不放行**——
 *   宁可什么都不做，也不能在用户没点头的情况下动他的机器。
 * @param {object} [options.hooks] 运行时的挂起接口（wait / wake）
 * @param {string} [options.taskId]
 * @param {Function} [options.onRequest] 请求**发出**时留一笔（记录里要看得见「还卡着」）
 * @param {Function} [options.onDecision] 每次决议留一笔（给记录用）
 * @param {Function} [options.cancelTask] 用户点「取消」时：真的把任务停掉
 */
export function createApprovalGate({
  getPolicy = () => 'graded',
  getAllowAlways = () => [],
  ask = null,
  hooks = null,
  taskId = '',
  timeoutMs = APPROVAL_TIMEOUT_MS,
  onRequest = null,
  onDecision = null,
  cancelTask = null,
} = {}) {
  /**
   * 本任务里被「自动」放行的工具。
   *
   * **键是「风险等级 + 工具名」**：用户点的是「这个工具以后别问我」，
   * 不是「所有同等级的都别问」——按等级放开的话，
   * 放行一个无害的写文件就会连跑命令也一起放行。
   */
  const autoTools = new Set();

  return {
    /**
     * 这个工具要不要问用户（**只问，不等**）。
     *
     * **为什么要单独问一句**：agent 循环要把「确定不用问用户的」那几个
     * 工具并发跑（模型一轮里常同时要读几个文件）。
     * 并发跑两个要审批的工具会出事——审批气泡一次只能弹一张，
     * 运行时的挂起接口也只认一个等待者。
     *
     * 判据跟 `request` 一样：永久放行的、本任务内点过「自动」的、
     * 以及策略上直接放行的，都不用问。
     */
    wouldAsk({ tool = {}, risk = '' } = {}) {
      const level = String(risk || tool?.risk || TOOL_RISK.READ);
      // 本任务里点过「自动」：这个工具直接放行。
      if (autoTools.has(autoKey(tool, level))) return false;
      const verdict = decideApproval({
        policy: getPolicy(),
        allowAlways: getAllowAlways(),
        tool,
        risk: level,
      });
      // 没有问用户的渠道时，request 会一律拒绝——那也算「要问」。
      if (verdict === 'allow') return false;
      return typeof ask === 'function';
    },

    /**
     * 问一次：这个工具要不要放行。
     *
     * @returns {Promise<{allowed: boolean, reason?: string, userReason?: string}>}
     */
    async request({ tool = {}, args = {}, risk = '', signal = null } = {}) {
      const name = String(tool?.name || '');
      const level = String(risk || tool?.risk || TOOL_RISK.READ);

      // 本任务里点过「自动」：这个工具直接放行。
      if (autoTools.has(autoKey(tool, level))) {
        return { allowed: true, decision: APPROVAL_DECISION.ALWAYS };
      }

      const verdict = decideApproval({
        policy: getPolicy(),
        allowAlways: getAllowAlways(),
        tool,
        risk: level,
      });
      if (verdict === 'allow') return { allowed: true, decision: APPROVAL_DECISION.ALLOW };

      if (typeof ask !== 'function') {
        return {
          allowed: false,
          reason: `「${name}」需要用户确认，但现在没有确认的渠道：请告诉用户这件事你做不到。`,
          userReason: '有个操作需要你确认，但当前没有确认的渠道，所以我没有动它。',
        };
      }

      // 请求一发出就留一笔「等你点头」：
      // 任务卡在审批上时，记录里要看得见它还卡着（规格 §15）。
      onRequest?.({ taskId, tool: name, args, risk: level });

      // 先问用户（气泡要出来），再挂起（让出并发槽）。
      //
      // 顺序不能反：先挂起的话，气泡还没弹出来用户就点不到。
      const pending = Promise.resolve(
        ask({ taskId, tool, args, risk: level })
      ).catch(() => {
        // **问不出去不等于用户拒绝**：气泡没弹出来是系统的事，
        // 记成「用户拒绝」会冤枉人，模型也会据此换路重试。
        return APPROVAL_DECISION.SUPERSEDE;
      });
      // **等太久就当没等到**：用户一直不点，任务不能永远挂着。
      const timed = raceTimeout(pending, timeoutMs, APPROVAL_DECISION.SUPERSEDE);
      if (hooks?.wait) {
        const waiting = hooks.wait('approval');
        timed.then(() => hooks.wake?.());
        try {
          await waiting;
        } catch {
          // 任务被取消了（挂起被中止）：下面与 abort 赛跑会给出「没等到」。
        }
      }
      // 任务被取消时，用户可能一直不答复——不能干等着。
      const outcome = await raceAbort(timed, signal);
      const decision = normalizeDecision(outcome);

      if (decision === APPROVAL_DECISION.ALWAYS) autoTools.add(autoKey(tool, level));

      onDecision?.({
        taskId,
        tool: name,
        args,
        risk: level,
        decision,
      });

      if (decision === APPROVAL_DECISION.ALLOW || decision === APPROVAL_DECISION.ALWAYS) {
        return { allowed: true, decision };
      }
      // 用户要取消整个任务：真的停掉它。
      //
      // 停在**这里**（而不是等 abort 赛跑）是有意的：
      // 决议已经拿到了，就别让 abort 把它抢成「没等到」。
      if (decision === APPROVAL_DECISION.CANCEL) {
        cancelTask?.();
        return {
          allowed: false,
          decision,
          reason: `用户取消了这次任务，「${name}」没有执行`,
          userReason: '这个任务被取消了，所以我没有动它。',
        };
      }
      // 没等到确认：用户没点过按钮（或任务已经没了）。
      if (decision === APPROVAL_DECISION.SUPERSEDE) {
        return {
          allowed: false,
          decision,
          reason: `这次调用没有等到确认（「${name}」），先不做了`,
          userReason: '有个操作没能等到你的确认，所以没有执行。',
        };
      }
      return {
        allowed: false,
        decision,
        reason: `用户拒绝了「${name}」这次调用`,
        userReason: `「${name}」这次没有获准。`,
      };
    },
  };
}

/**
 * 把答复收敛成一个合法的决议。
 *
 * 不认识的答复一律当**拒绝**：宁可多问一次，
 * 也不要因为一个坏值就放行。
 */
function normalizeDecision(raw) {
  const d = String(raw || '');
  if (
    d === APPROVAL_DECISION.ALLOW ||
    d === APPROVAL_DECISION.ALWAYS ||
    d === APPROVAL_DECISION.CANCEL ||
    d === APPROVAL_DECISION.SUPERSEDE
  ) {
    return d;
  }
  return APPROVAL_DECISION.DENY;
}

/**
 * 答复与取消赛跑。
 *
 * 任务被取消时，用户可能一直不答复——不能干等着。
 *
 * 中止给的是「没等到确认」而不是「拒绝」：用户没点过按钮，
 * 说成拒绝是冤枉人（记录里也会留下假的拒绝）。
 *
 * @param {Promise} pending 等答复的那个承诺
 * @param {AbortSignal} [signal] 任务的信号
 * @param {string} [fallback] 中止时给什么（选择卡给空串：没人回答）
 */
export function raceAbort(pending, signal, fallback = APPROVAL_DECISION.SUPERSEDE) {
  if (!signal) return pending;
  if (signal.aborted) return Promise.resolve(fallback);
  return Promise.race([
    pending,
    new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve(fallback), { once: true });
    }),
  ]);
}

/**
 * 把一次工具调用说成**给人看**的一句话。
 *
 * 审批气泡上要写清楚「到底要干什么」——
 * 只写工具名的话，用户只能凭感觉点头。
 *
 * **参数会原样显示在屏幕上**：模型要是把敏感串当参数传了
 * （比如 token），它会出现在气泡里。这是刻意的取舍——
 * 不显示参数，用户就不知道自己在批准什么。
 */
export function describeToolCall(tool = {}, args = {}) {
  const label = String(tool?.label || tool?.name || '这个操作');
  const parts = [];
  const a = args && typeof args === 'object' ? args : {};
  for (const [key, value] of Object.entries(a)) {
    if (value === undefined || value === null || value === '') continue;
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    parts.push(`${key}=${text.length > 120 ? `${text.slice(0, 120)}…` : text}`);
  }
  return parts.length ? `${label}：${parts.join('，')}` : label;
}
