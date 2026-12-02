import { createAgentRuntime } from './runtime.js';
import { createApprovalGate } from './approval.js';
import { approvalRecord, stepRecord, taskRecord } from './record.js';
import { failureReason } from './result.js';
import { AGENT_EVENT, APPROVAL_DECISION, TASK_STATUS } from '../../../shared/assistant.js';

/** 终态：这些任务已经结束了，停不掉也不该停。 */
const FINAL_STATUS = new Set([
  TASK_STATUS.DONE,
  TASK_STATUS.FAILED,
  TASK_STATUS.CANCELLED,
  TASK_STATUS.INTERRUPTED,
]);

/**
 * agent 任务的中枢。
 *
 * 把五样东西缝在一起：
 * - **运行时**（runtime.js）：队列、并发、取消；
 * - **闸门**（approval.js）：要不要用户点头；
 * - **后端**（chat/agent.js）：真正跑那个多步循环；
 * - **记录**（record.js）：任务、步骤、审批写进聊天记录；
 * - **通知**：任务做完了/失败了要告诉用户。
 *
 * ## 为什么它不引 electron
 *
 * 这一层是整条链路（提交 → 审批 → 执行 → 记录 → 通知）的枢纽，
 * 必须能在普通 node 里跑一遍——不然「审批拒绝了任务还能不能继续」
 * 这种最要紧的事只能靠手点。
 */

/**
 * 看板里每个任务最多留几步（详情页那条时间线）。
 *
 * 每秒推一份快照，步骤是唯一会长大的部分——留太多，界面会被压垮。
 */
const MAX_BOARD_STEPS = 100;

/** 一步的结果最多留多少字。 */
const MAX_STEP_RESULT_CHARS = 120;

/** 步骤参数最多留几个键、每个值最多留多少字。 */
const MAX_STEP_ARG_KEYS = 2;
const MAX_STEP_ARG_CHARS = 60;

/**
 * 详情页里的那一份：结果与参数不截到预览那么短。
 *
 * **快照与详情分开**：快照每秒推一份，带着全文会把它压垮；
 * 详情是点开时才取的那一份，可以给全。
 */
const MAX_STEP_FULL_CHARS = 4000;
const MAX_STEP_FULL_ARG_KEYS = 8;
const MAX_STEP_FULL_ARG_CHARS = 2000;

/**
 * 工具的原始输出留多少字。
 *
 * shell 的输出在采集时就截到 8KB（见 tools/builtin.js），这里不再多留。
 */
const MAX_STEP_STDOUT_CHARS = 8000;

/**
 * 造一个任务中枢。
 *
 * @param {object} options
 * @param {object} options.backend agent 后端（chat/agent.js 造出来的那个）
 * @param {Function} [options.ask] 问用户：({taskId, tool, args, risk}) → Promise<'allow'|'deny'|'always'|'cancel'>
 * @param {Function} [options.getMessages] 后台任务的对话上下文
 * @param {Function} [options.appendRecord] 写一条分类记录
 * @param {Function} [options.notify] 通知用户：({ title, ok, summary, emotion, mood, memories, action, taskId })
 * @param {Function} [options.onEvent] 事件转发（给插件）
 * @param {Function} [options.getMaxConcurrent] 同时跑几个任务
 * @param {Function} [options.getPolicy] 审批策略
 * @param {Function} [options.getAllowAlways] 永久放行的工具名
 * @param {Function} [options.getConfig] 此刻的大模型配置（没有它就用提交时带来的那份）
 */
