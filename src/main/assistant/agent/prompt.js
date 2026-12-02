import { metaContractLines, META_MARKER, nowLine } from '../chat/prompt.js';
import { snapshotSection } from '../snapshot.js';
import { TASK_STATUS } from '../../../shared/assistant.js';
import { TASK_STATUS_TEXT } from './record.js';
import { buildClipSection } from '../../../shared/video.js';
import { renderPrompt } from '../prompts.js';
import { environmentFacts } from './env.js';
import { scratchDir } from '../scratch.js';

/**
 * agent 的系统提示词与上下文管理。
 *
 * ## 为什么 agent 要另有一份提示词
 *
 * 普通对话的提示词（chat/prompt.js）是「陪用户聊天」：
 * 1~3 句、80 字以内、别提工具。
 *
 * agent 的提示词要多两样东西：
 * - **工作区**：相对路径都相对它（绝对路径不限在哪）；
 * - **审批策略**：模型得知道「写文件可能要用户点头」，才不会以为调了就是成了。
 *
 * **工具表不在这里**：工具的名字、说明与参数 schema 都在请求的
 * `tools` 字段里，抄一份进提示词只是让每一步多花一份 token
 * （而且抄的那份是丢信息的）。这里只回答「有没有工具可用」。
 *
 * ## 上下文压缩为什么在这儿
 *
 * 一次任务可能有十几步，每步的工具结果都进上下文——
 * `fs.read` 能读 2MB，不压的话几步就把上下文撑爆，
 * 而症状是「模型突然变笨」而不是报错，极难排查。
 *
 * **压缩的单位是「轮」**：一轮 = assistant(带 tool_calls) + 后面连续的若干条 tool 消息。
 * 只丢 tool 消息而留着 assistant 那条，接口会因为「tool_calls 没有对应的结果」直接报错。
 *
 * 压的顺序是**摘要 → 抹结果 → 丢轮**：
 * 摘要保住的是结论（模型忘了结论就得重做一遍），
 * 抹结果保住的是「做过什么」（模型忘了做过什么就会重做一遍）。
 */

/** 上下文里最多留几轮工具调用。 */
export const MAX_AGENT_CONTEXT_STEPS = 8;

/**
 * 整个请求最多多少字（系统提示词 + 工具定义 + 对话）。
 *
 * **要算上系统提示词与工具定义**：它们往往比对话还大，
 * 只算对话的话，请求会悄悄超出模型的上下文窗口——
 * 那会直接 400，任务当场就死了（不是报错，是死）。
 */
export const MAX_AGENT_CONTEXT_CHARS = 24000;

/**
 * 最近几轮的工具结果原样保留（更早的抹成一句话）。
 *
 * 留 3 轮：够模型看着最近几步的结果接着往下做，
 * 又不至于让上下文被几万字的工具输出占满。
 */
const KEEP_RESULT_ROUNDS = 3;

/**
 * 一条工具结果最多进上下文多少字。
 *
 * **够装下一份完整清单**：榜单、目录、表格类的结果一条就是一行，
 * 截在半路的话模型拿到的是**缺了几条**的清单——
 * 它会以为榜单就这么多，然后照着缺的那份交差。
 */
export const MAX_AGENT_TOOL_RESULT_CHARS = 3000;

/** 「你手头在做的事」最多列几件。 */
const MAX_TASK_LINES = 5;

/**
 * 审批策略的说明。
 *
 * 给模型看的措辞要**说清楚后果**：模型知道「可能被拒绝」，
 * 才会准备好「被拒绝了怎么办」的下一条路，而不是反复重试同一个调用。
 */
const POLICY_TEXT = {
  auto: 'auto（全部放行，不需要用户确认）',
  graded: 'graded（只读操作直接放行；写入与执行需要用户确认，用户可能拒绝）',
  manual: 'manual（每一步都需要用户确认，用户可能拒绝）',
};

/**
 * 证据契约：**只给 agent**。
 *
 * 普通对话没有工具，动不了任何东西，证据对它没有意义。
 *
 * 最后那半句是关键：模型知道自己报的每一项都会被核，
 * 就不太会报「其实没做」的东西——被核出来的失败比假装成功更难看。
 */
