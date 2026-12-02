/**
 * 主进程与渲染层共用的助理契约。
 *
 * 气泡消息的形状放在这里：主进程负责**造**消息，
 * 气泡窗口负责**画**它——两边对「一条消息长什么样」的理解必须一致，
 * 所以定义只有一份。
 *
 * 聊天记录的**分类**也放在这里：它同样是「主进程写、界面读」的东西，
 * 定义只有一份，两边才不会各认一套 kind。
 */

/**
 * 气泡消息的形态。
 *
 * `say` 是普通的一句话；`chat` 是 AI 对话的回复——
 * 它会**流式增长**（逐字冒出来），所以气泡要能在流式期间反复改变尺寸。
 *
 * `approval` 与 `choice` 是另外两种：**要用户回话**的卡片。
 * 它们不自动消失，而且能点（普通气泡永远是点击穿透的）。
 * 两者都是后台任务卡在关键路径上时用的——
 * 前者问「这么干行不行」，后者问「你要哪个」。
 */
export const MESSAGE_KIND = Object.freeze({
  /** 一句话：显示若干秒后自动消失。 */
  SAY: 'say',
  /** 对话回复：流式显示，定稿后才开始计时自动消失。 */
  CHAT: 'chat',
  /** 审批卡：等用户点头（允许 / 拒绝 / 自动 / 取消任务）。 */
  APPROVAL: 'approval',
  /** 选择卡：等用户从几个选项里挑一个。 */
  CHOICE: 'choice',
});

/** 气泡消息的默认显示时长（毫秒）。 */
export const DEFAULT_TTL_MS = 6000;

/**
 * 任务结果的显示时长（毫秒）。
 *
 * **比默认的长，但有尽头**：结果可能等用户回来才看得到，
 * 六秒就没了等于没送到；可是一直挂着不走更糟——
 * Miya 在屏幕上杵着一个气泡，用户赶不走它。
 *
 * **只有「等用户点一下」的东西才配一直挂着**（审批卡、选择卡），
 * 那是阻塞，不是不知会一声。
 */
export const TASK_RESULT_TTL_MS = 60000;

/**
 * Miya 的忙闲状态。
 *
 * **状态只有一个来源：它在做什么。**
 * 「在想」（模型正在生成）与「在动手」（正在调工具）是两回事：
 * 前者 Miya 该托腮，后者该搓手——混成一个「忙」，
 * Miya 就只会一直做同一个动作，用户看了两遍就麻木了。
 */
export const PET_STATE = Object.freeze({
  /** 没事干。 */
  IDLE: 'idle',
  /** 在想：模型正在生成，还没动手。 */
  THINKING: 'thinking',
  /** 在动手：正在调工具、跑任务。 */
  WORKING: 'working',
});

/**
 * Miya 现在该是哪个状态。
 *
 * @param {number} busyCount 同时在干几件事（前台这一轮 + 后台任务）
 * @param {boolean} working 有没有哪件事已经动手了
 * @returns {string} PET_STATE 里的一个
 */
export function petStateFor(busyCount, working) {
  if (!(Number(busyCount) > 0)) return PET_STATE.IDLE;
  return working ? PET_STATE.WORKING : PET_STATE.THINKING;
}

/**
 * 过程播报的短句（事情还在做的时候，隔一会儿说一句「还在干嘛」）。
 *
 * **按状态分**：在想的时候说「让我想想」，在动手的时候说「我还在弄」——
 * 一句话就把进度告诉用户了。
 */
export const PROGRESS_LINES = Object.freeze({
  [PET_STATE.THINKING]: Object.freeze(['让我想想…', '稍等，我想想看…', '我想想怎么办…']),
  [PET_STATE.WORKING]: Object.freeze(['我还在弄…', '让我再看看…', '别急，在弄了…', '快好了…']),
});

