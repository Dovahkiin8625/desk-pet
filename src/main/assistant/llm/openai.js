import { LLM_BASE_URLS } from '../../../shared/assistant.js';

/**
 * OpenAI 兼容协议的大模型客户端。
 *
 * 接口形态：
 *   POST {baseUrl}/chat/completions
 *   Authorization: Bearer <API_KEY>
 *   { model, messages, temperature, max_tokens, stream }
 *
 * 五个容易踩的坑：
 *
 * 1. **地址要自己拼**：OpenAI 兼容的 `base_url` 指向 `/v1`，
 *    客户端负责补 `/chat/completions`。填了完整地址就原样用。
 * 2. **流式是 SSE**：`data: {json}\n\n` 一帧一帧，`data: [DONE]` 结束。
 *    有的帧只带 `role` 不带 `content`，必须判空。
 * 3. **中文会跨块**：一个汉字 3 字节，网络分块边界可能切在中间。
 *    必须用带状态的 `TextDecoder`（`{stream:true}`），
 *    每个 chunk 单独 `toString()` 会得到 `��`。
 * 4. **错误分类**：401/403 鉴权、429 限流、400/404/422 请求本身不对、5xx 服务端。
 *    鉴权失败**要**换域名重试——MiniMax 的 key 是分区域的。
 * 5. **`max_tokens` 与 `max_completion_tokens` 不能同时发**，
 *    `stream_options` 同理（严格的服务端会报「未知字段」直接 400）。
 */

/** 接口的错误分类。 */
export const LLM_ERRORS = Object.freeze({
  /** 没配 key / 地址 / 模型。 */
  CONFIG: 'config',
  /** 鉴权失败（401/403）。 */
  AUTH: 'auth',
  /** 限流（429）。 */
  RATE_LIMIT: 'rate_limit',
  /** 请求本身不对（400/404/422）：换个地址也是一样的结果。 */
  BAD_REQUEST: 'bad_request',
  /** 服务端出错了（5xx）。 */
  SERVER: 'server',
  /** 连不上。 */
  NETWORK: 'network',
  /** 超时。 */
  TIMEOUT: 'timeout',
  /** 200 但返回的不是我们认得的协议。 */
  MALFORMED: 'malformed',
});

/**
 * 把工具描述符转成 OpenAI 兼容的 `tools` 字段。
 *
 * 我们自己的工具描述符是 `{name, label, description, parameters, risk, run}`，
 * 接口只认 `{name, description, parameters}`——`label`（给人看的）与
 * `risk`（审批用）**不能**发出去：有的服务端见到不认识的字段直接 400。
 */
export function toRequestTools(tools) {
  const list = Array.isArray(tools) ? tools : [];
  return list
    .filter((t) => t && typeof t.name === 'string' && t.name !== '')
    .map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: String(t.description || ''),
        parameters:
          t.parameters && typeof t.parameters === 'object'
            ? t.parameters
            : { type: 'object', properties: {} },
      },
    }));
}

/**
 * 流式 `tool_calls` 的累积器。
 *
 * **这是整个 tools 支持里最容易做错的地方。**
 * `choices[].delta.tool_calls[]` 里的 `function.arguments` 是一段被网络切碎的
 * JSON 字符串，按 `index` 到达：
 *
 * - 每帧单独 parse 必然失败（JSON 是碎的）；
 * - 按**到达顺序**拼接而不看 index 也必然错位（并行调用会交错到达）。
 *
 * 所以：按 `index` 归堆，参数按到达顺序拼进同一堆，最后按 index 升序输出。
 *
 * （T0 的探针实测过：MiniMax 一次流式响应就把两个并行调用的参数切成了 3 块。）
 */
