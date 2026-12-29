// 旅游页：地图、悬停卡片、点省出发。
import { openIslandActivity, clickBook } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-travel');

async function launch(userData = USER_DATA) {
  const app = await electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: userData,
      DESK_PET_E2E: '1',
    },
  });
  const pet = await app.firstWindow();
  await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
  return { app, pet };
}

async function findWindow(app, part) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    for (const w of app.windows()) {
      if (w.url().includes(part)) return w;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

async function openGrowth(app, pet) {
  await pet.evaluate(() => window.pet.openPanel());
  const panel = await findWindow(app, '/renderer/panel/index.html');
  await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
  await panel.evaluate(() => document.querySelector('#pet-avatar').click());
  const growth = await findWindow(app, '/renderer/growth/index.html');
  if (!growth) throw new Error('成长窗口没有出现');
  await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, { timeout: 15000 });
  return growth;
}

test('旅游页：全页地图、悬停卡片与点省出发', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    const growth = await openGrowth(app, pet);

    await openIslandActivity(growth, 'mail');
    await growth.waitForSelector('#travel-map .travel-prov', { timeout: 15000 });

    // 三十四个省级单位都在地图上，初始全灰（未去过）。
    const provinces = await growth.$$eval('#travel-map .travel-prov', (els) => els.length);
    expect(provinces).toBeGreaterThanOrEqual(34);
    const allGray = await growth.$$eval(
      '#travel-map .travel-prov:not(.visited):not(.done)',
      (els) => els.length,
    );
    expect(allGray).toBe(provinces);

    // 南海诸岛插图画出来了。
    await growth.waitForSelector('#travel-map .travel-inset-island', { timeout: 5000 });

    // 左边那一栏：身上这套服装出门时的片（系统内置动作，不在动作菜单里）。
    const travelClips = await growth.$$eval('#travel-clips video', (els) =>
      els.map((el) => el.getAttribute('src') || ''),
    );
    expect(travelClips.length).toBeGreaterThan(0);
    expect(travelClips.length).toBeLessThanOrEqual(4);
    expect(travelClips[0]).toContain('0. 系统动作');

    // 一次只露一片，剩下的自己随机换。
    const visible = await growth.$$eval(
      '#travel-clips .travel-clip',
      (els) => els.filter((e) => !e.hidden).length,
    );
    expect(visible).toBe(1);

    // 出行信息上方不放图。
    expect(await growth.$$eval('#travel-trip img', (els) => els.length)).toBe(0);

    // 还没出发时，人物上方写的是「还没出发」。
    await expect(growth.locator('#travel-trip')).toContainText('还没出发');

    // 统计摆在地图左上角，不是一张卡片。
    const statsBox = await growth.$('#travel-stats');
    expect(statsBox).not.toBeNull();
    const statsInMap = await growth.$eval('#travel-stats', (e) => e.closest('.travel-map-wrap') !== null);
    expect(statsInMap).toBe(true);
    const statsClass = await growth.$eval('#travel-stats', (e) => e.className);
    expect(statsClass).not.toContain('card');

    // 种一份存档：海南只有一个景点且已去过（全绿）；湖南去过张家界，凤凰古城未去（黄色）。
    await app.evaluate(() =>
      globalThis.__e2eGrowth.apply({
        travel: {
          visited: {
            海南: {
              count: 3,
              at: Date.now(),
              destinations: ['hainan-sanya', 'hainan-haitou', 'hainan-yalongwan'],
            },
            湖南: { count: 1, at: Date.now(), destinations: ['hunan-zhangjiajie'] },
          },
        },
      }),
    );
    await growth.waitForFunction(() => {
      const hai = document.querySelector('#travel-map .travel-prov[data-name="海南"]');
      const hu = document.querySelector('#travel-map .travel-prov[data-name="湖南"]');
      return !!hai?.classList.contains('done') && !!hu?.classList.contains('visited');
    }, {}, { timeout: 15000 });

    // 悬停湖南：浮出半透明卡片，写着去过几次、去过哪些景点。
    await growth.hover('#travel-map .travel-prov[data-name="湖南"]');
    await growth.waitForSelector('#travel-hover:not([hidden])', { timeout: 5000 });
    const hoverText = await growth.textContent('#travel-hover');
    expect(hoverText).toContain('湖南');
    expect(hoverText).toContain('去过 1 次');
    expect(hoverText).toContain('张家界');
    expect(hoverText).not.toContain('凤凰古城');

    // 点错了：会先问一句，选「再想想」就哪儿也不去。
    await growth.click('#travel-map .travel-prov[data-name="广东"]');
    await growth.waitForSelector('.miya-confirm', { timeout: 5000 });
    await growth.click('.miya-confirm button:has-text("再想想")');
    await growth.waitForSelector('.miya-confirm', { state: 'detached', timeout: 5000 });
    expect(await growth.$('.travel-trip-card')).toBeNull();

    // 还没出发：盲盒出行按钮在人物上方那一条。
    await expect(growth.locator('#travel-blindbox')).toBeVisible();

    // 点湖南：先问一句，确认后才出发；行程卡出现，湖南被高亮（current）。
    await growth.click('#travel-map .travel-prov[data-name="湖南"]');
    await growth.waitForSelector('.miya-confirm', { timeout: 5000 });
    await growth.click('.miya-confirm button:has-text("出发")');
    await growth.waitForSelector('.travel-trip-card', { timeout: 15000 });
    const current = await growth.$$eval('#travel-map .travel-prov.current', (els) =>
      els.map((e) => e.dataset.name),
    );
    expect(current).toContain('湖南');

    // 人物上方换成当前这趟的目的地，人物后面也换上这趟的底图。
    await expect(growth.locator('#travel-trip')).toContainText('湖南');
    const stageBg = await growth.$eval('#travel-stage-bg', (e) => e.style.getPropertyValue('--travel-stage-bg'));
    expect(stageBg).not.toBe('');

    // 在路上：盲盒出行按钮收起来。
    await expect(growth.locator('#travel-blindbox')).toBeHidden();
    // 按钮在左边那一栏里，人物的上方。
    const blindboxInSide = await growth.$eval('#travel-blindbox', (e) =>
      Boolean(e.closest('.travel-side')),
    );
    expect(blindboxInSide).toBe(true);

    // 中途结束：行程卡上有「结束旅行」，确认后行程卡消失。
    await growth.click('.travel-trip-stop');
    await growth.waitForSelector('.miya-confirm', { timeout: 5000 });
    await growth.click('.miya-confirm button:has-text("回家")');
    await growth.waitForSelector('.travel-trip-card', { state: 'detached', timeout: 15000 });
  } finally {
    await app.close();
  }
});

