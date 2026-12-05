/**
 * 旅行笔记的资料来源。
 *
 * 首选维基百科摘要；这台机器上常常连不上维基，
 * 于是降级到必应搜索的摘要（境内可达）。
 *
 * 这个模块不引 electron，单元测试能直接跑。
 */

/** 查资料的超时。 */
const TIMEOUT_MS = 8000;

/** 搜索与抓取都带上浏览器一样的 UA。 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';

/** HTML 实体还原。 */
export function decodeEntities(text) {
  return String(text || '')
    .replace(/&#0183;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&ensp;/g, ' ')
    .replace(/&emsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 维基百科的摘要。 */
export async function fetchWikiSummary(fetchImpl, title) {
  const url = `https://zh.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`维基返回 ${res.status}`);
  const data = await res.json();
  return {
    source: '维基百科',
    title: String(data?.title || ''),
    extract: String(data?.extract || ''),
    url: String(data?.content_urls?.desktop?.page || ''),
  };
}

/**
 * 从必应搜索结果里取第一条像样的摘要。
 *
 * 第一个结果多半是百科，摘要里已经有「是谁、在哪、有什么」这些。
 */
export function extractFirstSnippet(html) {
  const blocks = String(html || '').split('<li class="b_algo"').slice(1, 5);
  for (const block of blocks) {
    const p = (block.match(/<p[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '';
    const text = decodeEntities(p.replace(/<[^>]+>/g, '')).replace(/…?阅读(更多|全文)\s*$/, '');
    if (text.length >= 20) return text.slice(0, 400);
  }
  return '';
}

/** 必应搜索的摘要。 */
export async function fetchBingSummary(fetchImpl, query) {
  const url = `https://cn.bing.com/search?q=${encodeURIComponent(query)}&setlang=zh-hans`;
  const res = await fetchImpl(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
  });
  if (!res.ok) throw new Error(`必应返回 ${res.status}`);
  const extract = extractFirstSnippet(await res.text());
  if (!extract) throw new Error('必应没给出摘要');
  return { source: '必应搜索', title: '', extract, url: '' };
}

/**
 * 查一个地方的资料：维基优先，不通就降级到必应搜索。
 *
 * 都拿不到就返回 null——笔记正文退回清单里的简介。
 */
export async function fetchFacts(fetchImpl, dest) {
  try {
    const wiki = await fetchWikiSummary(fetchImpl, dest.name);
    if (wiki.extract) return wiki;
  } catch {
    // 维基不通是常事，接着换下一个。
  }
  try {
    const bing = await fetchBingSummary(fetchImpl, `${dest.name} 简介`);
    if (bing.extract) return bing;
  } catch {
    // 也不通就算了。
  }
  return null;
}
