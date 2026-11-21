import { chatCompletionStreamWithProbe } from '../llm/openai.js';
import { createStreamSplitter, parseReply } from './prompt.js';

/**
 * 后端 #1：普通的大模型聊天。
 *
 * 「普通」的意思是：**一次调用、一段回复、没有工具、没有多步**。
 * 将来做 agent 形态时，它就是「零个工具、一步」的那种 agent——
 * 上层（气泡、历史、情绪、插件）分不出两者的区别。
 *
 * 这一层做两件事：
 * 1. 把「正文 + 元数据」的整段回复拆开（见 prompt.js 的说明）；
 * 2. 把正文**逐段**交给 `ctx.onDelta`，气泡那边就能逐字显示。
 */
export function createPlainBackend({ fetchImpl = fetch, onTrace = null } = {}) {
  return {
    id: 'chat',
    label: '普通对话',

    async chat(ctx) {
      const { system, messages, config = {}, onDelta } = ctx;
      const splitter = createStreamSplitter();
      const reqMessages = [{ role: 'system', content: system }, ...(messages || [])];
      const request = {
        model: config.model,
        temperature: config.temperature,
        maxTokens: config.maxTokens,
        maxTokensField: config.maxTokensField,
        think: config.think,
        messages: reqMessages,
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
            maxTokens: config.maxTokens,
            maxTokensField: config.maxTokensField,
            // think 模式：模型先思考再回答（关着时只是一个「不要思考」）。
            think: config.think,
          },
          {
            fetchImpl,
            baseUrls: config.baseUrls,
            // 取消信号：**要传**。
            // 不传的话这一轮没法停——新一轮对话取代旧的时，
            // 旧的请求还在烧 token 直到超时。
            signal: ctx.signal,
            onDelta: (delta) => {
              // 只有「该显示的那部分」才往外送：元数据不能漏进气泡。
              const out = splitter.push(delta);
              if (out) onDelta?.(out);
            },
          }
        );

        // 流结束了：把尾巴也吐出来（短回复常常全在尾巴里）。
        const tail = splitter.finish();
        if (tail) onDelta?.(tail);

        try {
          await onTrace?.({
            type: 'llm.call',
            ok: true,
            durationMs: Date.now() - startedAt,
            trigger: ctx.trigger || '',
            source: 'plain',
            callGroupId: String(ctx.callGroupId || ''),
            request,
            response: { text: result.text, baseUrl: result.baseUrl, usage: result.usage || null },
          });
        } catch {}
        return { ...parseReply(result.text), baseUrl: result.baseUrl, steps: 1 };
      } catch (err) {
        try {
          await onTrace?.({
            type: 'llm.call',
            ok: false,
            durationMs: Date.now() - startedAt,
            trigger: ctx.trigger || '',
            source: 'plain',
            callGroupId: String(ctx.callGroupId || ''),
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
    },
  };
}
