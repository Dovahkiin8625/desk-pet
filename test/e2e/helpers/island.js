// Activity buttons live inside the island frame. Their sheets belong to the host.
export async function openIslandActivity(page, key) {
  const island = page.frameLocator('#island');
  if (await page.locator('#sheet-close').isVisible()) await page.click('#sheet-close');
  await island.locator('#isleButton').click();
  await island.locator('[data-play="' + key + '"]').click();
}
