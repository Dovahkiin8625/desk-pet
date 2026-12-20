// 成长系统的端到端验证。
//
// 覆盖几件事：
//   1. 面板输入框左侧挂着 Miya 的头像，点它能打开成长窗口；
//   2. 藏品是随机解锁的：一级一级开，一级开一两件；
//   3. 没解锁的藏品，藏品页与形象抽屉里都不出现。
//
// 藏品开出来的是哪几样取决于存档里的种子，所以这里的断言都拿
// 「主进程里那份已解锁名单」当基准，不写死具体开了哪几样。
import { openIslandActivity } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { cumulativeExp } from '../../src/shared/growth.js';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-growth');

/** 启动应用（E2E 模式：不抢单实例锁，用临时 userData）。 */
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

/** 在所有窗口里按 URL 找某一个。 */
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

/** 打开插件面板，返回那个窗口。 */
async function openPanel(app, pet) {
  await pet.evaluate(() => window.pet.openPanel());
  const panel = await findWindow(app, '/renderer/panel/index.html');
  if (!panel) throw new Error('面板窗口没有出现');
  await panel.waitForLoadState('domcontentloaded');
  await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
  return panel;
}

/** 打开成长窗口，返回那个窗口。 */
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

/** 主进程里那份已解锁名单，按种类分。 */
async function unlockedByKind(app) {
  return app.evaluate(() => {
    const items = globalThis.__e2eGrowth?.view?.()?.collectibles || [];
    const out = {};
    for (const it of items) {
      if (!it.unlocked) continue;
      (out[it.kind] ||= []).push(it.id);
    }
    return out;
  });
}

/** 直接指定解锁哪几样：给的是完整名单。 */
async function setUnlocked(app, keys, level = 30) {
  // 主进程里的 evaluate：第一个参数是 electron，第二个才是传进去的值。
  await app.evaluate(
    (_electron, [ks, lv]) => globalThis.__e2eGrowth.apply({ level: lv, unlocked: ks }),
    [keys, level],
  );
}

/** 写一份成长档案：等级与徽章都种上，免得启动时连着弹徽章气泡。 */
async function seedProfile(dir, level = 1) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const now = Date.now();
  const achievements = {};
  for (const id of [
    'meet',
    'night',
    'hour1',
    'hour3',
    'lv5',
    'lv10',
    'lv20',
    'lv25',
    'act10',
    'act30',
    'themes7',
  ]) {
    achievements[id] = now;
  }
  await writeFile(
    join(dir, 'growth.json'),
    JSON.stringify({
      version: 1,
      exp: cumulativeExp(level),
      level,
      createdAt: now,
      lastSettleAt: now,
      runtimeMs: 0,
      checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
      quiz: { asked: 0, answered: 0, correct: 0, streak: 0, bestStreak: 0 },
      achievements,
      unlocked: {},
      unlockLevels: {},
    }),
    'utf8',
  );
}

/** 一份写定的解锁名单：六类各来几样。 */
const SAMPLE_UNLOCKS = [
  'avatar:aurora-deer',
  'avatar:blackboard-owl',
  'frame:arc-angel',
  'frame:arc-astral',
  'wallpaper:star-meadow',
  'wallpaper:misty-bamboo',
  'theme:cool',
  'theme:ink',
  'action:sleepy',
  'action:wave',
  'house:living/day/day--tea',
  'house:living/night/night--tea',
  'house:bedroom/day/day--lie',
];

