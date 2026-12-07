// 音乐插件的歌单。
//
// 歌单是**纯数据**的加减：给它一份，它还一份新的。
// 落盘那块也要认：存下去再读回来，得还是那份歌单。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  addPlaylist,
  addTracksToPlaylist,
  ensureDefaultPlaylist,
  ensureMiyaPlaylist,
  listSongs,
  makeExternalTrack,
  normalizePlaylists,
  playlistsPath,
  readPlaylists,
  removePlaylist,
  removeTrackFromPlaylist,
  setPlaylistCover,
  writePlaylists,
} from '../../plugins/music-player/lib/playlists.js';

const TRACK = { file: 'C:/music/a.mp3', base: '歌手 - 歌名', title: '歌名', artist: '歌手' };

/** 造一首歌。 */
function song(n) {
  return { file: `C:/music/${n}.mp3`, base: `歌手${n} - 歌${n}`, title: `歌${n}`, artist: `歌手${n}` };
}

/** 造一个歌单。 */
function playlist(name, tracks) {
  return { id: `pl_${name}`, name, cover: '', tracks };
}

/** n 首连着编号的歌。 */
function songs(count, from = 1) {
  return Array.from({ length: count }, (_, i) => song(from + i));
}

test('新建歌单：有个名字才建', () => {
  const list = addPlaylist([], '通勤');
  assert.equal(list.length, 1);
  assert.equal(list[0].name, '通勤');
  assert.deepEqual(list[0].tracks, []);
  assert.ok(list[0].id, '歌单得有 id');
  assert.equal(addPlaylist([], '  ').length, 0, '没名字不建');
});

test('删歌单：只删那一个', () => {
  const list = addPlaylist(addPlaylist([], '甲'), '乙');
  const after = removePlaylist(list, list[0].id);
  assert.equal(after.length, 1);
  assert.equal(after[0].name, '乙');
});

test('往歌单里加歌：同一首只加一次', () => {
  const list = addPlaylist([], '通勤');
  const id = list[0].id;
  const first = addTracksToPlaylist(list, id, [TRACK]);
  assert.equal(first.added, 1);
  assert.equal(first.playlists[0].tracks.length, 1);
  const again = addTracksToPlaylist(first.playlists, id, [TRACK]);
  assert.equal(again.added, 0, '重复的歌不加');
  assert.equal(again.playlists[0].tracks.length, 1);
});

test('往歌单里加歌：加的是整首歌（歌名、歌手都留着）', () => {
  const list = addPlaylist([], '通勤');
  const { playlists } = addTracksToPlaylist(list, list[0].id, [TRACK]);
  const track = playlists[0].tracks[0];
  assert.equal(track.file, TRACK.file);
  assert.equal(track.title, '歌名');
  assert.equal(track.artist, '歌手');
  assert.equal(track.base, TRACK.base, '歌词文件靠它找');
});

test('「Miya的唱片」：紧跟在默认列表后面，歌留着', () => {
  const list = ensureMiyaPlaylist(ensureDefaultPlaylist([]));
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'default');
  assert.equal(list[1].id, 'miya-records');
  assert.equal(list[1].name, 'Miya的唱片');

  // 里面的歌留着：再读一次还在。
  const withTrack = addTracksToPlaylist(list, 'miya-records', [TRACK]);
  const again = ensureMiyaPlaylist(withTrack.playlists);
  assert.equal(again.length, 2);
  assert.equal(again[1].tracks.length, 1);
  assert.equal(again[1].tracks[0].title, '歌名');
});

test('外面给的一首歌：歌名照给的算，没给才拿文件名顶上', () => {
  const track = makeExternalTrack('E:/app/assets/backpack/records/r01.mp3', { title: '雨天的窗' });
  assert.equal(track.file, 'E:/app/assets/backpack/records/r01.mp3');
  assert.equal(track.title, '雨天的窗');
  assert.equal(track.base, 'r01');
  assert.equal(track.artist, '');
  const plain = makeExternalTrack('E:/app/music/a.mp3');
  assert.equal(plain.title, 'a');
  assert.equal(makeExternalTrack(''), null);
});

test('从歌单里拿掉一首歌', () => {
  const list = addPlaylist([], '通勤');
  const { playlists } = addTracksToPlaylist(list, list[0].id, [TRACK]);
  const after = removeTrackFromPlaylist(playlists, playlists[0].id, TRACK.file);
  assert.equal(after[0].tracks.length, 0);
});

test('读回来的歌单：认不出来的直接丢掉', () => {
  const out = normalizePlaylists({
    playlists: [
      { name: '好的', tracks: [TRACK, TRACK, { file: '' }, null] },
      { name: '  ', tracks: [] },
      '不是对象',
    ],
  });
  assert.equal(out.length, 1);
  assert.equal(out[0].name, '好的');
  assert.equal(out[0].tracks.length, 1, '重复的歌只留一个');
  assert.ok(out[0].id);
});

