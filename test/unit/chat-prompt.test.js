// 系统提示词与回复解析的单元测试（时间锚点 + 开头时间标记）。
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildSystemPrompt,
  buildPetSystemPrompt,
  createStreamSplitter,
  nowLine,
  parseReply,
  stripLeadingTimePrefix,
  buildChatMessages,
  stripAnswerLike,
} from '../../src/main/assistant/chat/prompt.js';
import { buildAgentSystemPrompt } from '../../src/main/assistant/agent/prompt.js';
import { dayPeriod } from '../../src/main/assistant/clock.js';

/** 固定一个周日的下午。 */
const AFTERNOON = new Date('2026-11-15T15:42:00');

test('dayPeriod：时段说法按小时划分', () => {
  assert.equal(dayPeriod(new Date('2026-11-15T03:00:00')), '深夜');
  assert.equal(dayPeriod(new Date('2026-11-15T08:00:00')), '早上');
  assert.equal(dayPeriod(new Date('2026-11-15T10:00:00')), '上午');
  assert.equal(dayPeriod(new Date('2026-11-15T12:00:00')), '中午');
  assert.equal(dayPeriod(new Date('2026-11-15T15:00:00')), '下午');
  assert.equal(dayPeriod(new Date('2026-11-15T18:00:00')), '傍晚');
  assert.equal(dayPeriod(new Date('2026-11-15T21:00:00')), '晚上');
  assert.equal(dayPeriod(new Date('2026-11-15T23:00:00')), '深夜');
});

test('nowLine：直接写出时段词与星期', () => {
  const line = nowLine(AFTERNOON);
  assert.match(line, /2026 年 11 月 15 日/);
  assert.match(line, /星期日/);
  assert.match(line, /下午 15:42/);
});

test('buildSystemPrompt：时间那一行带时段词', () => {
  const system = buildSystemPrompt({ now: AFTERNOON });
  assert.match(system, /下午 15:42/);
});

test('buildAgentSystemPrompt：时间那一行带时段词', () => {
  const system = buildAgentSystemPrompt({ now: AFTERNOON });
  assert.match(system, /下午 15:42/);
});

test('stripLeadingTimePrefix：去掉模型抄进来的「[N 分钟前]」', () => {
  assert.equal(stripLeadingTimePrefix('[31 分钟前] 夜深啦'), '夜深啦');
  assert.equal(stripLeadingTimePrefix('[刚刚] 你好'), '你好');
  assert.equal(stripLeadingTimePrefix('[2 小时前] 在吗'), '在吗');
  assert.equal(stripLeadingTimePrefix('[3 天前] 在吗'), '在吗');
  assert.equal(stripLeadingTimePrefix('没有前缀'), '没有前缀');
});

test('parseReply：开头的时间标记不进正文', () => {
  const parsed = parseReply('[31 分钟前] 夜深啦，早点睡喵\n\n<<META>>{"emotion":"tired","mood":0,"memories":[]}');
  assert.equal(parsed.text, '夜深啦，早点睡喵');
  assert.equal(parsed.emotion, 'tired');
});

test('parseReply：action 读出来，缺省为空串', () => {
  const withAction = parseReply('笑一个<<META>>{"emotion":"happy","mood":5,"action":"laugh","memories":[]}');
  assert.equal(withAction.action, 'laugh');
  const without = parseReply('笑一个<<META>>{"emotion":"happy","mood":5,"memories":[]}');
  assert.equal(without.action, '');
  // 非法形态：不是字符串就丢掉。
  const bogus = parseReply('笑一个<<META>>{"emotion":"happy","mood":5,"action":42,"memories":[]}');
  assert.equal(bogus.action, '');
});

test('buildAgentSystemPrompt：clip 清单带进提示词，点播契约也写进 META 说明', () => {
  const system = buildAgentSystemPrompt({
    clips: [
      { id: 'sleepy', label: '犯困打瞌睡', category: 'emotion' },
      { id: 'dance-1', label: '跳舞', category: 'action' },
    ],
  });
  assert.match(system, /你能做出的动作/);
  assert.match(system, /sleepy=犯困打瞌睡/);
  assert.match(system, /dance-1=跳舞/);
  assert.match(system, /"action"/);
});

test('buildSystemPrompt：clip 清单带进提示词', () => {
  const system = buildSystemPrompt({
    clips: [{ id: 'greet', label: '挥手打招呼', category: 'action' }],
  });
  assert.match(system, /greet=挥手打招呼/);
});

test('buildChatMessages：ambient 触发要交代清楚这是它自己的时刻', () => {
  const messages = buildChatMessages({ history: [], trigger: 'ambient', now: AFTERNOON });
  assert.match(messages.at(-1).content, /看了看四周/);
  assert.match(messages.at(-1).content, /没想好就什么都别说/);
});

