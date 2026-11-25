// 截成长页「家」页签的图。
//   node tmp/shot-house.mjs
import { _electron as electron } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'tmp', 'shots');
const USER_DATA = join(ROOT, '.tmp-shot-house');
import { writeFile, rm, mkdir as mk } from 'node:fs/promises';
await rm(USER_DATA, { recursive: true, force: true });
await mk(USER_DATA, { recursive: true });
const now = Date.now();
await writeFile(join(USER_DATA, 'growth.json'), JSON.stringify({ version: 1, exp: 900000, level: 27, createdAt: now, lastSettleAt: now, runtimeMs: 0, checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 }, quiz: { asked: 0, answered: 0, correct: 0 }, achievements: {}, unlockedActions: {} }), 'utf8');

await mkdir(OUT, { recursive: true });

const app = await electron.launch({
  args: [ROOT],
  env: { ...process.env, DESK_PET_USER_DATA: USER_DATA, DESK_PET_E2E: '1' },
});
const pet = await app.firstWindow();
await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
await pet.evaluate(() => window.pet.openPanel());

let panel = null;
const deadline = Date.now() + 15000;
while (Date.now() < deadline) {
  for (const w of app.windows()) {
    if (w.url().includes('/renderer/panel/index.html')) panel = w;
  }
  if (panel) break;
  await new Promise((r) => setTimeout(r, 100));
}
if (!panel) throw new Error('面板窗口没出来');
await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
await panel.evaluate(() => document.querySelector('#pet-avatar').click());

let growth = null;
const deadline2 = Date.now() + 15000;
while (Date.now() < deadline2) {
  for (const w of app.windows()) {
    if (w.url().includes('/renderer/growth/index.html')) growth = w;
  }
  if (growth) break;
  await new Promise((r) => setTimeout(r, 100));
}
if (!growth) throw new Error('成长窗口没出来');

await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, { timeout: 15000 });
await growth.click('.tab[data-tab="house"]');
await growth.waitForTimeout(3000);
const png = await growth.screenshot({ path: join(OUT, 'house.png') });
console.log('截图：', join(OUT, 'house.png'), png.length);

await app.close();
