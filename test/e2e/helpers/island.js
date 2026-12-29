// Activity buttons live inside the island frame. Their sheets belong to the host.
const BOOK_IDS = { calendar: 'bookCalendar', backpack: 'bookBackpack', badges: 'bookBadges' };

export async function waitForIsland(page) {
  await page.waitForFunction(
    () => !!document.querySelector('#island')?.contentWindow?.island,
    null,
    { timeout: 90000 },
  );
}

// 指针锁只有在窗口真的拿到系统焦点时才拿得到（不然 Chromium 会报 WrongDocumentError）。
// Playwright 的 bringToFront 在 Electron 多窗口下不一定会把焦点抢过来，这里显式聚焦小岛窗口。
export async function focusGrowthWindow(app, page) {
  await page.bringToFront();
  await app.evaluate(({ BrowserWindow, app: electronApp }) => {
    electronApp.focus?.({ steal: true });
    const win = BrowserWindow.getAllWindows().find((w) =>
      w.webContents.getURL().includes('/renderer/growth/'),
    );
    if (!win) return;
    win.setAlwaysOnTop(true);
    win.show();
    win.moveTop();
    win.focus();
    win.webContents.focus();
  });
  await page.waitForTimeout(200);
}

export function bookButton(page, section) {
  return page.frameLocator('#island').locator('#' + (BOOK_IDS[section] || section));
}

async function dismissOverlays(page) {
  if (await page.locator('#card-modal').isVisible()) await page.click('#card-close');
  if (await page.locator('#sheet-close').isVisible()) await page.click('#sheet-close');
}

export async function clickBook(page, section) {
  await waitForIsland(page);
  await dismissOverlays(page);
  await bookButton(page, section).click();
}

export async function openIslandActivity(page, key) {
  await waitForIsland(page);
  await dismissOverlays(page);
  if (key === 'wardrobe') {
    await clickBook(page, 'backpack');
    await page.locator('#backpack-tabs .backpack-tab', { hasText: '服装' }).click();
    await page.locator('#trinket-shelf .trinket-slot').first().click();
    await page.click('#item-wear');
    await page.waitForSelector('#closet:not([hidden])');
    return;
  }
  if (key === 'backpack') {
    await clickBook(page, 'backpack');
    return;
  }
  const island = page.frameLocator('#island');
  await island.locator('#isleButton').click();
  await island.locator('[data-play="' + key + '"]').click();
}

export async function openJournal(page, section) {
  await waitForIsland(page);
  if (!(await bookButton(page, section).getAttribute('aria-pressed') === 'true')) {
    await clickBook(page, section);
  }
  if (section === 'badges') {
    // 徽章组会随刷新整体重建，逐个点旧句柄会点到已经换掉的节点上。
    await page.evaluate(() => {
      for (const box of document.querySelectorAll('details.badge-group')) box.open = true;
    });
  }
}