export function createToolCallAccumulator() {
  const byIndex = new Map();
  return {
    /** 收一帧的 `delta.tool_calls`。 */
    push(deltaCalls) {
      for (const call of Array.isArray(deltaCalls) ? deltaCalls : []) {
        const index = Number.isFinite(call?.index) ? call.index : 0;
        const current = byIndex.get(index) || {
          id: '',
          type: 'function',
          function: { name: '', arguments: '' },
        };
        if (typeof call?.id === 'string' && call.id) current.id = call.id;
        if (typeof call?.type === 'string' && call.type) current.type = call.type;
        const name = call?.function?.name;
        if (typeof name === 'string' && name) {
          if (!current.function.name) {
            current.function.name = name;
          } else if (name !== current.function.name) {
            // 服务端重发完整名 → 替换；真的是碎片 → 续上。
            // 「新的是旧的前缀」= 重发（'weather' + 'weather.get'）；
            // 否则按碎片续（'fo' + 'o' → 'foo'）。
            if (name.startsWith(current.function.name)) current.function.name = name;
            else current.function.name += name;
          }
        }
        const args = call?.function?.arguments;
        if (typeof args === 'string') current.function.arguments += args;
        byIndex.set(index, current);
      }
    },
    /** 按 index 升序返回完整的调用。 */
    calls() {
      return [...byIndex.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, call]) => ({ ...call, function: { ...call.function } }));
    },
    get size() {
      return byIndex.size;
    },
  };
}

export class LlmError extends Error {
  constructor(message, { code = null, status = null, body = null } = {}) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.status = status;
    // 接口的原文：用户要看得懂「模型没开通」这类错误。
    this.body = body;
  }
}

/** 把用户填的地址变成完整的请求地址。 */
export function buildUrl(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  // 已经填了完整地址就别动它。
  if (base.endsWith('/chat/completions')) return base;
  if (base.endsWith('/v1')) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}

/** 组装请求体。 */
export function buildRequestBody({
  model,
  messages,
  temperature,
  maxTokens,
  maxTokensField = 'max_tokens',
  stream = false,
  tools = [],
  think = null,
} = {}) {
  // 只发一个 token 字段：两个都发的话有的服务端会直接 400。
  const field = maxTokensField === 'max_completion_tokens' ? 'max_completion_tokens' : 'max_tokens';
  const body = {
    model: String(model || ''),
    messages: Array.isArray(messages) ? messages : [],
    temperature: Number.isFinite(temperature) ? temperature : 0.7,
    [field]: Number.isFinite(maxTokens) ? Math.round(maxTokens) : 800,
    stream: Boolean(stream),
  };
  // **空数组不发**：有的服务端见到 `tools: []` 直接 400。
  const requestTools = toRequestTools(tools);
  if (requestTools.length) body.tools = requestTools;
  // think 模式的字段：不发就等于「不请求思考」。
  const thinkFields = buildThinkFields(think);
  if (thinkFields) Object.assign(body, thinkFields);
  return body;
}

/**
 * think 模式要发哪些字段。
 *
 * 三种状态，区别只在「模型要不要思考」：
 *
 * - `on`：让它思考，并且把思考内容**拆开**（`reasoning_split`）——
 *   不拆的话思考会带着标签混进正文，气泡里会冒出一堆胡话。
 * - `off`：明确不要思考。
 * - `none`：**什么都不发**。这是模型不认这些参数时的退路
 *   （见 `chatCompletionStreamWithProbe` 里的回退重试）。
 *
 * `reasoning_effort` 是思考深度：认不出来的档位当「中」。
 */
export function buildThinkFields(think) {
  const mode = String(think?.mode || '');
  if (mode === 'on') {
    return {
      thinking: { type: 'adaptive' },
      reasoning_split: true,
      reasoning_effort: THINK_EFFORT[think?.level] || THINK_EFFORT.medium,
    };
  }
  if (mode === 'off') return { thinking: { type: 'disabled' } };
  return null;
}

/** 思考深度档位（认不出来的当「中」）。 */
const THINK_EFFORT = Object.freeze({ low: 'low', medium: 'medium', high: 'high' });

/**
 * 剥掉正文里**内联**的思考内容。
 *
 * 服务端不认 `reasoning_split` 时，思考会带着 `<reasoning_content>` 标签
 * 混在正文里——那是模型心里的想法，**绝不能进气泡**。
 *
 * 标签可能跨 chunk 边界（`<reason` + `aining_content>`），
 * 所以要按住「可能是标签前缀」的尾巴，跟元数据分离器一个套路。
 */