export function createAgentTasks({
  backend = null,
  ask = null,
  getMessages = null,
  appendRecord = () => {},
  notify = () => {},
  onEvent = () => {},
  getMaxConcurrent = () => 2,
  getPolicy = () => 'graded',
  getAllowAlways = () => [],
  getConfig = null,
  logger = console,
  now = () => Date.now(),
} = {}) {
  /** 把一个事件转成记录。 */
  function recordFor(event) {
    if (event.type === AGENT_EVENT.STEP) {
      return stepRecord({
        taskId: event.taskId,
        index: event.index,
        tool: event.tool,
        args: event.args,
        result: event.result,
        error: event.error,
        label: event.label,
        at: event.at,
      });
    }
    if (event.type === AGENT_EVENT.APPROVAL) {
      return approvalRecord({
        taskId: event.taskId,
        tool: event.tool,
        args: event.args,
        risk: event.risk,
        decision: event.decision,
        at: event.at,
      });
    }
    if (event.type === AGENT_EVENT.TASK) {
      return taskRecord({
        taskId: event.taskId,
        status: event.status,
        title: event.title,
        at: event.at,
      });
    }
    return null;
  }

  /** 每个任务最近一步的摘要（给「看看任务」用）。 */
  const lastSteps = new Map();
  /**
   * 每个任务的步骤清单（给任务看板的详情页用）。
   *
   * 只留最近的几步：老步骤没人看，留着白占内存。
   */
  const stepLogs = new Map();
  /** 每个任务上一步的时刻（算这一步用了多久）。 */
  const stepTimes = new Map();
  /** 任务是从哪儿来的：前台交接的对话，还是插件自己派的。 */
  const origins = new Map();

  /** 记一步。 */
  function recordStep(taskId, step) {
    const list = stepLogs.get(taskId) || [];
    list.push(step);
    if (list.length > MAX_BOARD_STEPS) list.splice(0, list.length - MAX_BOARD_STEPS);
    stepLogs.set(taskId, list);
  }

  /** 事件往外走一份、往记录里落一份。 */
  function publish(event) {
    // **记最近一步**：给人看的列表要能说出「它到哪一步了」。
    // 记在事件往外走之前：订阅者拿到的事件与这里记的是同一份。
    if (event?.type === AGENT_EVENT.STEP) {
      const name = String(event.tool || '工具');
      lastSteps.set(event.taskId, {
        tool: name,
        label: String(event.label || ''),
        index: Number(event.index) || 0,
        failed: Boolean(event.error),
      });
      const at = Number(event.at) || 0;
      const prev = stepTimes.get(event.taskId) || 0;
      // **这一步用了多久**：与上一步之间的间隔。
      //
      // 运行时只在事件发生的那一刻打时间戳，没有更细的计时——
      // 这个间隔就是用户看到的那段等待。
      stepTimes.set(event.taskId, at);
      // **记下这一步**：详情页那条竖向时间线从这里来。
      recordStep(event.taskId, {
        index: Number(event.index) || 0,
        tool: name,
        label: String(event.label || ''),
        args: clipArgsFull(event.args),
        result: event.error ? '' : clipText(event.result, MAX_STEP_FULL_CHARS),
        error: String(event.error || ''),
        // **工具的原始输出**：event.data 里带着（shell 是 stdout/stderr，
        // 外部 harness 是日志文件的路径）。以前这一步被丢掉了。
        stdout: clipText(event.data?.stdout ?? '', MAX_STEP_STDOUT_CHARS),
        stderr: clipText(event.data?.stderr ?? '', MAX_STEP_STDOUT_CHARS),
        logPath: String(event.data?.logPath || ''),
        at,
        durationMs: prev && at > prev ? at - prev : 0,
      });
    }
    try {
      onEvent?.(event);
    } catch (err) {
      logger?.warn?.('[miya] agent 事件的订阅者出错：', err?.message);
    }
    const entry = recordFor(event);
    if (entry) {
      try {
        appendRecord(entry);
      } catch (err) {
        logger?.warn?.('[miya] agent 记录写不进去：', err?.message);
      }
    }
  }

  const runtime = createAgentRuntime({
    getMaxConcurrent,
    onEvent: publish,
    logger,
    now,
  });

  /** 一个任务的简报（给模型看的那份）。 */
  function brief(task) {
    const step = lastSteps.get(task.id);
    return {
      taskId: task.id,
      title: task.title,
      status: task.status,
      lastStep: step ? (step.failed ? `${step.tool} 出错` : step.tool) : '',
      // **人话标签**：提示词里不许出现工具名；失败的这一步不算（没做成的事不能说成做成了）。
      lastStepLabel: step && !step.failed ? String(step.label || '') : '',
      stepIndex: step?.index || 0,
      result: task.result?.text ? String(task.result.text).slice(0, 200) : '',
      error: task.error ? String(task.error?.message || task.error) : '',
      elapsedMs: (task.finishedAt || now()) - task.createdAt,
    };
  }

  return {
    /** 运行时（插件与设置界面要看任务列表时用）。 */
    runtime,

    /**
     * 提交一个任务。
     *
     * @param {object} job
     * @param {string} job.prompt 任务的内容
     * @param {string} [job.title] 一句话说明
     * @param {Array} [job.messages] 对话上下文。
     *   **前台交出来的时候，这里是它那一轮的完整对话**——
     *   后台接着这段对话往下干，用户说的原话不会丢。
     * @param {object} [job.config] 大模型配置
     * @param {string} [job.criteria] 做完的标准（开工前定下的）
     * @param {string[]} [job.revealed] 前台读过哪些技能的说明书
     * @param {Function} [job.onDelta] 流式增量
     * @returns {{ok: boolean, taskId: string, done: Promise<object>}}
     */
    submit({
      prompt = '',
      title = '',
      messages = null,
      config = null,
      criteria = '',
      revealed = [],
      onDelta = null,
    } = {}) {
      const text = String(prompt || '');
      const job = runtime.submit({
        title: title || shortTitle(text),
        prompt: text,
        run: async (scope) => {
          // 大模型配置：**没带就用此刻的那份**。
          //
          // 插件通过 `ctx.agent.run()` 提交任务时不会带配置——
          // 空配置交到后端就是「没有 API Key」，任务一开工就失败。
          // 前台那条路（escalate）是自己带配置的，两条路要一致。
          const useConfig =
            config && Object.keys(config).length
              ? config
              : ((await getConfig?.()) || {});
          // 闸门是**每个任务一个**：「自动」是任务级的。
          //
          // **没有问用户的渠道就不给闸门**：闸门的作用是去问用户，
          // 没有渠道时它只会一律拒绝——而后端自己也有兜底
          // （写与执行类工具不执行）。少一层，少一处说不清的拒绝理由。
          const gate =
            typeof ask === 'function'
              ? createApprovalGate({
                  getPolicy,
                  getAllowAlways,
                  ask,
                  hooks: scope.hooks,
                  taskId: scope.taskId,
                  // 请求一发出就留一笔「等你点头」：
                  // 任务卡在审批上时，记录里要看得见它还卡着（规格 §15）。
                  onRequest: (info) =>
                    publish({
                      type: AGENT_EVENT.APPROVAL,
                      taskId: scope.taskId,
                      at: now(),
                      ...info,
                      decision: APPROVAL_DECISION.PENDING,
                    }),
                  onDecision: (decision) =>
                    publish({
                      type: AGENT_EVENT.APPROVAL,
                      taskId: scope.taskId,
                      at: now(),
                      ...decision,
                    }),
                  // 用户在审批气泡上点「取消」：真的把任务停掉。
                  cancelTask: () => runtime.cancel(scope.taskId),
                })
              : null;
          const convo = Array.isArray(messages)
            ? messages
            : typeof getMessages === 'function'
              ? getMessages(text)
              : [{ role: 'user', content: text }];
          const result = await backend.chat({
            messages: convo,
            config: useConfig,
            criteria,
            // **前台读过的说明书**：没有它，那些插件的动作
            // 不在这个任务的请求里——后台拿着结果却调不着工具。
            revealedSkills: revealed,
            onDelta,
            onEvent: (event) => publish({ ...event, taskId: scope.taskId, at: now() }),
            gate,
            signal: scope.signal,
            // 任务号：工具（外部 harness）要靠它写日志。
            taskId: scope.taskId,
            // 运行时的挂起接口：要等用户回话的工具靠它让出并发槽。
            hooks: scope.hooks,
            // 追加的要求：后台在步骤边界取走。
            // scope.steer 取走即清空（见 runtime.js）。
            steer: scope.steer,
            trigger: 'user',
          });
          // **后端自己说没做成**：任务就没做成，状态得是 failed。
          //
          // 运行时只看有没有抛错——不抛错它就记成 done。
          // 于是一个「步数用完了」的任务在看板上显示着「完成」，
          // 定时任务那边还会把它记成「成功」。
          if (result && result.ok === false) {
            const error = new Error(String(result.reason || '这件事没做成'));
            // **把结果留在错误上**：模型虽然没做完，但它可能说了做到哪一步——
            // 那句话要让人看得见（看板与定时任务都看它）。
            error.result = result;
            throw error;
          }
          return result;
        },
      });

      // **任务从哪儿来的**：前台把对话交过来了（模型派的单），
      // 还是只有一句 prompt（插件自己派的）。界面要说清楚这件事。
      origins.set(job.taskId, messages ? 'chat' : 'plugin');

      // `done` 兑现的是**后端的返回**（与 backend.chat 一样）。
      //
      // **谁在读它**：下面那个失败处理分支（`void done.then(…)`）——
      // 它靠 `done` 抛出的东西分辨「失败」与「被取消」。
      // 前台不消费它：前台只管交出去那一下，结果由后台送到用户面前。
      const done = job.done.then((outcome) => {
        if (outcome.ok) return outcome.result;
        const cancelled = outcome.status === TASK_STATUS.CANCELLED;
        // **取消不是失败**：单独标出来，通知时别当成「没做成」。
        //
        // **不写进原错误对象**：后端抛出来的可能是字符串或数字（不是对象），
        // 给原始值挂属性在严格模式下会抛 TypeError，把真实原因弄丢；
        // 而且那是 runtime 还持有的同一个对象，标记会漏进记录里。
        const raw = outcome.error;
        const error = new Error(raw?.message || String(raw || '这件事没做成'));
        if (raw) error.cause = raw;
        error.cancelled = cancelled;
        throw error;
      });

      // 后台任务做完了要告诉用户。
      //
      // **两边的处理器都挂上**：不然没人接的失败会变成「未处理的拒绝」。
      void done.then(
        (result) => {
          // **没交卷就是没做成**：模型一个有用的字都没吐的时候，
          // 兜底句（「我没能完成这件事」）只是说给用户听的话，
          // 不是成果——报成成功的话，用户看到的是一句自认失败的话，
          // 配着「做完了」的口气。
          const ok = result?.ok !== false;
          notify({
            title: job.title,
            ok,
            // **结论**：模型写的那句（已经过滤过内部话术）。
            summary: ok ? String(result?.text || '这件事做完了') : '',
            reason: ok ? '' : String(result?.reason || '中间出了点问题'),
            taskId: job.taskId,
            // **情绪与记忆也带回去**：后台任务学到的东西，
            // Miya 自己得知道（规格 §5.1）。
            // 没交卷就没有：那是 agent 没做事，不是它不想说。
            emotion: ok ? String(result?.emotion || '') : '',
            mood: ok ? Number(result?.mood) || 0 : 0,
            memories: ok && Array.isArray(result?.memories) ? result.memories : [],
            action: ok ? String(result?.action || '') : '',
            // **这一轮读过哪些说明书**：下一轮不用再读一遍。
            skills: Array.isArray(result?.revealed) ? result.revealed : [],
          });
        },
        (err) => {
          // 取消是用户自己要求的：他知道结果，不用再补一句「没做成」。
          if (err?.cancelled) return;
          notify({
            title: job.title,
            ok: false,
            // 失败没有结论：留一句「找到 3 个视频」配上「没能做完」，
            // 用户会以为结论是真的。
            summary: '',
            // **失败原因要用户读得懂**：工具名、路径、堆栈都不该出现，
            // 接口的英文原话也不该（用户看不懂「maximum context length」）。
            reason: failureReason(err) || '中间出了点问题',
            taskId: job.taskId,
            // 失败没有情绪也没有记忆——那是 agent 没交卷，不是它不想说。
            emotion: '',
            mood: 0,
            memories: [],
            action: '',
            // **这一轮读过哪些说明书**：下一轮不用再读一遍。
            skills: Array.isArray(err?.result?.revealed) ? err.result.revealed : [],
          });
        }
      );

      return {
        ok: job.ok,
        taskId: job.taskId,
        position: job.position,
        // 排队中吗：排队了要告诉用户「排第 N 位」（规格 §7.2）。
        queued: job.queued,
        done,
      };
    },

    /** 取消一个任务。 */
    cancel(taskId) {
      return runtime.cancel(taskId);
    },

    /**
     * 把所有**没做完**的任务停掉。
     *
     * 切到「只聊天」时用：Miya 不再接新活，手上正在做的事也得停下来。
     * **已经结束的任务不动**——它们的结果还在记录里，停不掉也没必要停。
     *
     * @returns {{stopped: number}} 停掉几个
     */
    cancelAll() {
      let stopped = 0;
      for (const task of runtime.list()) {
        if (FINAL_STATUS.has(task.status)) continue;
        const res = runtime.cancel(task.id);
        if (res?.ok) stopped += 1;
      }
      return { stopped };
    },

    /**
     * 任务列表：**给模型看的精简视图**。
     *
     * 不给内部字段（run / scope / controller）——
     * 它们是实现细节，露出去只会被误用。
     *
     * **不带步骤**：模型要的是「到哪一步了」，
     * 整条时间线只会撑爆它的上下文（要细节的是界面，见 `board()`）。
     */
    list() {
      return runtime.list().map(brief);
    },

    /**
     * 任务看板的视图：**给人看的完整版**。
     *
     * 比 `list()` 多几样：创建时刻、完整结果、步骤时间线、原始指令——
     * 那是任务板详情页要的。
     *
     * **步骤是预览**：结果截到一行、原始输出不带——
     * 这份每秒推一次，全文会把它压垮。
     * 要全文用 `detail()`。
     */
    board() {
      return runtime.list().map((task) => ({
        ...brief(task),
        // 详情页要看到整句话，不是前 200 字。
        result: task.result?.text ? String(task.result.text) : '',
        // 这一件事花了多少 token：用户要看得见「额度花在哪了」。
        tokens: Number(task.result?.tokens) || 0,
        createdAt: task.createdAt,
        startedAt: task.startedAt,
        // 原始指令：任务到底是让谁去干什么。
        prompt: clipText(task.prompt, 400),
        origin: origins.get(task.id) || 'plugin',
        steps: (stepLogs.get(task.id) || []).map(previewStep),
      }));
    },

    /**
     * 一个任务的详情：**给眼睛看的那一份**，不截断。
     *
     * 与 `board()` 的差别只有一处：步骤是全文（参数、结果、原始输出）。
     * 快照那么重不能每秒推，详情是点开时才取的。
     */
    detail(taskId) {
      const task = runtime.get(String(taskId || ''));
      if (!task) return null;
      return {
        ...brief(task),
        result: task.result?.text ? String(task.result.text) : '',
        tokens: Number(task.result?.tokens) || 0,
        createdAt: task.createdAt,
        startedAt: task.startedAt,
        finishedAt: task.finishedAt,
        prompt: String(task.prompt || ''),
        origin: origins.get(task.id) || 'plugin',
        steps: stepLogs.get(task.id) || [],
      };
    },

    /**
     * 在跑的和排队的各有几个。
     *
     * **归档的不算**：归档就是「从列表里收起来」，
     * 它不该继续占着提示词里的「正在跑 N 个」（规格 §6.2）。
     */
    counts() {
      let running = 0;
      let queued = 0;
      for (const task of runtime.list()) {
        if (
          task.status === TASK_STATUS.RUNNING ||
          task.status === TASK_STATUS.WAITING_APPROVAL ||
          task.status === TASK_STATUS.WAITING_ANSWER
        ) {
          running += 1;
        } else if (task.status === TASK_STATUS.QUEUED) {
          queued += 1;
        }
      }
      return { running, queued, maxConcurrent: Number(getMaxConcurrent?.()) || 2 };
    },

    /** 给正在跑的任务追加一句要求。 */
    steer(taskId, note) {
      return runtime.steer(taskId, note);
    },

    /** 归档一个已结束的任务。 */
    archive(taskId) {
      const r = runtime.archive(taskId);
      // 归档了就不再有人看它：这个任务的步骤清单也别留着。
      if (r?.ok) {
        stepLogs.delete(taskId);
        lastSteps.delete(taskId);
        stepTimes.delete(taskId);
        origins.delete(taskId);
      }
      return r;
    },
  };
}

