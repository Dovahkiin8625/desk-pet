import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import { openIslandActivity } from './helpers/island.js';
import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('小岛 · 入口、八向试穿、动作打断与桌面可见性', async () => {
  test.setTimeout(150000);
  const data = await mkdtemp(join(tmpdir(), 'island-'));
  const requests=[];
  const server=createServer(async(req,res)=>{
    let raw='';
    for await(const chunk of req)raw+=chunk;
    requests.push(raw);
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({choices:[{message:{content:'一起看海吧'+requests.length}}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let app;
  try {
    await seedGrowth(data);
    await writeFile(join(data,'assistant.json'),JSON.stringify({
      greeting:{enabled:false},tts:{enabled:false},llm:{enabled:true,model:'stub-model',ackEnabled:false}
    }));
    app = await electron.launch({
      args: [process.cwd()],
      env: { ...process.env, LLM_API_KEY:'stub-key', DESK_PET_LLM_BASE_URL:'http://127.0.0.1:'+server.address().port+'/v1', DESK_PET_USER_DATA: data, DESK_PET_E2E: '1' },
    });
    const desktop = await app.firstWindow();
    await desktop.waitForFunction(() => window.__pet?.modelLoaded);
    const menu = await app.evaluate(() => globalThis.__e2eTrayMenu().items.map(i => i.label));
    expect(menu).toContain('Miya 的小岛');
    await desktop.evaluate(() => window.pet.openPanel());
    const find = part => app.windows().find(w => w.url().includes('/renderer/'+part+'/index.html'));
    await expect.poll(() => !!find('panel')).toBe(true);
    await find('panel').click('#pet-avatar');
    await expect.poll(() => !!find('growth')).toBe(true);
    const page = find('growth');
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const current = () => island.evaluate(() => window.island.outfit);
    const visible = () => app.evaluate(() => globalThis.__e2ePetVisible());
    await expect(page.locator('#wardrobe,#music-tab,.tab[data-tab="backpack"],.tab[data-tab="travel"]')).toHaveCount(0);
    await expect(page.locator('#chat,[data-collect="house"],#house-clip-modal')).toHaveCount(0);
    await expect(island.locator('#mDock #chat')).toBeHidden();
    for (const id of ['time','season','weather']) {
      await island.click('#'+id);
      await expect(island.locator('#options .selected')).toHaveText('跟随现实');
      await island.locator('#options button').first().click();
      await island.click('#'+id);
      await island.getByText('跟随现实',{exact:true}).click();
    }
    const start = await current();
    await expect.poll(visible).toBe(false);
    await openIslandActivity(page, 'wardrobe');
    const other = await page.evaluate(async id =>
      (await window.pet.islandWardrobe()).find(o => o.ready && o.unlocked && o.id !== id)?.id, start);
    if (other) {
      await page.click('#closet-rail [data-id="'+other+'"]');
      await expect(page.locator('#fit-info')).toContainText('试穿中');
    }
    // 打开衣橱直接把画面切到衣橱，Miya 也会瞬间来到衣橱旁并开始试穿。
    await island.waitForFunction(() => !!window.island.status.fitting, null, { timeout: 90000 });
    await page.click('#fit-walk');
    for (let i = 0; i < 8; i++) {
      await island.waitForFunction(i => {
        const frame = window.island.status.fitting;
        return frame?.[0] === i && frame[1] < 32;
      }, i);
      await page.click('#fit-next');
    }
    await page.click('#closet-close');
    expect(await current()).toBe(start);
    if (other) {
      await openIslandActivity(page, 'wardrobe');
      await page.click('#closet-rail [data-id="'+other+'"]');
      await page.click('#wear');
      await expect.poll(current).toBe(other);
      expect(await desktop.evaluate(async () => (await window.pet.getSettings()).outfitId)).toBe(other);
      const ack = await desktop.evaluate(id => window.pet.switchOutfit(id), start);
      expect(ack.ok).toBe(true);
      await expect.poll(current).toBe(start);
    }
    await expect(page.locator('#mEnter')).toHaveText('呼唤miya');
    await expect(page.locator('#mEnter')).toHaveAttribute('data-mode','leave');
    await expect(island.locator('#mEnter')).toHaveCount(0);
    await island.evaluate(()=>window.island.followMode('camera'));
    await expect(page.locator('#mEnter')).toHaveAttribute('data-mode','camera');
    await expect(island.locator('#mDock')).toBeHidden();
    await expect(island.locator('#islandChart [data-place="7"]')).toBeDisabled();
    if (!(await island.locator('#islandChart').isVisible())) await island.click('#mapLayer');
    await island.click('#islandChart [data-place="9"]');
    await island.waitForFunction(() => window.island.status.mode === 'go');
    await island.locator('#view').focus();
    await page.keyboard.press('Space');
    await island.waitForFunction(() => window.island.status.mode === 'stay');
    await island.evaluate(()=>document.getElementById('mTo').click());
    await expect(island.locator('#mPlaces')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(island.locator('#mPlaces')).toBeHidden();
    await expect(island.locator('#mDock')).toBeHidden();
    await openIslandActivity(page, 'wardrobe');
    await page.keyboard.press('Escape');
    await expect(island.locator('#mDock')).toBeHidden();
    await island.evaluate(()=>document.getElementById('chat').click());
    const panelKey = (key, text = '') => app.evaluate(async ({ BrowserWindow }, { key, text }) => {
      const home = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('/growth/index.html'));
      const view = home.contentView.children.find(v => v.webContents?.getURL().includes('/panel/index.html'));
      if (!view?.getVisible()) return false;
      const wc = view.webContents;
      if (text) await wc.insertText(text);
      wc.sendInputEvent({type:'keyDown',keyCode:key,modifiers:text?['control']:[]});
      wc.sendInputEvent({type:'keyUp',keyCode:key});
      return true;
    }, { key, text });
    await expect.poll(() => app.evaluate(() => globalThis.__e2ePanel.isOpen())).toBe(true);
    const bubble=page.locator('#island-bubble');
    async function send(text,expected){
      if(!await app.evaluate(()=>globalThis.__e2ePanel.isOpen()))await island.evaluate(()=>document.getElementById('chat').click());
      await expect.poll(()=>app.evaluate(()=>globalThis.__e2ePanel.isOpen())).toBe(true);
      expect(await panelKey('Enter',text)).toBe(true);
      await expect(bubble).toBeVisible();
      await expect(bubble).toContainText(expected);
      await expect(bubble).toHaveAttribute('data-position','head');
      await expect.poll(()=>app.evaluate(()=>globalThis.__e2ePanel.isOpen())).toBe(false);
    }
    await send('你好','一起看海吧1');
    await send('我们去哪里','一起看海吧2');
    expect(requests.at(-1)).toContain('栖风岛');
    expect(requests.at(-1)).toContain('你好');
    await island.evaluate(()=>window.island.followMode('leave'));
    await expect(bubble).toHaveAttribute('data-position','corner');
    await island.evaluate(()=>window.island.followMode('camera'));
    await expect(bubble).toHaveAttribute('data-position','head');
    await send('我们去山顶看日落吧','一起去山顶');
    await island.locator('#view').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('j');
    await expect(island.locator('#mActions')).toBeHidden();
    await island.click('#mAct');
    await expect(island.locator('#mActions')).toBeVisible();
    await island.locator('[data-act]').first().click();
    await island.waitForFunction(() => !!window.island.status.show);
    await expect(island.locator('#mActions')).toBeVisible();
    await page.keyboard.down('d');
    await island.waitForFunction(() => window.island.status.action === 'step' && window.island.status.direction === 2);
    await page.keyboard.up('d');
    expect(await island.evaluate(() => window.island.status.show)).toBe('');
    await island.click('#mActClose');
    await page.keyboard.press('f');
    await expect(page.locator('#mEnter')).toHaveAttribute('data-mode','leave');
    await island.evaluate(() => document.querySelector('#islandChart [data-place="8"]').click());
    // Walk the actual collision path in both directions. Allow a frame of
    // travel after the threshold instead of relying on fixed sleep times.
    async function walk(key,axis,end,sign) {
      await page.keyboard.down(key);
      try {
        await island.waitForFunction(([axis,end,sign]) =>
          (window.island.status.position[axis]-end)*sign >= 0,[axis,end,sign],{timeout:9500});
      } finally {
        await page.keyboard.up(key);
      }
    }
    await walk('d','x',3.36,1);
    await walk('w','z',-20.79,-1);
    await walk('a','x',-1.93,-1);
    await island.waitForFunction(() => Math.abs(window.island.status.position.y - 9.52)<.02);
    await walk('d','x',3.38,1);
    await walk('s','z',-11.4,1);
    await expect(island.locator('#islandChart [data-place="8"]')).toBeVisible();
    await page.keyboard.press('m');
    await expect(island.locator('#mapBody')).toBeHidden();
    await island.click('#foldMap');
    await island.click('#islandChart [data-place="2"]');
    await expect(island.locator('#houseChart')).toBeVisible();
    // Miya may still stand in front of the room furniture; call her to the
    // player's view point and let the walk finish before clicking the props.
    await island.evaluate(() => window.island.followMode('companion'));
    await page.waitForTimeout(3000);
    await island.evaluate(() => window.island.followMode('leave'));
    // Project from the default room camera, using viewport height for the vertical FOV.
    const view = island.locator('#view');
    const {width, height} = await view.boundingBox();
    for (const [id, dx, dy, gear, panel, close] of [
      [3, -330, 65, '背包', '#panel-backpack', '#sheet-close'],
      [4, -249, -27, '衣橱', '#closet-close', '#closet-close'],
    ]) {
      await island.click('#houseChart [data-place="' + id + '"]');
      await expect(island.locator('#quickGear')).toContainText(gear);
      await view.click({position:{x:width/2 + height*dx/798, y:height/2 + height*dy/798}});
      await expect(page.locator(panel)).toBeVisible();
      await page.click(close);
      await island.click('#quickGear');
      await expect(page.locator(panel)).toBeVisible();
      await page.click(close);
    }
    await island.click('#houseChart [data-place="1"]');
    await expect(island.locator('#islandChart')).toBeVisible();
    await page.click('#minimize');
    await expect.poll(visible).toBe(true);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()
      .find(w => w.webContents.getURL().includes('/renderer/growth/')).restore());
    await expect.poll(visible).toBe(false);
    await page.click('#win-close');
    await expect.poll(visible).toBe(true);
  } finally {
    server.close();server.closeAllConnections();
    await app?.close();
    await rm(data, {recursive:true,force:true});
  }
});
