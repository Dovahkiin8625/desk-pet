import { readFile, writeFile, appendFile, readdir, mkdir, stat, rm, rename } from 'node:fs/promises';
import { spawn as nodeSpawn } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';

import { DEFAULT_AGENT, TOOL_RISK } from '../../../../shared/assistant.js';
import { decodeCommandOutput } from '../../decode.js';
import { writeScratch } from '../../scratch.js';
import { permissionModeForPolicy } from '../harness.js';

/**
 * agent 的内置工具集。
 *
 * 六个工具：读文件、列目录、搜文件、写文件、执行命令、启动程序。
 *
 * **这一层不 import electron**：程序索引、子进程都靠注入。
 * 这么做的理由很实在——它们是本项目里**最危险**的一批能力，
 * 能在普通 node 里测，才谈得上「测试盯着它」。
 *
 * ## 路径：不设目录边界
 *
 * **一律不设边界**：用户要 agent 能碰到工作区之外的目录（素材在别的盘符上）。
 * 代价是：一次提示词注入就能把本机的文件读出来。
 * 收紧的口子是**审批策略**（设置里的 `approval.policy`），
 * 在那之前只读操作完全放行。
 * 工作区仍然有用：它是相对路径的基准，也是 `shell.exec` 的默认目录。
 *
 * ## 工具出错一律抛错
 *
 * 工具失败时**抛**，不返回空字符串：agent 循环会把错误喂回模型，
 * 模型可以换个参数再试一次。返回空字符串的话，模型会以为「文件是空的」。
 */

/** 给模型看的结果正文，最多多少字。 */
const MAX_RESULT_TEXT = 4000;

/**
 * 命令输出最多抓多少字节。
 *
 * **抓得比给得多**：抓满了才谈得上「给模型看哪一段」。
 * 抓少了的话，被丢掉的那部分连落盘的机会都没有——
 * 模型想回头看也看不到了。
 */
const MAX_OUTPUT = 256 * 1024;

/** 一次列目录最多回报多少项。 */
const MAX_LIST_ENTRIES = 200;

/** 一次搜索最多回报多少条命中。 */
const MAX_SEARCH_HITS = 50;

/** 一次搜索最多翻多少个文件。 */
const MAX_SEARCH_FILES = 5000;

/** 读文件时最多读多少行（整份读进内存会被大文件撑爆）。 */
const MAX_READ_LINES = 500;

/**
 * 读文件时最多读多少**字节**。
 *
 * 行数上限管不住内存：模型传个 `start`/`end` 也救不了——
 * 整份文件已经进内存了。一个 2GB 的视频文件（当文本读）就能把主进程撑爆。
 * 所以先按字节拦一道，超了直接报错，让模型换条路（先 fs.search 定位）。
 */
const MAX_READ_BYTES = 2 * 1024 * 1024;

/** 搜索时跳过这些目录：它们太大，而且 agent 一般不该去动依赖与版本库。 */
const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', 'dist', 'out', '.next']);

/** 超过这个大小（字节）的文件不搜：多半是二进制或压缩包。 */
const MAX_SEARCH_FILE_BYTES = 1024 * 1024;

/**
 * 读写文件这类动作的上限（毫秒）。
 *
 * 它们要么立刻回来，要么就是卡住了——卡住的那种一秒都不该多等。
 */
const FS_TIMEOUT_MS = 30000;

/**
 * 把一段文字截到上限，截了就说清楚截了。
 *
 * **留头也留尾**：末尾往往正是要紧的地方（结论、报错都在那儿）。
 * 截断必须**留痕**：模型看到半句话会以为文件就这么多。
 */
function truncate(text, max) {
  const s = String(text ?? '');
  if (s.length <= max) return s;
  // 给标记留出位置（标记本身也要算进上限）。
  const room = Math.max(0, max - 24);
  const head = Math.ceil(room * 0.6);
  const tail = room - head;
  const omitted = s.length - head - tail;
  const marker = `\n…（中间省略了 ${omitted} 字）…\n`;
  return `${s.slice(0, head)}${marker}${tail > 0 ? s.slice(s.length - tail) : ''}`;
}

