/**
 * 视频形象的清单契约（主进程与渲染层共用）。
 *
 * 视频形象 = 一个目录：
 *   avatar.json   清单（配置）
 *   webm/*.webm   视频（透明 WebM VP9，带 alpha）
 *
 * ## 两种
 *
 * - **语义绑定（仅交互键）**：clips[].semantic 只接受 `idle` / `tapHead` / `tapBody` / `drag`——
 *   给待机池与摸头/点身体/拖拽这些不经过模型的反应接线。
 *   同一语义键可绑定**多条** clip 组成池，触发时随机选一条播放（`idle` 仍按 `idleStrategy` 轮换）。
 *   情绪事件**不再自动播 clip**：视频形象没有脸，情绪只调心情值；
 *   「笑/拍手/跳舞」全由模型按 id=label 在 `<<META>>` 里点播。
 * - **显式点播**：clips[].id 是给模型点名的编号——
 *   提示词里列出全部可用的 id 与 label，模型想做哪个动作就在
 *   <<META>> 里写 "action":"<id>"，由它自主决定，不做任何场景绑定。
 *
 * ## 目录即分类
 *
 * 素材按**文件夹分层**组织（与素材目录一致），纯属组织手段：
 * 目录不影响播放方式，只影响提示词/菜单里的分组呈现与清单的可读性。
 * 目录名带序号（`3. 亲昵`），序号决定顺序；层级直接从素材路径推出来，
 * 清单里不再单独记分类。序号 0 的一级目录是系统内置动作，
 * 由系统自己触发（送礼、旅行），不进动作列表、不进成长系统、不进右键菜单。
 */

/** 清单里的模型类型：视频。 */
export const VIDEO_TYPE = 'video';

/** 配置文件名（固定，不推导）。 */
export const AVATAR_JSON = 'avatar.json';

/** 消费侧只认 `clips[]`：数组里每一项是一个「动作」。 */
export function isVideoManifest(manifest) {
  return !!manifest && manifest.type === VIDEO_TYPE && Array.isArray(manifest.clips);
}

// 应用会自动接线的语义键：只有交互类（idle/tapHead/tapBody/drag）——
// 待机池与摸头/点身体/拖拽不经过模型，必须有确定性接线。
// 同一语义可绑定多条 clip（池），触发时随机播放。
// 情绪事件不接线：视频形象没有脸，情绪只调心情值，
// 播不播「笑/拍手」由模型自己按 id=label 点名。
// 与 live2d / spine 的降级规则一致：语义缺失 → 不播动作，不报错。
const VIDEO_SEMANTIC_KEYS = new Set([
  'idle',
  'tapHead',
  'tapBody',
  'drag',
]);

/** 目录名里的序号：`3. 亲昵` → 3。没有序号的目录 order 为 null。 */
const DIR_NAME_RE = /^(\d+)[.．、]\s*(.+)$/;

/** 目录名 → { order, name }。 */
export function parseDirName(segment) {
  const raw = typeof segment === 'string' ? segment.trim() : '';
  const m = DIR_NAME_RE.exec(raw);
  if (!m) return { order: null, name: raw };
  return { order: Number(m[1]), name: m[2].trim() };
}

/**
 * 素材路径里的目录层：去掉 `webm` 根与文件名，最多三级。
 *
 * `webm/2. 欢快/1. 开怀大笑/01_开怀大笑.webm`
 * → [{ order: 2, name: '欢快' }, { order: 1, name: '开怀大笑' }]
 */
export function parseClipDirs(file) {
  if (typeof file !== 'string' || file === '') return [];
  const parts = file.replace(/\\/g, '/').split('/').filter(Boolean);
  const dirs = parts.slice(0, -1);
  if (dirs[0] === 'webm') dirs.shift();
  return dirs.slice(0, 3).map(parseDirName);
}

/**
 * 这个片段的目录层。
 *
 * 上报的片段带着 dirs，清单里的片段按素材路径推。
 */
export function clipDirs(clip) {
  if (!clip) return [];
  if (Array.isArray(clip.dirs)) {
    const out = [];
    for (const d of clip.dirs.slice(0, 3)) {
      const parsed = typeof d === 'string'
        ? parseDirName(d)
        : { order: Number.isFinite(Number(d?.order)) ? Number(d.order) : null, name: typeof d?.name === 'string' ? d.name.trim() : '' };
      if (parsed.name) out.push(parsed);
    }
    return out;
  }
  return parseClipDirs(clip.file);
}

/** 这个片段是不是系统内置动作：序号 0 的一级目录。 */
export function isSystemAction(clip) {
  const dirs = clipDirs(clip);
  return dirs.length > 0 && dirs[0].order === 0;
}

/** 目录层的显示串：`亲昵 · 问候礼仪`。 */
export function dirPathLabel(dirs) {
  const names = (Array.isArray(dirs) ? dirs : []).map((d) => d.name).filter(Boolean);
  return names.length ? names.join(' · ') : '其他';
}

