/**
 * 事件的过滤、排序与导出。
 *
 * 事件条数上千时，页面上要能按 type 前缀筛、按内容搜，
 * 还要能把筛出来的那些导成一个文件。
 */

/** 按 type 前缀与搜索词过滤。 */
export function filterEvents(items, { types = [], search = '', texts = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const wanted = (Array.isArray(types) ? types : []).filter(Boolean);
  const needle = String(search || '').trim().toLowerCase();
  return list.filter((item) => {
    if (wanted.length) {
      const type = String(item?.type || '');
      if (!wanted.some((t) => type.startsWith(String(t)))) return false;
    }
    if (!needle) return true;
    if (texts) {
      const text = texts.get(String(item?.id ?? ''));
      return text ? text.includes(needle) : false;
    }
    try {
      return JSON.stringify(item).toLowerCase().includes(needle);
    } catch {
      return false;
    }
  });
}

/** 事件的搜索文本（小写）。 */
export function searchText(item) {
  try {
    return JSON.stringify(item).toLowerCase();
  } catch {
    return '';
  }
}

/** 给一批事件建搜索索引：id → 小写文本。 */
export function makeSearchIndex(items) {
  const map = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    map.set(String(item?.id ?? ''), searchText(item));
  }
  return map;
}

/** 倒序：最新的在前。 */
export function sortEventsDesc(items) {
  return [...(Array.isArray(items) ? items : [])].sort(
    (a, b) => Number(b?.ts || 0) - Number(a?.ts || 0)
  );
}

/** 出现过哪些 type（去重、升序）。 */
export function collectTypes(items) {
  const set = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    const type = String(item?.type || '');
    if (type) set.add(type);
  }
  return [...set].sort();
}

/** 导出成 JSON 文本。 */
export function toExportJson(items, { pretty = true } = {}) {
  const list = Array.isArray(items) ? items : [];
  return JSON.stringify(
    { exportedAt: Date.now(), count: list.length, items: list },
    null,
    pretty ? 2 : 0
  );
}