/**
 * 太长的输出：留一份预览，全文落盘。
 *
 * **为什么要落盘**：只截一段给模型，它就少了中间那部分——
 * 而那部分往往正是要的（榜单的中间几行、报错的前因）。
 * 落盘之后模型能自己回去读（用 fs.read 带 start/end），
 * 想看哪一段看哪一段，不必重新跑一遍命令。
 *
 * 落盘失败不算失败：预览照样给。
 *
 * @param {string} text 完整正文
 * @returns {Promise<{text: string, path: string}>}
 */
async function spillLongOutput(text) {
  const body = String(text ?? '');
  if (body.length <= MAX_RESULT_TEXT) return { text: body, path: '' };
  try {
    const path = await writeScratch('shell-output.txt', body);
    return {
      text:
        `${truncate(body, MAX_RESULT_TEXT)}\n` +
        `（完整输出在 ${path}，要中间哪一段就用 fs.read 带 start/end 读它）`,
      path,
    };
  } catch {
    return { text: truncate(body, MAX_RESULT_TEXT), path: '' };
  }
}

/**
 * 把一个路径解析成绝对路径。
 *
 * 相对路径按工作区解析；绝对路径原样解析（别的盘符也算）。
 *
 * 相对路径里带 `..` 不拦：它只是回到工作区的上级目录，
 * 绝对路径本来就随便给，这一点上没有区别。
 */
export function resolveToolPath(base, target) {
  const root = resolve(base);
  const t = String(target);
  return isAbsolute(t) ? resolve(t) : resolve(root, t);
}

/**
 * 走一个目录树，把文件交给 visit。
 *
 * 搜文件用：node_modules 与 .git 里几十万文件，
 * 全翻一遍能把一次搜索拖到几十秒。
 *
 * **链接一律跳过**：链接可能绕回上级目录，跟着走就会陷入死循环；
 * 顺着链接读文件用 `fs.read` 指定完整路径就行，不需要靠遍历。
 */
async function walkFiles(root, visit) {
  const stack = [root];
  let count = 0;
  while (stack.length) {
    const dir = stack.pop();
    let entries = [];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue; // 读不到就跳过（没权限、被删了）
    }
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      if (entry.isSymbolicLink()) continue; // 链接：可能通向外面，不碰
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
        continue;
      }
      count += 1;
      if (count > MAX_SEARCH_FILES) return;
      await visit(full);
    }
  }
}

/**
 * 杀掉一个子进程**连它的孙进程**。
 *
 * ## 为什么要杀整棵树
 *
 * `child.kill()` 只杀最外面那一层：
 * - Windows 上最外面是 `cmd.exe`，它起的 `ping.exe`、`node.exe` 什么的还活着；
 * - 那些孙进程还占着 stdout/stderr 的管道，`close` 事件就永远不来——
 *   于是「超时了但 Promise 不结算」，整个 agent 循环卡在那儿转圈。
 *
 * 所以：
 * - Windows 用 `taskkill /T /F`（/T = 连子进程一起杀）；
 * - 别的平台杀整个进程组（起进程时 `detached: true`，于是它自成一组）。
 *
 * @returns {'taskkill'|'group'|'kill'|'none'} 用了哪种方式
 */
export function killProcessTree(child, { spawn = nodeSpawn, platform = process.platform, kill = process.kill } = {}) {
  const pid = child?.pid;
  if (!pid) {
    try {
      child?.kill?.();
    } catch {
      /* 已经死了就算了 */
    }
    return 'none';
  }
  if (platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      return 'taskkill';
    } catch {
      /* taskkill 起不来就落回 child.kill() */
    }
  }
  try {
    kill(-pid, 'SIGKILL');
    return 'group';
  } catch {
    /* 没有这个进程组就落回 child.kill() */
  }
  try {
    child.kill?.('SIGKILL');
    return 'kill';
  } catch {
    return 'none';
  }
}

