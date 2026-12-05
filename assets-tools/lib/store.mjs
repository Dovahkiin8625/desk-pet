// 版本快照：提示词与配置每存一次都留一份，能翻回去。
import { mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { listFiles, readJson, versionId, writeJson } from '../../scripts/assets/models/lib/fsutil.mjs';

export { listFiles, readJson, versionId, writeJson };

/**
 * 存一份版本快照。
 *
 * 快照目录里一个文件就是一版，文件名带版本号与标签。
 */
export async function snapshot(dir, data) {
  await mkdir(dir, { recursive: true });
  const id = versionId();
  const file = join(dir, `${id}.json`);
  await writeJson(file, data);
  return { id, file, at: id };
}

/** 列一个目录下的版本快照（新→旧）。 */
export async function listSnapshots(dir) {
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  return names
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()
    .map((f) => ({ id: f.replace(/\.json$/, ''), file: join(dir, f), at: f.replace(/\.json$/, '') }));
}
