/**
 * 日记的提示词。
 *
 * 日记是「Miya 自己写的」：短、第一人称、只讲今天。
 * 提示词也照这个来——**越短越好**：日记每天只写一条，
 * 一次调用就是一次开销（见 docs 里的成本约定）。
 */

/**
 * 生成写日记的提示词。
 *
 * @param {object} info
 * @param {string} info.name 人设名
 * @param {number} info.level 当前等级
 * @param {number} info.streak 连续打卡天数
 * @param {string} info.weather 天气描述（没有就空）
 * @param {string} info.quote 今天抽到的那句话
 * @returns {{ system: string, prompt: string }}
 */
export function diaryPrompt(info = {}) {
  const name = String(info.name || 'Miya');
  const level = Math.max(1, Math.floor(Number(info.level)) || 1);
  const streak = Math.max(0, Math.floor(Number(info.streak)) || 0);
  const lines = [`今天是 ${info.date || ''}。`];
  lines.push(`你是${name}，现在 Lv.${level}，已经陪用户连续打卡 ${streak} 天。`);
  if (info.weather) lines.push(`外面${info.weather}。`);
  if (info.quote) lines.push(`今天记下的一句话是「${info.quote}」。`);
  lines.push('写今天的日记：三到五句，第一人称，像随手记下来的一样。只输出日记正文。');
  return {
    system: `你是${name}，一个住在用户电脑里的桌宠。写日记时用你平时的语气，活泼但不吵闹。`,
    prompt: lines.join('\n'),
  };
}