export function createReasoningStripper() {
  const OPEN = '<reasoning_content>';
  const CLOSE = '</reasoning_content>';
  let raw = '';
  // 已经处理到 raw 的哪儿。
  let pos = 0;
  // 攒下的可见正文。
  let visible = '';
  // 已经返回出去多少（`visible` 的前缀）。
  let shown = 0;
  // 现在是不是正处在思考内容里面。
  let skipping = false;

  /** 还没处理的部分里，尾巴有多长是「标签的一部分」。 */
  function partialLength(marker) {
    const tail = raw.slice(pos);
    const max = Math.min(tail.length, marker.length - 1);
    for (let len = max; len > 0; len -= 1) {
      if (marker.startsWith(tail.slice(-len))) return len;
    }
    return 0;
  }

  function flush(final = false) {
    for (;;) {
      if (skipping) {
        const idx = raw.indexOf(CLOSE, pos);
        if (idx >= 0) {
          // 闭合标签与它里面的内容一起丢掉。
          pos = idx + CLOSE.length;
          skipping = false;
          continue;
        }
        // 还没闭合：思考内容**全部丢掉**，只留住可能是 CLOSE 前缀的尾巴。
        const hold = final ? 0 : partialLength(CLOSE);
        pos = raw.length - hold;
        break;
      }
      const idx = raw.indexOf(OPEN, pos);
      if (idx >= 0) {
        // 标签前面的正文要留下；标签本身要吃掉。
        visible += raw.slice(pos, idx);
        pos = idx + OPEN.length;
        skipping = true;
        continue;
      }
      const hold = final ? 0 : partialLength(OPEN);
      const end = raw.length - hold;
      if (end > pos) {
        visible += raw.slice(pos, end);
        pos = end;
      }
      break;
    }
    const result = visible.slice(shown);
    shown = visible.length;
    return result;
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
      return visible;
    },
  };
}

/** HTTP 状态码 → 错误分类。 */
export function classifyHttpStatus(status) {
  if (status === 401 || status === 403) return LLM_ERRORS.AUTH;
  if (status === 429) return LLM_ERRORS.RATE_LIMIT;
  if (status >= 500) return LLM_ERRORS.SERVER;
  return LLM_ERRORS.BAD_REQUEST;
}

/**
 * 把 SSE 缓冲切成若干帧。
 *
 * 帧之间用空行分隔（`\n\n` 或 `\r\n\r\n`）。
 * 注释帧（`: keep-alive`）与 `event:`/`id:` 行直接跳过——
 * 我们只关心 `data:`。
 *
 * @returns {{frames: string[], rest: string}} frames 是去掉 `data: ` 前缀后的内容
 */
export function splitSseFrames(buffer) {
  const parts = String(buffer || '').split(/\r?\n\r?\n/);
  const rest = parts.pop() ?? '';
  const frames = [];
  for (const part of parts) {
    for (const line of part.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(':')) continue;
      if (!trimmed.startsWith('data:')) continue;
      frames.push(trimmed.slice(5).trim());
    }
  }
  return { frames, rest };
}

/**
 * 解析一帧 SSE，返回正文与 tool_calls 分片。
 *
 * 兼容三种形态：`delta.content`（流式）、`message.content`（非流式）、
 * `text`（老接口）。
 *
 * **不读 `reasoning_content`**：那是推理模型的心里的想法，
 * 而且可能夹着我们约定的元数据——显示出来既奇怪又可能泄底。
 */
export function parseFrame(frame) {
  const text = String(frame ?? '').trim();
  if (!text || text === '[DONE]') return { content: '', toolCalls: [], usage: null };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new LlmError('接口返回的不是合法的 JSON', { code: LLM_ERRORS.MALFORMED });
  }
  if (data?.error) {
    const message = data.error?.message || '接口返回错误';
    throw new LlmError(message, { code: classifyErrorCode(data.error?.code ?? data.error?.type) });
  }
  const choice = data?.choices?.[0];
  const usage = data?.usage && typeof data.usage === 'object' ? data.usage : null;
  if (!choice) return { content: '', toolCalls: [], usage };
  const content = choice.delta?.content ?? choice.message?.content ?? choice.text ?? '';
  const toolCalls = choice.delta?.tool_calls ?? choice.message?.tool_calls ?? [];
  return {
    content: typeof content === 'string' ? content : '',
    toolCalls: Array.isArray(toolCalls) ? toolCalls : [],
    usage,
  };
}

/** 接口在 200 的 body 里报的错误码 → 错误分类。 */
export function classifyErrorCode(code) {
  const text = String(code || '').toLowerCase();
  if (text.includes('rate_limit') || text.includes('429')) return LLM_ERRORS.RATE_LIMIT;
  if (text.includes('auth') || text.includes('key') || text.includes('1004')) return LLM_ERRORS.AUTH;
  if (text.includes('model') || text.includes('1039')) return LLM_ERRORS.BAD_REQUEST;
  return LLM_ERRORS.SERVER;
}

