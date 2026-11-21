// 音乐插件的清单与 agent 对接。
//
// 对着真实的插件目录跑——
// 清单里的工具与实例里实现的**同名**，宿主才会注册它；
// 对不上的时候那个工具就悄悄没了，模型看不见也调不着。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { validateManifest } from '../../src/shared/plugin.js';
import { createTools } from '../../plugins/music-player/lib/tools.js';
import { listSongs } from '../../plugins/music-player/lib/playlists.js';

const DIR = join(process.cwd(), 'plugins', 'music-player');

/** 读插件的清单。 */
async function readManifest() {
  return JSON.parse(await readFile(join(DIR, 'plugin.json'), 'utf8'));
}

/** 造 n 首连着编号的歌。 */
function songs(count, from = 1) {
  return Array.from({ length: count }, (_, i) => {
    const n = from + i;
    return {
      file: `C:/music/${n}.mp3`,
      base: `歌手${n} - 歌${n}`,
      title: `歌${n}`,
      artist: `歌手${n}`,
    };
  });
}

/** 一份像样的曲库：默认列表 60 首，通勤 5 首（有 3 首是重的）。 */
const LIBRARY = [
  { id: 'default', name: '默认列表', cover: '', tracks: songs(60) },
  { id: 'pl_c', name: '通勤', cover: '', tracks: songs(5, 58) },
];

/** 一个假的播放器：工具只用到这几个方法。 */
function fakePlayer(overrides = {}) {
  const state = {
    trackCount: 2,
    totalCount: 2,
    current: { title: '稻香', artist: '周杰伦' },
    playing: true,
    position: 12,
    duration: 200,
    volume: 0.8,
    mode: 'order',
    modeLabel: '顺序播放',
  };
  return {
    ensureStarted: async () => {},
    playMatch: async () => ({ ok: true, message: '在放《稻香》' }),
    pause: () => ({ ok: true, message: '暂停了' }),
    next: async () => ({ ok: true, message: '下一首' }),
    prev: async () => ({ ok: true, message: '上一首' }),
    listSongs: (query) => listSongs(LIBRARY, query),
    search: (filter) => {
      const song = String(filter?.song || '').trim().toLowerCase();
      const artist = String(filter?.artist || '').trim().toLowerCase();
      return [
        { title: '稻香', artist: '周杰伦', file: 'C:/music/x.mp3' },
        { title: '晴天', artist: '周杰伦', file: 'C:/music/y.mp3' },
        { title: '夜曲', artist: '林俊杰', file: 'C:/music/z.mp3' },
      ].filter(
        (t) =>
          (!song || t.title.toLowerCase().includes(song)) &&
          (!artist || t.artist.toLowerCase().includes(artist))
      );
    },
    setLyrics: async () => ({ ok: true, message: '桌面歌词开了' }),
    snapshot: () => state,
    ...overrides,
  };
}

test('清单合法', async () => {
  const raw = await readManifest();
  const out = validateManifest(raw);
  assert.ok(out.ok, `清单不合法：${out.errors.join('；')}`);
  assert.equal(out.value.id, 'music-player');
  assert.deepEqual(out.value.toolErrors, [], '工具声明有毛病');
  assert.deepEqual(out.value.skillErrors, [], '技能声明有毛病');
  assert.deepEqual(out.value.settingErrors, [], '配置项声明有毛病');
});

test('有技能说明，正文不是空的', async () => {
  const raw = await readManifest();
  assert.ok(raw.skill, '没有技能说明');
  const body = await readFile(join(DIR, raw.skill.file), 'utf8');
  assert.ok(body.trim().length > 0, '技能正文是空的');
});

test('声明的工具都实现了，而且同名', async () => {
  const raw = await readManifest();
  const impls = createTools(fakePlayer());
  const implemented = impls.map((t) => t.name);
  assert.deepEqual(
    implemented.sort(),
    raw.tools.map((t) => t.name).sort(),
    '清单与实现对不上：那个工具就注册不上'
  );
});

test('工具出错要抛出去（模型才能换个参数再试）', async () => {
  const impls = createTools(fakePlayer());
  const play = impls.find((t) => t.name === 'music.play');
  const failing = createTools(
    fakePlayer({ playMatch: async () => ({ ok: false, message: '没有找到「不存在」' }) })
  );
  const bad = failing.find((t) => t.name === 'music.play');
  await assert.rejects(() => bad.run({ song: '不存在' }), /没有找到/);
  const ok = await play.run({ song: '稻香' });
  assert.ok(ok.text, '成功时要给模型一句话');
});

