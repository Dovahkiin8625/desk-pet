import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PassThrough } from 'node:stream';

import { createDesktopWallpaper } from '../../src/main/wallpaper.js';

/** 假 spawn：把传给 PowerShell 的图片路径记下来。 */
function fakeSpawn(capture) {
  return (command, args, options) => {
    capture.path = options.env.DESKPET_WP;
    const proc = new PassThrough();
    proc.stdout = new PassThrough();
    proc.stderr = new PassThrough();
    setImmediate(() => {
      proc.stdout.write('True\n');
      proc.emit('exit', 0);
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
  await wp.set('/assets/wallpapers/sakura-window.png');
  assert.ok(capture.path.endsWith(join('assets', 'wallpapers', 'sakura-window.png')));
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
