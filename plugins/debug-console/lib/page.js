/**
 * 页面侧要用的纯函数。
 *
 * DOM 那部分不好在 node 里测，所以能拿出来的都拿到这里。
 */

/** 从快照里取 LLM 的当前生效值。 */
export function llmBase(snap) {
  const llm = snap?.llm || {};
  return {
    model: String(llm.model || ''),
    baseUrl: String(llm.baseUrl || ''),
    temperature: Number(llm.temperature ?? 0),
    maxTokens: Number(llm.maxTokens ?? 0),
    system: '',
    prompt: '',
  };
}

/** 从快照里取语音的当前生效值。 */
export function ttsBase(snap) {
  const tts = snap?.tts || {};
  return {
    text: '',
    voiceId: String(tts.voiceId || ''),
    speed: Number(tts.speed ?? 1),
    vol: Number(tts.vol ?? 1),
    pitch: Number(tts.pitch ?? 0),
    model: String(tts.model || ''),
  };
}

/** 输入框里的数字。空了就用兜底值。 */
export function toNumber(value, fallback) {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  const n = Number(text);
  return Number.isFinite(n) ? n : fallback;
}

/** 自定义音色 id 优先，没填就用下拉框选的。 */
export function effectiveVoiceId(draft) {
  const custom = String(draft?.voiceCustom || '').trim();
  if (custom) return custom;
  return String(draft?.voiceId || '').trim();
}

/** base64 音频 → 字节。 */
export function decodeAudioBytes(base64) {
  const text = String(base64 || '');
  if (!text) return new Uint8Array(0);
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** 错误有两种形状：动作失败给的是一句话，试跑失败给的是一个对象。 */
function errorView(error) {
  if (!error) return null;
  if (typeof error === 'string') return { message: error, code: '', status: 0, body: '' };
  return {
    message: String(error.message || ''),
    code: String(error.code || ''),
    status: Number(error.status || 0),
    body: String(error.body || ''),
  };
}

/** 错误的一句话。 */
export function errorText(error) {
  const view = errorView(error);
  return view ? view.message : '';
}

/** LLM 试跑结果的形状，页面照着画。 */
export function llmResultView(result) {
  const res = result || {};
  const error = errorView(res.error);
  return {
    ok: Boolean(res.ok),
    error,
    durationMs: Number(res.durationMs || 0),
    model: String(res.request?.model || ''),
    request: res.request || null,
    response: res.response ?? null,
  };
}

/** 语音试听结果的形状，页面照着画。 */
export function ttsResultView(result) {
  const res = result || {};
  return {
    ok: Boolean(res.ok),
    error: errorView(res.error),
    durationMs: Number(res.durationMs || 0),
    elapsedMs: Number(res.elapsedMs || 0),
    traceId: String(res.traceId || ''),
    host: String(res.host || ''),
    mime: String(res.mime || ''),
    audioBase64: String(res.audioBase64 || ''),
  };
}
