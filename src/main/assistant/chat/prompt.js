import {
  EMOTIONS,
  MAX_NEW_MEMORIES,
  MEMORY_KINDS,
  PET_HISTORY_MESSAGES,
  PET_MAX_FACTS,
  PROMPT_HISTORY_MESSAGES,
  CHAT_KIND_FOR_LAYER,
  LAYER,
  chatKindOf,
} from '../../../shared/assistant.js';
import { normalizeMemory } from './memory.js';
import { snapshotSection } from '../snapshot.js';
import { dayPeriod, weekdayText } from '../clock.js';
import { buildClipSection } from '../../../shared/video.js';
import { renderPrompt } from '../prompts.js';
import { parseQuizMeta } from '../../../shared/growth.js';

/**
 * 人设、系统提示词与回复解析。
 *
 * **一次模型调用要同时拿三样东西**：回复正文、这一轮的情绪、值得记住的事。
 *
 * 但回复正文必须**先流出来**（气泡要逐字显示），所以约定成：
 *
 * ```
 * <回复正文，最多 3 句，中文口语>
 *
 * <<META>>{"emotion":"happy","mood":5,"action":"laugh","memories":[{"text":"用户喜欢喝美式","kind":"preference"}]}
 * ```
 *
 * 正文在前、元数据在后。若让模型只回一个 JSON 对象，
 * 气泡在整段 JSON 生成完之前都是空的——流式就没了。
 */

/**
 * 历史消息开头的「[N 分钟前]」是界面显示用的相对时间，
 * 不是消息正文——模型会照抄着吐出来，解析与显示处都要认。
 */
const LEADING_TIME_PREFIX = /^\s*\[(?:刚刚|\d+\s*(?:分钟|小时|天)前)\]\s*/;

/** 去掉回复开头被模型抄进来的时间标记。 */
export function stripLeadingTimePrefix(text) {
  return String(text ?? '').replace(LEADING_TIME_PREFIX, '');
}

/**
 * 提示词里的「现在是…」那一行。
 *
 * 时段词与星期要直接写出来：模型只看 "15:42" 时分不清白天黑夜，
 * 很容易跟着历史里的黑夜情节走。
 */
export function nowLine(when) {
  const d = when instanceof Date ? when : new Date(when);
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `现在是 ${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日（星期${weekdayText(d)}）${dayPeriod(d)} ${hh}:${mi}。`;
}

/** 正文与元数据之间的标记符。 */
export const META_MARKER = '<<META>>';

/** 心情增量的上下限。 */
const MAX_MOOD = 10;

/**
 * 输出契约的说明。
 *
 * **普通对话与 agent 共用一份**：两边说不一样的话，
 * 就会出现「普通对话读得出情绪、agent 读不出」这种鬼故事。
 *
 * ## 为什么压得这么紧
 *
 * 这段每一轮都要发（Miya 自己起头那两轮一天要跑几十上百次），
 * 所以它有多长，就是每天多花多少 token。
 * 规矩一条都不能少（少了模型就会记错情绪、记错类型），
 * 但**说明可以更短**：能并成一句的并成一句。
 */
export function metaContractLines() {
  return [
    `- 回答写完后另起一行输出 ${META_MARKER}，紧跟一个 JSON 对象（不要代码块围栏）：` +
      `{"emotion":"<情绪>","mood":<整数>,"action":"<动作编号，可选>","memories":[{"text":"<一句话事实>","kind":"<类型>"}],"evidence":[]}`,
    `- emotion 只能是 ${EMOTIONS.join(' / ')}；mood 是 -${MAX_MOOD}~${MAX_MOOD} 的整数（正=更开心，负=更闷）；` +
      'action 是「你能做出的动作」那张表里的编号，表上没有的 id 等于没做，不想做就省略。',
    `- memories 只记「重要、而且长期有效」的事，最多 ${MAX_NEW_MEMORIES} 条，没有就写 []；` +
      `kind 只能是 ${MEMORY_KINDS.join(' / ')}` +
      '（explicit=用户让你记住的，preference=偏好习惯，fact=稳定事实，plan=长期约定）；' +
      '用户说「记住…」「别忘了…」必须记一条 explicit；今天、刚才这类临时的事不要记。',
  ];
}

