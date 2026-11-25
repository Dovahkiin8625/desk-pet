/**
 * 主题清单。
 *
 * 主题就是 `src/renderer/ui/themes/` 里的 css 文件：
 * **加一个主题 = 放一个文件进去**，不用改别处的代码。
 *
 * 文件头里写「主题：名字」，设置页的下拉框就用这个名字；
 * 没写就用文件名。
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { THEME_UNLOCKS } from '../shared/growth.js';

/** 主题目录（相对项目根）。 */
export const THEMES_DIR = path.join('src', 'renderer', 'ui', 'themes');

/** 拼出来的那张样式表在 app:// 下的路径。 */
export const THEMES_STYLESHEET_PATH = '/__dp-themes.css';

/**
 * 主题的解锁等级。
 *
 * 解锁表里没有的主题（以后新加的）算 1 —— 不锁它。
 */
export function themeUnlockLevel(themeId) {
  const level = THEME_UNLOCKS[themeId];
  return typeof level === 'number' ? level : 1;
}

/** 文件头里的「主题：名字」。 */
function labelOf(css) {
  const m = css.match(/^[ \t]*\*?[ \t]*主题[：:][ \t]*(.+)$/m);
  return m ? m[1].trim() : '';
}

/** 预览图要用的颜色变量（顺序即画出来的顺序）。 */
const PALETTE_VARS = Object.freeze([
  'bg',
  'surface',
  'surface-2',
  'border',
  'text',
  'text-soft',
  'accent',
  'accent-strong',
  'ok',
  'danger',
]);

/**
 * 一段颜色值 → 明暗两色。
 *
 * 主题 css 里浅色与深色并排写在 `light-dark()` 里；
 * 不是 `light-dark()` 的值两边一样。
 */
function parseColorValue(value) {
  const text = String(value || '').trim();
  const m = text.match(/^light-dark\(\s*(.+?)\s*,\s*(.+?)\s*\)$/);
  if (!m) return { light: text, dark: text };
  return { light: m[1].trim(), dark: m[2].trim() };
}

/**
 * 主题 css → 一组颜色（给「主题预览」画色板用）。
 *
 * 只取预览要用的那几个变量；取不到的就不给。
 */
export function themePalette(css) {
  const text = String(css || '');
  const out = {};
  for (const name of PALETTE_VARS) {
    const m = text.match(new RegExp(`--dp-${name}\\s*:\\s*([^;]+);`));
    if (!m) continue;
    out[name] = parseColorValue(m[1]);
  }
  return out;
}

/**
 * 读出全部主题。
 *
 * @param {string} rootDir 项目根目录
 * @returns {Promise<Array<{id: string, label: string, css: string, unlockLevel: number}>>}
 */
export async function readThemes(rootDir) {
  const dir = path.join(rootDir, THEMES_DIR);
  const files = await readdir(dir).catch(() => []);
  const themes = [];
  for (const file of files.filter((f) => f.endsWith('.css')).sort()) {
    const css = await readFile(path.join(dir, file), 'utf8');
    const id = path.basename(file, '.css');
    themes.push({ id, label: labelOf(css) || id, css, unlockLevel: themeUnlockLevel(id) });
  }
  return themes;
}

/**
 * 主题清单（给设置页的下拉框用）。
 *
 * `opts.unlocked` 回答「这个主题现在解锁了没」；不给就当全解锁。
 */
export async function listThemes(rootDir, opts = {}) {
  const list = await readThemes(rootDir);
  return list.map(({ id, label, css, unlockLevel }) => ({
    id,
    label,
    unlockLevel,
    palette: themePalette(css),
    unlocked: typeof opts.unlocked === 'function' ? opts.unlocked(id) !== false : true,
  }));
}

/**
 * 把全部主题拼成一张样式表。
 *
 * 页面只链 theme.css 一份——主题由它 @import 进来，
 * 换主题不用换样式表，只改 <html> 上的 data-theme。
 */
export async function buildThemesStylesheet(rootDir) {
  const themes = await readThemes(rootDir);
  return themes.map((t) => `/* ${t.id}.css */\n${t.css}`).join('\n\n');
}
