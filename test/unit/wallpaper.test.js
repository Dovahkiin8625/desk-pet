import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { WALLPAPERS, wallpaperById, resolveWallpaper } from '../../src/shared/wallpaper.js';

const ROOT = join(import.meta.dirname, '..', '..');

test('壁纸：清单里一百张，原图与缩略图都在 assets 下', () => {
  assert.equal(WALLPAPERS.length, 100);
  for (const w of WALLPAPERS) {
    assert.ok(w.id && w.label, 'id 与名字都要有');
    assert.match(w.image, /^\/assets\/wallpapers\/.+\.png$/);
    assert.match(w.thumb, /^\/assets\/wallpapers\/thumbs\/.+\.png$/);
    assert.ok(existsSync(join(ROOT, w.image.slice(1))), `${w.id} 的原图不在`);
    assert.ok(existsSync(join(ROOT, w.thumb.slice(1))), `${w.id} 的缩略图不在`);
  }
});

test('壁纸：id 不重', () => {
  assert.equal(new Set(WALLPAPERS.map((w) => w.id)).size, WALLPAPERS.length);
});

test('壁纸：按 id 取到那一张', () => {
  const second = WALLPAPERS[1];
  assert.equal(wallpaperById(second.id).id, second.id);
});

test('壁纸：没选过就给第一张', () => {
  assert.equal(wallpaperById('').id, WALLPAPERS[0].id);
  assert.equal(wallpaperById(null).id, WALLPAPERS[0].id);
});

test('壁纸：不认识的 id 也给第一张', () => {
  assert.equal(wallpaperById('nope').id, WALLPAPERS[0].id);
});

test('壁纸：上传的那张优先于清单里的', () => {
  const custom = {
    id: 'wallpaper-1700000000000',
    label: '我的壁纸',
    url: '/__wallpapers__/wallpaper-1700000000000.png',
  };
  const picked = resolveWallpaper(custom.id, [custom]);
  assert.equal(picked.id, custom.id);
  assert.equal(picked.label, '我的壁纸');
  assert.equal(picked.image, custom.url);
  assert.equal(picked.thumb, custom.url);
  assert.equal(picked.custom, true);
});

test('壁纸：没上传过就照旧用清单里的', () => {
  const second = WALLPAPERS[1];
  assert.equal(resolveWallpaper(second.id, []).id, second.id);
  assert.equal(resolveWallpaper('', []).id, WALLPAPERS[0].id);
});

test('壁纸：上传的那张被删掉之后回落到清单里的第一张', () => {
  const picked = resolveWallpaper('wallpaper-1700000000000', []);
  assert.equal(picked.id, WALLPAPERS[0].id);
});