test('Miya 自己起头：用的是自己的系统提示词，不提工具', () => {
  const system = buildPetSystemPrompt({
    trigger: 'ambient',
    now: AFTERNOON,
    snapshot: ['在专注，还剩 12:00'],
  });
  assert.match(system, /此刻正在发生的事/);
  assert.match(system, /在专注，还剩 12:00/);
  assert.match(system, /一个字都不说/, '自发反应要允许整轮沉默');
  assert.doesNotMatch(system, /工具/);
});

test('Miya 自己起头：提示词比普通对话短', () => {
  const snapshot = ['在专注，还剩 12:00'];
  const chat = buildSystemPrompt({ now: AFTERNOON, snapshot });
  const pet = buildPetSystemPrompt({ trigger: 'proactive', now: AFTERNOON, snapshot });
  assert.ok(pet.length < chat.length, `搭话提示词 ${pet.length} 应短于普通对话 ${chat.length}`);
});

test('Miya 自己起头：历史只留最近几条', () => {
  const history = Array.from({ length: 10 }, (_, i) => ({
    id: String(i),
    role: 'user',
    kind: 'user',
    text: `第${i}句`,
  }));
  const messages = buildChatMessages({
    history,
    trigger: 'proactive',
    now: AFTERNOON,
    historyLimit: 4,
  });
  // 4 条历史 + 1 条触发语。
  assert.equal(messages.length, 5);
  assert.match(messages[0].content, /第6句/);
});

test('createStreamSplitter：标记跨 chunk 也能认出来', () => {
  const splitter = createStreamSplitter();
  let out = '';
  out += splitter.push('[31 分');
  out += splitter.push('钟前] 夜深啦');
  out += splitter.push('，早点睡');
  out += splitter.finish();
  assert.equal(out, '夜深啦，早点睡');
});

test('createStreamSplitter：没有时间标记时不少字', () => {
  const splitter = createStreamSplitter();
  let out = '';
  out += splitter.push('下午好呀');
  out += splitter.push('，继续加油');
  out += splitter.finish();
  assert.equal(out, '下午好呀，继续加油');
});

test('createStreamSplitter：开头是别的括号不当成时间标记', () => {
  const splitter = createStreamSplitter();
  let out = '';
  out += splitter.push('[注] 这是正文');
  out += splitter.finish();
  assert.equal(out, '[注] 这是正文');
});

test('Miya 自己起头：告诉模型这是它开口的时刻，不是回应', () => {
  // 光给一个「（搭话）」的标记，模型会当成用户说了句什么，
  // 然后回一句「嗯？我在呢，怎么啦？」——它在应答一件没人问的事。
  const messages = buildChatMessages({ history: [], trigger: 'proactive', now: AFTERNOON });
  const last = messages[messages.length - 1];
  assert.match(last.content, /主动搭话的时刻/);
  assert.match(last.content, /此刻/);
});

test('搭话与自发反应：不许反问用户，也不许用没内容的招呼', () => {
  for (const trigger of ['proactive', 'ambient']) {
    const system = buildPetSystemPrompt({ trigger, now: AFTERNOON });
    assert.match(system, /别反问/, `${trigger} 少了反问禁令`);
    assert.match(system, /我在呢/, `${trigger} 少了招呼禁令`);
    assert.match(system, /历史里用户说过的话不是你此刻要回答的/, `${trigger} 少了历史那条`);
  }
});

test('普通对话：开口就给内容', () => {
  const system = buildSystemPrompt({ now: AFTERNOON });
  assert.match(system, /开口就给内容/);
});

test('Miya 自己起头：说成「应答」的那几句整句丢掉', () => {
  for (const text of [
    '嗯？我在呢，怎么啦？',
    '我在呢，怎么啦？',
    '怎么了？',
    '有什么事吗？',
    '嗯？',
    '我在呢，',
  ]) {
    const cleaned = stripAnswerLike(text);
    assert.equal(cleaned.dropped, true, `「${text}」该被丢掉`);
    assert.equal(cleaned.text, '');
  }
});

test('Miya 自己起头：句子里有正经内容就不动它', () => {
  const text = '怎么了？你看起来不太开心。';
  const cleaned = stripAnswerLike(text);
  assert.equal(cleaned.dropped, false);
  assert.equal(cleaned.text, text);

  const offer = stripAnswerLike('有什么需要我帮忙的吗？');
  assert.equal(offer.dropped, false, 'Miya 自己能提的不能丢');
  assert.equal(offer.text, offer.text);

  const mixed = stripAnswerLike('怎么啦？有什么需要我帮忙的吗？');
  assert.equal(mixed.dropped, false, '有正经内容的不能整句丢');
});

test('Miya 自己起头：没内容的招呼剥掉，后面的内容留下', () => {
  const greeting = stripAnswerLike('嗯？窗外的天暗下来了。');
  assert.equal(greeting.dropped, false);
  assert.equal(greeting.text, '窗外的天暗下来了。');

  const head = stripAnswerLike('我在呢，外面的雨好像停了。');
  assert.equal(head.dropped, false);
  assert.equal(head.text, '外面的雨好像停了。');
});
