// 查一下藏品页里动作卡的预览图为什么加载不出来。
import { _electron as electron } from '@playwright/test';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'tmp', 'shots');
const USER_DATA = join(ROOT, '.tmp-debug-preview');

await rm(USER_DATA, { recursive: true, force: true });
await mkdir(USER_DATA, { recursive: true });
await mkdir(OUT, { recursive: true });

const now = Date.now();
await writeFile(
  join(USER_DATA, 'growth.json'),
  JSON.stringify({
    version: 1, exp: 250000, level: 1, createdAt: now, lastSettleAt: now, runtimeMs: 0,
    checkin: { lastDate: '', streak: 0, bestStreak: 0, total: 0 },
    quiz: { asked: 0, answered: 0, correct: 0 },
    achievements: {}, unlockedActions: {},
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
let growth = null;
const deadline = Date.now() + 15000;
while (Date.now() < deadline && !(panel && growth)) {
  for (const w of app.windows()) {
    if (w.url().includes('/renderer/panel/index.html')) panel = w;
    if (w.url().includes('/renderer/growth/index.html')) growth = w;
  }
  if (!panel || !growth) await new Promise((r) => setTimeout(r, 100));
}
await panel.waitForFunction(() => window.__panel?.ready === true, null, { timeout: 15000 });
await panel.evaluate(() => document.querySelector('#pet-avatar').click());

const deadline2 = Date.now() + 15000;
while (Date.now() < deadline2 && !growth) {
  for (const w of app.windows()) {
    if (w.url().includes('/renderer/growth/index.html')) growth = w;
  }
  if (!growth) await new Promise((r) => setTimeout(r, 100));
}
if (!growth) throw new Error('成长窗口没出来');
await growth.waitForFunction(() => document.body.innerText.includes('Lv.'), null, { timeout: 15000 });

await growth.click('.tab[data-tab="collection"]');
await growth.click('#collection-tabs .subtab[data-collect="motions"]');
const group = growth.locator('#panel-collection details.collection-group').first();
await growth.locator('#panel-collection details.collection-group > summary').first().click();
await growth.locator('#panel-collection .action-card img').first().scrollIntoViewIfNeeded();
for (let i = 0; i < 8; i += 1) {
  await growth.waitForTimeout(1000);
  const s = await growth.evaluate(() => {
    const img = document.querySelector('#panel-collection .action-card img');
    if (!img) return { none: true };
    const rect = img.getBoundingClientRect();
    return {
      complete: img.complete,
      nw: img.naturalWidth,
      top: Math.round(rect.top),
      h: Math.round(rect.height),
      vis: getComputedStyle(img).visibility,
      panelTop: Math.round(document.querySelector('#panel-collection').getBoundingClientRect().top),
    };
  });
  console.log(i, JSON.stringify(s));
}

const info = await growth.evaluate(() => {
  const img = document.querySelector('#panel-collection .action-card img');
  if (!img) return { none: true };
  return {
    src: img.getAttribute('src'),
    complete: img.complete,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    currentSrc: img.currentSrc,
  };
});
console.log(JSON.stringify(info, null, 2));

const res = await growth.evaluate(async () => {
  const img = document.querySelector('#panel-collection .action-card img');
  if (!img) return 'no img';
  try {
    const r = await fetch(img.getAttribute('src'));
    const buf = await r.arrayBuffer();
    return { status: r.status, type: r.headers.get('content-type'), bytes: buf.byteLength };
  } catch (err) {
    return `fetch failed: ${err.message}`;
  }
});
console.log('fetch:', JSON.stringify(res));

await app.close();
