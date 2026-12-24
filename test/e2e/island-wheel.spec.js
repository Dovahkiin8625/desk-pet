import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('小岛 · 点 Miya 的反应、双击输入框与右键轮盘', async () => {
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
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const frame = await page.locator('#island').boundingBox();
    const show = () => island.evaluate(() => window.island.status.show);
    const status = () => island.evaluate(() => window.island.status);
    const wheelShown = () => island.evaluate(() => document.getElementById('mWheel').classList.contains('shown'));
    const anchor = () => island.evaluate(() => window.island.replyAnchor);
    const at = p => ({ x: frame.x + p.x, y: frame.y + p.y });

    // 跟拍时 Miya 在画面中央：竖着扫一遍，头和身体要给不同的反应。
    await island.evaluate(() => window.island.followMode('camera'));
    await expect.poll(() => island.evaluate(() => window.island.status.following)).toBe(true);
    await expect(island.locator('#mDock')).toBeHidden();
    const head = await island.evaluate(() => window.island.replyAnchor);
    expect(head).not.toBeNull();
    const seen = new Map();
    for (let dy = 0; dy <= 200 && seen.size < 2; dy += 20) {
      const p = at({ x: head.x, y: head.y + dy });
      await page.mouse.click(p.x, p.y);
      await page.waitForTimeout(450);
      const clip = await show();
      if (clip) seen.set(clip, p);
    }
    expect([...seen.keys()].sort()).toEqual(['act-greet', 'act-hair']);

    // 双击弹出输入框。
    const body = seen.get('act-hair');
    await page.waitForTimeout(600);
    await page.mouse.click(body.x, body.y, { clickCount: 2 });
    await expect.poll(() => app.evaluate(() => globalThis.__e2ePanel?.isOpen?.())).toBe(true);

    // 右键弹出轮盘。
    await page.mouse.click(body.x, body.y, { button: 'right' });
    await expect.poll(wheelShown).toBe(true);
    const labels = await island.evaluate(() => [...document.querySelectorAll('#mWheel [data-wheel]')].map(b => b.textContent.trim()));
    expect(labels.slice(0, 5)).toEqual(['去哪里', '动作', '聊天', '散步', '跟着我']);
    expect(['跟拍', '离开跟拍']).toContain(labels[5]);
    expect(labels).not.toContain('停下');

    // 轮盘打开动作面板：右上角有关闭按钮，选动作后面板保持打开。
    await island.click('#mWheel [data-wheel="acts"]');
    await expect(island.locator('#mActions')).toBeVisible();
    await expect(island.locator('#mActions #mActClose')).toBeVisible();
    await island.locator('#mActions [data-act]:not([disabled])').first().click();
    await expect.poll(() => island.evaluate(() => window.island.status.show)).toBeTruthy();
    await expect(island.locator('#mActions')).toBeVisible();
    await island.click('#mActions #mActClose');
    await expect(island.locator('#mActions')).toBeHidden();

    // 轮盘里的「跟拍」才把镜头交给 Miya。
    await island.evaluate(() => window.island.followMode('leave'));
    await island.evaluate(() => window.island.followMode('companion'));
    await expect.poll(() => island.evaluate(() => window.island.status.mode)).toBe('follow');
    await expect.poll(anchor, { timeout: 30000 }).not.toBeNull();
    const near = await anchor();
    const spot = at({ x: near.x, y: near.y + 60 });
    await page.mouse.click(spot.x, spot.y, { button: 'right' });
    await expect.poll(wheelShown).toBe(true);
    expect((await status()).following).toBe(false);
    await island.evaluate(() => document.querySelector('#mWheel [data-wheel="follow"]').click());
    await expect.poll(() => island.evaluate(() => window.island.status.following)).toBe(true);
    await expect(island.locator('#mDock')).toBeHidden();
  } finally {
    await app?.close();
  }
});
