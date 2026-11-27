/**
 * 报时与问候语。
 *
 * 全是纯函数：给定一个时间，得出「要不要报」「报什么」。
 * 时间本身由主进程提供（渲染层没有可靠的时钟），
 * 而「整点」「早上好」这类规则要能被单测钉住，所以不散落在定时器里。
 */

/** 问候语的时段划分。 */
const GREETING_BANDS = Object.freeze([
  { until: 5, text: '夜深了，早点休息呀', emotion: 'tired' },
  { until: 9, text: '早上好，今天也要加油哦', emotion: 'happy' },
  { until: 12, text: '上午好，喝口水休息一下吧', emotion: 'neutral' },
  { until: 14, text: '中午好，吃过饭了吗', emotion: 'happy' },
  { until: 18, text: '下午好，继续加油', emotion: 'happy' },
  { until: 22, text: '晚上好，今天辛苦啦', emotion: 'neutral' },
  { until: 24, text: '夜深了，早点休息呀', emotion: 'tired' },
]);

/** 一天里的时段说法（提示词里用：模型只看 "15:42" 容易跟着历史里的黑夜情节走）。 */
const DAY_PERIODS = Object.freeze([
  { until: 5, text: '深夜' },
  { until: 9, text: '早上' },
  { until: 11, text: '上午' },
  { until: 13, text: '中午' },
  { until: 18, text: '下午' },
  { until: 20, text: '傍晚' },
  { until: 23, text: '晚上' },
  { until: 24, text: '深夜' },
]);

/** 按小时数给出时段说法。 */
export function dayPeriod(date) {
  const when = date instanceof Date ? date : new Date(date);
  const band = DAY_PERIODS.find((b) => when.getHours() < b.until);
  return band ? band.text : '';
}

/** 按小时数给出问候语。 */
export function greetingFor(date) {
  const hour = date.getHours();
  const band = GREETING_BANDS.find((b) => hour < b.until);
  return band
    ? { text: band.text, emotion: band.emotion }
    : { text: '你好呀', emotion: 'neutral' };
}

/** 整点报时的话。 */
export function chimeText(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  if (m === 0) return `现在 ${h} 点整`;
  return `现在 ${h} 点 ${m} 分`;
}

/** 这一分钟是不是整点。 */
export function isOnTheHour(date) {
  return date.getMinutes() === 0;
}

/** 现在是星期几的中文说法。 */
export function weekdayText(date) {
  return ['日', '一', '二', '三', '四', '五', '六'][date.getDay()];
}