function evidenceContract() {
  return (
    '- evidence 只在你真的动过东西时写（写、改、删、生成的），没动就写 []：' +
    '每项 {"path":"<路径>","check":"exists|absent|changed|count","count":<条数>}；' +
    'path 可以是相对工作目录的路径，也可以是绝对路径；' +
    'check 的意思是：exists=它该在那儿，absent=它该不在了，changed=它这次被改动过，' +
    'count=那个目录里该有不少于 count 项。' +
    '**写出来的成果要把它的路径写进去**（check 用 exists）：宿主会自己去核，' +
    '核过了才算数。' +
    '写了的每一项都会被核对，对不上就当这件事没做完——拿不准就别写。'
  );
}

/**
 * 组装 agent 的系统提示词。
 *
 * ## 这份提示词只服务一个 agent
 *
 * **同一个 agent 在前台与后台跑**，提示词不分叉——
 * 分叉了，同一件事在两个地方就是两种做法。
 *
 * @param {object} options
 * @param {object} [options.persona] 人设 {name, style, backstory}
 * @param {string[]} [options.facts] 长期记忆
 * @param {object[]} [options.tools] 工具描述符
 * @param {object[]} [options.skills] 技能清单（渐进式披露的第一级：只有名字与说明）
 * @param {object[]} [options.openedSkills] 已经读过的说明书 [{name, body}]
 * @param {string[]} [options.plugins] 能打开界面的插件（名字）
 * @param {string} [options.workspace] 工作目录（空 = 用户主目录）
 * @param {object} [options.approval] {policy, allowAlways}
 * @param {string[]} [options.snapshot] 此刻正在发生的事
 * @param {object[]} [options.taskStates] 手头在做的事
 * @param {string[]} [options.clips] 形象有哪些 clip（id + label + 分类）
 * @param {object} [options.workingMemory] 上一轮做完的事 {summary, skills}
 * @param {string} [options.criteria] 做完的标准（开工前定下的）
 * @param {boolean} [options.canEscalate] 能不能把这件事交给后台继续做
 * @param {Date} [options.now]
 */
