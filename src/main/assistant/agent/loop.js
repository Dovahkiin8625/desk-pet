import { DEFAULT_AGENT, TOOL_RISK } from '../../../shared/assistant.js';
import { toRequestTools } from '../llm/openai.js';
import { usageTokens } from '../chat/caller.js';
import {
  compactAgentMessages,
  compactionNote,
  roundRanges,
  stripMeta,
  truncateToolResult,
} from './prompt.js';

/**
 * agent 循环。
 *
 * 规格 §6.1 的骨架：
 *
 * ```
 * 组 system prompt
 * messages = 历史（按层过滤，见 chat/prompt.js）+ 用户这一句
 * 循环（最多 maxSteps 步）：
 *   1. 调模型
 *   2. 没有 tool_calls → 这就是最终回复 → 结束
 *   3. 有 tool_calls → 逐个处理：找工具 → 审批 → 执行 → 结果作为 role:'tool' 喂回去
 * ```
 *
 * ## 三条最容易做错的
 *
 * 1. **每个 tool_call 都要有一条 `role:'tool'` 的消息。**
 *    哪怕内容是「没有这个工具」「用户拒绝了」——
 *    少一条，接口就 400（tool_calls 没有对应的结果）。
 * 2. **工具出错不终止任务**：错误要**喂回模型**，模型才能换条路。
 *    直接终止的话，用户拿到的是「agent 崩了」而不是结果。
 * 3. **上下文压缩的单位是「轮」**：assistant(带 tool_calls) + 后面连续的 tool 消息，
 *    要整轮一起丢——只丢 tool 消息会让接口报错。
 */

/** 一次任务的结局。 */
export const AGENT_OUTCOME = Object.freeze({
  /** 模型给出了最终答复。 */
  DONE: 'done',
  /** 步数用尽。 */
  MAX_STEPS: 'max_steps',
  /** 同一个错误连着出太多次，停下来。 */
  REPEATED_ERRORS: 'repeated_errors',
  /** token 预算用完，停下来。 */
  BUDGET: 'budget',
  /** 被取消。 */
  ABORTED: 'aborted',
});

/** 同一个错误连着出几次就停。 */
const MAX_SAME_ERRORS = 3;

/**
 * 读说明书的轮次最多几轮。
 *
 * **定位轮不算干活的预算**（模型用不用这个插件都要走这一步），
 * 但它自己也得有个上限：不然模型可以一直读说明书，预算形同虚设。
 */
const MAX_ORIENTATION_ROUNDS = 2;

/**
 * 这一轮是不是**只在读说明书**。
 *
 * 「读说明书」是定位：模型要先知道这个插件怎么用，才谈得上动手。
 * 它不是干活，不该占干活的预算。
 *
 * @param {Array} calls 这一轮的工具调用
 * @returns {boolean}
 */
function isOrientationOnly(calls) {
  const list = Array.isArray(calls) ? calls : [];
  if (!list.length) return false;
  return list.every((c) => String(c?.function?.name || '') === 'skill.read');
}

/**
 * 轮数超过这个数就把最老的几轮总结成一段笔记。
 *
 * **为什么不是「丢了就算」**：丢了的话，模型忘了「查到了什么」，
 * 只能把活儿重做一遍。笔记里留着结论，它就能接着往下做。
 */
const SUMMARY_TRIGGER_ROUNDS = 6;

/** 总结之后，最近这几轮原样保留。 */
const KEEP_ROUNDS_AFTER_SUMMARY = 3;

/**
 * 上下文到点时，给模型的那句话。
 *
 * **要它写结论，不要它写过程**：结论是模型后面用得上的东西。
 */
const CONTEXT_SUMMARY_INSTRUCTION =
  '把上面已经做过的事总结成一段笔记，不超过 300 字：做了什么、查到了什么（结论原样写出来）、还差什么。' +
  '只写笔记，不要调用工具，也不要客套。';

/** 总结那一轮的用户消息（对话从 assistant 开始的话，接口不认）。 */
const CONTEXT_SUMMARY_ASK = '把上面这些已经做过的事总结成一段笔记。';

/**
 * 步数用尽时，让模型用当前上下文给个总结时加的一句。
 *
 * 规格 §12 要求「用当前上下文让模型给个总结」——
 * 甩一句「我没做完」对用户没用，他不知道做到哪一步了。
 */
const SUMMARY_INSTRUCTION =
  '你的步数用完了。请用现在的上下文给用户一个简短的总结：做到哪一步了、结果是什么。不要再调用工具。';

/**
 * 循环提前停下时，给被跳过的调用留的话。
 *
 * 少一条 tool 消息，接口就会因为「tool_calls 没有对应的结果」直接报错。
 */
const SKIPPED_TEXT = '（已跳过：这个工具连着出错，任务已经停下了）';

/**
 * 干活预算用完时，给没执行的调用留的话。
 *
 * **说清是「没做」而不是「做坏了」**：后台接着做的时候，
 * 看到的是「前台没走这一步」，不是「这一步出错了」。
 */
