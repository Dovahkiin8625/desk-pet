/**
 * 24 枚徽章的**主体词**。
 *
 * 每条描述章心里那个符号长什么样（英文），完整提示词由
 * `scripts/gen-badges.mjs` 拼出来——统一风格前缀 + 这里的主体词。
 * key 必须与 `src/shared/growth.js` 的成就 id 一一对应。
 */
export const BADGE_PROMPTS = Object.freeze({
  // 陪伴
  meet: 'two hands gently touching in a greeting',
  hour1: 'a round clock face with its hands showing one hour',
  day1: 'a warm rising sun',
  day7: 'a slender crescent moon',
  day30: 'a simple calendar page',
  night: 'a crescent moon surrounded by small stars',
  // 签到
  streak3: 'three vertical bars rising in height',
  streak7: 'an ascending zigzag staircase',
  streak30: 'a circular progress ring with a dot at its center',
  check10: 'a single bold checkmark inside a stamp seal',
  check50: 'five small stars in a row',
  // 答题
  quiz1: 'a speech bubble with three dots',
  quiz10: 'a speech bubble containing a bold checkmark',
  quiz50: 'a bullseye target with concentric rings',
  quiz100: 'a grid of sixteen small squares',
  rate80: 'a circular progress ring with a checkmark inside',
  // 等级
  lv5: 'a single five-pointed star',
  lv10: 'two five-pointed stars side by side',
  lv20: 'three five-pointed stars in a row',
  lv30: 'four five-pointed stars in a row',
  // 收集
  act10: 'ten small squares arranged in two rows',
  act30: 'three overlapping curved arcs',
  themes7: 'three colored circles of different hues',
  all24: 'a trophy cup with two handles',
});
