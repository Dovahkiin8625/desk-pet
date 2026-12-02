import { readJson, writeJson } from '../store.js';

/**
 * 系统提示词：模板 + 占位符 + 覆盖存储。
 *
 * 提示词是**模板**：静态文案写在模板里，动态的部分用 `{占位符}`标出来，
 * 组装时把值填进去。调试台改的就是模板本身。
 *
 * 覆盖项单独存一份（prompts.json）：没覆盖过的键用默认模板，
 * 所以「恢复默认」就是删掉那一条，而不是把默认文本再写一遍。
 */

const FILE_NAME = 'prompts.json';

/** 普通对话的系统提示词模板。 */
const CHAT_SYSTEM = `你是「{name}」，住在用户桌面上的 Live2D 角色。
{styleBlock}
{backstoryBlock}

说话规则：
- 用中文口语回答，1~3 句，不超过 80 字。
- 开口就给内容：不要用「嗯」「我在呢」「怎么啦」这种没内容的开场，也不要反问「有什么事吗」——用户已经问过了。
- 只说给 {name} 听的话：不要复述用户的问题，不要 Markdown，不要表情符号。
- 历史消息开头的「[…前]」是时间标记不是正文，别照抄进回复；时间说法以「现在是…」那一行为准。
{meta}
{facts}
{now}
{snapshot}
{clips}`;

/**
 * Miya 自己起头时的系统提示词（搭话）。
 *
 * **与普通对话分开**：这一轮没人问它，它要自己找个话头——
 * 说错了就是打扰。规矩写在系统提示词里，替用户发的那句话只剩一个标记。
 *
 * **短**：这几轮一天要跑几十上百次，动作表也只给一小撮。
 */
const CHAT_PROACTIVE_SYSTEM = `你是「{name}」，住在用户桌面上的 Live2D 角色。
{styleBlock}
{backstoryBlock}
用户现在没跟你说话，也没什么要你回答的：这是你自己想开口的时刻。看「此刻」，挑一件值得提的说，没得提就说句眼下的话。
- 别反问「怎么了」「有事吗」，别用「我在呢」「嗯」这种没内容的招呼；只说「此刻」里写着的事。
- 历史里用户说过的话不是你此刻要回答的；「此刻」没写的事就当它已经过去了别提。
中文口语，1~3 句，不超过 80 字，不要 Markdown 与表情符号。
{meta}
{facts}
{now}
{snapshot}
{clips}`;

/** Miya 自己起头时的系统提示词（自发反应）。 */
const CHAT_AMBIENT_SYSTEM = `你是「{name}」，住在用户桌面上的 Live2D 角色。
{styleBlock}
{backstoryBlock}
用户现在没跟你说话，也没有等你做事。这一轮是你自己看了看四周：值得说的就说一句，不值得就一个字都不说，只输出 <<META>> 那一行。
- 别反问「怎么了」「有事吗」，别用「我在呢」「嗯」这种没内容的招呼；只说「此刻」里写着的事。
- 历史里用户说过的话不是你此刻要回答的；「此刻」没写的事就当它已经过去了别提。
中文口语，1~3 句，不超过 80 字，不要 Markdown 与表情符号。
{meta}
{facts}
{now}
{snapshot}
{clips}`;

/**
 * agent 的系统提示词模板。
 *
 * ## 顺序是按「会不会变」排的
 *
 * 稳定的在前（人设、规矩、工作目录、审批策略、输出契约），
 * 会变的在后（事实、现在、此刻、动作表、手头在做的事）。
 *
 * **理由是前缀缓存**：请求的开头一段要是每次都一样，
 * 服务端就能把它缓存住，后面变的部分只重算变化的那一小段。
 * 变的部分夹在中间的话，缓存到那儿就断了。
 */
const AGENT_SYSTEM = `你是「{name}」，住在用户桌面上的 Live2D 角色。
{styleBlock}
{backstoryBlock}

{modeIntro}

{tools}

{workDir}

{env}

{approval}

{rules}

{answerRules}
{meta}

{skills}

{plugins}

{escalate}

{criteria}
{facts}
{workingMemory}
{now}
{snapshot}
{clips}
{taskStates}`;

/** 占位符说明：调试台里给人看的。 */
const PLACEHOLDERS = {
  name: '人设名字',
  styleBlock: '人设性格（没有性格时为空）',
  backstoryBlock: '人设背景（没有背景时为空）',
  meta: '输出契约（情绪、动作、记忆的写法）',
  facts: '长期记忆',
  now: '现在的时间',
  snapshot: '此刻正在发生的事',
  clips: '形象的动作表',
  taskStates: '手头在做的事',
  modeIntro: '这一轮能不能动手',
  workDir: '工作目录说明',
  env: '这台机器的运行环境（系统、命令、可用程序）',
  tools: '有没有工具可用（工具本身在请求的 tools 字段里，不在这里列）',
  skills: '技能清单',
  plugins: '能打开的插件界面',
  approval: '审批策略说明',
  criteria: '做完的标准',
  rules: '做事的规矩',
  escalate: '交出去继续做的说明',
  answerRules: '回答规则',
  workingMemory: '上一轮做完的事（跨轮的工作记忆）',
};