/**
 * 在 shell 里跑一条命令。
 *
 * 超时会**杀掉整棵进程树**并当成一次工具失败——超时的命令可能正在改文件，
 * 让它继续跑比杀掉更危险。
 *
 * **超时就立刻结算**：不等 `close`。`close` 要等所有管道关闭，
 * 而孙进程还活着时管道就不会关——等它等于把 agent 循环卡死。
 */
function runShell(command, cwd, timeoutMs, spawn, signal) {
  return new Promise((resolvePromise, reject) => {
    let child;
    try {
      // shell: true —— Windows 上走 cmd.exe，别的平台走 /bin/sh。
      // detached 只在别的平台开：Windows 上它会另开一个控制台窗口，
      // 而 Windows 那边靠 taskkill /T 杀树，用不着进程组。
      child = spawn(command, {
        cwd,
        shell: true,
        windowsHide: true,
        detached: process.platform !== 'win32',
      });
    } catch (err) {
      reject(new Error(`命令起不来：${err?.message || err}`));
      return;
    }
    // **按字节攒，最后一起解**：Windows 上命令输出常是 GBK，
    // 一块一块按 UTF-8 解会把字拆坏；攒齐再解才拿得到能读的文本。
    const outParts = [];
    const errParts = [];
    let outBytes = 0;
    let errBytes = 0;
    let settled = false;
    let timer = null;
    let onAbort = null;
    const finish = (fn) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      timer = null;
      // 摘掉 abort 监听：不然调用多了监听器会越堆越多。
      if (onAbort && signal?.removeEventListener) signal.removeEventListener('abort', onAbort);
      onAbort = null;
      fn();
    };
    child.stdout?.on('data', (chunk) => {
      if (outBytes >= MAX_OUTPUT) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      outParts.push(buf);
      outBytes += buf.length;
    });
    child.stderr?.on('data', (chunk) => {
      if (errBytes >= MAX_OUTPUT) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      errParts.push(buf);
      errBytes += buf.length;
    });
    child.on('error', (err) => finish(() => reject(new Error(`命令执行失败：${err?.message || err}`))));
    child.on('close', (code) =>
      finish(() =>
        resolvePromise({
          code: code ?? 0,
          stdout: decodeCommandOutput(Buffer.concat(outParts)),
          stderr: decodeCommandOutput(Buffer.concat(errParts)),
        })
      )
    );

    timer =
      timeoutMs > 0
        ? setTimeout(() => {
            killProcessTree(child, { spawn });
            finish(() =>
              reject(new Error(`命令超时了（${timeoutMs} 毫秒），已经把它杀掉：${command}`))
            );
          }, timeoutMs)
        : null;

    // 任务被取消时也要把子进程带走：留着它继续跑等于没人管它。
    if (signal?.addEventListener) {
      onAbort = () => {
        killProcessTree(child, { spawn });
        finish(() => reject(new Error(`命令被取消了：${command}`)));
      };
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

/**
 * 文件名通配匹配（`*` 任意字符，`?` 单个字符，不分大小写）。
 *
 * **带路径分隔符的按整条路径比**：那样才能写「src/*.js」这种；
 * 不带分隔符就只比文件名（「*.mp4」）。
 */
function matchPattern(file, pattern) {
  const p = String(pattern || '');
  const byPath = /[\\/]/.test(p);
  const target = byPath
    ? file.replace(/\\/g, '/')
    : file.split(/[\\/]/).pop() || '';
  const body = p.replace(/[\\/]/g, '/');
  const source = body
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  try {
    return new RegExp(`^${source}$`, 'i').test(target);
  } catch {
    return false;
  }
}

/** 一个时间戳写成「2026-11-21 15:42」。 */
function whenText(ms) {
  const d = new Date(Number(ms) || 0);
  const time = d.getTime();
  if (!Number.isFinite(time) || time <= 0) return '时间未知';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 工作区目录：没配就用用户主目录（总得有个起点）。
 *
 * 相对路径都相对它——工具与证据核验用的是同一个基准。
 */
export function resolveWorkspace(getWorkspace) {
  const configured = String(getWorkspace?.() || '').trim();
  return configured ? resolve(configured) : homedir();
}

/**
 * 造出内置工具集。
 *
 * 所有会碰到「外面」的东西都靠注入：
 * - `getWorkspace()`：工作区目录（空 = 用户主目录）；
 * - `getTimeoutMs()`：单个工具调用的超时；
 * - `getAppIndex()`：本机程序索引（用来启动程序）；
 * - `spawn`：起子进程（测试注入假的）；
 * - `harness`：外部助手运行器（`harness.run` 工具用，没接上就不给这个工具）；
 * - `getPolicy()`：审批档位（决定外部助手的权限模式）；
 * - `getPetState()`：Miya 自己知道的事（待办、提醒、番茄钟）。
 *
 * @returns {Array<object>} 工具描述符数组
 */
export function createBuiltinTools({
  getWorkspace = () => '',
  getTimeoutMs = () => DEFAULT_AGENT.timeoutMs,
  getAppIndex = () => null,
  spawn = nodeSpawn,
  harness = null,
  getPolicy = () => DEFAULT_AGENT.approval.policy,
  getPetState = () => null,
} = {}) {
  /** 工作区目录：没配就用用户主目录（总得有个起点）。 */
  function workspaceDir() {
    return resolveWorkspace(getWorkspace);
  }

  return [
    {
      name: 'fs.read',
      label: '读文件',
      description: '读一个文本文件。可以带 start/end 指定行范围（行号从 1 开始，含首含尾）。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '文件路径（相对工作区或绝对路径）' },
          start: { type: 'number', description: '起始行号，从 1 开始' },
          end: { type: 'number', description: '结束行号，含' },
        },
        required: ['path'],
      },
      risk: TOOL_RISK.READ,
      timeoutMs: FS_TIMEOUT_MS,
      async run(args) {
        const path = String(args?.path || '').trim();
        if (!path) throw new Error('要读哪个文件？给个 path');
        const full = resolveToolPath(workspaceDir(), path);
        // 先看大小再读：整份读进内存，一个大文件就能把主进程撑爆。
        let size = 0;
        try {
          size = (await stat(full)).size;
        } catch (err) {
          throw new Error(`读不了 ${full}：${err?.message || err}`);
        }
        if (size > MAX_READ_BYTES) {
          throw new Error(
            `文件太大（${size} 字节，超过 ${MAX_READ_BYTES} 字节），读不了；` +
              '先用 fs.search 找到要的那几行，再读小一点的文件'
          );
        }
        let raw = '';
        try {
          raw = await readFile(full, 'utf8');
        } catch (err) {
          throw new Error(`读不了 ${full}：${err?.message || err}`);
        }
        const lines = raw.split(/\r?\n/);
        const start = Number.isFinite(args?.start) ? Math.max(1, Math.floor(args.start)) : 1;
        const end = Number.isFinite(args?.end)
          ? Math.max(start, Math.floor(args.end))
          : Math.min(lines.length, start + MAX_READ_LINES - 1);
        const slice = lines.slice(start - 1, end);
        // **把总数告诉模型**：不然它以为文件就这么长。
        // （`data.totalLines` 只给界面看，模型看不见。）
        const lastLine = start + slice.length - 1;
        const note =
          lastLine < lines.length
            ? `\n\n（共 ${lines.length} 行，本次读的是第 ${start}-${lastLine} 行；剩下的用 start/end 再读）`
            : '';
        return {
          text: truncate(slice.join('\n'), MAX_RESULT_TEXT) + note,
          data: {
            path: full,
            start,
            end: lastLine,
            totalLines: lines.length,
          },
        };
      },
    },

    {
      name: 'fs.list',
      label: '列目录',
      description: '列出一个目录里的内容（文件与子目录）。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '目录路径，默认是工作区；可以给绝对路径' },
        },
        required: [],
      },
      risk: TOOL_RISK.READ,
      timeoutMs: FS_TIMEOUT_MS,
      async run(args) {
        const path = String(args?.path || '').trim() || '.';
        const full = resolveToolPath(workspaceDir(), path);
        let entries = [];
        try {
          entries = await readdir(full, { withFileTypes: true });
        } catch (err) {
          throw new Error(`列不了 ${full}：${err?.message || err}`);
        }
        const list = entries
          .slice(0, MAX_LIST_ENTRIES)
          .map((entry) => ({
            name: entry.name,
            type: entry.isDirectory() ? 'dir' : 'file',
          }));
        const text = list.map((e) => `${e.type === 'dir' ? '[目录]' : '[文件]'} ${e.name}`).join('\n');
        return {
          text: truncate(text || '（空目录）', MAX_RESULT_TEXT),
          data: { path: full, entries: list, total: entries.length },
        };
      },
    },

    {
      name: 'fs.search',
      label: '搜文件内容',
      description: '在一个目录里递归搜索包含某段文字的文件，返回命中的文件与行号。',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string', description: '要搜的那段文字（按字面匹配，不认正则）' },
          path: { type: 'string', description: '从哪个目录开始搜，默认是工作区；可以给绝对路径' },
        },
        required: ['pattern'],
      },
      risk: TOOL_RISK.READ,
      timeoutMs: FS_TIMEOUT_MS,
      async run(args) {
        const pattern = String(args?.pattern || '').trim();
        if (!pattern) throw new Error('要搜什么？给个 pattern');
        const root = resolveToolPath(
          workspaceDir(),
          String(args?.path || '').trim() || '.'
        );
        const hits = [];
        await walkFiles(root, async (file) => {
          if (hits.length >= MAX_SEARCH_HITS) return;
          // **按字节算大小**：按字数算的话，中文文件永远小于阈值，
          // 阈值就成了摆设。先 stat 再决定要不要读。
          let size = 0;
          try {
            size = (await stat(file)).size;
          } catch {
            return;
          }
          if (size > MAX_SEARCH_FILE_BYTES) return;
          let raw = '';
          try {
            raw = await readFile(file, 'utf8');
          } catch {
            return;
          }
          const lines = raw.split(/\r?\n/);
          for (let i = 0; i < lines.length; i += 1) {
            if (!lines[i].includes(pattern)) continue;
            hits.push({ file, line: i + 1, text: lines[i].slice(0, 300) });
            if (hits.length >= MAX_SEARCH_HITS) return;
          }
        });
        const text = hits.length
          ? hits.map((h) => `${h.file}:${h.line} ${h.text}`).join('\n')
          : `没有找到包含「${pattern}」的文件`;
        return { text: truncate(text, MAX_RESULT_TEXT), data: { pattern, hits } };
      },
    },

    {
      name: 'fs.find',
      label: '找文件',
      description:
        '按文件名找文件（支持 * 与 ? 通配，例如「*.mp4」「报告?.docx」）。' +
        '按修改时间从新到旧排——找「上个月那个视频」用它。',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string', description: '文件名通配（* 任意字符，? 单个字符）' },
          path: { type: 'string', description: '从哪个目录开始找，默认是工作区；可以给绝对路径' },
          limit: { type: 'number', description: '最多回报多少个，默认 30' },
        },
        required: ['pattern'],
      },
      risk: TOOL_RISK.READ,
      timeoutMs: FS_TIMEOUT_MS,
      async run(args) {
        const pattern = String(args?.pattern || '').trim();
        if (!pattern) throw new Error('要找什么？给个 pattern');
        const root = resolveToolPath(
          workspaceDir(),
          String(args?.path || '').trim() || '.'
        );
        const limit = Math.max(1, Math.min(100, Number(args?.limit) || 30));
        const matches = [];
        await walkFiles(root, async (file) => {
          if (matches.length >= limit * 4) return;
          if (!matchPattern(file, pattern)) return;
          let info = null;
          try {
            info = await stat(file);
          } catch {
            return;
          }
          matches.push({ file, mtime: Number(info.mtimeMs) || 0, size: Number(info.size) || 0 });
        });
        // **按修改时间从新到旧**：找东西的人要的是「最近的那个」。
        matches.sort((a, b) => b.mtime - a.mtime);
        const shown = matches.slice(0, limit);
        const text = shown.length
          ? shown.map((m) => `${m.file}（${whenText(m.mtime)}，${m.size} 字节）`).join('\n')
          : `没有找到匹配「${pattern}」的文件`;
        return {
          text: truncate(text, MAX_RESULT_TEXT),
          data: { pattern, matches: shown, total: matches.length },
        };
      },
    },

    {
      name: 'fs.delete',
      label: '删文件',
      description: '删掉一个文件。**删了就找不回来了**——用户会先看见路径再点头。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '要删的文件路径' },
        },
        required: ['path'],
      },
      risk: TOOL_RISK.WRITE,
      timeoutMs: FS_TIMEOUT_MS,
      async run(args) {
        const path = String(args?.path || '').trim();
        if (!path) throw new Error('要删哪个文件？给个 path');
        const full = resolveToolPath(workspaceDir(), path);
        let info = null;
        try {
          info = await stat(full);
        } catch (err) {
          throw new Error(`删不了 ${full}：${err?.message || err}`);
        }
        // **只删文件**：删目录要递归，风险太大，不在这个工具的范围里。
        if (info.isDirectory()) {
          throw new Error(`${full} 是个目录，删目录不在这个工具的范围里`);
        }
        try {
          await rm(full);
        } catch (err) {
          throw new Error(`删不了 ${full}：${err?.message || err}`);
        }
        return { text: `已删除 ${full}`, data: { path: full, bytes: Number(info.size) || 0 } };
      },
    },

    {
      name: 'fs.move',
      label: '移动文件',
      description: '移动或重命名一个文件（目标目录没有会自动建）。',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string', description: '现在在哪' },
          to: { type: 'string', description: '要挪到哪' },
        },
        required: ['from', 'to'],
      },
      risk: TOOL_RISK.WRITE,
      timeoutMs: FS_TIMEOUT_MS,
      async run(args) {
        const from = String(args?.from || '').trim();
        const to = String(args?.to || '').trim();
        if (!from || !to) throw new Error('要移动哪个文件、移到哪？给 from 与 to');
        const src = resolveToolPath(workspaceDir(), from);
        const dst = resolveToolPath(workspaceDir(), to);
        try {
          await mkdir(dirname(dst), { recursive: true });
          await rename(src, dst);
        } catch (err) {
          throw new Error(`移不了 ${src} → ${dst}：${err?.message || err}`);
        }
        return { text: `已把 ${src} 移到 ${dst}`, data: { from: src, to: dst } };
      },
    },

    {
      name: 'pet.state',
      label: '看 Miya 的状态',
      description:
        '看 Miya 自己知道的事：待办、提醒、番茄钟。' +
        '用户问「我还有什么要做」「那个提醒呢」「番茄钟还在跑吗」时用它。',
      parameters: { type: 'object', properties: {} },
      risk: TOOL_RISK.READ,
      async run() {
        const state = getPetState?.() || null;
        if (!state) throw new Error('现在看不到 Miya 的状态');
        const lines = [];
        const todos = Array.isArray(state.todos) ? state.todos : [];
        lines.push(
          todos.length
            ? `待办（${todos.length} 条）：\n${todos.map((t) => `- ${t.label}${t.done ? '（已完成）' : ''}`).join('\n')}`
            : '待办：没有'
        );
        const reminders = Array.isArray(state.reminders) ? state.reminders : [];
        lines.push(
          reminders.length
            ? `提醒（${reminders.length} 条）：\n${reminders.map((r) => `- ${r.label}（${r.atText || ''}）`).join('\n')}`
            : '提醒：没有'
        );
        const pomo = state.pomodoro || null;
        lines.push(
          pomo && pomo.phase && pomo.phase !== 'idle'
            ? `番茄钟：${pomo.phase === 'focus' ? '专注中' : pomo.phase === 'break' ? '休息中' : '已暂停'}，还剩 ${Math.max(0, Math.round((Number(pomo.remainingMs) || 0) / 1000))} 秒`
            : '番茄钟：没在走'
        );
        return {
          text: lines.join('\n'),
          data: { todos, reminders, pomodoro: pomo },
        };
      },
    },

    {
      name: 'fs.write',
      label: '写文件',
      description:
        '写一个文本文件（同名文件会被覆盖，不存在就新建）。' +
        '内容很长一次写不下时：先写第一段，再用 append 追加剩下的。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '文件路径' },
          content: { type: 'string', description: '要写进去的内容' },
          append: {
            type: 'boolean',
            description: 'true = 追加到文件末尾（长内容分几次写时用）',
          },
        },
        required: ['path', 'content'],
      },
      risk: TOOL_RISK.WRITE,
      timeoutMs: FS_TIMEOUT_MS,
      // **写工具要走用户审批**：用户看得见路径、自己点头。
      // 只读工具是自动放行的，所以要收紧就靠审批策略（见文件头）。
      async run(args) {
        const path = String(args?.path || '').trim();
        if (!path) throw new Error('要写哪个文件？给个 path');
        const full = resolveToolPath(workspaceDir(), path);
        const content = String(args?.content ?? '');
        const append = args?.append === true;
        try {
          await mkdir(dirname(full), { recursive: true });
          if (append) await appendFile(full, content, 'utf8');
          else await writeFile(full, content, 'utf8');
        } catch (err) {
          throw new Error(`写不了 ${full}：${err?.message || err}`);
        }
        return {
          text: append
            ? `已追加 ${content.length} 字到 ${full}`
            : `已写入 ${full}（${content.length} 字）`,
          data: { path: full, bytes: content.length, append },
        };
      },
    },

    {
      name: 'shell.exec',
      label: '执行命令',
      description: '在 shell 里执行一条命令（默认在工作区目录下），返回输出与退出码。',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: '要执行的命令' },
          cwd: { type: 'string', description: '工作目录，默认是工作区' },
        },
        required: ['command'],
      },
      risk: TOOL_RISK.EXEC,
      // **它自己管超时**：超时会杀掉整棵进程树（见 runShell）。
      timeoutMs: 0,
      async run(args, ctx) {
        const command = String(args?.command || '').trim();
        if (!command) throw new Error('要执行什么命令？给个 command');
        const cwdArg = String(args?.cwd || '').trim();
        const cwd = cwdArg
          ? isAbsolute(cwdArg)
            ? resolve(cwdArg)
            : resolve(workspaceDir(), cwdArg)
          : workspaceDir();
        const timeoutMs = Math.max(0, Number(getTimeoutMs()) || 0);
        const result = await runShell(command, cwd, timeoutMs, spawn, ctx?.signal);
        const parts = [`退出码 ${result.code}`];
        if (result.stdout.trim()) parts.push(`输出：\n${result.stdout.trim()}`);
        if (result.stderr.trim()) parts.push(`错误输出：\n${result.stderr.trim()}`);
        const body = parts.join('\n');
        // **长了就落盘**：只给模型看头尾，完整的那份留在文件里，
        // 它想看中间哪一段，自己去读。
        const spill = await spillLongOutput(body);
        return {
          text: spill.text,
          data: {
            command,
            cwd,
            code: result.code,
            stdout: result.stdout.slice(0, 2000),
            stderr: result.stderr.slice(0, 2000),
            outputPath: spill.path,
          },
        };
      },
    },

    {
      name: 'app.launch',
      label: '启动程序',
      description: '按名字启动本机已安装的程序（会真的把程序打开）。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '程序名，可以是名字的一部分' },
        },
        required: ['name'],
      },
      risk: TOOL_RISK.EXEC,
      async run(args) {
        const name = String(args?.name || '').trim();
        if (!name) throw new Error('要启动哪个程序？给个 name');
        const index = getAppIndex?.() || null;
        if (!index) throw new Error('程序索引还没准备好');
        const apps = await index.list();
        const list = Array.isArray(apps) ? apps : [];
        const wanted = name.toLowerCase();
        // 先找全名相等的，再找名字里包含的——
        // 否则搜「记事」可能先撞上「记事本 2」，而用户要的是「记事本」。
        const match =
          list.find((a) => String(a?.name || '').toLowerCase() === wanted) ||
          list.find((a) => String(a?.name || '').toLowerCase().includes(wanted));
        if (!match) throw new Error(`没找到叫「${name}」的程序`);
        const result = await index.launch(match.id);
        if (!result?.ok) throw new Error(result?.message || `打不开 ${match.name}`);
        return {
          text: result.message || `已打开 ${match.name}`,
          data: { id: match.id, name: match.name, target: match.target },
        };
      },
    },

    {
      name: 'harness.run',
      label: '外部助手',
      description:
        '把一件活儿交给外部助手（claude code）去做。' +
        '它会自己在你的机器上动手，可能跑很久：工具**等到它跑完才返回**——' +
        '它没做完之前不会有结果，别凭空编一个出来。',
      parameters: {
        type: 'object',
        properties: {
          agent: { type: 'string', description: '外部助手的名字（现在只有 claude）' },
          prompt: { type: 'string', description: '要交给它的活儿，写清楚要什么' },
          cwd: { type: 'string', description: '工作目录，默认是工作区' },
          timeout: { type: 'number', description: '最多跑多久（毫秒），默认用设置里的上限' },
        },
        required: ['prompt'],
      },
      // **执行级**：它在用户机器上起一个会自己动手的进程，
      // 与 `shell.exec` 同档——审批不能把它当成只读放过去。
      risk: TOOL_RISK.EXEC,
      // **它自己管超时**：外部助手可能跑很久，超时要连进程树一起杀。
      timeoutMs: 0,
      async run(args, ctx) {
        if (!harness || typeof harness.run !== 'function') {
          throw new Error('外部助手还没接上');
        }
        const agent = String(args?.agent || 'claude').trim();
        const prompt = String(args?.prompt || '').trim();
        if (!prompt) throw new Error('要交给它什么活儿？给个 prompt');
        const cwdArg = String(args?.cwd || '').trim();
        const cwd = cwdArg
          ? isAbsolute(cwdArg)
            ? resolve(cwdArg)
            : resolve(workspaceDir(), cwdArg)
          : workspaceDir();
        // 超时：模型给的优先，没给就用设置里的那个上限。
        const timeoutMs = Math.max(0, Number(args?.timeout) || Number(getTimeoutMs()) || 0);
        const started = await harness.run({
          agent,
          prompt,
          cwd,
          timeoutMs,
          taskId: String(ctx?.taskId || ''),
          // Miya 的审批档位 → CLI 的权限模式（headless 里没人能回答它的提问）。
          permissionMode: permissionModeForPolicy(getPolicy()),
          signal: ctx?.signal,
          // 过程走**异步事件**：它还在跑的时候，输出一条条进记录。
          onEvent: (event) => {
            ctx?.onEvent?.({
              tool: 'harness.run',
              label: event?.label,
              args: event?.args ?? null,
              result: event?.result,
              error: event?.error,
              data: event?.data ?? null,
            });
          },
        });
        // **等它跑完**：外部助手没结束，这件事就没做完。
        // 跑砸了（退出码非零、超时、起不来）就抛出去——
        // 错误回到模型那里，它能换个做法再来一次。
        const finished = await started.done;
        return {
          text: String(finished?.text || '').trim() || `${started?.label || '外部助手'}跑完了，没留下结论。`,
          data: { agent, cwd, timeoutMs, logPath: started?.logPath || '' },
        };
      },
    },
  ];
}
