/**
 * 打卡时抽的一句话。
 *
 * 每条带出处；配图是在线免费图源里那天的图。
 * 打卡那一刻抽到的这一条会被存进成长数据，
 * 日历里点回那一天时看到的还是它。
 */

import { cardImageUrl } from './cardImage.js';

/** 打卡语录池。 */
export const QUOTES = Object.freeze([
  { text: '我们都在阴沟里，但仍有人仰望星空。', source: '王尔德《温夫人的扇子》' },
  { text: '生活不止眼前的苟且，还有诗和远方。', source: '高晓松' },
  { text: '你要做一个不动声色的大人了，不准情绪化，不准偷偷想念。', source: '村上春树' },
  { text: '所有的大人都曾经是小孩，虽然只有少数人记得。', source: '圣埃克苏佩里《小王子》' },
  { text: '重要的东西，用眼睛是看不见的。', source: '圣埃克苏佩里《小王子》' },
  { text: '明天又是新的一天。', source: '《绿皮书》' },
  { text: '生活就像一盒巧克力，你永远不知道下一颗是什么味道。', source: '《阿甘正传》' },
  { text: '妈妈说，要往前走，就得先忘掉过去。', source: '《阿甘正传》' },
  { text: '如果有一天你回头看，会发现其实你并不怕。', source: '《绿皮书》' },
  { text: '别让任何人告诉你该成为什么样子。', source: '《海洋奇缘》' },
  { text: '天空一无所有，为何给我安慰。', source: '海子《黑夜的献诗》' },
  { text: '面朝大海，春暖花开。', source: '海子' },
  { text: '一去二三里，烟村四五家。', source: '邵雍《村居》' },
  { text: '山重水复疑无路，柳暗花明又一村。', source: '陆游《游山西村》' },
  { text: '行到水穷处，坐看云起时。', source: '王维《终南别业》' },
  { text: '采菊东篱下，悠然见南山。', source: '陶渊明《饮酒》' },
  { text: '长风破浪会有时，直挂云帆济沧海。', source: '李白《行路难》' },
  { text: '天生我材必有用，千金散尽还复来。', source: '李白《将进酒》' },
  { text: '愿得此身长报国，何须生入玉门关。', source: '戴叔伦《塞上曲》' },
  { text: '博观而约取，厚积而薄发。', source: '苏轼' },
  { text: '不以物喜，不以己悲。', source: '范仲淹《岳阳楼记》' },
  { text: '路漫漫其修远兮，吾将上下而求索。', source: '屈原《离骚》' },
  { text: '你所浪费的今天，是昨天死去的人奢望的明天。', source: '《平凡的世界》' },
  { text: '愿你在被打击时，记起你的珍贵，抵抗恶意。', source: '刘瑜《送你一朵小红花》' },
  { text: '世界上只有一种真正的英雄主义，那就是在认清生活真相后依然热爱生活。', source: '罗曼·罗兰' },
  { text: '一个人只要知道自己去哪里，全世界都会为他让路。', source: '爱默生' },
  { text: '生活是一场旅行，不是一场竞赛。', source: '佚名' },
  { text: '你今天的努力，是幸运的伏笔。', source: '佚名' },
  { text: '慢慢来，比较快。', source: '佚名' },
  { text: '把每一天当作一件作品来完成。', source: '佚名' },
  { text: '知之者不如好之者，好之者不如乐之者。', source: '《论语·雍也》' },
  { text: '桃李春风一杯酒，江湖夜雨十年灯。', source: '黄庭坚《寄黄几复》' },
]);

/**
 * 抽一条。
 *
 * `random` 可以传进去，方便测试里定住结果。
 * `day` 是那天的日期键（'YYYY-MM-DD'）：配图是那天的在线图。
 */
export function pickQuote(random = Math.random, day = '') {
  const i = Math.min(QUOTES.length - 1, Math.max(0, Math.floor(Number(random()) * QUOTES.length)));
  return { ...QUOTES[i], image: cardImageUrl(day) };
}
