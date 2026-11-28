// plugins/music-player/lib/tools.js
import { formatTime } from './format.js';

/** 一次给模型看多少字：宿主截断是 1500 字，留点余量。 */
const MAX_PAGE_CHARS = 1200;

/** 一行最多这么长（歌名、歌手名再长也得截）。 */
const MAX_LINE_CHARS = 160;

/** 一行：`序号. 歌名 — 歌手｜歌单`。 */
function lineOf(row) {
  const line = `${row.index}. ${row.title}${row.artist ? ` — ${row.artist}` : ''}｜${row.playlist}`;
  return line.length > MAX_LINE_CHARS ? `${line.slice(0, MAX_LINE_CHARS)}…` : line;
}

/** 歌单概览：`默认列表 12 首、通勤 8 首`（歌单多了就只报前几个）。 */
function summarizePlaylists(playlists) {
  const head = playlists.slice(0, 3).map((p) => `${p.name} ${p.count} 首`).join('、');
  return playlists.length > 3 ? `${head}…等 ${playlists.length} 个歌单` : head;
}

/**
 * 把一页歌写成给模型看的一段话。
 *
 * **歌多的时候只给一页**：几千首全倒出来，要么撑爆上下文，
 * 要么被宿主从中间砍断——模型看见半截列表还以为就这么多。
 * 所以宁可少给几首，也要在结尾留下「还有 N 首，offset=xxx 接着看」。
 *
 * 字数超预算时提前收尾（收尾那句本身就是下一页的线索），
 * 保证任何一页都进得去 1500 字的截断线。
 *
 * @param {object} res `player.listSongs()` 的结果
 * @returns {string}
 */
function describePage(res) {
  const summary = summarizePlaylists(res.playlists);
  let head;
  if (res.filtered && res.playlists.length === 1) {
    head = `歌单「${res.playlists[0].name}」里一共 ${res.total} 首。`;
  } else if (res.filtered) {
    head = `对得上的歌单有 ${res.playlists.length} 个（${summary}），一共 ${res.total} 首。`;
  } else {
    head = `一共 ${res.total} 首${summary ? `（${summary}）` : ''}。`;
  }
  // 歌单名可能很长：头一行也得留个上限，不然一行都挤不下，
  // 模型就会在同一个 offset 上原地打转。
  if (head.length > 300) head = `${head.slice(0, 300)}…`;
  if (!res.total) return `${head}列表里还没有歌。`;

  const lines = [head];
  let used = head.length;
  let shown = 0;
  for (const row of res.rows) {
    const line = lineOf(row);
    if (used + line.length + 1 > MAX_PAGE_CHARS) break;
    lines.push(line);
    used += line.length + 1;
    shown += 1;
  }
  const nextAt = res.offset + shown;
  if (shown < res.rows.length || nextAt < res.total) {
    lines.push(`还有 ${Math.max(0, res.total - nextAt)} 首没列，offset=${nextAt} 接着看。`);
  } else if (res.offset >= res.total) {
    lines.push(`offset=${res.offset} 起已经没有歌了（一共 ${res.total} 首），从 offset=0 重新看。`);
  }
  return lines.join('\n');
}

/**
 * 给 agent 用的工具。
 *
 * 清单里**声明**、这里**实现**，两边必须同名——对不上那个工具就不注册
 * （宿主宽容得很：一个工具有问题不该把整个插件拖垮）。
 *
 * 报错要**抛出去**：错误会喂回模型，模型能换个参数再试。
 */
