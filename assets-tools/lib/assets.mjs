// 每套服装手上有哪些素材：预览图、动作片与原片。
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { listFiles } from '../../scripts/assets/models/lib/fsutil.mjs';
import { CLIP_RAW_DIR, MIYA_DIR } from './paths.mjs';

async function mtime(file) {
  try {
    return Math.round((await stat(file)).mtimeMs);
  } catch {
    return null;
  }
}

/** { 服装id: { 动作id: { gif, webm, raw } } }，gif/webm 是文件的修改时间，raw 是原片条数。 */
export async function outfitAssets(model) {
  const out = {};
  for (const outfit of model.outfits) {
    const dir = join(MIYA_DIR, outfit.dir || outfit.id);
    const rows = {};
    for (const clip of model.clips) {
      const gif = await mtime(join(dir, 'preview', `${clip.id}.gif`));
      const webm = await mtime(join(dir, clip.file));
      const raw = (await listFiles(join(CLIP_RAW_DIR, outfit.id, clip.id), '.mp4')).length;
      if (gif || webm || raw) rows[clip.id] = { gif, webm, raw };
    }
    out[outfit.id] = rows;
  }
  return out;
}
