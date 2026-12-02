import test from 'node:test';
import assert from 'node:assert/strict';

import { mkdtemp, readFile, readdir, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { writeScratch } from '../../src/main/assistant/scratch.js';

/**
 * 临时产物的去处。
 *
 * **为什么要有这个目录**：agent 干活时的中间产物（原始数据、临时脚本、
 * 命令的完整输出）不是交付物。落在工作目录里就是垃圾，落在临时目录里
 * 用户看不见。
 */

/** 一处用完就删的临时目录。 */
async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'miya-scratch-test-'));
  return dir;
}

test('写：内容落在临时目录里，同名不覆盖', async () => {
  const dir = await tempDir();
  try {
    const a = await writeScratch('demo.txt', '第一份', dir);
    const b = await writeScratch('demo.txt', '第二份', dir);
    assert.notEqual(a, b);
    assert.equal(await readFile(a, 'utf8'), '第一份');
    assert.equal(await readFile(b, 'utf8'), '第二份');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('清理：放太久的临时产物会被删掉', async () => {
  const dir = await tempDir();
  try {
    const old = await writeScratch('old.txt', '旧', dir);
    const past = new Date(Date.now() - 48 * 60 * 60 * 1000);
    await utimes(old, past, past);

    await writeScratch('fresh.txt', '新', dir);

    const names = await readdir(dir);
    assert.ok(names.some((n) => n.endsWith('fresh.txt')));
    assert.ok(!names.some((n) => n.endsWith('old.txt')), '超过时限的临时产物要清掉，不然一直涨');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
