import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';
import { focusGrowthWindow } from './helpers/island.js';

test('小岛 · 操作模式圆盘、双击输入框与 Miya 的反应', async () => {
  test.setTimeout(180000);
  const data = await mkdtemp(join(tmpdir(), 'island-wheel-'));
  let app;
  try {
    await seedGrowth(data);
    app = await electron.launch({
      args: [process.cwd()],
      env: { ...process.env, DESK_PET_USER_DATA: data, DESK_PET_E2E: '1' },
    });
    const desktop = await app.firstWindow();
    await desktop.waitForFunction(() => window.__pet?.modelLoaded);
    await desktop.evaluate(() => window.pet.openPanel());
    const find = part => app.windows().find(w => w.url().includes('/renderer/' + part + '/index.html'));
    await expect.poll(() => !!find('panel')).toBe(true);
    await find('panel').click('#pet-avatar');
    await expect.poll(() => !!find('growth')).toBe(true);
    const page = find('growth');
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island, null, { timeout: 90000 });
    await focusGrowthWindow(app, page);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const frame = await page.locator('#island').boundingBox();
    const show = () => island.evaluate(() => window.island.status.show);
    const wheelShown = () => island.evaluate(() => document.getElementById('mWheel').classList.contains('shown'));
    const at = p => ({ x: frame.x + p.x, y: frame.y + p.y });
    const size = () => island.evaluate(() => ({ w: innerWidth, h: innerHeight }));

    // 跟拍时 Miya 在画面中央。
    await island.evaluate(() => window.island.followMode('camera'));
    await expect.poll(() => island.evaluate(() => window.island.status.following)).toBe(true);
    await expect(island.locator('#mDock')).toBeHidden();

    // 跟拍会直接把鼠标交给视角、藏起界面；没锁上时点一下空处进操作模式。
    await expect.poll(() => island.evaluate(() => !!window.island.replyAnchor), { timeout: 30000 }).toBe(true);
    if (!(await island.evaluate(() => document.body.classList.contains('clean') && !!document.pointerLockElement))) {
      await page.mouse.click(at({ x: 20, y: 400 }).x, at({ x: 20, y: 400 }).y);
    }
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(true);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(true);
    // 藏起界面的时候地图留着。
    expect(await island.evaluate(() => getComputedStyle(document.getElementById('map')).display)).not.toBe('none');

    // Esc 一下：鼠标还回来，界面也一起回来。
    await page.keyboard.press('Escape');
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(false);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(false);
    await page.mouse.click(at({ x: 20, y: 400 }).x, at({ x: 20, y: 400 }).y);
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(true);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(true);

    // 浏览器抢走指针锁的时候（真按 Esc 时按键根本送不到页面），界面也得回来。
    await island.evaluate(() => document.exitPointerLock());
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(false);
    await page.mouse.click(at({ x: 20, y: 400 }).x, at({ x: 20, y: 400 }).y);
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(true);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(true);

    // 操作模式里，准星对着 Miya 双击打开聊天输入框；说话时鼠标和界面一起回来。
    await expect.poll(() => island.evaluate(() => document.getElementById('crosshair').classList.contains('interact')), { timeout: 30000 }).toBe(true);
    // 双击要紧凑：中间不能等太久，不然第二下就过了双击窗口。
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => app.evaluate(() => globalThis.__e2ePanel?.isOpen?.())).toBe(true);
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(false);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(false);
    // 岛上点别的地方，输入框自己收掉。
    await page.mouse.click(at({ x: 120, y: 700 }).x, at({ x: 120, y: 700 }).y);
    await expect.poll(() => app.evaluate(() => globalThis.__e2ePanel?.isOpen?.())).toBe(false);

    // 重新点画面进操作模式，右键弹出圆盘：按住右键挑格子，松开才执行。
    await page.mouse.click(at({ x: 20, y: 400 }).x, at({ x: 20, y: 400 }).y);
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(true);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(true);
    const view = await size();
    const mid = { x: view.w / 2, y: view.h / 2 };
    await page.mouse.move(at(mid).x, at(mid).y, { steps: 2 });
    await page.mouse.down({ button: 'right' });
    await expect.poll(wheelShown).toBe(true);
    const labels = await island.evaluate(() => [...document.querySelectorAll('#mWheel [data-wheel]')].map(b => b.textContent.trim()));
    expect(labels.slice(0, 5)).toEqual(['去哪里', '动作', '聊天', '散步', '跟着我']);
    expect(['跟拍', '离开跟拍']).toContain(labels[5]);
    expect(labels).not.toContain('停下');

    // 鼠标转向「动作」那一格：它就亮起来。
    const act = await island.evaluate(() => {
      const b = document.querySelector('#mWheel [data-wheel="acts"]');
      const a = parseFloat(b.style.getPropertyValue('--a')) * Math.PI / 180;
      return { x: Math.sin(a) * 60, y: -Math.cos(a) * 60 };
    });
    await page.mouse.move(at(mid).x + act.x, at(mid).y + act.y, { steps: 6 });
    await expect.poll(() => island.evaluate(() => !!document.querySelector('#mWheel [data-wheel="acts"].chosen'))).toBe(true);
    await page.mouse.up({ button: 'right' });

    // 轮盘打开动作面板：鼠标交还、界面回来，右上角有关闭按钮，选动作后面板保持打开。
    await expect(island.locator('#mActions')).toBeVisible();
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(false);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(false);
    await expect(island.locator('#mActions #mActClose')).toBeVisible();
    await island.locator('#mActions [data-act]:not([disabled])').first().click();
    await expect.poll(() => island.evaluate(() => window.island.status.show)).toBeTruthy();
    await expect(island.locator('#mActions')).toBeVisible();
    await island.click('#mActions #mActClose');
    await expect(island.locator('#mActions')).toBeHidden();

    // 面板关上以后留在界面模式，鼠标不再被锁。
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(false);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(false);

    // 轮盘打开去哪面板：同样交还鼠标、界面回来。
    await page.mouse.click(at({ x: 20, y: 400 }).x, at({ x: 20, y: 400 }).y);
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(true);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(true);
    await page.mouse.move(at(mid).x, at(mid).y, { steps: 2 });
    await page.mouse.down({ button: 'right' });
    await expect.poll(wheelShown).toBe(true);
    const place = await island.evaluate(() => {
      const b = document.querySelector('#mWheel [data-wheel="places"]');
      const a = parseFloat(b.style.getPropertyValue('--a')) * Math.PI / 180;
      return { x: Math.sin(a) * 60, y: -Math.cos(a) * 60 };
    });
    await page.mouse.move(at(mid).x + place.x, at(mid).y + place.y, { steps: 6 });
    await expect.poll(() => island.evaluate(() => !!document.querySelector('#mWheel [data-wheel="places"].chosen'))).toBe(true);
    await page.mouse.up({ button: 'right' });
    await expect(island.locator('#mPlaces')).toBeVisible();
    await expect.poll(() => island.evaluate(() => document.body.classList.contains('clean'))).toBe(false);
    await expect.poll(() => island.evaluate(() => !!document.pointerLockElement)).toBe(false);
  } finally {
    await app?.close();
  }
});
