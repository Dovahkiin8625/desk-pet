// 素材库工具：目录认得对不对、孤儿与缺引用算得准不准、清单写回成不成功。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import {
  listCategories,
  readCategory,
  writeManifest,
  validateManifest,
  toAssetPath,
  renameInManifest,
  dropRefsTo,
} from '../../scripts/asset-manager/catalog.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** 造一个临时的 assets 目录。 */
async function makeAssets() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'asset-manager-'));
  await mkdir(path.join(dir, 'avatars'), { recursive: true });
  await mkdir(path.join(dir, 'house', 'living'), { recursive: true });
  await writeFile(path.join(dir, 'avatars', 'a.png'), 'x');
  await writeFile(path.join(dir, 'avatars', 'b.png'), 'x');
  await writeFile(path.join(dir, 'avatars', 'orphan.png'), 'x');
  await writeFile(path.join(dir, 'house', 'living', 'day--tea.mp4'), 'x');
  await writeFile(path.join(dir, 'house', 'living', 'day--tea.jpg'), 'x');
  await writeFile(path.join(dir, 'house', 'living', 'day--free.mp4'), 'x');
  return dir;
}

test('素材库：项目里的八个目录都认得出来', async () => {
  const cats = await listCategories(path.join(ROOT, 'assets'));
  const byId = new Map(cats.map((c) => [c.id, c]));
  assert.equal(byId.get('avatars')?.kind, 'items');
  assert.equal(byId.get('house')?.kind, 'house');
  assert.equal(byId.get('models')?.kind, 'models');
  assert.equal(byId.get('themes')?.kind, 'themes');
  assert.equal(byId.get('icons')?.kind, 'files');
});