/**
 * 把接口地址**脱敏**后再写进错误消息。
 *
 * 有人会把密钥写在地址里（Azure 风格的 `?api-key=…`、
 * 或者 `https://key@host` 这种 userinfo 形式）——
 * 那些东西不该跟着错误消息跑到气泡里、跑到终端里。
 */
export function redactUrl(url) {
  const text = String(url || '');
  if (!text) return '';
  try {
    const parsed = new URL(text);
    if (parsed.username || parsed.password) {
      parsed.username = '***';
      parsed.password = '';
    }
    // 查询串里可能有密钥：整个丢掉，只留主机与路径。
    parsed.search = '';
    return parsed.toString();
  } catch {
    // 不是合法 URL：只把 `?` 之后的部分去掉。
    return text.split('?')[0];
  }
}

/** 从响应头里取值（兼容 Headers 对象与普通对象）。 */
function headerValue(res, name) {
  const headers = res?.headers;
  if (!headers) return '';
  if (typeof headers.get === 'function') return String(headers.get(name) || '');
  const lower = name.toLowerCase();
  return String(headers[lower] ?? headers[name] ?? '');
}

/** 网络错误 → 错误分类。 */
function networkError(err) {
  const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
  return new LlmError(
    timedOut ? '请求超时' : `请求失败：${err?.message || err}`,
    { code: timedOut ? LLM_ERRORS.TIMEOUT : LLM_ERRORS.NETWORK }
  );
}

/**
 * 把响应体读成一串字节块。
 *
 * 有 `body` 就按流读（真的流式）；没有就整块读回来
 * （这样单测的桩可以简单一点）。
 */
async function* readChunks(res) {
  if (res?.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) yield value;
      }
    } finally {
      reader.releaseLock?.();
    }
    return;
  }
  const text = await res.text();
  yield new TextEncoder().encode(text);
}

/**
 * 从一整段 JSON 里取正文与 tool_calls（非流式响应）。
 *
 * 返回 null 表示这根本不是合法 JSON。
 */
function parseCompletionBody(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const choice = data?.choices?.[0];
  const content = choice?.message?.content ?? choice?.delta?.content ?? choice?.text ?? '';
  const toolCalls = choice?.message?.tool_calls ?? choice?.delta?.tool_calls ?? [];
  return {
    content: typeof content === 'string' ? content : '',
    toolCalls: Array.isArray(toolCalls) ? toolCalls : [],
    raw: data,
  };
}

/**
 * 非流式响应里的 tool_calls **本来就是完整的**（没有 index，也没有碎片）。
 *
 * 所以不能用流式那套「按 index 累积」的堆：
 * 非流式的每个调用都没有 index，全部落进 index 0 →
 * 两条并行调用被合成一条，工具名拼成「a.getb.list」、参数拼成两段 JSON，
 * agent 循环当场断掉（而且报错是 JSON.parse 异常，完全指不到病根）。
 *
 * 这里按**数组顺序**映射，一一对应。
 */
function normalizeToolCalls(list) {
  return (Array.isArray(list) ? list : []).map((call, i) => ({
    id: typeof call?.id === 'string' && call.id ? call.id : `call_${i}`,
    type: typeof call?.type === 'string' && call.type ? call.type : 'function',
    function: {
      name: String(call?.function?.name ?? ''),
      arguments: String(call?.function?.arguments ?? ''),
    },
  }));
}

/**
 * 一次**非流式**调用。
 *
 * @returns {Promise<{text: string, raw: object, toolCalls: object[]}>}
 */
