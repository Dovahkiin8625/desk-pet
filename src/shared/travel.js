/**
 * 旅游系统：目的地清单、行程状态与笔记。
 *
 * Miya 出门去一个地方，待上两个小时，路上偶尔讲两句当地的事，
 * 回来时留下一篇旅行笔记——笔记进背包的「笔记」分类。
 *
 * 目的地配置在 assets/travel/manifest.json，省份边界在 assets/travel/map.json。
 * 纯数据与纯函数，不引 electron，可单测。
 */

import manifest from '../../assets/travel/manifest.json' with { type: 'json' };

/** 基准行程时长：两小时。各时刻都按这个基准的比例排。 */
export const TRIP_DURATION_MS = 2 * 60 * 60 * 1000;

/** 太短的来不及在路上说话，太长的没完没了。 */
export const MIN_TRIP_DURATION_MS = 45 * 60 * 1000;
export const MAX_TRIP_DURATION_MS = 8 * 60 * 60 * 1000;

/** 平均车速：算路程时间用的。 */
const TRIP_SPEED_KMH = 80;

/** 走不满这么久的行程不值一篇笔记。 */
export const NOTE_MIN_TRIP_MS = 30 * 60 * 1000;

/** 这一趟走的时间够不够记一篇笔记。 */
export function tripWorthNote(state, now) {
  const active = state?.active;
  if (!active) return false;
  const elapsed = (Number(now) || 0) - (Number(active.startedAt) || 0);
  return elapsed > NOTE_MIN_TRIP_MS;
}

/** 路上讲几句：这些时刻（从出发算起）各说一句当地的事。 */
export const INTRO_OFFSETS = Object.freeze([8, 42, 78, 112].map((m) => m * 60 * 1000));

/** 一趟拍几张照片：照片在出发时就搜好，什么时候「找到」看运气。 */
export const PHOTO_COUNT = 3;

/** 拍照的时刻落在这段时间里（从出发算起）：前后都留一点余地。 */
const PHOTO_WINDOW_START = 12 * 60 * 1000;
const PHOTO_WINDOW_END = TRIP_DURATION_MS - 12 * 60 * 1000;

/**
 * 这趟行程，各个时刻按新时长重新排一遍。
 *
 * 基准是两小时：远近不同，时长不同，路上说话的节奏跟着一起伸缩。
 */
export function tripSchedule(active) {
  const startedAt = Number(active?.startedAt) || 0;
  const duration = Math.max(1, (Number(active?.endsAt) || 0) - startedAt || TRIP_DURATION_MS);
  const k = duration / TRIP_DURATION_MS;
  return {
    duration,
    intro: INTRO_OFFSETS.map((o) => Math.round(o * k)),
    quote: QUOTE_OFFSETS.map((o) => Math.round(o * k)),
    trinket: TRINKET_OFFSETS.map((o) => Math.round(o * k)),
    photoWindow: [
      Math.round(PHOTO_WINDOW_START * k),
      Math.round(PHOTO_WINDOW_END * k),
    ],
  };
}

/**
 * 随机排几个拍照时刻：一段路分几段，每段里随机挑一个点。
 *
 * 时刻之间不会挨在一起，也不会挤在开头或结尾。
 */
export function photoSchedule(count, rng, duration = TRIP_DURATION_MS) {
  const n = Math.max(0, Math.floor(Number(count)) || 0);
  if (!n) return [];
  const rand = typeof rng === 'function' ? rng : Math.random;
  const [start, end] = tripSchedule({ startedAt: 0, endsAt: duration }).photoWindow;
  const span = Math.max(1, end - start);
  const slot = Math.floor(span / n);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const base = start + slot * i;
    out.push(base + Math.floor(rand() * slot));
  }
  return out;
}