const BUDGET_SKIPPED_TEXT = '（这一步前台没做：步数用完了，剩下的交给后台接着做）';

/**
 * 步数用了一半时，提醒模型先把产出落下来。
 *
 * **为什么要催**：步数用尽时模型只剩一次说话的机会，
 * 而那一轮**不给工具**（见 SUMMARY_INSTRUCTION）——到那时它什么都交不出去。
 * 攒到最后再交，等于没交。
 */
const CONVERGE_MID_TEXT =
  '（进度提醒：步数已经用掉一半。手上的材料如果够交卷，先落下来——写文件、出清单——' +
  '别把产出全留到最后。）';

/**
 * 步数快用完时，提醒模型收尾。
 *
 * **说清「先交卷」**：这时候再开新的调查，交卷的那一步就没了。
 */
const CONVERGE_LAST_TEXT =
  '（步数快用完了：不要再开新的调查。把已经拿到的材料整理成交付物（写文件、出清单），' +
  '然后直接给结论。）';

/**
 * 把一段对话修成**可以直接发出去**的样子。
 *
 * **为什么需要**：交出去的时候，对话可能正好停在一轮的半截上——
 * assistant 说了要调两个工具，结果只回来一个。
 * 这种对话发出去，接口会直接 400（tool_calls 没有对应的结果）。
 *
 * 做法：**找到最后一条带 tool_calls 的 assistant 消息，
 * 它的每个调用都得有对应的 tool 结果**。
 * 缺了就从它那里截断——截断之后对话停在一个完整的轮次之后，
 * 正好是能接着往下说的位置。
 *
 * @param {Array} convo
 * @returns {Array} 修好的对话（不改原数组）
 */
export function safeConvo(convo) {
  const list = Array.isArray(convo) ? convo.slice() : [];
  // 从后往前找最后一条带工具调用的 assistant 消息。
  let at = -1;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const m = list[i];
    if (m?.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      at = i;
      break;
    }
  }
  if (at < 0) return list;
  const wanted = new Set(
    list[at].tool_calls.map((c) => String(c?.id || '')).filter(Boolean)
  );
  const got = new Set();
  for (let i = at + 1; i < list.length; i += 1) {
    if (list[i]?.role === 'tool') got.add(String(list[i].tool_call_id || ''));
  }
  for (const id of wanted) {
    if (!got.has(id)) return list.slice(0, at);
  }
  return list;
}

/**
 * 造一个 agent 循环。
 *
 * @param {object} options
 * @param {Function} options.callModel
 *   ({system, messages, tools, onDelta, signal}) → Promise<{text, toolCalls, baseUrl?}>
 * @param {Function} [options.resolveTool] (name) → 工具描述符 | null
 * @param {object} [options.gate] 审批闸门 {request({tool, args, risk, signal}) → {decision}}
 * @param {number} [options.maxSteps]
 *   **干活轮数的预算**：只有真正动手的轮次算它。
 *   读说明书的轮次（定位）与给用户的那句话（回答）都不算。
 * @param {number} [options.maxSameErrors]
 * @param {Function} [options.onEvent] 步骤事件
 * @param {Function} [options.onRound] 每一轮模型调用的正文
 *   ({index, text, toolCalls}) —— index 从 1 开始；text 是去掉 `<<META>>` 后的正文
 *   （只调工具的轮次是空串）；toolCalls 是该轮请求的工具名数组
 * @param {boolean} [options.summarize] 步数用尽时要不要再让模型总结一次
 * @param {boolean} [options.answerFromTool] 工具自己带回的答复算不算这一轮的最终答复
 * @param {object} [options.logger] 日志器 {warn?, error?}——工具出错时留一行，
 *   免得用户只看到「agent 停下了」却不知道卡在哪一步
 */
