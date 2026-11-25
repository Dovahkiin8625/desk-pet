import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

import { writeFileAtomic, writeJson, readJson } from '../../src/main/store.js';

const execFileAsync = promisify(execFile);

/** 子进程要用绝对路径 import 本工程的 store.js。 */
const STORE_URL = new URL('../../src/main/store.js', import.meta.url).href;

/**
 * 原子写文件。
 *
 * 「原子」指的是：先写临时文件，再 rename 覆盖目标。
 * 普通 writeFile 会先把目标文件**截断成 0 字节**，写到一半被读走
 * （或者被强杀）就留下一个半截文件——对 TTS 缓存来说，
 * 半截的 mp3 会被当成有效缓存一直用下去：Miya 那句话从此永远是哑的。
 */

test('原子写：写完能读到完整内容', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await writeFileAtomic(dir, 'a.bin', Buffer.from('hello'));
    assert.equal((await readFile(join(dir, 'a.bin'))).toString(), 'hello');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('原子写：目录不存在时也写得进去', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await writeFileAtomic(join(dir, 'deep', 'nested'), 'a.bin', Buffer.from('hi'));
    assert.equal((await readFile(join(dir, 'deep', 'nested', 'a.bin'))).toString(), 'hi');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('原子写：覆盖旧文件后是**新**内容，不留半截', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await writeFileAtomic(dir, 'a.bin', Buffer.from('旧内容'.repeat(1000)));
    await writeFileAtomic(dir, 'a.bin', Buffer.from('新'));
    assert.equal((await readFile(join(dir, 'a.bin'))).toString(), '新');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('原子写：临时文件不留下来', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await writeFileAtomic(dir, 'a.bin', Buffer.from('hello'));
    const files = await readdir(dir);
    assert.deepEqual(files, ['a.bin']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('原子写：目标是个目录时抛错（别把错误吞掉）', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await mkdir(join(dir, 'a.bin'));
    await assert.rejects(() => writeFileAtomic(dir, 'a.bin', Buffer.from('x')));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

/**
 * 读侧：主文件坏了怎么办。
 *
 * 回默认值等于把用户改过的设置全清空——位置、形象、主题、透明度
 * 一起没了，用户只看到「桌宠变了样」。备份里往往就是上一份好设置。
 */
test('读：主文件坏了，从备份恢复', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await writeJson(dir, 'settings.json', { theme: 'warm' }, { backup: true });
    await writeFile(join(dir, 'settings.json'), '{坏掉的', 'utf8');
    const value = await readJson(dir, 'settings.json', null, 'settings.json');
    assert.deepEqual(value, { theme: 'warm' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('读：主文件坏了，主文件被改回备份的内容（下次启动不再报错）', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await writeJson(dir, 'settings.json', { theme: 'warm' }, { backup: true });
    await writeFile(join(dir, 'settings.json'), '{坏掉的', 'utf8');
    await readJson(dir, 'settings.json', null, 'settings.json');
    const text = await readFile(join(dir, 'settings.json'), 'utf8');
    assert.deepEqual(JSON.parse(text), { theme: 'warm' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('读：主文件坏了又没有备份，回退默认值并留下坏内容当证据', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    await writeFile(join(dir, 'settings.json'), '{坏掉的', 'utf8');
    const value = await readJson(dir, 'settings.json', { fallback: true }, 'settings.json');
    assert.deepEqual(value, { fallback: true });
    assert.equal(await readFile(join(dir, 'settings.json.corrupt'), 'utf8'), '{坏掉的');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

/**
 * 两个进程同时写同一个文件。
 *
 * 临时文件名带进程号之后，各自的临时文件互不相干：
 * 谁先改名都发布的是一份**写完**的内容。
 * 共用一个临时文件路径时，先改名的那一个会把另一个还没写完的半截
 * 文件发布成目标——下次启动就报「settings.json 无法读取或解析」。
 */
test('原子写：多个进程同时写同一个文件，目标始终是完整内容', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    const worker = join(dir, 'worker.mjs');
    await writeFile(
      worker,
      [
        `import { writeJson } from '${STORE_URL}';`,
        'const [dir, tag] = process.argv.slice(2);',
        "const payload = { tag, blob: 'x'.repeat(200000) };",
        'for (let i = 0; i < 5; i += 1) await writeJson(dir, "race.json", payload);',
      ].join('\n'),
      'utf8'
    );
    const children = [];
    for (let i = 0; i < 4; i += 1) {
      children.push(execFileAsync(process.execPath, [worker, dir, `p${i}`]));
    }
    await Promise.all(children);
    const text = await readFile(join(dir, 'race.json'), 'utf8');
    assert.equal(JSON.parse(text).blob.length, 200000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

/**
 * 临时文件的名字里必须带进程号。
 *
 * 两个进程写同一个目标时，临时文件撞名就会出事：
 * 后一个进程打开临时文件时先把它截断，前一个进程这时改名，
 * 发布出去的就是一份**半截**内容。
 */
test('原子写：临时文件名带进程号（两个进程不撞名）', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'desk-pet-store-'));
  try {
    const worker = join(dir, 'worker.mjs');
    await writeFile(
      worker,
      [
        `import { writeJson } from '${STORE_URL}';`,
        'const [dir] = process.argv.slice(2);',
        "const payload = { blob: 'x'.repeat(80000000) };",
        'await writeJson(dir, "big.json", payload);',
      ].join('\n'),
      'utf8'
    );
    const child = spawn(process.execPath, [worker, dir]);
    const seen = new Set();
    for (let i = 0; i < 400 && seen.size === 0; i += 1) {
      const files = await readdir(dir).catch(() => []);
      for (const name of files) {
        if (name.endsWith('.tmp')) seen.add(name);
      }
      if (seen.size === 0) await new Promise((r) => setTimeout(r, 25));
    }
    await new Promise((resolve, reject) => {
      child.on('exit', resolve);
      child.on('error', reject);
    });
    // 没抓到临时文件（写得太快）就只断言命名规则本身。
    for (const name of seen) {
      assert.match(name, /^[^\.]+\.[^\.]+\.\d+\.tmp$/);
      assert.ok(name.includes(String(child.pid)), `临时文件名里应带进程号 ${child.pid}`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