export function buildAgentSystemPrompt({
  persona = {},
  facts = [],
  tools = [],
  skills = [],
  openedSkills = [],
  plugins = [],
  workspace = '',
  approval = {},
  snapshot = [],
  taskStates = [],
  clips = [],
  workingMemory = null,
  criteria = '',
  canEscalate = false,
  now = new Date(),
} = {}) {
  const name = String(persona?.name || 'Miya').trim() || 'Miya';
  const style = String(persona?.style || '').trim();
  const backstory = String(persona?.backstory || '').trim();
  const list = Array.isArray(facts) ? facts.filter(Boolean) : [];
  const when = now instanceof Date ? now : new Date(now);
  const toolList = Array.isArray(tools) ? tools.filter((t) => t && t.name) : [];
  const skillList = Array.isArray(skills) ? skills.filter((s) => s && s.name) : [];
  const pluginList = Array.isArray(plugins) ? plugins.filter(Boolean).map((p) => String(p)) : [];
  const policy = String(approval?.policy || 'graded');
  const allowAlways = Array.isArray(approval?.allowAlways) ? approval.allowAlways : [];
  const workDir = String(workspace || '').trim();
  const done = String(criteria || '').trim();

  // **工具表不进提示词**：请求的 tools 字段里已经有了（名字、说明、参数 schema），
  // 再抄一遍只是让每一步多花一份 token——而且抄的那份还是**丢信息**的
  // （参数只剩类型，没有说明，还可能与 schema 漂移）。
  //
  // 顺带少了一个泄漏口：提示词里不出现工具名，
  // 「不要提任何工具名」那条规矩才好守。
  //
  // 这里只回答「有没有工具可用」。
  const toolsSection = toolList.length ? '' : '你现在没有可用的工具，只能用聊天回答。';

  // 技能：**只列名字与说明**，正文不进提示词。
  // 模型觉得某个技能可能有用时，自己调 skill.read 去读。
  //
  // **要把「读完能用哪些动作」写出来**：模型看到工具名，
  // 才知道该走这个插件，而不是自己写脚本把同一件事重做一遍。
  let skillsSection = '';
  if (skillList.length) {
    const opened = new Set((Array.isArray(openedSkills) ? openedSkills : []).map((s) => s?.name));
    const rows = skillList.map((skill) => {
      const desc = String(skill.description || '').trim();
      const actions = Array.isArray(skill.actions) ? skill.actions.filter(Boolean) : [];
      const tail = actions.length ? `（读完能用：${actions.join('、')}）` : '';
      const read = opened.has(skill.name) ? '［说明书已读］' : '';
      return `- ${skill.name}${read}${desc ? `：${desc}` : ''}${tail}`;
    });
    skillsSection = [
      '你会用的技能（每个技能是一份怎么用某个插件的说明书）：',
      ...rows,
      '要用某个技能时，先读它的说明书（用 skill.read）——读完它的动作才调得着，再动手。' +
        '没读过就不许调这个插件的工具。',
      '**技能沾边时优先用它的动作**：别用 shell、脚本或浏览器去重造它已经会做的事。',
    ].join('\n');
  }

  // **已经读过的说明书**：正文直接给出来，模型不用再读一遍。
  const openedSection = (Array.isArray(openedSkills) ? openedSkills : [])
    .filter((s) => s?.name && String(s.body || '').trim())
    .map((s) => `### ${s.name}\n${String(s.body).trim()}`)
    .join('\n\n');
  const openedBlock = openedSection
    ? ['已经读过的说明书（不用再读一遍，里面的动作现在就能调）：', openedSection].join('\n')
    : '';

  // 能打开的插件界面：用户说「打开某某插件」时，模型得知道开哪个。
  const pluginsSection = pluginList.length
    ? ['你能打开的插件界面：', ...pluginList.map((item) => `- ${item}`)].join('\n')
    : '';

  const approvalSection = [
    `审批策略：${POLICY_TEXT[policy] || POLICY_TEXT.graded}`,
    allowAlways.length ? `永久放行的工具：${allowAlways.join('、')}` : '',
    '被拒绝不是错误：换个参数或换条路再试，别死磕同一个调用。',
  ]
    .filter(Boolean)
    .join('\n');

  // 做完的标准：**开工前定，结束时核对**。
  // 没有它，模型说「做完了」就是它自己说了算。
  const criteriaSection = done
    ? ['这件事做完的标准：', ...done.split('\n').map((c) => `- ${c}`)].join('\n')
    : '';

  const rulesSection = [
    '做事的规矩：',
    '- 动手之前先用一句话说清你要做什么（「你要我删的是 D:\\a.png，对吧」），说错了用户还能拦你。' +
      '这句话是说给用户听的中间说明，不算最终答复。',
    '- 需要工具才能回答的就去调工具，不要编造工具的结果；**不需要工具就直接答，别调工具**。',
    '- 一轮里可以调多个工具，它们各自会给你结果；结果里可能有噪声，自己挑出有用的部分。',
    '- 工具报错时读懂错误，换个参数或换条路再试；同一个错连着出三次就别试了。',
    '- 拿不准用户到底想要什么，就用问用户那个工具问一句：把犹豫的地方说清楚，给几个能挑的选项。别自己猜。',
    '- 删除、发送、支付这类撤不回来的操作，先问清楚是哪一个再动手；目标说不准就用问用户那个工具问一句，别替用户选。',
    '- 做完了要说清**做了什么**与**依据是什么**（哪个文件、哪条命令），别只说「好了」。',
    '- 已经有工具能拿到的数据就用那个工具，别再自己写脚本把同一份数据重抓一遍' +
      '（自己抓的既慢又容易错；工具的用法不清楚就先读它的说明书）。',
    '- 技能清单里有沾边的技能时，用它的动作：' +
      '**别用 shell、脚本或自己去抓网页重造它已经会做的事**——' +
      '那种做法慢、容易错，还白烧步数。',
    '- 工具报错时：换个参数或换个来源再试；实在拿不到就如实说，' +
      '**别自己再写一套抓取脚本**——那是白烧步数，还容易出错。',
    '- 要交出去的东西（写文件、出清单、给结论）**先落下来再补细节**：' +
      '手上已经有材料了就先把它整理成交付物，别攒到最后一步才动手——步数用完时，没交出去的东西等于没做。',
    '- 要写的内容很长，一次写不下（工具会说「参数被截断」）：' +
      '分几次写——先写第一段，再用同一个工具追加剩下的，别一次硬塞。',
    '- 临时脚本、原始数据这类中间产物，写到上面说的临时目录里，别留在工作目录。',
    '- 写文件被拒绝或没等到确认时，**把内容原样写进你最后那句话里**——' +
      '成果不能因为写不进去就丢掉。',
  ].join('\n');

  // 交出去继续做：**带着这段对话继续**，不是重写一遍。
  // （工具本身怎么用，写在那个工具的说明里，这里不重复。）
  const escalateSection = canEscalate
    ? '这件事要跑很久、用户等不了的时候，调用「把这件事交出去继续做」那个工具（目标与做完的标准写清楚）。' +
      '别只说「我去查一下」就什么也不做——要么动手，要么交出去。'
    : '';

  const answerRulesSection = [
    '回答规则：',
    `- 这是 ${name} 回给用户的一句话：中文口语，1~3 句，不超过 80 字（要报清单或进展时最多 300 字）。`,
    '- 只说结果和要点（「找到了，F 盘里有 3 个视频」），不要复述过程。',
    '- 不要提任何工具名、函数名、插件名，也不要说「后台任务」「派单」「派发」这类词。',
    '- 拿不准就照实说，别编。',
    '- 工具查回来的事实（歌名、歌手、文件名……）只能原样复述，不知道的细节（歌手、专辑、发行年份……）一律不提，绝不“补齐”或“推断”。',
    '- 历史消息开头的「[…前]」是时间标记不是正文，别照抄进回复；时间说法以「现在是…」那一行为准。',
  ].join('\n');

  // 上一轮做完的事：**只带结论**，不带原始输出。
  //
  // 带它是为了两件事：模型别把做过的事再做一遍，
  // 以及别再读一遍已经读过的说明书（那要白花一轮）。
  const workingMemorySection = workingMemorySectionText(workingMemory);

  // 骨架在提示词模板里（可在调试台改），这里只负责把动态的部分填进去。
  return renderPrompt('agent.system', {
    name,
    styleBlock: style ? `你的性格：${style}` : '',
    backstoryBlock: backstory ? `关于你：${backstory}` : '',
    modeIntro:
      '这次你可以动手做事：你有一批工具，需要的话就去用它们查、改、执行，而不是凭想象编造结果。没把握的宁可不答。',
    workDir: [
      `工作目录：${workDir || '（用户主目录）'}`,
      '相对路径都相对这个目录；上面没写具体路径时就是用户主目录。',
      '需要的话可以用绝对路径访问本机任何位置，比如别的盘符上的素材目录。',
      `临时产物（脚本、原始数据、命令的完整输出）写在 ${scratchDir()}——` +
        '那是给你放的中间产物的地方，别丢在工作目录里。',
    ].join('\n'),
    env: environmentFacts(),
    tools: toolsSection,
    skills: [skillsSection, openedBlock].filter(Boolean).join('\n\n'),
    plugins: pluginsSection,
    approval: approvalSection,
    criteria: criteriaSection,
    rules: rulesSection,
    escalate: escalateSection,
    answerRules: answerRulesSection,
    meta: [...metaContractLines(), evidenceContract()].join('\n'),
    facts: list.length ? `你记住的事：\n${list.map((f) => `- ${f}`).join('\n')}` : '',
    workingMemory: workingMemorySection,
    now: nowLine(when),
    snapshot: snapshotSection(snapshot),
    clips: buildClipSection(clips),
    taskStates: taskStatesSection(taskStates),
  });
}

