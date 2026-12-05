// 起一次应用，把新形象切上去，看它有没有真的画出来。
//
//   node scripts/model/check-model.mjs --model=miya_v2
import { _electron as electron } from 'playwright';
import { rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const USER_DATA = join(ROOT, '.tmp-check-model');
await rm(USER_DATA, { recursive: true, force: true });
await mkdir(USER_DATA, { recursive: true });

const app = await electron.launch({
  args: [ROOT],
  env: { ...process.env, DESK_PET_USER_DATA: USER_DATA, DESK_PET_E2E: '1' },
});

const pet = await app.firstWindow();
await pet.waitForFunction(() => window.__pet?.model, null, { timeout: 60000 });

const result = await pet.evaluate(async (id) => {
  const ok = await window.__pet.switchModel(id);
  if (!ok) return { ok: false, error: window.__pet.switchError || '未知原因' };
  let painted = 0;
  const deadline = Date.now() + 8000;
  for (;;) {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const stage = window.__pet.stage?.app;
      const gl = stage.renderer.gl;
      const origEnable = gl.enable.bind(gl);
      const origDisable = gl.disable.bind(gl);
      gl.enable = (cap) => {
        if (cap !== gl.CULL_FACE) origEnable(cap);
      };
      gl.disable = (cap) => {
        if (cap !== gl.CULL_FACE) origDisable(cap);
      };
      try {
        const canvas = stage.renderer.plugins.extract.canvas(stage.stage);
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        painted = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 16) painted += 1;
      } finally {
        gl.enable = origEnable;
        gl.disable = origDisable;
      }
    } catch {
      /* 画布还没准备好 */
    }
    if (painted > 0 || Date.now() >= deadline) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const vids = [...document.querySelectorAll('video')];
  return {
    ok: true,
    modelId: window.__pet.modelId,
    type: window.__pet.manifest?.type ?? null,
    painted,
    naturalSize: window.__pet.naturalSize,
    videos: vids.length,
    videoSizes: vids.slice(0, 3).map((v) => `${v.videoWidth}x${v.videoHeight}`),
  };
}, arg('model', 'miya/default'));

console.log(JSON.stringify(result, null, 2));

await app.close();
await rm(USER_DATA, { recursive: true, force: true });
