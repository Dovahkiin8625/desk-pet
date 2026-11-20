import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LLM_KEYS,
  TTS_KEYS,
  makeDraft,
  mergeDraft,
  resetDraft,
  diffDraft,
} from '../../plugins/debug-console/lib/drafts.js';
import {
  filterEvents,
  sortEventsDesc,
  collectTypes,
  toExportJson,
} from '../../plugins/debug-console/lib/events.js';
import { fieldsFromSchema, argsFromInputs } from '../../plugins/debug-console/lib/schema.js';
import { searchText, makeSearchIndex } from '../../plugins/debug-console/lib/events.js';

/**
 * 调试台的纯函数层。
 *
 * 这一层不碰宿主也不碰 DOM：草稿的合并与还原、事件的过滤与搜索、
 * schema 到表单的转换——都能单独测。
 */

const LLM_BASE = {
  model: 'm1',
  baseUrl: 'https://a/v1',
  temperature: 0.7,
  maxTokens: 800,
  system: '',
  prompt: '',
};

const TTS_BASE = {
  text: '',
  voiceId: 'female-shaonv',
  speed: 1,
  vol: 1,
  pitch: 0,
  model: 'speech-02-hd',
};

test('makeDraft 复制一份，不与底稿共享引用', () => {
  const draft = makeDraft(LLM_BASE);
  draft.temperature = 0.1;
  assert.equal(LLM_BASE.temperature, 0.7);
});

test('mergeDraft 不改入参', () => {
  const draft = makeDraft(LLM_BASE);
  const before = { ...draft };
  const next = mergeDraft(draft, { temperature: 0.2 });
  assert.deepEqual(draft, before);
  assert.equal(next.temperature, 0.2);
});

test('mergeDraft 忽略白名单外的键', () => {
  const next = mergeDraft(makeDraft(LLM_BASE), { evil: 'x', temperature: 0.3 });
  assert.equal(next.evil, undefined);
  assert.equal(next.temperature, 0.3);
});

test('还原回到当前生效值', () => {
  const draft = mergeDraft(makeDraft(LLM_BASE), { temperature: 0.1 });
  const fresh = { ...LLM_BASE, temperature: 0.9 };
  const reset = resetDraft(fresh);
  assert.equal(reset.temperature, 0.9);
  assert.equal(draft.temperature, 0.1);
});

test('diffDraft 只列有差异的字段', () => {
  const base = makeDraft(LLM_BASE);
  const draft = mergeDraft(base, { temperature: 0.2 });
  const diff = diffDraft(base, draft);
  assert.equal(diff.length, 1);
  assert.equal(diff[0].key, 'temperature');
  assert.equal(diff[0].from, 0.7);
  assert.equal(diff[0].to, 0.2);
});

test('diffDraft 对语音草稿列出变了的两项', () => {
  const base = makeDraft(TTS_BASE);
  const draft = mergeDraft(base, { voiceId: 'other', speed: 1.2 });
  const diff = diffDraft(base, draft);
  assert.equal(diff.length, 2);
  assert.deepEqual(diff.map((d) => d.key).sort(), ['speed', 'voiceId']);
});

test('LLM 与语音的键互不串味', () => {
  assert.ok(LLM_KEYS.includes('temperature'));
  assert.ok(!LLM_KEYS.includes('voiceId'));
  assert.ok(TTS_KEYS.includes('voiceId'));
  assert.ok(!TTS_KEYS.includes('temperature'));
});

const EVENTS = [
  { id: '1', ts: 10, type: 'llm.call', summary: '一次调用', detail: 'alpha' },
  { id: '2', ts: 20, type: 'llm.call.error', summary: '炸了', detail: 'beta' },
  { id: '3', ts: 30, type: 'user.input', summary: '你好', detail: 'gamma' },
];

test('事件按 type 前缀过滤', () => {
  const hit = filterEvents(EVENTS, { types: ['llm.call'] });
  assert.equal(hit.length, 2);
  assert.equal(filterEvents(EVENTS, { types: ['llm'] }).length, 2);
  assert.equal(filterEvents(EVENTS, { types: ['user'] }).length, 1);
});

test('types 为空时不过滤类型', () => {
  assert.equal(filterEvents(EVENTS, { types: [] }).length, 3);
  assert.equal(filterEvents(EVENTS, {}).length, 3);
});