test('存下去再读回来，还是那份歌单', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'music-pl-'));
  try {
    const list = addPlaylist([], '通勤');
    const { playlists } = addTracksToPlaylist(list, list[0].id, [TRACK]);
    await writePlaylists(dir, playlists);
    const back = await readPlaylists(dir);
    assert.equal(back.length, 1);
    assert.equal(back[0].name, '通勤');
    assert.equal(back[0].tracks[0].file, TRACK.file);
    assert.equal(back[0].tracks[0].artist, '歌手');
    const raw = JSON.parse(await readFile(playlistsPath(dir), 'utf8'));
    assert.ok(Array.isArray(raw.playlists), '落盘的是 { playlists: [...] }');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('没有歌单文件时当作空的（不是报错）', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'music-pl-'));
  try {
    assert.deepEqual(await readPlaylists(dir), []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('歌单文件写坏了也当作空的', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'music-pl-'));
  try {
    await writePlaylists(dir, addPlaylist([], '通勤'));
    const { writeFile } = await import('node:fs/promises');
    await writeFile(playlistsPath(dir), '{ 这不是 json', 'utf8');
    assert.deepEqual(await readPlaylists(dir), []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('默认列表永远在第一个', () => {
  const out = ensureDefaultPlaylist(addPlaylist([], '通勤'));
  assert.equal(out.length, 2);
  assert.equal(out[0].id, 'default');
  assert.equal(out[0].name, '默认列表');
  assert.equal(out[1].name, '通勤');
});

test('默认列表已经有了就别补第二个', () => {
  const list = ensureDefaultPlaylist(ensureDefaultPlaylist([]));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'default');
});

test('默认列表里的歌要留着（补默认列表时别清空）', () => {
  const withTracks = addTracksToPlaylist(
    ensureDefaultPlaylist([]),
    'default',
    [TRACK]
  ).playlists;
  const out = ensureDefaultPlaylist(withTracks);
  assert.equal(out[0].tracks.length, 1);
});

test('换个封面：空字符串就是用回第一首歌的图', () => {
  const list = ensureDefaultPlaylist([]);
  const withCover = setPlaylistCover(list, 'default', 'C:/pic/a.png');
  assert.equal(withCover[0].cover, 'C:/pic/a.png');
  const reset = setPlaylistCover(withCover, 'default', '');
  assert.equal(reset[0].cover, '');
});

// ---------------------------------------------------------------------------
// 列歌（给 agent 的那一页清单）
// ---------------------------------------------------------------------------

test('列歌：所有歌单摊平，一首只出一行，歌单名连在一起', () => {
  const a = playlist('默认列表', [song(1), song(2)]);
  const b = playlist('通勤', [song(2)]);
  const out = listSongs([a, b]);
  assert.equal(out.ok, true);
  assert.equal(out.total, 2, '同一首歌在两个歌单里也只算一首');
  assert.equal(out.filtered, false);
  const row = out.rows[1];
  assert.equal(row.index, 2, '序号是全局的第几首');
  assert.equal(row.title, '歌2');
  assert.equal(row.artist, '歌手2');
  assert.equal(row.playlist, '默认列表、通勤', '所在歌单都写上');
  assert.deepEqual(out.playlists.map((p) => p.name), ['默认列表', '通勤']);
});

test('列歌：一次只给一页，序号接着往下走', () => {
  const big = playlist('默认列表', songs(60));
  const first = listSongs([big], { limit: 20 });
  assert.equal(first.total, 60);
  assert.equal(first.rows.length, 20);
  assert.equal(first.rows[0].index, 1);
  assert.equal(first.remaining, 40, '还剩多少首，好告诉模型接着要');
  const second = listSongs([big], { offset: 20, limit: 20 });
  assert.equal(second.rows[0].index, 21);
  assert.equal(second.remaining, 20);
  const last = listSongs([big], { offset: 40, limit: 20 });
  assert.equal(last.rows.length, 20);
  assert.equal(last.remaining, 0);
  const beyond = listSongs([big], { offset: 60 });
  assert.equal(beyond.rows.length, 0, '超出范围是空的一页（不算错）');
  assert.equal(beyond.total, 60);
});

test('列歌：页大小给成 0、负数、超大都收拾成合理的值', () => {
  const big = playlist('默认列表', songs(80));
  assert.equal(listSongs([big], { limit: 0 }).limit, 20, '没给就是默认 20');
  assert.equal(listSongs([big], { limit: -3 }).limit, 20, '负数不切出空页来');
  assert.equal(listSongs([big], { limit: 999 }).limit, 50, '一页最多 50');
  assert.equal(listSongs([big], { offset: -5 }).offset, 0, '负 offset 从头开始');
});

test('列歌：按歌单名筛，名字对不上要报错并把有的歌单名带回去', () => {
  const list = [playlist('默认列表', songs(3)), playlist('通勤', songs(4, 4))];
  const hit = listSongs(list, { playlist: '通' });
  assert.equal(hit.ok, true, '对上一部分就算');
  assert.equal(hit.filtered, true);
  assert.equal(hit.total, 4);
  const miss = listSongs(list, { playlist: '没有这个' });
  assert.equal(miss.ok, false);
  assert.match(miss.message, /默认列表/);
  assert.match(miss.message, /通勤/);
});

test('列歌：一个歌单都没有时是空的一页（不是报错）', () => {
  const out = listSongs([]);
  assert.equal(out.ok, true);
  assert.equal(out.total, 0);
  assert.deepEqual(out.rows, []);
  assert.deepEqual(out.playlists, []);
  const miss = listSongs([], { playlist: '通勤' });
  assert.equal(miss.ok, false, '没歌单可筛就报错');
  assert.match(miss.message, /通勤/);
});
