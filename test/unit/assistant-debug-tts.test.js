import test from 'node:test';
import assert from 'node:assert/strict';

import { debugTts } from '../../src/main/assistant/debug/tts.js';

/**
 * 调试台的语音试听。
 *
 * 盯的是**不改用户的设置**：试听用的是草稿参数，
 * `state.tts` 一个字段都不能被它动到。
 */

/** 假接口：回一段 hex 音频。 */
function okFetch(bytes) {
  return async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      base_resp: { status_code: 0, status_msg: 'success' },
      data: { audio: Buffer.from(bytes).toString('hex') },
      extra_info: { audio_length: 1200, audio_format: 'mp3' },
      trace_id: 'trace-1',
    }),
  });
}

const BASE = {
  apiKey: 'sk-test',
  text: '你好',
  voiceId: 'female-shaonv',
  model: 'speech-02-hd',
  hosts: ['https://tts.test'],
  fetchImpl: okFetch([1, 2, 3, 4]),
};

test('没有文本时不合成', async () => {
  const result = await debugTts({ ...BASE, text: '  ' });
  assert.equal(result.ok, false);
  assert.equal(result.error.message, '没内容');
});

test('没有 API Key 时明确说出来', async () => {
  const result = await debugTts({ ...BASE, apiKey: '' });
  assert.equal(result.ok, false);
  assert.match(result.error.message, /API Key/);
});

test('试听成功时回传音频字节与元信息', async () => {
  const result = await debugTts({ ...BASE });
  assert.equal(result.ok, true);
  assert.equal(Buffer.from(result.audioBase64, 'base64').length, 4);
  assert.equal(result.mime, 'audio/mpeg');
  assert.equal(result.traceId, 'trace-1');
  assert.equal(result.durationMs, 1200);
  assert.ok(result.elapsedMs >= 0);
});

test('接口报错时回传错误原文', async () => {
  const result = await debugTts({
    ...BASE,
    fetchImpl: async () => ({
      ok: false,
      status: 500,
      text: async () => '服务器炸了',
    }),
  });
  assert.equal(result.ok, false);
  assert.match(result.error.message, /HTTP 500/);
});
