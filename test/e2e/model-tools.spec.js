import { test, expect } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { join } from 'node:path';

// 模型管理工具（assets-tools）冒烟：窗口起得来，三个页签都有东西。
test('模型管理工具：窗口起得来，候选图、动作、服装都列得出来', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (err) => errors.push(String(err)));
  await win.waitForSelector('#cand-list .card');

  // 侧栏的概览：服装数、动作数、类目数。
  const note = await win.textContent('#side-note');
  expect(note).toContain('4 套服装');
  expect(note).toContain('105 个动作');

  // 服装候选图：一张卡片一个候选。
  expect(await win.locator('#cand-list .card').count()).toBe(60);
  await win.locator('#cand-list .card').first().click();
  expect(await win.locator('#cand-detail .tabs button').allTextContents()).toEqual(['生成记录', '提示词']);

  // 通用提示词就是带占位符的模板：候选图的洞是 {clothes}。
  // 模板在页面顶上的「修改提示词模板」里改，中英文两栏。
  await win.locator('#cand-detail .tabs button').nth(1).click();
  await win.click('#cand-template');
  await expect(win.locator('.modal-body textarea')).toHaveCount(2);
  expect(await win.locator('.modal-body textarea').first().inputValue()).toContain('{clothes}');
  await win.click('.modal-head .icon-btn');

  // 动作管理：动作是模板，卡片按类目分组。
  await win.click('.tab[data-view="clips"]');
  await expect(win.locator('#view-clips')).toBeVisible();
  expect(await win.locator('#clip-list .card').count()).toBe(105);
  await win.locator('#clip-list .card').first().click();
  expect(await win.locator('#clip-detail .tabs button').allTextContents()).toEqual(['编辑提示词', '原视频']);

  // 动作片的通用提示词同样是模板：洞是 {action} {sound} {character} {duration}。
  await win.click('#clip-template');
  await expect(win.locator('.modal-body textarea')).toHaveCount(2);
  expect(await win.locator('.modal-body textarea').first().inputValue()).toContain('{action}');
  await win.click('.modal-head .icon-btn');

  // 服装管理：四套服装都能选，动作按类目分组展示。
  await win.click('.tab[data-view="outfits"]');
  await expect(win.locator('#view-outfits')).toBeVisible();
  expect(await win.locator('#outfit-pick option').count()).toBe(4);
  expect(await win.locator('#outfit-list .card').count()).toBe(105);

  // 服装基本信息在弹窗里改，右侧直接摊开这一条动作的完整提示词。
  await win.locator('#outfit-list .card').first().click();
  await expect(win.locator('#outfit-detail textarea')).toBeVisible();
  await win.click('#outfit-edit');
  await expect(win.locator('.modal-panel')).toBeVisible();
  expect(await win.locator('.modal-head h3').textContent()).toContain('编辑服装');
  await win.click('.modal-head .icon-btn');
  await expect(win.locator('.modal-panel')).toHaveCount(0);

  expect(errors).toEqual([]);
  await app.close();
});
