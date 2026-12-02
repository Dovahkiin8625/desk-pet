import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import themesManifest from '../../assets/themes/manifest.json' with { type: 'json' };
import { listThemes } from '../../src/main/themes.js';

const ROOT = join(import.meta.dirname, '..', '..');
const THEMES = join(ROOT, 'assets', 'themes');

test('主题：七个主题都在清单里', async () => {
  const list = await listThemes(ROOT);
  assert.equal(list.length, 7);
  for (const t of list) {
    assert.ok(t.label);
    assert.equal(t.unlocked, true);
  }
});

test('主题清单：不写解锁等级', () => {
  assert.ok(themesManifest.items.every((it) => it.level === undefined), '清单里不该有解锁等级');
  assert.ok(themesManifest.items.every((it) => it.step === undefined), '清单里不该有解锁步长');
});

test('主题：未解锁的主题标出来', async () => {
  const list = await listThemes(ROOT, { unlocked: (id) => id === 'warm' || id === 'cool' });
  assert.equal(list.find((t) => t.id === 'warm').unlocked, true);
  assert.equal(list.find((t) => t.id === 'night').unlocked, false);
});

test('主题：每套配色都有完整的变量集', async () => {
  const warm = await readFile(join(THEMES, 'warm.css'), 'utf8');
  const vars = [...warm.matchAll(/(--dp-[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
  assert.ok(vars.length > 10, 'warm.css 里应有足够多的变量');
  for (const id of ['salt', 'sakura', 'moss', 'night']) {
    const css = await readFile(join(THEMES, `${id}.css`), 'utf8');
    for (const v of new Set(vars)) {
      assert.ok(css.includes(v), `${id}.css 少了 ${v}`);
    }
    assert.ok(css.includes(`[data-theme='${id}']`), `${id}.css 的选择器不对`);
  }
});
