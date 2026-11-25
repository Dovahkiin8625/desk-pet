/**
 * 54 枚徽章的**主体词**与档位材质。
 *
 * 每条描述章心里那个符号长什么样（英文），完整提示词由
 * `scripts/gen-badges.mjs` 拼出来——统一风格前缀 + 这里的主体词 + 档位材质。
 * key 必须与 `src/shared/growth.js` 的成就 id 一一对应。
 */

/** 每档的外圈与章心材质。 */
export const BADGE_TIER_STYLE = Object.freeze({
  iron: {
    rim: 'dark gunmetal iron outer rim, brushed matte steel with dark oxidized edges',
    center: 'deep charcoal steel center with a lighter raised steel emblem',
  },
  silver: {
    rim: 'polished bright chrome silver outer rim with a thin engraved inner ring',
    center: 'pearl white enamel center with a bright silver raised emblem',
  },
  gold: {
    rim: 'polished rich yellow gold outer rim with a thin engraved inner ring',
    center: 'ivory white enamel center with a warm gold raised emblem',
  },
  diamond: {
    rim: 'faceted crystal outer rim like a cut diamond, icy blue prismatic highlights',
    center: 'icy translucent white center with a pale blue raised emblem',
  },
  king: {
    rim: 'ornate royal gold outer rim engraved with laurel branches, deep violet enamel inlay',
    center: 'deep violet enamel center with a gold raised emblem and a tiny crimson jewel',
  },
});

export const BADGE_PROMPTS = Object.freeze({
  // 陪伴
  meet: 'two hands gently touching in a greeting',
  hour1: 'a round clock face with its hands showing one hour',
  hour3: 'a clock face with three glowing hour marks',
  hour10: 'an hourglass with ten grains of sand',
  day1: 'a warm rising sun',
  day7: 'a slender crescent moon',
  day30: 'a simple calendar page',
  day100: 'a calendar page covered with many small check marks',
  day365: 'a laurel wreath surrounding a small leafy tree',
  night: 'a crescent moon surrounded by small stars',
  night3: 'three crescents in a row',
  night10: 'a crescent moon above ten small stars',
  night30: 'a full moon ringed by many small stars',
  // 签到
  streak3: 'three vertical bars rising in height',
  streak7: 'an ascending zigzag staircase',
  streak15: 'a half moon above a checkmark seal',
  streak30: 'a circular progress ring with a dot at its center',
  streak100: 'a hundred small calendar squares forming a spiral',
  check10: 'a single bold checkmark inside a stamp seal',
  check50: 'five small stars in a row',
  check100: 'a stack of stamp seals',
  check200: 'a stack of wax stamp seals with a laurel branch',
  // 答题
  quiz1: 'a speech bubble with three dots',
  quiz5: 'a speech bubble containing a small checkmark',
  quiz10: 'a speech bubble containing a bold checkmark',
  quiz50: 'a bullseye target with concentric rings',
  quiz100: 'a grid of sixteen small squares',
  quiz200: 'a grid of many small squares shaped like an open book',
  quiz500: 'a golden brain built from small squares',
  rate80: 'a circular progress ring with a checkmark inside',
  rate90: 'a nearly complete progress ring with a checkmark',
  rate100: 'a perfect ring with a shining star at its center',
  qstreak5: 'five checkmarks in a rising row',
  qstreak10: 'ten checkmarks in a rising row',
  qstreak20: 'a chain of linked checkmarks',
  // 等级
  lv5: 'a single five-pointed star',
  lv10: 'two five-pointed stars side by side',
  lv20: 'three five-pointed stars in a row',
  lv25: 'a golden five-pointed star framed by laurel leaves',
  lv50: 'five five-pointed stars in an arc',
  lv125: 'a faceted diamond with a star inside',
  lv625: 'a royal crown with a shining star',
  // 收集
  act5: 'five small squares in a row',
  act10: 'ten small squares arranged in two rows',
  act20: 'twenty small squares in a grid',
  act30: 'three overlapping crescents',
  act50: 'a fan of five overlapping crescents',
  themes3: 'two overlapping colored glass discs in blue and orange',
  themes5: 'four colored circles of different hues',
  themes7: 'seven colored circles arranged in a ring',
  theme3: 'a paint brush with three color strokes',
  theme7: 'a paint brush with seven color strokes',
  theme30: 'a paint brush trailing a long ribbon of color',
  all: 'a trophy cup with two handles',
});