/**
 * MiniMax TTS 的接口域名探测顺序。
 *
 * `minimaxi` = 中国大陆，`minimax` = 国际；`.chat` 是旧版平台
 * （旧版要 GroupId，当前平台只认 Bearer）。
 * 不写死一个域名：同一个 key 在不同账号下能用的域名不一定相同，
 * 探测一次、把能用的那个记下来，下次直接用。
 */
export const TTS_HOSTS = Object.freeze([
  'https://api.minimaxi.com',
  'https://api.minimax.io',
  'https://api.minimaxi.chat',
  'https://api.minimax.chat',
]);

/**
 * 大模型（OpenAI 兼容协议）的接口地址探测顺序。
 *
 * **只列现代平台**：`.chat` 是旧平台，它的对话接口要 GroupId，
 * 与 OpenAI 兼容协议不是一回事——混用正是 401/1004 的头号成因。
 *
 * 地址末尾的 `/v1` 是 OpenAI 兼容的惯例：`base_url` 指向 `/v1`，
 * 客户端自己拼 `/chat/completions`。
 *
 * key 是**分区域**的：大陆的 key 在国际域名上会鉴权失败。
 * 所以这里必须探测，不能写死一个。
 */
export const LLM_BASE_URLS = Object.freeze([
  'https://api.minimaxi.com/v1',
  'https://api.minimax.io/v1',
]);

/**
 * Miya 能做什么（规格 §10.3）。
 *
 * 前台恒定会调工具，没有「换后端」这个选择——
 * 取而代之的是**能不能派后台任务**。
 *
 * **定义只有一份**：状态清洗、设置界面都从这儿取。
 */
export const DISPATCH_MODES = Object.freeze(['auto', 'off']);

/**
 * 每个派单模式的中文名与说明。
 *
 * 说明写的是**用户看得懂的后果**，不写字段名：
 * 用户要判断的是「它会不会动我的文件」，不是「dispatch 是哪一档」。
 */
export const DISPATCH_MODE_INFO = Object.freeze({
  auto: Object.freeze({
    label: '能派活',
    hint: 'Miya 能派后台任务：查本机、翻文件、跑一会儿的活都交给它。动你文件的事要你点头。',
  }),
  off: Object.freeze({
    label: '只聊天',
    hint: 'Miya 只跟你聊天：不查本机、不翻文件、不跑命令，什么都不替你做。',
  }),
});

/** 取某个派单模式的名字与说明；认不出来就原样回显 id（磁盘上的值可能被手改过）。 */
export function dispatchModeInfo(id) {
  const key = String(id || '');
  return DISPATCH_MODE_INFO[key] || Object.freeze({ label: key, hint: '' });
}

/**
 * 审批策略的三档（规格 §8.1）。
 *
 * **定义只有一份**：状态清洗与设置界面都从这儿取。
 */
export const APPROVAL_POLICIES = Object.freeze(['graded', 'manual', 'auto']);

/**
 * 每档策略的中文名与说明。
 *
 * 说明写的是**用户看得懂的后果**：
 * 用户要判断的是「它会不会自己动我的文件」，不是「策略是哪一档」。
 */
export const APPROVAL_POLICY_INFO = Object.freeze({
  graded: Object.freeze({
    label: '问一声（只读的不问）',
    hint: '读文件、查目录这类只读的事直接做；写文件、跑命令要你点头。',
  }),
  manual: Object.freeze({
    label: '每件事都问',
    hint: '连读文件都要你点头。放心，但 Miya 会慢很多。',
  }),
  auto: Object.freeze({
    label: '都不问（危险）',
    hint: 'Miya 写文件、跑命令都不问你。一次提示词注入就能在你机器上执行命令。',
  }),
});

/** 取某档策略的名字与说明；认不出来就原样回显 id（磁盘上的值可能被手改过）。 */
export function approvalPolicyInfo(id) {
  const key = String(id || '');
  return APPROVAL_POLICY_INFO[key] || Object.freeze({ label: key, hint: '' });
}

