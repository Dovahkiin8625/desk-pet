/**
 * 旅行途中上网找照片。
 *
 * 用的是必应图片搜索：境内可达，返回的原图地址来自各个网站，
 * 拿下来存进用户数据目录。维基共享资源留作兜底（境外更稳）。
 *
 * 这个模块不引 electron，单元测试能直接跑。
 */

import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** 搜图与下载的超时。 */
const TIMEOUT_MS = 12000;

/** 图片最小尺寸：太小的多半是图标。 */
const MIN_BYTES = 8 * 1024;

/** 搜索与下载都带上浏览器一样的 UA，有些站点不给裸请求。 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';

/** 照片存在用户数据目录里的子目录。 */
export const PHOTO_DIR = 'travel-photos';

/** 必应图片搜索的地址。 */
const BING_IMAGE_URL = 'https://cn.bing.com/images/async';

/**
 * 从必应的图片搜索结果里取出候选图片。
 *
 * 结果是一段 HTML，每张图的属性里带着原图（murl）和缩略图（turl）。
 */
export function parseBingImages(html) {
  const out = [];
  const re = /m="([^"]*)"/g;
  let m;
  while ((m = re.exec(String(html || '')))) {
    let obj = null;
    try {
      obj = JSON.parse(
        m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'"),
      );
    } catch {
      continue;
    }
    const full = String(obj?.murl || '');
    const thumb = String(obj?.turl || '');
    if (!full && !thumb) continue;
    out.push({ url: full || thumb, thumb: thumb || full, title: String(obj?.t || '') });
  }
  return out;
}

/** 搜一张当地的照片：返回候选地址列表。 */
export async function searchPhotoUrls(fetchImpl, keywords) {
  const q = String(keywords || '').trim();
  if (!q) return [];
  const url = `${BING_IMAGE_URL}?q=${encodeURIComponent(q)}&first=1&count=20&mmasync=1`;
  const res = await fetchImpl(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
  });
  if (!res.ok) throw new Error(`图片搜索返回 ${res.status}`);
  const html = await res.text();
  return parseBingImages(html);
}

/**
 * 攻略、票务、广告这类页子上的图不是景点本身。
 */
const JUNK_WORDS =
  /攻略|门票|购票|团购|优惠|特价|打折|广告|招聘|加盟|代理|批发|多少钱|怎么去|怎么玩|注意事项|预订|免费|游团|一日游|地图|线路图|示意图|矢量|路线/;

/**
 * 标题里带这些词的，多半真的是景点的照片。
 */
const PHOTO_WORDS = /风景|实景|风光|全景|云海|日出|日落|雪景|夜景|摄影|图片|照片|相册|大图|高清|壁纸|春景|秋景/;

/**
 * 一张候选图跟这个地方有多像。
 *
 * 标题里不出现这个地方的名字，一律不要——搜出来的图再好看，
 * 不是这地方的就跟这趟旅行没关系。名字出现了才算沾边，
 * 再看标题像不像照片（带「风景」「实景」这类词的更像），
 * 攻略票务广告页一律扣分。
 */
export function photoScore(candidate, name) {
  const title = String(candidate?.title || '');
  const key = String(name || '').trim();
  if (!key || !title.includes(key)) return 0;
  let score = 1;
  if (PHOTO_WORDS.test(title)) score += 2;
  if (JUNK_WORDS.test(title)) score -= 4;
  return score;
}

/**
 * 把候选里真的跟这个地方有关的挑出来，按像不像照片排序。
 *
 * 挑不出来就是没有：一个都不给，比给一张不相干的好。
 */
export function rankPhotos(candidates, name) {
  return (Array.isArray(candidates) ? candidates : [])
    .map((c) => ({ candidate: c, score: photoScore(c, name) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.candidate);
}

/**
 * 找几张跟这个地方有关、也能下载下来的照片。
 *
 * `queries` 是一个或几个搜索词，按顺序搜；`name` 是这个地方的名字，
 * 用来筛掉不相干的图。
 *
 * `opts.count` 是要几张；`opts.exclude` 是已经拍过的图（地址列表），
 * 这些一张都不再给；`opts.rng` 用来在剩下的图里随机挑，不然每次都是
 * 排序最靠前的那几张。
 */
export async function findPhotos(fetchImpl, queries, name, opts = {}) {
  const want = Math.max(1, Math.floor(Number(opts.count)) || 1);
  const used = new Set((Array.isArray(opts.exclude) ? opts.exclude : []).map(String));
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const list = (Array.isArray(queries) ? queries : [queries])
    .map((q) => String(q || '').trim())
    .filter(Boolean);
  const found = [];
  for (const q of list) {
    if (found.length >= want) break;
    let candidates = [];
    try {
      candidates = await searchPhotoUrls(fetchImpl, q);
    } catch {
      continue;
    }
    const ranked = rankPhotos(candidates, name).filter(
      (c) => !used.has(c.url) && !used.has(c.thumb),
    );
    if (!ranked.length) continue;
    const start = Math.floor(rng() * ranked.length) % ranked.length;
    for (let i = 0; i < ranked.length && found.length < want; i += 1) {
      const c = ranked[(start + i) % ranked.length];
      for (const url of [c.url, c.thumb]) {
        if (!url) continue;
        try {
          const got = await downloadImage(fetchImpl, url);
          if (got) {
            found.push({ ...got, url, source: c.url, thumb: c.thumb, title: c.title });
            used.add(c.url);
            used.add(c.thumb);
            break;
          }
        } catch {
          // 这张取不到就换下一张。
        }
      }
    }
  }
  return found;
}

/** 下载一张图：不是图、太小的都当没拿到。 */
export async function downloadImage(fetchImpl, url) {
  const res = await fetchImpl(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': UA, Referer: 'https://cn.bing.com/' },
  });
  if (!res.ok) return null;
  const contentType = String(res.headers?.get?.('content-type') || '');
  if (contentType && !contentType.startsWith('image/')) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < MIN_BYTES) return null;
  return { buf, contentType };
}

/** 按图片类型猜个扩展名。 */
export function photoExtension(contentType) {
  const type = String(contentType || '');
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  if (type.includes('gif')) return 'gif';
  return 'jpg';
}

/**
 * 把照片存到用户数据目录，返回渲染层能取的地址。
 */
export async function savePhotoFile(userDataDir, id, buf, contentType) {
  const dir = join(userDataDir, PHOTO_DIR);
  await mkdir(dir, { recursive: true });
  const file = `${id}.${photoExtension(contentType)}`;
  await writeFile(join(dir, file), buf);
  return `/__travel__/${file}`;
}

/**
 * 把存下来的照片连文件一起删掉。
 *
 * 地址只认 `/__travel__/` 开头的那一份，其余的一律不动。
 */
export async function deletePhotoFile(userDataDir, url) {
  const file = String(url || '').replace(/^\/__travel__\//, '');
  if (!file || file.includes('/') || file.includes('\\')) return false;
  await rm(join(userDataDir, PHOTO_DIR, file), { force: true });
  return true;
}
