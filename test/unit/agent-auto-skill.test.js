import test from 'node:test';
import assert from 'node:assert/strict';

import { createAgentBackend } from '../../src/main/assistant/chat/agent.js';

/**
 * 沾边的技能：**宿主替模型打开**。
 *
 * ## 为什么
 *
 * 「有插件工具就别自己造」写进提示词是不够的：
 * 模型手上没有那个插件的动作，它就只能自己去抓一遍
 * （前一次定时任务就是这么白烧光步数的）。
 *
 * 而让它自己先读说明书是要花一步的——那一步常常就没花在正事上。
 * 所以：用户的话里出现了技能的关键词，宿主直接把说明书给它，
 * 顺便把那个插件的动作放进工具表。
 */

/** 一个能列工具的假表。 */
function fakeRegistry(tools = []) {
  const map = new Map(tools.map((t) => [t.name, t]));
  return { get: (n) => map.get(n) || null, list: () => [...map.values()] };
}

/** 一句「说点什么」的响应。 */
function say(text) {
  return { choices: [{ message: { content: text } }] };
}

/** 一个假接口。 */
function fakeFetch(responses) {
  const calls = [];
  let i = 0;
  const fetchImpl = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    const res = responses[Math.min(i, responses.length - 1)];
    i += 1;
    return new Response(JSON.stringify(res), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { calls, fetchImpl };
}

const CONFIG = {
  apiKey: 'k',
  baseUrls: ['http://stub/v1'],
  model: 'stub-model',
  temperature: 0.7,
  maxTokens: 800,
  maxTokensField: 'max_tokens',
};

/** 插件的工具：owner 是插件 id（读过说明书才进请求）。 */
function pluginTool() {
  return {
    name: 'frontier.github',
    label: 'GitHub 热门',
    description: '查 GitHub Trending 热门仓库',
    parameters: { type: 'object', properties: {} },
    risk: 'read',
    owner: 'frontier',
    run: async () => ({ text: '热门仓库' }),
  };
}

/** 插件的技能：关键词沾边就自动打开。 */
function frontierSkill() {
  return {
    name: 'frontier',
    description: '查 GitHub 热门项目与 AI 资讯',
    owner: 'frontier',
    keywords: ['github', '热门'],
    actions: ['frontier.github'],
    read: async () => '正文：用 frontier.github 查热门仓库，别自己抓网页。',
  };
}

test('自动打开：用户的话沾边，说明书直接进提示词', async () => {
  const { calls, fetchImpl } = fakeFetch([say('好了。')]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => fakeRegistry([pluginTool()]),
    getSkills: () => [frontierSkill()],
  });
  await backend.chat({
    messages: [{ role: 'user', content: '汇总今天的 GitHub 热门项目' }],
    config: CONFIG,
  });
  const system = calls[0].body.messages[0].content;
  assert.match(system, /frontier\.github 查热门仓库/, '说明书正文没进提示词');
  assert.match(system, /已经读过的说明书/);
});

test('自动打开：插件的动作随之进了工具表', async () => {
  const { calls, fetchImpl } = fakeFetch([say('好了。')]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => fakeRegistry([pluginTool()]),
    getSkills: () => [frontierSkill()],
  });
  await backend.chat({
    messages: [{ role: 'user', content: '汇总今天的 GitHub 热门项目' }],
    config: CONFIG,
  });
  const names = (calls[0].body.tools || []).map((t) => t.function.name);
  assert.ok(names.includes('frontier.github'), `工具表里没有：${names.join('、')}`);
});

test('不沾边：不自动打开，动作也不进工具表', async () => {
  const { calls, fetchImpl } = fakeFetch([say('好了。')]);
  const backend = createAgentBackend({
    fetchImpl,
    getTools: () => fakeRegistry([pluginTool()]),
    getSkills: () => [frontierSkill()],
  });
  await backend.chat({
    messages: [{ role: 'user', content: '把桌面的截图整理一下' }],
    config: CONFIG,
  });
  const system = calls[0].body.messages[0].content;
  assert.ok(!system.includes('别自己抓网页'), '不沾边却把说明书塞进去了');
  const names = (calls[0].body.tools || []).map((t) => t.function.name);
  assert.ok(!names.includes('frontier.github'));
});
