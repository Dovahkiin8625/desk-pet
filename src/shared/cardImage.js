/**
 * 打卡卡片的配图：在线的免费图源。
 *
 * 种子就是日期，所以同一天永远是同一张图，不用把图存进仓库。
 * 离线时界面会退回本地的壁纸。
 */

/** 卡片图的尺寸。 */
const WIDTH = 1200;
const HEIGHT = 750;

/**
 * 那天那张图的地址。
 *
 * `day` 是 'YYYY-MM-DD'。
 */
export function cardImageUrl(day) {
  const seed = encodeURIComponent(String(day || 'miya'));
  return `https://picsum.photos/seed/${seed}/${WIDTH}/${HEIGHT}`;
}
