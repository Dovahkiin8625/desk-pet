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

/** 一趟旅行的时长：两个小时。 */
export const TRIP_DURATION_MS = 2 * 60 * 60 * 1000;

/** 路上讲几句：这些时刻（从出发算起）各说一句当地的事。 */
export const INTRO_OFFSETS = Object.freeze([8, 42, 78, 112].map((m) => m * 60 * 1000));

/** 一次旅行挣多少经验。 */
export const TRIP_EXP = 120;

/** 一次旅行攒多少好感度。 */
export const TRIP_AFFECTION = 20;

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
      keywords: String(d.keywords || ''),
      image: String(d.image || ''),
    })),
);

/** 按 id 找一个目的地。 */
export function destinationById(id) {
  return TRAVEL_DESTINATIONS.find((d) => d.id === id) || null;
}

/** 某个省里的目的地。 */
export function destinationsByProvince(province) {
  return TRAVEL_DESTINATIONS.filter((d) => d.province === province);
}

/** 清单里有目的地的省份（按清单里的顺序）。 */
export function provinceNames() {
  const out = [];
  for (const d of TRAVEL_DESTINATIONS) {
    if (!out.includes(d.province)) out.push(d.province);
  }
  return out;
}

/** 新的旅游数据。 */
export function defaultTravelState(now) {
  const t = Number(now) || 0;
  return {
    /** 正在进行的旅行：{ destinationId, startedAt, endsAt, introIndex }。 */
    active: null,
    /** 走过的行程。 */
    trips: [],
    /** 点亮的省：省名 → { count, at, destinations }。 */
    visited: {},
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
      photo: String(n.photo || ''),
      at: Number(n.at) || 0,
    }))
    .filter((n) => n.id)
    .slice(-100);

  out.updatedAt = Number(raw.updatedAt) || base.updatedAt;
  return out;
}

/** 出发去一个地方。已经在路上就不给去。 */
export function startTrip(state, destinationId, now) {
  const s = state || defaultTravelState(now);
  if (s.active) return { state: s, ok: false, reason: 'busy' };
  const dest = destinationById(destinationId);
  if (!dest) return { state: s, ok: false, reason: 'unknown' };
  const t = Number(now) || 0;
  return {
    state: {
      ...s,
      active: {
        destinationId: dest.id,
        startedAt: t,
        endsAt: t + TRIP_DURATION_MS,
        introIndex: 0,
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
  return {
    active: true,
    destinationId: active.destinationId,
    destination: dest,
    startedAt: active.startedAt,
    endsAt: active.endsAt,
    remaining: Math.max(0, active.endsAt - t),
    ratio: Math.min(1, elapsed / total),
    introIndex: active.introIndex,
    /** 下一个该讲的时刻：已经过了就是「现在就该讲」。 */
    nextIntroAt: active.startedAt + (INTRO_OFFSETS[active.introIndex] ?? 0),
  };
}

/** 该讲第几句了：讲过的都跳过。 */
export function pendingIntro(state, now) {
  const s = state || defaultTravelState(now);
  if (!s.active) return null;
  const t = Number(now) || 0;
  const offset = INTRO_OFFSETS[s.active.introIndex];
  if (offset === undefined) return null;
  if (t < s.active.startedAt + offset) return null;
  const dest = destinationById(s.active.destinationId);
  if (!dest || !dest.intros.length) return null;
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

/**
 * 旅行结束：记下这一趟，点亮省份，留下笔记。
 *
 * `note` 是写好的那篇笔记（没有就只记行程）。
 */
export function finishTrip(state, now, note = null) {
  const s = state || defaultTravelState(now);
  if (!s.active) return { state: s, note: null };
  const t = Number(now) || 0;
  const dest = destinationById(s.active.destinationId);
  if (!dest) return { state: { ...s, active: null }, note: null };

  const trip = {
    destinationId: dest.id,
    startedAt: s.active.startedAt,
    endedAt: t,
    noteId: note?.id || '',
  };
  const prev = s.visited[dest.province] || { count: 0, at: 0, destinations: [] };
  const visited = {
    ...s.visited,
    [dest.province]: {
      count: prev.count + 1,
      at: t,
      destinations: [...new Set([...prev.destinations, dest.id])],
    },
  };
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
    /** 联网抓来的当地照片（没有就是空串）。 */
    photo: n.photo || '',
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
