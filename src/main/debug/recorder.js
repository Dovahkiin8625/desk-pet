import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const MAX_EVENTS = 2000;
const SAVE_DELAY_MS = 400;

function now() {
  return Date.now();
}

function safeString(value, max = 4000) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (text == null) return '';
  return String(text).length > max ? `${String(text).slice(0, max)}…` : String(text);
}

function cloneJson(value, depth = 0) {
  if (depth > 12) return '[MaxDepth]';
  if (value == null) return value;
  const t = typeof value;
  if (t === 'string') return value.length > 200000 ? `${value.slice(0, 200000)}…` : value;
  if (t === 'number' || t === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 500).map((v) => cloneJson(v, depth + 1));
  if (t === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 200)) {
      // 粗略脱敏：明显的密钥字段不落盘明文
      if (/key|token|authorization|secret|password/i.test(k) && typeof v === 'string' && v) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = cloneJson(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

async function renameWithRetry(tmp, target) {
  const delays = [0, 30, 60, 120];
  let lastErr = null;
  for (const d of delays) {
    if (d) await new Promise((r) => setTimeout(r, d));
    try {
      await rename(tmp, target);
      return;
    } catch (err) {
      lastErr = err;
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(err?.code)) break;
    }
  }
  throw lastErr;
}

async function writeJsonAtomic(filePath, value) {
  const dir = dirname(filePath);
  await mkdir(dir, { recursive: true });
  const tmp = `${filePath}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  try {
    await renameWithRetry(tmp, filePath);
  } catch (err) {
    await unlink(tmp).catch(() => {});
    throw err;
  }
}

export function createDebugRecorder({ userDataDir, isEnabled = () => false } = {}) {
  const dir = join(String(userDataDir || ''), 'debug');
  const file = join(dir, 'events.json');
  let events = [];
  let loaded = false;
  let loading = null;
  let saveTimer = null;
  let seq = 0;
  const listeners = new Set();

  async function ensureLoaded() {
    if (loaded) return;
    if (loading) return loading;
    loading = (async () => {
      try {
        const text = await readFile(file, 'utf8');
        const parsed = JSON.parse(text);
        events = Array.isArray(parsed?.events) ? parsed.events.slice(-MAX_EVENTS) : [];
      } catch (err) {
        if (err?.code !== 'ENOENT') {
          console.warn('[desk-pet] 调试事件读取失败：', err?.message);
        }
        events = [];
      } finally {
        loaded = true;
        loading = null;
      }
    })();
    return loading;
  }

  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(async () => {
      saveTimer = null;
      try {
        await mkdir(dir, { recursive: true });
        await writeJsonAtomic(file, { version: 1, events: events.slice(-MAX_EVENTS) });
      } catch (err) {
        console.warn('[desk-pet] 调试事件保存失败：', err?.message);
      }
    }, SAVE_DELAY_MS);
  }

  function emit(event) {
    for (const cb of listeners) {
      try {
        cb(event);
      } catch (err) {
        console.warn('[desk-pet] 调试事件订阅回调出错：', err?.message);
      }
    }
  }

  async function record(input, { force = false } = {}) {
    if (!force && !isEnabled()) return null;
    await ensureLoaded();
    const event = {
      id: `${Date.now()}-${++seq}`,
      ts: now(),
      ...cloneJson(input || {}),
    };
    events.push(event);
    if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS);
    scheduleSave();
    emit(event);
    return event;
  }

  async function list({ limit = 200, beforeTs = null, type = '' } = {}) {
    await ensureLoaded();
    let items = events.slice();
    if (type) items = items.filter((e) => String(e?.type || '').startsWith(String(type)));
    if (Number.isFinite(beforeTs)) items = items.filter((e) => Number(e?.ts || 0) < beforeTs);
    const lim = Math.min(2000, Math.max(1, Number(limit) || 200));
    items = items.slice(-lim);
    return { items, total: events.length };
  }

  async function clear() {
    await ensureLoaded();
    events = [];
    scheduleSave();
    return { ok: true };
  }

  function subscribe(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  return {
    record,
    list,
    clear,
    subscribe,
    enabled: () => Boolean(isEnabled()),
  };
}

export function summarizeForDebug(value, max = 300) {
  return safeString(value, max);
}
