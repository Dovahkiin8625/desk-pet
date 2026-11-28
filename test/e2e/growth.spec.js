// 成长系统的端到端验证。
//
// 覆盖两件事：
//   1. 面板输入框左侧挂着 Miya 的头像；
//   2. 点它能打开成长窗口，窗口里看得见等级。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  APPEARANCE_AVATARS,
  APPEARANCE_FRAMES,
  THEME_LEVELS,
} from '../../src/shared/growthConfig.js';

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

  test('成长页：头像、名字、年龄、等级、徽章墙、奖励预告、打卡', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      // 头像：跟着当前形象走。
      const avatarSrc = await growth.locator('#avatar').getAttribute('src');
      expect(String(avatarSrc || '')).toContain('avatar');
      // 名字跟人设名，18 岁，等级从 1 起。
      expect((await growth.locator('#name').innerText()).trim()).toBe('Miya');
      // 年龄与陪伴时长在名字右边；等级是文字，在它们前面。
      expect(await growth.locator('#title-row #level').count()).toBe(1);
      expect((await growth.locator('#level').innerText()).trim()).toBe('Lv.1');
      expect(await growth.locator('#title-row #age').count()).toBe(1);
      expect(await growth.locator('#title-row #runtime').count()).toBe(1);
      expect(await growth.locator('#level-icons').count()).toBe(0);
      expect(await growth.locator('.lv-icon').count()).toBe(0);
      expect((await growth.locator('#age').innerText()).trim()).toBe('18 岁');
      expect((await growth.locator('#runtime').innerText()).trim()).toContain('陪伴');
      // 徽章墙：54 枚格子（在「徽章」tab 里）。
      await growth.click('.tab[data-tab="badges"]');
      await expect(growth.locator('#panel-badges .badge')).toHaveCount(54);
      // 奖励预告：至少有一档。
      expect((await growth.locator('#rewards .reward').count())).toBeGreaterThan(0);
      expect((await growth.locator('#rewards .lv').count())).toBeGreaterThan(0);

      // 打卡：右上角一个图标按钮，点一次就加经验，并且今天不能再点。
      const button = growth.locator('#checkin');
      await expect(button).toBeVisible();
      await expect(button).toBeEnabled();
      await growth.evaluate(() => document.querySelector('#checkin').click());
      await growth.waitForFunction(
        () => document.querySelector('#checkin')?.disabled === true,
        null,
        { timeout: 15000 },
      );
    } finally {
      await app.close();
    }
  });

  test('成长页：四个 tab，徽章墙与藏品页', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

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

      // 收藏 tab：主题清单在「主题」那一页，未解锁的标着等级。
      await growth.click('.tab[data-tab="collection"]');
      await growth.click('#collection-tabs .subtab[data-collect="themes"]');
      await expect(growth.locator('#panel-collection .theme-item')).not.toHaveCount(0);
      await expect(growth.locator('#panel-collection .theme-item').first()).toContainText(
        /已解锁|Lv\.\d+ 解锁/,
      );

      // 每个主题都带一张明暗两色的色板预览。
      await expect(growth.locator('#panel-collection .theme-item .theme-swatch')).toHaveCount(
        await growth.locator('#panel-collection .theme-item').count(),
      );
      await expect(growth.locator('#panel-collection .theme-swatch .swatch-pane')).toHaveCount(
        (await growth.locator('#panel-collection .theme-item').count()) * 2,
      );

      // 已解锁的主题可点；没到等级的主题点了也没用（门禁在主进程侧）。
      const unlockedTheme = growth.locator('#panel-collection .theme-item.unlocked').first();
      await expect(unlockedTheme).toHaveClass(/switchable/);
      const gate = await growth.evaluate(async () => ({
        locked: await window.pet.growthSetTheme('cool'),
        unlocked: await window.pet.growthSetTheme('warm'),
      }));
      expect(gate.locked).toBe(false);
      expect(gate.unlocked).toBe(true);
    } finally {
      await app.close();
    }
  });

  test('成长页：徽章能点选展示，顺序按点的先后', async () => {
    // 独立的 userData：种几枚已解锁的徽章，才有点得挑。
    const dir = join(ROOT, '.tmp-e2e-growth-badges');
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
        checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
        quiz: { asked: 0, answered: 0, correct: 0 },
        achievements: { meet: now, night: now, hour1: now, hour3: now },
        unlockedActions: {},
      }),
      'utf8',
    );

    const { app, pet } = await launch(dir);
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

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

      // 徽章条自己占一行，在两个按钮下面。
      const [stripBox, actionsBox, avatarBox] = await Promise.all([
        growth.locator('#unlocked-badges').boundingBox(),
        growth.locator('.head-actions').boundingBox(),
        growth.locator('#avatar-wrap').boundingBox(),
      ]);
      expect(stripBox.y).toBeGreaterThan(actionsBox.y);
      expect(stripBox.x).toBeGreaterThan(avatarBox.x);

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

  test('家页：房间按等级解锁，场景视频能播', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      await growth.click('.tab[data-tab="house"]');
      await expect(growth.locator('#panel-house')).toBeVisible();

      // 素材齐了就有房间；还没生成素材就显示空态。
      const rooms = growth.locator('#house-rooms .house-chip');
      if (await rooms.count()) {
        // 1 级只开客厅：锁着的房间标着等级，且点不动。
        const locked = growth.locator('#house-rooms .house-chip.locked');
        if (await locked.count()) {
          await expect(locked.first()).toHaveAttribute('title', /Lv\.\d+/);
        }
        // 片子真的在播：两段画面叠着，哪一段在前都算。
        await growth.waitForFunction(
          () => {
            const vs = [...document.querySelectorAll('#house-video, #house-video-next')];
            return vs.some((v) => v.readyState >= 2 && !v.paused);
          },
          null,
          { timeout: 20000 },
        );
      } else {
        await expect(growth.locator('#house-empty')).toBeVisible();
      }
    } finally {
      await app.close();
    }
  });

  test('成长页：总览左边是形象，右边是打卡日历', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      // tab 叫「总览」「家」「徽章」「藏品」。
      expect(await growth.locator('.tab').allInnerTexts()).toEqual(['总览', '家', '徽章', '藏品']);

      // 总览里有角色形象，而且图真的加载出来了。
      const portrait = growth.locator('#portrait');
      await expect(portrait).toBeVisible();
      expect(
        await portrait.evaluate((el) => el.complete && el.naturalWidth > 0),
      ).toBe(true);

      // 总览底下铺着壁纸：用户在「藏品 → 壁纸」里挑的那张。
      const wallpaper = growth.locator('#wallpaper');
      await expect(wallpaper).toBeVisible();
      expect(await wallpaper.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain(
        '/assets/wallpapers/',
      );

      // 形象靠左，日历在它右边。
      const [portraitBox, calBox] = await Promise.all([
        growth.locator('#portrait-card').boundingBox(),
        growth.locator('#cal-grid').boundingBox(),
      ]);
      expect(portraitBox.x).toBeLessThan(calBox.x);
      // 日历上方有连续与累计天数，还有换形象的那个按钮。
      await expect(growth.locator('#cal-streak')).not.toBeEmpty();
      await expect(growth.locator('#cal-total')).not.toBeEmpty();
      await expect(growth.locator('#appearance-toggle')).toBeVisible();
      // 抽屉默认是关着的。
      await expect(growth.locator('.dp-drawer')).toBeHidden();
      // 经验条没了；奖励预告搬到「藏品」页。
      await expect(growth.locator('#panel-overview #exp-bar')).toHaveCount(0);
      await expect(growth.locator('#panel-overview #rewards')).toHaveCount(0);
      await growth.click('.tab[data-tab="collection"]');
      await expect(growth.locator('#panel-collection #exp-bar')).toHaveCount(0);
      await expect(growth.locator('#panel-collection #rewards')).toHaveCount(1);

      // 藏品页：解锁的东西按小 tab 分开——动作、主题、家、头像、头像框、壁纸。
      await expect(growth.locator('#collection-tabs .subtab')).toHaveCount(6);
      await growth.click('#collection-tabs .subtab[data-collect="themes"]');
      const stateOf = async (level) =>
        growth.locator(`.theme-item:has(.state:text-is("Lv.${level} 解锁"))`).count();
      expect(await stateOf(THEME_LEVELS.moss)).toBeGreaterThan(0);
      expect(await stateOf(THEME_LEVELS.ink)).toBeGreaterThan(0);

      // 已解锁的动作按类别折叠：默认是折起来的，点一下类别标题才展开。
      await growth.click('#collection-tabs .subtab[data-collect="motions"]');
      const group = growth.locator('#panel-collection details.collection-group').first();
      await expect(group).not.toHaveAttribute('open', '');
      await growth.locator('#panel-collection details.collection-group > summary').first().click();
      await expect(group).toHaveAttribute('open', '');

      // 藏品页里也有头像、头像框两页：只列解锁了的那几样。
      const unlockedAt1 = (list) => list.filter((i) => i.level <= 1).length;
      await growth.click('#collection-tabs .subtab[data-collect="avatars"]');
      await expect(growth.locator('#collection-body .collect-grid .appearance-item')).toHaveCount(
        unlockedAt1(APPEARANCE_AVATARS),
      );
      await growth.click('#collection-tabs .subtab[data-collect="frames"]');
      await expect(growth.locator('#collection-body .collect-grid .appearance-item')).toHaveCount(
        unlockedAt1(APPEARANCE_FRAMES),
      );

      // 壁纸页：一百张摆开，点一下就换掉总览页铺的那张。
      await growth.click('#collection-tabs .subtab[data-collect="wallpapers"]');
      const wallpapers = growth.locator('#collection-body .wallpaper-cell');
      await expect(wallpapers).toHaveCount(100);
      const pickedId = await wallpapers.nth(3).getAttribute('data-wallpaper');
      await wallpapers.nth(3).click();
      await expect(wallpapers.nth(3)).toHaveClass(/on/);
      await growth.click('.tab[data-tab="overview"]');
      expect(
        await growth.locator('#wallpaper').evaluate((el) => getComputedStyle(el).backgroundImage),
      ).toContain(`/assets/wallpapers/${pickedId}.png`);
    } finally {
      await app.close();
    }
  });

  test('藏品页：家页放画面，头像点开是大图', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });
      await growth.click('.tab[data-tab="collection"]');

      // 家：每段画面一张卡片，点一下放那段视频。
      await growth.click('#collection-tabs .subtab[data-collect="house"]');
      // 房间是收着的，展开第一间才有卡片。
      await growth.evaluate(() => {
        document.querySelector('#collection-body details.collection-group')?.setAttribute('open', '');
      });
      const playable = growth.locator('#collection-body .house-card:not(.locked)');
      if (await playable.count()) {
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
      }

      // 头像：点开看大图。
      await growth.click('#collection-tabs .subtab[data-collect="avatars"]');
      const cell = growth.locator('#collection-body .collect-grid .appearance-item').first();
      if (await cell.count()) {
        await cell.click();
        await expect(growth.locator('#preview-modal')).toBeVisible();
        const src = await growth.locator('#preview-image').getAttribute('src');
        expect(src).toContain('/assets/avatars/');
        await growth.click('#preview-close');
        await expect(growth.locator('#preview-modal')).toBeHidden();
      }
    } finally {
      await app.close();
    }
  });

  test('藏品页：动作带预览图，主题带色板', async () => {
    // 用独立的 userData：种一份高等级的档案，好让藏品里有东西可看。
    const dir = join(ROOT, '.tmp-e2e-growth-preview');
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const now = Date.now();
    await writeFile(
      join(dir, 'growth.json'),
      JSON.stringify({
        version: 1,
        exp: 250000,
        level: 1,
        createdAt: now,
        lastSettleAt: now,
        runtimeMs: 0,
        checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
        quiz: { asked: 0, answered: 0, correct: 0 },
        achievements: {},
        unlockedActions: {},
      }),
      'utf8',
    );

    const app = await electron.launch({
      args: [ROOT],
      env: { ...process.env, DESK_PET_USER_DATA: dir, DESK_PET_E2E: '1' },
    });
    const pet = await app.firstWindow();
    await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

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
    }
  });

  test('解锁东西时：Miya 送礼物，桌面上弹个气泡', async () => {
    const dir = join(ROOT, '.tmp-e2e-growth-gift');
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    const app = await electron.launch({
      args: [ROOT],
      env: { ...process.env, DESK_PET_USER_DATA: dir, DESK_PET_E2E: '1' },
    });
    const pet = await app.firstWindow();
    await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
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
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });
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

      // Lv.1 只有三个免费待机（送礼片段不进菜单）：片段清单到了之后菜单要跟着收窄。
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
      await settings.click('#tab-appearance');
      await settings.waitForSelector('#panel-appearance:not([hidden])', { timeout: 10000 });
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

  test('成长页：抽屉里能换头像，没到等级的换不动', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      // 头像 40 张 + 「原头像」+ 那个上传的加号；
      // 头像框 38 张，加一个「无」。
      await expect(growth.locator('#appearance-avatars .appearance-item')).toHaveCount(42);
      await expect(growth.locator('#appearance-frames .appearance-item')).toHaveCount(39);
      await expect(growth.locator('#appearance-avatars .thumb.add')).toHaveCount(1);

      // 抽屉默认关着，点日历上方那个图标才展开；
      // 抽屉贴着形象那一侧，不盖住形象（预览还得看得见）。
      await expect(growth.locator('.dp-drawer')).toBeHidden();
      await growth.click('#appearance-toggle');
      await expect(growth.locator('.dp-drawer')).toBeVisible();
      const [portraitBox, drawerBox] = await Promise.all([
        growth.locator('#portrait-card').boundingBox(),
        growth.locator('.dp-drawer').boundingBox(),
      ]);
      expect(drawerBox.x).toBeGreaterThanOrEqual(portraitBox.x + portraitBox.width);

      // Lv.1：只有 Lv.1 那张头像能选，其余是灰的。
      await expect(growth.locator('#appearance-avatars .appearance-item.locked').first()).toBeVisible();

      // 小 tab 切到头像框那一组。
      await growth.click('#appearance-tabs .subtab[data-appear="frame"]');
      await expect(growth.locator('#appearance-frames')).toBeVisible();
      await expect(growth.locator('#appearance-avatars')).toBeHidden();

      // 切到壁纸那一组：一百张缩略图，点一下就换壁纸。
      await growth.click('#appearance-tabs .subtab[data-appear="wallpaper"]');
      await expect(growth.locator('#appearance-wallpapers')).toBeVisible();
      await expect(growth.locator('#appearance-wallpapers .wallpaper-cell')).toHaveCount(100);
      const drawerPicked = await growth
        .locator('#appearance-wallpapers .wallpaper-cell')
        .nth(5)
        .getAttribute('data-wallpaper');
      await growth.locator('#appearance-wallpapers .wallpaper-cell').nth(5).click();
      await expect(growth.locator('#appearance-wallpapers .wallpaper-cell').nth(5)).toHaveClass(/on/);
      // 抽屉里换的，总览页铺的就是那一张。
      expect(
        await growth.locator('#wallpaper').evaluate((el) => getComputedStyle(el).backgroundImage),
      ).toContain(`/assets/wallpapers/${drawerPicked}.png`);

      await growth.click('#appearance-tabs .subtab[data-appear="avatar"]');
      await expect(growth.locator('#appearance-avatars')).toBeVisible();
      await expect(growth.locator('#appearance-wallpapers')).toBeHidden();

      const firstAvatar = APPEARANCE_AVATARS.find((i) => i.level === 1).id;
      const laterAvatar = APPEARANCE_AVATARS.find((i) => i.level > 1).id;
      const gate = await growth.evaluate(
        async ([okId, lockedId]) => ({
          locked: await window.pet.growthSetAppearance('avatar', lockedId),
          ok: await window.pet.growthSetAppearance('avatar', okId),
        }),
        [firstAvatar, laterAvatar],
      );
      expect(gate.locked).toBe(false);
      expect(gate.ok).toBe(true);

      // 换过之后，头部那颗头像指的是新图。
      await growth.waitForFunction(
        () => String(document.querySelector('#avatar')?.src || '').includes('/assets/avatars/'),
        null,
        { timeout: 15000 },
      );
    } finally {
      await app.close();
    }
  });

  test('成长页：总览里的打卡日历和天数', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      // 总览页右边就是打卡日历：连续天数与累计天数在上头，日历是 6 行 7 列。
      const before = Number((await growth.locator('#cal-streak').innerText()).trim()) || 0;
      expect(Number.isFinite(before)).toBe(true);
      await expect(growth.locator('#cal-grid .cal-cell')).toHaveCount(42);

      // 打卡之后，连续天数加一，今天那一格点亮了。
      const canCheckin = await growth.locator('#checkin').isEnabled();
      await growth.evaluate(() => document.querySelector('#checkin').click());
      await growth.waitForTimeout(800);
      // 打卡会弹一张卡片，先收起来，免得挡住下面的格子。
      if (await growth.locator('#card-modal').isVisible()) await growth.click('#card-close');
      const after = Number((await growth.locator('#cal-streak').innerText()).trim()) || 0;
      expect(after).toBe(canCheckin ? before + 1 : before);
      await expect(growth.locator('#cal-grid .cal-cell.on')).toHaveCount(after > 0 ? 1 : 0);
    } finally {
      await app.close();
    }
  });

  test('成长页：打卡弹一张配图卡片，日历里点旧日期也能翻出来', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      const btn = growth.locator('#checkin');
      if (await btn.isEnabled()) {
        await expect(btn).toHaveText('打卡');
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
        await expect(btn).toHaveText('已打卡');
      }

      // 日历里点打过卡的那天，那张卡片就弹出来。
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

  test('成长页：上传过的头像都列在头像那一格里，能删', async () => {
    // 启动前先把两张「上传过的头像」放进 userData：原生文件框没法自动点。
    const dir = join(USER_DATA, 'avatars');
    await mkdir(dir, { recursive: true });
    await copyFile(join(ROOT, 'assets/avatars/cat-nap.png'), join(dir, 'avatar-111.png'));
    await copyFile(join(ROOT, 'assets/avatars/bunny-baker.png'), join(dir, 'avatar-222.png'));
    // 上传时的原文件名记在这里，界面上显示的就是它。
    await writeFile(
      join(dir, 'index.json'),
      JSON.stringify({ 'avatar-111.png': '猫猫头像', 'avatar-222.png': '兔耳头像' }),
    );

    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

      // 原头像 + 40 张生成图 + 2 张上传 + 那个上传按钮。
      await growth.click('#appearance-toggle');
      await expect(growth.locator('.dp-drawer')).toBeVisible();
      await expect(growth.locator('#appearance-avatars .appearance-item')).toHaveCount(44);
      const labels = await growth.locator('#appearance-avatars .appearance-item .name').allInnerTexts();
      expect(labels).toContain('猫猫头像');
      expect(labels).toContain('兔耳头像');

      // 藏品里的头像不含上传的那几张。抽屉开着的时候点外面就关上。
      await growth.click('.dp-scrim');
      await expect(growth.locator('.dp-drawer')).toBeHidden();
      await growth.click('.tab[data-tab="collection"]');
      await growth.click('#collection-tabs .subtab[data-collect="avatars"]');
      await expect(growth.locator('#collection-body .collect-grid .appearance-item')).toHaveCount(
        APPEARANCE_AVATARS.filter((i) => i.level <= 1).length,
      );
      await growth.click('.tab[data-tab="overview"]');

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
      await expect(growth.locator('.dp-drawer')).toBeVisible();
      await expect(growth.locator('#appearance-avatars .appearance-del')).toHaveCount(2);
      await growth.locator('#appearance-avatars .appearance-del').first().click();
      await expect(growth.locator('#appearance-avatars .appearance-item')).toHaveCount(43);
      await growth.waitForFunction(
        () => !String(document.querySelector('#avatar')?.src || '').includes('avatar-111'),
        null,
        { timeout: 15000 },
      );
    } finally {
      await app.close();
    }
  });

  test('成长页：点头像看大图，点空白收起', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openPanel());
      const panel = await findWindow(app, '/renderer/panel/index.html');
      await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
      await panel.evaluate(() => document.querySelector('#pet-avatar').click());
      const growth = await findWindow(app, '/renderer/growth/index.html');
      expect(growth).not.toBeNull();
      await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, {
        timeout: 15000,
      });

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

  test('设置页：没到等级的主题是锁着的（标着解锁等级）', async () => {
    const { app, pet } = await launch();
    try {
      await pet.evaluate(() => window.pet.openSettings());
      const settings = await findWindow(app, '/settings/index.html');
      expect(settings).not.toBeNull();
      await settings.waitForLoadState('domcontentloaded');
      await settings.click('#tab-appearance');
      await settings.waitForSelector('#panel-appearance:not([hidden])', { timeout: 10000 });

      // Lv.1 时：只有第一个主题可选，其余标着「Lv.N 解锁」且不可选。
      await settings.click('#themeButton');
      const options = await settings.locator('#themeMenu .dropdown-item').evaluateAll((els) =>
        els.map((el) => ({ text: el.textContent, disabled: el.disabled })),
      );
      expect(options.length).toBeGreaterThan(1);
      const locked = options.filter((o) => o.disabled);
      expect(locked.length).toBeGreaterThan(0);
      expect(locked[0].text).toMatch(/Lv\.\d+/);
      expect(options.filter((o) => !o.disabled).length).toBeGreaterThan(0);
    } finally {
      await app.close();
    }
  });
});
