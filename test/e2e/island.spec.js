import { openIslandActivity } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('小岛 · 入口、八向试穿、动作打断与桌面可见性', async () => {
  test.setTimeout(95000);
  const data = await mkdtemp(join(tmpdir(), 'island-'));
  let app;
  try {
    await seedGrowth(data);
    app = await electron.launch({
      args: [process.cwd()],
      env: { ...process.env, DESK_PET_USER_DATA: data, DESK_PET_E2E: '1' },
    });
    const desktop = await app.firstWindow();
    await desktop.waitForFunction(() => window.__pet?.modelLoaded);
    const menu = await app.evaluate(() => globalThis.__e2eTrayMenu().items.map(i => i.label));
    expect(menu).toContain('Miya 的小岛');
    await desktop.evaluate(() => window.pet.openPanel());
    const find = part => app.windows().find(w => w.url().includes('/renderer/'+part+'/index.html'));
    await expect.poll(() => !!find('panel')).toBe(true);
    await find('panel').click('#pet-avatar');
    await expect.poll(() => !!find('growth')).toBe(true);
    const page = find('growth');
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const current = () => island.evaluate(() => window.island.outfit);
    const visible = () => app.evaluate(() => globalThis.__e2ePetVisible());
    await expect(page.locator('#wardrobe,#music-tab,.tab[data-tab="backpack"],.tab[data-tab="travel"]')).toHaveCount(0);
    const start = await current();
    await expect.poll(visible).toBe(false);
    await openIslandActivity(page, 'wardrobe');
    const other = await page.evaluate(async id =>
      (await window.pet.islandWardrobe()).find(o => o.ready && o.unlocked && o.id !== id)?.id, start);
    if (other) {
      await page.click('#closet-rail [data-id="'+other+'"]');
      await expect(page.locator('#fit-info')).toContainText('试穿中');
    }
    await page.click('#fit-walk');
    for (let i = 0; i < 8; i++) {
      await island.waitForFunction(i => {
        const frame = window.island.status.fitting;
        return frame?.[0] === i && frame[1] < 32;
      }, i);
      await page.click('#fit-next');
    }
    await page.click('#closet-close');
    expect(await current()).toBe(start);
    if (other) {
      await openIslandActivity(page, 'wardrobe');
      await page.click('#closet-rail [data-id="'+other+'"]');
      await page.click('#wear');
      await expect.poll(current).toBe(other);
      expect(await desktop.evaluate(async () => (await window.pet.getSettings()).outfitId)).toBe(other);
      const ack = await desktop.evaluate(id => window.pet.switchOutfit(id), start);
      expect(ack.ok).toBe(true);
      await expect.poll(current).toBe(start);
    }
    await expect(page.locator('#mEnter')).toHaveAttribute('aria-pressed','false');
    await expect(island.locator('#mEnter')).toHaveCount(0);
    await page.click('#mEnter');
    await expect(page.locator('#mEnter')).toHaveAttribute('aria-pressed','true');
    await expect(island.locator('#islandChart [data-place="7"]')).toBeDisabled();
    await island.click('#islandChart [data-place="9"]');
    await island.waitForFunction(() => window.island.status.mode === 'go');
    await island.click('#mHold');
    await island.click('#mTo');
    await page.keyboard.press('Escape');
    await expect(island.locator('#mPlaces')).toBeHidden();
    await expect(island.locator('#mDock')).toBeVisible();
    await openIslandActivity(page, 'wardrobe');
    await page.keyboard.press('Escape');
    await expect(island.locator('#mDock')).toBeVisible();
    await island.click('#mAct');
    await island.locator('[data-act]').first().click();
    await island.waitForFunction(() => !!window.island.status.show);
    await page.keyboard.down('d');
    await island.waitForFunction(() => window.island.status.action === 'step' && window.island.status.direction === 2);
    await page.keyboard.up('d');
    expect(await island.evaluate(() => window.island.status.show)).toBe('');
    await page.keyboard.press('m');
    await expect(page.locator('#mEnter')).toHaveAttribute('aria-pressed','false');
    await island.click('#loc');
    await island.locator('#places button').filter({hasText:'听泉后院'}).click();
    // Walk the actual collision path in both directions. Allow a frame of
    // travel after the threshold instead of relying on fixed sleep times.
    async function walk(key,axis,end,sign) {
      await page.keyboard.down(key);
      try {
        await island.waitForFunction(([axis,end,sign]) =>
          (window.island.status.position[axis]-end)*sign >= 0,[axis,end,sign],{timeout:9500});
      } finally {
        await page.keyboard.up(key);
      }
    }
    await walk('d','x',3.36,1);
    await walk('w','z',-20.79,-1);
    await walk('a','x',-1.93,-1);
    await island.waitForFunction(() => Math.abs(window.island.status.position.y - 9.52)<.02);
    await walk('d','x',3.38,1);
    await walk('s','z',-11.4,1);
    await expect(island.locator('#loc span')).toHaveText('听泉后院');
    await page.keyboard.press('n');
    await expect(island.locator('#mapBody')).toBeHidden();
    await island.click('#foldMap');
    await island.click('#islandChart [data-place="2"]');
    await expect(island.locator('#houseChart')).toBeVisible();
    // Project from the default room camera, using viewport height for the vertical FOV.
    const view = island.locator('#view');
    const {width, height} = await view.boundingBox();
    for (const [id, dx, dy, gear, panel, close] of [
      [3, -330, 65, '背包', '#panel-backpack', '#sheet-close'],
      [4, -249, -27, '衣橱', '#closet-close', '#closet-close'],
    ]) {
      await island.click('#houseChart [data-place="' + id + '"]');
      await expect(island.locator('#quickGear')).toContainText(gear);
      await view.click({position:{x:width/2 + height*dx/798, y:height/2 + height*dy/798}});
      await expect(page.locator(panel)).toBeVisible();
      await page.click(close);
      await island.click('#quickGear');
      await expect(page.locator(panel)).toBeVisible();
      await page.click(close);
    }
    await island.click('#houseChart [data-place="1"]');
    await expect(island.locator('#islandChart')).toBeVisible();
    await page.click('#minimize');
    await expect.poll(visible).toBe(true);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()
      .find(w => w.webContents.getURL().includes('/renderer/growth/')).restore());
    await expect.poll(visible).toBe(false);
    await page.click('#win-close');
    await expect.poll(visible).toBe(true);
  } finally {
    await app?.close();
    await rm(data, {recursive:true,force:true});
  }
});
