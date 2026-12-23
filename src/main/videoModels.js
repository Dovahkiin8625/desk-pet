import { readFile, stat, readdir } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { AVATAR_JSON, VIDEO_TYPE, normalizeClipList } from '../shared/video.js';
import { OUTFIT_CONFIG, listOutfitDirs } from '../shared/outfits.js';

// 视频形象：**看**与**算**归这里，复制、写注册表由 live2dModels.js 负责
// （那边才有用户模型目录与注册表的读写）。
//
// 一个视频形象目录有两种布局：
//
//   扁平：
//     avatar.json        清单（type: 'video'，clips 列表）
//     webm/xxx.webm      视频（透明 WebM，带 alpha；目录名由清单里的 file 决定）
//
//   带服装（与内置 assets/models/miya 完全一致）：
//     avatar.json                 动作模板：clips[].file 相对**每套服装目录**
//     <服装目录>/outfit.json      这套服装的配置（名字、解锁等级、图片……）
//     <服装目录>/webm/xxx.webm    这套服装的素材
//
// 新增服装 = 在形象目录下加一个服装子目录，按 miya 的格式摆好素材即可；
// 动作清单仍然只有模型级的一份，所有服装共用。

/** 导入体积上限（整个目录所有文件之和）。 */
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;

async function readJsonOrNull(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
}

async function fileStat(p) {
  try {
    const st = await stat(p);
    return st.isFile() ? st : null;
  } catch {
    return null;
  }
}

