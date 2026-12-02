import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createSkillRegistry,
  matchSkills,
  readSkillBody,
} from '../../src/main/assistant/agent/skills.js';

/**
 * 技能的匹配与自动打开。
 *
 * **为什么要有匹配**：模型手上没有那个插件的动作，就只能自己去抓一遍。
 * 让它自己先读说明书是要花一步的，那一步常常就没花在正事上。
 * 所以宿主替它对上：用户的话里出现了某个技能的关键词，就把说明书给它。
 */

/** 一个技能条目。 */
function skill(overrides = {}) {
  return {
    name: 'frontier',
    description: '查 GitHub 热门项目与 AI 资讯',
    owner: 'frontier',
    keywords: ['github', '热门', 'trending'],
    actions: ['frontier.github', 'frontier.news'],
    read: async () => '正文：用 frontier.github 查热门仓库。',
    ...overrides,
  };
}

test('匹配：用户的话里沾边就命中', () => {
  const hit = matchSkills([skill()], '汇总今天的 AI 新闻与 GitHub 热门项目');
  assert.equal(hit.length, 1);
  assert.equal(hit[0].name, 'frontier');
});

test('匹配：不沾边就不命中', () => {
  const hit = matchSkills([skill()], '帮我把桌面的截图整理一下');
  assert.equal(hit.length, 0);
});

test('匹配：太短的关键词不算（到处都有的词）', () => {
  const hit = matchSkills([skill({ keywords: ['ai', 'a'] })], '这是 ai 的问题');
  assert.equal(hit.length, 0, '两个字母的词到处都有，不能当信号');
});

test('匹配：全大写的缩写算（AI、GPU 这种有区分度）', () => {
  const hit = matchSkills([skill({ keywords: ['AI'] })], '最近 AI 有什么动静');
  assert.equal(hit.length, 1);
});

test('匹配：拉丁词按词算，不按子串（email 里没有 ai）', () => {
  const hit = matchSkills([skill({ keywords: ['ai'] })], '把这个 email 发出去');
  assert.equal(hit.length, 0);
});

test('读正文：末尾补一句「现在能调哪些动作」', async () => {
  const body = await readSkillBody(skill());
  assert.match(body, /frontier\.github/);
  assert.match(body, /frontier\.news/);
});

test('读正文：读不出来就是空字符串', async () => {
  const body = await readSkillBody(skill({ read: async () => '' }));
  assert.equal(body, '');
});

test('技能表：清单里带着关键词与动作名', () => {
  const registry = createSkillRegistry();
  registry.register(
    {
      name: 'frontier',
      description: '查 GitHub 热门项目',
      keywords: ['github', '热门'],
      actions: ['frontier.github'],
      read: async () => '正文',
    },
    { owner: 'frontier' }
  );
  const entry = registry.list()[0];
  assert.deepEqual(entry.keywords, ['github', '热门']);
  assert.deepEqual(entry.actions, ['frontier.github']);
  assert.equal(entry.owner, 'frontier');
});
