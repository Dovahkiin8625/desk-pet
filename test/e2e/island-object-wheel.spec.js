import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';
import { focusGrowthWindow, waitForIsland } from './helpers/island.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWklEQVR42mNkYPhfz0AEYBxVSF+F/xkYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGAApKgBaBAATpT9tQAAAABJRU5ErkJggg==';

test('小岛 · 操作模式圆盘、收起收藏与 G 键视角切换', async () => {
  test.setTimeout(180000);
  const data = await mkdtemp(join(tmpdir(), 'island-object-wheel-'));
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
    await waitForIsland(page);
    await focusGrowthWindow(app, page);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const canvas = await island.locator('#view').boundingBox();
    const at = (x, y) => ({ x: canvas.x + x, y: canvas.y + y });
    const clean = () => island.evaluate(() => document.body.classList.contains('clean'));
    const locked = () => island.evaluate(() => !!document.pointerLockElement);
    const tip = () => island.evaluate(() => {
      const t = document.getElementById('tip');
      return t && t.style.display !== 'none' ? t.textContent : '';
    });
    const wheelShown = id => island.evaluate(node => {
      const n = document.getElementById(node);
      return !!n && n.classList.contains('shown');
    }, id);

    // 提示和回执挂在 body 上：隐藏界面的时候也要看得见。
    expect(await island.evaluate(() => document.getElementById('tip').parentElement.tagName)).toBe('BODY');
    expect(await island.evaluate(() => document.getElementById('toast').parentElement.tagName)).toBe('BODY');

    // 全景里放一件收藏到岛上。
    expect(await island.evaluate(src => window.island.beginPlacement(src, false), PNG)).toBe(true);
    await page.mouse.move(at(620, 620).x, at(620, 620).y);
    await page.waitForTimeout(300);
    await page.mouse.click(at(620, 620).x, at(620, 620).y);
    await expect.poll(() => island.evaluate(src => window.island.isPlaced(src), PNG)).toBe(true);

    let spot = null;
    for (let y = 560; y < 780 && !spot; y += 20) {
      for (let x = 520; x < 740 && !spot; x += 20) {
        await page.mouse.move(at(x, y).x, at(x, y).y);
        await page.waitForTimeout(60);
        if ((await tip()).startsWith('收藏')) spot = { x, y };
      }
    }
    // 悬停提示有时候抓不到，退一步用物件自己的屏幕坐标。
    if (!spot) {
      const p = await island.evaluate(src => window.island.placedScreen(src), PNG);
      if (p) spot = { x: p.x, y: p.y };
    }
    expect(spot).not.toBeNull();

    // 界面模式：悬停不提示、不显示可拖拽光标；全景下按住左键拖动可以转视角，界面和鼠标都不藏。
    await page.mouse.move(at(spot.x, spot.y).x, at(spot.x, spot.y).y);
    await page.waitForTimeout(150);
    expect(await tip()).toBe('');
    expect(await island.evaluate(() => document.getElementById('view').style.cursor)).toBe('');
    const beforeDrag = await island.evaluate(src => window.island.placedScreen(src), PNG);
    await page.mouse.move(at(120, 300).x, at(120, 300).y);
    await page.mouse.down();
    await page.mouse.move(at(220, 360).x, at(220, 360).y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(150);
    expect(await clean()).toBe(false);
    expect(await locked()).toBe(false);
    const afterDrag = await island.evaluate(src => window.island.placedScreen(src), PNG);
    expect(afterDrag).not.toBeNull();
    expect(Math.hypot(afterDrag.x - beforeDrag.x, afterDrag.y - beforeDrag.y)).toBeGreaterThan(2);

    // 界面模式：右键不弹圆盘。
    await page.mouse.click(at(spot.x, spot.y).x, at(spot.x, spot.y).y, { button: 'right' });
    await page.waitForTimeout(400);
    expect(await wheelShown('oWheel')).toBe(false);

    // 全景里点画面：不能把鼠标交给视角，所以界面不藏，只提示进第一人称。
    await page.mouse.click(at(120, 120).x, at(120, 120).y);
    await page.waitForTimeout(400);
    expect(await clean()).toBe(false);
    expect(await locked()).toBe(false);
    expect(await island.evaluate(() => document.getElementById('toast').textContent)).toContain('按 G');

    // 从地图进庭院（第一人称），锁上鼠标、藏起界面。
    if (!(await island.locator('#islandChart').isVisible())) await island.click('#foldMap');
    await focusGrowthWindow(app, page);
    await island.click('#islandChart [data-place="1"]');
    await expect.poll(clean).toBe(true);
    await expect.poll(locked).toBe(true);

    // Esc：鼠标还回来，界面也一起回来，人还留在第一人称。
    await page.keyboard.press('Escape');
    await expect.poll(clean).toBe(false);
    await expect.poll(locked).toBe(false);
    expect(await island.evaluate(() => window.island.status.position)).toBeTruthy();

    // 第一人称界面模式下重新摆一件收藏：找最靠近画面中心的落点。
    expect(await island.evaluate(src => window.island.beginPlacement(src, false), PNG)).toBe(true);
    const view = await island.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    const center = { x: view.w / 2, y: view.h / 2 };
    let placeAt = null;
    // 摆在画面下半部，进操作模式后走近一点才够得着。
    for (let y = Math.round(view.h * 0.68); y < view.h - 120 && !placeAt; y += 20) {
      let best = null;
      for (let x = 80; x < view.w - 80; x += 40) {
        await page.mouse.move(at(x, y).x, at(x, y).y);
        await page.waitForTimeout(20);
        const cursor = await island.evaluate(() => document.getElementById('view').style.cursor);
        if (cursor === 'copy') {
          const d = Math.abs(x - center.x);
          if (!best || d < best.d) best = { x, y, d };
        }
      }
      if (best) placeAt = best;
    }
    expect(placeAt).not.toBeNull();
    await page.mouse.click(at(placeAt.x, placeAt.y).x, at(placeAt.x, placeAt.y).y);
    await expect.poll(() => island.evaluate(src => window.island.isPlaced(src), PNG)).toBe(true);
    await expect.poll(() => island.evaluate(src => !!window.island.placedScreen(src), PNG)).toBe(true);
    expect(await island.evaluate(() => document.getElementById('placeBar').hidden)).toBe(true);

    // 点一下画面进操作模式：界面藏起来，鼠标锁上。
    await focusGrowthWindow(app, page);
    await page.mouse.click(at(120, 120).x, at(120, 120).y);
    await expect.poll(clean).toBe(true);
    await expect.poll(locked).toBe(true);
    // 锁定瞬间鼠标可能带偏视角，先把视角收回初始朝向（摆放点就在这附近）。
    await page.waitForTimeout(350);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('r');
      await page.waitForTimeout(200);
      if (await island.evaluate(src => !!window.island.placedScreen(src), PNG)) break;
    }

    // 边对准边走近刚摆的收藏，进了触发距离右键才认准星对着的东西。
    const aimAt = async () => {
      for (let i = 0; i < 24; i++) {
        const p = await island.evaluate(src => window.island.placedScreen(src), PNG);
        expect(p).not.toBeNull();
        const dx = p.x - center.x;
        const dy = p.y - center.y;
        if (Math.hypot(dx, dy) < 4) break;
        await island.evaluate(({ mx, my }) => {
          document.getElementById('view').dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, pointerType: 'mouse', clientX: innerWidth / 2, clientY: innerHeight / 2,
            movementX: mx, movementY: my,
          }));
        }, { mx: Math.abs(dx * 0.32) < 1 ? Math.sign(dx) : dx * 0.32, my: Math.abs(dy * 0.32) < 1 ? Math.sign(dy) : dy * 0.32 });
        await page.waitForTimeout(60);
      }
    };
    for (let step = 0; step < 16; step++) {
      await aimAt();
      if (await island.evaluate(() => document.getElementById('crosshair').classList.contains('interact'))) break;
      await page.keyboard.down('w');
      await page.waitForTimeout(250);
      await page.keyboard.up('w');
    }

    // 操作模式：右键弹圆盘，底下是「关闭」。
    await page.mouse.down({ button: 'right' });
    await expect.poll(() => wheelShown('oWheel')).toBe(true);
    expect(await island.evaluate(() => getComputedStyle(document.getElementById('oWheel')).display)).toBe('block');
    expect(await island.evaluate(() => [...document.querySelectorAll('#oWheel [data-wheel]')].map(b => b.textContent.trim())))
      .toEqual(['旋转', '收起', '关闭']);
    // 中间那个叉没有了，关闭项在正下方。
    expect(await island.evaluate(() => !!document.querySelector('#oWheel .wheelHub'))).toBe(false);
    expect(await island.evaluate(() => document.querySelector('#oWheel .wheelClose').style.getPropertyValue('--a'))).toBe('180deg');

    // 鼠标转向「收起」那一格，松开右键就收起来。
    // 圆盘会抓指针锁，Playwright 的绝对移动在锁定时拿不到正确位移，直接派发指针位移。
    await island.evaluate(() => {
      const wheel = document.getElementById('oWheel');
      const button = wheel.querySelector('[data-wheel="store"]');
      const wr = wheel.getBoundingClientRect(), br = button.getBoundingClientRect();
      const sx = br.x + br.width / 2, sy = br.y + br.height / 2;
      const dx = sx - (wr.x + wr.width / 2), dy = sy - (wr.y + wr.height / 2);
      const len = Math.hypot(dx, dy) || 1;
      document.getElementById('view').dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, pointerType: 'mouse', clientX: sx, clientY: sy,
        movementX: dx / len * 80, movementY: dy / len * 80,
      }));
    });
    await expect.poll(() => island.evaluate(() => !!document.querySelector('#oWheel [data-wheel="store"].chosen'))).toBe(true);
    await page.mouse.up({ button: 'right' });
    await expect.poll(() => island.evaluate(src => window.island.isPlaced(src), PNG)).toBe(false);

    // G 键：小岛全景 ↔ 第一人称。其他按键不再切换视角。
    const viewName = () => island.evaluate(() => window.island.status.position ? '返回海岛全景' : '第一人称');
    expect(await viewName()).toContain('返回海岛全景');
    await page.keyboard.press('g');
    await expect.poll(viewName).toContain('第一人称');
    // 回全景没有第一人称可操作了，界面也得回来。
    await expect.poll(clean).toBe(false);
    await expect.poll(locked).toBe(false);
    await page.keyboard.press('g');
    await expect.poll(viewName).toContain('返回海岛全景');
    await page.keyboard.press('j');
    await page.waitForTimeout(600);
    expect(await viewName()).toContain('返回海岛全景');
  } finally {
    await app?.close();
  }
});
