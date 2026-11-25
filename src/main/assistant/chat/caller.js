import { chatCompletionStreamWithProbe } from '../llm/openai.js';

/**
 * 一次调用用了多少 token。
 *
 * **不同服务端的字段名不一样**（OpenAI 那一套 `total_tokens`，
 * Anthropic 那一套 `input_tokens`/`output_tokens`），都认一下。
 * 都认不出来就当 0——宁可不算，也不能把预算算歪。
 *
 * @param {object} usage 接口返回的 usage
 * @returns {number}
 */
export function usageTokens(usage) {
  if (!usage || typeof usage !== 'object') return 0;
  const pick = (...keys) => {
    for (const key of keys) {
      const n = Number(usage[key]);
      if (Number.isFinite(n) && n >= 0) return n;
    }
    return 0;
  };
  const total = pick('total_tokens', 'totalTokens');
  if (total) return total;
  return (
    pick('prompt_tokens', 'input_tokens', 'promptTokens', 'inputTokens') +
    pick('completion_tokens', 'output_tokens', 'completionTokens', 'outputTokens')
  );
}

/**
 * 造一个「带着工具调一次模型」的函数（给 agent 循环用）。
 *
 * ## 为什么要单独一个文件
 *
 * 请求体的拼法必须只有一份：只发一个 token 字段、空的 `tools` 不发、
 * think 参数怎么处理。各写一份的话，改了一处忘了另一处，
 * 症状是「工具参数莫名其妙坏了」，极难查。
 *
 * 差别只有一处，由参数控制：token 下限（agent 要 2048，普通对话按 800）。
 */
export function createModelCaller({ fetchImpl = fetch, minMaxTokens = 0, onTrace = null } = {}) {
  return async function callModel(
    { system = '', messages = [], tools = [], onDelta = null, signal = null } = {},
    config = {}
  ) {
    // 缺省时按 800 兜底（与 llm/openai.js 一致）：
    // 少了它，`Number(undefined) || 0` 会算出 0——而 0 是「合法数字」，
    // 于是真的发出去 max_tokens: 0，服务端会当成「一个字也不许说」。
    const wanted = Number(config.maxTokens);
    const base = Number.isFinite(wanted) && wanted > 0 ? wanted : 800;
    const reqMessages = [{ role: 'system', content: system }, ...messages];
    const request = {
      model: config.model,
      temperature: config.temperature,
      maxTokens: Math.max(base, minMaxTokens),
      maxTokensField: config.maxTokensField,
      think: config.think,
      toolsCount: Array.isArray(tools) ? tools.length : 0,
      messages: reqMessages,
      tools,
      baseUrls: config.baseUrls,
    };
    const startedAt = Date.now();
    try {
      const result = await chatCompletionStreamWithProbe(
        {
          apiKey: config.apiKey,
          model: config.model,
          messages: reqMessages,
          temperature: config.temperature,
          maxTokens: Math.max(base, minMaxTokens),
          maxTokensField: config.maxTokensField,
          // think 模式：模型先思考再回答（关着时只是一个「不要思考」）。
          think: config.think,
          tools,
        },
        { fetchImpl, baseUrls: config.baseUrls, signal, onDelta }
      );
      try {
        await onTrace?.({
          type: 'llm.call',
          ok: true,
          durationMs: Date.now() - startedAt,
          request,
          response: {
            text: result.text,
            toolCalls: result.toolCalls,
            baseUrl: result.baseUrl,
            thinkUnsupported: Boolean(result.thinkUnsupported),
            usage: result.usage || null,
          },
        });
      } catch {}
      return {
        text: result.text,
        toolCalls: result.toolCalls,
        baseUrl: result.baseUrl,
        // **用量要带出去**：不带走的话，外头（循环、看板）
        // 就没法知道这件事花了多少 token，也就没法卡预算。
        usage: result.usage || null,
      };
    } catch (err) {
      try {
        await onTrace?.({
          type: 'llm.call',
          ok: false,
          durationMs: Date.now() - startedAt,
          request,
          error: {
            message: String(err?.message || err),
            code: err?.code || '',
            status: err?.status || null,
            body: err?.body || '',
          },
        });
      } catch {}
      throw err;
    }
  };
}
