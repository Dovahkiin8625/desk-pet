import { LlmError, LLM_ERRORS } from '../llm/openai.js';
import { createStreamSplitter, parseReply, META_MARKER } from './prompt.js';
import { buildAgentSystemPrompt } from '../agent/prompt.js';
import { AGENT_OUTCOME, createAgentLoop, safeConvo } from '../agent/loop.js';
import { createToolReveal } from '../agent/tools/reveal.js';
import { matchSkills, readSkillBody } from '../agent/skills.js';
import { DEFAULT_AGENT } from '../../../shared/assistant.js';
import { createModelCaller } from './caller.js';
import { promisesAction } from '../layer/promise.js';
import { verifyEvidence } from '../agent/evidence.js';

/**
 * 前台一轮最多走几步。
 *
 * **为什么是上限而不是预算**：模型不调工具就一步结束，
 * 所以这个数只罚「连着调工具」的请求——普通闲聊不会多花一次往返。
 *
 * 三步够：一步查、一步做、一步答。
 *
 * **算的是「干活的步数」**（见 loop.js 的步数算法）：
 * 读说明书的轮次与给用户的那句话都不占这个数——
 * 它们是协议与收尾，不是干活。
 */
export const FOREGROUND_MAX_STEPS = 3;

/**
 * 说了要做却没动手时的追加提醒。
 *
 * **同一句话模型大约五次漏一次**（提示词里已经反复强调了）。
 * 漏了的后果很糟：用户以为 Miya 在忙，其实什么都没发生。
 * 所以这里再兜一层：说了要做，就得真的动手。
 */
const NUDGE = '\n（上一轮你只是说要做，却没有真的动手。现在就用工具去做。）';

/**
 * agent 模式：**唯一的后端**。
 *
 * ## 为什么只有一份
 *
 * 分成两份的代价：
 * - 两套提示词，同一件事在两个地方是两种做法；
 * - 前台没有工具，任何需要一点数据的事都得派单——慢；
 * - 派单要把请求压成一段说明交给后台——有损，而且没人发现派歪了。
 *
 * 所以**同一个 agent 在前台与后台跑**。
 * 前台有全部工具（改动类操作走审批气泡，用户点一下），
 * 后台是同一个 agent 的**延续**（带着同一段对话继续，不重写一遍）。
 *
 * ## 前台与后台的差别只有三处
 *
 * 1. 步数上限（前台少，后台多）；
 * 2. 步数用尽时是**总结**还是**交给后台继续**；
 * 3. 工具要不要带一句给用户的话（前台要，后台不要——后台的结论要喂回模型）。
 *
 * @param {object} options
 * @param {Function} [options.fetchImpl]
 * @param {Function} [options.getTools] 工具表（注册表）
 * @param {Function} [options.getSkills] 技能清单
 * @param {Function} [options.getPlugins] 能打开界面的插件（名字）
 * @param {Function} [options.getGate] 审批闸门
 * @param {Function} [options.getWorkspace]
 * @param {Function} [options.getPolicy]
 * @param {Function} [options.getAllowAlways]
 * @param {Function} [options.getMaxSteps]
 * @param {Function} [options.getPersona]
 * @param {Function} [options.getFacts]
 * @param {Function} [options.getSnapshot] 此刻正在发生的事
 * @param {Function} [options.getTaskStates] 手头在做的事
 * @param {Function} [options.getClips] 形象有哪些 clip（id + label + 分类）
 * @param {Function} [options.getNow]
 * @param {object} [options.logger]
 */
