import { synthesizeWithProbe } from '../tts/minimax.js';

/**
 * 调试台的一次性语音合成。
 *
 * 用的是**草稿参数**（音色、语速、音高、音量），
 * 不碰 `state.tts`——试听不该改用户的桌宠。
 *
 * 音频以 base64 回传：跨进程时字符串最稳，
 * 页面拿到后自己转成 Blob 播放。
 */
export async function debugTts({
  text = '',
  voiceId = '',
  model = 'speech-02-hd',
  speed = 1,
  vol = 1,
  pitch = 0,
  apiKey = '',
  fetchImpl = fetch,
  hosts = [],
} = {}) {
  const content = String(text || '').trim();
  if (!content) return fail('没内容');
  if (!apiKey) return fail('还没配 API Key（去设置里填）');

  const startedAt = Date.now();
  try {
    const result = await synthesizeWithProbe(
      { text: content, apiKey, voiceId, model, speed, vol, pitch },
      { fetchImpl, hosts }
    );
    return {
      ok: true,
      audioBase64: Buffer.from(result.audio || []).toString('base64'),
      mime: toMime(result.mime),
      durationMs: Number.isFinite(result.durationMs) ? result.durationMs : null,
      traceId: String(result.traceId || ''),
      elapsedMs: Date.now() - startedAt,
      host: String(result.host || ''),
    };
  } catch (err) {
    return {
      ok: false,
      elapsedMs: Date.now() - startedAt,
      error: {
        message: String(err?.message || err),
        code: err?.code === undefined || err?.code === null ? '' : String(err.code),
        body: String(err?.body || ''),
      },
    };
  }
}

/** 接口给的是格式名（mp3），页面要的是 MIME 类型。 */
function toMime(format) {
  const name = String(format || '').toLowerCase();
  if (!name || name === 'mp3') return 'audio/mpeg';
  if (name.includes('/')) return name;
  return `audio/${name}`;
}

/** 一次失败：形状与成功时一样，页面不用分两种渲染。 */
function fail(message) {
  return {
    ok: false,
    elapsedMs: 0,
    error: { message, code: '', body: '' },
  };
}
