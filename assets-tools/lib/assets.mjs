// 每套服装手上有哪些素材：预览图与动作片。
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { MIYA_DIR } from './paths.mjs';

async function mtime(file) {
  try {
    return Math.round((await stat(file)).mtimeMs);
  } catch {
    return null;
  }
}

/** { 服装id: { 动作id: { gif, webm } } }，gif/webm 是文件的修改时间，没有则 null。 */
export async function outfitAssets(model) {
  const out = {};
  for (const outfit of model.outfits) {
    const dir = join(MIYA_DIR, outfit.dir || outfit.id);
    const rows = {};
    for (const clip of model.clips) {
      const gif = await mtime(join(dir, 'preview', `${clip.id}.gif`));
      const webm = await mtime(join(dir, clip.file));
      if (gif || webm) rows[clip.id] = { gif, webm };
    }
    out[outfit.id] = rows;
  }
  return out;
}