/** 两个经纬度之间的球面距离（公里）。 */
export function distanceKm(from, to) {
  const lat1 = Number(from?.latitude);
  const lon1 = Number(from?.longitude);
  const lat2 = Number(to?.latitude);
  const lon2 = Number(to?.longitude);
  if (![lat1, lon1, lat2, lon2].every((v) => Number.isFinite(v))) return null;
  const rad = (v) => (v * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** 离家多远，这趟就待多久。 */
export function tripDurationMs(km) {
  const d = Math.max(0, Number(km) || 0);
  const ms = 30 * 60 * 1000 + (d / TRIP_SPEED_KMH) * 60 * 60 * 1000;
  return Math.round(
    Math.min(MAX_TRIP_DURATION_MS, Math.max(MIN_TRIP_DURATION_MS, ms)),
  );
}

/** 路上摘句：这些时刻（从出发算起）各记一句当地的名句。 */
export const QUOTE_OFFSETS = Object.freeze([32, 92].map((m) => m * 60 * 1000));

/** 路上捡小玩意：这些时刻（从出发算起）各捡到一件。 */
export const TRINKET_OFFSETS = Object.freeze([46].map((m) => m * 60 * 1000));

/** 一次旅行挣多少经验。 */
export const TRIP_EXP = 120;

/** 一次旅行攒多少好感度。 */
export const TRIP_AFFECTION = 20;

/** 中途结束：一趟只走了一半，经验和好感度都减半。 */
export const TRIP_EXP_EARLY = 60;
export const TRIP_AFFECTION_EARLY = 10;

/** 目的地清单。 */
export const TRAVEL_DESTINATIONS = Object.freeze(
  (Array.isArray(manifest?.destinations) ? manifest.destinations : [])
    .filter((d) => d && typeof d.id === 'string' && d.id)
    .map((d) => ({
      id: d.id,
      province: String(d.province || ''),
      code: String(d.code || ''),
      name: String(d.name || ''),
      brief: String(d.brief || ''),
      intros: (Array.isArray(d.intros) ? d.intros : []).map((s) => String(s || '')).filter(Boolean),
      quotes: (Array.isArray(d.quotes) ? d.quotes : [])
        .map((q) => ({
          text: String(q?.text || ''),
          source: String(q?.source || ''),
        }))
        .filter((q) => q.text),
      image: String(d.image || ''),
    })),
);

/** 按 id 找一个目的地。 */
export function destinationById(id) {
  return TRAVEL_DESTINATIONS.find((d) => d.id === id) || null;
}

/** 路面的底图：几段路，人物走在上面。 */
export const TRAVEL_ROADS = Object.freeze(
  (Array.isArray(manifest?.roads) ? manifest.roads : [])
    .filter((r) => r && typeof r.id === 'string' && r.id)
    .map((r) => ({ id: r.id, image: String(r.image || '') })),
);

/**
 * 某个目的地配哪条路：按 id 取个稳定的散列，同一个地方每次都是同一条路。
 */
export function roadForDestination(destinationId) {
  if (!TRAVEL_ROADS.length) return null;
  const id = String(destinationId || '');
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return TRAVEL_ROADS[(h >>> 0) % TRAVEL_ROADS.length];
}

/** 某个省里的目的地。 */
export function destinationsByProvince(province) {
  return TRAVEL_DESTINATIONS.filter((d) => d.province === province);
}

/**
 * 搜照片用的词。
 *
 * 先只搜这个地方本身：清单里的词还带着附近的景点（张家界那几条就带着天门山），
 * 一股脑丢进去搜出来的会是别处的照片。搜不到再退到清单里那些词。
 */
export function photoQueries(dest) {
  const name = String(dest?.name || '').trim();
  if (!name) return [];
  const province = String(dest?.province || '').trim();
  const list = [name, `${name} 风景`, `${name} 实景`];
  if (province && !name.includes(province)) list.push(`${province}${name}`);
  list.push(`${name} 古镇`);
  return [...new Set(list)];
}

/** 清单里有目的地的省份（按清单里的顺序）。 */
export function provinceNames() {
  const out = [];
  for (const d of TRAVEL_DESTINATIONS) {
    if (!out.includes(d.province)) out.push(d.province);
  }
  return out;
}

/** 某个省里所有目的地中，还没解锁的那些。 */
export function unvisitedDestinations(province, visited) {
  const list = destinationsByProvince(province);
  const done = new Set((visited?.[province]?.destinations || []));
  return list.filter((d) => !done.has(d.id));
}

/** 某个省里的景点是不是都解锁了。 */
export function provinceUnlocked(province, visited) {
  const list = destinationsByProvince(province);
  if (!list.length) return false;
  const done = new Set((visited?.[province]?.destinations || []));
  return list.every((d) => done.has(d.id));
}

/**
 * 在一个省里随机选一个地点：优先没去过的；
 * 该省全部解锁后，就从全省的景点里随机（复刻游玩）。
 */
export function pickDestination(province, visited, rng = Math.random) {
  const list = destinationsByProvince(province);
  if (!list.length) return null;
  const target = unvisitedDestinations(province, visited).length
    ? unvisitedDestinations(province, visited)
    : list;
  return target[Math.floor(rng() * target.length)];
}

/**
 * 出发去某个省：随机解锁那里的一个地点，并开始一趟行程。
 */
export function startTripByProvince(state, province, now, rng = Math.random) {
  const s = state || defaultTravelState(now);
  const dest = pickDestination(province, s.visited, rng);
  if (!dest) return { state: s, ok: false, reason: 'none' };
  const r = startTrip(s, dest.id, now);
  return { ...r, province };
}

/**
 * 盲盒出行：随机选一个省，再随机解锁那里的一个地点。
 */
export function startBlindBox(state, now, rng = Math.random) {
  const s = state || defaultTravelState(now);
  const names = provinceNames();
  if (!names.length) return { state: s, ok: false, reason: 'none' };
  const province = names[Math.floor(rng() * names.length)];
  return startTripByProvince(s, province, now, rng);
}

/** 新的旅游数据。 */
export function defaultTravelState(now) {
  const t = Number(now) || 0;
  return {
    /** 正在进行的旅行：{ destinationId, startedAt, endsAt, introIndex, ... }。 */
    active: null,
    /** 走过的行程。 */
    trips: [],
    /** 点亮的省：省名 → { count, at, destinations }。 */
    visited: {},
    /** 家在哪儿：{ mode, name, latitude, longitude }。mode 是 auto 或 manual。 */
    home: { mode: 'auto', name: '', latitude: null, longitude: null },
    /** 各目的地的经纬度缓存：id → { latitude, longitude }。 */
    geo: {},
    /** 路上拍到的照片：进背包的「照片」分类。 */
    photos: [],
    /** 旅行笔记。 */
    notes: [],
    /** 上次更新时间。 */
    updatedAt: t,
  };
}

/** 把读到的（可能损坏的）旅游数据规整成合法状态。 */
export function sanitizeTravelState(raw, now) {
  const base = defaultTravelState(now);
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base };

  const active = raw.active;
  if (active && typeof active === 'object' && destinationById(active.destinationId)) {
    const startedAt = Number(active.startedAt) || 0;
    out.active = {
      destinationId: String(active.destinationId),
      startedAt,
      endsAt: Number(active.endsAt) || startedAt + TRIP_DURATION_MS,
      introIndex: Math.max(0, Math.floor(Number(active.introIndex)) || 0),
      photoCount: Math.max(0, Math.floor(Number(active.photoCount)) || 0),
      quoteCount: Math.max(0, Math.floor(Number(active.quoteCount)) || 0),
      photoIds: (Array.isArray(active.photoIds) ? active.photoIds : []).map((id) => String(id)),
      /** 出发时就搜好的照片：{ url, source, title, at }，到点了才算找到。 */
      photoPlan: (Array.isArray(active.photoPlan) ? active.photoPlan : [])
        .map((p) => ({
          url: String(p?.url || ''),
          source: String(p?.source || ''),
          title: String(p?.title || ''),
          at: Number(p?.at) || 0,
        }))
        .filter((p) => p.url),
      lines: (Array.isArray(active.lines) ? active.lines : []).map((s) => String(s || '')).filter(Boolean),
      quotes: (Array.isArray(active.quotes) ? active.quotes : [])
        .map((q) => ({ text: String(q?.text || ''), source: String(q?.source || '') }))
        .filter((q) => q.text),
      plan: {
        lines: (Array.isArray(active.plan?.lines) ? active.plan.lines : [])
          .map((s) => String(s || ''))
          .filter(Boolean),
        quoteLeads: (Array.isArray(active.plan?.quoteLeads) ? active.plan.quoteLeads : [])
          .map((s) => String(s || ''))
          .filter(Boolean),
      },
      /** 路上捡到的小玩意。 */
      trinkets: (Array.isArray(active.trinkets) ? active.trinkets : [])
        .map((t) => ({
          id: String(t?.id || ''),
          label: String(t?.label || ''),
          place: String(t?.place || ''),
          word: String(t?.word || ''),
          image: String(t?.image || ''),
          at: Number(t?.at) || 0,
        }))
        .filter((t) => t.id),
    };
  }

  out.trips = (Array.isArray(raw.trips) ? raw.trips : [])
    .filter((t) => t && destinationById(t.destinationId))
    .map((t) => ({
      destinationId: String(t.destinationId),
      startedAt: Number(t.startedAt) || 0,
      endedAt: Number(t.endedAt) || 0,
      noteId: String(t.noteId || ''),
    }))
    .slice(-100);

  const visited = {};
  const known = new Set(provinceNames());
  for (const [province, v] of Object.entries(raw.visited && typeof raw.visited === 'object' ? raw.visited : {})) {
    if (!known.has(province)) continue;
    if (!v || typeof v !== 'object') continue;
    visited[String(province)] = {
      count: Math.max(1, Math.floor(Number(v.count)) || 1),
      at: Number(v.at) || 0,
      destinations: (Array.isArray(v.destinations) ? v.destinations : []).map((id) => String(id)),
    };
  }
  out.visited = visited;

  const home = raw.home && typeof raw.home === 'object' ? raw.home : {};
  out.home = {
    mode: home.mode === 'manual' ? 'manual' : 'auto',
    name: String(home.name || ''),
    latitude: Number.isFinite(Number(home.latitude)) ? Number(home.latitude) : null,
    longitude: Number.isFinite(Number(home.longitude)) ? Number(home.longitude) : null,
  };

  const geo = {};
  for (const [id, g] of Object.entries(raw.geo && typeof raw.geo === 'object' ? raw.geo : {})) {
    if (!destinationById(id) || !g || typeof g !== 'object') continue;
    const latitude = Number(g.latitude);
    const longitude = Number(g.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    geo[id] = { latitude, longitude };
  }
  out.geo = geo;

  out.notes = (Array.isArray(raw.notes) ? raw.notes : [])
    .filter((n) => n && destinationById(n.destinationId))
    .map((n) => ({
      id: String(n.id || ''),
      destinationId: String(n.destinationId),
      province: String(n.province || ''),
      name: String(n.name || ''),
      title: String(n.title || ''),
      text: String(n.text || ''),
      image: String(n.image || ''),
      photos: (Array.isArray(n.photos) ? n.photos : [])
        .map((p) => ({
          id: String(p?.id || ''),
          url: String(p?.url || ''),
          title: String(p?.title || ''),
        }))
        .filter((p) => p.url),
      quotes: (Array.isArray(n.quotes) ? n.quotes : [])
        .map((q) => ({ text: String(q?.text || ''), source: String(q?.source || '') }))
        .filter((q) => q.text),
      lines: (Array.isArray(n.lines) ? n.lines : []).map((s) => String(s || '')).filter(Boolean),
      /** 这一趟捡到的小玩意。 */
      trinkets: (Array.isArray(n.trinkets) ? n.trinkets : [])
        .map((t) => ({
          id: String(t?.id || ''),
          label: String(t?.label || ''),
          place: String(t?.place || ''),
          word: String(t?.word || ''),
          image: String(t?.image || ''),
          at: Number(t?.at) || 0,
        }))
        .filter((t) => t.id),
      at: Number(n.at) || 0,
    }))
    .filter((n) => n.id)
    .slice(-100);

  out.photos = (Array.isArray(raw.photos) ? raw.photos : [])
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({
      id: String(p.id || ''),
      url: String(p.url || ''),
      source: String(p.source || p.url || ''),
      title: String(p.title || ''),
      place: String(p.place || ''),
      province: String(p.province || ''),
      destinationId: String(p.destinationId || ''),
      at: Number(p.at) || 0,
    }))
    .filter((p) => p.id && p.url)
    .slice(-120);

  out.updatedAt = Number(raw.updatedAt) || base.updatedAt;
  return out;
}

/** 出发去一个地方。已经在路上就不给去。 */
export function startTrip(state, destinationId, now, duration = TRIP_DURATION_MS) {
  const s = state || defaultTravelState(now);
  if (s.active) return { state: s, ok: false, reason: 'busy' };
  const dest = destinationById(destinationId);
  if (!dest) return { state: s, ok: false, reason: 'unknown' };
  const t = Number(now) || 0;
  const span = Math.round(
    Math.min(MAX_TRIP_DURATION_MS, Math.max(MIN_TRIP_DURATION_MS, Number(duration) || TRIP_DURATION_MS)),
  );
  return {
    state: {
      ...s,
      active: {
        destinationId: dest.id,
        startedAt: t,
        endsAt: t + span,
        introIndex: 0,
        photoCount: 0,
        quoteCount: 0,
        photoIds: [],
        lines: [],
        quotes: [],
      },
    },
    ok: true,
    reason: '',
    destination: dest,
  };
}

/** 行程状态：还在路上吗、还剩多久、该说第几句了。 */
export function tripStatus(state, now) {
  const s = state || defaultTravelState(now);
  const active = s.active || null;
  if (!active) return { active: false };
  const t = Number(now) || 0;
  const dest = destinationById(active.destinationId);
  const elapsed = Math.max(0, t - active.startedAt);
  const total = Math.max(1, active.endsAt - active.startedAt);
  const schedule = tripSchedule(active);
  return {
    active: true,
    destinationId: active.destinationId,
    destination: dest,
    startedAt: active.startedAt,
    endsAt: active.endsAt,
    duration: total,
    remaining: Math.max(0, active.endsAt - t),
    ratio: Math.min(1, elapsed / total),
    introIndex: active.introIndex,
    /** 下一个该讲的时刻：已经过了就是「现在就该讲」。 */
    nextIntroAt: active.startedAt + (schedule.intro[active.introIndex] ?? 0),
  };
}

/** 该讲第几句了：讲过的都跳过。 */
export function pendingIntro(state, now) {
  const s = state || defaultTravelState(now);
  if (!s.active) return null;
  const t = Number(now) || 0;
  const offset = tripSchedule(s.active).intro[s.active.introIndex];
  if (offset === undefined) return null;
  if (t < s.active.startedAt + offset) return null;
  const dest = destinationById(s.active.destinationId);
  if (!dest) return null;
  // 出发时备好的台词优先；没有就用清单里写好的那几句。
  const planned = (s.active.plan?.lines || [])[s.active.introIndex];
  if (planned) return { index: s.active.introIndex, line: planned };
  if (!dest.intros.length) return null;
  return {
    index: s.active.introIndex,
    line: dest.intros[s.active.introIndex % dest.intros.length],
  };
}

/** 记下这句已经讲过了。 */
export function markIntroSpoken(state, index) {
  const s = state || defaultTravelState(0);
  if (!s.active) return s;
  return {
    ...s,
    active: { ...s.active, introIndex: Math.max(s.active.introIndex, index + 1) },
  };
}

/** 记下路上说过的一句：回头写笔记时用。 */
export function recordLine(state, line) {
  const s = state || defaultTravelState(0);
  if (!s.active) return s;
  const text = String(line || '').trim();
  if (!text) return s;
  return { ...s, active: { ...s.active, lines: [...(s.active.lines || []), text] } };
}

/** 该找到照片了吗：到点了就把计划里的那张算作找到了。 */
export function pendingPhoto(state, now) {
  const s = state || defaultTravelState(now);
  const a = s.active;
  if (!a) return null;
  const plan = Array.isArray(a.photoPlan) ? a.photoPlan : [];
  const index = a.photoCount || 0;
  if (index >= plan.length) return null;
  const entry = plan[index];
  if (now < entry.at) return null;
  return entry;
}

/** 记下拍到的照片：进背包的「照片」分类。 */
export function recordPhoto(state, photo) {
  const s = state || defaultTravelState(0);
  if (!s.active || !photo?.url) return s;
  const entry = {
    id: String(photo.id || `p-${s.active.startedAt}-${s.active.photoCount || 0}`),
    url: String(photo.url),
    source: String(photo.source || photo.url),
    title: String(photo.title || ''),
    place: String(photo.place || ''),
    province: String(photo.province || ''),
    destinationId: String(s.active.destinationId),
    at: Number(photo.at) || s.active.startedAt,
  };
  return {
    ...s,
    photos: [...(s.photos || []), entry],
    active: {
      ...s.active,
      photoCount: (s.active.photoCount || 0) + 1,
      photoIds: [...(s.active.photoIds || []), entry.id],
    },
  };
}

/**
 * 把计划里剩下的照片都算作找到了。
 *
 * 旅行正常走完时用：还没到点的那些，到家前也翻出来了。
 */
export function revealAllPhotos(state) {
  const s = state || defaultTravelState(0);
  const a = s.active;
  if (!a) return s;
  const plan = Array.isArray(a.photoPlan) ? a.photoPlan : [];
  const dest = destinationById(a.destinationId);
  let cur = s;
  for (let i = a.photoCount || 0; i < plan.length; i += 1) {
    const e = plan[i];
    cur = recordPhoto(cur, {
      id: `tp-${a.destinationId}-${e.at}`,
      url: e.url,
      source: e.source,
      title: e.title,
      place: dest?.name || '',
      province: dest?.province || '',
      at: e.at,
    });
  }
  return cur;
}

/** 该摘句了吗：到点就记一句当地的名句。 */
export function pendingQuote(state, now) {
  const s = state || defaultTravelState(now);
  const a = s.active;
  if (!a) return null;
  const due = tripSchedule(a).quote.filter((o) => now >= a.startedAt + o).length;
  if ((a.quoteCount || 0) >= due) return null;
  const dest = destinationById(a.destinationId);
  if (!dest || !dest.quotes.length) return null;
  const quote = dest.quotes[(a.quoteCount || 0) % dest.quotes.length];
  const said = (a.quotes || []).some((q) => q.text === quote.text);
  if (said) return null;
  const lead = (a.plan?.quoteLeads || [])[a.quoteCount || 0] || '忽然想起一句：';
  return { index: a.quoteCount || 0, quote, lead };
}

/** 记下一句当地的名句。 */
export function recordQuote(state, quote) {
  const s = state || defaultTravelState(0);
  if (!s.active || !quote?.text) return s;
  return {
    ...s,
    active: {
      ...s.active,
      quoteCount: (s.active.quoteCount || 0) + 1,
      quotes: [
        ...(s.active.quotes || []),
        { text: String(quote.text), source: String(quote.source || '') },
      ],
    },
  };
}

/** 该捡小玩意了吗：到点就捡一件带回来。 */
export function pendingTrinket(state, now) {
  const s = state || defaultTravelState(0);
  const a = s.active;
  if (!a) return null;
  const due = tripSchedule(a).trinket.filter((o) => now >= a.startedAt + o).length;
  if ((a.trinkets || []).length >= due) return null;
  return { index: (a.trinkets || []).length };
}

/** 记下捡到的小玩意：进背包，也留在这趟行程里。 */
export function recordTrinket(state, trinket) {
  const s = state || defaultTravelState(0);
  if (!s.active || !trinket?.id) return s;
  return {
    ...s,
    active: {
      ...s.active,
      trinkets: [
        ...(s.active.trinkets || []),
        {
          id: String(trinket.id),
          label: String(trinket.label || ''),
          place: String(trinket.place || ''),
          word: String(trinket.word || ''),
          image: String(trinket.image || ''),
          at: Number(trinket.at) || s.active.startedAt,
        },
      ],
    },
  };
}

/**
 * 旅行结束：记下这一趟，点亮省份，留下笔记。
 *
 * `note` 是写好的那篇笔记（没有就只记行程）。
 */
export function finishTrip(state, now, note = null, options = {}) {
  const s = state || defaultTravelState(now);
  if (!s.active) return { state: s, note: null };
  const t = Number(now) || 0;
  const dest = destinationById(s.active.destinationId);
  if (!dest) return { state: { ...s, active: null }, note: null };
  const lightMap = options.lightMap !== false;

  const trip = {
    destinationId: dest.id,
    startedAt: s.active.startedAt,
    endedAt: t,
    noteId: note?.id || '',
  };
  const prev = s.visited[dest.province] || { count: 0, at: 0, destinations: [] };
  const visited = lightMap
    ? {
        ...s.visited,
        [dest.province]: {
          count: prev.count + 1,
          at: t,
          destinations: [...new Set([...prev.destinations, dest.id])],
        },
      }
    : s.visited;
  const notes = note ? [...s.notes, note] : s.notes;
  return {
    state: {
      ...s,
      active: null,
      trips: [...s.trips, trip].slice(-100),
      visited,
      notes,
      updatedAt: t,
    },
    note: note || null,
  };
}

/** 这个省的景点收齐了没有。 */
export function provinceComplete(state, province) {
  const list = TRAVEL_DESTINATIONS.filter((d) => d.province === province);
  if (!list.length) return false;
  const done = new Set(state?.visited?.[province]?.destinations || []);
  return list.every((d) => done.has(d.id));
}

/** 收齐了的省有几个。 */
export function completeProvinceCount(state) {
  return provinceNames().filter((p) => provinceComplete(state, p)).length;
}

/** 背包里的笔记：分类是 note。 */
export function travelNoteItems(state) {
  const s = state || defaultTravelState(0);
  return (s.notes || []).map((n) => ({
    key: `note:${n.id}`,
    id: n.id,
    category: 'note',
    label: n.title || n.name || '旅行笔记',
    word: n.text || '',
    place: n.province || '',
    image: n.image || '',
    /** 这一趟拍到的照片墙。 */
    photos: (n.photos || []).map((p) => ({ ...p })),
    /** 这一趟摘下的名句。 */
    quotes: (n.quotes || []).map((q) => ({ ...q })),
    /** 这一趟捡到的小玩意。 */
    trinkets: (n.trinkets || []).map((t) => ({ ...t })),
    /** 路上说过的那几句。 */
    lines: (n.lines || []).slice(),
    cover: '',
    media: '',
    mediaType: '',
    video: '',
    reverseVideo: '',
    poster: '',
    unlocked: true,
    unlockedAt: n.at || 0,
  }));
}

/** 背包里的照片：路上拍到的那些，分类是 photo。 */
export function travelPhotoItems(state) {
  const s = state || defaultTravelState(0);
  return (s.photos || []).map((p) => ({
    key: `photo:${p.id}`,
    id: p.id,
    category: 'photo',
    label: p.place ? `${p.place}的照片` : '旅行照片',
    word: p.title || '',
    place: p.province || '',
    image: p.url || '',
    cover: '',
    media: '',
    mediaType: '',
    video: '',
    reverseVideo: '',
    poster: '',
    unlocked: true,
    unlockedAt: p.at || 0,
  }));
}
