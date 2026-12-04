// 背包素材生成脚本的共用部分。
//
// 素材的规矩（见 CLAUDE.md）：原始产物进 `.assets/`，压好的进 `assets/`。
// `.assets/` 只留本机，不进版本库；`assets/` 里的是运行时真正读的那份。
import { spawnSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/** 仓库根目录。 */
export const ROOT = join(HERE, '..', '..', '..');

/** 压好的素材：运行时读这一份。 */
export const OUT = join(ROOT, 'assets', 'backpack');

/** 原始产物：只留本机。 */
export const RAW = join(ROOT, '.assets', 'backpack');

/** ComfyUI 的地址。 */
export const HOST = process.env.COMFY_HOST || '127.0.0.1';
export const PORT = Number(process.env.COMFY_PORT || 8188);
/** z-image 那条链路要带端口的地址。 */
export const ADDR = `${HOST}:${PORT}`;

/** 目录建好。 */
export async function ensureDir(dir) {
  await mkdir(dir, { recursive: true });
  return dir;
}

/** 由 id 推一个稳定的种子：同一个 id 每次跑出来的图是一样的。 */
export function seedFor(id, salt = 0) {
  let h = 2166136261;
  const s = `${id}#${salt}`;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000000007;
}

/** 跑一条 ffmpeg 命令。 */
export function ffmpeg(args) {
  const res = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`ffmpeg 失败：${res.stderr || res.status}`);
  }
}

/** PNG 转成压缩过的 JPEG：缩到指定边长（长的那条边）。 */
export async function toJpeg(src, dest, longEdge = 1600, quality = 4) {
  await ffmpeg([
    '-i', src,
    '-vf', `scale='if(gt(iw,ih),${longEdge},-2)':'if(gt(iw,ih),-2,${longEdge})'`,
    '-q:v', String(quality),
    dest,
  ]);
}

/** 音频压成小码率的 mp3。 */
export async function toMp3(src, dest, bitrate = '96k') {
  await ffmpeg(['-i', src, '-c:a', 'libmp3lame', '-b:a', bitrate, dest]);
}

/** 命令行参数：--id r01 --force */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = { ids: [], force: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--force') out.force = true;
    else if (argv[i] === '--id') out.ids.push(argv[i + 1]);
  }
  return out;
}