test('事件搜索是对序列化文本的子串匹配', () => {
  assert.equal(filterEvents(EVENTS, { search: 'beta' }).length, 1);
  assert.equal(filterEvents(EVENTS, { search: 'BETA' }).length, 1);
  assert.equal(filterEvents(EVENTS, { search: 'nope' }).length, 0);
});

test('事件过滤在两千条上照样对', () => {
  const many = Array.from({ length: 2000 }, (_, i) => ({
    id: String(i),
    ts: i,
    type: i % 2 === 0 ? 'llm.call' : 'user.input',
  }));
  const hit = filterEvents(many, { types: ['llm.call'] });
  assert.equal(hit.length, 1000);
});

test('事件倒序排，最新的在前', () => {
  const sorted = sortEventsDesc(EVENTS);
  assert.deepEqual(sorted.map((e) => e.id), ['3', '2', '1']);
  assert.deepEqual(EVENTS.map((e) => e.id), ['1', '2', '3']);
});

test('类型清单去重并升序', () => {
  assert.deepEqual(collectTypes(EVENTS), ['llm.call', 'llm.call.error', 'user.input']);
});

test('导出是能重新解析的 JSON', () => {
  const text = toExportJson(EVENTS);
  const parsed = JSON.parse(text);
  assert.equal(parsed.count, 3);
  assert.equal(parsed.items.length, 3);
});

test('导出不缩进时还是能重新解析', () => {
  const text = toExportJson(EVENTS, { pretty: false });
  assert.equal(text.includes('\n'), false);
  assert.equal(JSON.parse(text).items.length, 3);
});

test('导出两千条不截断', () => {
  const many = Array.from({ length: 2000 }, (_, i) => ({ id: String(i), ts: i }));
  const parsed = JSON.parse(toExportJson(many, { pretty: false }));
  assert.equal(parsed.count, 2000);
  assert.equal(parsed.items.length, 2000);
});

test('schema 转成表单字段', () => {
  const fields = fieldsFromSchema({
    type: 'object',
    properties: {
      a: { type: 'number' },
      b: { type: 'boolean' },
      c: { enum: ['x', 'y'] },
      d: { type: 'string' },
    },
    required: ['a'],
  });
  assert.deepEqual(fields.map((f) => f.key), ['a', 'b', 'c', 'd']);
  assert.deepEqual(fields.map((f) => f.type), ['number', 'boolean', 'enum', 'string']);
  assert.deepEqual(fields[2].enumValues, ['x', 'y']);
  assert.equal(fields[0].required, true);
  assert.equal(fields[1].required, false);
});

test('schema 不认识时退化成 JSON 文本框', () => {
  const fields = fieldsFromSchema({
    type: 'object',
    properties: { weird: { type: 'array' } },
  });
  assert.equal(fields[0].type, 'json');
});

test('没有 schema 时没有字段', () => {
  assert.deepEqual(fieldsFromSchema(null), []);
  assert.deepEqual(fieldsFromSchema({ type: 'object' }), []);
});

test('json 参数留在自己的键下', () => {
  const args = argsFromInputs([
    { key: 'filter', type: 'json', value: '{"tag":"x"}' },
  ]);
  assert.deepEqual(args, { filter: { tag: 'x' } });
});

test('json 参数解析不了就当字符串原样送出去', () => {
  const args = argsFromInputs([{ key: 'filter', type: 'json', value: '{坏' }]);
  assert.deepEqual(args, { filter: '{坏' });
});

test('空的数字参数不带进参数里', () => {
  const args = argsFromInputs([
    { key: 'limit', type: 'number', value: '' },
    { key: 'timeout', type: 'number', value: '  ' },
    { key: 'count', type: 'number', value: '5' },
  ]);
  assert.deepEqual(args, { count: 5 });
});

test('布尔参数按勾选状态送出去', () => {
  const args = argsFromInputs([
    { key: 'dry', type: 'boolean', value: 'on', checked: false },
    { key: 'force', type: 'boolean', value: 'on', checked: true },
  ]);
  assert.deepEqual(args, { dry: false, force: true });
});

test('空字符串参数也省略', () => {
  const args = argsFromInputs([{ key: 'path', type: 'string', value: '' }]);
  assert.deepEqual(args, {});
});

test('搜索索引把事件变成小写文本', () => {
  assert.equal(searchText({ id: '1', type: 'LLM.Call' }), '{"id":"1","type":"llm.call"}');
});

test('搜索索引按 id 取文本', () => {
  const index = makeSearchIndex(EVENTS);
  assert.equal(index.get('2').includes('beta'), true);
  assert.equal(index.get('9'), undefined);
});