/**
 * 「上一轮做完的事」那一段。
 *
 * **只带结论**：原始输出动辄几万字，进提示词就是烧钱，
 * 而模型下一轮真正需要的只有「做完了什么」这一句。
 *
 * **已读过的说明书**：下一轮不用再读一遍——那要白花一轮往返。
 */
function workingMemorySectionText(memory) {
  const summary = String(memory?.summary || '').trim();
  const skills = (Array.isArray(memory?.skills) ? memory.skills : []).filter(Boolean);
  if (!summary && !skills.length) return '';
  const lines = [];
  if (summary) lines.push(`上一轮做完的事：${summary}`);
  if (skills.length) {
    lines.push(
      `已经读过说明书的技能：${skills.join('、')}——这些插件的动作你会用了，别再读一遍说明书。`
    );
  }
  return lines.join('\n');
}

/**
 * 「你手头在做的事」那一段。
 *
 * **只列没做完的**：做完的事写进历史里了，模型自己看得见。
 *
 * **里面不许出现工具名**：进了提示词，模型就会照着说给用户听——
 * 所以那一步写的是人话标签（`lastStepLabel`）。
 */
function taskStatesSection(states) {
  const list = (Array.isArray(states) ? states.filter(Boolean) : []).filter((t) =>
    [TASK_STATUS.RUNNING, TASK_STATUS.QUEUED, TASK_STATUS.WAITING_APPROVAL, TASK_STATUS.WAITING_ANSWER].includes(t.status),
  );
  const head = '你手头在做的事：';
  if (!list.length) return `${head}\n- 现在没有别的事在忙。`;
  const shown = list.slice(0, MAX_TASK_LINES).map((t) => {
    const status = TASK_STATUS_TEXT[t.status] || '';
    const bits = [String(t.taskId || ''), status];
    if (t.lastStepLabel) bits.push(`刚做完 ${t.lastStepLabel}`);
    return `- ${t.title}（${bits.filter(Boolean).join('，')}）`;
  });
  const rest = list.length - shown.length;
  if (rest > 0) shown.push(`- 还有 ${rest} 件在排队`);
  return [head, ...shown].join('\n');
}