export function createAgentLoop({
  callModel,
  resolveTool = () => null,
  gate = null,
  maxSteps = 20,
  maxSameErrors = MAX_SAME_ERRORS,
  /**
   * 这个任务最多用多少 token（0 = 不限）。
   *
   * **在步骤边界卡**：已经发出去的那一步算它自己的账，
   * 不会半路掐断——半路掐断会留下悬空的 tool_calls，接口直接 400。
   */
  maxTokens = 0,
  /**
   * 一个工具最多跑多久（毫秒）。
   *
   * **超时算一次失败**：错误喂回模型，它能换个做法再来一次。
   * 工具自己声明了 `timeoutMs` 就用它的（0 = 它自己管，别包）。
   * 等用户回话的工具不包——它有自己的一套（问用户、审批）。
   */
  getToolTimeoutMs = () => DEFAULT_AGENT.timeoutMs,
  onEvent = null,
  /**
   * 每轮模型调用之后，把这一轮的正文交出来。
   *
   * 前台要靠它记「模型这一轮说了什么」——
   * step 事件只说做了什么工具，说不出模型的原话。
   */
  onRound = null,
  logger = null,
  /**
   * 步数用尽时要不要再让模型总结一次。
   *
   * 后台要（用户得知道做到哪一步了）；前台不要——
   * 它要的是秒级回应，多一次模型往返就慢一倍（前台要交出去，不是总结）。
   */
  summarize = true,
  /**
   * 步数快用尽时，要不要提醒模型收尾。
   *
   * **后台要，前台不要**：前台步数少是设计如此——它做不完就交给后台，
   * 催它「赶紧交卷」只会让它草草答一句就结束，不如交给后台接着做。
   * 后台的步数是它唯一的预算：预算耗尽时它连工具都拿不到，
   * 所以要**提前**告诉它：把东西落下来。
   */
  converge = false,
  /**
   * 工具自己带回的答复（`data.answer`）算不算这一轮的最终答复。
   *
   * 前台要的是秒级回应：交一件事出去，一次模型往返就该把话说给用户，
   * 工具带回来的那句直接交出去，不必再问模型第二遍。
   * 后台不用——它要的是完整的结果，工具结果得喂回模型继续干活。
   */
  answerFromTool = false,
  /**
   * 取追加的指令（steer）。
   *
   * 规格 §5.2：追加的要求在**步骤边界**注入——
   * 正在执行的工具调用不被打断，下一步开头才进上下文。
   *
   * 返回值是一个**数组**（一次可能追加好几条）。
   * **约定：取走即清空**——留在队列里的会被再读一遍，
   * 模型会当成新要求重复执行。
   */
  steer = null,
  /**
   * 运行时的挂起接口（wait / wake）。
   *
   * 给那些**要等用户回话**的工具用：等答复的时候把并发槽让出去，
   * 用户答完再拿回来（与审批闸门同一个套路）。
   */
  hooks = null,
  /**
   * 每轮之后把当前的对话交出来。
   *
   * **为什么需要**：工具可能要在**这一刻**把这件事交出去继续做
   * （「这个要跑很久」）。要交出去的是**这段对话本身**——
   * 带着对话继续，后台接着干，用户说的原话一个字都不丢。
   * 不交出来的话，交出去的只能是模型重新写的一段说明（有损）。
   */
  onState = null,
} = {}) {
  /**
   * 跑一次任务。
   *
   * `tools` 可以是数组，也可以是**取值函数**：
   * 插件的工具是按需披露的（读过说明书才带上），每一步都可能不一样，
   * 所以要每一步重新问一次。
   *
   * ## 步数怎么算
   *
   * 一次任务里的轮次分三类，**只有一类算预算**：
   *
   * - **定位轮**（只调 `skill.read`）：模型用不用这个插件都要走这一步，
   *   它是协议的一部分，不是干活。不算预算，但有它自己的上限。
   * - **干活轮**（调别的工具）：**这才是预算**。
   * - **回答轮**（没有工具调用）：就是给用户的那句话。不算预算。
   *
   * @returns {Promise<{text: string, steps: number, outcome: string, toolCalls: number, error: string, baseUrl: string}>}
   */
  async function run({
    system = '',
    messages = [],
    tools = [],
    signal = null,
    taskId = '',
    onDelta = null,
  } = {}) {
    let convo = Array.isArray(messages) ? messages.slice() : [];
    // **模型轮数**：对外报的是它（「问模型 X · N 轮」）。
    let steps = 0;
    // **干活轮数**：**预算算的是它**（见 run 的说明）。
    let work = 0;
    // **定位轮数**（读说明书那种）：不算预算，但有它自己的上限。
    let orientation = 0;
    // 总轮数（硬上限）：防止模型一直在两类轮次之间打转。
    let rounds = 0;
    // 默认按「步数用尽」算：循环跑完还没给出答复，就是没做完。
    let outcome = AGENT_OUTCOME.MAX_STEPS;
    let finalText = '';
    let lastError = '';
    let baseUrl = '';
    let toolCallCount = 0;
    let droppedTotal = 0;
    // 总结了几次（笔记替掉了多少段旧对话）。
    let summarizedTotal = 0;
    // 这个任务已经用了多少 token。
    let tokensUsed = 0;
    // token 预算（0 = 不限）。
    const tokenBudget = Math.max(0, Number(maxTokens) || 0);
    // 同一个错误连着出几次的计数。
    let errorKey = '';
    let errorCount = 0;
    // 干活预算（0 = 一步都不许走）。
    const budget = Math.max(0, Number(maxSteps) || 0);
    // 轮次的硬上限：干活预算 + 定位额度 + 收尾的几轮。
    const maxRounds = budget + MAX_ORIENTATION_ROUNDS + 3;
    // **催交的两道门槛**：先催「把产出落下来」，再催「别再查了，收尾」。
    const convergeMid = Math.ceil(budget / 2);
    const convergeLast = Math.max(2, Math.ceil(budget / 4));
    // 催到哪一档了（0 = 还没催过）。
    let converged = 0;

    while (rounds < maxRounds) {
      if (signal?.aborted) {
        outcome = AGENT_OUTCOME.ABORTED;
        break;
      }
      steps += 1;
      rounds += 1;

      // 这一步的工具：**每一步重新算**。
      // 插件的工具是按需披露的（读过说明书才带上），所以它会变。
      const toolList = typeof tools === 'function' ? tools() : Array.isArray(tools) ? tools : [];

      // **token 预算用完了**：这一步就别再开始了。
      // （在步骤边界卡：已经发出去的那一步算它自己的账，
      //   半路掐断会留下悬空的 tool_calls，接口直接 400。）
      if (tokenBudget > 0 && tokensUsed >= tokenBudget) {
        outcome = AGENT_OUTCOME.BUDGET;
        break;
      }

      // 轮数太多了：让模型把做过的事总结成一段笔记。
      //
      // **要在压缩之前**：压缩会把老轮的结果抹掉，
      // 抹过之后总结出来的笔记就只剩「做过什么」，没有结论了。
      if (roundRanges(convo).length > SUMMARY_TRIGGER_ROUNDS) {
        const summarized = await summarizeOldRounds(convo, system, signal);
        if (summarized) {
          convo = summarized.messages;
          summarizedTotal += 1;
          tokensUsed += summarized.tokens;
        }
      }

      // 上下文压一压（**在发出去之前**）。
      // 预算按整个请求算：系统提示词与工具定义也得算进去，
      // 只算对话的话，请求会悄悄超窗——超窗是 400，任务当场就死。
      const overhead = requestOverhead(system, toolList);
      const compacted = compactAgentMessages(convo, { reserve: overhead });
      convo = compacted.messages;
      droppedTotal += compacted.dropped;
      // 压缩换了新的数组：交出去的那份也要跟着换。
      onState?.({ convo });

      // 这一轮里工具带回的答复（每轮重新收集）。
      const answers = [];

      // 追加的要求：**在步骤边界注入**（规格 §5.2）。
      // 放在调模型之前——正在执行的那一步已经跑完了，
      // 正在执行的工具调用不会被它打断。
      if (typeof steer === 'function') {
        const notes = steer();
        if (Array.isArray(notes) && notes.length > 0) {
          convo.push({
            role: 'user',
            content: `（用户追加的要求）\n${notes.map((n) => `- ${n}`).join('\n')}`,
          });
        }
      }

      // **步数快用尽了**：催模型把东西交出来。
      //
      // 步数用尽时模型只剩一次说话的机会，而那一轮不给工具——
      // 到那时它什么都交不出去。所以要提前说。
      //
      // **催的次数有上限**：同一档只催一次，不然每轮都插一句，
      // 上下文里全是催的话，模型反而听不进去。
      if (converge && budget > 0) {
        const remaining = budget - work;
        let level = 0;
        if (remaining > 0) {
          if (remaining <= convergeLast) level = 2;
          else if (remaining <= convergeMid) level = 1;
        }
        if (level > converged) {
          converged = level;
          convo.push({
            role: 'user',
            content: level >= 2 ? CONVERGE_LAST_TEXT : CONVERGE_MID_TEXT,
          });
        }
      }

      // **最后一轮**：干活预算用完了，模型还能再说一句话——
      // 回答不占步数。
      //
      // - **后台**（summarize）：这句话就是**总结**。不给工具，
      //   它只能总结当前做到哪一步（与规格 §12 一样）。
      // - **前台**：工具照常带着。它要是还想动手，那就是这件事还没做完
      //   （交给后台接着做）；它要是直接回答，那就是做完了。
      const lastRound = work >= budget;
      const summarizing = lastRound && summarize;

      let call;
      try {
        const baseSystem =
          droppedTotal > 0 || summarizedTotal > 0
            ? `${system}\n${compactionNote(droppedTotal, summarizedTotal)}`
            : system;
        call = await callModel({
          system: summarizing ? `${baseSystem}\n${SUMMARY_INSTRUCTION}` : baseSystem,
          messages: convo,
          tools: summarizing ? [] : toolList,
          onDelta,
          signal,
        });
      } catch (err) {
        // 取消导致的失败不算错误——它是用户的意思。
        if (signal?.aborted) {
          outcome = AGENT_OUTCOME.ABORTED;
          break;
        }
        throw err;
      }

      const text = String(call?.text || '');
      if (call?.baseUrl) baseUrl = call.baseUrl;
      // **用量记账**：预算要靠它卡。
      tokensUsed += usageTokens(call?.usage);
      const calls = Array.isArray(call?.toolCalls) ? call.toolCalls : [];

      // **每轮都交出去**：模型这一轮说了什么，是前台那部分记录的全部内容。
      // 工具调用轮通常没有正文（text 是空串）——那种轮由 step/dispatch 记录表达，
      // 这里照样交出去，轮数才对得上。
      onRound?.({
        index: steps,
        text: stripMeta(text),
        toolCalls: calls.map((c) => String(c?.function?.name || '')),
      });

      // 没有工具调用 → 这就是最终答复。
      //
      // **这一轮不占预算**：它就是给用户的那句话，
      // 不是「干了一步活」。
      if (!calls.length) {
        finalText = text;
        // 总结轮不算「做完了」：步数确实用尽了，只是把话说明白了。
        outcome = summarizing ? AGENT_OUTCOME.MAX_STEPS : AGENT_OUTCOME.DONE;
        break;
      }

      // **这一轮是「定位」还是「干活」**：
      // 只读说明书的轮次是协议的一部分，不占干活的预算；别的都算。
      if (isOrientationOnly(calls)) {
        orientation += 1;
        if (orientation > MAX_ORIENTATION_ROUNDS) {
          outcome = AGENT_OUTCOME.MAX_STEPS;
          break;
        }
      } else {
        work += 1;
      }

      // **id 要算一次、两处共用**。
      // assistant 那条里的 tool_calls[].id 与后面 tool 消息的 tool_call_id
      // 必须一模一样：模型没给 id 时（有些服务端不返回），两边各算各的
      // 就会一个填 call_1_0、一个填空串——接口直接 400。
      const ids = calls.map((c, i) => String(c?.id || `call_${steps}_${i}`));

      // assistant 那条必须带 tool_calls：接口靠它把后面的 tool 消息对上号。
      // 正文里的 META 要切掉：那段 JSON 是给最终答案准备的，
      // 这一轮并不打算交卷（见 prompt.js 的 stripMeta）。
      convo.push({
        role: 'assistant',
        content: stripMeta(text),
        tool_calls: calls.map((c, i) => ({
          id: ids[i],
          type: 'function',
          function: {
            name: String(c?.function?.name || ''),
            arguments: String(c?.function?.arguments || ''),
          },
        })),
      });

      // **这一轮的对话交出去**：工具可能要在这一刻把这件事继续做下去。
      onState?.({ convo });

      // **干活预算用完了，它还要动手**：这些调不通。
      //
      // **不执行，但要有 tool 消息**：少一条，接口就因为
      // 「tool_calls 没有对应的结果」直接 400。
      // 消息里说清是「前台没做这一步」——后台接着做的时候看得懂。
      if (work > budget) {
        for (const id of ids) {
          convo.push({ role: 'tool', tool_call_id: id, content: BUDGET_SKIPPED_TEXT });
        }
        outcome = AGENT_OUTCOME.MAX_STEPS;
        break;
      }

      // 这一轮提前停下时，剩下的调用就「跳过」——
      // 但**它们仍然要有 tool 消息**，否则这一轮的 tool_calls 悬空。
      let stopped = false;

      // **只读的连续调用并发跑**：模型一轮里常同时要读几个文件，
      // 串行就是几倍的等待。
      //
      // **要问用户的必须串行**：审批气泡一次只能弹一张，
      // 而运行时的挂起接口只认一个等待者——两个一起等，
      // 后一个会把前一个的「叫醒」盖掉，任务就永远挂着。
      //
      // **中间夹着要问用户的就断开**：读在写之前才有意义，
      // 写完了再读，才是模型要的顺序。
      for (const segment of splitSegments(calls, ids)) {
        if (stopped) {
          for (const item of segment) {
            toolCallCount += 1;
            convo.push({ role: 'tool', tool_call_id: item.id, content: SKIPPED_TEXT });
            onEvent?.({
              type: 'step',
              index: toolCallCount,
              tool: String(item.call?.function?.name || ''),
              label: '',
              args: null,
              result: '',
              error: SKIPPED_TEXT,
            });
          }
          continue;
        }

        // 这一段里的调用并发跑。
        const outs = await Promise.all(
          segment.map((item) => runOne(item.call, { signal, index: item.index + 1, taskId }))
        );

        // 结果按**原顺序**处理：接口靠 tool_call_id 对号，
        // 界面上步骤的顺序也得跟模型说的一样。
        for (let k = 0; k < segment.length; k += 1) {
          const item = segment[k];
          const one = outs[k];
          toolCallCount += 1;

          // 工具自己带回了一句给用户的话：这句就是这一轮的最终答复。
          if (answerFromTool && one.ok) {
            const answer = String(one.data?.answer || '').trim();
            if (answer) answers.push(answer);
          }

          // 错误计数：**同一个**错误连着出三次就停——
          // 换个错重试是模型在换路，那该继续；同一个错反复就是死循环。
          if (one.ok) {
            errorKey = '';
            errorCount = 0;
          } else {
            const key = errorFingerprint(one.tool, one.error);
            if (key === errorKey) errorCount += 1;
            else {
              errorKey = key;
              errorCount = 1;
            }
            lastError = one.userError || one.error || lastError;
            // 留一行日志：工具出错时，用户只会看到「我停下了」，
            // 真正的原因在这里（agent 自己的日志，不进气泡）。
            // 被拒绝不算出错——那是用户的意思，不用报警。
            if (!one.denied) {
              logger?.warn?.(`[agent] 工具「${one.tool || ''}」出错：${one.error || ''}`);
            }
          }

          // **每个 tool_call 都要有一条 tool 消息**（哪怕内容是错误说明）。
          convo.push({
            role: 'tool',
            tool_call_id: item.id,
            content: truncateToolResult(one.text),
          });

          onEvent?.({
            type: 'step',
            index: toolCallCount,
            tool: one.tool || '',
            label: one.label || '',
            args: one.args || null,
            result: one.ok ? one.text : '',
            error: one.ok ? '' : one.error || '',
            data: one.data ?? null,
          });

          if (!one.ok && errorCount >= maxSameErrors) {
            outcome = AGENT_OUTCOME.REPEATED_ERRORS;
            stopped = true;
          }
        }
      }
      // 工具给了答复：这一轮就是最终答复，不再问模型。
      if (answerFromTool && answers.length) {
        finalText = answers.slice(0, 2).join(' ');
        outcome = AGENT_OUTCOME.DONE;
        break;
      }
      if (outcome === AGENT_OUTCOME.REPEATED_ERRORS) break;
    }

    // 步数用尽：让模型用现在的上下文给个总结（规格 §12）。
    // **总结时不能再调工具**（tools 给空），否则就成了又一轮循环。
    // 总结失败就算了——后端会给出兜底句，空气泡才是最糟的失败形态。
    if (outcome === AGENT_OUTCOME.MAX_STEPS && finalText === '' && !signal?.aborted && summarize) {
      try {
        const call = await callModel({
          system: `${system}\n${SUMMARY_INSTRUCTION}`,
          messages: convo,
          tools: [],
          onDelta,
          signal,
        });
        if (call?.baseUrl) baseUrl = call.baseUrl;
        finalText = String(call?.text || '');
      } catch {
        // 总结失败不用管：兜底句比错误信息更适合放进气泡。
      }
    }

    return {
      text: finalText,
      steps,
      outcome,
      toolCalls: toolCallCount,
      error: outcome === AGENT_OUTCOME.REPEATED_ERRORS ? lastError : '',
      baseUrl,
      /** 总结了几次（笔记替掉了多少段旧对话）。 */
      summarized: summarizedTotal,
      /** 这个任务用了多少 token。 */
      tokens: tokensUsed,
      /**
       * 这一轮走完时的对话。
       *
       * **给「带着对话继续」用**：前台把这件事交给后台时，
       * 交出去的是这段对话，不是模型重写的一段说明——
       * 用户说的原话、已经查到的结果，全都在里面。
       */
      convo,
    };
  }

  /**
   * 把最老的几轮换成一段笔记。
   *
   * **笔记是模型自己写的**：它记得「查到了什么」，
   * 那比只留「做过什么」有用得多——
   * 只留做过什么的话，模型会忘了结论，只能把活儿重做一遍。
   *
   * @param {object[]} convo 当前对话
   * @param {string} system 系统提示词
   * @param {object} signal 取消信号
   * @returns {Promise<{messages: object[], tokens: number}|null>} 新的对话；总结不出来就返回 null（照旧往下走）
   */
  async function summarizeOldRounds(convo, system, signal) {
    const ranges = roundRanges(convo);
    if (ranges.length <= SUMMARY_TRIGGER_ROUNDS) return null;
    // 最近这几轮原样保留：它们是「正在推进中的那部分」。
    const keepFrom = ranges[ranges.length - KEEP_ROUNDS_AFTER_SUMMARY].start;
    const older = convo.slice(ranges[0].start, keepFrom);
    if (!older.length) return null;
    let note = '';
    let call = null;
    try {
      call = await callModel({
        system: `${system}\n${CONTEXT_SUMMARY_INSTRUCTION}`,
        // 前面补一句用户消息：对话是从 assistant 开始的，接口不认。
        messages: [{ role: 'user', content: CONTEXT_SUMMARY_ASK }, ...older],
        // 总结时不能再调工具：否则就成了又一轮循环。
        tools: [],
        signal,
      });
      note = String(call?.text || '').trim();
    } catch {
      // 总结失败不算错：老路（抹结果、丢轮）也能撑住。
      return null;
    }
    if (!note) return null;
    return {
      messages: [
        ...convo.slice(0, ranges[0].start),
        { role: 'user', content: `（前面几步的笔记）\n${note}` },
        ...convo.slice(keepFrom),
      ],
      // 总结也是一次模型调用：算进预算。
      tokens: usageTokens(call?.usage),
    };
  }

  /**
   * 把这一轮的调用切成一段段：**连续的、确定不用问用户的**为一段。
   *
   * 段内的调用可以并发；段与段之间按顺序来
   * （写完了再读，才是模型要的顺序）。
   */
  function splitSegments(calls, ids) {
    const segments = [];
    let current = [];
    calls.forEach((call, i) => {
      const item = {
        call,
        id: ids[i],
        index: i,
        tool: resolveTool(String(call?.function?.name || '')),
      };
      // 不能并发的自己一段：它必须等前面那段跑完。
      if (mustRunAlone(item.tool)) {
        if (current.length) {
          segments.push(current);
          current = [];
        }
        segments.push([item]);
        return;
      }
      current.push(item);
    });
    if (current.length) segments.push(current);
    return segments;
  }

  /**
   * 这个工具**能不能跟别的调用并发跑**。
   *
   * 不能并发的两类：
   * - **要等用户回话的**（`ask.user`）：等的时候会让出并发槽，
   *   运行时的挂起接口只认一个等待者——两个一起等，
   *   后一个会把前一个的「叫醒」盖掉，任务就永远挂着；
   * - **要问用户的**（要审批）：审批气泡一次只能弹一张。
   *
   * 闸门说不清就当要问：保守地串行。
   */
  function mustRunAlone(tool) {
    // 没有这个工具：直接回一句「没有这个工具」，不用问用户。
    if (!tool) return false;
    // 要等用户回话的：它自己占一段。
    if (tool.waitsForUser) return true;
    // 没有闸门：只读放行，其余一律拒绝（见 askApproval）。
    if (!gate) return tool.risk !== TOOL_RISK.READ;
    // 闸门说得清：问它。
    if (typeof gate.wouldAsk === 'function') {
      return Boolean(gate.wouldAsk({ tool, risk: tool.risk }));
    }
    // 闸门说不清：保守，都串行。
    return true;
  }

  /**
   * 执行一次工具调用。
   *
   * **任何失败都变成一条能喂回模型的文字**，不抛异常：
   * 抛出去就等于终止整个任务，模型连换条路的机会都没有。
   *
   * 失败的话有**两句**：
   * - `text`/`error`：喂给模型的（要说清原因，模型才知道换条路）；
   * - `userError`：给用户看的（气泡里会出现，不能有内部黑话）。
   */
  async function runOne(call, { signal, index = 0, taskId = '' }) {
    const name = String(call?.function?.name || '');
    const tool = resolveTool(name);
    // 工具的**人话标签**：提示词里不许出现工具名，Miya 嘴里说的是这个。
    const label = String(tool?.label || '');
    if (!tool) {
      const msg = `没有这个工具：${name}`;
      return { ok: false, tool: name, args: null, text: msg, error: msg, label };
    }

    const rawArgs = String(call?.function?.arguments || '').trim();
    let args = {};
    if (rawArgs) {
      try {
        args = JSON.parse(rawArgs);
      } catch (err) {
        // **参数被截断**：模型一次装不下这么多字，JSON 断在半路。
        //
        // 只说「不是合法 JSON」，它会原样再写一遍（同样长，同样断）。
        // 说清「太长了，分几次写」，它才知道该换什么。
        //
        // **看长度**：短的 JSON 没写完是模型自己写错了（说「不是合法 JSON」）；
        // 长的没写完是它一次装不下（说「被截断，分几次写」）。
        const long = rawArgs.length > 1000;
        const cut =
          /unterminated/i.test(String(err?.message || '')) ||
          (long && !rawArgs.trimEnd().endsWith('}'));
        if (cut) {
          const msg =
            `工具「${name}」的参数在传输中被截断了（内容太长，一次装不下）：` +
            '请把内容分成几次写——先写第一段，再用 append 追加剩下的。';
          return { ok: false, tool: name, args: null, text: msg, error: msg, label };
        }
        // **把刚写的那一串回给它**：模型得看见自己写了什么，
        // 才知道该改哪儿。只说「不是合法 JSON」，它只能瞎猜重试。
        const shown = rawArgs.length > 200 ? `${rawArgs.slice(0, 200)}…` : rawArgs;
        const msg = `工具「${name}」的参数不是合法的 JSON：${shown}`;
        return { ok: false, tool: name, args: null, text: msg, error: msg, label };
      }
    }
    if (typeof args !== 'object' || args === null || Array.isArray(args)) {
      const msg = `工具「${name}」的参数必须是一个 JSON 对象`;
      return { ok: false, tool: name, args: null, text: msg, error: msg, label };
    }

    const verdict = await askApproval({ tool, args, signal });
    if (!verdict.allowed) {
      const msg = verdict.reason || `用户拒绝了「${name}」这次调用`;
      return {
        ok: false,
        tool: name,
        args,
        text: msg,
        error: msg,
        userError: verdict.userReason || msg,
        denied: true,
        label,
      };
    }

    try {
      const out = await runTool(tool, args, {
        signal,
        taskId,
        // **要等用户回话的工具靠它让出并发槽**（问用户、审批）。
        hooks,
        // **工具要能异步地往记录里塞东西**（规格 §9）：
        // 外部 harness 跑的时候，过程一条条进记录。
        onEvent: (payload) => {
          onEvent?.({
            type: 'step',
            index,
            tool: String(payload?.tool || name),
            // **外部助手自带的那句说明原样留着**：「claude code 调了 Read」比工具标签更具体。
            label: String(payload?.label || ''),
            args: payload?.args ?? null,
            result: String(payload?.result ?? ''),
            error: String(payload?.error ?? ''),
            data: payload?.data ?? null,
          });
        },
      });
      const text = typeof out?.text === 'string' ? out.text : String(out?.text ?? '');
      return { ok: true, tool: name, args, text, data: out?.data, label };
    } catch (err) {
      const msg = `工具「${name}」出错：${err?.message || err}`;
      return { ok: false, tool: name, args, text: msg, error: msg, label };
    }
  }

  /**
   * 跑一个工具，**统一包一层超时**。
   *
   * 没有超时的工具会一直占着这个步骤：
   * 模型等它，循环等模型，整个任务就停在那儿——
   * 用户只看到 Miya 半天没动静。
   *
   * **超时的后果是一次失败**，不是终止：错误喂回模型，
   * 它能换个做法再来一次。
   *
   * 底层那个动作停不下来（工具自己管），但**循环不再等它**——
   * 这才是要紧的：槽位与步数都还回来了。
   */
  async function runTool(tool, args, ctx) {
    const limit = toolTimeout(tool);
    const running = Promise.resolve().then(() => tool.run(args, ctx));
    if (limit <= 0) return running;
    let timer = null;
    try {
      return await Promise.race([
        running,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`超时了（${limit} 毫秒），这次没等完`)),
            limit
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * 这个工具该包多长的超时（毫秒）。0 = 不包。
   */
  function toolTimeout(tool) {
    // 等用户回话的工具不包：它有自己的一套（问用户、审批）。
    if (tool?.waitsForUser) return 0;
    const declared = tool?.timeoutMs;
    // 工具自己声明过：0 = 它自己管超时（外部助手就是）。
    if (declared !== undefined && declared !== null) {
      const n = Number(declared);
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    return Math.max(0, Number(getToolTimeoutMs()) || 0);
  }

  /**
   * 问闸门：这个工具要不要用户点头。
   *
   * **没有闸门时，写与执行类工具一律不执行。**
   * L2 还没有审批气泡（那是 L3），用户根本没机会点头——
   * 那就不能替他点头。只读工具照常（只读自动放行，边界由审批策略把关）。
   *
   * **给模型的话与给用户的话要分开**：
   * 模型需要知道「为什么会这样、接下来该怎么办」，
   * 用户只需要知道「这件事我没做」，不需要「审批功能还没上线」这种内部黑话。
   */
  async function askApproval({ tool, args, signal }) {
    if (gate && typeof gate.request === 'function') {
      const decision = await gate.request({ tool, args, risk: tool.risk, signal });
      const d = String(decision?.decision || decision || '').toLowerCase();
      if (d === 'allow' || d === 'always') return { allowed: true };
      // 闸门给了哪句就用哪句：「没等到确认」与「用户拒绝」是两回事，
      // 在这里一律改写成「拒绝」，模型就分不清该换条路还是该等用户。
      return {
        allowed: false,
        reason: decision?.reason || `用户拒绝了「${tool.name}」这次调用`,
        userReason: decision?.userReason || `「${tool.name}」这次没有获准。`,
      };
    }
    if (tool.risk === TOOL_RISK.READ) return { allowed: true };
    return {
      allowed: false,
      reason:
        `「${tool.name}」需要用户确认，但审批功能还没上线：` +
        '请改用只读的方式再试，或者直接告诉用户这件事你做不到。',
      userReason: '有个操作需要你确认，但当前还没有确认的渠道，所以我没有动它。',
    };
  }

  return { run };
}

/**
 * 同一个错误的指纹。
 *
 * **不能拿报错全文来比**：同一个坑里的报错常常带时间戳、路径、行号，
 * 差一个字符就算「换了个错」——模型就能在同一个坑里绕到步数用尽，
 * 而「早一点停下来换条路」正是这里要治的毛病。
 *
 * 所以先把**会变的部分**抹掉再比：路径、时间、引号里的内容、
 * 大数字（id、大小）、行号。抹完还一样的，才算同一个错。
 *
 * @param {string} tool 工具名
 * @param {string} error 报错原文
 * @returns {string}
 */
export function errorFingerprint(tool, error) {
  const s = String(error || '')
    .replace(/[A-Za-z]:\\[^\s，。；、）)"]+/g, '<path>')
    .replace(/\/(?:[^\s，。；、）)"]+\/)+[^\s，。；、）)"]*/g, '<path>')
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?/g, '<time>')
    .replace(/\b\d{1,2}:\d{2}:\d{2}\b/g, '<time>')
    .replace(/(['"]).*?\1/g, '<val>')
    .replace(/\b\d{5,}\b/g, '<num>')
    .replace(/第\s*\d+\s*行|line\s*\d+/gi, '<pos>')
    .trim()
    .toLowerCase();
  return `${String(tool || '')}:${s}`;
}

/**
 * 这次请求里「不是对话」的部分有多大（字）。
 *
 * **系统提示词与工具定义都要算**：它们与对话一起进上下文，
 * 预算只看对话的话，请求会悄悄超窗——
 * 超窗是 400，任务当场就死，连报错都来不及给用户看。
 */
function requestOverhead(system, toolList) {
  const systemChars = String(system || '').length;
  let toolChars = 0;
  try {
    toolChars = JSON.stringify(toRequestTools(toolList)).length;
  } catch {
    // 工具表有问题也不能因此算不出预算：先按 0 算，
    // 真超窗了会有 400 兜着。
    toolChars = 0;
  }
  return systemChars + toolChars;
}
