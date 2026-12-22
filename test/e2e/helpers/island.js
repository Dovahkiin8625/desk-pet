// Activity buttons live inside the island frame. Their sheets belong to the host.
export async function openIslandActivity(page, key) {
  if (await page.locator('#sheet-close').isVisible()) await page.click('#sheet-close');
  if (key === 'wardrobe') {
    await page.click('[data-book="backpack"]');
    await page.locator('#backpack-tabs .backpack-tab', { hasText: '服装' }).click();
    await page.locator('#trinket-shelf .trinket-slot').first().click();
    await page.click('#item-wear');
    await page.waitForSelector('#closet:not([hidden])');
    return;
  }
  if (key === 'backpack') {
    await page.click('[data-book="backpack"]');
    return;
  }
  const island = page.frameLocator('#island');
  await island.locator('#isleButton').click();
  await island.locator('[data-play="' + key + '"]').click();
}

export async function openJournal(page, section) {
  if (!(await page.locator('[data-book="' + section + '"][aria-pressed=true]').count())) {
    await page.click('[data-book="' + section + '"]');
  }
  if (section === 'badges') {
    // 徽章组会随刷新整体重建，逐个点旧句柄会点到已经换掉的节点上。
    await page.evaluate(() => {
      for (const box of document.querySelectorAll('details.badge-group')) box.open = true;
    });
  }
}
