/**
 * 旅游系统的运行时：出发、路上讲两句、回来写笔记。
 *
 * 状态放在成长存档的 `travel` 字段里（笔记要进背包，笔记得跟背包在一处）。
 * 这个模块不引 electron 的窗口相关部分，单元测试能直接跑。
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chatCompletionWithProbe } from './assistant/llm/openai.js';
import { LLM_BASE_URLS } from '../shared/assistant.js';
import {
  defaultTravelState,
  destinationById,
  destinationsByProvince,
  finishTrip,
  markIntroSpoken,
  pendingIntro,
  provinceNames,
  startTrip,
  TRAVEL_DESTINATIONS,
  tripStatus,
  TRIP_AFFECTION,
  TRIP_EXP,
} from '../shared/travel.js';

/** 心跳：一分钟一次。 */
const TICK_MS = 60 * 1000;

/** 联网查资料的超时。查不到就按清单里的简介写，不硬等。 */
const WEB_TIMEOUT_MS = 8000;

/** 写笔记那一次调模型的超时。 */
const LLM_TIMEOUT_MS = 60 * 1000;

/** 笔记的正文长度：模型照着这个写。 */
const NOTE_LENGTH = 160;

/** 旅行笔记的图片存在用户数据目录里（联网抓来的那一张）。 */
const PHOTO_DIR = 'travel-photos';

/** 联网查目的地资料：维基百科的摘要。 */
async function fetchWikiSummary(fetchImpl, title) {
  const url = `https://zh.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(WEB_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`维基返回 ${res.status}`);
  const data = await res.json();
  return {
    title: String(data?.title || ''),
    extract: String(data?.extract || ''),
    url: String(data?.content_urls?.desktop?.page || ''),
  };
}

/**
 * 联网找一张当地的照片：维基共享资源（自由授权）。
 *
 * 找不到就算了——笔记还有 ComfyUI 画的那张插画。
 */
async function fetchCommonsPhoto(fetchImpl, keywords) {
  const query = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: keywords,
    gsrnamespace: '6',
    gsrlimit: '8',
    prop: 'imageinfo',
    iiprop: 'url|size',
    iiurlwidth: '1280',
    format: 'json',
    origin: '*',
  });
  const res = await fetchImpl(`https://commons.wikimedia.org/w/api.php?${query}`, {
    signal: AbortSignal.timeout(WEB_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`共享资源返回 ${res.status}`);
  const data = await res.json();
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;
  for (const page of Object.values(pages)) {
    const info = page?.imageinfo?.[0];
    const src = info?.thumburl || info?.url;
    if (!src || !/\.(jpe?g|png)$/i.test(src)) continue;
    if (Number(info?.width || 0) && Number(info.width) < 800) continue;
    return {
      url: src,
      title: String(page?.title || ''),
      page: String(page?.pageid || ''),
    };
  }
  return null;
}

/** 把抓来的照片存到用户数据目录。 */
async function savePhoto(userDataDir, id, url, fetchImpl = fetch) {
  const dir = join(userDataDir, PHOTO_DIR);
  await mkdir(dir, { recursive: true });
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(WEB_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`照片下载失败：${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = /\.png$/i.test(url) ? 'png' : 'jpg';
  const file = `${id}.${ext}`;
  await writeFile(join(dir, file), buf);
  return `/__travel__/${file}`;
}

/** 笔记的正文提示词。短——这一趟只花一次调用。 */
function notePrompt(dest, facts) {
  const lines = [
    `目的地：${dest.province}·${dest.name}`,
    `简介：${dest.brief}`,
  ];
  if (facts?.extract) lines.push(`参考资料：${facts.extract}`);
  return [
    lines.join('\n'),
    '',
    `你是 Miya，一个二次元少女助手。你刚从${dest.province}的${dest.name}旅行回来。`,
    `用第一人称写一段${NOTE_LENGTH}字左右的旅行笔记：写你看到什么、闻到什么、心情如何。`,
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

  /** 出发。 */
  async function start(destinationId) {
    if (!isEnabled()) return { ok: false, reason: 'disabled' };
    const t = now();
    const r = startTrip(travelState(), destinationId, t);
    if (!r.ok) return { ok: false, reason: r.reason };
    await patchTravel((s) => r.state);
    const dest = r.destination;
    say(`出发啦，去${dest.province}的${dest.name}。`, { emotion: 'happy' });
    return { ok: true, reason: '', destination: dest };
  }

  /** 路上讲一句当地的事。 */
  async function speakIntro() {
    const s = travelState();
    const intro = pendingIntro(s, now());
    if (!intro) return;
    await patchTravel((cur) => markIntroSpoken(cur, intro.index));
    say(intro.line, { emotion: 'neutral' });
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

    let facts = null;
    let photo = '';
    try {
      facts = await fetchWikiSummary(fetchImpl, dest.name);
    } catch {
      facts = null;
    }
    if (userDataDir) {
      try {
        const found = await fetchCommonsPhoto(fetchImpl, dest.keywords || dest.name);
        if (found) photo = await savePhoto(userDataDir, `${dest.id}-${now()}`, found.url, fetchImpl);
      } catch {
        photo = '';
      }
    }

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
              { role: 'user', content: notePrompt(dest, facts) },
            ],
            temperature: 0.8,
            maxTokens: 600,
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
      photo,
      at: now(),
    };
    await patchTravel((cur) => finishTrip(cur, now(), entry).state);
    await addExp(TRIP_EXP);
    await grantAffection(TRIP_AFFECTION);
    say(`从${dest.name}回来了，带回来一篇笔记。`, { emotion: 'happy' });
    finishing = false;
  }

  /** 心跳：讲一句、看一眼有没有到点。 */
  async function tick() {
    if (!isEnabled()) return;
    const s = travelState();
    if (!s.active) return;
    await speakIntro();
    const status = tripStatus(travelState(), now());
    if (status.active && status.remaining <= 0) await finish();
  }

  /** 给界面看的：目的地、行程、点亮了的省、笔记。 */
  function view() {
    const s = travelState();
    const status = tripStatus(s, now());
    return {
      destinations: TRAVEL_DESTINATIONS.map((d) => ({ ...d })),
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
            startedAt: status.startedAt,
            endsAt: status.endsAt,
            remaining: status.remaining,
            ratio: status.ratio,
            nextIntroAt: status.nextIntroAt,
          }
        : null,
      visited: { ...(s.visited || {}) },
      notes: (s.notes || []).map((n) => ({ ...n })),
    };
  }

  /** 某一省里的目的地（给界面分组用）。 */
  function destinationsOf(province) {
    return destinationsByProvince(province).map((d) => ({ ...d }));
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
    destinationsOf,
    start,
    tick,
    finish,
    startTimer,
    stopTimer,
    dispose: stopTimer,
  };
}