/** 取一句话说明：太长了就截断。 */
function shortTitle(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > 24 ? `${s.slice(0, 24)}…` : s;
}

/** 一段文字截到多少字。 */
function clipText(text, limit) {
  const s = String(text ?? '');
  return s.length > limit ? `${s.slice(0, limit)}…` : s;
}

/**
 * 步骤参数：只留几个键、每个值截一段。
 *
 * 参数可能是整个文件的内容（fs.write）——原样留着，
 * 每秒推一份快照就能把界面压垮。
 */
function clipArgs(args) {
  return clipArgsWith(args, MAX_STEP_ARG_KEYS, MAX_STEP_ARG_CHARS);
}

/**
 * 步骤参数：详情页里的那一份（键多、值长）。
 *
 * 还是截——参数里可能有整个文件的内容。
 */
function clipArgsFull(args) {
  return clipArgsWith(args, MAX_STEP_FULL_ARG_KEYS, MAX_STEP_FULL_ARG_CHARS);
}

/** 参数截断的统一写法。 */
function clipArgsWith(args, maxKeys, maxChars) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return null;
  const out = {};
  let n = 0;
  for (const [key, value] of Object.entries(args)) {
    if (n >= maxKeys) break;
    if (value === undefined || value === null || value === '') continue;
    const text = typeof value === 'string' ? value : safeJson(value);
    if (!text) continue;
    out[key] = clipText(text, maxChars);
    n += 1;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 快照里的一步：给列表用的一行摘要。
 *
 * **原始输出不带**：原始输出可能有几 KB，
 * 每秒推一份快照扛不住（要看全文用 detail()）。
 */
function previewStep(step) {
  return {
    index: Number(step?.index) || 0,
    tool: String(step?.tool || ''),
    label: String(step?.label || ''),
    args: clipArgs(step?.args),
    result: clipText(step?.result ?? '', MAX_STEP_RESULT_CHARS),
    error: String(step?.error || ''),
    at: Number(step?.at) || 0,
    durationMs: Number(step?.durationMs) || 0,
    hasOutput: Boolean(step?.stdout || step?.stderr || step?.logPath),
  };
}

/** JSON.stringify 不炸的那一版。 */
function safeJson(value) {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}
