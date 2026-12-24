import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('diag', async () => {
  test.setTimeout(120000);
  const data = await mkdtemp(join(tmpdir(), 'diag-'));
  let app;
  try {
    await seedGrowth(data);
    app = await electron.launch({ args: [process.cwd()], env: { ...process.env, DESK_PET_USER_DATA: data, DESK_PET_E2E: '1' } });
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
    const info = () => island.evaluate(() => ({
      cls: document.body.className,
      lock: document.pointerLockElement?.id || null,
      climate: getComputedStyle(document.getElementById('climate')).display,
      map: getComputedStyle(document.getElementById('map')).display,
      mapPE: getComputedStyle(document.getElementById('map')).pointerEvents,
      cursor: getComputedStyle(document.getElementById('view')).cursor,
    }));
    await island.evaluate(() => {
      window.__ev = [];
      document.addEventListener('pointerlockchange', () => __ev.push('plc:' + !!document.pointerLockElement));
      addEventListener('blur', () => __ev.push('blur'));
      document.addEventListener('pointerlockerror', () => __ev.push('ple'));
    });
    const r = await island.evaluate(() => window.island.followMode('camera'));
    console.log('FOLLOW RET', r, JSON.stringify(await island.evaluate(() => ({ cls: document.body.className, lock: document.pointerLockElement?.id || null }))));
    await island.waitForTimeout(100);
    console.log('AFTER 100', JSON.stringify(await info()), JSON.stringify(await island.evaluate(() => window.__ev)));
    await island.waitForTimeout(500);
    console.log('AFTER 600', JSON.stringify(await info()), JSON.stringify(await island.evaluate(() => window.__ev)));
  } finally {
    await app?.close();
    await rm(data, { recursive: true, force: true });
  }
});