/** TTS 的默认偏好。 */
export const DEFAULT_TTS = Object.freeze({
  enabled: false,
  model: 'speech-02-hd',
  voiceId: 'female-shaonv',
  speed: 1,
  vol: 1,
  pitch: 0,
  // 探测到的可用域名；空表示还没探测过。
  host: '',
});

/**
 * 点 Miya 时 Miya 默认念的台词。
 *
 * 用户可以在设置窗口里改（每行一句），这里是出厂的那几句——
 * 选的都是**短句**：太长的句子合成出来慢，念完也拖沓。
 */
export const DEFAULT_TAP_LINES = Object.freeze([
  '今天也要加油哦～',
  '在的在的，有什么事吗？',
  '嘿嘿，被你发现啦',
  '摸摸头，充电完成！',
  '别一直点我啦，痒痒的',
  '我在这里陪着你呢',
  '要休息一下吗？',
  '工作顺利的话，夸夸我～',
]);

/**
 * think 模式的思考深度档位。
 *
 * **只认这三个值**：磁盘上的值可能被手改过，
 * 认不出来的当「中」（省一半，最不容易出错）。
 */
export const THINK_LEVELS = Object.freeze(['low', 'medium', 'high']);

/**
 * 「先应一声」最多等多久（毫秒）。
 *
 * 等更久没意义——模型都答完了，应答就多余了。
 */
export const MAX_ACK_DELAY_MS = 5000;

/**
 * 「先应一声」默认等多久（毫秒）。
 *
 * 默认 1 秒：短了会打断正在想的人，长了用户以为程序坏了。
 */
export const DEFAULT_ACK_DELAY_MS = 1000;

/**
 * 自发反应的默认最小间隔（毫秒）。
 *
 * 4 分钟：它只是「偶尔瞟一眼四周」——短了就是夺命连环Call，长了等于不存在。
 */
export const DEFAULT_AMBIENT_INTERVAL_MS = 4 * 60 * 1000;

/**
 * 「先应一声」的等待时长选项（毫秒）。
 *
 * 设置页的下拉框从这儿填，不在 HTML 里写死一份：
 * 预设值比自由输入更不容易被改坏（填错 1200 毫秒谁也看不出来）。
 *
 * **不含「关闭」**：关掉是另一件事（ackEnabled），
 * 那是「一声不吭地等答案」，不是「等 0 毫秒」。
 */
export const ACK_DELAY_PRESETS = Object.freeze([
  { value: 0, label: '立即' },
  { value: 500, label: '0.5 秒' },
  { value: 1000, label: '1 秒' },
  { value: 2000, label: '2 秒' },
  { value: 3000, label: '3 秒' },
  { value: 5000, label: '5 秒' },
]);

/**
 * 下拉框里「关闭」那项的值。
 *
 * 它不是一个时长，所以不在 ACK_DELAY_PRESETS 里——
 * 那是「等多久」，这个是「要不要应」。
 */
export const ACK_DELAY_OFF = 'off';

/**
 * 把下拉框的值翻译成「开不开、等多久」。
 *
 * 放在共享契约里：设置页按下拉框，主进程读状态，
 * 两边对「off 是什么意思」的理解必须一致。
 */
export function ackPrefsFromValue(value) {
  if (value === ACK_DELAY_OFF) {
    return { ackEnabled: false, ackDelayMs: DEFAULT_ACK_DELAY_MS };
  }
  const ms = Number(value);
  return {
    ackEnabled: true,
    ackDelayMs: Number.isFinite(ms) ? ms : DEFAULT_ACK_DELAY_MS,
  };
}

/**
 * 反过来：把状态翻译成下拉框该显示哪个值。
 *
 * 关掉就是「关闭」——没有「关掉但还留着时长」这种状态。
 */
export function ackValueFromPrefs(ackEnabled, ackDelayMs) {
  if (!ackEnabled) return ACK_DELAY_OFF;
  const ms = Number(ackDelayMs);
  return String(Number.isFinite(ms) ? ms : DEFAULT_ACK_DELAY_MS);
}

