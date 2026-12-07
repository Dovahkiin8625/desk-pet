// 服装包（mod）：装到程序目录下就出现在服装列表里，能换装。
import { test, expect, _electron as electron } from '@playwright/test';
import { rm, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const USER_DATA = join(ROOT, '.tmp-e2e-outfit-mods');
const MOD_DIR = join(ROOT, 'outfits', 'miya', 'test_mod');
const MOD_ID = 'test_mod';

async function launch(userData) {
  const app = await electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESK_PET_USER_DATA: userData,
      DESK_PET_E2E: '1',
    },
  });
  const pet = await app.firstWindow();
  await pet.waitForFunction(() => window.__pet?.modelLoaded === true, null, { timeout: 30000 });
  return { app, pet };
}

/** 造一套服装包：一件素材 + 一份说明文件。 */
async function makeMod() {
  await rm(MOD_DIR, { recursive: true, force: true });
  await mkdir(join(MOD_DIR, 'webm', '7. 惊讶与疑惑'), { recursive: true });
  await copyFile(
    join(ROOT, 'assets', 'models', 'miya', 'default', 'webm', '7. 惊讶与疑惑', '08_愣住发懵.webm'),
    join(MOD_DIR, 'webm', '7. 惊讶与疑惑', '08_愣住发懵.webm'),
  );
  await copyFile(
    join(ROOT, 'assets', 'models', 'miya', 'default', 'avatar-head.png'),
    join(MOD_DIR, 'avatar-head.png'),
  );
  await writeFile(
    join(MOD_DIR, 'outfit.json'),
    JSON.stringify({
      id: MOD_ID,
      name: '测试服装包',
      unlockLevel: 1,
      avatar: 'avatar-head.png',
      portrait: 'avatar-head.png',
      thumb: 'avatar-head.png',
    }),
    'utf8',
  );
}

test('服装包：装上就出现在服装列表里，穿上就换', async () => {
  const dir = USER_DATA;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await makeMod();

  const { app, pet } = await launch(dir);
  try {
    const outfits = await pet.evaluate(() => window.pet.listOutfits());
    const mod = outfits.find((o) => o.id === MOD_ID);
    expect(mod, '服装包应该出现在服装列表里').toBeTruthy();
    expect(mod.name).toBe('测试服装包');
    expect(mod.thumbnail).toContain('/__outfits__/miya/test_mod/');

    const res = await pet.evaluate(() => window.pet.switchOutfit('test_mod'));
    expect(res.ok).toBe(true);
  } finally {
    await app.close();
    await rm(MOD_DIR, { recursive: true, force: true });
  }
});
