// Activity buttons live inside the island frame. Their sheets belong to the host.
export async function openIslandActivity(page, key) {
  const island = page.frameLocator('#island');
  if (await page.locator('#sheet-close').isVisible()) await page.click('#sheet-close');
  if(key==='wardrobe'||key==='backpack'){
    await page.click('[data-book="'+(key==='wardrobe'?'collection':'backpack')+'"]');
    if(key==='wardrobe')await page.click('#dress-outfit');
    return;
  }
  await island.locator('#isleButton').click();
  await island.locator('[data-play="' + key + '"]').click();
}

export async function openJournal(page,section){
  if(!await page.locator('[data-book="'+section+'"][aria-pressed=true]').count())await page.click('[data-book="'+(section==='motions'?'backpack':section)+'"]');
  if(section==='motions')await page.locator('#backpack-tabs').getByText('动作',{exact:true}).click();
  if(section==='badges')for(const group of await page.locator('details.badge-group:not([open]) summary').all())await group.click();
}
