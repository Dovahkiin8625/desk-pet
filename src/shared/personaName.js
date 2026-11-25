/**
 * 人设名：整个程序凡是指代「它」的地方，都用这个。
 *
 * 默认叫「Miya」；用户在设置里改了人设名之后，
 * 界面与插件里凡是写了 `{name}` 占位符的地方，
 * 读到的都是改后的名字（主进程在这里存一份当前值，
 * 渲染层各自再用 src/renderer/ui/persona.js 维护一份）。
 */
import { DEFAULT_LLM } from './assistant.js';

/** 人设名缺省值（设置里没填时）。 */
export const DEFAULT_PERSONA_NAME = DEFAULT_LLM?.persona?.name || 'Miya';

/** 当前生效的人设名（主进程内共享一份）。 */
let current = DEFAULT_PERSONA_NAME;

/** 从助理状态里取人设名；拿不到 / 全空就回退到默认。 */
export function personaName(state) {
  const raw = state?.llm?.persona?.name;
  const n = String(raw ?? '').trim();
  return n || DEFAULT_PERSONA_NAME;
}

/** 人设名变了时主进程调一下：同进程里的插件读到的就是新名字。 */
export function setCurrentPersonaName(name) {
  const n = String(name ?? '').trim();
  current = n || DEFAULT_PERSONA_NAME;
  return current;
}

/** 当前生效的人设名。 */
export function currentPersonaName() {
  return current;
}

/** 汉字。 */
const HAN = /[一-鿿]/;
/** 拉丁字母。 */
const LATIN = /[A-Za-z]/;

/**
 * 把 `{name}` 换成人设名。
 *
 * 名字与相邻汉字之间要不要空格，看名字是不是拉丁字母：
 * 拉丁名（Miya）要留，中文名（小樱）不留。
 */
export function fillName(text, name) {
  const s = String(text ?? '');
  if (!s) return '';
  const n = String(name ?? '');
  return s.replace(/\{name\}/g, (mark, off, whole) => {
    const prev = whole[off - 1] ?? '';
    const next = whole[off + mark.length] ?? '';
    let out = n;
    if (LATIN.test(out[0] ?? '') && HAN.test(prev)) out = ` ${out}`;
    if (LATIN.test(out[out.length - 1] ?? '') && HAN.test(next)) out = `${out} `;
    return out;
  });
}

/**
 * 界面文案里的 `{name}` 占位符统一换成人设名。
 */
export function personaText(text) {
  if (text == null) return '';
  return fillName(text, current);
}