export function createAgentBackend({
  fetchImpl = fetch,
  /** agent 的工具表（注册表）。 */
  getTools = () => null,
  /**
   * agent 的技能清单（渐进式披露的第一级）。
   *
   * 只有「名字：说明」进提示词；正文等模型调 `skill.read` 再取。
   */
  getSkills = () => [],
  /**
   * 能打开界面的插件（名字）：提示词里要列出来，
   * 模型才知道「系统状态」这样的界面自己能开。
   */
  getPlugins = () => [],
  /** 审批闸门（没给就用这个全局的）。 */
  getGate = () => null,
  getWorkspace = () => '',
  getPolicy = () => DEFAULT_AGENT.approval.policy,
  getAllowAlways = () => [],
  getMaxSteps = () => DEFAULT_AGENT.maxSteps,
  /** 一个工具最多跑多久（毫秒）：统一超时的上限。 */
  getTimeoutMs = () => DEFAULT_AGENT.timeoutMs,
  /** 上一轮做完的事（跨轮的工作记忆）。 */
  getWorkingMemory = () => null,
  /**
   * 一个任务最多用多少 token（0 = 不限）。
   *
   * 循环按它记账，预算用完就停下来。
   */
  getTokenBudget = () => DEFAULT_AGENT.maxTokensPerTask,
  getPersona = () => ({}),
  getFacts = () => [],
  getSnapshot = () => [],
  getTaskStates = () => [],
  getClips = () => [],
  getNow = () => new Date(),
  /** 日志器（工具出错时留一行）。 */
  logger = null,
  /** 调试 trace 回调（每次模型调用的输入输出）。 */
  onTrace = null,
} = {}) {
  return {
    id: 'agent',
    label: 'agent 模式',

    async chat(ctx) {
      const {
        messages = [],
        config = {},
        islandContext = '',
        onDelta,
        onEvent,
        onRound,
        signal,
        steer,
        taskId = '',
        /** 这一轮是谁发起的（'user' | 'task'…）。 */
        trigger = '',
        /**
         * 这一轮**多带**的工具（前台的任务工具）。
         *
         * 与注册表里的工具**合并**，不是替换：
         * 前台也得能用那些真工具（查状态、读文件），只是多几个
         * 「把这件事交出去」「取消一件事」这类管事的。
         *
         * 可以是函数：拿到当前对话（交出去的时候要的就是它）。
         */
        tools: extraTools = null,
        /**
         * 要不要带上注册表里的那些真工具。
         *
         * 「只聊天」模式关掉它：Miya 不查本机、不翻文件、不跑命令。
         */
        includeRegistryTools = true,
        /** 这一轮最多走几步（前台少，后台多）。 */
        maxSteps = null,
        /** 做完的标准（开工前定下的）。 */
        criteria = '',
        /**
         * 交接过来的**披露状态**：前台读过哪些技能的说明书。
         *
         * 前台把这轮交给后台时，后台是从头开始的——
         * 没读过说明书的插件，它的动作不在请求里，后台就调不着。
         */
        revealedSkills = [],
        /** 能不能把这件事交给后台继续做。 */
        canEscalate = false,
        /**
         * 交给后台继续做的那个动作。
         *
         * @param {object} payload {convo, tools}
         * @returns {Promise<{ok: boolean, taskId?: string, answer?: string}>}
         */
        escalate = null,
        /** 步数用尽时要不要让模型总结一次（后台要，前台不要——前台要交出去）。 */
        summarize = true,
        /** 工具自己带回的答复算不算这一轮的最终答复（前台要，后台不要）。 */
        answerFromTool = false,
      } = ctx;

      // **这一轮开始的时间**：核验「动过没有」以它为准。
      const startedAt = Date.now();

      // 闸门是**每个任务一个**（「自动」是任务级的），
      // 所以由调用方按任务给；没给就用全局那个。
      const gate = ctx.gate ?? getGate();
      // 运行时的挂起接口：给要等用户回话的工具用
      // （等答复的时候把并发槽让出去）。
      const hooks = ctx.hooks ?? null;
      const registry = getTools();
      const registryTools = registry && typeof registry.list === 'function' ? registry.list() : [];
      // 当前的对话：工具可能要在这一刻把这件事交出去继续做。
      let currentConvo = Array.isArray(messages) ? messages.slice() : [];
      // **这一轮的工具**：注册表里的全部工具，**加上**这一轮多带的。
      //
      // 前台多带的是任务工具（交出去继续做、取消…），
      // 但前台并不因此失去那些真工具——前台照样能查、能改。
      //
      // 传函数的话，它拿到的是「当前这段对话」——
      // 交出去的时候要的就是它（带着对话继续，不是重写一遍）。
      const extras =
        extraTools === null || extraTools === undefined
          ? []
          : typeof extraTools === 'function'
            ? extraTools(() => currentConvo)
            : extraTools;

      // **插件工具按需披露**：读过说明书的插件，它的动作才进请求。
      //
      // 插件一多，请求里的工具定义就压不住（17 个插件全开是 47 个工具、
      // 近 1.2 万字符，每一步都要重发一遍），而大多数时候根本用不到。
      // 披露的钥匙在技能上：skill.md 就是插件的说明书。
      const reveal = createToolReveal({
        listTools: () => (registry && typeof registry.list === 'function' ? registry.list() : []),
        listSkills: () => getSkills(),
      });
      // **自动打开沾边的技能**。
      //
      // 「有插件工具就别自己造」写进提示词是不够的：模型手上没有那个插件的动作，
      // 就只能自己去抓一遍——而让它自己先读说明书是要花一步的，
      // 那一步常常就没花在正事上（前一版就是这么白烧光步数的）。
      //
      // 所以由宿主替它对上：用户这句话里出现了某个技能的关键词，
      // 就把那份说明书读出来给它，顺手把那个插件的动作放进工具表。
      const skills = getSkills();
      const openedSkills = [];
      if (includeRegistryTools && Array.isArray(skills) && skills.length) {
        const ask = messages
          .filter((m) => m?.role === 'user')
          .map((m) => String(m?.content || ''))
          .join('\n');
        for (const skill of matchSkills(skills, ask)) {
          let body = '';
          try {
            body = await readSkillBody(skill);
          } catch {
            body = '';
          }
          if (!body) continue;
          openedSkills.push({ name: skill.name, body });
          reveal.reveal(skill.name);
        }
      }
      // **披露状态是对话的函数**：对话里读过哪个技能的说明书，
      // 那个插件的动作这轮就能调。
      //
      // 这一句救的是**交接**：前台读完了说明书、查到了结果，
      // 把这段对话交给后台——后台扫一遍对话就知道自己读过什么，
      // 不用再读一遍说明书（那要白花一轮）。
      reveal.revealFromConvo(messages);
      // 交接时明写的那份也算数：对话被压缩过时，
      // 早期的 skill.read 可能已经变成一段笔记了。
      for (const name of Array.isArray(revealedSkills) ? revealedSkills : []) {
        reveal.reveal(name);
      }

      /**
       * 此刻要带进请求的工具。
       *
       * **每一步重新算**：读完一份说明书，那个插件的动作就进来了。
       */
      const toolsNow = () => [
        ...(includeRegistryTools ? reveal.tools() : []),
        ...(extras || []),
      ];
      const tools = toolsNow();
      // 工具全带上（模型硬调了一个没披露的动作时，重试要用）。
      const allTools = [
        ...(includeRegistryTools ? registryTools : []),
        ...(extras || []),
      ];
      const allToolNames = allTools.map((t) => String(t?.name || '')).filter(Boolean);
      // **这一轮有没有把活儿交出去过**：交出去了就不该再交一次。
      //
      // 靠工具自己声明（`handsOver`）——只有「把这件事交出去继续做」
      // 那个工具算，别人不算。
      let handedOver = false;
      // **表里放的是全部工具**（不只是此刻披露的那些）：
      // 模型硬调了一个没披露的动作时，这里照样找得到它。
      const toolMap = new Map(
        allTools.map((t) => {
          // **读过技能的说明书 → 那个插件的动作这轮就能调了**。
          //
          // 插件工具是按需披露的（见 tools/reveal.js）：
          // 没读过说明书的动作压根不在请求里，模型调不着。
          if (t?.name === 'skill.read' && typeof t.run === 'function') {
            const wrapped = {
              ...t,
              run: async (args, toolCtx) => {
                const out = await t.run(args, toolCtx);
                reveal.reveal(String(args?.skill || ''));
                return out;
              },
            };
            return [t.name, wrapped];
          }
          if (!t?.handsOver || typeof t.run !== 'function') return [t?.name, t];
          const wrapped = {
            ...t,
            run: async (args, toolCtx) => {
              const out = await t.run(args, toolCtx);
              handedOver = true;
              return out;
            },
          };
          return [t.name, wrapped];
        })
      );

      const system = buildAgentSystemPrompt({
        persona: getPersona(),
        facts: getFacts(),
        tools,
        skills: getSkills(),
        openedSkills,
        plugins: getPlugins(),
        workspace: getWorkspace(),
        approval: { policy: getPolicy(), allowAlways: getAllowAlways() },
        snapshot: getSnapshot(),
        taskStates: getTaskStates(),
        clips: getClips(),
        workingMemory: getWorkingMemory(),
        criteria,
        canEscalate,
        now: getNow(),
      }) + (islandContext ? `\n${islandContext}` : '');

      // **流式正文与元数据要分开**：模型会在正文后面接一段 <<META>> 的 JSON，
      // 那段不能显示在气泡里。
      //
      // 重来一轮时**换一个新的**：上一轮可能留下了半截元数据，
      // 接着往下解析就会把元数据当成正文（漏进气泡）。
      let splitter = createStreamSplitter();
      // **这一轮流给用户多少字**：重跑之前要看它（见下面那段）。
      let deliveredChars = 0;

      const modelCaller = createModelCaller({
        fetchImpl,
        minMaxTokens: AGENT_MIN_MAX_TOKENS,
        onTrace: onTrace
          ? (event) =>
              onTrace({
                ...event,
                source: 'agent',
                taskId,
                trigger,
                callGroupId: String(ctx.callGroupId || ''),
              })
          : null,
      });

      /**
       * 调模型。
       *
       * **模型调了一个这次没披露的工具时，把工具全带上再试一次**：
       * 有些服务端见到请求里没声明的工具会直接 400。
       * 带上重试，模型想调的动作就有了（多花一次请求，比整轮失败划算）。
       *
       * **已经吐过字就不重试**：重发会让用户看到同一段话两遍。
       */
      const callModel = async (params, cfg) => {
        let emitted = 0;
        const counted = {
          ...params,
          onDelta: (delta) => {
            emitted += 1;
            params.onDelta?.(delta);
          },
        };
        try {
          return await modelCaller(counted, cfg);
        } catch (err) {
          if (emitted > 0 || !mentionsKnownTool(err, allToolNames)) throw err;
          return modelCaller({ ...params, tools: allTools }, cfg);
        }
      };

      const loop = createAgentLoop({
        callModel: (params) => callModel(params, config),
        resolveTool: (name) => toolMap.get(name) || registry?.get?.(name) || null,
        gate,
        hooks,
        maxSteps: Number(maxSteps) > 0 ? Number(maxSteps) : getMaxSteps(),
        getToolTimeoutMs: getTimeoutMs,
        // token 预算：0 = 不限。
        maxTokens: Math.max(0, Number(getTokenBudget()) || 0),
        onEvent,
        onRound,
        logger,
        summarize,
        // **催收尾只给后台**：前台步数少是做不完就交出去，
        // 催它收尾只会让它草草答一句（见 loop.js 的 converge 说明）。
        converge: summarize,
        answerFromTool,
        steer: typeof steer === 'function' ? steer : null,
        onState: ({ convo }) => {
          currentConvo = convo;
        },
      });

      /** 跑一轮循环。 */
      async function runOnce(systemText) {
        const before = deliveredChars;
        const result = await loop.run({
          system: systemText,
          messages,
          // **每一步重新算工具**：读完说明书，插件的动作就进来了。
          tools: toolsNow,
          signal,
          taskId,
          onDelta: (delta) => {
            const out = splitter.push(delta);
            if (!out) return;
            // **只算真的说给用户听的**：没有 onDelta 的那一轮是后台，
            // 它的话没出过门，重跑一遍谁也看不见。
            if (onDelta) deliveredChars += out.length;
            onDelta?.(out);
          },
        });
        return { result, delivered: deliveredChars - before };
      }

      let attempt;
      try {
        attempt = await runOnce(system);
      } catch (err) {
        throw translateError(err, (tools || []).length > 0);
      }
      let run = attempt.result;

      // **说了要做，却一个工具都没调**：再来一轮，逼它动手。
      //
      // 只有「模型给出了答复但没动手」才重来：
      // 用户看到一句「我去查一下」却什么都没发生，是最伤信任的一种失败。
      // 只重来一次——再失败就交出去（下面那段）。
      //
      // **已经说出口的话不算**：用户已经看见「我去查一下」了，
      // 再跑一轮只会让他看见两遍一模一样的话（还多花一次模型的钱）。
      // 这种情况下交给后台接着做（下面那段），别在这儿重跑。
      if (
        run.outcome === AGENT_OUTCOME.DONE &&
        run.toolCalls === 0 &&
        tools?.length &&
        promisesAction(run.text) &&
        attempt.delivered === 0
      ) {
        try {
          // 新一轮从干净的缓冲开始（见 splitter 那句说明）。
          splitter = createStreamSplitter();
          const again = await runOnce(`${system}${NUDGE}`);
          if (again.result.text) {
            run = again.result;
          }
        } catch {
          // 重来失败就用原来那轮：有个答复总比没有强。
        }
      }

      // 流结束了：把尾巴也吐出来。
      const tail = splitter.finish();
      if (tail) onDelta?.(tail);

      // **前台预算用尽 → 交给后台继续做**。
      //
      // 交出去的是**这段对话**：用户说的原话、已经查到的结果都在里面，
      // 后台接着干，一个字都不用重写。
      //
      // 另一种也交出去：**说了要做却还是没动手**——
      // 前台已经提醒过它一次了，再拖下去只是让用户干等。
      //
      // **已经交出去过的不再交**：那是派两遍，后台会做同一件事两回。
      const outOfBudget = !run.text && run.outcome === AGENT_OUTCOME.MAX_STEPS;
      const promisedOnly =
        run.outcome === AGENT_OUTCOME.DONE && run.toolCalls === 0 && promisesAction(run.text);
      if (escalate && canEscalate && !handedOver && (outOfBudget || promisedOnly)) {
        const handed = await escalate({
          // **要能直接发出去的那份**：交出去的时候对话可能停在
          // 「assistant 说了要调工具、结果还没写回来」的半截上，
          // 那样发出去接口会直接 400。
          convo: safeConvo(run.convo || currentConvo),
          tools: toolsNow(),
          // **读过的说明书也得带过去**：后台没有它，
          // 那个插件的动作就不在它的请求里（见 reveal.js）。
          revealed: reveal.revealedSkills(),
        });
        if (handed?.ok) {
          return {
            text: String(handed.answer || '').trim() || '这个要多花点时间，我接着做，做完告诉你。',
            emotion: 'neutral',
            mood: 0,
            action: '',
            memories: [],
            baseUrl: run.baseUrl,
            steps: run.steps,
            outcome: run.outcome,
            escalated: true,
            taskId: String(handed.taskId || ''),
            revealed: reveal.revealedSkills(),
          };
        }
      }

      const parsed = parseReply(run.text || '');
      // 调试开关：`DESK_PET_DEBUG_META=1 npm start` 时，每一轮都把模型原始
      // 输出的 <<META>> 段和解析结果打到终端——排查「agent 决定了还是没决定」用。
      if (process.env.DESK_PET_DEBUG_META) {
        const markerAt = String(run.text || '').indexOf(META_MARKER);
        console.log(
          '[miya] META 原文：',
          markerAt >= 0 ? String(run.text).slice(markerAt) : '（这一轮没输出 <<META>>）'
        );
        console.log(
          '[miya] META 解析：',
          JSON.stringify({ emotion: parsed.emotion, mood: parsed.mood, action: parsed.action, memories: parsed.memories.length })
        );
      }
      const text = parsed.text || fallbackText(run);
      // **正文为空 = 这一轮没交卷**。
      //
      // 兜底句（「我没能完成这件事」）是**说给用户听的话**，不是成果：
      // 报成成功的话，它会被当成做成了的东西送到用户面前——
      // 用户看到的是一句自认失败的话，配上「做完了」的口气。
      const delivered = Boolean(parsed.text);
      // **做成没做成，看的是走没走完，不是说了什么**。
      //
      // 步数用尽时也有正文（那是「做到哪一步」的总结），
      // 拿它当成功，用户收到的就是一句「做完了」配一个只做了一半的事实。
      // **只有正常收尾（outcome 是 done）才算做成**。
      const finished = delivered && run.outcome === AGENT_OUTCOME.DONE;

      // **证据核验**：模型说它做了什么，宿主自己去核对一遍。
      //
      // 模型说「改好了」不算数——它报了什么，宿主就去看看那东西在不在、
      // 动没动、条数对不对。对不上就是没做完，而且要把真实状态告诉用户，
      // 不能让一句「好了」蒙混过去。
      const verify = await verifyEvidence(parsed.evidence, {
        getWorkspace,
        since: startedAt,
      });
      // **报了证据却对不上**：模型说的与做的不符，这是最坏的一种失败。
      const unproven = finished && !verify.ok;
      const ok = finished && verify.ok;

      return {
        // 内部术语只靠提示词约束（人设规矩），这里不再过滤。
        text: unproven ? `没能做完：${verify.reason}` : text,
        // **有没有真的做成**：任务结果按它决定报成功还是报失败。
        ok,
        reason: ok ? '' : unproven ? verify.reason : deliveryFailureReason(run),
        // **说了没做成，就别配一张高兴的脸**（也别让心情往上走）。
        emotion: unproven ? 'sad' : parsed.emotion,
        mood: unproven ? 0 : parsed.mood,
        action: parsed.action || '',
        memories: parsed.memories,
        baseUrl: run.baseUrl,
        steps: run.steps,
        outcome: run.outcome,
        // 这一轮花了多少 token：看板与预算都要看它。
        tokens: Number(run.tokens) || 0,
        escalated: false,
        // **这一轮读过哪些说明书**：下一轮不用再读一遍。
        revealed: reveal.revealedSkills(),
      };
    },
  };
}