/**
 * 组装系统提示词：人设 + 记忆 + 输出契约。
 *
 * 骨架在提示词模板里（可在调试台改），这里只负责把动态的部分填进去。
 */
export function buildSystemPrompt({ persona = {}, facts = [], now = new Date(), snapshot = [], clips = [] } = {}) {
  const name = String(persona.name || 'Miya').trim() || 'Miya';
  const style = String(persona.style || '').trim();
  const backstory = String(persona.backstory || '').trim();
  const list = Array.isArray(facts) ? facts.filter(Boolean) : [];
  const when = now instanceof Date ? now : new Date(now);

  return renderPrompt('chat.system', {
    name,
    styleBlock: style ? `你的性格：${style}` : '',
    backstoryBlock: backstory ? `关于你：${backstory}` : '',
    meta: metaContractLines().join('\n'),
    facts: list.length ? `你记住的事：\n${list.map((f) => `- ${f}`).join('\n')}` : '',
    now: nowLine(when),
    snapshot: snapshotSection(snapshot),
    clips: buildClipSection(clips),
  });
}

/**
 * Miya 自己起头时的输出契约：**压成一行**。
 *
 * 与普通对话那份不是同一套字段：Miya 自己起头时不记新记忆
 * （它没听到什么新事实，记下来的多半是废话），只报情绪、心情与可选动作。
 */
function petMetaContract() {
  return (
    `- 说完另起一行输出 ${META_MARKER} 紧跟一个 JSON（不要围栏）：` +
    `{"emotion":"<情绪>","mood":<-${MAX_MOOD}~${MAX_MOOD} 的整数>,"action":"<动作编号，可选>"}；` +
    `emotion 只能是 ${EMOTIONS.join('/')}。` +
    // 出题也是写进这个 JSON：多一次模型调用不值，用户也不该看见题目文字。
    `想考用户一题时，多写一个 "quiz":{"question":"题目","options":["选项一","选项二"],"answer":"选项一"}；不想出题就别写。`
  );
}

/**
 * 组装 Miya 自己起头时的系统提示词（搭话 / 自发反应）。
 *
 * **它比普通对话短得多**，因为这两轮一天要跑几十上百次：
 * - 输出契约压成一行；
 * - 长期记忆只带最近几条；
 * - 动作表由调用方裁好（整套动作表一千多 token，它这一轮顶多做一件事）。
 */
export function buildPetSystemPrompt({
  trigger = 'proactive',
  persona = {},
  facts = [],
  now = new Date(),
  snapshot = [],
  clips = [],
} = {}) {
  const name = String(persona.name || 'Miya').trim() || 'Miya';
  const style = String(persona.style || '').trim();
  const backstory = String(persona.backstory || '').trim();
  const list = (Array.isArray(facts) ? facts.filter(Boolean) : []).slice(-PET_MAX_FACTS);
  const when = now instanceof Date ? now : new Date(now);

  return renderPrompt(trigger === 'ambient' ? 'chat.ambient.system' : 'chat.proactive.system', {
    name,
    styleBlock: style ? `你的性格：${style}` : '',
    backstoryBlock: backstory ? `关于你：${backstory}` : '',
    meta: petMetaContract(),
    facts: list.length ? `你记住的事：\n${list.map((f) => `- ${f}`).join('\n')}` : '',
    now: nowLine(when),
    snapshot: snapshotSection(snapshot),
    clips: buildClipSection(clips),
  });
}

/** 早于这个时刻的时间戳是坏数据（多半是 0 或 1），算不出相对时间。 */
const MIN_PLAUSIBLE_AT = Date.UTC(2001, 0, 1);

/**
 * 相对时间（「刚刚」「12 分钟前」）。
 *
 * **历史必须带时间**：不带的话，模型分不清「刚才」和「三天前」，
 * 只能把整段历史当成此刻正在发生的事。
 */