/**
 * 规整 avatar.json 里的 clips 列表。
 *
 * 每项：{ id, file, label, loop, sound, semantic }
 *   id       动作标识：唯一；既是右键菜单里的 group 名，也是 motion() 的参数，
 *            还是模型点播时写给程序看的编号
 *   file     相对模型目录的路径（webm/xxx.webm）；null = 缺失（本条目标记为未提供）
 *   label    菜单与提示词显示名
 *   loop     true = 循环播放（待机类）；false/缺省 = 一次性
 *   sound    true = 播放原声（默认静音）
 *   semantic 语义绑定（见 VIDEO_SEMANTIC_KEYS）。同一语义可绑**多条**
 *            组成池，触发时随机选一条；`idle` 池仍按 `idleStrategy` 轮换。
 *            缺省 = 仅供显式点播。
 *
 * 规整只做**形状**校正，不替用户猜缺失的语义。
 */
export function normalizeClipList(input) {
  const out = [];
  const seen = new Set();
  let dropped = 0;
  if (!Array.isArray(input)) return { clips: out, dropped: 0, invalid: true };
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') {
      dropped += 1;
      continue;
    }
    const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 64) : '';
    if (!id || seen.has(id)) {
      dropped += 1;
      continue;
    }
    seen.add(id);
    const file = typeof raw.file === 'string' && raw.file.trim() !== '' ? raw.file.trim() : null;
    const label = typeof raw.label === 'string' && raw.label.trim() !== '' ? raw.label.trim() : id;
    const entry = {
      id,
      file,
      label,
      loop: raw.loop === true,
      sound: raw.sound === true,
    };
    // semantic 只认交互键（idle/tapHead/tapBody/drag）。同一语义可绑多条组成池，
    // 触发时随机选一条（idle 池仍按 idleStrategy 轮换）。
    const semantic = typeof raw.semantic === 'string' ? raw.semantic.trim() : '';
    if (VIDEO_SEMANTIC_KEYS.has(semantic)) {
      entry.semantic = semantic;
    }
    out.push(entry);
  }
  return { clips: out, dropped, invalid: false };
}

/** 由规整后的 clip 列表推导：语义键 → { group, index, pool? }。 */
export function deriveVideoMotions(clips) {
  const motions = {};
  const motionGroups = {};
  const motionNames = {};
  const semanticPool = {};
  for (const v of clips) {
    if (!v.file) continue;
    motionGroups[v.id] = 1;
    motionNames[v.id] = [v.label];
    if (v.semantic) {
      if (!semanticPool[v.semantic]) semanticPool[v.semantic] = [];
      semanticPool[v.semantic].push(v.id);
    }
  }
  for (const [semantic, pool] of Object.entries(semanticPool)) {
    const spec = { group: pool[0], index: 0 };
    if (pool.length > 1) spec.pool = [...pool];
    motions[semantic] = spec;
  }
  return { motions, motionGroups, motionNames };
}

/**
 * 渲染层上报的 clip 列表（供主进程组提示词）。
 *
 * 渲染层不是可信边界：上报的内容在这里再校验一遍——
 * 只留 id/label/dirs/semantic/loop，编号不重复、长度有上限。
 */
export function sanitizeReportedClips(input) {
  const out = [];
  const seen = new Set();
  if (!Array.isArray(input)) return out;
  for (const raw of input.slice(0, 512)) {
    const id = typeof raw?.id === 'string' ? raw.id.trim().slice(0, 64) : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const label = typeof raw?.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 64) : id;
    const semantic = typeof raw?.semantic === 'string' ? raw.semantic.trim() : '';
    out.push({
      id,
      label,
      dirs: sanitizeDirs(raw?.dirs),
      semantic: VIDEO_SEMANTIC_KEYS.has(semantic) ? semantic : '',
      loop: raw?.loop === true,
    });
    if (out.length >= 256) break;
  }
  return out;
}

/** 上报的目录层：最多三级，每级一个名字（序号可有可无）。 */
function sanitizeDirs(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const d of input.slice(0, 3)) {
    const parsed = typeof d === 'string'
      ? parseDirName(d)
      : { order: Number.isFinite(Number(d?.order)) ? Number(d.order) : null, name: typeof d?.name === 'string' ? d.name.trim().slice(0, 64) : '' };
    if (parsed.name) out.push({ order: parsed.order, name: parsed.name });
  }
  return out;
}

/**
 * 提示词里的「你能做出的动作」这一小节。
 *
 * **只列 id 和 label**，不替模型规定什么时候做什么——
 * 情绪表达是自发的，绑定场景就是写死了。
 */
export function buildClipSection(clips) {
  const list = (Array.isArray(clips) ? clips : []).filter((c) => c && c.id);
  if (list.length === 0) return '';
  const byDir = new Map();
  const order = [];
  for (const clip of list.slice(0, 256)) {
    const label = dirPathLabel(clipDirs(clip));
    if (!byDir.has(label)) {
      byDir.set(label, []);
      order.push(label);
    }
    byDir.get(label).push(clip);
  }
  const lines = [
    '你能做出的动作（想做某个动作时，在 <<META>> 里加 "action":"<id>"，id 只认下面这张表，认不出来就等于没做；动作播完自动回待机）：',
  ];
  for (const label of order) {
    const group = byDir.get(label) || [];
    if (group.length === 0) continue;
    lines.push(`- ${label}：${group.map((c) => `${c.id}=${c.label}`).join('；')}`);
  }
  return lines.join('\n');
}