test('素材库：孤儿文件与缺引用分得开', async () => {
  const dir = await makeAssets();
  try {
    await writeFile(path.join(dir, 'avatars', 'manifest.json'), JSON.stringify({
      step: 1,
      items: [
        { id: 'a', label: '甲', image: '/assets/avatars/a.png' },
        { id: 'b', label: '乙', image: '/assets/avatars/b.png' },
        { id: 'gone', label: '没了', image: '/assets/avatars/gone.png' },
      ],
    }));
    const cat = await readCategory(dir, 'avatars');
    assert.deepEqual(cat.issues.orphans, ['avatars/orphan.png']);
    assert.deepEqual(cat.issues.missing.map((m) => m.file), ['avatars/gone.png']);
    assert.equal(cat.stats.listed, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('素材库：小窝的片段与封面都算引用', async () => {
  const dir = await makeAssets();
  try {
    await writeFile(path.join(dir, 'house', 'manifest.json'), JSON.stringify({
      rooms: [{
        id: 'living',
        label: '客厅',
        level: 1,
        looks: [{
          id: 'day',
          label: '白天',
          period: 'day',
          clips: [{
            id: 'day--tea',
            action: 'tea',
            actionLabel: '端茶',
            file: 'house/living/day--tea.mp4',
            cover: 'house/living/day--tea.jpg',
          }],
        }],
      }],
    }));
    const cat = await readCategory(dir, 'house');
    assert.equal(cat.issues.missing.length, 0);
    assert.deepEqual(cat.issues.orphans, ['house/living/day--free.mp4']);
    assert.equal(cat.refs.length, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('素材库：清单写回去，缩进两格，末尾带换行', async () => {
  const dir = await makeAssets();
  try {
    await writeFile(path.join(dir, 'avatars', 'manifest.json'), JSON.stringify({
      step: 1,
      items: [{ id: 'a', label: '甲', image: '/assets/avatars/a.png' }],
    }));
    const manifest = {
      step: 1,
      items: [
        { id: 'a', label: '甲', image: '/assets/avatars/a.png' },
        { id: 'b', label: '乙', image: '/assets/avatars/b.png' },
      ],
    };
    await writeManifest(dir, 'avatars', manifest);
    const text = await readFile(path.join(dir, 'avatars', 'manifest.json'), 'utf8');
    assert.equal(text, `${JSON.stringify(manifest, null, 2)}\n`);
    const cat = await readCategory(dir, 'avatars');
    assert.deepEqual(cat.issues.orphans, ['avatars/orphan.png']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('素材库：结构不对的清单写不进去', () => {
  assert.throws(() => validateManifest('items', {}), /items/);
  assert.throws(() => validateManifest('items', { items: [{ label: '没 id' }] }), /id/);
  assert.throws(() => validateManifest('house', { rooms: {} }), /rooms/);
  assert.throws(() => validateManifest('badges', { achievements: [] }), /tiers/);
});

test('素材库：清单里的路径写法统一成相对 assets/', () => {
  assert.equal(toAssetPath('/assets/avatars/a.png'), 'avatars/a.png');
  assert.equal(toAssetPath('assets/avatars/a.png'), 'avatars/a.png');
  assert.equal(toAssetPath(''), '');
});

test('素材库：改了文件名，清单里指向它的路径跟着换', () => {
  const items = {
    items: [{ id: 'a', label: '甲', image: '/assets/avatars/a.png' }],
  };
  const result = renameInManifest(items, 'items', 'avatars/a.png', 'avatars/a2.png');
  assert.equal(result.changed, true);
  assert.equal(items.items[0].image, '/assets/avatars/a2.png');

  const themes = { items: [{ id: 'ink', label: '墨白' }] };
  assert.equal(renameInManifest(themes, 'themes', 'themes/ink.css', 'themes/ink2.css').changed, true);
  assert.equal(themes.items[0].id, 'ink2');

  const badges = {
    tiers: [{ key: 'iron', label: '黑铁' }],
    groups: ['陪伴'],
    achievements: [{ id: 'meet', name: '初次相遇', group: '陪伴', metric: 'enabled', goal: 1, tier: 'iron' }],
    imageTemplate: '/assets/badges/{id}.png',
  };
  const badgeResult = renameInManifest(badges, 'badges', 'badges/meet.png', 'badges/meet2.png');
  assert.equal(badgeResult.changed, true);
  assert.equal(badges.achievements[0].id, 'meet2');
  assert.match(badgeResult.note, /解锁进度/);
});

test('素材库：小窝片段改名，id 与动作跟着换', () => {
  const manifest = {
    rooms: [{
      id: 'living',
      looks: [{
        id: 'day',
        clips: [{ id: 'day--tea', action: 'tea', file: 'house/living/day--tea.mp4', cover: 'house/living/day--tea.jpg' }],
      }],
    }],
  };
  const result = renameInManifest(manifest, 'house', 'house/living/day--tea.mp4', 'house/living/day--coffee.mp4');
  assert.equal(result.changed, true);
  const clip = manifest.rooms[0].looks[0].clips[0];
  assert.equal(clip.file, 'house/living/day--coffee.mp4');
  assert.equal(clip.id, 'day--coffee');
  assert.equal(clip.action, 'coffee');
  // 封面没动，指向的还是原来那个文件。
  assert.equal(clip.cover, 'house/living/day--tea.jpg');
});

test('素材库：删文件时，清单里那条能一起去掉', () => {
  const manifest = {
    items: [
      { id: 'a', label: '甲', image: '/assets/avatars/a.png' },
      { id: 'b', label: '乙', image: '/assets/avatars/b.png' },
    ],
  };
  assert.equal(dropRefsTo(manifest, 'items', 'avatars/a.png'), 1);
  assert.deepEqual(manifest.items.map((i) => i.id), ['b']);

  const house = {
    rooms: [{
      id: 'living',
      looks: [{ id: 'day', clips: [{ id: 'day--tea', file: 'house/living/day--tea.mp4', cover: 'house/living/day--tea.jpg' }] }],
    }],
  };
  assert.equal(dropRefsTo(house, 'house', 'house/living/day--tea.mp4'), 1);
  assert.deepEqual(house.rooms[0].looks[0].clips, []);
});
