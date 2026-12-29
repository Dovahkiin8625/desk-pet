import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('小岛 · 右下角三渲二按钮切换赛璐珞风格', async () => {
  test.setTimeout(95000);
  const data = await mkdtemp(join(tmpdir(), 'island-toon-'));
  let app;
  try {
    await seedGrowth(data);
    await writeFile(join(data, 'assistant.json'), JSON.stringify({
      greeting: { enabled: false }, tts: { enabled: false }, llm: { enabled: false }
    }));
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
    // 监听要早于小岛加载：着色器编译失败发生在第一帧，那时场景 API 还没就绪。
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e.message)));
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    await island.waitForFunction(() => !!window.island?.status);

    // 画风开关在右下角系统按钮打开的系统页面里，默认是写实风格。
    const systemButton = island.locator('#systemButton');
    await expect(systemButton).toBeVisible();
    expect(await island.evaluate(() => window.island.status.toon)).toBe(false);
    // 固定春日下午。缩小整帧后比较色彩，避免把移动的花瓣、浪花当成风格变化。
    for (const [id, label] of [['season', '春日'], ['weather', '晴朗'], ['time', '午后']]) {
      await island.click('#' + id);
      await island.locator('#options').getByText(label, { exact: true }).click();
    }
    await systemButton.click();
    await expect(island.locator('#systemPanel')).toBeVisible();
    const toon = island.locator('#sysToon [data-toon="1"]');
    const realistic = island.locator('#sysToon [data-toon="0"]');
    await expect(toon).toBeVisible();
    const sample = () => island.evaluate(async () => {
      const thumb = document.createElement('canvas');
      thumb.width = 48;
      thumb.height = 32;
      const ctx = thumb.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      await new Promise(requestAnimationFrame);
      ctx.drawImage(document.getElementById('view'), 0, 0, thumb.width, thumb.height);
      return Array.from(ctx.getImageData(0, 0, thumb.width, thumb.height).data);
    });
    const original = await sample();
    const difference = pixels => pixels.reduce((sum, v, i) => sum + Math.abs(v - original[i]), 0) / pixels.length;
    await toon.click();
    await expect.poll(() => island.evaluate(() => window.island.status.toon)).toBe(true);
    await expect(toon).toHaveAttribute('aria-pressed', 'true');
    await expect(island.locator('#toast')).toContainText('三渲二');
    const change = difference(await sample());
    expect(change).toBeGreaterThan(5);

    // 切回写实，确认画面随选择一起恢复。
    await realistic.click();
    await expect.poll(() => island.evaluate(() => window.island.status.toon)).toBe(false);
    await expect(toon).toHaveAttribute('aria-pressed', 'false');
    await expect(realistic).toHaveAttribute('aria-pressed', 'true');
    expect(difference(await sample())).toBeLessThan(change * .6);
    // 着色器一旦编译失败，岛上的木屋、树、岩石会整体消失，画面只剩水面。
    expect(errors.filter(e => /Shader Error|redefinition|not compiled/i.test(e))).toEqual([]);
  } finally {
    await app?.close();
    await rm(data, { recursive: true, force: true });
  }
});