export async function chatCompletion(params, fetchImpl = fetch, { signal = null, timeoutMs = 60000 } = {}) {
  const { apiKey, baseUrl, model, messages, temperature, maxTokens, maxTokensField, tools, think } = params;
  if (!apiKey) throw new LlmError('没有配置 API Key', { code: LLM_ERRORS.CONFIG });
  const url = buildUrl(baseUrl);
  if (!url) throw new LlmError('没有配置接口地址', { code: LLM_ERRORS.CONFIG });
  if (!model) throw new LlmError('没有配置模型名', { code: LLM_ERRORS.CONFIG });

  let res;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(
        buildRequestBody({ model, messages, temperature, maxTokens, maxTokensField, stream: false, tools, think })
      ),
      // 取消信号与超时合在一起：调用方要能停，超时也要有。
      signal: mergeSignals(signal, timeoutMs),
    });
  } catch (err) {
    throw networkError(err);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new LlmError(`接口返回 HTTP ${res.status}`, {
      code: classifyHttpStatus(res.status),
      status: res.status,
      body: String(body).slice(0, 500),
    });
  }

  const text = await res.text();
  const parsed = parseCompletionBody(text);
  if (!parsed) {
    throw new LlmError('接口没有返回内容', {
      code: LLM_ERRORS.MALFORMED,
      body: String(text).slice(0, 500),
    });
  }
  // **正文为空不一定是错**：模型可能只调工具、不说话。
  const toolCalls = normalizeToolCalls(parsed.toolCalls);
  if (!parsed.content && !toolCalls.length) {
    throw new LlmError('接口没有返回内容', {
      code: LLM_ERRORS.MALFORMED,
      body: String(text).slice(0, 500),
    });
  }
  // 思考内容不能带出去：它只是模型心里的想法。
  const stripper = createReasoningStripper();
  const content = stripper.push(parsed.content) + stripper.finish();
  const usage = parsed.raw?.usage && typeof parsed.raw.usage === 'object' ? parsed.raw.usage : null;
  return { text: content, raw: parsed.raw, toolCalls, usage };
}

/**
 * 把「取消信号」与「超时信号」合成一个。
 *
 * **不能二选一**：只留取消信号的话，一个挂死的请求会永远挂着；
 * 只留超时信号的话，用户点了取消也没用（超时是 120 秒，太久）。
 *
 * 老环境没有 `AbortSignal.any` 时**自己合**：
 * 直接只留超时的话，取消就静默失效了（调用方以为已经停了）。
 */
export function mergeSignals(signal, timeoutMs = 120000) {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!signal) return timeout;
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeout]);
  // 手搓一个：两个信号谁先来就按谁中止。
  const controller = new AbortController();
  const abort = (reason) => {
    if (!controller.signal.aborted) controller.abort(reason);
  };
  const onAbort = () => abort(signal.reason);
  if (signal.aborted) abort(signal.reason);
  else signal.addEventListener('abort', onAbort, { once: true });
  timeout.addEventListener('abort', () => abort(timeout.reason), { once: true });
  return controller.signal;
}

/**
 * 一次**流式**调用。`onDelta(delta)` 会被逐字调用。
 *
 * @returns {Promise<{text: string, toolCalls: object[]}>} 累积起来的完整正文与工具调用
 */
