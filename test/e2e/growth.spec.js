// 成长系统的端到端验证。
//
// 覆盖两件事：
//   1. 面板输入框左侧挂着 Miya 的头像；
//   2. 点它能打开成长窗口，窗口里看得见等级。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-growth');

/** 启动应用（E2E 模式：不抢单实例锁，用临时 userData）。 */
async function launch() {
  const app = await electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: USER_DATA,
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
    } finally {
      await app.close();
    }
  });

  test('成长页：头像、名字、年龄、等级、徽章墙、奖励预告、签到', async () => {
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
      const meta = await growth.locator('#meta').innerText();
      expect(meta).toContain('18 岁');
      expect(meta).toContain('Lv.1');
      expect(meta).toContain('陪伴');
      // 等级旁边有档位图标。
      expect(await growth.locator('#meta .lv-icon svg').count()).toBe(1);
      // 徽章墙：24 枚格子（在「徽章」tab 里）。
      await growth.click('.tab[data-tab="badges"]');
      await expect(growth.locator('#panel-badges .badge')).toHaveCount(24);
      // 奖励预告：至少有一档。
      expect((await growth.locator('#rewards .reward').count())).toBeGreaterThan(0);
      expect((await growth.locator('#rewards .lv-icon svg').count())).toBeGreaterThan(0);

      // 签到：点一次就加经验，并且今天不能再点。
      const button = growth.locator('#checkin');
      await expect(button).toBeEnabled();
      await growth.evaluate(() => document.querySelector('#checkin').click());
      await growth.waitForFunction(
        () => document.querySelector('#checkin')?.disabled === true,
        null,
        { timeout: 15000 },
      );
      expect(await growth.locator('#streak').innerText()).toContain('连续签到 1 天');
    } finally {
      await app.close();
    }
  });

  test('成长页：三个 tab，头图下有已解锁徽章条', async () => {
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

      // 三个 tab 都在。
      await expect(growth.locator('.tab')).toHaveCount(3);
      // 头图下那条：已解锁的徽章（初次相遇一开就达成）。
      await expect(growth.locator('#unlocked-badges img')).toHaveCount(1);

      // 徽章 tab：五组分区，24 枚格子，未解锁的是灰章。
      await growth.click('.tab[data-tab="badges"]');
      await expect(growth.locator('#panel-badges .badge-group')).toHaveCount(5);
      await expect(growth.locator('#panel-badges .badge')).toHaveCount(24);
      await expect(growth.locator('#panel-badges .badge.locked').first()).toBeVisible();

      // 24 枚图都得真的加载出来（素材缺失时要看得见，不能一片空白）。
      const loaded = await growth.locator('#panel-badges .badge img').evaluateAll((els) =>
        els.filter((el) => el.complete && el.naturalWidth > 0).length,
      );
      expect(loaded).toBe(24);

      // 点一枚看条件。
      await growth.locator('#panel-badges .badge').first().click();
      await expect(growth.locator('#badge-detail .detail-name')).not.toBeEmpty();

      // 收藏 tab：主题清单在，未解锁的标着等级。
      await growth.click('.tab[data-tab="collection"]');
      await expect(growth.locator('#panel-collection .theme-item')).not.toHaveCount(0);
      await expect(growth.locator('#panel-collection .theme-item').first()).toContainText(
        /已解锁|Lv\.\d+ 解锁/,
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

      // Lv.1 只有三个免费待机：片段清单到了之后菜单要跟着收窄。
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

  test('关掉成长系统：菜单里没有「Miya 的信息」，面板上的头像也收起来', async () => {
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
              () => globalThis.__e2eTrayMenu?.()?.items?.some((i) => i.label.endsWith('的信息')) ?? false,
            ),
          { timeout: 10000 },
        )
        .toBe(false);

      // 面板输入框左侧的头像也收起来了。
      const panel = await openPanel(app, pet);
      await expect(panel.locator('#pet-avatar')).toBeHidden();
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
