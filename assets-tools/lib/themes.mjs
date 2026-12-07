// 主题：跟 Miya 本体共用一套。
//
// 主题文件在 assets/themes 下，清单是 manifest.json。
// 页面只链 src/renderer/ui/theme.css 一份——主题由它 @import 进来，
// 换主题不用换样式表，只改 <html> 上的 data-theme。
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ROOT } from './paths.mjs';

const THEMES_DIR = join(ROOT, 'assets', 'themes');

/** 全部主题：id、名字与 css。 */
export async function listThemes() {
  const manifest = JSON.parse(await readFile(join(THEMES_DIR, 'manifest.json'), 'utf8'));
  const out = [];
  for (const item of manifest.items || []) {
    const css = await readFile(join(THEMES_DIR, `${item.id}.css`), 'utf8').catch(() => null);
    if (css === null) continue;
    out.push({ id: item.id, label: item.label || item.id, css });
  }
  return out;
}

/** 全部主题拼成一张样式表。 */
export async function buildThemesStylesheet() {
  const themes = await listThemes();
  return themes.map((t) => `/* ${t.id}.css */\n${t.css}`).join('\n\n');
}