test.describe('成长系统', () => {
  test.beforeAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await mkdir(USER_DATA, { recursive: true });
  });

  test.afterAll(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test('面板：输入框左侧是头像，点它打开成长窗口', async () => {
    const { app, pet } = await launch();
    try {
      const panel = await openPanel(app, pet);

      const avatar = panel.locator('#pet-avatar');
      await expect(avatar).toHaveCount(1);
      await expect(avatar).toBeVisible();
      const src = await avatar.getAttribute('src');
      expect(String(src || '')).toContain('avatar');

      // 点头像 → 成长窗口。
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      // 这一下不能报错：invoke 的回执要被结构化克隆，
      // 窗口对象克隆不了，克隆不了就是 "An object could not be cloned"。
      const invokeError = await panel.evaluate(async () => {
        try {
          await window.panel.openGrowth();
          return null;
        } catch (err) {
          return String(err?.message || err);
        }
      });
      expect(invokeError).toBeNull();
    } finally {
      await app.close();
    }
  });

  test('成长页：头像、名字、等级、徽章墙、打卡', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      // 头像：跟着当前形象走。
      const avatarSrc = await growth.locator('#avatar').getAttribute('src');
      expect(String(avatarSrc || '')).toContain('avatar');
      // 名字跟人设名，等级从 1 起。
      expect((await growth.locator('#name').innerText()).trim()).toBe('Miya');
      // 等级是文字，在名字右边。
      expect(await growth.locator('#title-row #level').count()).toBe(1);
      expect((await growth.locator('#level').innerText()).trim()).toBe('Lv.1');
      // 年龄不再显示；陪伴时长收进好感度的悬浮提示里。
      expect(await growth.locator('#age').count()).toBe(0);
      expect(await growth.locator('#runtime').count()).toBe(0);
      await growth.locator('#affection-chip').hover();
      expect((await growth.locator('#affection-tip-runtime').innerText()).trim()).toContain('陪伴');
      await growth.locator('#name').hover();
      expect(await growth.locator('#level-icons').count()).toBe(0);
      expect(await growth.locator('.lv-icon').count()).toBe(0);
      // 徽章墙：54 枚格子（在「徽章」tab 里）。
      await growth.click('.tab[data-tab="badges"]');
      await expect(growth.locator('#panel-badges .badge')).toHaveCount(54);

      // 奖励预告：没有这一块了。
      await expect(growth.locator('#rewards')).toHaveCount(0);

      // 打卡：右上角一个图标按钮，点一次就加经验；打过了它变成打开打卡日历。
      const button = growth.locator('#checkin');
      await expect(button).toBeVisible();
      await expect(button).toBeEnabled();
      await expect(button).toHaveAttribute('title', '打卡');
      await growth.evaluate(() => document.querySelector('#checkin').click());
      await growth.waitForFunction(
        () => document.querySelector('#checkin')?.getAttribute('title') === '打卡日历',
        null,
        { timeout: 15000 },
      );
    } finally {
      await app.close();
    }
  });

  test('成长页：控制台四块，徽章墙与藏品页', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      // 四个 tab 都在。
      await expect(growth.locator('.tab')).toHaveCount(4);
      // 头图那条徽章带：没挑过的时候是空的。
      await expect(growth.locator('#unlocked-badges img')).toHaveCount(0);

      // 徽章 tab：五组分区，54 枚格子，未解锁的是灰章。
      await growth.click('.tab[data-tab="badges"]');
      await expect(growth.locator('#panel-badges .badge-group')).toHaveCount(5);
      await expect(growth.locator('#panel-badges .badge')).toHaveCount(54);
      await expect(growth.locator('#panel-badges .badge.locked').first()).toBeVisible();

      // 54 枚图都得真的加载出来（素材缺失时要看得见，不能一片空白）。
      const loaded = await growth.locator('#panel-badges .badge img').evaluateAll((els) =>
        els.filter((el) => el.complete && el.naturalWidth > 0).length,
      );
      expect(loaded).toBe(54);

      // 点一枚看条件。
      await growth.locator('#panel-badges .badge').first().click();
      await expect(growth.locator('#badge-detail .detail-name')).not.toBeEmpty();

      // 收藏 tab：主题清单在「主题」那一页，只列解锁了的那几个。
      await growth.click('.tab[data-tab="collection"]');
      await growth.click('#collection-tabs .subtab[data-collect="themes"]');
      const themeNames = await growth.locator('#panel-collection .theme-item .theme-name').allInnerTexts();
      expect(themeNames.length).toBeGreaterThan(0);
      // 一级的时候只有默认主题是开的。
      expect(themeNames).toEqual(['暖阳']);

      // 每个主题都带一张明暗两色的色板预览。
      await expect(growth.locator('#panel-collection .theme-item .theme-swatch')).toHaveCount(
        await growth.locator('#panel-collection .theme-item').count(),
      );
      await expect(growth.locator('#panel-collection .theme-swatch .swatch-pane')).toHaveCount(
        (await growth.locator('#panel-collection .theme-item').count()) * 2,
      );

      // 没解锁的主题点了也没用（门禁在主进程侧）。
      const gate = await growth.evaluate(async () => ({
        locked: await window.pet.growthSetTheme('cool'),
        ok: await window.pet.growthSetTheme('warm'),
      }));
      expect(gate.locked).toBe(false);
      expect(gate.ok).toBe(true);
    } finally {
      await app.close();
    }
  });

  test('成长页：徽章能点选展示，顺序按点的先后', async () => {
    // 独立的 userData：种几枚已解锁的徽章，才有点得挑。
    const dir = join(ROOT, '.tmp-e2e-growth-badges');
    await seedProfile(dir, 1);

    const { app, pet } = await launch(dir);
    try {
      const growth = await openGrowth(app, pet);

      // 没挑的时候，头图那条徽章带是空的。
      await expect(growth.locator('#unlocked-badges img')).toHaveCount(0);

      await growth.click('.tab[data-tab="badges"]');

      // 点的顺序就是展示的顺序。
      await growth.locator('#panel-badges .badge[data-badge="hour1"]').click();
      await growth.locator('#panel-badges .badge[data-badge="meet"]').click();
      // 点一枚看条件。
      await expect(growth.locator('#badge-detail .detail-name')).toContainText('初次相遇');
      await expect
        .poll(() =>
          growth
            .locator('#unlocked-badges img')
            .evaluateAll((els) => els.map((el) => el.title)),
        )
        .toEqual(['陪伴一小时', '初次相遇']);

      // 挑中的那两枚：边缘一圈高亮圆框。
      await expect(growth.locator('#panel-badges .badge[data-badge="hour1"]')).toHaveClass(/picked/);
      await expect(growth.locator('#panel-badges .badge[data-badge="meet"]')).toHaveClass(/picked/);

      // 没解锁的挑不进来。
      await growth.locator('#panel-badges .badge[data-badge="day365"]').click();
      await expect(growth.locator('#unlocked-badges img')).toHaveCount(2);

      // 再点一次就取消。
      await growth.locator('#panel-badges .badge[data-badge="hour1"]').click();
      await expect
        .poll(() =>
          growth
            .locator('#unlocked-badges img')
            .evaluateAll((els) => els.map((el) => el.title)),
        )
        .toEqual(['初次相遇']);

      // 徽章条自己占一行，在身份卡下面。
      const [stripBox, actionsBox, cardBox] = await Promise.all([
        growth.locator('#unlocked-badges').boundingBox(),
        growth.locator('.head-actions').boundingBox(),
        growth.locator('#identity-card').boundingBox(),
      ]);
      expect(stripBox.y).toBeGreaterThan(actionsBox.y);
      expect(stripBox.x).toBeGreaterThanOrEqual(cardBox.x);

      // 徽章的说明钉在顶上，滚下去也还看得见。
      const position = await growth
        .locator('#badge-detail')
        .evaluate((el) => getComputedStyle(el).position);
      expect(position).toBe('sticky');
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：升一级随机开一两件藏品', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-random');
    await seedProfile(dir, 1);
    const { app, pet } = await launch(dir);
    try {
      await openGrowth(app, pet);

      // 一级是起点：什么也没开。
      let count = await app.evaluate(
        () => (globalThis.__e2eGrowth.view().collectibles || []).filter((c) => c.unlocked).length,
      );
      expect(count).toBe(0);

      // 升到二级：开出一两件。
      await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 2 }));
      count = await app.evaluate(
        () => (globalThis.__e2eGrowth.view().collectibles || []).filter((c) => c.unlocked).length,
      );
      expect(count).toBeGreaterThanOrEqual(1);
      expect(count).toBeLessThanOrEqual(2);

      // 再升一级：又多开一两件，不会重复。
      await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 3 }));
      const after = await app.evaluate(
        () => (globalThis.__e2eGrowth.view().collectibles || []).filter((c) => c.unlocked).length,
      );
      expect(after).toBeGreaterThanOrEqual(count + 1);
      expect(after).toBeLessThanOrEqual(count + 2);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：藏品页只列解锁了的那几样', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-collect');
    await seedProfile(dir, 1);
    const { app, pet } = await launch(dir);
    try {
      await setUnlocked(app, SAMPLE_UNLOCKS);
      const growth = await openGrowth(app, pet);
      const unlocked = await unlockedByKind(app);

      await growth.click('.tab[data-tab="collection"]');

      // 头像：只列解锁了的那两张。
      await growth.click('#collection-tabs .subtab[data-collect="avatars"]');
      await expect(growth.locator('#collection-body .collect-grid .appearance-item')).toHaveCount(
        unlocked.avatar.length,
      );

      // 头像框：两张。
      await growth.click('#collection-tabs .subtab[data-collect="frames"]');
      await expect(growth.locator('#collection-body .collect-grid .appearance-item')).toHaveCount(
        unlocked.frame.length,
      );

      // 壁纸：解锁的几张才摆出来。
      await growth.click('#collection-tabs .subtab[data-collect="wallpapers"]');
      const wallpapers = growth.locator('#collection-body .wallpaper-cell');
      await expect(wallpapers).toHaveCount(unlocked.wallpaper.length);
      const shown = await wallpapers.evaluateAll((els) => els.map((el) => el.dataset.wallpaper));
      expect(shown.sort()).toEqual([...unlocked.wallpaper].sort());

      // 主题：默认主题加上解锁的那几个。
      await growth.click('#collection-tabs .subtab[data-collect="themes"]');
      const themeNames = await growth.locator('#panel-collection .theme-item .theme-name').allInnerTexts();
      expect(themeNames.length).toBe(unlocked.theme.length + 1);

      // 动作：三个免费待机加上解锁的那几个。
      await growth.click('#collection-tabs .subtab[data-collect="motions"]');
      await expect(growth.locator('#panel-collection .action-card')).toHaveCount(
        unlocked.action.length + 3,
      );

      // 家：解锁了场景片的房间才出现。
      await growth.click('#collection-tabs .subtab[data-collect="house"]');
      const roomTitles = await growth.locator('#collection-body .house-group > summary').allInnerTexts();
      expect(roomTitles.sort()).toEqual(['卧室', '客厅']);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：没解锁的换不动', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-gate');
    await seedProfile(dir, 1);
    const { app, pet } = await launch(dir);
    try {
      await setUnlocked(app, ['avatar:aurora-deer', 'theme:cool']);
      const growth = await openGrowth(app, pet);

      const gate = await growth.evaluate(
        async ([okId, lockedId]) => ({
          locked: await window.pet.growthSetAppearance('avatar', lockedId),
          ok: await window.pet.growthSetAppearance('avatar', okId),
        }),
        ['aurora-deer', 'blackboard-owl'],
      );
      expect(gate.locked).toBe(false);
      expect(gate.ok).toBe(true);

      // 没解锁的主题也换不了。
      expect(await growth.evaluate(() => window.pet.growthSetTheme('ink'))).toBe(false);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：形象小板上只摆解锁了的外观', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-drawer');
    await seedProfile(dir, 1);
    const { app, pet } = await launch(dir);
    try {
      await setUnlocked(app, ['avatar:aurora-deer', 'frame:arc-angel']);
      const growth = await openGrowth(app, pet);

      // 小板默认关着，点身份卡上那个图标才展开。
      await expect(growth.locator('#appearance-pop')).toBeHidden();
      await growth.click('#appearance-toggle');
      await expect(growth.locator('#appearance-pop')).toBeVisible();

      // 小板在身份卡下面，不压着卡片。
      const [cardBox, popBox] = await Promise.all([
        growth.locator('#identity-card').boundingBox(),
        growth.locator('#appearance-pop').boundingBox(),
      ]);
      expect(popBox.y).toBeGreaterThanOrEqual(cardBox.y + cardBox.height - 1);

      // 头像：「原头像」+ 解锁的那张 + 那个上传的加号。
      await expect(growth.locator('#appearance-avatars .appearance-item')).toHaveCount(3);
      await expect(growth.locator('#appearance-avatars .thumb.add')).toHaveCount(1);
      // 头像框：「无」+ 解锁的那一个。
      await expect(growth.locator('#appearance-frames .appearance-item')).toHaveCount(2);
      // 没有锁着的那几样了。
      await expect(growth.locator('.appearance-item.locked')).toHaveCount(0);

      // 小 tab 只有头像与头像框两页。
      await expect(growth.locator('#appearance-tabs .subtab')).toHaveCount(2);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：小板上能换头像', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-pick');
    await seedProfile(dir, 1);
    const { app, pet } = await launch(dir);
    try {
      await setUnlocked(app, ['avatar:aurora-deer', 'avatar:blackboard-owl']);
      const growth = await openGrowth(app, pet);

      await growth.click('#appearance-toggle');
      await expect(growth.locator('#appearance-pop')).toBeVisible();

      // 点一张解锁了的头像：小板上换的，头部那颗头像跟着换。
      await growth.locator('#appearance-avatars .appearance-item').nth(1).click();
      await growth.waitForFunction(
        () => String(document.querySelector('#avatar')?.src || '').includes('/assets/avatars/'),
        null,
        { timeout: 15000 },
      );
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('小窝：身份卡带形象，底部是控制台四块', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      // 控制台上四块：背包、成就、藏品、出行。都是图标按钮，在身份卡最底下。
      expect(
        await growth.locator('.tab').evaluateAll((els) => els.map((e) => e.dataset.tab)),
      ).toEqual(['backpack', 'badges', 'collection', 'travel']);
      expect(
        await growth.locator('.tab .dp-icon').evaluateAll((els) => els.map((e) => e.dataset.icon)),
      ).toEqual(['bag', 'pin', 'folder', 'globe']);
      expect(await growth.locator('#identity-card .tabs').count()).toBe(1);

      // 小窝的尺寸不再固定：窗口可以拖拽改大小。
      const resizable = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().includes('/renderer/growth/index.html'))
          ?.isResizable(),
      );
      expect(resizable).toBe(true);

      // 身份卡里的头像真的加载出来了。
      await growth.waitForFunction(
        () => {
          const el = document.querySelector('#avatar');
          return el && el.complete && el.naturalWidth > 0;
        },
        null,
        { timeout: 15000 },
      );

      // 打卡与换形象都在身份卡里：打卡在前，单独的日历按钮没有了。
      await expect(growth.locator('#checkin')).toBeVisible();
      await expect(growth.locator('#appearance-toggle')).toBeVisible();
      expect(
        await growth.locator('.head-actions button').evaluateAll((els) => els.map((e) => e.id)),
      ).toEqual(['checkin', 'appearance-toggle']);
      await expect(growth.locator('#cal-open')).toHaveCount(0);

      // 浮层页面：水平居中，四角都是圆的。
      await openIslandActivity(growth, 'backpack');
      const geom = await growth.locator('#sheet').evaluate((el) => {
        const b = el.getBoundingClientRect();
        return { x: b.x, w: b.width, radius: getComputedStyle(el).borderRadius, vw: innerWidth };
      });
      expect(Math.abs(geom.x + geom.w / 2 - geom.vw / 2)).toBeLessThan(2);
      expect(geom.radius).toBe('18px');
      // 面板开着时，身份卡底下的 tab 还在最上面：点得到，才能直接换一块面板。
      const tabHit = await growth.locator('.tab[data-tab="badges"]').evaluate((tab) => {
        const b = tab.getBoundingClientRect();
        return tab.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      });
      expect(tabHit).toBe(true);
      await growth.click('#sheet-close');
      await expect(growth.locator('#sheet')).toBeHidden();

      // 形象小板默认是关着的。
      await expect(growth.locator('#appearance-pop')).toBeHidden();

      // 经验条与奖励预告都没有了。
      await growth.click('.tab[data-tab="collection"]');
      await expect(growth.locator('#panel-collection #exp-bar')).toHaveCount(0);
      await expect(growth.locator('#panel-collection #rewards')).toHaveCount(0);

      // 藏品页：解锁的东西按小 tab 分开——动作、主题、家、头像、头像框、壁纸。
      await expect(growth.locator('#collection-tabs .subtab')).toHaveCount(6);

      // 已解锁的动作按类别折叠：默认是折起来的，点一下类别标题才展开。
      await growth.click('#collection-tabs .subtab[data-collect="motions"]');
      const group = growth.locator('#panel-collection details.collection-group').first();
      await expect(group).not.toHaveAttribute('open', '');
      await growth.locator('#panel-collection details.collection-group > summary').first().click();
      await expect(group).toHaveAttribute('open', '');
    } finally {
      await app.close();
    }
  });

  test('藏品页：家页放画面，头像点开是大图', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-preview');
    await seedProfile(dir, 1);
    const { app, pet } = await launch(dir);
    try {
      await setUnlocked(app, SAMPLE_UNLOCKS);
      const growth = await openGrowth(app, pet);
      await growth.click('.tab[data-tab="collection"]');

      // 家：每段画面一张卡片，点一下放那段视频。
      await growth.click('#collection-tabs .subtab[data-collect="house"]');
      // 房间是收着的，展开第一间才有卡片。
      await growth.evaluate(() => {
        document.querySelector('#collection-body details.collection-group')?.setAttribute('open', '');
      });
      const playable = growth.locator('#collection-body .house-card:not(.locked)');
      expect(await playable.count()).toBeGreaterThan(0);
      await playable.first().click();
      await expect(growth.locator('#house-clip-modal')).toBeVisible();
      await growth.waitForFunction(
        () => {
          const v = document.querySelector('#house-clip-video');
          return v && v.readyState >= 2;
        },
        null,
        { timeout: 20000 },
      );
      await growth.click('#house-clip-close');
      await expect(growth.locator('#house-clip-modal')).toBeHidden();

      // 头像：点开看大图。
      await growth.click('#collection-tabs .subtab[data-collect="avatars"]');
      const cell = growth.locator('#collection-body .collect-grid .appearance-item').first();
      expect(await cell.count()).toBeGreaterThan(0);
      await cell.click();
      await expect(growth.locator('#preview-modal')).toBeVisible();
      const src = await growth.locator('#preview-image').getAttribute('src');
      expect(src).toContain('/assets/avatars/');
      await growth.click('#preview-close');
      await expect(growth.locator('#preview-modal')).toBeHidden();
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('藏品页：动作带预览图，主题带色板', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-motion');
    await seedProfile(dir, 1);
    const { app, pet } = await launch(dir);
    try {
      await setUnlocked(app, SAMPLE_UNLOCKS);
      const growth = await openGrowth(app, pet);

      // 动作：每张卡都有一张 GIF 预览。
      await growth.click('.tab[data-tab="collection"]');
      await growth.click('#collection-tabs .subtab[data-collect="motions"]');
      const cards = growth.locator('#panel-collection .action-card');
      expect(await cards.count()).toBeGreaterThan(0);
      const first = cards.first();
      await expect(first.locator('img')).toHaveCount(1);
      expect(await first.locator('img').getAttribute('src')).toMatch(/\/preview\/.*\.gif$/);
      await first.locator('img').scrollIntoViewIfNeeded();
      await expect
        .poll(
          async () =>
            await first
              .locator('img')
              .evaluate((el) => el.complete && el.naturalWidth > 0),
          { timeout: 15000 },
        )
        .toBe(true);

      // 主题：每个都带一张明暗两色的色板。
      await growth.click('#collection-tabs .subtab[data-collect="themes"]');
      const items = growth.locator('#panel-collection .theme-item');
      expect(await items.count()).toBeGreaterThan(0);
      await expect(items.first().locator('.theme-swatch .swatch-pane')).toHaveCount(2);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('解锁东西时：Miya 送礼物，桌面上弹个气泡', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-gift');
    await seedProfile(dir, 1);

    const { app, pet } = await launch(dir);
    try {
      // 形象上报了片段才有动作可解锁。
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        const actions = await app.evaluate(
          () => (globalThis.__e2eGrowth?.view?.()?.actions || []).length,
        );
        if (actions > 0) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      await app.evaluate(() => globalThis.__e2eGrowth.apply({ level: 3 }));
      const bubble = await findWindow(app, '/renderer/bubble/index.html');
      expect(bubble, '气泡窗口没有出现').not.toBeNull();
      await bubble.waitForSelector('#text', { timeout: 15000 });
      await expect(bubble.locator('#text')).toContainText('送你新');
      // 桌宠播的是送礼那一段。
      await pet.waitForFunction(() => window.__pet?.lastClip === 'gift', null, { timeout: 10000 });

      // 送礼片段不在动作菜单里：它只由送礼流程触发。
      const menuLabels = await app.evaluate(() => {
        const menu = globalThis.__e2eTrayMenu?.();
        const actions = menu?.items?.find((i) => i.label === '动作');
        const cats = actions?.submenu?.items || [];
        const labels = [];
        for (const cat of cats) {
          const items = cat.submenu ? cat.submenu.items : [cat];
          for (const it of items) labels.push(it.label);
        }
        return labels;
      });
      expect(menuLabels).not.toContain('送礼');

      // 藏品里也没有它。
      const growth = await openGrowth(app, pet);
      await growth.click('.tab[data-tab="collection"]');
      await growth.click('#collection-tabs .subtab[data-collect="motions"]');
      await expect(growth.locator('#panel-collection .action-card[title="送礼"]')).toHaveCount(0);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('托盘菜单：没解锁的动作不出现', async () => {
    const { app, pet } = await launch();
    try {
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });

      /** 托盘菜单「动作」子菜单里真正能点的项数。 */
      const countActions = () =>
        app.evaluate(() => {
          const menu = globalThis.__e2eTrayMenu?.();
          const actions = menu?.items?.find((i) => i.label === '动作');
          const cats = actions?.submenu?.items || [];
          let n = 0;
          for (const cat of cats) {
            const items = cat.submenu ? cat.submenu.items : [cat];
            for (const it of items) if (typeof it.click === 'function') n += 1;
          }
          return n;
        });

      // 一级只有三个免费待机（送礼片段不进菜单）：片段清单到了之后菜单要跟着收窄。
      let n = -1;
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        n = await countActions();
        if (n === 3) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(n).toBe(3);
    } finally {
      await app.close();
    }
  });

  test('关掉成长系统：菜单里没有「Miya 的小窝」，面板上的头像也收起来', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openSettings());
      const settings = await findWindow(app, '/settings/index.html');
      expect(settings).not.toBeNull();
      await settings.waitForLoadState('domcontentloaded');
      // 成长开关在「系统」那一节里。
      await settings.click('#tab-system');
      await settings.waitForSelector('#panel-system:not([hidden])', { timeout: 10000 });
      await settings.uncheck('#growthEnabled');

      // 托盘菜单里那一项没了。
      await expect
        .poll(
          async () =>
            app.evaluate(
              () => globalThis.__e2eTrayMenu?.()?.items?.some((i) => i.label.endsWith('的小窝')) ?? false,
            ),
          { timeout: 10000 },
        )
        .toBe(false);

      // 面板输入框左侧的头像也收起来了。
      const panel = await openPanel(app, pet);
      await expect(panel.locator('#pet-avatar')).toBeHidden();

      // 复原：这个设置是落在共享的 userData 里的，
      // 不复原的话后面的用例都当成长系统关着。
      await settings.check('#growthEnabled');
    } finally {
      await app.close();
    }
  });

  test('成长页：打卡日历和天数', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      // 今天还没打卡：先打一次卡；打过了按钮就是打开日历的入口。
      const btn = growth.locator('#checkin');
      if ((await btn.getAttribute('title')) === '打卡') {
        await growth.evaluate(() => document.querySelector('#checkin').click());
        await growth.waitForFunction(
          () => document.querySelector('#checkin')?.getAttribute('title') === '打卡日历',
          null,
          { timeout: 15000 },
        );
        // 打卡会弹一张卡片，先收起来，免得挡住下面的格子。
        if (await growth.locator('#card-modal').isVisible()) await growth.click('#card-close');
      }

      // 再点打卡按钮：开出打卡日历。连续天数与累计天数在上头，日历是 6 行 7 列。
      await growth.evaluate(() => document.querySelector('#checkin').click());
      await expect(growth.locator('#panel-calendar')).toBeVisible();
      const streak = Number((await growth.locator('#cal-streak').innerText()).trim()) || 0;
      expect(streak).toBeGreaterThan(0);
      await expect(growth.locator('#cal-streak')).not.toBeEmpty();
      await expect(growth.locator('#cal-total')).not.toBeEmpty();
      await expect(growth.locator('#cal-grid .cal-cell')).toHaveCount(42);
      // 今天那一格是点亮的。
      await expect(growth.locator('#cal-grid .cal-cell.on').first()).toBeVisible();
    } finally {
      await app.close();
    }
  });

  test('成长页：打卡弹一张配图卡片，日历里点旧日期也能翻出来', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      const btn = growth.locator('#checkin');
      if ((await btn.getAttribute('title')) === '打卡') {
        await growth.evaluate(() => document.querySelector('#checkin').click());
        await expect(growth.locator('#card-modal')).toBeVisible();
        await expect(growth.locator('#card-text')).not.toBeEmpty();
        expect(await growth.locator('#card-image').getAttribute('src')).toContain(
          'https://picsum.photos/',
        );
        // 抽到的那句话也摆在头像右边。
        await expect(growth.locator('#quote')).not.toBeEmpty();
        await growth.click('#card-close');
        await expect(growth.locator('#card-modal')).toBeHidden();
        await expect(btn).toHaveAttribute('title', '打卡日历');
      }

      // 打过卡后再点按钮：打开日历；点打过卡的那天，那张卡片就弹出来。
      await growth.evaluate(() => document.querySelector('#checkin').click());
      await expect(growth.locator('#panel-calendar')).toBeVisible();
      const cell = growth.locator('#cal-grid .cal-cell.on').first();
      await expect(cell).toBeVisible();
      await cell.click();
      await expect(growth.locator('#card-modal')).toBeVisible();
      await expect(growth.locator('#card-text')).not.toBeEmpty();
      expect(await growth.locator('#card-image').getAttribute('src')).toContain(
        'https://picsum.photos/',
      );
      await growth.click('#card-close');
    } finally {
      await app.close();
    }
  });

  test('成长页：那句话另起一行，悬停提示跟正文一致', async () => {
    // 独立的 userData：先种一条昨天的记录，今天打卡才能验出「提示跟正文一致」。
    const dir = join(ROOT, '.tmp-e2e-growth-quote');
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const now = Date.now();
    await writeFile(
      join(dir, 'growth.json'),
      JSON.stringify({
        version: 1,
        exp: 0,
        level: 1,
        createdAt: now,
        lastSettleAt: now,
        runtimeMs: 0,
        checkin: {
          lastDate: '2026-11-30',
          streak: 1,
          bestStreak: 1,
          total: 1,
          records: [
            { date: '2026-11-30', text: '昨天的语录', source: '昨天的出处', image: '' },
          ],
        },
        quiz: { asked: 0, answered: 0, correct: 0, streak: 0, bestStreak: 0 },
      }),
      'utf8',
    );

    const { app, pet } = await launch(dir);
    try {
      const growth = await openGrowth(app, pet);

      // 昨天那句先摆着。
      const quote = growth.locator('#quote');
      expect((await quote.textContent()).trim()).toBe('昨天的语录');

      await growth.evaluate(() => document.querySelector('#checkin').click());
      await expect(growth.locator('#card-modal')).toBeVisible();
      await growth.click('#card-close');

      // 那句话在名字那一行**下面**：自己占一行。
      const rows = await growth.evaluate(() => {
        const q = document.getElementById('quote').getBoundingClientRect();
        const t = document.getElementById('title-row').getBoundingClientRect();
        return { quoteTop: q.top, titleBottom: t.bottom };
      });
      expect(rows.quoteTop).toBeGreaterThanOrEqual(rows.titleBottom - 1);

      // 悬停提示里是今天抽到的那句，不是昨天那条。
      const text = (await quote.textContent()).trim();
      expect(text).not.toBe('昨天的语录');
      expect((await quote.getAttribute('title')) || '').toContain(text);
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：上传过的头像都列在头像那一格里，能删', async () => {
    // 启动前先把两张「上传过的头像」放进 userData：原生文件框没法自动点。
    const dir = join(ROOT, '.tmp-e2e-growth-upload');
    await seedProfile(dir, 1);
    await mkdir(join(dir, 'avatars'), { recursive: true });
    await copyFile(join(ROOT, 'assets/avatars/cat-nap.png'), join(dir, 'avatars', 'avatar-111.png'));
    await copyFile(
      join(ROOT, 'assets/avatars/bunny-baker.png'),
      join(dir, 'avatars', 'avatar-222.png'),
    );
    // 上传时的原文件名记在这里，界面上显示的就是它。
    await writeFile(
      join(dir, 'avatars', 'index.json'),
      JSON.stringify({ 'avatar-111.png': '猫猫头像', 'avatar-222.png': '兔耳头像' }),
    );

    const { app, pet } = await launch(dir);
    try {
      await setUnlocked(app, ['avatar:aurora-deer']);
      const growth = await openGrowth(app, pet);

      // 原头像 + 解锁的那张 + 2 张上传 + 那个上传按钮。
      await growth.click('#appearance-toggle');
      await expect(growth.locator('#appearance-pop')).toBeVisible();
      await expect(growth.locator('#appearance-avatars .appearance-item')).toHaveCount(5);
      const labels = await growth.locator('#appearance-avatars .appearance-item .name').allInnerTexts();
      expect(labels).toContain('猫猫头像');
      expect(labels).toContain('兔耳头像');

      // 藏品里的头像不含上传的那几张。小板开着的时候点外面就关上。
      await growth.click('#mode-3d');
      await expect(growth.locator('#appearance-pop')).toBeHidden();
      await growth.click('.tab[data-tab="collection"]');
      await growth.click('#collection-tabs .subtab[data-collect="avatars"]');
      await expect(growth.locator('#collection-body .collect-grid .appearance-item')).toHaveCount(1);
      await growth.click('#sheet-close');

      // 上传的头像没有等级门槛，选了就是它。
      const gate = await growth.evaluate(async () =>
        window.pet.growthSetAppearance('avatar', 'avatar-111'),
      );
      expect(gate).toBe(true);
      await growth.waitForFunction(
        () => String(document.querySelector('#avatar')?.src || '').includes('avatar-111'),
        null,
        { timeout: 15000 },
      );

      // 删掉一张：它从那一格里消失，头像回到默认。
      await growth.click('#appearance-toggle');
      await expect(growth.locator('#appearance-pop')).toBeVisible();
      await expect(growth.locator('#appearance-avatars .appearance-del')).toHaveCount(2);
      await growth.locator('#appearance-avatars .appearance-del').first().click();
      await expect(growth.locator('#appearance-avatars .appearance-item')).toHaveCount(4);
      await growth.waitForFunction(
        () => !String(document.querySelector('#avatar')?.src || '').includes('avatar-111'),
        null,
        { timeout: 15000 },
      );
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：上传过的壁纸列在藏品里，能选也能删', async () => {
    // 启动前先把一张「上传过的壁纸」放进 userData：原生文件框没法自动点。
    const dir = join(ROOT, '.tmp-e2e-growth-wallpaper');
    await seedProfile(dir, 1);
    await mkdir(join(dir, 'wallpapers'), { recursive: true });
    await copyFile(
      join(ROOT, 'assets/wallpapers/thumbs/sakura-window.jpg'),
      join(dir, 'wallpapers', 'wallpaper-111.png'),
    );
    await writeFile(
      join(dir, 'wallpapers', 'index.json'),
      JSON.stringify({ 'wallpaper-111.png': '我的壁纸' }),
    );

    const { app, pet } = await launch(dir);
    try {
      const growth = await openGrowth(app, pet);

      // 藏品里的壁纸：上传的那张 + 那个上传按钮。
      await growth.click('.tab[data-tab="collection"]');
      await growth.click('#collection-tabs .subtab[data-collect="wallpapers"]');
      await expect(growth.locator('#collection-body .wallpaper-item')).toHaveCount(2);
      await expect(
        growth.locator('#collection-body .wallpaper-cell[data-wallpaper="wallpaper-111"] .name'),
      ).toHaveText('我的壁纸');
      // 缩略图要真的能取到：上传的图在 userData 里，走 app:// 的虚拟根。
      await growth.waitForFunction(
        () => {
          const img = document.querySelector(
            '#collection-body .wallpaper-cell[data-wallpaper="wallpaper-111"] img',
          );
          return img && img.naturalWidth > 0;
        },
        null,
        { timeout: 15000 },
      );

      // 上传的壁纸没有等级门槛，选了就是它。
      await growth.locator('#collection-body .wallpaper-cell[data-wallpaper="wallpaper-111"]').click();
      await expect(growth.locator('#preview-modal')).toBeVisible();
      await growth.click('#preview-actions .preview-btn[title="用作小窝壁纸"]');
      await expect(growth.locator('#preview-modal')).toBeHidden();
      expect(
        await growth.evaluate(async () => (await window.pet.growthView()).wallpaper?.id),
      ).toBe('wallpaper-111');

      // 删掉它：那一格里少一个，当前壁纸也换掉。
      await expect(growth.locator('#collection-body .wallpaper-item .appearance-del')).toHaveCount(1);
      await growth.locator('#collection-body .wallpaper-item .appearance-del').first().click();
      await expect(growth.locator('#collection-body .wallpaper-item')).toHaveCount(1);
      expect(
        await growth.evaluate(async () => (await window.pet.growthView()).wallpaper?.id),
      ).not.toBe('wallpaper-111');
    } finally {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('成长页：点头像看大图，点空白收起', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      await expect(growth.locator('#avatar-modal')).toBeHidden();
      await growth.click('#avatar-wrap');
      await expect(growth.locator('#avatar-modal')).toBeVisible();
      const largeSrc = await growth.locator('#avatar-large').getAttribute('src');
      const smallSrc = await growth.locator('#avatar').getAttribute('src');
      expect(String(largeSrc || '')).toBe(String(smallSrc || ''));

      await growth.click('#avatar-modal', { position: { x: 5, y: 5 } });
      await expect(growth.locator('#avatar-modal')).toBeHidden();
    } finally {
      await app.close();
    }
  });

  test('小窝：Miya 能进屋也能回桌面', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      // 两种场景下都能叫她进屋。
      await expect(growth.locator('#pet-toggle')).toBeVisible();
      await growth.click('#mode-3d');
      await expect(growth.locator('#pet-toggle')).toBeVisible();

      await growth.click('#pet-toggle');
      await expect.poll(() => app.evaluate(() => globalThis.__e2ePetInside?.())).toBe(true);

      // 屋里那只就是场景里的一个角色：她在场景里出现了。
      await expect.poll(() => growth.evaluate(() =>
        document.getElementById('room3d')?.contentWindow?.LivingRoom?.miya?.visible,
      )).toBe(true);

      // 桌面那只先藏起来：屋里只有一只 Miya。
      await expect.poll(() => app.evaluate(() => globalThis.__e2ePetVisible?.())).toBe(false);

      // 再点一下：她回桌面了。
      await growth.click('#pet-toggle');
      await expect.poll(() => app.evaluate(() => globalThis.__e2ePetInside?.())).toBe(false);
      await expect.poll(() => growth.evaluate(() =>
        document.getElementById('room3d')?.contentWindow?.LivingRoom?.miya?.visible,
      )).toBe(false);
      await expect.poll(() => app.evaluate(() => globalThis.__e2ePetVisible?.())).toBe(true);
    } finally {
      await app.close();
    }
  });

  test('小窝：静态客厅里也能叫她进屋，屋里没人时只剩底图', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      // 客厅是静态画面：底图一直在，她还没进屋时画面上没有她。
      await expect(growth.locator('.house-scene')).toBeVisible();
      await expect(growth.locator('#house-miya')).toBeHidden();

      // 叫她进屋：她的形象叠在客厅里。
      await growth.click('#pet-toggle');
      await expect.poll(() => app.evaluate(() => globalThis.__e2ePetInside?.())).toBe(true);
      await expect(growth.locator('#house-miya')).toBeVisible();

      // 换到 3D 再换回来：她一直在屋里。
      await growth.click('#mode-3d');
      await growth.click('#mode-3d');
      await expect.poll(() => app.evaluate(() => globalThis.__e2ePetInside?.())).toBe(true);
      await expect(growth.locator('#house-miya')).toBeVisible();

      // 她回桌面了：屋里又只剩底图。
      await growth.click('#pet-toggle');
      await expect.poll(() => app.evaluate(() => globalThis.__e2ePetInside?.())).toBe(false);
      await expect(growth.locator('#house-miya')).toBeHidden();
    } finally {
      await app.close();
    }
  });

  test('小窝：双击空白处打开输入框，单击空白处收起来', async () => {
    const { app, pet } = await launch();
    try {
      const growth = await openGrowth(app, pet);

      await growth.mouse.dblclick(500, 400);
      await expect
        .poll(() => app.evaluate(() => globalThis.__e2ePanel?.isOpen?.()), { timeout: 10000 })
        .toBe(true);

      await growth.mouse.click(500, 400);
      await expect
        .poll(() => app.evaluate(() => globalThis.__e2ePanel?.isOpen?.()), { timeout: 10000 })
        .toBe(false);
    } finally {
      await app.close();
    }
  });

  test('设置页：主题只列解锁了的那几个', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openSettings());
      const settings = await findWindow(app, '/settings/index.html');
      expect(settings).not.toBeNull();
      await settings.waitForLoadState('domcontentloaded');
      await settings.click('#tab-appearance');
      await settings.waitForSelector('#panel-appearance:not([hidden])', { timeout: 10000 });

      // 一级时：只有默认主题可选，其余根本没列出来。
      await settings.click('#themeButton');
      const options = await settings.locator('#themeMenu .dropdown-item').evaluateAll((els) =>
        els.map((el) => ({ text: el.textContent, disabled: el.disabled })),
      );
      expect(options.map((o) => o.text)).toEqual(['暖阳']);
      expect(options[0].disabled).toBe(false);
    } finally {
      await app.close();
    }
  });
});
