import { detectCubismVersion } from '../../shared/live2d.js';
import { SPINE_TYPE, isSpineManifest } from '../../shared/spine.js';
import { VIDEO_TYPE, isVideoManifest, normalizeClipList, deriveVideoMotions } from '../../shared/video.js';
import { motionLabelFromFile } from '../../shared/motions.js';

// 格式判别规则在 src/shared/live2d.js：主进程与渲染层共用同一份，
// 否则会出现「导入时认得是 Cubism 2，加载时当成 Cubism 4」。
export { detectCubismVersion };

/** 模型自己的表情名列表（Cubism 4 是 Name，Cubism 2 是 name）。 */
function pickExpression(settings, version) {
  const list = version === 2 ? settings?.expressions : settings?.FileReferences?.Expressions;
  if (!Array.isArray(list)) return [];
  return list
    .map((e) => (version === 2 ? e?.name : e?.Name))
    .filter((n) => typeof n === 'string' && n !== '');
}

/** 动作组 → 各动作显示名（动作文件去掉扩展名的原名），供右键菜单用。 */
function pickMotionNames(settings, version) {
  const groups = version === 2 ? settings?.motions : settings?.FileReferences?.Motions;
  if (!groups || typeof groups !== 'object') return {};
  const out = {};
  for (const [group, entries] of Object.entries(groups)) {
    if (!Array.isArray(entries)) continue;
    out[group] = entries.map((e) => motionLabelFromFile(e?.File || e?.file));
  }
  return out;
}

/** 动作组 → 该组动作数（Cubism 4 在 FileReferences 里，Cubism 2 在顶层）。 */
function pickMotionGroups(settings, version) {
  const groups = version === 2 ? settings?.motions : settings?.FileReferences?.Motions;
  if (!groups || typeof groups !== 'object') return {};
  const out = {};
  for (const [group, entries] of Object.entries(groups)) {
    if (Array.isArray(entries) && entries.length > 0) out[group] = entries.length;
  }
  return out;
}

/**
 * 从设置文件探测模型能力，生成兜底清单。
 * 缺失任何能力都只影响对应功能，不抛错。
 */
function deriveManifest(settings, opts = {}) {
  const version = detectCubismVersion(settings);
  const expressions = pickExpression(settings, version);
  const motionGroups = pickMotionGroups(settings, version);
  const motionNames = pickMotionNames(settings, version);

  // 降级时**不**按序号猜语义。官方样例 Haru 的 expressions[1] 是 F02，
  // 而 pet.json 里 F02 是 angry——按序号猜会让「摸头」触发生气的表情。
  // 猜不准就不猜：expressions 留空（见下方返回值的说明）。

  const groupNames = Object.keys(motionGroups);
  const motions = {};
  if (groupNames.length > 0) {
    // 待机组优先挑名字里带 idle 的那一个。
    //
    // 之前是直接取第一个组——那对 Haru 成立（它的第一个组就叫 Idle），
    // 但 Cubism 2 的模型（DSR50）第一个组是 tap，直接拿会把点击动作
    // 当成待机动作播。
    const idleGroup = groupNames.find((g) => /idle/i.test(g)) || groupNames[0];
    motions.idle = { group: idleGroup, index: 0 };
    const tapGroup = groupNames.find((g) => /tap|body|hit/i.test(g)) || groupNames[0];
    motions.tapHead = { group: tapGroup, index: 0 };
    motions.tapBody = { group: tapGroup, index: Math.min(1, motionGroups[tapGroup] - 1) };
    motions.drag = { group: tapGroup, index: Math.min(2, motionGroups[tapGroup] - 1) };
  }

  return {
    id: opts.id || 'unknown',
    name: opts.name || opts.id || 'unknown',
    // 设置文件名（Cubism 4 是 .model3.json，Cubism 2 是 .model.json 之类）。
    // 加载模型时用它拼 URL。
    modelFile: opts.modelFile || '',
    // 这个模型是哪一代 Cubism：4 或 2。
    cubismVersion: version,
    viewport: opts.viewport || { width: 300, height: 560 },
    fit: opts.fit || { scale: 1.0, anchor: [0.5, 1.0], offset: [0, 0] },
    // 探测阶段永远不猜语义：表情映射保持为空。
    // （猜错的后果是「摸头」触发生气的脸，比不猜更糟。）
    expressions: {},
    motions,
    derived: true,
    availableExpressions: expressions,
    motionGroups,
    motionNames,
  };
}

