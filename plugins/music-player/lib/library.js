// plugins/music-player/lib/library.js
import { readdir } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';

/** 认得的音频格式（给文件对话框用：不带点）。 */
export const AUDIO_EXTENSIONS = [
  'mp3', 'm4a', 'aac', 'flac', 'wav', 'ogg', 'oga', 'opus',
  'wma', 'ape', 'aif', 'aiff', 'alac',
];

/** 认得的音频格式。 */
const AUDIO_EXT = new Set(AUDIO_EXTENSIONS.map((ext) => `.${ext}`));

/** 扫到这么深就停。 */
const MAX_DEPTH = 4;

/** 最多收这么多首——再多界面也用不完。 */
const MAX_TRACKS = 5000;

/**
 * 一首歌的样子。
 *
 * 歌名与歌手从**文件名**里认：「歌手 - 歌名.mp3」。
 * 认不出就整个文件名当歌名——总比空着强。
 */
export function makeTrack(file) {
  const base = basename(file, extname(file));
  // 开头的曲号（"01 - "、"03."）不是歌名的一部分。
  const cleaned = base.replace(/^\s*\d{1,3}\s*[-_.]\s*/, '');
  const dash = cleaned.indexOf(' - ');
  const artist = dash > 0 ? cleaned.slice(0, dash).trim() : '';
  const title = dash > 0 ? cleaned.slice(dash + 3).trim() : cleaned;
  return {
    id: file,
    file,
    base,
    title: title || cleaned || base,
    artist,
  };
}

/**
 * 扫一个文件夹，把音频文件收成一份歌单用的清单。
 *
 * @param {string} folder 音乐文件夹
 * @returns {Promise<{tracks: object[], truncated: boolean}>}
 */
export async function scanLibrary(folder) {
  const root = String(folder || '').trim();
  if (!root) return { tracks: [], truncated: false };
  const tracks = [];
  let truncated = false;

  async function walk(dir, depth) {
    if (depth > MAX_DEPTH) return;
    let entries = [];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      // 读不了的目录跳过（权限、失效的链接）。
      return;
    }
    for (const entry of entries) {
      if (tracks.length >= MAX_TRACKS) {
        truncated = true;
        return;
      }
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!AUDIO_EXT.has(extname(entry.name).toLowerCase())) continue;
      tracks.push(makeTrack(full));
    }
  }

  await walk(root, 0);
  tracks.sort((a, b) => a.file.localeCompare(b.file, 'zh-CN'));
  return { tracks, truncated };
}

/**
 * 这首歌的歌词文件在哪：同目录下的 `.lrc`。
 *
 * 两种常见摆法都认：与歌曲同名的（「周杰伦 - 稻香.lrc」），
 * 以及只用歌名的（「稻香.lrc」）。按顺序试。
 */
export function lyricPathsFor(track) {
  const dir = dirname(track.file);
  const out = [join(dir, `${track.base}.lrc`)];
  if (track.title && track.title !== track.base) out.push(join(dir, `${track.title}.lrc`));
  return out;
}

/**
 * 比较用的归一化：去掉撇号、空格与常见分隔符。
 *
 * **为什么**：歌名与歌手是照着文件名认的，用户嘴里说的是另一套写法——
 * 文件名里是「Girl's Day」，用户说的是「girlsday」。
 * 逐字比的话对不上，模型只能一遍遍换关键词去搜，几步就耗光了。
 *
 * 去掉的是**写法上的差别**，不是内容：撇号、连字符、点、下划线、
 * 空格与引号。歌名与歌手本来就不靠这些符号区分。
 */
export function normalizeMatch(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\s'’‘`"“”\-_.·・、,，!！?？:：;；()（）[\]]/g, '');
}

/**
 * 在一串歌里找歌。
 *
 * `song` 按**歌名**过滤，`artist` 按**歌手**过滤；两个都给就都要对上。
 *
 * 比的是**归一化之后**的串（见 normalizeMatch）：写法不同也算对得上。
 *
 * @param {object[]} tracks 要找的那一串歌
 * @param {{song?: string, artist?: string}} filter
 * @returns {object[]} 对得上的那些歌
 */
export function searchTracks(tracks, filter) {
  const song = normalizeMatch(filter?.song);
  const artist = normalizeMatch(filter?.artist);
  const list = Array.isArray(tracks) ? tracks : [];
  return list.filter((track) => {
    if (song && !normalizeMatch(track.title).includes(song)) return false;
    if (artist && !normalizeMatch(track.artist).includes(artist)) return false;
    return true;
  });
}