/**
 * agent 模式每一步至少给多少 token。
 *
 * 工具参数（JSON）和正文**共用**同一个额度：上限太小，
 * 参数会被截断成非法 JSON，于是每一轮都在「参数坏了」上白转——
 * 用户看到的是 agent 一直重复同一件事，却不知道为什么。
 *
 * **8192 是这么定的**：要交出去的东西（一份日报、一个脚本）整个装在
 * 工具参数里，两千来字的中文就已经顶到 2048 的边上了——
 * 参数在最后一句中间断掉，工具直接不认。
 * 再加上 thinking 也要吃这个额度，实际能装下的更少。
 *
 * 普通对话的 800 对 agent 来说太小了。
 * （设置界面到 L6 才做，那之后用户可以自己调。）
 */
const AGENT_MIN_MAX_TOKENS = 8192;

/**
 * 没走完的循环也要给用户一句人话。
 *
 * **空气泡是最糟的失败形态**：用户发了话，Miya 什么都没说，
 * 他会以为程序坏了。
 */
function fallbackText(run) {
  if (run.outcome === AGENT_OUTCOME.MAX_STEPS) {
    return `我没能在这 ${run.steps} 步之内做完这件事，先停下了。`;
  }
  if (run.outcome === AGENT_OUTCOME.BUDGET) {
    // 预算用完：说清楚是「花完了」而不是「做坏了」。
    return '这件事的额度用完了，我先停下了。';
  }
  if (run.outcome === AGENT_OUTCOME.REPEATED_ERRORS) {
    // **不把报错原文拼进来**：里面有工具名、路径、堆栈。
    // 真要查，agent 自己的日志里有（那里本来就是给人查的）。
    return '有个动作连着失败了几次，我先停下了。';
  }
  if (run.outcome === AGENT_OUTCOME.ABORTED) {
    return '这件事取消了。';
  }
  return '我没能完成这件事。';
}

