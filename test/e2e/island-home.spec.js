import { readFile, writeFile } from 'node:fs/promises';
import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { seedGrowth } from './helpers/growth.js';
import { clickBook } from './helpers/island.js';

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
    const placeIds = { '庭院':1, '客厅':2, '书房':3, '卧室':4, '厨房':5, '南湾码头':6, '珊瑚浅海':7, '听泉后院':8, '望海山顶':9, '蔬果园':10, '柑橘花房':11, '海风秋千':12 };
    const visit = async place => {
      await island.evaluate(index => {
        const btn = [...document.querySelectorAll('#hud [data-place]')].find(b => Number(b.dataset.place) === index);
        if (!btn) throw Error('找不到地点按钮：' + index);
        btn.click();
      }, placeIds[place]);
    };

    let firstSize;
    for(const tab of ['calendar','backpack','badges']){
      await clickBook(page, tab);
      await expect(page.locator('#sheet')).toBeVisible();
      const dims=await page.locator('#sheet').evaluate(n=>[n.offsetWidth,n.offsetHeight]);
      if(!firstSize)firstSize=dims;
      expect(dims).toEqual(firstSize);
    }
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('#panel-badges .badge-group[data-group="小岛"] .badge img')).filter(i=>i.naturalWidth>0).length===6);
    await page.click('#avatar-wrap');
    await page.click('#appearance-tabs .subtab[data-appear="wallpaper"]');
    await page.locator('#appearance-wallpapers .wallpaper-cell').first().click();
    await page.click('.study-wallpaper');
    await page.waitForFunction(()=>localStorage.getItem('miya.study.wallpaper'));
    await page.keyboard.press('Escape');
    await clickBook(page, 'backpack');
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
    await clickBook(page, 'backpack');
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
    await refreshed.locator('#houseChart [data-place="3"]').evaluate(btn => btn.click());
    await refreshed.locator('#view').evaluate(async canvas=>{await Promise.all(canvas.getAnimations().map(animation=>animation.finished))});
    await page.screenshot({path:test.info().outputPath('study.png')});
    await clickBook(page, 'backpack');
    await record.click();
    await page.click('#remove-item');
    expect((await stored()).objects).toHaveLength(0);
  }finally{
    await app?.close();
    await rm(data,{recursive:true,force:true});
  }
});
