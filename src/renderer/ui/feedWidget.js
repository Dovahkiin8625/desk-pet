/**
 * 榜单小部件。
 *
 * 「一个下拉框 + 一份榜单 + 一条底栏」——前沿、资讯都是这一个样子，
 * 所以画法只有这一份：抄一份迟早会漂移。
 *
 * 页面里要有这些 id：
 *   feed（下拉框）、list（榜单）、empty（空态）、updated（更新时间）、
 *   refresh（刷新）、expand（变回独立窗口）、close（收起）。
 * 页面里还有 loading 与 spin 两个 id 的（前沿有，资讯没有），
 * 才会显示「正在加载」。
 */

import { hydrateIcons } from './icons.js';
import { bindTheme } from './theme.js';
import { bindSurface } from './pluginPage.js';

/** 把榜单挂上：数据从 onTick / data() 来，动作走 act()。 */
export function mountFeedWidget() {
  const surface = bindSurface();

  // 页面里的占位图标换成真的 SVG（图标只有一份，见 src/shared/icons.js）。
  hydrateIcons();
  // 主题：跟着主进程推来的那一套变（小部件是独立窗口，得自己接）。
  bindTheme(surface);

  const feedSelect = document.getElementById('feed');
  const listEl = document.getElementById('list');
  const emptyEl = document.getElementById('empty');
  const updatedEl = document.getElementById('updated');
  const loadingEl = document.getElementById('loading');
  const spinEl = document.getElementById('spin');
  // 「正在加载」是可选的：没有那两个 id 的页面不显示它。
  const hasLoading = Boolean(loadingEl && spinEl);

  /** 下拉框只建一次：重建会把用户正打开的下拉关掉。 */
  let feedsBuilt = false;
  /** 没跑完的动作数：点击到回执之间先给个转圈。 */
  let pending = 0;
  /** 最近一次拿到的数据：加载状态算它和 pending 的并集。 */
  let lastData = null;

  function isLoading() {
    return pending > 0 || Boolean(lastData?.loading);
  }

  /** 按「有没有内容 × 是不是在加载」决定显示谁。 */
  function applyLoading() {
    const loading = isLoading();
    const has = Boolean(lastData && Array.isArray(lastData.items) && lastData.items.length > 0);
    listEl.hidden = !has;
    if (hasLoading) {
      loadingEl.hidden = has || !loading;
      spinEl.hidden = !loading;
      emptyEl.hidden = has || loading;
      return;
    }
    emptyEl.hidden = has;
  }

  function buildFeeds(feeds) {
    if (feedsBuilt || !Array.isArray(feeds)) return;
    for (const feed of feeds) {
      const opt = document.createElement('option');
      opt.value = feed.id;
      opt.textContent = feed.label;
      feedSelect.append(opt);
    }
    feedsBuilt = true;
  }

  function render(data) {
    if (!data) return;
    lastData = data;
    buildFeeds(data.feeds);
    if (feedSelect.value !== data.feed) feedSelect.value = data.feed;

    listEl.replaceChildren();
    const items = Array.isArray(data.items) ? data.items : [];
    for (const [i, item] of items.entries()) {
      const row = document.createElement('button');
      row.className = 'row';
      row.type = 'button';
      row.title = item.title;

      const rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = `${i + 1}`;

      const title = document.createElement('span');
      title.className = 'title';
      title.textContent = item.title;

      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = item.hint || '';

      row.append(rank, title, hint);
      row.addEventListener('click', () => {
        void surface.act('open', { url: item.url });
      });
      listEl.append(row);
    }
    emptyEl.textContent = data.error ? `暂时拉不到（${data.error}）` : '暂时没有内容';
    applyLoading();

    updatedEl.textContent = data.at
      ? `更新于 ${new Date(data.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
      : '';
  }

  /**
   * 发一个动作：立刻进入加载态，回执到了再按数据里的 loading 决定去留。
   * 慢网络下 fetch 还在路上时，snapshot 里 loading=true，转圈继续转。
   */
  function sendAction(actionId, payload) {
    pending += 1;
    applyLoading();
    let request;
    try {
      request = surface.act(actionId, payload);
    } catch {
      request = null;
    }
    Promise.resolve(request)
      .then(render)
      .catch(() => {})
      .finally(() => {
        pending -= 1;
        applyLoading();
      });
  }

  feedSelect.addEventListener('change', () => {
    sendAction('feed', { feed: feedSelect.value });
  });

  document.getElementById('refresh').addEventListener('click', () => {
    sendAction('refresh');
  });

  document.getElementById('expand').addEventListener('click', () => {
    // 切形态会重建窗口，这一页马上就死了。
    surface.window.setMode('window');
  });

  document.getElementById('close').addEventListener('click', () => {
    surface.window.close();
  });

  // 宿主按 widget.refreshMs 推 tick；打开时先给一份 data。
  surface.onTick(render);
  surface.onData(render);
  void surface.data().then(render);
}
