// 应用：把 .assets 里的原始产物落到工程真正用的 assets/ 下。
//
// 候选图 → 一套新服装（全身像 + 头像 + 方图 + 清单里的一条）
// 动作原片 → 透明 WebM + 预览 GIF
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  keyOutWebm,
  makeOutfitThumb,
  makePortraitFiles,
  makePreviewGif,
} from '../../scripts/assets/models/lib/pipeline.mjs';
import { bilingual } from '../../scripts/assets/models/lib/lang.mjs';
import { MIYA_DIR } from './paths.mjs';
import { readModel, upsertOutfit, writeModel, checkNewOutfitId } from './model.mjs';

/**
 * 把一张全身像变成一套服装。
 *
 * 这张像是这套服装的源图（avatar.png，不进版本库），头像与全身像由它切出来。
 */
export async function applyOutfitImage(imageFile, options = {}) {
  const id = options.id;
  const model = await readModel();
  checkNewOutfitId(model, id);

  const dir = join(MIYA_DIR, id);
  await mkdir(dir, { recursive: true });

  await copyFile(imageFile, join(dir, 'avatar.png'));
  await makePortraitFiles(join(dir, 'avatar.png'), dir);
  await makeOutfitThumb(join(dir, 'avatar-full.png'), join(dir, 'outfit-thumb.png'));

  upsertOutfit(model, {
    id,
    name: options.name || id,
    dir: id,
    avatar: `${id}/avatar-head.png`,
    portrait: `${id}/avatar-full.png`,
    thumb: `${id}/outfit-thumb.png`,
    unlockLevel: Number(options.unlockLevel) || 1,
    style: options.style || '',
    clothes: bilingual(options.clothes),
  });
  await writeModel(model);
  return { id, dir };
}

/**
 * 把一张候选图变成一套服装。
 *
 * 候选图是绿幕全身像：它是这套服装的源图（avatar.png，不进版本库），
 * 头像与全身像由它切出来。
 */
export async function applyCandidate(candidate, imageFile, options = {}) {
  return applyOutfitImage(imageFile, {
    id: options.outfitId || candidate.id,
    name: options.name || candidate.name || options.outfitId || candidate.id,
    unlockLevel: options.unlockLevel,
    style: options.style || candidate.style,
    clothes: options.clothes ? bilingual(options.clothes) : candidate.clothes,
  });
}

/**
 * 把一段动作原片应用成素材。
 *
 * 原片是绿幕 mp4：抠掉绿得到透明 WebM，再截几帧做成预览 GIF。
 */
export async function applyClipRaw(spec, outfit, clip, rawFile) {
  const dir = join(MIYA_DIR, outfit.dir || outfit.id);
  const webm = join(dir, clip.file);
  await mkdir(dirname(webm), { recursive: true });
  await keyOutWebm(spec, rawFile, webm);

  const preview = join(dir, 'preview', `${clip.id}.gif`);
  await mkdir(dirname(preview), { recursive: true });
  await makePreviewGif(rawFile, 'raw', preview);
  return { webm, preview };
}

/** 删掉一套服装的素材目录（清单里那一条由调用方删）。 */
export async function removeOutfitAssets(id) {
  await rm(join(MIYA_DIR, id), { recursive: true, force: true });
}
