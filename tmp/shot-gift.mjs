// 截「藏品 → 礼物」和送礼弹窗的图。
//   node tmp/shot-gift.mjs
import { _electron as electron } from '@playwright/test';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'tmp', 'shots');
const USER_DATA = join(ROOT, '.tmp-shot-gift');

await rm(USER_DATA, { recursive: true, force: true });
await mkdir(USER_DATA, { recursive: true });
await mkdir(OUT, { recursive: true });

const now = Date.now();
await writeFile(
  join(USER_DATA, 'growth.json'),
  JSON.stringify({
    version: 1, exp: 250000, level: 6, createdAt: now, lastSettleAt: now, runtimeMs: 0,
    checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
    quiz: { asked: 0, answered: 0, correct: 0 },
    achievements: {}, unlockedActions: {},
    gifts: {
      sinceLevel: 1,
      received: [
        { id: 'action:dance-1', at: now - 86400000, kind: 'action', itemId: 'dance-1', label: '跳舞', clipId: 'offer' },
        { id: 'theme:warm', at: now - 3600000, kind: 'theme', itemId: 'warm', label: '暖色', clipId: 'push' },
      ],
    },
  }),
  'utf8',
);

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

await growth.click('.tab[data-tab="collection"]');
await growth.waitForTimeout(1500);
await growth.screenshot({ path: join(OUT, 'gifts.png') });

await growth.locator('.gift-item').first().click();
await growth.waitForTimeout(2500);
await growth.screenshot({ path: join(OUT, 'gift-modal.png') });
console.log('截图：gifts.png / gift-modal.png');

await app.close();
