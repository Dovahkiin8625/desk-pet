import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * 原子读写 JSON 文件。
 *
 * 「原子」指的是：先写临时文件，再 rename 覆盖目标。
 * 普通 writeFile 会先把目标文件**截断成 0 字节**，写到一半被强杀
 * （任务管理器 / 断电）就留下一个 0 字节文件——下次启动读到空文件，
 * 会静默重置用户的设置、待办、提醒。rename 在 NTFS 上是原子的：
 * 要么还是旧文件，要么已经是新文件。
 *
 * 这份实现被 settings.json 与 assistant.json 共用：
 * 抄一份迟早会漂移，而漂移的后果是「一半文件原子写、一半不是」。
 */

/**
 * 读一个 JSON 文件；文件不存在时返回 fallback，读坏了也要留痕。
 *
 * 主文件解析失败时不是直接回默认值，而是先试备份（`<文件名>.bak`）：
 * 回默认值等于把用户改过的设置（位置、形象、主题、透明度）全清空，
 * 而备份里往往就是上一份好设置。
 */
export async function readJson(dir, fileName, fallback, label = fileName) {
  let text;
  try {
    text = await readFile(join(dir, fileName), 'utf8');
  } catch (err) {
    // 文件不存在是正常情况（首次启动），静默回退即可。
    // 但读不了/解析失败说明文件已损坏——同样回退，却必须留痕，
    // 否则用户会遇到「改了设置没生效」且无从排查。
    if (err?.code !== 'ENOENT') {
      console.warn(`[miya] ${label} 无法读取或解析，已回退默认值：`, err?.message);
    }
    return fallback;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    console.warn(`[miya] ${label} 无法读取或解析，已回退默认值：`, err?.message);
    // 坏内容留一份证据：光看报错猜不出文件里到底写了什么。
    await writeFile(join(dir, `${fileName}.corrupt`), text, 'utf8').catch(() => {});
    const backup = await readFile(join(dir, `${fileName}.bak`), 'utf8').catch(() => null);
    if (backup !== null) {
      try {
        const value = JSON.parse(backup);
        console.warn(`[miya] ${label} 已从备份恢复`);
        // 把主文件改回备份的内容：不然每次启动都会再报一次同样的错。
        await writeAtomic(dir, fileName, backup).catch(() => {});
        return value;
      } catch {
        // 备份也坏了：只能回默认值。
      }
    }
    return fallback;
  }
}

/** 改名可能被瞬时占用挡住的错误码：Windows 上杀软/反复读的进程
 *  常把 rename 撞成 EPERM/EBUSY/EACCES——退一步等等，大多自己就好了。 */
const RENAME_RETRY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY', 'EEXIST']);
const RENAME_RETRY_DELAYS_MS = [0, 30, 60, 120, 240];

/**
 * 原子写一个文件（先写临时文件，再 rename）。
 *
 * 临时文件名里带进程号：两个进程同时写同一个目标时，
 * 若共用一个临时文件路径，先改名的那一个会把另一个**还没写完**的
 * 临时文件发布成目标——目标于是变成半截 JSON，下次启动读不出来。
 * 带上进程号之后，每个进程的临时文件只归自己，最后一次改名覆盖前面的，
 * 目标永远是一份写完的内容。
 */
async function writeAtomic(dir, fileName, data) {
  await mkdir(dir, { recursive: true });
  const target = join(dir, fileName);
  const tmp = join(dir, `${fileName}.${process.pid}.tmp`);
  await writeFile(tmp, data);
  try {
    await renameWithRetry(tmp, target);
  } catch (err) {
    // 改名失败：临时文件留在那儿，下次启动前先清掉。
    await unlink(tmp).catch(() => {});
    throw err;
  }
  return target;
}

/**
 * 原子写一个 JSON 文件（先写临时文件，再 rename）。
 *
 * `options.backup` 为真时额外留一份 `<文件名>.bak`：
 * 主文件被写坏时读侧可以拿它恢复，而不是把设置清回默认值。
 */
export async function writeJson(dir, fileName, value, options = {}) {
  const data = JSON.stringify(value, null, 2);
  await writeAtomic(dir, fileName, data);
  if (options.backup) {
    // 备份写的是同一份内容（不是上一份）：主文件坏掉时，
    // 备份里就是最近一次成功写下的设置。
    // 备份写失败不影响主文件已经写成功。
    await writeAtomic(dir, `${fileName}.bak`, data).catch((err) => {
      console.warn(`[miya] ${fileName} 备份写入失败：`, err?.message);
    });
  }
  return value;
}

/**
 * 原子写一个二进制文件。
 *
 * 与 writeJson 同一个道理，但写的是字节（TTS 缓存的 mp3）。
 *
 * 缓存文件被读走半截的后果比设置文件更糟：
 * 设置文件读坏了会退回默认值，用户改一改就好了；
 * **半截的 mp3 会被当成有效缓存一直用下去**——
 * Miya 那句话从此永远是哑的，而且没有任何地方会报错。
 */
/** 带重试的 rename（与 writeJson 同一套：Windows 上偶发 EPERM/EBUSY）。 */
async function renameWithRetry(tmp, target) {
  let lastErr = null;
  for (const delay of RENAME_RETRY_DELAYS_MS) {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    try {
      await rename(tmp, target);
      return;
    } catch (err) {
      lastErr = err;
      if (!RENAME_RETRY_CODES.has(err?.code)) break;
    }
  }
  throw lastErr;
}

export async function writeFileAtomic(dir, fileName, data) {
  return writeAtomic(dir, fileName, data);
}
