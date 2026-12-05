// 读文件、写 JSON、列目录：脚本与工具共用。
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** 读 JSON；文件不在或坏了就返回 fallback。 */
export async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

/** 写 JSON（两空格缩进，行尾换行）。 */
export async function writeJson(file, data) {
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

/** 版本号：本地时间戳，排序即新旧。 */
export function versionId(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    p(date.getMonth() + 1),
    p(date.getDate()),
    '-',
    p(date.getHours()),
    p(date.getMinutes()),
    p(date.getSeconds()),
  ].join('');
}

/** 列一个目录下的文件（新→旧，按时间戳文件名排）。 */export async function listFiles(dir, ext = '') {
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  return names
    .filter((f) => (ext ? f.endsWith(ext) : true))
    .sort()
    .reverse()
    .map((f) => ({ name: f, file: join(dir, f) }));
}
