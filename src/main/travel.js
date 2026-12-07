/**
 * 旅游系统的运行时：出发、路上讲两句、回来写笔记。
 *
 * 状态放在成长存档的 `travel` 字段里（笔记要进背包，笔记得跟背包在一处）。
 * 这个模块不引 electron 的窗口相关部分，单元测试能直接跑。
 */

import { chatCompletionWithProbe } from './assistant/llm/openai.js';
import { LLM_BASE_URLS } from '../shared/assistant.js';
import { findPhotos, savePhotoFile } from './travelPhoto.js';
import * as travelFacts from './travelFacts.js';
import { addFoundTrinket } from '../shared/affection.js';
import { TRINKETS } from '../shared/trinkets.js';
import {
  completeProvinceCount,
  defaultTravelState,
  destinationById,
  roadForDestination,
  TRAVEL_ROADS,
  distanceKm,
  finishTrip,
  markIntroSpoken,
  pendingIntro,
  pendingPhoto,
  pendingQuote,
  pickDestination,
  photoQueries,
  photoSchedule,
  pendingTrinket,
  provinceNames,
  recordLine,
  recordPhoto,
  recordQuote,
  recordTrinket,
  revealAllPhotos,
  startTrip,
  TRAVEL_DESTINATIONS,
  tripDurationMs,
  tripStatus,
  INTRO_OFFSETS,
  PHOTO_COUNT,
  QUOTE_OFFSETS,
  TRIP_AFFECTION,
  TRIP_AFFECTION_EARLY,
  TRIP_DURATION_MS,
  TRIP_EXP,
  TRIP_EXP_EARLY,
  tripWorthNote,
} from '../shared/travel.js';
import * as travelGeo from './travelGeo.js';

/** 心跳：一分钟一次。 */
const TICK_MS = 60 * 1000;

/** 写笔记那一次调模型的超时。 */
const LLM_TIMEOUT_MS = 60 * 1000;

/** 备台词那一次调模型的超时。 */
const PLAN_TIMEOUT_MS = 30 * 1000;

/** 笔记的正文长度：模型照着这个写。 */
const NOTE_LENGTH = 260;

/** 备台词的提示词：一趟只花一次调用。 */
function planPrompt(dest, duration = TRIP_DURATION_MS) {
  const minutes = Math.round((Number(duration) || TRIP_DURATION_MS) / 60000);
  const span =
    minutes >= 60
      ? `${Math.floor(minutes / 60)} 小时${minutes % 60 ? ` ${minutes % 60} 分钟` : ''}`
      : `${minutes} 分钟`;
  return [
    `你正在去${dest.province}的${dest.name}的路上，这趟大概${span}，主人还在家里。`,
    `关于这个地方：${dest.brief}`,
    '',
    `请写 ${INTRO_OFFSETS.length} 句路上随手发给主人的话，每句 20~45 字：像聊天，不要像景点介绍，可以写你看到的、想到的、想问主人的。`,
    `再写 ${QUOTE_OFFSETS.length} 句引出当地名句的开头，每句 15 字以内，后面会接上名句原文，像突然想起。`,
    '用 JSON 回答：{"lines":["…"],"quoteLeads":["…"]}，不要解释。',
  ].join('\n');
}

