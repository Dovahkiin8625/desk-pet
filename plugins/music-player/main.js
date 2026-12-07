// plugins/music-player/main.js
import { formatTime } from './lib/format.js';
import { createPlayer } from './lib/player.js';
import { createTools } from './lib/tools.js';

/**
 * 音乐播放器。
 *
 * 三处界面，一份状态：
 *
 * - **面板 / 独立窗口**（`pages/player.html`）：歌单、歌曲、进度、音量；
 * - **桌面小部件**（`pages/widget.html`）：挂在桌面上的迷你播放器；
 * - **桌面歌词**（`pages/lyrics.html`）：一直浮在桌面上的歌词。
 *
 * 前两处由宿主管（宿主推数据、页面送动作），歌词窗是插件自建的
 * ——宿主那套「一个插件一个窗口」容不下它。
 */
export default function createMusicPlayerPlugin(ctx) {
  const player = createPlayer({ ctx, pluginDir: ctx.plugin.dir });

  /** 界面上的一个动作。返回的 state 是完整的一份，界面照着画就行。 */
  async function runAction(actionId, payload = {}) {
    await player.ensureStarted();
    let r;
    switch (actionId) {
      case 'play':
        r = await player.play(payload.index);
        break;
      case 'pause':
        r = player.pause();
        break;
      case 'toggle':
        r = await player.toggle();
        break;
      case 'next':
        r = await player.next();
        break;
      case 'prev':
        r = await player.prev();
        break;
      case 'select':
        r = await player.play(payload.index);
        break;
      case 'seek':
        r = player.seek(payload.seconds);
        break;
      case 'volume':
        r = await player.setVolume(payload.value);
        break;
      case 'mode':
        r = await player.setMode(payload.value);
        break;
      case 'lyrics':
        // 声明式界面里那是个按钮（没有值）：那就反过来开关。
        r = await player.setLyrics(
          payload.enabled === undefined ? !player.snapshot().lyricsOpen : payload.enabled
        );
        break;
      case 'playlist-select':
        r = player.selectPlaylist(payload.id);
        break;
      case 'playlist-create':
        r = await player.createPlaylist(payload.name);
        break;
      case 'playlist-delete':
        r = await player.deletePlaylist(payload.id);
        break;
      case 'playlist-add-folder':
        r = await player.addFolderToPlaylist(payload.id || player.snapshot().activePlaylistId);
        break;
      case 'playlist-add-files':
        r = await player.addFilesToPlaylist(payload.id || player.snapshot().activePlaylistId);
        break;
      case 'playlist-add-track':
        r = await player.addTrackToPlaylist(payload);
        break;
      case 'playlist-remove-song':
        r = await player.removeSongFromPlaylist(payload.id, payload.file);
        break;
      case 'playlist-cover':
        r = await player.setPlaylistCoverImage(payload.id, payload.cover);
        break;
      case 'playlist-cover-pick':
        r = await player.choosePlaylistCover(payload.id);
        break;
      default:
        r = { ok: false, message: '不认识的作' };
    }
    return {
      ok: Boolean(r?.ok),
      message: String(r?.message || ''),
      state: player.snapshot(true, true),
    };
  }

  /**
   * 声明式界面（页面文件不在时宿主退回的那一套）。
   *
   * 底部那行状态字（`status`）故意不填：音乐播放器不想在
   * 宿主底部刷「在放《…》」「暂停了」之类的提示——
   * 播放状态本来就画在控制条上，再来一行只是重复。
   */
  function page(ctx2) {
    const s = player.snapshot(true);
    const blocks = [];
    const cur = s.current;
    blocks.push(
      ctx2.ui.heroBlock({
        icon: 'music',
        title: cur ? `《${cur.title}》` : '还没在放',
        subtitle: cur
          ? `${cur.artist ? `${cur.artist} · ` : ''}${formatTime(s.position)} / ${formatTime(s.duration)}${s.playing ? '' : '（暂停）'}`
          : s.trackCount
            ? `${s.sourceLabel} ${s.trackCount} 首`
            : '还没有歌',
      }),
      ctx2.ui.buttonsBlock([
        { id: 'prev', label: '上一首', icon: 'prev' },
        { id: 'toggle', label: s.playing ? '暂停' : '播放', icon: s.playing ? 'pause' : 'play', primary: true },
        { id: 'next', label: '下一首', icon: 'next' },
        { id: 'lyrics', label: s.lyricsOpen ? '关掉桌面歌词' : '桌面歌词' },
      ])
    );
    if (s.trackCount) {
      blocks.push(
        ctx2.ui.listBlock(
          s.tracks.slice(0, 100).map((t, i) => ({
            id: String(i),
            label: t.artist ? `${t.title} — ${t.artist}` : t.title,
            hint: i === s.index ? '在放' : '',
            icon: i === s.index ? 'play' : 'note',
            actionId: 'select',
          }))
        )
      );
    } else {
      blocks.push(ctx2.ui.emptyBlock('这个列表还没有歌。用下面的按钮把歌加进来。', 'music'));
    }
    blocks.push(
      ctx2.ui.listBlock(
        s.playlists.map((p) => ({
          id: p.id,
          label: `${p.name}（${p.count} 首）`,
          hint: p.id === s.activePlaylistId ? '在放' : '',
          icon: 'music',
          actionId: 'playlist-select',
          removeId: p.fixed ? '' : 'playlist-delete',
        }))
      ),
      ctx2.ui.inputBlock('playlist-create', '新歌单的名字', '新建歌单'),
      ctx2.ui.buttonsBlock([
        { id: 'playlist-add-files', label: '添加歌曲', icon: 'music' },
        { id: 'playlist-add-folder', label: '添加文件夹', icon: 'folder' },
      ])
    );
    return ctx2.ui.makePage({
      pluginId: 'music-player',
      title: '音乐播放器',
      subtitle: s.sourceLabel,
      blocks,
    });
  }

  return {
    /** 面板顶上那行字（要便宜，别在这儿干重活）。 */
    meta() {
      const s = player.snapshot();
      return {
        title: '音乐播放器',
        subtitle: s.current
          ? `《${s.current.title}》${s.current.artist ? ` — ${s.current.artist}` : ''}`
          : s.trackCount
            ? `${s.sourceLabel} ${s.trackCount} 首`
            : '还没有歌',
      };
    },

    /**
     * 此刻在放什么（助理的「此刻正在发生的事」用）。
     *
     * 只读心里那份状态——不调 ensureStarted()：快照这条路不该把播放器拉起来。
     */
    status() {
      const s = player.snapshot();
      if (!s.current) return null;
      const song = `《${s.current.title}》${s.current.artist ? ` — ${s.current.artist}` : ''}`;
      return s.playing ? `在听：${song}` : `暂停中：${song}`;
    },

    page,

    /** 打开时给的第一份（带整份列表与歌词）。 */
    async data() {
      await player.ensureStarted();
      return player.snapshot(true, true);
    },

    /** 周期刷新（不带列表：列表不变，不必每回都重发一遍）。 */
    async tick() {
      await player.ensureStarted();
      return player.snapshot(false);
    },

    /** 自带页面里的动作。 */
    act(ctx2, actionId, payload) {
      return runAction(actionId, payload || {});
    },

    /** 声明式界面里的动作。 */
    async action(ctx2, actionId, value) {
      const payload = {};
      if (actionId === 'select') {
        payload.index = Number(value);
      } else if (actionId === 'playlist-select' || actionId === 'playlist-delete') {
        payload.id = String(value || '');
      } else if (actionId === 'playlist-create') {
        payload.name = String(value || '');
      } else if (actionId === 'playlist-add-folder' || actionId === 'playlist-add-files') {
        payload.id = player.snapshot().activePlaylistId;
      }
      await runAction(actionId, payload);
      // 底部那行状态字故意不带（见 page() 里的说明）。
      return page(ctx2);
    },

    /**
     * 给 agent 用的工具。
     *
     * 清单里声明、这里实现，两边必须同名。
     */
    tools() {
      return createTools(player);
    },
  };
}