/**
 * 大模型对话的默认配置。
 *
 * `enabled` 默认关：它要花钱、要联网，
 * 不该在用户没要求的时候就开始（与天气、剪贴板助手一个道理）。
 */
export const DEFAULT_LLM = Object.freeze({
  enabled: false,
  baseUrl: 'https://api.minimaxi.com/v1',
  // 模型名以 MiniMax 控制台的模型列表为准——它变得很快，
  // 而且「模型名写错」与「这个模型没给本账号开通」返回的是同一个错。
  model: 'MiniMax-Text-01',
  temperature: 0.7,
  maxTokens: 800,
  // `max_tokens` 与 `max_completion_tokens` **不能同时发**
  // （有的服务端遇到不认识的字段直接 400），所以做成可配置。
  maxTokensField: 'max_tokens',
  // think 模式：模型先思考再回答。默认关——
  // 关着时请求里明确说「不要思考」（有些模型本来总在思考）。
  think: false,
  // 思考深度（只在 think 打开时生效）。
  thinkLevel: 'medium',
  /**
   * 「先应一声」：模型还在忙的时候，Miya 先给用户一个回应。
   *
   * `ackEnabled` 关掉 = 一声不吭地等答案（有人不喜欢被插嘴）。
   * `ackDelayMs` 是等多久没人说话才应一声；0 = 立刻就应。
   */
  ackEnabled: true,
  ackDelayMs: DEFAULT_ACK_DELAY_MS,
  // 探测出来的可用地址；空表示还没探测过。
  lastWorkingBaseUrl: '',
  /** 人设：写进系统提示词。 */
  persona: {
    name: 'Miya',
    style: '活泼、亲切，偶尔犯困',
    backstory: '',
  },
  /** 主动搭话：默认关（会花钱，而且太频繁会被立刻关掉）。 */
  proactive: {
    enabled: false,
    minIntervalMs: 30 * 60 * 1000,
    lastAt: 0,
    nextAttemptAt: 0,
    consecutiveFailures: 0,
  },
  /**
   * 自发反应：默认开——它只是偶尔瞟一眼四周，值得说才说一句。
   * 间隔太短会夺命连环Call，默认 4 分钟。
   */
  ambient: {
    enabled: true,
    minIntervalMs: DEFAULT_AMBIENT_INTERVAL_MS,
  },
});

/**
 * agent 的默认配置（规格 §11）。
 *
 * 这些字段是 L1 先落地的**状态**——设置界面要到 L6 才做（T18），
 * 但工具（工作区、单次工具超时）现在就要用它们。
 *
 * `workspace` 空 = 用户主目录：agent 总得有个起点。
 */
export const DEFAULT_AGENT = Object.freeze({
  /**
   * 能不能派后台任务（规格 §10.3）。
   *
   * 'auto' 能派；'off' 只聊天。
   * 默认 'auto'：新装的用户什么也没配过，不该先给他们一个残废的 Miya。
   */
  dispatch: 'auto',
  /** 同时跑几个后台任务。 */
  maxConcurrent: 2,
  /** 一个任务最多走几步。 */
  maxSteps: 20,
  /** 工作目录（空 = 用户主目录）。 */
  workspace: '',
  /** 单个工具调用的超时（毫秒）。 */
  timeoutMs: 120000,
  /** 单任务 token 上限（0 = 不限）。 */
  maxTokensPerTask: 0,
  /** 审批闸门。 */
  approval: {
    /** auto（全部放行）/ graded（只读放行）/ manual（全部要确认）。 */
    policy: 'graded',
    /** 永久放行的工具名。 */
    allowAlways: [],
  },
  /** 工具的开关。 */
  tools: {
    /**
     * 被用户关掉的工具名。
     *
     * **记「关掉的」而不是「开着的」**：新插件带来新工具时，
     * 默认就该能用——不然每装一个插件都得手动开一遍。
     */
    disabled: [],
  },
  /**
   * 跨轮的工作记忆：上一件做完的事。
   *
   * **只留结论，不留原始输出**：结论是模型下一轮真正需要的，
   * 原始输出几万字，进提示词就是烧钱。
   */
  lastWork: {
    /** 上一件事的结论（一句话）。 */
    summary: '',
    /** 已经读过说明书的技能名：下一轮不用再读一遍。 */
    skills: [],
    /** 什么时候结束的（毫秒时间戳）。 */
    at: 0,
  },
});