/** 从模型的回复里取出台词。取不到就返回 null。 */
export function parsePlan(raw, dest) {
  const text = String(raw || '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let obj = null;
  try {
    obj = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  const lines = (Array.isArray(obj?.lines) ? obj.lines : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .slice(0, INTRO_OFFSETS.length);
  if (!lines.length) return null;
  const quoteLeads = (Array.isArray(obj?.quoteLeads) ? obj.quoteLeads : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .slice(0, QUOTE_OFFSETS.length);
  return { lines, quoteLeads };
}

/** 没有模型时的台词：清单里那几句，前面套一句交代来路的。 */
function fallbackPlan(dest) {
  const leads = [
    `刚到${dest.name}，`,
    '我在这边转了转，',
    '路上又碰上点新鲜事，',
    '快到了，',
  ];
  const lines = INTRO_OFFSETS.map((_, i) => {
    const intro = dest.intros.length ? dest.intros[i % dest.intros.length] : dest.brief;
    return `${leads[i % leads.length]}${intro}`;
  });
  const quoteLeads = ['忽然想起一句：', '这里有句话我记着：'];
  return { lines, quoteLeads: quoteLeads.slice(0, QUOTE_OFFSETS.length) };
}


/** 笔记的正文提示词。短——这一趟只花一次调用。 */
function notePrompt(dest, facts, lines) {
  const head = [`目的地：${dest.province}·${dest.name}`, `简介：${dest.brief}`];
  if (facts?.extract) head.push(`参考资料（${facts.source || ''}）：${facts.extract}`);
  if (lines?.length) head.push(`路上记下的几件事：${lines.join('；')}`);
  return [
    head.join('\n'),
    '',
    `你是 Miya，一个二次元少女助手。你刚从${dest.province}的${dest.name}旅行回来。`,
    `用第一人称写一段${NOTE_LENGTH}字左右的旅行笔记：写你看到什么、闻到什么、心情如何。`,
    '正文里不要引用古诗原文，不要分点。',
    '第一行写标题（不超过 12 个字），空一行后写正文。只输出这两部分，不要解释，不要 markdown 标题符号。',
  ].join('\n');
}

/** 从模型的回复里拆出标题与正文。 */
export function parseNote(raw, dest) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const [first, ...rest] = text.split('\n');
  let title = first.replace(/^[#*\s]+/, '').trim();
  let body = rest.join('\n').trim();
  if (!body) {
    // 模型没空行：把第一行当标题，剩下的当正文（没有就整段当正文）。
    body = title;
    title = '';
  }
  if (!title) title = `${dest.name}的旅行笔记`;
  if (title.length > 20) title = title.slice(0, 20);
  return { title, text: body };
}

/**
 * 旅游系统的运行时。
 *
 * 依赖都是外面塞进来的：成长存档的读写、说话、模型配置。
 * 这样单元测试不用起 electron。
 */
export function createTravel(opts = {}) {
  const userDataDir = opts.userDataDir || '';
  const now = typeof opts.now === 'function' ? opts.now : () => Date.now();
  const isEnabled = typeof opts.isEnabled === 'function' ? opts.isEnabled : () => true;
  const getState = typeof opts.getState === 'function' ? opts.getState : () => ({ travel: null });
  const updateState = typeof opts.updateState === 'function' ? opts.updateState : async () => {};
  const addExp = typeof opts.addExp === 'function' ? opts.addExp : async () => {};
  const grantAffection =
    typeof opts.grantAffection === 'function' ? opts.grantAffection : async () => {};
  const say = typeof opts.say === 'function' ? opts.say : () => {};
  const getLlmConfig = typeof opts.getLlmConfig === 'function' ? opts.getLlmConfig : async () => null;
  const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : fetch;
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;

  let timer = null;
  /** 正在收尾的那一趟：别重复收。 */
  let finishing = false;
  /** 这一趟的照片搜好了没有。 */
  let photosReady = Promise.resolve();
  /** 自动定位失败过：这一阵子不再试了。 */
  let homeLookupFailed = false;

  /** 当前存档里的旅游状态。 */
  function travelState() {
    const s = getState();
    return s?.travel || defaultTravelState(now());
  }

  /** 改旅游状态：整个存档换新的。 */
  async function patchTravel(fn) {
    await updateState((s) => {
      const travel = fn(s?.travel || defaultTravelState(now()));
      return { ...s, travel };
    });
  }

  /**
   * 把家查出来：自动按 IP 查，手动按地名查。
   *
   * 这一步在后台做，不挡出发——出发时只用手头已经有的坐标。
   */
  async function refreshHome() {
    const s = travelState();
    const home = s.home || { mode: 'auto', name: '', latitude: null, longitude: null };
    if (Number.isFinite(home.latitude) && Number.isFinite(home.longitude)) return home;
    if (home.mode !== 'manual' && homeLookupFailed) return null;
    let hit = null;
    try {
      hit =
        home.mode === 'manual'
          ? await travelGeo.geocodePlace(home.name, fetchImpl)
          : await travelGeo.autoLocate(fetchImpl);
    } catch {
      hit = null;
    }
    if (home.mode !== 'manual' && !hit) homeLookupFailed = true;
    if (!hit) return null;
    const next = {
      ...home,
      name: hit.name || home.name,
      latitude: hit.latitude,
      longitude: hit.longitude,
    };
    await patchTravel((cur) => ({ ...cur, home: next }));
    return next;
  }

  /** 目的地的经纬度：查过一次就记住。 */
  async function resolveGeo(dest) {
    const cached = travelState().geo?.[dest.id];
    if (cached) return cached;
    const hit =
      (await travelGeo.geocodePlace(dest.name, fetchImpl)) ||
      (await travelGeo.geocodePlace(`${dest.province}${dest.name}`, fetchImpl));
    if (!hit) return null;
    const entry = { latitude: hit.latitude, longitude: hit.longitude };
    await patchTravel((cur) => ({ ...cur, geo: { ...(cur.geo || {}), [dest.id]: entry } }));
    return entry;
  }

  /** 这趟待多久：看离家多远。查不到就按基准的两小时。 */
  async function resolveDuration(dest) {
    const home = travelState().home;
    if (!home || !Number.isFinite(home.latitude) || !Number.isFinite(home.longitude)) {
      return TRIP_DURATION_MS;
    }
    const geo = await resolveGeo(dest);
    if (!geo) return TRIP_DURATION_MS;
    const km = distanceKm(home, geo);
    if (!Number.isFinite(km)) return TRIP_DURATION_MS;
    return tripDurationMs(km);
  }

  /**
   * 出发前备好一路的台词：模型写四句，外加引出名句的开头。
   *
   * 模型不在线就用清单里的句子拼，保证路上总有话说。
   */
  async function planTrip(destinationId, dest, duration = TRIP_DURATION_MS) {
    let plan = null;
    try {
      const cfg = await getLlmConfig();
      if (cfg?.apiKey && cfg?.model) {
        const res = await chatCompletionWithProbe(
          {
            apiKey: cfg.apiKey,
            model: cfg.model,
            messages: [
              {
                role: 'system',
                content: '你是一个二次元少女助手，说话简短、具体、有画面感，像在跟主人发消息。',
              },
              { role: 'user', content: planPrompt(dest, duration) },
            ],
            temperature: 0.9,
            maxTokens: 600,
          },
          { fetchImpl, baseUrls: cfg.baseUrls || LLM_BASE_URLS, timeoutMs: PLAN_TIMEOUT_MS },
        );
        plan = parsePlan(res?.text, dest);
      }
    } catch {
      plan = null;
    }
    const finalPlan = plan || fallbackPlan(dest);
    await patchTravel((s) =>
      s.active && s.active.destinationId === destinationId
        ? { ...s, active: { ...s.active, plan: finalPlan } }
        : s,
    );
    return finalPlan;
  }

  /** 出发。 */
  async function start(destinationId, province = '') {
    if (!isEnabled()) return { ok: false, reason: 'disabled' };
    const dest = destinationById(destinationId);
    if (!dest) return { ok: false, reason: 'unknown' };
    const t = now();
    const duration = await resolveDuration(dest);
    const r = startTrip(travelState(), dest.id, t, duration);
    if (!r.ok) return { ok: false, reason: r.reason };
    await patchTravel((s) => r.state);
    say(`出发啦，去${dest.province}的${dest.name}。`, { emotion: 'happy' });
    void planTrip(dest.id, dest, duration).catch(() => {});
    photosReady = prefetchPhotos(dest, t, duration).catch(() => {});
    return { ok: true, reason: '', destination: dest, province };
  }

  /** 出发去某个省：随机解锁那里的一个地点。 */
  async function startByProvince(province) {
    if (!isEnabled()) return { ok: false, reason: 'disabled' };
    const dest = pickDestination(province, travelState().visited, rng);
    if (!dest) return { ok: false, reason: 'none' };
    return start(dest.id, province);
  }

  /** 盲盒出行：随机选一个省，随机解锁那里的一个地点。 */
  async function startBlindBox() {
    if (!isEnabled()) return { ok: false, reason: 'disabled' };
    const names = provinceNames();
    if (!names.length) return { ok: false, reason: 'none' };
    const province = names[Math.floor(rng() * names.length) % names.length];
    return startByProvince(province);
  }

  /** 家：现在记着的地方，以及它是怎么来的。 */
  function homeView() {
    const home = travelState().home || { mode: 'auto', name: '', latitude: null, longitude: null };
    return { ...home };
  }

  /**
   * 改家：自动定位，或者手动写个地名。
   *
   * 手动写的地名查得到就立刻记下经纬度；查不到就只留名字。
   */
  async function setHome({ mode = 'auto', name = '' } = {}) {
    const next = {
      mode: mode === 'manual' ? 'manual' : 'auto',
      name: String(name || '').trim(),
      latitude: null,
      longitude: null,
    };
    if (next.mode === 'auto') homeLookupFailed = false;
    await patchTravel((cur) => ({ ...cur, home: next }));
    const found = await refreshHome();
    return { ...(found || next) };
  }

  /**
   * 出发时就把这一路的照片搜好、下载好。
   *
   * 搜到的每一张都定好「什么时候找到」：路上到了那个点，这张就算翻出来了。
   */
  async function prefetchPhotos(dest, startedAt, duration = TRIP_DURATION_MS) {
    if (!userDataDir) return;
    try {
      const s = travelState();
      const photos = await findPhotos(fetchImpl, photoQueries(dest), dest.name, {
        count: PHOTO_COUNT,
        exclude: usedPhotoUrls(s, dest.id),
        rng,
      });
      if (!photos.length) return;
      const offsets = photoSchedule(photos.length, rng, duration);
      const plan = [];
      for (let i = 0; i < photos.length; i += 1) {
        const p = photos[i];
        const url = await savePhotoFile(
          userDataDir,
          `${dest.id}-${startedAt}-${i}`,
          p.buf,
          p.contentType,
        );
        plan.push({ url, source: p.source, title: p.title, at: startedAt + offsets[i] });
      }
      await patchTravel((cur) =>
        cur.active && cur.active.destinationId === dest.id
          ? { ...cur, active: { ...cur.active, photoPlan: plan } }
          : cur,
      );
    } catch {
      // 搜不到照片就算了：这一趟没有照片墙。
    }
  }

  /** 路上讲一句当地的事：讲过的这一句也记下来，回头写笔记用。 */
  async function speakIntro() {
    const s = travelState();
    const intro = pendingIntro(s, now());
    if (!intro) return;
    await patchTravel((cur) => markIntroSpoken(cur, intro.index));
    await patchTravel((cur) => recordLine(cur, intro.line));
    say(intro.line, { emotion: 'neutral' });
  }

  /** 路上摘一句当地的名句：念出来，也记进这一趟。 */
  async function collectQuote() {
    const s = travelState();
    const pending = pendingQuote(s, now());
    if (!pending) return;
    await patchTravel((cur) => recordQuote(cur, pending.quote));
    say(`${pending.lead}${pending.quote.text}`, { emotion: 'neutral' });
  }

  /** 这个地方已经拍过的照片地址：这些图不再重复拍。 */
  function usedPhotoUrls(state, destinationId) {
    const out = new Set();
    for (const p of state?.photos || []) {
      if (p.destinationId && p.destinationId !== destinationId) continue;
      if (p.url) out.add(p.url);
      if (p.source) out.add(p.source);
    }
    return [...out];
  }

  /** 路上翻出一张照片：到点了就把计划里的那张算作找到了。 */
  async function collectPhoto() {
    const s = travelState();
    const pending = pendingPhoto(s, now());
    if (!pending) return;
    const dest = destinationById(s.active.destinationId);
    if (!dest) return;
    await patchTravel((cur) =>
      recordPhoto(cur, {
        id: `tp-${dest.id}-${pending.at}`,
        url: pending.url,
        source: pending.source,
        title: pending.title,
        place: dest.name,
        province: dest.province,
        at: pending.at,
      }),
    );
  }

  /**
   * 路上捡一件小玩意：进背包的「小玩意」，也记进这一趟的手账。
   *
   * 小玩意有两种来路：在家翻出来的，和旅行路上捡的。
   * 捡到的还没被别人捡走，才轮得到她。
   */
  async function collectTrinket() {
    const s = travelState();
    const pending = pendingTrinket(s, now());
    if (!pending) return;
    const dest = destinationById(s.active.destinationId);
    if (!dest) return;
    const found = new Set((getState()?.affection?.found || []).map((f) => f.id));
    const pool = TRINKETS.filter((t) => !found.has(t.id));
    if (!pool.length) return;
    const pick = pool[Math.floor(rng() * pool.length) % pool.length];
    const at = now();
    const entry = {
      id: pick.id,
      label: pick.label,
      place: dest.name,
      word: `在${dest.name}捡到的${pick.label}。`,
      image: pick.image,
      at,
    };
    await updateState((st) => {
      const withTrinket = addFoundTrinket(st, pick.id, at, dest.name, entry.word);
      const travel = withTrinket.travel || defaultTravelState(at);
      return { ...withTrinket, travel: recordTrinket(travel, entry) };
    });
    await patchTravel((cur) => recordLine(cur, `在${dest.name}捡到了${pick.label}。`));
    say(`在${dest.name}捡到了${pick.label}。`, { emotion: 'happy' });
  }

  /**
   * 收尾：查资料、写成笔记、点亮省份。
   *
   * 查不到资料也要留下笔记——笔记正文退回目的地简介，
   * 标题用「××的旅行笔记」。
   */
  async function finish() {
    if (finishing) return;
    finishing = true;
    const s = travelState();
    if (!s.active) {
      finishing = false;
      return;
    }
    const dest = destinationById(s.active.destinationId);
    if (!dest) {
      await patchTravel((cur) => finishTrip(cur, now(), null).state);
      finishing = false;
      return;
    }
    const lines = [...(s.active.lines || [])];
    const quotes = (s.active.quotes || []).map((q) => ({ ...q }));
    const trinkets = (s.active.trinkets || []).map((t) => ({ ...t }));
    const worth = tripWorthNote(s, now());

    let facts = null;
    if (worth) facts = await travelFacts.fetchFacts(fetchImpl, dest);
    // 还没到点的那些照片，到家前也翻出来了。
    await patchTravel((cur) => revealAllPhotos(cur));
    const cur = travelState();
    const photos2 = (cur.photos || []).filter((p) => (cur.active?.photoIds || []).includes(p.id));

    let note = null;
    if (worth) {
      try {
        const cfg = await getLlmConfig();
        if (cfg?.apiKey && cfg?.model) {
          const res = await chatCompletionWithProbe(
            {
              apiKey: cfg.apiKey,
              model: cfg.model,
              messages: [
                { role: 'system', content: '你是一个二次元少女助手，说话简短、具体、有画面感。' },
                { role: 'user', content: notePrompt(dest, facts, lines) },
              ],
              temperature: 0.8,
              maxTokens: 700,
            },
            { fetchImpl, baseUrls: cfg.baseUrls || LLM_BASE_URLS, timeoutMs: LLM_TIMEOUT_MS },
          );
          note = parseNote(res?.text, dest);
        }
      } catch {
        note = null;
      }
      if (!note) note = { title: `${dest.name}的旅行笔记`, text: dest.brief };
    }

    const entry = note
      ? {
          id: `n-${dest.id}-${now()}`,
          destinationId: dest.id,
          province: dest.province,
          name: dest.name,
          title: note.title,
          text: note.text,
          image: dest.image,
          photos: photos2.map((p) => ({ id: p.id, url: p.url, title: p.title })),
          quotes,
          lines,
          trinkets,
          at: now(),
        }
      : null;
    await patchTravel((cur) => finishTrip(cur, now(), entry).state);
    await addExp(TRIP_EXP);
    await grantAffection(TRIP_AFFECTION);
    say(
      entry ? `从${dest.name}回来了，带回来一篇笔记。` : `从${dest.name}回来了。`,
      { emotion: 'happy' },
    );
    finishing = false;
  }

  /**
   * 中途结束：提前回家。
   *
   * 待够半小时才有笔记（写的是路上真正说过的话），经验与好感度只给一半。
   */
  async function cancel() {
    if (finishing) return { ok: false, reason: 'busy' };
    const s = travelState();
    if (!s.active) return { ok: false, reason: 'none' };
    const dest = destinationById(s.active.destinationId);
    if (!dest) {
      await patchTravel((cur) => finishTrip(cur, now(), null).state);
      return { ok: false, reason: 'unknown' };
    }
    const lines = [...(s.active.lines || [])];
    const quotes = (s.active.quotes || []).map((q) => ({ ...q }));
    const photos = (s.photos || [])
      .filter((p) => (s.active.photoIds || []).includes(p.id))
      .map((p) => ({ id: p.id, url: p.url, title: p.title }));
    const trinkets = (s.active.trinkets || []).map((t) => ({ ...t }));
    const entry = tripWorthNote(s, now())
      ? {
          id: `n-${dest.id}-${now()}`,
          destinationId: dest.id,
          province: dest.province,
          name: dest.name,
          title: `${dest.name}的旅行笔记`,
          text: lines.length ? lines.join(' ') : dest.brief,
          image: dest.image,
          photos,
          quotes,
          lines,
          trinkets,
          at: now(),
        }
      : null;
    // 提前回家：这趟不算去过，地图上不点亮这个省。
    await patchTravel((cur) => finishTrip(cur, now(), entry, { lightMap: false }).state);
    await addExp(TRIP_EXP_EARLY);
    await grantAffection(TRIP_AFFECTION_EARLY);
    say(
      entry ? '我先回来啦～路上拍到的东西都记在笔记里了。' : '我先回来啦～这趟没待够，没写笔记。',
      { emotion: 'happy' },
    );
    return { ok: true, reason: '', destination: dest };
  }

  /** 心跳：讲一句、摘一句、拍一张、看一眼有没有到点。 */
  async function tick() {
    if (!isEnabled()) return;
    const s = travelState();
    if (!s.active) return;
    await speakIntro();
    await collectQuote();
    await collectPhoto();
    await collectTrinket();
    const status = tripStatus(travelState(), now());
    if (status.active && status.remaining <= 0) await finish();
  }

  /** 给界面看的：目的地、行程、点亮了的省、笔记。 */
  function view() {
    const s = travelState();
    const status = tripStatus(s, now());
    return {
      destinations: TRAVEL_DESTINATIONS.map((d) => ({ ...d })),
      roads: TRAVEL_ROADS.map((r) => ({ ...r })),
      provinces: provinceNames().map((name) => ({
        name,
        visited: Boolean(s.visited?.[name]),
        count: s.visited?.[name]?.count || 0,
      })),
      trip: status.active
        ? {
            destinationId: status.destinationId,
            province: status.destination?.province || '',
            name: status.destination?.name || '',
            image: status.destination?.image || '',
            /** 脚下这条路：按目的地定，同一个地方每次都是同一条。 */
            road: roadForDestination(status.destinationId)?.image || '',
            startedAt: status.startedAt,
            endsAt: status.endsAt,
            remaining: status.remaining,
            ratio: status.ratio,
            nextIntroAt: status.nextIntroAt,
            /** 这一路上拍到的照片。 */
            photos: (s.photos || [])
              .filter((p) => (s.active?.photoIds || []).includes(p.id))
              .map((p) => ({ id: p.id, url: p.url, title: p.title })),
            /** 这一路上记下的名句。 */
            quotes: (s.active?.quotes || []).map((q) => ({ ...q })),
            /** 这一路上说过的那几句。 */
            lines: (s.active?.lines || []).slice(),
          }
        : null,
      visited: { ...(s.visited || {}) },
      stats: {
        /** 点亮省份：只算景点收齐了的省。 */
        provinces: completeProvinceCount(s),
        trips: (s.trips || []).length,
        notes: (s.notes || []).length,
        photos: (s.photos || []).length,
      },
      notes: (s.notes || []).map((n) => ({ ...n })),
    };
  }

  function startTimer() {
    if (timer) return;
    timer = setInterval(() => {
      tick().catch((err) => console.warn('[miya] 旅游结算失败：', err?.message));
    }, TICK_MS);
    if (typeof timer.unref === 'function') timer.unref();
  }

  function stopTimer() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  return {
    view,
    start,
    startByProvince,
    startBlindBox,
    home: homeView,
    setHome,
    refreshHome,
    photosReady: () => photosReady,
    tick,
    finish,
    cancel,
    startTimer,
    stopTimer,
    dispose: stopTimer,
  };
}
