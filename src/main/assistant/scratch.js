import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * 临时产物的家。
 *
 * ## 为什么要有这个目录
 *
 * agent 干活时经常要写点中间产物：抓下来的原始数据、临时脚本、
 * 命令的完整输出。它们**不是交付物**——交付物是用户要的东西。
 *
 * 没有这个目录时，那些中间产物就落在工作目录里：
 * 用户的工作目录多出一堆 `_fetch.py`、`_data.json`，
 * 看着像垃圾，还得自己收拾。
 *
 * 放在临时目录里就干净了：用户看不见，重启机器也会被清掉。
 */

/** 临时目录。 */
export function scratchDir() {
  return join(tmpdir(), 'miya-scratch');
}

/** 临时产物留多久（毫秒）。 */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** 同名文件不覆盖：加个序号。 */
let seq = 0;

/**
 * 把一段内容写进临时目录。
 *
 * @param {string} name 文件名（不含目录）
 * @param {string} content 内容
 * @param {string} [dir] 目标目录，默认临时目录
 * @returns {Promise<string>} 完整路径
 */
export async function writeScratch(name, content, dir = scratchDir()) {
  await mkdir(dir, { recursive: true });
  seq += 1;
  const full = join(dir, `${Date.now()}-${seq}-${name}`);
  await writeFile(full, String(content ?? ''), 'utf8');
  await pruneOld(dir);
  return full;
}

/**
 * 清掉放太久的临时产物。
 *
 * **应用是长期开着的**：不清理的话，临时目录会一直涨。
 * 清理失败没关系——那只是几个没人看的文件。
 */
async function pruneOld(dir) {
  try {
    const names = await readdir(dir);
    const now = Date.now();
    for (const name of names) {
      const full = join(dir, name);
      try {
        const info = await stat(full);
        if (now - Number(info.mtimeMs || 0) > MAX_AGE_MS) await rm(full, { force: true });
      } catch {
        /* 读不到就跳过 */
      }
    }
  } catch {
    /* 目录读不了就跳过 */
  }
}
