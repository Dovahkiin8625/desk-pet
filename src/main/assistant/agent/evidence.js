import { readdir, stat } from 'node:fs/promises';

import { resolveToolPath, resolveWorkspace } from './tools/builtin.js';

/**
 * 证据核验。
 *
 * 模型说「我改好了 X」——这句话本身不算数。
 * 模型在 META 的 `evidence` 里把要核的东西列出来，宿主自己去看看：
 * 那东西在不在、有没有真的动过、条数对不对。
 *
 * **只读**：这里只 stat 与列目录，不碰文件内容。
 *
 * ## 为什么不信模型
 *
 * 「假完成」是 agent 最伤人的一种错：它说做完了，用户去一看什么都没有。
 * 漏了、记错了、压根没做——都有可能。
 * 宿主自己能看的，就自己看；对不上就当没做完，并把真实状态告诉用户。
 */

/** 时间戳的精度参差：mtime 可能比真正写入早一点点。 */
const MTIME_SLACK_MS = 2000;

/** 能核的几件事。 */
const CHECKS = new Set(['exists', 'absent', 'changed', 'count']);

/**
 * 把 META 里的 evidence 规整成一份清单。
 *
 * 模型可能写得很随意：路径带引号、check 写成中文、count 写成字符串。
 * 认不出来的直接丢掉——核不了的事就不算证据。
 *
 * @param {any} raw META 里的 evidence
 * @returns {{path: string, check: string, count: number}[]}
 */
export function readEvidence(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const items = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const path = String(entry.path || '').trim();
    const check = String(entry.check || '').trim();
    if (!path || !CHECKS.has(check)) continue;
    const count = Math.floor(Number(entry.count));
    if (check === 'count' && !(count > 0)) continue;
    items.push({ path, check, count: check === 'count' ? count : 0 });
  }
  return items;
}

/**
 * 核一遍模型给的证据。
 *
 * @param {any} raw META 里的 evidence
 * @param {object} [options]
 * @param {Function} [options.getWorkspace] 工作区（相对路径的基准）
 * @param {number} [options.since] 这一轮开始的时间（「动过」以它为准）
 * @returns {Promise<{ok: boolean, reason: string, checked: number}>} reason 是给用户看的人话
 */
export async function verifyEvidence(raw, { getWorkspace = () => '', since = 0 } = {}) {
  const items = readEvidence(raw);
  if (!items.length) return { ok: true, reason: '', checked: 0 };
  const root = resolveWorkspace(getWorkspace);
  const sinceMs = Number(since) > 0 ? Number(since) : Date.now();
  const problems = [];
  for (const item of items) {
    const problem = await checkOne(item, resolveToolPath(root, item.path), sinceMs);
    if (problem) problems.push(problem);
  }
  if (!problems.length) return { ok: true, reason: '', checked: items.length };
  return { ok: false, reason: problems.join('；'), checked: items.length };
}

/**
 * 核一条。核不过就返回一句人话，核得过就返回空串。
 */
async function checkOne(item, full, sinceMs) {
  if (item.check === 'count') {
    let entries = [];
    try {
      entries = await readdir(full);
    } catch {
      return `${item.path} 那个目录打不开`;
    }
    if (entries.length < item.count) {
      return `${item.path} 里只有 ${entries.length} 项，说好 ${item.count} 项`;
    }
    return '';
  }

  let info = null;
  try {
    info = await stat(full);
  } catch {
    info = null;
  }
  if (item.check === 'exists') return info ? '' : `找不到 ${item.path}`;
  if (item.check === 'absent') return info ? `${item.path} 还在那儿` : '';
  if (!info) return `找不到 ${item.path}`;
  if (info.mtimeMs < sinceMs - MTIME_SLACK_MS) return `${item.path} 这次没有被改动过`;
  return '';
}