/**
 * 渲染层接受的情绪**标签**。
 *
 * 与 `src/renderer/pet/emotion.js` 的 `EMOTION_EXPRESSION` 的键一致——
 * 注意这是**标签**（`neutral`）而不是清单里的语义键（`normal`）：
 * 主进程发错一个词，表情就会**静默地**不生效（decisions.md #49）。
 */
export const EMOTIONS = Object.freeze([
  'neutral',
  'happy',
  'shy',
  'surprised',
  'sad',
  'angry',
  'tired',
]);

/**
 * 磁盘上 user / reply **每一路**最多留多少条。
 *
 * 不是「总共留多少条」——磁盘上的总条数是分路各算的
 * （见 `CHAT_KIND_LIMITS`：user/reply 各 40，step 与 model 各 200，task/approval/dispatch 各 100）。
 */
const MAX_CHAT_MESSAGES = 40;

/** 长期记忆（模型抽取的「事实」）最多留多少条。 */
export const MAX_CHAT_FACTS = 50;

/**
 * 长期记忆的类型。
 *
 * - `explicit`：用户**明确要求**记住的（说了「记住…」「别忘了…」）；
 * - `preference`：用户的偏好与习惯；
 * - `fact`：关于用户的稳定事实；
 * - `plan`：长期约定、承诺、待办。
 *
 * 只有这四类值得进长期记忆——临时的、一次性的事不进。
 */
export const MEMORY_KINDS = Object.freeze(['explicit', 'preference', 'fact', 'plan']);

/** 一轮最多记几条新记忆。 */
export const MAX_NEW_MEMORIES = 2;

/** 单条记忆最长多少字。 */
export const MAX_MEMORY_LENGTH = 200;

/** 每次发给模型的上下文最多带多少条消息。 */
export const PROMPT_HISTORY_MESSAGES = 12;

/**
 * Miya 自己起头（搭话 / 自发反应）时带多少条历史。
 *
 * **比普通对话少**：这两轮一天要跑几十上百次，历史是最大的开销之一。
 * 只留最近的几条——它们的作用是「刚才在聊什么」，不是「都聊过什么」。
 */
export const PET_HISTORY_MESSAGES = 4;

/** Miya 自己起头时带几条长期记忆（取最近的几条）。 */
export const PET_MAX_FACTS = 5;

/** 番茄钟的两种时长（毫秒）。 */
export const POMODORO_PRESETS = Object.freeze({
  focus: 25 * 60 * 1000,
  break: 5 * 60 * 1000,
});

/**
 * 聊天记录的分类。
 *
 * agent 之后，记录里会混进工具调用日志、审批请求、任务状态——
 * 它们是**给人看的**，绝不能进模型的上下文。
 * 所以每条记录都要带一个 `kind`，把「给人看的」与「给模型看的」分开。
 *
 * 规格见 docs/superpowers/specs/2026-11-07-agent-runtime-design.md §4.2。
 */
export const CHAT_KIND = Object.freeze({
  /** 用户说的话。 */
  USER: 'user',
  /** Miya 的回复（普通对话的结论，或 agent 的最终答复）。 */
  REPLY: 'reply',
  /** 任务状态变化：排队 / 开始 / 完成 / 失败 / 取消。 */
  TASK: 'task',
  /** 任务中的一次步骤：模型决定、工具调用、工具结果。 */
  STEP: 'step',
  /** 审批请求与用户的选择。 */
  APPROVAL: 'approval',
  /** 前台的一次任务管理调用（派单 / 查看 / 停止 / 归档 / 追加指令）。 */
  DISPATCH: 'dispatch',
  /** 模型的一轮往返（前台跟模型之间说了什么）。只给人看。 */
  MODEL: 'model',
});

