/**
 * 页面侧要用的纯函数：LLM 调用记录的解析与格式化。
 */

const META_MARKER = '<<META>>';
const LONG_TEXT_LIMIT = 240;

/** 调用来源文案。 */
export function callSourceLabel(event) {
  const trigger = String(event?.trigger || '');
  if (trigger === 'user') return '用户触发';
  if (trigger === 'proactive') return '搭话触发';
  if (trigger === 'ambient') return '自发反应';
  if (trigger === 'task') return '任务触发';
  const source = String(event?.source || '');
  if (source === 'plain' && !trigger) return '系统调用';
  if (source) return source;
  return '—';
}

/** 时间文案。 */
export function formatTime(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return '—';
  try {
    return new Date(n).toLocaleString();
  } catch {
    return String(n);
  }
}

/** 耗时文案。 */
export function formatDuration(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n >= 10000) return `${(n / 1000).toFixed(1)} s`;
  return `${Math.round(n)} ms`;
}

function pickTokenNumber(usage, keys) {
  for (const key of keys) {
    const n = Number(usage?.[key]);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/** token 消耗文案。 */
export function tokenText(event) {
  const usage = event?.response?.usage || event?.usage || null;
  if (!usage || typeof usage !== 'object') return '—';
  const prompt = pickTokenNumber(usage, ['prompt_tokens', 'input_tokens', 'promptTokens', 'inputTokens']);
  const completion = pickTokenNumber(usage, [
    'completion_tokens',
    'output_tokens',
    'completionTokens',
    'outputTokens',
  ]);
  const total = pickTokenNumber(usage, ['total_tokens', 'totalTokens']);
  const parts = [];
  if (prompt != null) parts.push(`输入 ${prompt}`);
  if (completion != null) parts.push(`输出 ${completion}`);
  if (total != null) parts.push(`共 ${total}`);
  if (!parts.length) return '—';
  return parts.join(' / ');
}

/** 把消息内容归一成可显示文本。 */
export function messageText(message) {
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (content == null) return '';
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          if (typeof part.text === 'string') return part.text;
          if (typeof part.content === 'string') return part.content;
          return JSON.stringify(part);
        }
        return String(part ?? '');
      })
      .join('');
  }
  if (typeof content === 'object') {
    if (typeof content.text === 'string') return content.text;
    return JSON.stringify(content, null, 2);
  }
  return String(content);
}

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

/** 从模型回复中提取 META 里的动作信息。 */
export function parseTriggeredActions(text) {
  const raw = String(text || '');
  const markerAt = raw.indexOf(META_MARKER);
  if (markerAt < 0) return null;
  const meta = tryParseJson(raw.slice(markerAt + META_MARKER.length));
  if (!meta) return null;
  const action = typeof meta.action === 'string' ? meta.action.trim() : '';
  const emotion = typeof meta.emotion === 'string' ? meta.emotion.trim() : '';
  const mood = Number(meta.mood);
  const memories = Array.isArray(meta.memories) ? meta.memories : [];
  const out = {};
  if (action) out.action = action;
  if (emotion) out.emotion = emotion;
  if (Number.isFinite(mood)) out.mood = mood;
  if (memories.length) out.memories = memories;
  return Object.keys(out).length ? out : null;
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

/** 解析一条调用记录供详情页展示。 */
export function extractDetail(event) {
  const e = event || {};
  const request = e.request && typeof e.request === 'object' ? e.request : {};
  const response = e.response && typeof e.response === 'object' ? e.response : {};
  const messages = safeArray(request.messages);
  const systemParts = [];
  const dialogMessages = [];
  for (const msg of messages) {
    if (msg?.role === 'system') systemParts.push(messageText(msg));
    else dialogMessages.push(msg);
  }
  const replyText = typeof response.text === 'string' ? response.text : '';
  const calledTools = safeArray(response.toolCalls);
  const tools = safeArray(request.tools);
  const otherParams = {};
  const paramKeys = ['model', 'temperature', 'maxTokens', 'maxTokensField', 'think', 'baseUrl', 'baseUrls', 'toolsCount'];
  for (const key of paramKeys) {
    if (Object.prototype.hasOwnProperty.call(request, key) && request[key] !== undefined) {
      otherParams[key] = request[key];
    }
  }
  return {
    id: String(e.id || ''),
    ok: e.ok !== false,
    source: callSourceLabel(e),
    time: formatTime(e.ts),
    duration: formatDuration(e.durationMs),
    tokens: tokenText(e),
    model: String(request.model || ''),
    systemPrompt: systemParts.join('\n\n'),
    messages: dialogMessages,
    tools,
    otherParams,
    reply: replyText,
    calledTools,
    triggeredActions: parseTriggeredActions(replyText),
    error: e.error || null,
    raw: e,
  };
}

/** 文本是否过长（需要折叠）。 */
export function isLongText(text, limit = LONG_TEXT_LIMIT) {
  const s = String(text ?? '');
  if (s.length > limit) return true;
  const lines = s.split('\n');
  return lines.length > 8;
}

/** 格式化 JSON。 */
export function stringifyJson(value) {
  try {
    return JSON.stringify(value ?? null, null, 2);
  } catch {
    return String(value ?? '');
  }
}

/** 错误的一句话。 */
export function errorText(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  return String(error.message || error.code || '');
}
