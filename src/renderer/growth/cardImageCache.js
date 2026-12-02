/**
 * 打卡卡片的配图缓存。
 *
 * 图片在远端（picsum），当场塞进 <img> 会先空白再慢慢出。
 * 这里先把同一地址的图片拉进浏览器的 HTTP 缓存，
 * 等真正要显示时同一个 URL 直接命中缓存，立刻出图。
 *
 * 缓存的是浏览器自己的那份字节——不落盘、不另存一份，
 * 离线和拉取失败时照样退回到原来的兜底链。
 */

const loaded = new Map();

/**
 * 提前把某张图拉进缓存。
 *
 * 同一个地址只拉一次。
 */
export function preloadCardImage(url) {
  if (!url || loaded.has(url)) return;
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  loaded.set(url, img);
  // 解码也算预热：显示时就不用再等一次解码。
  img.decode?.().catch(() => {});
}
