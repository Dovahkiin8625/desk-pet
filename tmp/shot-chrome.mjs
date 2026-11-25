// 截「小窝」与「设置」两个窗口的图（看新标题栏）。
//   node tmp/shot-chrome.mjs
import { _electron as electron } from '@playwright/test';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'tmp', 'shots');
const USER_DATA = join(ROOT, '.tmp-shot-chrome');
await rm(USER_DATA, { recursive: true, force: true });
await mkdir(USER_DATA, { recursive: true });
const now = Date.now();
await writeFile(join(USER_DATA, 'growth.json'), JSON.stringify({ version: 1, exp: 900000, level: 27, createdAt: now, lastSettleAt: now, runtimeMs: 0, checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 }, quiz: { asked: 0, answered: 0, correct: 0 }, achievements: {}, unlockedActions: {} }), 'utf8');

await mkdir(OUT, { recursive: true });

const app = await electron.launch({
  args: [ROOT],
  env: { ...process.env, DESK_PET_USER_DATA: USER_DATA, DESK_PET_E2E: '1' },
});
const pet = await app.firstWindow();
await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });

async function findWindow(fragment, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const w of app.windows()) if (w.url().includes(fragment)) return w;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

// 设置窗口
await pet.evaluate(() => window.pet.openSettings());
const settings = await findWindow('/src/settings/index.html');
if (!settings) throw new Error('设置窗口没出来');
await settings.waitForTimeout(2500);
await settings.screenshot({ path: join(OUT, 'settings.png') });
console.log('截图：settings.png');

// 小窝窗口
await pet.evaluate(() => window.pet.openPanel());
const panel = await findWindow('/renderer/panel/index.html');
if (!panel) throw new Error('面板窗口没出来');
await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
await panel.evaluate(() => document.querySelector('#pet-avatar').click());
const growth = await findWindow('/renderer/growth/index.html');
if (!growth) throw new Error('成长窗口没出来');
await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, { timeout: 15000 });
await growth.waitForTimeout(1500);
await growth.screenshot({ path: join(OUT, 'growth-overview.png') });
for (const tab of ['badges', 'collection', 'house', 'diary']) {
  await growth.evaluate((t) => document.querySelector(`.tab[data-tab="${t}"]`).click(), tab);
  await growth.waitForTimeout(2200);
  await growth.screenshot({ path: join(OUT, `growth-${tab}.png`) });
}
console.log('截图：growth-overview.png / growth-badges.png / growth-collection.png / growth-house.png / growth-diary.png');

await app.close();
