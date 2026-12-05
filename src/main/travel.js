/**
 * 旅游系统的运行时：出发、路上讲两句、回来写笔记。
 *
 * 状态放在成长存档的 `travel` 字段里（笔记要进背包，笔记得跟背包在一处）。
 * 这个模块不引 electron 的窗口相关部分，单元测试能直接跑。
 */

import { chatCompletionWithProbe } from './assistant/llm/openai.js';
import { LLM_BASE_URLS } from '../shared/assistant.js';
import { findPhoto, savePhotoFile } from './travelPhoto.js';
import * as travelFacts from './travelFacts.js';
import { addFoundTrinket } from '../shared/affection.js';
import { TRINKETS } from '../shared/trinkets.js';
import {
  defaultTravelState,
  destinationById,
  roadForDestination,
  TRAVEL_ROADS,
  finishTrip,
  markIntroSpoken,
  pendingIntro,
  pendingPhoto,
  pendingQuote,
  photoQueries,
  pendingTrinket,
  provinceNames,
  recordLine,
  recordPhoto,
  recordQuote,
  recordTrinket,
  startBlindBox as blindBoxTrip,
  startTrip,
  startTripByProvince as tripByProvince,
  TRAVEL_DESTINATIONS,
  tripStatus,
  INTRO_OFFSETS,
  QUOTE_OFFSETS,
  TRIP_AFFECTION,
  TRIP_AFFECTION_EARLY,
  TRIP_EXP,
  TRIP_EXP_EARLY,
} from '../shared/travel.js';

/** 心跳：一分钟一次。 */
const TICK_MS = 60 * 1000;

/** 写笔记那一次调模型的超时。 */
const LLM_TIMEOUT_MS = 60 * 1000;

/** 备台词那一次调模型的超时。 */
const PLAN_TIMEOUT_MS = 30 * 1000;

/** 笔记的正文长度：模型照着这个写。 */
const NOTE_LENGTH = 260;

/** 备台词的提示词：一趟只花一次调用。 */
function planPrompt(dest) {
  return [
    `你正在去${dest.province}的${dest.name}的路上，车程大约两小时，主人还在家里。`,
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
   * 出发前备好一路的台词：模型写四句，外加引出名句的开头。
   *
   * 模型不在线就用清单里的句子拼，保证路上总有话说。
   */
  async function planTrip(destinationId, dest) {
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
              { role: 'user', content: planPrompt(dest) },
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
  async function start(destinationId) {
    if (!isEnabled()) return { ok: false, reason: 'disabled' };
    const t = now();
    const r = startTrip(travelState(), destinationId, t);
    if (!r.ok) return { ok: false, reason: r.reason };
    await patchTravel((s) => r.state);
    const dest = r.destination;
    say(`出发啦，去${dest.province}的${dest.name}。`, { emotion: 'happy' });
    void planTrip(dest.id, dest).catch(() => {});
    return { ok: true, reason: '', destination: dest };
  }

  /** 出发去某个省：随机解锁那里的一个地点。 */
  async function startByProvince(province) {
    if (!isEnabled()) return { ok: false, reason: 'disabled' };
    const t = now();
    const r = tripByProvince(travelState(), province, t, rng);
    if (!r.ok) return { ok: false, reason: r.reason };
    await patchTravel((s) => r.state);
    const dest = r.destination;
    say(`出发啦，去${dest.province}的${dest.name}。`, { emotion: 'happy' });
    void planTrip(dest.id, dest).catch(() => {});
    return { ok: true, reason: '', destination: dest, province };
  }

  /** 盲盒出行：随机选一个省，随机解锁那里的一个地点。 */
  async function startBlindBox() {
    if (!isEnabled()) return { ok: false, reason: 'disabled' };
    const t = now();
    const r = blindBoxTrip(travelState(), t, rng);
    if (!r.ok) return { ok: false, reason: r.reason };
    await patchTravel((s) => r.state);
    const dest = r.destination;
    say(`盲盒出发啦，去${dest.province}的${dest.name}。`, { emotion: 'happy' });
    void planTrip(dest.id, dest).catch(() => {});
    return { ok: true, reason: '', destination: dest, province: r.province };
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

  /** 路上拍一张当地的照片：抓下来存进用户目录，进背包的照片分类。 */
  async function collectPhoto() {
    if (!userDataDir) return;
    const s = travelState();
    const pending = pendingPhoto(s, now());
    if (!pending) return;
    const dest = destinationById(s.active.destinationId);
    if (!dest) return;
    try {
      const found = await findPhoto(fetchImpl, photoQueries(dest), dest.name);
      if (!found) return;
      const url = await savePhotoFile(userDataDir, `${dest.id}-${now()}`, found.buf, found.contentType);
      await patchTravel((cur) =>
        recordPhoto(cur, {
          id: `tp-${dest.id}-${now()}`,
          url,
          title: found.title,
          place: dest.name,
          province: dest.province,
          at: now(),
        }),
      );
    } catch {
      // 抓不到就算了：照片墙少一张，笔记照样写。
    }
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
    const photos = (s.photos || []).filter((p) => (s.active.photoIds || []).includes(p.id));
    const trinkets = (s.active.trinkets || []).map((t) => ({ ...t }));

    const facts = await travelFacts.fetchFacts(fetchImpl, dest);
    // 路上没拍到照片（比如中途没开机）：临走前补一张。
    if (!photos.length && userDataDir) {
      try {
        const found = await findPhoto(fetchImpl, photoQueries(dest), dest.name);
        if (found) {
          const url = await savePhotoFile(
            userDataDir,
            `${dest.id}-${now()}`,
            found.buf,
            found.contentType,
          );
          await patchTravel((cur) =>
            recordPhoto(cur, {
              id: `tp-${dest.id}-${now()}`,
              url,
              title: found.title,
              place: dest.name,
              province: dest.province,
              at: now(),
            }),
          );
        }
      } catch {
        // 没有照片就没有照片墙。
      }
    }
    const cur = travelState();
    const photos2 = (cur.photos || []).filter((p) => (cur.active?.photoIds || []).includes(p.id));

    let note = null;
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

    const entry = {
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
    };
    await patchTravel((cur) => finishTrip(cur, now(), entry).state);
    await addExp(TRIP_EXP);
    await grantAffection(TRIP_AFFECTION);
    say(`从${dest.name}回来了，带回来一篇笔记。`, { emotion: 'happy' });
    finishing = false;
  }

  /**
   * 中途结束：提前回家。
   *
   * 笔记照留（写的是路上真正说过的话），经验与好感度只给一半。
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
    const entry = {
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
    };
    await patchTravel((cur) => finishTrip(cur, now(), entry).state);
    await addExp(TRIP_EXP_EARLY);
    await grantAffection(TRIP_AFFECTION_EARLY);
    say('我先回来啦～路上拍到的东西都记在笔记里了。', { emotion: 'happy' });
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
        provinces: Object.keys(s.visited || {}).length,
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
    tick,
    finish,
    cancel,
    startTimer,
    stopTimer,
    dispose: stopTimer,
  };
}