export async function chatCompletionStream(params, { fetchImpl = fetch, onDelta, onToolCall, signal } = {}) {
  const { apiKey, baseUrl, model, messages, temperature, maxTokens, maxTokensField, tools, think } = params;
  if (!apiKey) throw new LlmError('没有配置 API Key', { code: LLM_ERRORS.CONFIG });
  const url = buildUrl(baseUrl);
  if (!url) throw new LlmError('没有配置接口地址', { code: LLM_ERRORS.CONFIG });
  if (!model) throw new LlmError('没有配置模型名', { code: LLM_ERRORS.CONFIG });

  let res;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(
        buildRequestBody({ model, messages, temperature, maxTokens, maxTokensField, stream: true, tools, think })
      ),
      signal: mergeSignals(signal, 120000),
    });
  } catch (err) {
    throw networkError(err);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new LlmError(`接口返回 HTTP ${res.status}`, {
      code: classifyHttpStatus(res.status),
      status: res.status,
      body: String(body).slice(0, 500),
    });
  }

  // 有些服务端无视 stream:true，直接回一整段 JSON。
  // 与其报错，不如把它当成非流式处理——用户照样能看到回复。
  const contentType = headerValue(res, 'content-type');
  const stripper = createReasoningStripper();
  if (!contentType.includes('text/event-stream')) {
    const text = await res.text();
    const whole = parseCompletionBody(text);
    if (whole && (whole.content || whole.toolCalls.length)) {
      const out = stripper.push(whole.content) + stripper.finish();
      if (out) onDelta?.(out);
      // 整段 JSON 里的 tool_calls 同样是完整的：按数组顺序映射，不塞进按 index 的堆。
      const toolCalls = normalizeToolCalls(whole.toolCalls);
      if (toolCalls.length) onToolCall?.(toolCalls);
      const usage = whole.raw?.usage && typeof whole.raw.usage === 'object' ? whole.raw.usage : null;
      return { text: out, toolCalls, usage };
    }
    throw new LlmError('接口返回的不是 SSE 也不是 JSON', {
      code: LLM_ERRORS.MALFORMED,
      body: String(text).slice(0, 500),
    });
  }

  // **带状态的解码器**：一个汉字 3 字节，分块边界可能切在中间。
  // 每个 chunk 单独 toString() 会得到乱码。
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let full = '';
  let done = false;
  let usage = null;
  const toolAccumulator = createToolCallAccumulator();
  // **坏帧计数**：有的服务端会混进心跳帧、注释帧。
  // 一帧坏了就让整条流失败的话，用户已经看到的半句话会变成一个错误。
  let frameCount = 0;
  let badFrames = 0;
  /** 解析一帧：坏的跳过，只有一帧都解析不出来才算格式错误。 */
  const parseOne = (frame) => {
    frameCount += 1;
    try {
      return parseFrame(frame);
    } catch (err) {
      if (err instanceof LlmError && err.code === LLM_ERRORS.MALFORMED) {
        badFrames += 1;
        return null;
      }
      throw err;
    }
  };

  try {
    for await (const bytes of readChunks(res)) {
      buffer += decoder.decode(bytes, { stream: true });
      const { frames, rest } = splitSseFrames(buffer);
      buffer = rest;
      for (const frame of frames) {
        if (frame === '[DONE]') {
          done = true;
          break;
        }
        const parsed = parseOne(frame);
        if (!parsed) continue;
        const { content, toolCalls, usage: frameUsage } = parsed;
        if (frameUsage) usage = frameUsage;
        if (toolCalls.length) {
          toolAccumulator.push(toolCalls);
          onToolCall?.(toolCalls);
        }
        if (content) {
          // 思考内容不进正文：它只是模型心里的想法。
          const out = stripper.push(content);
          if (out) {
            full += out;
            onDelta?.(out);
          }
        }
      }
      if (done) break;
    }
  } catch (err) {
    // 流到一半断了：也要归类，不然地址探测会以为「还没吐过字」而重试——
    // 用户会看到重复的半句。
    if (err instanceof LlmError) throw err;
    throw new LlmError(`连接中断：${err?.message || err}`, { code: LLM_ERRORS.NETWORK });
  }

  if (!done) {
    // 冲掉解码器里的残留字节，并处理「最后一帧后面没有空行」的情况。
    buffer += decoder.decode();
    const { frames } = splitSseFrames(`${buffer}\n\n`);
    for (const frame of frames) {
      if (frame === '[DONE]') break;
      const parsed = parseOne(frame);
      if (!parsed) continue;
      const { content, toolCalls, usage: frameUsage } = parsed;
      if (frameUsage) usage = frameUsage;
      if (toolCalls.length) {
        toolAccumulator.push(toolCalls);
        onToolCall?.(toolCalls);
      }
      if (content) {
        const out = stripper.push(content);
        if (out) {
          full += out;
          onDelta?.(out);
        }
      }
    }
  }

  // 一帧都读不出来：那是真的格式不对，不是「混进了一个坏帧」。
  if (frameCount > 0 && badFrames === frameCount) {
    throw new LlmError('接口返回的不是合法的 JSON', { code: LLM_ERRORS.MALFORMED });
  }
  // 尾巴：冲掉解码器残留，也把没闭合的思考内容收干净。
  const tail = stripper.finish();
  if (tail) {
    full += tail;
    onDelta?.(tail);
  }

  return { text: full, toolCalls: toolAccumulator.calls(), usage };
}

/**
 * 依次尝试多个地址，返回第一个能用的。
 *
 * 哪些错误值得换地址再试：
 * - **鉴权失败（401/403）**：key 是**分区域**的，
 *   大陆的 key 在国际域名上会失败——换个域名说不定就对了。
 * - **网络错误 / 限流 / 服务端错误**：这个地址现在不伺候我们，换一个。
 * - **请求本身不对（400/404/422）与格式错误**：换地址也是同样的结果，
 *   立刻失败，把错误原样报给用户。
 *
 * **流已经开始之后失败不重来**：用户已经看到半句了，重来会重复。
 *
 * ## think 参数的回退
 *
 * 有的模型不认 `thinking` / `reasoning_effort`，见到就 400。
 * 那样的话用户只会看到「接口返回 HTTP 400」——他根本不知道
 * 是自己刚打开的 think 模式惹的祸。
 *
 * 所以这里**去掉 think 参数在同一个地址上再试一次**，
 * 并且告诉调用方「这个模型不支持」（调用方拿它去弹个气泡）。
 */