/**
 * 清单与探测结果合并：清单优先，缺失项用探测值补齐。
 *
 * 表情方面只补一个键：`normal`，而且**按名字**补、绝不按序号补。
 * 探测阶段不猜语义（见 deriveManifest 的注释），但「普通表情」总得有个值，
 * 否则清单缺项时连中性表情都拿不到。这里在模型**自己叫 "Normal"** 的表情里找：
 * Natori 有（它的表情表第一项是 Angry——按序号猜就正好猜错），
 * Haru 没有（它的表情名是 F01…F08），那就留空。
 *
 * 留空不是缺陷：未映射的语义在 resolveExpressionName 里返回 null，
 * 交互层于是只播动作、不套表情——这正是 spec §4.4 的降级表写的。
 *
 * 其余语义（happy/angry/...）一律不补，保持未映射。
 */
function mergeManifest(base, derived) {
  const expressions = { ...(derived?.expressions || {}), ...(base?.expressions || {}) };
  const motions = { ...(derived?.motions || {}), ...(base?.motions || {}) };
  if (!expressions.normal) {
    // 按**名字**匹配，绝不按序号：availableExpressions[0] 是一个序号，
    // Natori 的第一项是 Angry——那会让降级模型空闲时永远挂着一张生气的脸。
    const named = (derived?.availableExpressions || []).find(
      (n) => typeof n === 'string' && n.trim().toLowerCase() === 'normal'
    );
    if (named) expressions.normal = named;
  }
  return {
    ...derived,
    ...(base || {}),
    expressions,
    motions,
    // derived 为 true 表示「没有用户清单，全部来自探测」。
    derived: !base,
    availableExpressions: derived?.availableExpressions || [],
    motionGroups: derived?.motionGroups || {},
    motionNames: derived?.motionNames || {},
  };
}

/**
 * 语义 → 模型自己的表情名。
 *
 * **未映射的语义返回 null**（不是「第一个可用表情」）：
 * 猜出来的表情可能是完全相反的情绪——Natori 的表情表第一项是 Angry，
 * 于是「摸头」会触发生气。spec §4.4 的降级表写的是
 * 「语义缺失 → 退化为播放对应动作；仍缺失 → 仅播动作」，
 * 交互层拿到 null 表情名时正是只播动作。
 */
export function resolveExpressionName(manifest, semantic) {
  const map = manifest?.expressions || {};
  return map[semantic] || null;
}

/**
 * 解析语义动作键 → { group, index }。
 *
 * 动作组在模型里不存在时返回 null：诚实的「这个模型没有这个能力」
 * 比一个到调用时才失败的 spec 好——后者会在渲染层抛错。
 */
export function resolveMotionSpec(manifest, key) {
  const spec = manifest?.motions?.[key];
  if (!spec) return null;
  const groups = manifest?.motionGroups || {};
  const pool = Array.isArray(spec.pool) && spec.pool.length > 0 ? spec.pool : null;
  let group = typeof spec.group === 'string' ? spec.group : '';
  if (pool) {
    const candidates = pool.filter((id) => typeof id === 'string' && (groups[id] | 0) > 0);
    if (candidates.length > 0) group = candidates[Math.floor(Math.random() * candidates.length)];
  }
  if (!group) return null;
  const count = groups[group];
  if (typeof count !== 'number' || count <= 0) return null;
  const index = Math.min(Math.max(0, spec.index | 0), count - 1);
  return { group, index };
}

/** 内置模型的 URL 前缀（相对 app:// 根）。 */
const BUNDLED_MODELS_BASE = '/assets/models';

/**
 * 读取形象注册表。
 *
 * 优先用主进程给的**合并**注册表（内置 + 用户导入的）：只有主进程知道
 * 用户数据目录在哪，渲染层自己读不到导入的模型。
 *
 * 拿不到就退回只读内置的 index.json——至少内置形象还能用，
 * 而「一个形象都加载不出来」比「导入的形象暂时不可用」糟糕得多。
 */
async function fetchRegistry() {
  try {
    const list = await window.pet?.listModels?.();
    if (Array.isArray(list) && list.length > 0) return list;
  } catch (err) {
    console.warn('[miya] 形象注册表读取失败（IPC）：', err?.message);
  }
  try {
    const registryRes = await fetch('/assets/models/index.json');
    if (!registryRes.ok) throw new Error(`HTTP ${registryRes.status}`);
    const registry = await registryRes.json();
    const list = Array.isArray(registry.models) ? registry.models : [];
    // 退回路径拿不到主进程补好的 base/source，这里自己补上，
    // 好让后面的拼 URL 逻辑只有一套。
    return list.map((m) => ({ ...m, base: BUNDLED_MODELS_BASE, source: 'bundled' }));
  } catch (err) {
    console.warn('[miya] 形象注册表读取失败：', err?.message);
    return [];
  }
}

/**
 * 问主进程：这套服装的素材在哪儿。
 *
 * 服装包（mod）不在模型清单里，渲染层拿不到它的位置——问主进程。
 */