/**
 * 把模型输出里那段 `<<META>>` 的 JSON 切掉。
 *
 * **只对「回到上下文里」的那份正文用**：模型的中间轮前言（"好的，我来查一下"）
 * 后面很可能也带一段 META——那是它给最终答案准备的情绪与记忆，
 * 这一轮并不打算交卷。那段 JSON 进了历史，模型会看见自己上一轮吐过 META，
 * 于是以为「这一轮已经结束」，或者干脆复读一遍。
 *
 * 最终答复不走这里：它由 parseReply 处理，META 要留着。
 */
export function stripMeta(text) {
  const s = String(text ?? '');
  const at = s.indexOf(META_MARKER);
  return at < 0 ? s : s.slice(0, at).trim();
}

/**
 * 截到上限，**留头也留尾**。
 *
 * ## 为什么不能只留头
 *
 * 文件末尾往往正是要紧的地方：报错信息、结果的最后一行、
 * 「一共多少行」那种交代。只留头的话，模型看到的是半句话，
 * 会做出错误判断（比如以为文件读完了）。
 *
 * **截断必须留痕**：中间省了多少字要写出来，
 * 不然模型以为那就是全部。
 *
 * **按行切**：工具结果常常是一份清单（榜单、目录、表格），
 * 一行就是一条记录。从中间切一刀会把那条记录拦腰截断——
 * 半条链接、半句话，模型看了也不知道那是啥。
 * 切在行尾，那条记录要么完整地在，要么干脆不在。
 *
 * 没有换行的（一条长文本）就按字数切，跟原来一样。
 */
function truncateKeepEnds(text, max) {
  const s = String(text ?? '');
  const limit = Math.max(1, Number(max) || 0);
  if (s.length <= limit) return s;
  // 给标记留出位置（标记本身也要算进上限）。
  const room = Math.max(0, limit - 24);
  const head = Math.ceil(room * 0.6);
  const tail = room - head;
  const headText = cutAtLineEnd(s, head);
  const tailText = cutAtLineStart(s, tail);
  const omitted = s.length - headText.length - tailText.length;
  const marker = `\n…（中间省略了 ${omitted} 字）…\n`;
  return `${headText}${marker}${tailText}`;
}