export function createTools(player) {
  /** 每个工具开跑前先把歌单备好。 */
  const ready = () => player.ensureStarted();

  return [
    {
      name: 'music.play',
      async run(args) {
        await ready();
        const r = await player.playMatch(args?.song);
        if (!r?.ok) throw new Error(r?.message || '放不了');
        const s = player.snapshot();
        const title = s.current?.title || '';
        const artist = s.current?.artist || '';
        // 只能说工具返回里真有的事实：歌手为空时绝不编造一个歌手名，
        // 否则模型拿到这条结果后会凭空“推断”出一个错误的歌手（幻觉）。
        const answer = artist ? `现在在放《${title}》——${artist}` : `现在在放《${title}》`;
        return {
          text: r.message,
          data: { title, artist },
          answer,
        };
      },
    },
    {
      name: 'music.pause',
      async run() {
        await ready();
        const r = player.pause();
        if (!r?.ok) throw new Error(r?.message || '暂停不了');
        return { text: r.message, data: {}, answer: '暂停了' };
      },
    },
    {
      name: 'music.next',
      async run() {
        await ready();
        const r = await player.next();
        if (!r?.ok) throw new Error(r?.message || '切不了');
        const s = player.snapshot();
        const title = s.current?.title || '';
        const artist = s.current?.artist || '';
        const answer = artist ? `换到《${title}》——${artist}` : `换到《${title}》`;
        return { text: r.message, data: { title, artist }, answer };
      },
    },
    {
      name: 'music.prev',
      async run() {
        await ready();
        const r = await player.prev();
        if (!r?.ok) throw new Error(r?.message || '切不了');
        const s = player.snapshot();
        const title = s.current?.title || '';
        const artist = s.current?.artist || '';
        const answer = artist ? `换到《${title}》——${artist}` : `换到《${title}》`;
        return { text: r.message, data: { title, artist }, answer };
      },
    },
    {
      name: 'music.search',
      async run(args) {
        await ready();
        const song = String(args?.song || '').trim();
        const artist = String(args?.artist || '').trim();
        if (!song && !artist) {
          throw new Error('找哪首歌？给个 song（歌名）或 artist（歌手）');
        }
        const found = player.search({ song, artist });
        const s = player.snapshot();
        const what = [song && `歌名含「${song}」`, artist && `歌手含「${artist}」`]
          .filter(Boolean)
          .join('、');
        if (!found.length) {
          // 只按歌名没找到：多半是想找某个歌手的歌。
          const byArtist = !artist && song ? player.search({ artist: song }) : [];
          if (byArtist.length) {
            const names = byArtist
              .slice(0, 5)
              .map((t) => (t.artist ? `${t.title} — ${t.artist}` : t.title))
              .join('；');
            return {
              text: `一共 ${s.totalCount} 首。没有${what}的歌，但有这些歌手对得上：${names}`,
              data: { found: [], byArtist },
            };
          }
          return {
            text: `一共 ${s.totalCount} 首。没有${what}的歌。`,
            data: { found: [] },
          };
        }
        const names = found
          .map((t) => (t.artist ? `${t.title} — ${t.artist}` : t.title))
          .join('；');
        return {
          text: `一共 ${s.totalCount} 首。${what}的歌有：${names}`,
          data: { found },
        };
      },
    },
    {
      name: 'music.list',
      async run(args) {
        await ready();
        const res = player.listSongs({
          playlist: String(args?.playlist || '').trim(),
          offset: args?.offset,
          limit: args?.limit,
        });
        // 歌单名对不上：把有的歌单名报回去，模型换个名字再试。
        if (!res?.ok) throw new Error(res?.message || '列不出歌来');
        return { text: describePage(res), data: res };
      },
    },
    {
      name: 'music.status',
      async run() {
        await ready();
        const s = player.snapshot();
        const cur = s.current
          ? `《${s.current.title}》${s.current.artist ? ` — ${s.current.artist}` : ''}`
          : '还没在放';
        const text = `${cur}，${formatTime(s.position)} / ${formatTime(s.duration)}，${
          s.playing ? '在放' : '暂停了'
        }。音量 ${Math.round(s.volume * 100)}，列表里一共 ${s.totalCount} 首，${s.modeLabel}。`;
        return {
          text,
          data: {
            playing: s.playing,
            position: s.position,
            duration: s.duration,
            trackCount: s.totalCount,
            volume: s.volume,
            mode: s.mode,
          },
        };
      },
    },
    {
      name: 'music.lyrics',
      async run(args) {
        await ready();
        const on = args?.enabled === true || args?.enabled === 'true';
        const r = await player.setLyrics(on);
        return { text: r.message, data: { enabled: on } };
      },
    },
  ];
}