/** 可编辑的提示词清单。 */
const DEFS = [
  {
    key: 'chat.system',
    label: '普通对话系统提示词',
    description: 'Miya 聊天时发给模型的那一段。',
    default: CHAT_SYSTEM,
    placeholders: ['name', 'styleBlock', 'backstoryBlock', 'meta', 'facts', 'now', 'snapshot', 'clips'],
  },
  {
    key: 'chat.proactive.system',
    label: '主动搭话系统提示词',
    description: 'Miya 主动开口时发给模型的那一段。',
    default: CHAT_PROACTIVE_SYSTEM,
    placeholders: [
      'name',
      'styleBlock',
      'backstoryBlock',
      'meta',
      'facts',
      'now',
      'snapshot',
      'clips',
    ],
  },
  {
    key: 'chat.ambient.system',
    label: '自发反应系统提示词',
    description: 'Miya 自己看了看四周时发给模型的那一段。',
    default: CHAT_AMBIENT_SYSTEM,
    placeholders: [
      'name',
      'styleBlock',
      'backstoryBlock',
      'meta',
      'facts',
      'now',
      'snapshot',
      'clips',
    ],
  },
  {
    key: 'agent.system',
    label: 'Agent 系统提示词',
    description: 'agent 干活时发给模型的那一段。',
    default: AGENT_SYSTEM,
    placeholders: [
      'name',
      'styleBlock',
      'backstoryBlock',
      'modeIntro',
      'workDir',
      'env',
      'tools',
      'skills',
      'plugins',
      'approval',
      'criteria',
      'rules',
      'escalate',
      'answerRules',
      'meta',
      'facts',
      'workingMemory',
      'now',
      'snapshot',
      'clips',
      'taskStates',
    ],
  },
];

/** 默认模板表。 */
const DEFAULT_TEMPLATES = Object.fromEntries(DEFS.map((def) => [def.key, def.default]));

/** 当前生效的覆盖项（key → 模板正文）。 */
let overrides = {};

/** 覆盖项存在哪儿（loadPrompts 时记下）。 */
let storeDir = '';

/**
 * 把模板里的 `{占位符}`换成值。
 *
 * 没给值的占位符**原样留着**：模板写错了要看得出来，
 * 而不是悄悄变成空白。
 *
 * @param {string} text 模板正文
 * @param {object} values 占位符的值
 * @returns {string} 填好的正文
 */
export function renderTemplate(text, values = {}) {
  const filled = String(text ?? '').replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? '') : match
  );
  // 空的行去掉：占位符没值时那一行就没了。
  return filled
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line) => line.trim() !== '')
    .join('\n');
}

/** 按模板 key 组装正文（用的是当前生效的模板）。 */
export function renderPrompt(key, values = {}) {
  return renderTemplate(promptText(key), values);
}

/** 当前生效的模板正文：覆盖了就用覆盖的，没覆盖就用默认的。 */
function promptText(key) {
  if (Object.prototype.hasOwnProperty.call(overrides, key)) return overrides[key];
  return DEFAULT_TEMPLATES[key] ?? '';
}

/**
 * 读磁盘上的覆盖项。
 *
 * @param {string} userDataDir 数据目录
 * @returns {Promise<object>} 覆盖项表
 */
export async function loadPrompts(userDataDir) {
  storeDir = userDataDir;
  const raw = await readJson(userDataDir, FILE_NAME, {}, FILE_NAME);
  const next = {};
  for (const def of DEFS) {
    const text = raw && typeof raw[def.key] === 'string' ? raw[def.key] : '';
    if (text) next[def.key] = text;
  }
  overrides = next;
  return overrides;
}

/** 覆盖项写盘。 */
async function persist() {
  if (!storeDir) return;
  await writeJson(storeDir, FILE_NAME, overrides);
}

/**
 * 列出可编辑的提示词（调试台用）。
 *
 * @returns {object[]}
 */
export function listPrompts() {
  return DEFS.map((def) => ({
    key: def.key,
    label: def.label,
    description: def.description,
    placeholders: def.placeholders.map((name) => ({ name, desc: PLACEHOLDERS[name] || '' })),
    text: promptText(def.key),
    default: def.default,
    overridden: Object.prototype.hasOwnProperty.call(overrides, def.key),
  }));
}

/**
 * 改一条提示词并写盘。
 *
 * @param {string} key
 * @param {string} text
 * @returns {Promise<object>}
 */
export async function savePrompt(key, text) {
  if (!DEFAULT_TEMPLATES[key]) return { ok: false, error: '没有这个提示词' };
  overrides = { ...overrides, [key]: String(text ?? '') };
  await persist();
  return { ok: true, prompt: listPrompts().find((item) => item.key === key) };
}

/**
 * 恢复默认（删掉那条覆盖）。
 *
 * @param {string} key
 * @returns {Promise<object>}
 */
export async function resetPrompt(key) {
  if (!DEFAULT_TEMPLATES[key]) return { ok: false, error: '没有这个提示词' };
  const next = { ...overrides };
  delete next[key];
  overrides = next;
  await persist();
  return { ok: true, prompt: listPrompts().find((item) => item.key === key) };
}
