// 生成记录：每次出图出片都留一份当时的提示词与参数，方便溯源。
//
// 记录是媒体的旁挂文件：<版本号>.png / <版本号>.mp4 旁边放一个同名的 .json。
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { listFiles, readJson, writeJson } from './fsutil.mjs';

/** 写一条生成记录。 */
export async function writeRecord(dir, id, data) {
  await writeJson(join(dir, `${id}.json`), data);
  return data;
}

/** 读一条生成记录。 */
export function readRecord(file) {
  return readJson(file, null);
}

/** 列一个目录里的产物（新→旧），每个都带上自己的记录。 */
export async function listRecords(dir, ext) {
  const files = await listFiles(dir, ext);
  const out = [];
  for (const file of files) {
    out.push({
      name: file.name,
      file: file.file,
      meta: await readRecord(file.file.replace(/\.[^.]+$/, '.json')),
    });
  }
  return out;
}

/** 删掉一份产物与它的记录。 */
export async function removeRecord(dir, name) {
  await rm(join(dir, name), { force: true });
  await rm(join(dir, name.replace(/\.[^.]+$/, '.json')), { force: true });
}
