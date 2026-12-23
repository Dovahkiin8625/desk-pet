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

    // 按钮在小岛右下角那一排工具里，默认是写实风格。
    const toon = island.locator('#toon');
    await expect(toon).toBeVisible();
    expect(await island.evaluate(() => window.island.status.toon)).toBe(false);
    await toon.click();
    await expect.poll(() => island.evaluate(() => window.island.status.toon)).toBe(true);
    await expect(toon).toHaveClass(/\bon\b/);
    await expect(island.locator('#toast')).toContainText('三渲二');

    // 再点一次回到写实，材质上的 define 也要跟着摘干净。
    await toon.click();
    await expect.poll(() => island.evaluate(() => window.island.status.toon)).toBe(false);
    await expect(toon).not.toHaveClass(/\bon\b/);
    // 着色器一旦编译失败，岛上的木屋、树、岩石会整体消失，画面只剩水面。
    expect(errors.filter(e => /Shader Error|redefinition|not compiled/i.test(e))).toEqual([]);
  } finally {
    await app?.close();
    await rm(data, { recursive: true, force: true });
  }
});
