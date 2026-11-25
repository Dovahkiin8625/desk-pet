// 主题清单：themes 目录里的 css 文件就是主题。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readThemes, listThemes, buildThemesStylesheet, themePalette } from '../../src/main/themes.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('主题：目录里的每个 css 文件都是一个主题', async () => {
  const themes = await listThemes(ROOT);
  assert.ok(themes.length >= 3, `只找到 ${themes.length} 个主题`);
  for (const t of themes) {
    assert.ok(t.id, '主题没有 id');
    assert.ok(t.label, `${t.id} 没有名字`);
  }
});

test('主题：名字取自文件头里的「主题：xxx」', async () => {
  const themes = await listThemes(ROOT);
  assert.equal(themes.find((t) => t.id === 'warm')?.label, '暖阳');
});

test('主题：样式表里每个主题都在', async () => {
  const css = await buildThemesStylesheet(ROOT);
  for (const t of await readThemes(ROOT)) {
    assert.ok(css.includes(`[data-theme='${t.id}']`), `${t.id} 不在样式表里`);
  }
});

test('主题：预览色板从 css 里解析出来', async () => {
  const themes = await listThemes(ROOT);
  const warm = themes.find((t) => t.id === 'warm');
  assert.ok(warm?.palette, '暖阳没有色板');
  assert.equal(warm.palette.bg.light, '#fffdf8');
  assert.equal(warm.palette.bg.dark, '#1c1b18');
  assert.ok(warm.palette.accent.light.startsWith('#'));
  assert.ok(warm.palette.surface.dark.startsWith('#'));
});

test('主题：色板里取不到的颜色就不给', () => {
  const palette = themePalette(':root { --dp-bg: light-dark(#fff, #000); }');
  assert.deepEqual(Object.keys(palette), ['bg']);
});