/** 头：切在这一段里的最后一个换行处（没有换行就按字数切）。 */
function cutAtLineEnd(s, budget) {
  const slice = s.slice(0, Math.max(1, budget));
  const at = slice.lastIndexOf('\n');
  return at >= 0 ? slice.slice(0, at + 1) : slice;
}

/** 尾：从这一段里的第一个换行处往后取（没有换行就按字数切）。 */
function cutAtLineStart(s, budget) {
  const from = Math.max(0, s.length - Math.max(1, budget));
  const slice = s.slice(from);
  const at = slice.indexOf('\n');
  return at >= 0 ? slice.slice(at + 1) : slice;
}

/**
 * 工具结果进上下文前的截断。
 *
 * **留头也留尾**：模型要看见结果的两头（开头与结论），
 * 中间省掉多少要写清楚。
 */
export function truncateToolResult(text) {
  const s = String(text ?? '');
  if (s.length <= MAX_AGENT_TOOL_RESULT_CHARS) return s;
  return truncateKeepEnds(s, MAX_AGENT_TOOL_RESULT_CHARS);
}

/**
 * 压缩上下文。
 *
 * 规则（按顺序）：
 * 1. 轮数超上限 → 丢最老的轮；
 * 2. 字数还超 → **抹老轮的结果**（留着「做过什么」的痕迹，扔掉结果本身）；
 * 3. 还超 → 继续丢轮（至少留一轮：最后一轮通常正是推进中的那轮）；
 * 4. 还是超 → 把剩下的工具结果再截短（单轮就特别大时才轮得到这一步）。
 *
 * ## 为什么是「抹结果」而不是「丢整轮」
 *
 * 丢整轮的话，模型连「自己已经查过什么」都看不见了，
 * 于是把同样的活儿再做一遍。抹结果只扔掉内容，
 * 「调了哪个工具、传了什么参数」还在——那正是模型需要的部分。
 *
 * ## 抹结果只在「有压力」时才做
 *
 * 平常不动它：结果还在，模型自己看得见。
 * 真正把旧结果收起来的是**摘要**（见 loop.js 的 summarizeOldRounds）——
 * 那一份连结论都保住了，比抹掉强得多。
 *
 * ## `reserve` 是系统提示词与工具定义占掉的字数
 *
 * 对话本身没超，整个请求却超了——那更糟：
 * 超了就是 400，任务当场就死。所以预算要按**整个请求**算。
 *
 * @returns {{messages: object[], dropped: number}} dropped 是丢掉的轮数
 */
export function compactAgentMessages(
  messages,
  {
    maxSteps = MAX_AGENT_CONTEXT_STEPS,
    maxChars = MAX_AGENT_CONTEXT_CHARS,
    reserve = 0,
  } = {}
) {
  let list = Array.isArray(messages) ? messages.slice() : [];
  let dropped = 0;
  const budget = Math.max(1000, maxChars - Math.max(0, Number(reserve) || 0));

  // 1) 轮数超上限 → 丢最老的轮。
  while (countRounds(list) > maxSteps) {
    const next = dropOldestRound(list);
    if (next.length === list.length) break;
    list = next;
    dropped += 1;
  }
  // 2) 字数还超 → 先抹老轮的结果（留着做过什么的痕迹），再丢轮。
  if (charsOf(list) > budget) {
    list = eraseOldResults(list, KEEP_RESULT_ROUNDS);
  }
  while (charsOf(list) > budget && countRounds(list) > 1) {
    const next = dropOldestRound(list);
    if (next.length === list.length) break;
    list = next;
    dropped += 1;
  }
  // 3) 还是超 → 把剩下的工具结果再截短（单轮就特别大时才轮得到这一步）。
  if (charsOf(list) > budget) {
    list = list.map((m) =>
      m.role === 'tool' ? { ...m, content: truncateText(m.content, 400) } : m
    );
  }
  return { messages: list, dropped };
}

