import { chatCompletionWithProbe } from '../llm/openai.js';

/**
 * 调试台的一次性模型调用。
 *
 * 与 `assistant.complete()` 差在哪儿：
 * - **参数由调用方给**（模型、地址、温度、长度、system prompt），
 *   不用改用户的设置就能试；
 * - **把请求与响应一并回传**——调试要看的正是这两样。
 *
 * 不进聊天记录、不弹气泡、不出声。
 */
export async function debugChat({
  prompt = '',
  system = '',
  model = '',
  baseUrl = '',
  baseUrls = [],
  temperature = 0.7,
  maxTokens = 800,
  maxTokensField = 'max_tokens',
  apiKey = '',
  fetchImpl = fetch,
  signal = null,
} = {}) {
  const content = String(prompt || '').trim();
  if (!content) return fail('没内容');
  if (!apiKey) return fail('还没配 API Key（去设置里填）');

  const messages = [];
  if (String(system || '').trim()) messages.push({ role: 'system', content: String(system) });
  messages.push({ role: 'user', content });

  const startedAt = Date.now();
  const list = baseUrl ? [baseUrl] : (Array.isArray(baseUrls) ? baseUrls.filter(Boolean) : []);
  try {
    const result = await chatCompletionWithProbe(
      { apiKey, model, messages, temperature, maxTokens, maxTokensField },
      { fetchImpl, baseUrls: list, signal }
    );
    return {
      ok: true,
      text: result.text,
      durationMs: Date.now() - startedAt,
      baseUrl: result.baseUrl,
      request: { model, messages, temperature, maxTokens, baseUrl: result.baseUrl },
      response: result.raw,
    };
  } catch (err) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      request: { model, messages, temperature, maxTokens, baseUrl },
      error: {
        message: String(err?.message || err),
        code: String(err?.code || ''),
        status: Number(err?.status || 0),
        body: String(err?.body || ''),
      },
    };
  }
}

/** 一次失败：形状与成功时一样，页面不用分两种渲染。 */
function fail(message) {
  return {
    ok: false,
    durationMs: 0,
    error: { message, code: '', status: 0, body: '' },
  };
}
