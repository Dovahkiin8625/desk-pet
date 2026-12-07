// plugins/music-player/lib/playlists.js
/**
 * 播放列表：歌单的数据与落盘。
 *
 * 歌单存在 `userData/music-playlists.json`——不放插件目录里
 * （插件目录在安装目录下，多半没有写权限）。
 *
 * 歌单里存的是**整首歌**（路径、歌名、歌手），不是别处的下标：
 * 下标会变，歌单却不该跟着变。
 *
 * 这里的函数都是**纯的**：给一份歌单，返回一份新的。
 */
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';

/** 歌单文件的名字。 */
const PLAYLISTS_FILE = 'music-playlists.json';

/** 默认列表：永远在第一个，删不掉。 */
export const DEFAULT_PLAYLIST_ID = 'default';

/** 默认列表的名字。 */
const DEFAULT_PLAYLIST_NAME = '默认列表';

/** Miya 的唱片：背包里收集到的唱片都放这儿。 */
export const MIYA_RECORDS_ID = 'miya-records';

/** 这个歌单的名字。 */
export const MIYA_RECORDS_NAME = 'Miya的唱片';

/** 歌单文件的位置。 */
export function playlistsPath(userDataDir) {
  return join(userDataDir, PLAYLISTS_FILE);
}

/** 一个歌单 id。 */
export function makeId() {
  return `pl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** 一首歌在歌单里存的样子。 */
function normalizeTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const file = String(raw.file || '').trim();
  if (!file) return null;
  const title = String(raw.title || '').trim();
  const base = String(raw.base || '').trim() || basename(file, extname(file));
  return {
    id: file,
    file,
    base,
    title: title || base,
    artist: String(raw.artist || '').trim(),
  };
}

/**
 * 外面给的一首歌：别处递来路径与名字。
 *
 * 歌名与歌手工写（不从文件名里猜）——背包里的唱片有自己的名字。
 *
 * @param {string} file 音频文件的绝对路径
 * @param {{title?: string, artist?: string}} [meta]
 * @returns {object|null}
 */
export function makeExternalTrack(file, meta = {}) {
  const path = String(file || '').trim();
  if (!path) return null;
  const base = basename(path, extname(path));
  return {
    id: path,
    file: path,
    base,
    title: String(meta?.title || '').trim() || base,
    artist: String(meta?.artist || '').trim(),
  };
}

/**
 * 把读进来的东西收拾成一个像样的歌单表。
 *
 * 磁盘上的文件是上一次运行留下的，可能缺字段、可能类型不对——
 * 认不出来的直接丢掉（歌单是给人看的东西，宁可少一个也别画错）。
 *
 * @param {unknown} raw
 * @returns {Array<{id: string, name: string, tracks: object[]}>}
 */
export function normalizePlaylists(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.playlists) ? raw.playlists : [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const name = String(item.name || '').trim();
    if (!name) continue;
    const tracks = [];
    const seen = new Set();
    for (const raw2 of Array.isArray(item.tracks) ? item.tracks : []) {
      const track = normalizeTrack(raw2);
      if (!track || seen.has(track.file)) continue;
      seen.add(track.file);
      tracks.push(track);
    }
    out.push({
      id: String(item.id || '').trim() || makeId(),
      name,
      cover: String(item.cover || '').trim(),
      tracks,
    });
  }
  return out;
}

/**
 * 默认列表永远在第一个。
 *
 * 没有就补一个空的；名字固定（默认列表是内置的，不给改）。
 *
 * @param {Array} playlists
 * @returns {Array}
 */
export function ensureDefaultPlaylist(playlists) {
  const list = Array.isArray(playlists) ? playlists : [];
  const base = list.find((p) => p.id === DEFAULT_PLAYLIST_ID);
  const head = {
    ...(base || {}),
    id: DEFAULT_PLAYLIST_ID,
    name: DEFAULT_PLAYLIST_NAME,
    cover: String(base?.cover || ''),
    tracks: Array.isArray(base?.tracks) ? base.tracks : [],
  };
  return [head, ...list.filter((p) => p.id !== DEFAULT_PLAYLIST_ID)];
}

/**
 * 保证「Miya的唱片」这个歌单在，紧跟在默认列表后面。
 *
 * 它是**固定**的：删不掉，也改不了名字。
 * 里面放的是背包里收集到的唱片——成长模式关着时它不出现在界面上，
 * 但歌留着（关掉再打开还在）。
 *
 * @param {Array} playlists
 * @returns {Array}
 */
export function ensureMiyaPlaylist(playlists) {
  const list = Array.isArray(playlists) ? playlists : [];
  const base = list.find((p) => p.id === MIYA_RECORDS_ID);
  const head = {
    ...(base || {}),
    id: MIYA_RECORDS_ID,
    name: MIYA_RECORDS_NAME,
    cover: String(base?.cover || ''),
    tracks: Array.isArray(base?.tracks) ? base.tracks : [],
  };
  const rest = list.filter((p) => p.id !== MIYA_RECORDS_ID);
  const at = rest.findIndex((p) => p.id === DEFAULT_PLAYLIST_ID);
  const index = at >= 0 ? at + 1 : 0;
  return [...rest.slice(0, index), head, ...rest.slice(index)];
}

/** 一页默认给几首（给 agent 看的清单，不是界面）。 */
const SONG_PAGE_SIZE = 20;

/** 一页最多几首：再多也塞不进模型的上下文。 */
const SONG_PAGE_MAX = 50;

/**
 * 把歌单里的歌摊平成**一页**清单，给 agent 的列歌工具用。
 *
 * 同一首歌在几个歌单里就只出一行，`playlist` 是它所在的那些歌单名。
 *
 * **一定要分页**：曲库大到几千首时整份倒给模型，
 * 要么撑爆上下文、要么被宿主从中间砍断，模型看见半截还以为就这么多。
 * 所以这里只给一页，`remaining` 告诉调用方还剩几首、接着用 `offset` 要下一页。
 *
 * @param {Array} playlists 全部歌单
 * @param {{playlist?: string, offset?: number, limit?: number}} [query]
 *   `playlist` 按歌单名筛（认得下一部分就算，也认 id），不给就列全部；
 *   `offset` 从第几首开始（从 0 数），`limit` 一页几首。
 * @returns {{ok: true, total: number, offset: number, limit: number, rows: Array,
 *   remaining: number, playlists: Array, filtered: boolean}
 *   | {ok: false, message: string}} 歌单名对不上时是 `ok: false`
 */
export function listSongs(playlists, query) {
  const list = Array.isArray(playlists) ? playlists : [];
  const want = String(query?.playlist || '').trim();
  let picked = list;
  if (want) {
    const key = want.toLowerCase();
    picked = list.filter(
      (p) => p.id === want || String(p.name || '').toLowerCase().includes(key)
    );
    if (!picked.length) {
      const names = list.map((p) => p.name).join('、');
      return {
        ok: false,
        message: `没有叫「${want}」的歌单${names ? `，有的是：${names}` : ''}`,
      };
    }
  }

  /** 文件路径 → 这首歌（歌名、歌手、在哪几个歌单里）。 */
  const byFile = new Map();
  for (const item of picked) {
    for (const track of Array.isArray(item.tracks) ? item.tracks : []) {
      let row = byFile.get(track.file);
      if (!row) {
        row = { title: track.title, artist: track.artist || '', playlists: [] };
        byFile.set(track.file, row);
      }
      if (!row.playlists.includes(item.name)) row.playlists.push(item.name);
    }
  }

  const all = [...byFile.values()];
  const offsetAt = Math.max(0, Math.trunc(Number(query?.offset)) || 0);
  let size = Math.trunc(Number(query?.limit));
  // 没给、给成 0 或者给个读不懂的值：都按默认来（负数同理，别切出空页来）。
  if (!Number.isFinite(size) || size <= 0) size = SONG_PAGE_SIZE;
  size = Math.max(1, Math.min(SONG_PAGE_MAX, size));

  const rows = all.slice(offsetAt, offsetAt + size).map((row, i) => ({
    // 序号是**全局**的第几首：翻到第几页，序号接着往下走。
    index: offsetAt + i + 1,
    title: row.title,
    artist: row.artist,
    playlist: row.playlists.join('、'),
  }));

  return {
    ok: true,
    total: all.length,
    offset: offsetAt,
    limit: size,
    rows,
    remaining: Math.max(0, all.length - offsetAt - rows.length),
    playlists: picked.map((p) => ({ name: p.name, count: (p.tracks || []).length })),
    filtered: Boolean(want),
  };
}

/** 换个封面（空字符串 = 用第一首歌的图）。 */
export function setPlaylistCover(playlists, id, cover) {
  const want = String(cover || '').trim();
  return playlists.map((p) => (p.id === id ? { ...p, cover: want } : p));
}

/** 加一个歌单（放最后）。 */
export function addPlaylist(playlists, name) {
  const clean = String(name || '').trim();
  if (!clean) return playlists;
  return [...playlists, { id: makeId(), name: clean, tracks: [] }];
}

/** 删掉一个歌单。 */
export function removePlaylist(playlists, id) {
  return playlists.filter((p) => p.id !== id);
}

/**
 * 往歌单里加歌。
 *
 * 同一首歌只加一次（按文件路径认）。
 *
 * @param {Array} playlists
 * @param {string} id 歌单 id
 * @param {object[]} tracks 要加的歌
 * @returns {{playlists: Array, added: number}} 新的歌单表与这次加进去几首
 */
export function addTracksToPlaylist(playlists, id, tracks) {
  const list = Array.isArray(tracks) ? tracks : [];
  let added = 0;
  const out = playlists.map((p) => {
    if (p.id !== id) return p;
    const have = new Set(p.tracks.map((t) => t.file));
    const fresh = [];
    for (const raw of list) {
      const track = normalizeTrack(raw);
      if (!track || have.has(track.file)) continue;
      have.add(track.file);
      fresh.push(track);
    }
    added = fresh.length;
    return { ...p, tracks: [...p.tracks, ...fresh] };
  });
  return { playlists: out, added };
}

/** 从歌单里去掉一首歌。 */
export function removeTrackFromPlaylist(playlists, id, file) {
  const target = String(file || '');
  return playlists.map((p) =>
    p.id === id ? { ...p, tracks: p.tracks.filter((t) => t.file !== target) } : p
  );
}

/**
 * 读歌单；读不到或读坏了都当作空的。
 *
 * @param {string} userDataDir
 * @returns {Promise<Array>}
 */
export async function readPlaylists(userDataDir) {
  try {
    const text = await readFile(playlistsPath(userDataDir), 'utf8');
    return normalizePlaylists(JSON.parse(text));
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      console.warn('[音乐] 歌单读不了，当作空的：', err?.message);
    }
    return [];
  }
}

/**
 * 写歌单（原子：先写 .tmp 再 rename）。
 *
 * 普通 writeFile 会先把目标截断成 0 字节，写到一半被强杀就留下一个空文件，
 * 下次启动歌单全丢。
 *
 * @param {string} userDataDir
 * @param {Array} playlists
 * @returns {Promise<Array>} 写下去的那份（已规整过）
 */
export async function writePlaylists(userDataDir, playlists) {
  const value = normalizePlaylists(playlists);
  await mkdir(userDataDir, { recursive: true });
  const target = playlistsPath(userDataDir);
  const tmp = `${target}.tmp`;
  await writeFile(tmp, JSON.stringify({ playlists: value }, null, 2), 'utf8');
  try {
    await rename(tmp, target);
  } catch (err) {
    await unlink(tmp).catch(() => {});
    throw err;
  }
  return value;
}