async function fetchOutfitInfo(outfitId, modelId) {
  try {
    const info = await window.pet?.outfitInfo?.(outfitId, modelId);
    return info && typeof info.id === 'string' ? info : null;
  } catch {
    return null;
  }
}

/**
 * 问主进程：当前形象所有服装的素材在哪儿。
 *
 * 服装表不在模型清单里了，渲染层只能问主进程要。
 */
async function fetchOutfitInfos(modelId) {
  try {
    const list = await window.pet?.outfitInfos?.(modelId);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * 问主进程：某套服装实际有哪几个动作。
 *
 * 动作是模型级的一份模板，主进程按这套服装目录里存在的文件过滤过。
 * 拿不到就返回 null——调用方退回「模板里全部动作」。
 */
async function fetchOutfitClips(outfitId, modelId) {
  try {
    const list = await window.pet?.outfitClips?.(outfitId, modelId);
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/**
 * 读取形象注册表与清单；清单缺失时回退到探测。
 *
 * registry 可以由调用方传入（主进程给的合并注册表），
 * 不传就自己取——见 fetchRegistry。
 *
 * opts.outfitId 是要穿的那套服装：主进程给的服装列表里有它才认。
 */
export async function loadManifest(modelId, registry, opts = {}) {
  // 注册表读不出来时不能直接崩掉整个 boot——降级成空列表并让调用方拿到
  // 一个明确的错误，而不是一个未捕获的 fetch 异常。
  const models = (Array.isArray(registry) ? registry : await fetchRegistry()).filter(
    (m) => m && typeof m.id === 'string' && m.id.trim() !== ''
  );
  // id 两边都要 trim：主进程读注册表时会 trim（entry.id 是规整后的值），
  // 渲染层若拿原始的 m.id 去比，两边就对不上同一个形象。
  const wanted = typeof modelId === 'string' ? modelId.trim() : '';
  const entry = models.find((m) => m.id.trim() === wanted) || models[0];
  if (!entry) throw new Error(`未找到形象: ${modelId}`);
  const entryId = entry.id.trim();

  // base 是形象所在位置的 URL 前缀：内置的在项目目录里，
  // 用户导入的在用户数据目录里（由 protocol.js 的虚拟根提供）。
  // 两种形象因此能用同一段代码拼 URL。
  const urlBase = typeof entry.base === 'string' && entry.base !== '' ? entry.base : BUNDLED_MODELS_BASE;

  // 注册表条目缺 manifest 时按与主进程**完全相同**的规则推导：`<id>/pet.json`。
  // 直接把 entry.manifest 拼进 URL 会得到 `…/undefined/pet.json` → 404 →
  // 模型静默降级成「没有语义映射」的样子，而用户完全看不出发生了什么。
  const manifestPath = entry.manifest || `${entryId}/pet.json`;
  const manifestUrl = `${urlBase}/${manifestPath}`;
  let manifestJson = null;
  try {
    const res = await fetch(manifestUrl);
    if (res.ok) manifestJson = await res.json();
  } catch {
    manifestJson = null;
  }

  // Spine 模型没有设置文件：骨架与图集在 pet.json 里点名。
  // 注册表条目与 pet.json 任一说是 Spine 就走这条路。
  if (entry.type === SPINE_TYPE || isSpineManifest(manifestJson)) {
    if (!manifestJson?.spine) throw new Error(`Spine 模型缺少清单：${entryId}`);
    return {
      ...manifestJson,
      id: entryId,
      name: entry.name || manifestJson.name || entryId,
      type: SPINE_TYPE,
      modelFile: '',
      cubismVersion: 0,
      viewport: manifestJson.viewport || { width: 300, height: 560 },
      fit: manifestJson.fit || { scale: 1.0, anchor: [0.5, 1.0], offset: [0, 0] },
      // Spine 没有表情：语义表情一律留空（交互层于是只播动作）。
      expressions: {},
      availableExpressions: [],
      motions: manifestJson.motions || {},
      motionGroups: manifestJson.motionGroups || {},
      derived: false,
      base: urlBase,
      source: entry.source || 'bundled',
    };
  }

  // 视频形象：清单就是 avatar.json 本身。
  // 注册表条目与 avatar.json 任一说是 video 就走这条路。
  if (entry.type === VIDEO_TYPE || isVideoManifest(manifestJson)) {
    if (!manifestJson) throw new Error(`视频形象缺少清单：${entryId}`);
    // 有服装的模型：动作是**模型级的一份模板**，所有服装共用同一套；
    // 服装目录里只放素材（avatar / webm / preview）。
    //
    // 服装包（mod）不在模型清单的位置上：问主进程要它在哪儿。
    const wanted = typeof opts.outfitId === 'string' ? opts.outfitId.trim() : '';
    const info = wanted ? await fetchOutfitInfo(wanted, entryId) : null;
    const candidates = [];
    if (info && typeof info.id === 'string') {
      candidates.push({ id: info.id, dir: info.dir, clipBase: info.clipBase, source: info.source, runtime3d: info.runtime3d });
    }
    for (const o of await fetchOutfitInfos(entryId)) {
      if (!o || typeof o.id !== 'string') continue;
      if (candidates.some((c) => c.id === o.id)) continue;
      candidates.push({ id: o.id, dir: o.dir, clipBase: o.clipBase, source: o.source, runtime3d: o.runtime3d });
    }
    // 防御性规整：内置的 avatar.json 由导入流程写好规整版，
    // 这条路径对的是手写的形象（或用户手改的注册表）。
    const { clips } = normalizeClipList(manifestJson.clips);
    let available = clips.filter((c) => c.file);
    // 主进程按这套服装目录里实际存在的文件过滤过：模板里的动作
    // 一一对应所有服装，某套还没生成出来的那些不算有。
    // 要的那套没装（不是服装包、素材也没随程序一起装）就换下一套——
    // 不换的话整个形象都加载不出来。
    let chosen = candidates[0] || null;
    for (const c of candidates) {
      const existing = await fetchOutfitClips(c.id, entryId);
      if (Array.isArray(existing) && existing.length) {
        chosen = c;
        const keep = new Set(existing.map((x) => x.id));
        available = available.filter((x) => keep.has(x.id));
        break;
      }
    }
    if (available.length === 0) throw new Error(`视频形象没有任何可用的视频：${entryId}`);
    const derived = deriveVideoMotions(available);
    return {
      ...manifestJson,
      id: entryId,
      name: entry.name || manifestJson.name || entryId,
      type: VIDEO_TYPE,
      modelFile: '',
      cubismVersion: 0,
      viewport: manifestJson.viewport || { width: 300, height: 560 },
      fit: manifestJson.fit || { scale: 1.0, anchor: [0.5, 1.0], offset: [0, 0] },
      // 视频形象没有表情：语义表情一律留空。
      expressions: {},
      availableExpressions: [],
      clips: available,
      motions: derived.motions,
      motionGroups: derived.motionGroups,
      motionNames: derived.motionNames,
      derived: false,
      base: urlBase,
      source: entry.source || 'bundled',
      // 有服装时 clip 相对**服装目录**，没有服装时相对模型目录（= 形象 id）。
      // 服装包（mod）在程序目录之外，clip 有自己的 URL 前缀。
      dir: chosen?.dir || '',
      clipBase: chosen?.clipBase,
      runtime3d: chosen?.runtime3d,
      outfit: chosen?.id || '',
    };
  }

  // 设置文件名（Cubism 4 是 .model3.json，Cubism 2 是 .model.json 之类）。
  //
  // **注册表条目决定是哪一代**：有条目有 model2 就是 Cubism 2。
  // pet.json 只能在同一代里改文件名（与 model3 的既有优先级一致）——
  // 让 pet.json 跨代改格式会让加载的模型与清单说的对不上。
  const isCubism2 = typeof entry.model2 === 'string' && entry.model2 !== '';
  const settingsName = isCubism2
    ? manifestJson?.model2 || entry.model2
    : manifestJson?.model3 || entry.model3 || `${entryId}.model3.json`;
  const settingsUrl = `${urlBase}/${entryId}/${settingsName}`;
  let settings = null;
  try {
    const res = await fetch(settingsUrl);
    if (res.ok) settings = await res.json();
  } catch {
    settings = null;
  }

  const derived = deriveManifest(settings, {
    id: entryId,
    name: entry.name,
    modelFile: settingsName,
    viewport: manifestJson?.viewport,
    fit: manifestJson?.fit,
  });
  const merged = mergeManifest(manifestJson, derived);
  // 即使没有 pet.json，也要保证设置文件名有值，否则模型无法加载
  merged.modelFile = settingsName;
  // 用哪一代运行时由**注册表**说了算（不是探测结果）：
  // 探测依赖设置文件读得到，读不到时探测值是 0，
  // 而注册表里的 model2 / model3 是权威的。
  merged.cubismVersion = isCubism2 ? 2 : 4;
  // id 以注册表为准：pet.json 里的 id 若与注册表不一致，
  // 用它拼 URL 会 404，而且没有回退到已知可用的 entry.id。
  merged.id = entryId;
  // 资源基址与来源随清单一起传下去：加载模型、失败时清理纹理
  // 都要按它拼路径，内置与导入的模型用的是不同的根。
  merged.base = urlBase;
  merged.source = entry.source || 'bundled';
  return merged;
}