/** 把清单里引用的相对路径解析成磁盘路径，并确保它**留在模型目录内**。 */
function resolveInside(modelRoot, relPath) {
  if (typeof relPath !== 'string' || relPath === '') return null;
  const normalized = relPath.replace(/\\/g, '/');
  // 绝对路径与盘符路径直接判负：用户写什么盘符的绝对路径都不该读。
  if (/^([a-zA-Z]:)?\//.test(normalized)) return null;
  const target = resolve(modelRoot, normalized);
  const root = resolve(modelRoot);
  if (target !== root && !target.startsWith(root + sep)) return null;
  return target;
}

/**
 * 读目录里的 avatar.json。
 *
 * @returns {{ avatar: object|null, problem: string|null }}
 *   avatar 是规整前的原始对象；problem 非 null 表示「看不懂」。
 */
export async function readAvatarJson(modelRoot) {
  const abs = join(modelRoot, AVATAR_JSON);
  const st = await fileStat(abs);
  if (!st) return { avatar: null, problem: null };
  const json = await readJsonOrNull(abs);
  if (!json || typeof json !== 'object') {
    return { avatar: null, problem: `${AVATAR_JSON} 无法解析或不是 JSON 对象` };
  }
  if (json.type !== VIDEO_TYPE) {
    return { avatar: null, problem: `${AVATAR_JSON} 里的 type 不是 "${VIDEO_TYPE}"` };
  }
  return { avatar: json, problem: null };
}

/**
 * 校验并规整一个视频形象目录（复制前的源目录与复制后的目录共用）。
 *
 * 两种布局都认（见文件头的说明）：
 *   - 扁平：clips 的文件相对模型根目录；
 *   - 带服装：clips 是模板，文件相对**每套服装目录**——与运行时
 *     readOutfits / readOutfitClips 的解析方式一致。
 *
 * 校验的是**真正可用的视频清单**：
 * 缺失（file: null 或文件不存在）的条目从 clips 里剔除并记进 warnings——
 * 缺一个待机视频不该让整个人物导不进来，但用户必须看得见缺了什么。
 * 带服装时按服装汇总警告，免得一套衣服缺几十条就刷满一屏。
 *
 * @returns {Promise<{
 *   ok: boolean,
 *   errors: string[],
 *   warnings: string[],
 *   avatar: object|null,
 *   clips: Array,
 *   outfits: Array<{ outfit: object, clips: Array }>,
 *   bytes: number,
 * }>}
 */
async function inspectVideoDir(modelRoot) {
  const errors = [];
  const warnings = [];
  const { avatar, problem } = await readAvatarJson(modelRoot);
  if (problem) {
    return { ok: false, errors: [problem], warnings, avatar: null, clips: [], outfits: [], bytes: 0 };
  }
  if (!avatar) {
    // avatar.json 根本不存在：不是视频形象（可能是 Live2D 目录混进来的）。
    return { ok: false, errors: [`缺少 ${AVATAR_JSON}`], warnings, avatar: null, clips: [], outfits: [], bytes: 0 };
  }
  const { clips, dropped, invalid } = normalizeClipList(avatar.clips);
  if (invalid || clips.length === 0) {
    errors.push(`${AVATAR_JSON} 里没有任何有效的 clips 条目`);
  }
  if (dropped > 0) {
    warnings.push(`${dropped} 条 clips 条目因缺少 id 或 id 重复被忽略`);
  }

  // 模板：只留带文件名的条目。路径不许越出模型目录，先在这里判掉。
  const templates = [];
  for (const v of clips) {
    if (!v.file) {
      warnings.push(`「${v.label}」（${v.id}）未提供视频文件，已跳过`);
      continue;
    }
    if (!resolveInside(modelRoot, v.file)) {
      warnings.push(`「${v.label}」（${v.id}）的路径越出模型目录，已跳过：${v.file}`);
      continue;
    }
    templates.push(v);
  }

  const outfits = await listOutfitDirs(modelRoot);
  const present = [];
  const outfitPlans = [];
  let bytes = 0;

  if (outfits.length > 0) {
    // 带服装：同一份模板逐套对文件。一套服装里缺的动作只影响它自己。
    for (const outfit of outfits) {
      const dir = outfit.dir || outfit.id;
      const kept = [];
      let missing = 0;
      for (const v of templates) {
        const abs = resolveInside(modelRoot, `${dir}/${v.file}`);
        const st = abs ? await fileStat(abs) : null;
        if (!st) {
          missing += 1;
          continue;
        }
        bytes += st.size;
        kept.push({ ...v, bytes: st.size });
      }
      if (kept.length === 0) {
        warnings.push(`服装「${outfit.name}」（${dir}）里没有任何可用的视频，已跳过`);
        continue;
      }
      if (missing > 0) {
        warnings.push(`服装「${outfit.name}」（${dir}）里缺 ${missing} 条动作视频，已跳过`);
      }
      outfitPlans.push({ outfit, clips: kept });
    }
    if (outfitPlans.length === 0) {
      errors.push('服装目录里没有任何可用的视频文件——请按 miya 的目录格式，把视频放进各服装目录的 webm/ 下。');
    }
  } else {
    // 扁平：clips 的文件就在模型根目录下。
    for (const v of templates) {
      const st = await fileStat(resolveInside(modelRoot, v.file));
      if (!st) {
        warnings.push(`「${v.label}」（${v.id}）的文件不存在，已跳过：${v.file}`);
        continue;
      }
      bytes += st.size;
      present.push({ ...v, bytes: st.size });
    }
    if (present.length === 0) {
      errors.push('没有任何可用的视频文件——请先按说明把视频转成透明 WebM 后放进目录。');
    }
  }

  if (bytes > MAX_TOTAL_BYTES) {
    errors.push(`视频文件超过 ${MAX_TOTAL_BYTES / 1024 / 1024}MB 上限，已中止。`);
  }

  const viewport = avatar.viewport && typeof avatar.viewport === 'object'
    ? {
        width: Number.isFinite(avatar.viewport.width) ? avatar.viewport.width : 300,
        height: Number.isFinite(avatar.viewport.height) ? avatar.viewport.height : 560,
      }
    : { width: 300, height: 560 };
  const fit = avatar.fit && typeof avatar.fit === 'object'
    ? {
        scale: Number.isFinite(avatar.fit.scale) ? avatar.fit.scale : 1.0,
        anchor: Array.isArray(avatar.fit.anchor) ? avatar.fit.anchor : [0.5, 1.0],
        offset: Array.isArray(avatar.fit.offset) ? avatar.fit.offset : [0, 0],
      }
    : { scale: 1.0, anchor: [0.5, 1.0], offset: [0, 0] };

  // 规整后的清单：id 与 name 由导入流程传入（目录名可能是中文），
  // 这里先放着，planVideoImport 里覆盖。
  //
  // clips：带服装时是**模板**（相对每套服装目录，运行时逐套过滤）；
  // 扁平布局时是实际存在的文件。字节数只用于校验，不写进清单。
  const stripBytes = ({ bytes: _bytes, ...v }) => v;
  const normalized = {
    ...avatar,
    id: typeof avatar.id === 'string' ? avatar.id : '',
    name: typeof avatar.name === 'string' && avatar.name !== '' ? avatar.name : '',
    type: VIDEO_TYPE,
    viewport,
    fit,
    clips: (outfits.length > 0 ? templates : present).map(stripBytes),
  };
  return { ok: errors.length === 0, errors, warnings, avatar: normalized, clips: present, outfits: outfitPlans, bytes };
}

/**
 * 生成「复制哪些文件」与「写什么 avatar.json」。
 *
 * 只复制真正被引用到的视频 + 服装配置里用到的文件 + avatar.json 本身：
 * 用户目录里多余的文件（原始 mp4、工程文件、预览 GIF）不进用户数据目录。
 */
/**
 * 形象目录里的头像文件（avatar.png，大小写不敏感）。
 *
 * 找到了就把它当形象的小头像；没有就没有。
 */
async function findAvatarPng(dir) {
  try {
    const names = await readdir(dir);
    return names.find((n) => n.toLowerCase() === 'avatar.png') || null;
  } catch {
    return null;
  }
}

/**
 * 服装目录里除了动作视频之外要一起带走的文件。
 *
 * outfit.json 与图缺一不可：运行时靠它们认出这套服装、显示缩略图；
 * island.gait 是岛上走路用的参数，有就带上。
 */
async function outfitExtraFiles(modelRoot, outfit) {
  const dir = outfit.dir || outfit.id;
  const out = [];
  const add = async (rel) => {
    if (typeof rel !== 'string' || rel === '') return;
    const abs = resolveInside(modelRoot, `${dir}/${rel}`);
    if (!abs || !(await fileStat(abs))) return;
    out.push({ from: abs, to: `${dir}/${rel.replace(/\\/g, '/')}` });
  };
  await add(OUTFIT_CONFIG);
  await add(outfit.avatar);
  await add(outfit.portrait);
  await add(outfit.thumb);
  await add('island.gait');
  return out;
}

export async function planVideoImport(modelRoot, { id, name }) {
  const check = await inspectVideoDir(modelRoot);
  if (!check.ok) {
    throw new Error(`视频形象校验失败：\n${check.errors.map((e) => `· ${e}`).join('\n')}`);
  }
  const files = [];
  const seen = new Set();
  const push = (from, to) => {
    if (!from) return;
    const rel = to.replace(/\\/g, '/');
    if (seen.has(rel)) return;
    seen.add(rel);
    files.push({ from, to: rel });
  };
  if (check.outfits.length > 0) {
    for (const { outfit, clips } of check.outfits) {
      const dir = outfit.dir || outfit.id;
      for (const v of clips) {
        push(resolveInside(modelRoot, `${dir}/${v.file}`), `${dir}/${v.file}`);
      }
      for (const f of await outfitExtraFiles(modelRoot, outfit)) push(f.from, f.to);
    }
  } else {
    for (const v of check.clips) {
      push(resolveInside(modelRoot, v.file), v.file);
    }
  }
  // 头像（avatar.png）：有就一起复制，当这个形象的小头像用。
  const avatarName = await findAvatarPng(modelRoot);
  if (avatarName) push(join(modelRoot, avatarName), avatarName);
  const pet = {
    ...check.avatar,
    id,
    name: check.avatar.name || name,
    type: VIDEO_TYPE,
    ...(avatarName ? { avatar: avatarName } : {}),
  };
  return { files, pet, warnings: check.warnings, bytes: check.bytes };
}