/**
 * 把老轮的工具结果抹成一句话。
 *
 * **留着 assistant 那条**（它记着调了哪个工具、传了什么参数），
 * 只把 tool 消息的正文换成一句「这一步的结果已省略」。
 * 结构仍然合法（每个 tool_calls 都有对应的 tool 消息），
 * 模型也还记得自己做过什么。
 */
function eraseOldResults(messages, keepRounds) {
  const ranges = roundRanges(messages);
  const eraseBefore = ranges.length - Math.max(0, Number(keepRounds) || 0);
  if (eraseBefore <= 0) return messages;
  // tool_call_id → 工具名：抹的时候要写清是哪个工具的结果没了。
  const names = toolNamesByCallId(messages);
  const out = messages.slice();
  for (let i = 0; i < eraseBefore; i += 1) {
    const { start, end } = ranges[i];
    for (let j = start + 1; j < end; j += 1) {
      if (out[j]?.role !== 'tool') continue;
      const name = names.get(String(out[j].tool_call_id || '')) || '工具';
      out[j] = { ...out[j], content: `（${name} 的结果已省略，别重复做这一步）` };
    }
  }
  return out;
}

/**
 * 每一轮的范围：{start, end}。
 *
 * 一轮 = assistant(带 tool_calls) + 后面连续的若干条 tool 消息。
 * `end` 是开区间（end 指向下一条不是 tool 的消息）。
 */
export function roundRanges(messages) {
  const list = Array.isArray(messages) ? messages : [];
  const ranges = [];
  for (let i = 0; i < list.length; i += 1) {
    const m = list[i];
    if (m?.role !== 'assistant' || !Array.isArray(m.tool_calls) || !m.tool_calls.length) continue;
    let end = i + 1;
    while (end < list.length && list[end]?.role === 'tool') end += 1;
    ranges.push({ start: i, end });
    i = end - 1;
  }
  return ranges;
}

/** tool_call_id → 工具名。 */
function toolNamesByCallId(messages) {
  const map = new Map();
  for (const m of Array.isArray(messages) ? messages : []) {
    if (m?.role !== 'assistant' || !Array.isArray(m.tool_calls)) continue;
    for (const c of m.tool_calls) {
      const id = String(c?.id || '');
      if (id) map.set(id, String(c?.function?.name || '工具'));
    }
  }
  return map;
}

/**
 * 压缩之后要在系统提示词里补的一句说明。
 *
 * 没有它，模型会以为自己没做过那些事，于是把同样的活儿再做一遍。
 *
 * @param {number} dropped 丢掉的轮数
 * @param {number} summarized 总结成笔记的段数（笔记里是有结论的）
 */
export function compactionNote(dropped, summarized = 0) {
  const n = Number(dropped) || 0;
  const s = Number(summarized) || 0;
  if (n <= 0 && s <= 0) return '';
  const parts = [];
  if (s > 0) parts.push(`前面 ${s} 段已经总结成笔记`);
  if (n > 0) parts.push(`另有 ${n} 轮工具调用已从上下文里省略，它们的结果你看不到`);
  return `（${parts.join('；')}；别重复做已经做过的事）`;
}

/** 一轮 = assistant(带 tool_calls) + 后面连续的若干条 tool 消息。 */
function countRounds(messages) {
  return roundRanges(messages).length;
}

/** 丢掉最老的一轮（assistant 与它的 tool 结果必须一起丢）。 */
function dropOldestRound(messages) {
  const at = messages.findIndex(
    (m) => m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0
  );
  if (at < 0) return messages;
  let end = at + 1;
  while (end < messages.length && messages[end].role === 'tool') end += 1;
  return [...messages.slice(0, at), ...messages.slice(end)];
}

/** 上下文的字数：正文 + 工具参数。 */
function charsOf(messages) {
  let n = 0;
  for (const m of messages) {
    n += String(m?.content || '').length;
    for (const c of m?.tool_calls || []) {
      n += String(c?.function?.arguments || '').length;
    }
  }
  return n;
}

/** 截到上限（不带留痕——这里已经知道发生过截断了）。 */
function truncateText(text, max) {
  const s = String(text ?? '');
  return s.length > max ? s.slice(0, max) : s;
}