/**
 * 这一轮没交卷的原因（**用户读得懂**的那种）。
 *
 * **要说清是哪一种**：笼统的「没做成」用户没法判断要不要再试一次。
 *
 * @param {object} run 循环的结果
 * @returns {string}
 */
function deliveryFailureReason(run) {
  if (run?.outcome === AGENT_OUTCOME.MAX_STEPS) return '步数用完了';
  if (run?.outcome === AGENT_OUTCOME.BUDGET) return '额度用完了';
  if (run?.outcome === AGENT_OUTCOME.REPEATED_ERRORS) {
    // **不给原文**：工具名与路径不该出现在用户面前。
    return '有个动作连着失败了几次';
  }
  if (run?.outcome === AGENT_OUTCOME.ABORTED) return '这件事取消了';
  return '模型没有给出答复';
}

/**
 * 把接口的错误翻译成人听得懂的话。
 *
 * **「模型不支持工具调用」是最容易踩的一种**：agent 模式请求里带着 tools，
 * 有的模型直接 400，而原文是英文的 "tools is not supported"——
 * 用户看了不知道该怎么办，所以这里明说「先按普通对话来」。
 *
 * **但不能见 400 就这么说**：上下文超长、参数不对、额度用完也都是 400。
 * 照着「换个模型」去折腾，用户真正的问题一个字都没被说到。
 * 所以先看原文里有没有提到工具——没提到就原样抛出去。
 */