export async function chatCompletionStreamWithProbe(
  params,
  { fetchImpl = fetch, baseUrls = LLM_BASE_URLS, onDelta, signal } = {},
) {
  const tried = [];
  let emitted = 0;
  const list = (Array.isArray(baseUrls) ? baseUrls : []).filter(Boolean);
  for (const baseUrl of list) {
    // 发一次请求。`thinkMode` 决定思考参数怎么发。
    const call = (thinkMode) =>
      chatCompletionStream({ ...params, baseUrl, think: { ...(params.think || {}), mode: thinkMode } }, {
        fetchImpl,
        // 取消信号要一路传到底：agent 的循环被取消时，
        // 正在流式的那次请求也得停下来，不能让它把 token 烧完。
        signal,
        onDelta: (delta) => {
          emitted += 1;
          onDelta?.(delta);
        },
        // 工具调用也算「已经开始吐东西」：只调工具的轮次正文是空的，
        // 模型已经决定了要调什么工具——换个地址重发会让用户看到重复的动作。
        onToolCall: () => {
          emitted += 1;
        },
      });

    try {
      const result = await call(params.think?.mode || 'none');
      return { ...result, baseUrl };
    } catch (err) {
      // 模型不认 think 参数：去掉它们，在**同一个地址**上再试一次。
      if (emitted === 0 && params.think?.mode && params.think.mode !== 'none' && isThinkUnsupported(err)) {
        params.think.onUnsupported?.({ baseUrl, model: params.model, mode: params.think.mode });
        try {
          const result = await call('none');
          return { ...result, baseUrl, thinkUnsupported: true };
        } catch (err2) {
          tried.push(`${redactUrl(baseUrl)}（${err2?.message || err2}）`);
          if (emitted > 0) throw err2;
          if (isFatalError(err2)) throw err2;
          continue;
        }
      }
      tried.push(`${redactUrl(baseUrl)}（${err?.message || err}）`);
      if (emitted > 0) throw err;
      if (isFatalError(err)) throw err;
    }
  }
  throw new LlmError(`没有可用的接口地址：${tried.join('；')}`, { code: LLM_ERRORS.NETWORK });
}

/** 换地址也没用的错误：立刻失败，把原文报给用户。 */
function isFatalError(err) {
  return (
    err instanceof LlmError &&
    (err.code === LLM_ERRORS.BAD_REQUEST ||
      err.code === LLM_ERRORS.MALFORMED ||
      err.code === LLM_ERRORS.CONFIG)
  );
}

/**
 * 这个错误是不是「模型不认 think 参数」？
 *
 * **只看 400 且原文提到 thinking/reasoning**：别的 400（上下文超长、
 * 参数写错）跟 think 无关，换个地址重发也是一样的结果。
 */
function isThinkUnsupported(err) {
  if (!(err instanceof LlmError) || err.code !== LLM_ERRORS.BAD_REQUEST) return false;
  const text = `${err?.message || ''} ${err?.body || ''}`.toLowerCase();
  return /thinking|reasoning/.test(text);
}

/**
 * 非流式的地址探测版。
 *
 * @returns {Promise<{text: string, baseUrl: string}>}
 */
export async function chatCompletionWithProbe(
  params,
  { fetchImpl = fetch, baseUrls = LLM_BASE_URLS, signal = null, timeoutMs = 60000 } = {},
) {
  const tried = [];
  const list = (Array.isArray(baseUrls) ? baseUrls : []).filter(Boolean);
  for (const baseUrl of list) {
    try {
      const result = await chatCompletion({ ...params, baseUrl }, fetchImpl, { signal, timeoutMs });
      return { ...result, baseUrl };
    } catch (err) {
      tried.push(`${redactUrl(baseUrl)}（${err?.message || err}）`);
      if (
        err instanceof LlmError &&
        (err.code === LLM_ERRORS.BAD_REQUEST ||
          err.code === LLM_ERRORS.MALFORMED ||
          err.code === LLM_ERRORS.CONFIG)
      ) {
        throw err;
      }
    }
  }
  throw new LlmError(`没有可用的接口地址：${tried.join('；')}`, { code: LLM_ERRORS.NETWORK });
}
