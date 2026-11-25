import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { listThemes, themeUnlockLevel } from '../../src/main/themes.js';

const ROOT = join(import.meta.dirname, '..', '..');
const THEMES = join(ROOT, 'src', 'renderer', 'ui', 'themes');

test('主题：七个主题都有解锁等级', async () => {
  const list = await listThemes(ROOT);
  assert.equal(list.length, 7);
  assert.equal(list.find((t) => t.id === 'warm').unlockLevel, 1);
  assert.equal(list.find((t) => t.id === 'cool').unlockLevel, 8);
  assert.equal(list.find((t) => t.id === 'ink').unlockLevel, 16);
  assert.equal(list.find((t) => t.id === 'salt').unlockLevel, 25);
  assert.equal(list.find((t) => t.id === 'sakura').unlockLevel, 35);
  assert.equal(list.find((t) => t.id === 'moss').unlockLevel, 46);
  assert.equal(list.find((t) => t.id === 'night').unlockLevel, 58);
});

test('主题：解锁等级查不到时算 1（不锁它）', () => {
  assert.equal(themeUnlockLevel('warm'), 1);
  assert.equal(themeUnlockLevel('不认识的主题'), 1);
});

test('主题：未解锁的主题标出来', async () => {
  const list = await listThemes(ROOT, { unlocked: (id) => id === 'warm' || id === 'cool' });
  assert.equal(list.find((t) => t.id === 'warm').unlocked, true);
  assert.equal(list.find((t) => t.id === 'night').unlocked, false);
});

test('主题：四个新主题各自带名字与完整的变量集', async () => {
  const warm = await readFile(join(THEMES, 'warm.css'), 'utf8');
  const vars = [...warm.matchAll(/(--dp-[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
  assert.ok(vars.length > 10, 'warm.css 里应有足够多的变量');
  for (const id of ['salt', 'sakura', 'moss', 'night']) {
    const css = await readFile(join(THEMES, `${id}.css`), 'utf8');
    for (const v of new Set(vars)) {
      assert.ok(css.includes(v), `${id}.css 少了 ${v}`);
    }
    assert.match(css, /主题：/, `${id}.css 缺主题名`);
    assert.ok(css.includes(`[data-theme='${id}']`), `${id}.css 的选择器不对`);
  }
});