test('日记的「旅行笔记」页里有旅行笔记', async () => {
  const dir = join(ROOT, '.tmp-e2e-travel-note');
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const { app, pet } = await launch(dir);
  try {
    const growth = await openGrowth(app, pet);

    // 种一篇笔记进去：带照片墙、摘句和路上记下的几句。
    await app.evaluate(() =>
      globalThis.__e2eGrowth.apply({
        travel: {
          notes: [
            {
              id: 'n-e2e',
              destinationId: 'hunan-zhangjiajie',
              province: '湖南',
              name: '张家界',
              title: '雾里的峰林',
              text: '云在峰林之间来回走。',
              image: '/assets/travel/art/hunan-zhangjiajie.webp',
              photo: '',
              photos: [{ id: 'p1', url: '/assets/travel/art/hunan-zhangjiajie.webp', title: '峰林' }],
              quotes: [{ text: '先天下之忧而忧，后天下之乐而乐。', source: '宋·范仲淹《岳阳楼记》' }],
              lines: ['雾在峰林之间散了又聚。'],
              at: Date.now(),
            },
          ],
        },
      }),
    );

    await clickBook(growth, 'calendar');
    if (await growth.locator('#card-modal').isVisible()) await growth.click('#card-close');
    await growth.click('#diary-tabs .subtab[data-diary="notes"]');
    await growth.waitForSelector('.diary-note');
    const labels = await growth.$$eval('.diary-note .diary-note-body b', (els) =>
      els.map((e) => e.textContent),
    );
    expect(labels).toContain('雾里的峰林');

    // 点开是手账页：正文、照片墙、摘句、路上记下的。
    await growth.click('.diary-note');
    await growth.waitForSelector('#note-modal:not([hidden])');
    await expect(growth.locator('#note-text')).toContainText('云在峰林之间');
    await expect(growth.locator('#note-photo-wall img')).toHaveCount(1);
    await expect(growth.locator('#note-quote-list')).toContainText('先天下之忧而忧');
    await expect(growth.locator('#note-line-list')).toContainText('雾在峰林之间散了又聚');
  } finally {
    await app.close();
  }
});