/**
 * 每类记录在磁盘上最多留多少条。
 *
 * **按类分路，不是一个总上限**：user/reply 要留得久（模型要看），
 * step 增长极快（几步就几条）——一个总上限会让一条新步骤把最老的用户输入挤掉，
 * 而模型恰恰最需要那几条用户输入。
 */
export const CHAT_KIND_LIMITS = Object.freeze({
  user: MAX_CHAT_MESSAGES,
  reply: MAX_CHAT_MESSAGES,
  step: 200,
  task: 100,
  approval: 100,
  // 派单记录留 100 条：一条前台对话最多派几个单，
  // 留少了模型会忘掉自己派过什么，重复派单。
  dispatch: 100,
  // 模型回合：前台一轮最多 3 次模型调用，一次发话最多几句——
  // 200 条够记很多轮对话了。
  model: 200,
});

/**
 * 哪些分类进**哪一层**的模型上下文。
 *
 * ## 为什么不是「进不进上下文」这一个维度
 *
 * 有了两处运行之后，同一条记录对两处的意义不一样：
 * - `dispatch`（派单记录）：前台**要**看得见（不然它重复派单），
 *   后台**不**要看见（它只管自己那件事）；
 * - `task` / `step` / `approval`：两处都看不见——它们是给人看的，
 *   进了上下文会把对话冲垮，而且症状是「模型突然变笨」而不是报错。
 *
 * 定义只有一份：主进程拼上下文与设置页都从这儿取。
 */
export const LAYER = Object.freeze({
  /** 前台：跟用户说话的那一处。 */
  INTERACTION: 'interaction',
  /** 后台：干活的那一处。 */
  EXECUTION: 'execution',
});

export const CHAT_KIND_FOR_LAYER = Object.freeze({
  [LAYER.INTERACTION]: Object.freeze([CHAT_KIND.USER, CHAT_KIND.REPLY, CHAT_KIND.DISPATCH]),
  [LAYER.EXECUTION]: Object.freeze([CHAT_KIND.USER, CHAT_KIND.REPLY]),
});

/**
 * 取一条记录的分类。
 *
 * **旧记录没有 `kind`**（用户升级前的数据），按 `role` 兜底：
 * `user` → user，其余 → reply。判断不了的一律当 reply（宁可多给模型一点，
 * 也不要凭空丢掉用户说过的话）。
 */
export function chatKindOf(entry) {
  const kind = String(entry?.kind || '').trim();
  if (Object.values(CHAT_KIND).includes(kind)) return kind;
  return entry?.role === 'user' ? CHAT_KIND.USER : CHAT_KIND.REPLY;
}

/**
 * agent 任务的状态（规格 §7.1 的状态机）。
 *
 * 放在共享契约里：主进程写任务记录、渲染层读任务记录，
 * 两边对「这个任务到哪一步了」的理解必须一致。
 */
export const TASK_STATUS = Object.freeze({
  /** 排队中（还没拿到并发槽）。 */
  QUEUED: 'queued',
  /** 正在跑。 */
  RUNNING: 'running',
  /** 等用户点头（**不占并发槽**）。 */
  WAITING_APPROVAL: 'waiting_approval',
  /** 等用户回一句话（**不占并发槽**）。 */
  WAITING_ANSWER: 'waiting_answer',
  /** 跑完了。 */
  DONE: 'done',
  /** 失败了。 */
  FAILED: 'failed',
  /** 被取消了。 */
  CANCELLED: 'cancelled',
  /** 应用退出时被中断（重启后补记的）。 */
  INTERRUPTED: 'interrupted',
});

