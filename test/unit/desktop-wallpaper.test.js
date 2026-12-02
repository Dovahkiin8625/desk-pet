import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PassThrough } from 'node:stream';

import { createDesktopWallpaper } from '../../src/main/wallpaper.js';

/** 假 spawn：把传给 PowerShell 的图片路径记下来。 */
function fakeSpawn(capture, stdout = 'OK\n', code = 0) {
  return (command, args, options) => {
    capture.path = options.env.DESKPET_WP;
    const proc = new PassThrough();
    proc.stdout = new PassThrough();
    proc.stderr = new PassThrough();
    setImmediate(() => {
      proc.stdout.write(stdout);
      proc.emit('exit', code);
    });
    return proc;
  };
}

test('桌面壁纸：项目里的图按项目根目录解析', async () => {
  const capture = {};
  const wp = createDesktopWallpaper({
    rootDir: join(import.meta.dirname, '..', '..'),
    spawn: fakeSpawn(capture),
  });
  await wp.set('/assets/wallpapers/sakura-window.jpg');
  assert.ok(capture.path.endsWith(join('assets', 'wallpapers', 'sakura-window.jpg')));
});

test('桌面壁纸：用户上传的图按虚拟根解析', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'miya-wp-'));
  await writeFile(join(dir, 'wallpaper-1.png'), 'x');
  const capture = {};
  const wp = createDesktopWallpaper({
    rootDir: join(import.meta.dirname, '..', '..'),
    virtualRoots: { '/__wallpapers__': dir },
    spawn: fakeSpawn(capture),
  });
  await wp.set('/__wallpapers__/wallpaper-1.png');
  assert.equal(capture.path, join(dir, 'wallpaper-1.png'));
});

test('桌面壁纸：asar 里的图先拷到缓存目录再交给系统', async () => {
  const base = await mkdtemp(join(tmpdir(), 'miya-asar-'));
  const asarRoot = join(base, 'app.asar');
  await mkdir(join(asarRoot, 'assets', 'wallpapers'), { recursive: true });
  await writeFile(join(asarRoot, 'assets', 'wallpapers', 'a.jpg'), 'jpg-bytes');
  const cacheDir = join(base, 'cache');
  const capture = {};
  const wp = createDesktopWallpaper({
    rootDir: asarRoot,
    cacheDir,
    spawn: fakeSpawn(capture),
  });
  await wp.set('/assets/wallpapers/a.jpg');
  assert.equal(capture.path, join(cacheDir, 'a.jpg'));
  assert.equal(await readFile(capture.path, 'utf8'), 'jpg-bytes');
});

test('桌面壁纸：系统拒绝了就说失败', async () => {
  const capture = {};
  const wp = createDesktopWallpaper({
    rootDir: join(import.meta.dirname, '..', '..'),
    spawn: fakeSpawn(capture, 'REJECTED\n', 2),
  });
  await assert.rejects(() => wp.set('/assets/wallpapers/sakura-window.jpg'), /系统拒绝/);
});
