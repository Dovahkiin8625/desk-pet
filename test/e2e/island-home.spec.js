import { readFile, writeFile } from 'node:fs/promises';
import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';

test('小岛 · 手账尺寸、墙画、放置与显示器', async () => {
  test.setTimeout(60000);
  const data = await mkdtemp(join(tmpdir(), 'island-life-'));
  let app;
  try {
    await seedGrowth(data);
    const file=join(data,'growth.json');
    const profile=JSON.parse(await readFile(file,'utf8'));
    profile.unlocked['wallpaper:sakura-window']=1;
    await writeFile(file,JSON.stringify(profile));
    app = await electron.launch({
      args: [process.cwd()],
      env: { ...process.env, DESK_PET_USER_DATA: data, DESK_PET_E2E: '1' },
    });
    const desktop = await app.firstWindow();
    await desktop.waitForFunction(() => window.__pet?.modelLoaded);
    await desktop.evaluate(() => window.pet.openPanel());
    const find = name => app.windows().find(w => w.url().includes('/renderer/' + name + '/index.html'));
    await expect.poll(() => !!find('panel')).toBe(true);
    await find('panel').click('#pet-avatar');
    await expect.poll(() => !!find('growth')).toBe(true);
    const page = find('growth');
    page.setDefaultTimeout(11500);
    page.on("pageerror",err=>console.log(err.message));
    await page.waitForFunction(() => !!document.getElementById('island')?.contentWindow?.island);
    const island = page.frames().find(f => f.url().includes('/island/index.html'));
    const visit = async place => {
      await island.click('#loc');
      await island.getByRole('button', { name: place, exact: true }).first().click();
    };

    let firstSize;
    for(const tab of ['calendar','backpack','badges','collection']){
      await page.click('[data-book="'+tab+'"]');
      await expect(page.locator('#sheet')).toBeVisible();
      const dims=await page.locator('#sheet').evaluate(n=>[n.offsetWidth,n.offsetHeight]);
      if(!firstSize)firstSize=dims;
      expect(dims).toEqual(firstSize);
    }
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('#island-goals img')).filter(i=>i.naturalWidth>0).length===6);
    await page.click('[data-collect="wallpapers"]');
    await page.locator('.wallpaper-cell').first().click();
    await page.click('.study-wallpaper');
    await page.waitForFunction(()=>localStorage.getItem('miya.study.wallpaper'));
    await page.click('[data-book="backpack"]');
    const record=page.locator('.trinket-slot[data-kind="record"]').first();
    await record.click();
    await page.click('#item-close');
    const photo=page.locator('.trinket-slot[data-kind="photo"]').first();
    await photo.click();
    for(const id of ['#item-video','#item-video-rev']){
      await expect(page.locator(id)).toBeHidden();
      expect(await page.locator(id).getAttribute('poster')).toBeNull();
    }
    await page.click('#hang-item');
    await island.getByRole('button',{name:'客厅左',exact:true}).click();
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('miya.island.furnishings.v1')||'{}'));
    await expect.poll(async()=> (await stored()).walls?.length).toBe(1);
    await visit('庭院');
    await page.click('[data-book="backpack"]');
    await record.click();
    await page.click('#display-item');
    const box=await island.locator('#view').boundingBox();
    for(const part of [.72,.82,.66,.92]){
      await page.mouse.click(box.x+box.width*.49,box.y+box.height*part);
      if((await stored()).objects?.length)break;
    }
    expect((await stored()).objects).toHaveLength(1);
    await page.reload();
    await page.waitForFunction(()=>{
      const state=document.querySelector('#island')?.contentWindow?.island?.furnishings;
      return state?.objects===1&&state.walls===1&&state.screen?.endsWith('sakura-window.jpg');
    });
    const refreshed=page.frameLocator('#island');
    await refreshed.locator('#loc').click();
    await refreshed.getByRole('button',{name:'书房',exact:true}).first().click();
    await refreshed.locator('#view').evaluate(async canvas=>{await Promise.all(canvas.getAnimations().map(animation=>animation.finished))});
    await page.screenshot({path:test.info().outputPath('study.png')});
    await page.click('[data-book="backpack"]');
    await record.click();
    await page.click('#remove-item');
    expect((await stored()).objects).toHaveLength(0);
  }finally{
    await app?.close();
    await rm(data,{recursive:true,force:true});
  }
});
