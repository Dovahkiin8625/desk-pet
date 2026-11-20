import test from 'node:test';
import assert from 'node:assert/strict';

import {
  llmBase,
  ttsBase,
  toNumber,
  effectiveVoiceId,
  decodeAudioBytes,
  llmResultView,
  ttsResultView,
  errorText,
} from '../../plugins/debug-console/lib/page.js';

test('llmBase 取快照里的当前生效值', () => {
  const base = llmBase({ llm: { model: 'm1', baseUrl: 'u1', temperature: 0.3, maxTokens: 900 } });
  assert.equal(base.model, 'm1');
  assert.equal(base.baseUrl, 'u1');
  assert.equal(base.temperature, 0.3);
  assert.equal(base.maxTokens, 900);
  assert.equal(base.system, '');
});

test('ttsBase 取快照里的当前生效值', () => {
  const base = ttsBase({ tts: { voiceId: 'v1', speed: 1.2, vol: 0.8, pitch: -2, model: 'speech-02-hd' } });
  assert.equal(base.voiceId, 'v1');
  assert.equal(base.speed, 1.2);
  assert.equal(base.vol, 0.8);
  assert.equal(base.pitch, -2);
  assert.equal(base.model, 'speech-02-hd');
});

test('toNumber 空值退回兜底', () => {
  assert.equal(toNumber('0.7', 1), 0.7);
  assert.equal(toNumber('', 1), 1);
  assert.equal(toNumber('abc', 1), 1);
});

test('effectiveVoiceId 自定义 id 优先', () => {
  assert.equal(effectiveVoiceId({ voiceCustom: ' custom-id ', voiceId: 'pick' }), 'custom-id');
  assert.equal(effectiveVoiceId({ voiceCustom: '', voiceId: 'pick' }), 'pick');
});

test('decodeAudioBytes 把 base64 还原成字节', () => {
  const bytes = decodeAudioBytes(btoa('abc'));
  assert.equal(bytes.length, 3);
  assert.deepEqual([...bytes], [97, 98, 99]);
  assert.equal(decodeAudioBytes('').length, 0);
});

test('llmResultView 挑出错误信息', () => {
  const view = llmResultView({ ok: false, error: { message: '没配 Key', code: 'nokey', status: 401, body: 'x' } });
  assert.equal(view.ok, false);
  assert.equal(view.error.message, '没配 Key');
  assert.equal(view.error.code, 'nokey');
  assert.equal(view.error.status, 401);
  assert.equal(llmResultView({ ok: true, text: 'hi' }).error, null);
});

test('llmResultView 挑出错误信息', () => {
  const view = llmResultView({ ok: false, error: '未就绪' });
  assert.equal(view.error.message, '未就绪');
});

test('ttsResultView 挑出播放信息', () => {
  const view = ttsResultView({ ok: true, audioBase64: 'AAA', mime: 'audio/mpeg', durationMs: 1200, traceId: 't1', elapsedMs: 300, host: 'h' });
  assert.equal(view.audioBase64, 'AAA');
  assert.equal(view.mime, 'audio/mpeg');
  assert.equal(view.durationMs, 1200);
  assert.equal(view.traceId, 't1');
  assert.equal(ttsResultView({ ok: false, error: { message: '没配 Key' } }).error.message, '没配 Key');
});

test('errorText 两种形状都能读出一句话', () => {
  assert.equal(errorText('未就绪'), '未就绪');
  assert.equal(errorText({ message: '没配 Key' }), '没配 Key');
  assert.equal(errorText(null), '');
});