function translateError(err, hadTools) {
  if (hadTools && isToolsUnsupportedError(err)) {
    return new LlmError(
      '这个模型不支持工具调用，先按普通对话来。',
      { code: LLM_ERRORS.BAD_REQUEST, status: err.status, body: err.body }
    );
  }
  return err;
}

/**
 * 这个错误是不是「模型不认工具调用」？
 *
 * **不能见 400 就这么说**：上下文超长、参数不对、额度用完也都是 400。
 * 照着「换个模型」去折腾，用户真正的问题一个字都没被说到。
 */
export function isToolsUnsupportedError(err) {
  if (!(err instanceof LlmError) || err.code !== LLM_ERRORS.BAD_REQUEST) return false;
  return mentionsTools(err);
}

/**
 * 这个错误是不是「模型调了一个请求里没声明的工具」。
 *
 * **不能见 400 就重试**：上下文超长、参数不对也都是 400，
 * 换个工具表也是一样的结果，白白多花一次请求。
 * 所以要看错误原文里有没有出现我们认识的工具名。
 *
 * @param {object} err 接口抛出来的错
 * @param {string[]} names 我们认识的工具名
 */
function mentionsKnownTool(err, names) {
  if (!(err instanceof LlmError) || err.code !== LLM_ERRORS.BAD_REQUEST) return false;
  const text = `${err?.message || ''} ${err?.body || ''}`;
  const list = Array.isArray(names) ? names : [];
  return list.some((name) => name && text.includes(name));
}

/** 错误原文里有没有提到「工具」——只有提到才该翻译成「模型不支持工具调用」。 */
function mentionsTools(err) {
  const text = `${err?.message || ''} ${err?.body || ''}`.toLowerCase();
  return /tool|function_call|工具/.test(text);
}
