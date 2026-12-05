// 提示词的语言：每条提示词都有中文与英文两份。
//
// 库里存的是 {zh, en}；编辑与生成各挑一份：编辑改哪一份由界面上的语言开关决定，
// 生成用哪一份由生成按钮旁的语言开关决定，两边可以不一样。

/** 语言代码。 */
export const LANGS = ['zh', 'en'];

/** 语言代码的中文名。 */
export const LANG_LABELS = { zh: '中文', en: 'English' };

/**
 * 取一份提示词。
 *
 * 双语对象按语言取；纯字符串当作英文（老数据）。
 */
export function pick(text, lang = 'en') {
  if (text == null) return '';
  if (typeof text === 'string') return text;
  return text[lang] ?? text.en ?? '';
}

/**
 * 写回一份提示词。
 *
 * 双语对象只改对应那一份；纯字符串改成双语对象，另一份留空。
 */
export function write(text, lang, value) {
  if (text && typeof text === 'object') return { ...text, [lang]: value };
  return { en: typeof text === 'string' ? text : '', zh: '', [lang]: value };
}

/**
 * 把一条提示词整理成 {zh, en}。
 *
 * 双语对象原样留下；纯字符串当英文那份。
 */
export function bilingual(text) {
  if (text && typeof text === 'object') return { zh: text.zh || '', en: text.en || '' };
  return { zh: '', en: typeof text === 'string' ? text : '' };
}