test('小部件与独立窗口的页面都在磁盘上', async () => {
  const raw = await readManifest();
  assert.ok(raw.widget, '没有小部件段');
  for (const page of [raw.window.page, raw.widget.page]) {
    const body = await readFile(join(DIR, page), 'utf8');
    assert.ok(body.includes('<html'), `页面「${page}」不是 HTML`);
  }
});

test('找歌工具：按歌名过滤、按歌手过滤', async () => {
  const impls = createTools(fakePlayer());
  const search = impls.find((t) => t.name === 'music.search');
  const bySong = await search.run({ song: '稻香' });
  assert.deepEqual(bySong.data.found.map((t) => t.title), ['稻香']);
  const byArtist = await search.run({ artist: '林俊杰' });
  assert.deepEqual(byArtist.data.found.map((t) => t.title), ['夜曲']);
  const both = await search.run({ song: '香', artist: '周杰伦' });
  assert.deepEqual(both.data.found.map((t) => t.title), ['稻香']);
});

test('找歌工具：歌名与歌手都不给要报错（模型才能换个参数再试）', async () => {
  const impls = createTools(fakePlayer());
  const search = impls.find((t) => t.name === 'music.search');
  await assert.rejects(() => search.run({}), /song/);
});

test('列歌工具：歌名、歌手、歌单三样都给，一次只给一页', async () => {
  const impls = createTools(fakePlayer());
  const list = impls.find((t) => t.name === 'music.list');
  const page = await list.run({ limit: 5 });
  assert.match(page.text, /一共 62 首/);
  assert.match(page.text, /1\. 歌1 — 歌手1｜默认列表/);
  assert.match(page.text, /offset=5/, '还有下一页要告诉模型怎么要');
  assert.equal(page.data.total, 62);
  assert.equal(page.data.rows.length, 5);
  const next = await list.run({ offset: 5, limit: 5 });
  assert.match(next.text, /6\. 歌6/);
});

test('列歌工具：给了歌单名就只列它；名字对不上要抛错（并报回有的歌单名）', async () => {
  const impls = createTools(fakePlayer());
  const list = impls.find((t) => t.name === 'music.list');
  const one = await list.run({ playlist: '通勤' });
  assert.match(one.text, /歌单「通勤」里一共 5 首/);
  assert.match(one.text, /1\. 歌58 — 歌手58｜通勤/);
  await assert.rejects(() => list.run({ playlist: '没有这个' }), /默认列表/);
});

test('列歌工具：歌单名再长，头一行之后也得真列出歌（不然模型在同一个 offset 上打转）', async () => {
  const playlists = Array.from({ length: 6 }, (_, i) => ({
    id: `pl${i}`,
    name: `歌单${i}${'很长的名字'.repeat(40)}`,
    cover: '',
    tracks: songs(30, i * 30 + 1),
  }));
  const impls = createTools(fakePlayer({ listSongs: (q) => listSongs(playlists, q) }));
  const list = impls.find((t) => t.name === 'music.list');
  const page = await list.run({});
  assert.ok(page.text.length <= 1500, `文本 ${page.text.length} 字，会被宿主砍断`);
  assert.ok(page.text.split('\n')[1]?.startsWith('1. '), '头一行之后必须真的列出了歌');
  assert.match(page.text, /offset=\d+/);
});

test('列歌工具：歌再多也不会写爆（宿主截断是 1500 字）', async () => {
  const long = Array.from({ length: 200 }, (_, i) => ({
    file: `C:/music/l${i}.mp3`,
    base: `歌手${i} - ${'特别长的歌名'.repeat(20)}`,
    title: `${'特别长的歌名'.repeat(20)}${i}`,
    artist: `很长的歌手名${i}`,
  }));
  const impls = createTools(
    fakePlayer({
      listSongs: (query) =>
        listSongs([{ id: 'default', name: '默认列表', cover: '', tracks: long }], query),
    })
  );
  const list = impls.find((t) => t.name === 'music.list');
  const page = await list.run({});
  assert.ok(page.text.length <= 1500, `文本 ${page.text.length} 字，会被宿主砍断`);
  assert.match(page.text, /offset=\d+/, '没列完要留下一页的线索');
  assert.match(page.text, /还有 \d+ 首没列/);
  // 按那个 offset 接着要，序号要接着往下走（不是从头再来一遍）。
  const at = Number(/offset=(\d+)/.exec(page.text)[1]);
  const next = await list.run({ offset: at });
  assert.ok(at > 0);
  assert.match(next.text, new RegExp(`${at + 1}\\. `));
});
