// 视频形象按需加载 + LRU 淘汰：被淘汰掉的 clip 必须还能再播一次。
//
// 这条链路踩过一个很隐蔽的坑：淘汰时把纹理释放了，却把「已加载」那个
// Promise 留着，于是下一次再点这条 clip 时，代码以为它已经加载好了，
// 直接拿一个空纹理去切换——画面整块空掉，Miya 从桌上消失。
// 而且随着运行时间越长，被淘汰的 clip 越多，失效的也就越多。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { seedGrowth } from './helpers/growth.js';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-video-eviction');

/** 启动 Miya。 */
async function launch(userData) {
  return electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: userData,
      DESK_PET_E2E: '1',
    },
  });
}

/** 点播一条 clip，等它真的切过去。 */
async function playClip(pet, id) {
  const ok = await pet.evaluate(async (clipId) => {
    try {
      return await window.__pet.model.motion(clipId, 0);
    } catch (err) {
      return `throw:${err?.message}`;
    }
  }, id);
  expect(ok, `点播 ${id} 失败`).toBe(true);
  await pet.waitForFunction(
    (clipId) => window.__pet?.model?.__currentClip?.clip?.id === clipId,
    id,
    { timeout: 10000 }
  );
}

test.describe('视频 clip 的淘汰与重播', () => {
  test.beforeEach(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
    await mkdir(USER_DATA, { recursive: true });
    await seedGrowth(USER_DATA);
  });

  test.afterEach(async () => {
    await rm(USER_DATA, { recursive: true, force: true });
  });

  test('被淘汰的 clip 再播一次，Miya 不会消失', async () => {
    let app = null;
    try {
      app = await launch(USER_DATA);
      const pet = await app.firstWindow();
      await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
      await pet.evaluate(async () => window.__pet.switchModel('miya'));
      await pet.waitForFunction(() => window.__pet?.modelId === 'miya', null, { timeout: 30000 });

      // 取一批非待机的动作 clip：待机会自己轮换，容易把当前 clip 抢走。
      const ids = await pet.evaluate(() =>
        window.__pet.model.__items
          .map((it) => it.clip)
          .filter((c) => c.semantic !== 'idle')
          .slice(0, 12)
          .map((c) => c.id)
      );
      expect(ids.length, '动作 clip 太少').toBeGreaterThan(8);

      // 逐条点播：驻留数超上限时会触发淘汰。
      for (const id of ids) await playClip(pet, id);

      // 驻留确实被压住了（第一条应该已经被淘汰掉）。
      const resident = await pet.evaluate(
        (firstId) => ({
          resident: window.__pet.model.__items.filter((it) => it.texture).length,
          firstStillResident: window.__pet.model.__items.some(
            (it) => it.clip.id === firstId && it.texture
          ),
        }),
        ids[0]
      );
      expect(resident.resident, '驻留数没有降下来').toBeLessThanOrEqual(8);
      expect(resident.firstStillResident, '第一条 clip 没有被淘汰，测不到问题').toBe(false);

      // 再点一次被淘汰的那条：它必须重新加载，并且画面还在。
      await playClip(pet, ids[0]);

      // 淡入淡出走完，画面才真正换过去——过早断言会看到上一条的纹理。
      await pet.waitForFunction(() => window.__pet?.model?.__fade !== null, null, { timeout: 5000 });
      await pet.waitForFunction(() => window.__pet?.model?.__fade === null, null, { timeout: 5000 });

      const shown = await pet.evaluate((clipId) => {
        const item = window.__pet.model.__items.find((it) => it.clip.id === clipId);
        return {
          id: window.__pet?.model?.__currentClip?.clip?.id,
          // 被淘汰的 clip 必须重新加载出视频与纹理。
          reloaded: Boolean(item?.video) && Boolean(item?.texture),
          hasTexture: Boolean(window.__pet?.model?.texture) && window.__pet.model.texture !== window.PIXI.Texture.EMPTY,
          visible: window.__pet?.model?.visible !== false,
        };
      }, ids[0]);
      expect(shown.id).toBe(ids[0]);
      expect(shown.hasTexture, '重播之后画面是空的，Miya 消失了').toBe(true);
      expect(shown.reloaded, '被淘汰的 clip 没有重新加载').toBe(true);
      expect(shown.visible).toBe(true);
    } finally {
      if (app) await app.close();
    }
  });
});
