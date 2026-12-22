import { openIslandActivity } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('小岛 · 唱片接力、舞蹈、南湾邮局与听泉八音', async () => {
  test.setTimeout(100000);
  const data = await mkdtemp(join(tmpdir(), 'island-life-'));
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
    const find = name => app.windows().find(w => w.url().includes('/renderer/' + name + '/index.html'));
    await expect.poll(() => !!find('panel')).toBe(true);
    await find('panel').click('#pet-avatar');
    await expect.poll(() => !!find('growth')).toBe(true);
    const page = find('growth');
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const placeIds = { '南湾码头':6, '听泉后院':8 };
    const visit = async place => {
      await island.evaluate(index => {
        const btn = [...document.querySelectorAll('#hud [data-place]')].find(b => Number(b.dataset.place) === index);
        if (!btn) throw Error('找不到地点按钮：' + index);
        btn.click();
      }, placeIds[place]);
    };
    await page.click('[data-book="calendar"]');
    await expect(page.locator('#daily-entry')).toBeVisible();
    await page.click('[data-book="badges"]');
    await expect(page.locator('#panel-badges .badge-group[data-group="小岛"] .badge img')).toHaveCount(6);
    await page.click('[data-book="backpack"]');
    await page.click('#backpack-tabs .backpack-tab:has-text("木屋装饰")');
    await page.locator('#trinket-shelf .trinket-slot').nth(2).click();
    await page.click('#item-wear');
    await island.click('[data-suite="2"]');
    await island.selectOption('#decor select','3');
    await island.click('[data-suite="0"]');
    expect(await island.evaluate(()=>window.island.guide.style)).toBe('分房布置');
    await island.click('#decorClose');
    await island.click('#isleButton');
    await expect(island.locator('[data-play]')).toHaveCount(9);
    await island.click('#lifeGuide');
    await expect(page.locator('#panel-guide')).toContainText('南湾渔夫锅');
    await page.click('#sheet-close');
    await page.click('#avatar-wrap');
    await expect(page.locator('#resident-name')).toHaveText('Miya');
    await page.keyboard.press('Escape');
    await island.click('#isleButton');
    await island.click('[data-play="vinyl"]');
    await expect(page.locator('#panel-music')).toBeVisible();
    await page.click('#play-track');
    await page.waitForFunction(() => document.querySelector('#deck').currentTime > 0);
    await page.click('#sheet-close');
    expect(await page.locator('#deck').evaluate(a => a.paused)).toBe(false);
    await island.click('#quickRecord');
    await page.click('#next-track');
    await expect(page.locator('#track-title')).not.toHaveText('潮汐来信');
    await page.click('#repeat-track');
    expect(await page.locator('#deck').evaluate(a => a.loop)).toBe(true);
    await openIslandActivity(page, 'backpack');
    await page.locator('.trinket-slot[data-kind="record"]').first().click();
    await page.waitForFunction(() => document.querySelector('#item-audio').currentTime > 0);
    expect(await page.locator('#deck').evaluate(a => a.paused)).toBe(true);
    await page.locator('#item-audio').evaluate(a => { a.currentTime = 12; });
    await page.click('#take-record');
    await page.waitForFunction(() => !document.querySelector('#deck').paused && document.querySelector('#deck').currentTime >= 12);
    await page.click('#dance');
    await island.waitForFunction(() => window.island.status.show?.startsWith('act-dance-'));
    await island.click('#mExit');
    await visit('南湾码头');
    await island.click('#quickPost');
    await expect(page.locator('#travel-map')).toBeVisible();
    await page.click('#sheet-close');
    await visit('听泉后院');
    await island.click('#quickEcho');
    await island.evaluate(() => {
      window.demo = [];
      new MutationObserver(events => {
        const changed = new Set(events.map(e => e.target));
        for (const target of changed) if (target.matches('.lit')) window.demo.push(Number(target.dataset.note));
      }).observe(document.querySelector('.notes'), { attributes: true, subtree: true, attributeFilter: ['class'] });
    });
    const state = mode => island.waitForSelector('#echoGame[data-mode="' + mode + '"]');
    const listen = async () => {
      await island.evaluate(() => { window.demo = []; });
      await island.click('#echoNext');
      await state('answer');
      return island.evaluate(() => window.demo);
    };
    const first = await listen();
    await island.click('[data-note="' + ((first[0] + 1) % 5) + '"]');
    await state('retry');
    for (let n = 3; n <= 8; n++) {
      const phrase = await listen();
      expect(phrase).toHaveLength(n);
      expect(phrase.slice(0, 3)).toEqual(first);
      for (const i of phrase) await page.keyboard.press(String(i + 1));
      await state(n === 8 ? 'done' : 'win');
    }
    await page.keyboard.press('Escape');
    await expect(island.locator('#echoGame')).toBeHidden();
    await island.click('#isleButton');
    await island.click('[data-play="echo"]');
    await expect(island.locator('#echoBest')).toContainText('8 / 8');
    await island.click('#echoExit');
    await page.click('[data-book="calendar"]');
    await expect(page.locator('#daily-entry')).toContainText('弹对了8个音');
    await page.click('[data-book="backpack"]');
    await page.locator('.trinket-slot[data-kind="record"]').first().click();
    await page.click('#display-item');
    await expect(island.locator('#placeBar')).toBeVisible();
    await page.keyboard.press('Escape');
    await island.evaluate(()=>localStorage.setItem('qifeng.island.pantry.1',JSON.stringify({fish:1})));
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#island')?.contentWindow?.island);
    const scene=page.frameLocator('#island');
    await scene.locator('#isleButton').click();
    await scene.locator('[data-play="food"]').click();
    await scene.locator('[data-dish="0"]').click();
    await scene.getByText('和 Miya 一起吃',{exact:true}).click({timeout:15000});
    await page.click('[data-book="calendar"]');
    await expect(page.locator('#daily-entry')).toContainText('分享了海盐鲜鱼汤');
    await page.click('#sheet-close');
  } finally {
    await app?.close();
    await rm(data, {recursive:true,force:true});
  }
});