/** 任务已到终态：不会再变了。 */
export const TASK_FINAL_STATUS = Object.freeze([
  TASK_STATUS.DONE,
  TASK_STATUS.FAILED,
  TASK_STATUS.CANCELLED,
  TASK_STATUS.INTERRUPTED,
]);

/**
 * agent 事件的类型（插件与记录都认这一套）。
 *
 * L2 把它留在各人自己嘴里（提示词、循环、后端各写各的字段），
 * L3 有了任务号与状态机，事件的形状才定得下来。
 */
export const AGENT_EVENT = Object.freeze({
  /** 任务状态变化。 */
  TASK: 'task',
  /** 任务中的一次工具调用。 */
  STEP: 'step',
  /** 一次审批请求与它的决议。 */
  APPROVAL: 'approval',
});

/**
 * 审批的决议。
 *
 * 放在 shared 里是因为**两拨人要对同一套取值达成一致**：
 * 气泡（界面上的四个按钮）与 agent 闸门（拿决议做决定）。
 *
 * 三个是用户点的（允许 / 拒绝 / 自动），三个不是：
 * - `pending`：请求发出去了，还在等（记录用）；
 * - `cancel`：用户要取消整个任务；
 * - `supersede`：**没等到**确认——审批被别的东西顶掉了，
 *   或者任务在等的时候被取消了。
 *
 * 最后这个必须单列：用户压根没点过按钮，
 * 说成「拒绝」是冤枉人（记录里也会留下假的拒绝）。
 */
export const APPROVAL_DECISION = Object.freeze({
  /** 本次放行。 */
  ALLOW: 'allow',
  /** 本次不给（喂回模型，模型可以换条路）。 */
  DENY: 'deny',
  /** 本任务内这个工具不再问。 */
  ALWAYS: 'always',
  /** 用户要取消整个任务。 */
  CANCEL: 'cancel',
  /** 没等到确认（被顶掉了，或任务被取消了）。 */
  SUPERSEDE: 'supersede',
  /** 还在等用户点头（记录用）。 */
  PENDING: 'pending',
});

/**
 * 工具的风险等级。
 *
 * 风险等级决定「要不要用户点头」：
 * 只读自动放行，写与执行要确认（规格 §8.1 的 graded 策略）。
 *
 * 放在 shared 里是因为**插件清单也要用它**——
 * 插件在清单里声明 `risk: 'read'`，宿主与插件作者得认同一套取值。
 */
export const TOOL_RISK = Object.freeze({
  /** 只读：读文件、列目录、搜索、查状态。 */
  READ: 'read',
  /** 写入：写文件、改配置。 */
  WRITE: 'write',
  /** 执行：跑命令、启动程序、启动外部进程。 */
  EXEC: 'exec',
});

/** 风险从轻到重的顺序：取「更严格者」时用它比较。 */
export const TOOL_RISK_ORDER = Object.freeze([TOOL_RISK.READ, TOOL_RISK.WRITE, TOOL_RISK.EXEC]);

/**
 * 工具名的形状：小写字母数字，点号分段。
 *
 * 工具名是**全局唯一**的标识（`fs.read` / `shell.exec` / `weather.get`），
 * 段之间用点：谁提供的不写在名字里（插件的工具也可能叫 `weather.get`），
 * 但前缀能让人一眼看出这是哪一类能力。
 */
export const TOOL_NAME_RE = /^[a-z0-9]+(\.[a-z0-9]+)*$/;

/**
 * 一条记录有没有**明确的**分类。
 *
 * 与 `chatKindOf` 的区别：后者永远给出一个合法 kind（按 role 兜底），
 * 这个回答的是「这条数据自己说了自己是哪一类吗」——
 * 写盘关口用它区分「形状不对」与「合法但没写 role」。
 */
export function hasChatKind(entry) {
  const kind = String(entry?.kind || '').trim();
  return Object.values(CHAT_KIND).includes(kind);
}
