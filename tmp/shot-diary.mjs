// 截成长页「日记」页签的图。
//   node tmp/shot-diary.mjs
import { _electron as electron } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'tmp', 'shots');
const USER_DATA = join(ROOT, '.tmp-shot-diary');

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
await growth.click('.tab[data-tab="diary"]');
await growth.waitForTimeout(800);
const png = await growth.screenshot({ path: join(OUT, 'diary.png') });
console.log('截图：', join(OUT, 'diary.png'), png.length);

await app.close();