function relativeTime(at, now = Date.now()) {
  const t = Number(at);
  if (!Number.isFinite(t) || t < MIN_PLAUSIBLE_AT) return '';
  const diff = now - t;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${Math.floor(diff / 86_400_000)} 天前`;
}

/**
 * 从历史里挑出**这一层**该看见的对话。
 *
 * 「哪一处」是新的维度：前台看得见自己派过什么（dispatch），
 * 后台看不见（规格 §6）。
 *
 * **只取最近若干条**：磁盘上留的条数按分类分路（见 memory.js），
 * 提示词里只带 12 条——「记多少」与「发多少」是两回事。
 *
 * **每条都带相对时间**：模型得看得出这条是刚才说的还是三小时前说的。
 */
export function buildHistoryMessages({
  history = [],
  layer = LAYER.INTERACTION,
  now = Date.now(),
  limit = PROMPT_HISTORY_MESSAGES,
} = {}) {
  const kinds = CHAT_KIND_FOR_LAYER[layer] || CHAT_KIND_FOR_LAYER[LAYER.INTERACTION];
  const list = Array.isArray(history) ? history : [];
  return list
    .filter((item) => item && item.text && kinds.includes(chatKindOf(item)))
    .slice(-Math.max(1, Number(limit) || PROMPT_HISTORY_MESSAGES))
    .map((item) => {
      const when = relativeTime(item.at, now);
      return {
        role: item.role === 'user' ? 'user' : 'assistant',
        content: when ? `[${when}] ${item.text}` : item.text,
      };
    });
}

/**
 * 「应答」——回应一件根本没人问的事。
 *
 * Miya 自己起头的时候偶尔会回成「嗯？我在呢，怎么啦？」：
 * 它在应答一件不存在的事，用户只会莫名其妙。
 * 提示词里已经禁了，但模型偶尔还会犯，所以这里再兜一层。
 *
 * **只动开头**：招呼（「嗯？」）与应答口吻（「我在呢，」）剥掉，
 * 句子其余部分一个字不改——
 * 把「怎么了，你看起来不太开心」削成「你看起来不太开心」是帮倒忙。
 */

/** 前面挂着的没内容招呼：「嗯？」「诶？」。 */
const GREETING_PREFIX = /^\s*(?:嗯+|诶+|哎+|唔+)\s*[？?]\s*/;

/** 「我在呢，」这种应答口吻的开头。 */
const ANSWER_HEAD = /^\s*(?:我)?(?:在呢|在的|在哦)\s*[，,、]\s*/;

/**
 * 只会出现在应答里的那几句反问。
 *
 * **只收「假定用户问过什么」的说法**：
 * 「怎么啦」「怎么了」「有事吗」都是在回应一个根本没发生的问题。
 * 「需要我做什么吗」「有什么需要帮忙的吗」不算——那是 Miya 自己能提的。
 */
const ASK = '(?:有什么事|有事|怎么啦|怎么了)(?:吗)?';

/** 整句就是应答的样子。 */
const ANSWER_ONLY = [
  // 「怎么了？有什么事吗？」
  new RegExp(`^\\s*${ASK}(?:\\s*[？?。！!]?\\s*${ASK})*\\s*[？?。！!]*\\s*$`),
  // 「我在呢」——没内容的招呼
  /^\s*(?:我)?(?:在呢|在的|在哦)[？?。！!]*\s*$/,
];

/**
 * 处理「应答」式的话。
 *
 * - 整句都是应答 → `dropped`：这一轮当它没说话。
 * - 前面挂着招呼或应答口吻 → 剥掉，后面的内容留下。
 * - 没认出 → 原样返回。
 *
 * @param {string} text Miya 说的话
 * @returns {{text: string, dropped: boolean}}
 */
export function stripAnswerLike(text) {
  const s = String(text ?? '').trim();
  if (!s) return { text: '', dropped: false };

  const rest = s.replace(GREETING_PREFIX, '').replace(ANSWER_HEAD, '').trim();
  if (ANSWER_ONLY.some((re) => re.test(rest))) return { text: '', dropped: true };
  if (rest !== s) {
    if (!rest) return { text: '', dropped: true };
    return { text: rest, dropped: false };
  }
  return { text: s, dropped: false };
}

/**
 * Miya 自己起头时替用户发的那句话。
 *
 * **只是两个标记**：规矩全在系统提示词里（`chat.proactive.system` /
 * `chat.ambient.system`），所以它们不值得占一个可编辑的模板位。
 *
 * **标记要写成一句交代**：光写「（搭话）」，模型会当成用户说了句什么，
 * 然后回一句「嗯？我在呢，怎么啦？」——它在应答一件根本没人问的事。
 * 写清楚「这是你自己开口的时刻」，它才知道该**开口**而不是**应答**。
 */
const PET_TRIGGER_MARK = {
  proactive: '（现在没人跟你说话，也没有什么要你回答的。这是你主动搭话的时刻：说一件此刻值得提的事。）',
  ambient: '（你刚看了看四周。现在没人跟你说话，也没有要你回答的。想到什么就说什么，没想好就什么都别说。）',
};

/**
 * 组装要发给接口的消息数组：历史 + 当前这一句。
 *
 * 历史里**不带**当前这句（调用方拿的是还没追加这句话的历史），
 * 否则模型会看到同一句话出现两次。
 *
 * `historyLimit`：带几条历史。Miya 自己起头时传小的——
 * 那两轮跑得勤，历史是最大的开销。
 */
export function buildChatMessages({
  history = [],
  userText = '',
  trigger = 'user',
  layer = LAYER.INTERACTION,
  now = Date.now(),
  historyLimit = PROMPT_HISTORY_MESSAGES,
} = {}) {
  const messages = buildHistoryMessages({ history, layer, now, limit: historyLimit });
  messages.push({
    role: 'user',
    content: PET_TRIGGER_MARK[trigger] ?? String(userText ?? ''),
  });
  return messages;
}

/**
 * 解析模型的回复。
 *
 * 四种形态都要认：
 * 1. 正文 + `<<META>>` + JSON（标准形态）；
 * 2. 整个回复就是一个 JSON 对象（模型没听话）；
 * 3. ```json 围栏包着的 JSON；
 * 4. 其它 → 整段当正文，情绪 neutral、无记忆。
 *
 * **元数据坏了绝不能丢掉正文**——丢情绪比丢回复好得多。
 */
export function parseReply(raw) {
  const text = stripLeadingTimePrefix(String(raw ?? ''));
  const markerAt = text.indexOf(META_MARKER);
  if (markerAt >= 0) {
    const body = text.slice(0, markerAt).trim();
    return { text: body, ...readMeta(tryParseJson(text.slice(markerAt + META_MARKER.length))) };
  }

  const trimmed = text.trim();
  // 围栏要先剥：模型有时会回 ```json … ```。
  const unfenced = stripFence(trimmed);
  if (unfenced.startsWith('{')) {
    const parsed = tryParseJson(unfenced);
    const reply = firstString(parsed, ['reply', 'text', 'content', 'message']);
    if (reply !== null) return { text: reply, ...readMeta(parsed) };
  }
  return { text: trimmed, emotion: 'neutral', mood: 0, memories: [], action: '', quiz: null, evidence: [] };
}

/** 去掉 ```json … ``` 的围栏。 */
function stripFence(text) {
  const match = String(text || '').match(/^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/);
  return match ? match[1] : text;
}

/** 解析 JSON；失败返回 null（不抛——元数据坏了不该毁掉整条回复）。 */
function tryParseJson(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** 从若干个字段名里取第一个非空字符串。 */
function firstString(obj, keys) {
  if (!obj || typeof obj !== 'object') return null;
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

/** 从元数据里读情绪、心情、动作点播与记忆（全部容错）。 */
function readMeta(meta) {
  const emotion = EMOTIONS.includes(meta?.emotion) ? meta.emotion : 'neutral';
  const rawMood = Number(meta?.mood);
  const mood = Number.isFinite(rawMood)
    ? Math.max(-MAX_MOOD, Math.min(MAX_MOOD, Math.round(rawMood)))
    : 0;
  const rawAction = typeof meta?.action === 'string' ? meta.action.trim() : '';
  // action 只认短编号：表里的 id 都是 [A-Za-z0-9_-] 之类的，超长基本是模型乱写。
  const action = rawAction.slice(0, 64);
  const rawMemories = Array.isArray(meta?.memories) ? meta.memories : [];
  const memories = [];
  for (const item of rawMemories) {
    const entry = normalizeMemory(item);
    if (entry) memories.push(entry);
    if (memories.length >= MAX_NEW_MEMORIES) break;
  }
  return { emotion, mood, action, memories, quiz: parseQuizMeta(meta?.quiz), evidence: readEvidenceMeta(meta?.evidence) };
}

/**
 * 证据清单：模型说它动过哪些东西，宿主照着去核。
 *
 * **只认数组**：别的形状（对象、字符串）一律当成没有。
 * 清单的规整与核验在 agent/evidence.js 里做。
 */
function readEvidenceMeta(raw) {
  return Array.isArray(raw) ? raw : [];
}

/**
 * 流式正文与元数据的分离器。
 *
 * 标记符可能跨 chunk 边界（`<<MET` + `A>>`），所以**按住可能成为标记符的那截尾巴**：
 * 已收到的文本若是「`<<META>>` 的一个前缀」，就先别显示，等看清了再说。
 *
 * 按住的只有真正可能是标记符的那几个字——
 * 固定按住 N 个字会让短回复一直憋着不出来。
 *
 * 开头若是「[N 分钟前]」这种时间标记，也**整体按住再丢掉**：
 * 模型会照抄历史里的格式，那段不是正文。
 *
 * 这段逻辑放在后端里，气泡只管「收到什么显示什么」。
 */
export function createStreamSplitter() {
  let raw = '';
  let shown = 0;
  // 开头的时间标记处理了没：没处理的话，先别把第一段正文吐出去。
  let leadingDecided = false;

  /** 尾巴有多长是「标记符的一部分」。 */
  function partialMarkerLength(text) {
    const max = Math.min(text.length, META_MARKER.length - 1);
    for (let len = max; len > 0; len -= 1) {
      if (META_MARKER.startsWith(text.slice(-len))) return len;
    }
    return 0;
  }

  /**
   * 开头的时间标记看清楚了吗。
   *
   * @returns {number} 要丢掉的字符数；-1 = 还看不出来（先别显示）；0 = 没有标记
   */
  function leadingPrefixDecision(final) {
    if (leadingDecided) return 0;
    const match = raw.match(LEADING_TIME_PREFIX);
    if (match) {
      leadingDecided = true;
      return match[0].length;
    }
    const rest = raw.trimStart();
    if (!rest.startsWith('[')) {
      leadingDecided = true;
      return 0;
    }
    if (final) {
      leadingDecided = true;
      return 0;
    }
    if (rest.length <= 24 && !rest.includes(']')) return -1;
    leadingDecided = true;
    return 0;
  }

  /** 收到一段增量，返回**可以显示**的部分（可能为空）。 */
  function flush(final = false) {
    const decision = leadingPrefixDecision(final);
    if (decision === -1) return '';
    if (decision > 0) shown += decision;
    const markerAt = raw.indexOf(META_MARKER);
    let end;
    if (markerAt >= 0) {
      end = markerAt;
    } else {
      const partial = partialMarkerLength(raw);
      end = partial > 0 && !final ? raw.length - partial : raw.length;
    }
    if (end <= shown) return '';
    const out = raw.slice(shown, end);
    shown = end;
    return out;
  }

  return {
    push(delta) {
      raw += String(delta ?? '');
      return flush(false);
    },
    finish() {
      return flush(true);
    },
    get text() {
      return raw;
    },
    /** 已经显示出去的部分。 */
    get shown() {
      return raw.slice(0, shown);
    },
  };
}
