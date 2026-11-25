/**
 * 插件的契约。
 *
 * 一个插件 = 项目根目录 `plugins/` 下的**一个子目录**，
 * 里面至少有一个 `plugin.json`（清单）与一个入口模块（默认 `main.js`）。
 *
 * 清单的形状、窗口模式的取值、清单的校验规则都放在这里：
 * 插件作者照着它写清单，宿主（src/main/plugins/）照着它读清单——
 * 两边对「一个插件长什么样」的理解必须一致，所以定义只有一份
 * （与 shared/panel.js 里面板消息的约定同理）。
 */

import { TOOL_NAME_RE, TOOL_RISK_ORDER } from './assistant.js';
import { normalizeIconName } from './icons.js';

/** 插件清单的文件名：每个插件目录下都要有这一个。 */
export const PLUGIN_MANIFEST_FILE = 'plugin.json';

/** 插件入口模块的默认文件名。 */
export const PLUGIN_DEFAULT_ENTRY = 'main.js';

/** 插件独立窗口的两种形态。 */
export const PLUGIN_WINDOW_MODE = Object.freeze({
  /** 普通独立窗口：可以调整大小、能置顶。 */
  WINDOW: 'window',
  /** 桌面小部件：无边框、透明、常驻桌面。 */
  WIDGET: 'widget',
});

/** 插件 id 的合法形状：小写字母、数字、连字符（开头不能是连字符）。 */
export const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** 独立窗口的尺寸默认值与上下限。 */
export const PLUGIN_WINDOW_LIMITS = Object.freeze({
  width: 720,
  height: 560,
  minWidth: 200,
  minHeight: 120,
  maxWidth: 1200,
  maxHeight: 900,
});

/** 小部件刷新间隔的下限：太密会把 CPU 跑满。 */
export const MIN_PLUGIN_REFRESH_MS = 500;

/**
 * 这个相对路径是否安全（必须留在插件目录里）。
 *
 * 清单里的 `entry` 与 `page` 都会被拼到插件目录后面去拼路径，
 * 一个 `../../` 就能跑到插件目录外面——那是**任意文件**读取与执行。
 */
export function isSafeRelativePath(p) {
  if (typeof p !== 'string' || p === '') return false;
  if (p.includes('\0')) return false;
  const norm = p.replace(/\\/g, '/');
  // 绝对路径（`/x` 或 `C:\x`）一律拒绝。
  if (norm.startsWith('/')) return false;
  if (/^[a-zA-Z]:/.test(norm)) return false;
  const parts = norm.split('/');
  // `.` 与空段无害（`./main.js`），`..` 有害。
  return !parts.includes('..');
}

function str(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function clampInt(value, min, max, fallback) {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * 规整一份窗口规格（`window` / `widget` 两段共用）。
 *
 * 尺寸会被夹到 [min, max] 之间：清单是**文件**，用户（或插件作者）
 * 手滑写个 999999 也不能让窗口开出一个巨大的框。
 */
export function normalizeWindowSpec(raw, mode) {
  const spec = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const page = str(spec.page).trim();
  return {
    mode,
    page: isSafeRelativePath(page) ? page : '',
    title: str(spec.title).trim(),
    width: clampInt(
      spec.width,
      PLUGIN_WINDOW_LIMITS.minWidth,
      PLUGIN_WINDOW_LIMITS.maxWidth,
      PLUGIN_WINDOW_LIMITS.width
    ),
    height: clampInt(
      spec.height,
      PLUGIN_WINDOW_LIMITS.minHeight,
      PLUGIN_WINDOW_LIMITS.maxHeight,
      PLUGIN_WINDOW_LIMITS.height
    ),
    // 0 = 不刷新（数据只在打开时取一次）。
    //
    // 大于 0 时**有下限**：清单是文件，作者手滑写个 1 也会
    // 变成 1ms 的轮询循环，把 CPU 跑满。
    // 夹在**这里**（而不是两个定时器各自夹）：两个地方都从这里取规格，
    // 一处夹住，两处都干净。
    refreshMs:
      typeof spec.refreshMs === 'number' && Number.isFinite(spec.refreshMs)
        ? spec.refreshMs > 0
          ? clampInt(spec.refreshMs, MIN_PLUGIN_REFRESH_MS, 3600000, MIN_PLUGIN_REFRESH_MS)
          : 0
        : 0,
    alwaysOnTop: spec.alwaysOnTop !== false,
  };
}

/**
 * 合成一份**默认**的窗口规格。
 *
 * 插件清单里没写 `window` 段，**不代表它不能开独立窗口**——
 * 「在新窗口打开」是 Miya 给所有插件的能力，不是插件的特权
 * （见 README「独立窗口与桌面小部件」）。
 *
 * 合成的这份刻意「朴素」：不置顶、不自动刷新，
 * 用户想置顶可以点标题栏的图钉。
 */
export function defaultWindowSpec(manifest) {
  return {
    mode: PLUGIN_WINDOW_MODE.WINDOW,
    page: '',
    title: str(manifest?.name).trim(),
    width: PLUGIN_WINDOW_LIMITS.width,
    height: PLUGIN_WINDOW_LIMITS.height,
    refreshMs: 0,
    alwaysOnTop: false,
  };
}

/**
 * 某个形态**实际生效**的窗口规格。
 *
 * - `window`：清单里写了就用清单的，没写就合成一份默认的
 *   ——**每个插件都能开独立窗口**。
 * - `widget`：**没有就是没有**。小部件要占着用户的桌面，
 *   是插件自己该决定的事，不该由宿主替它决定。
 *
 * 清单里的那两段**在这里再归一化一次**：
 * 调用方有没有先跑过 `validateManifest`，不该改变这里返回的**形状**
 * （mode / alwaysOnTop / refreshMs 这些字段总要在）。
 * 归一化对已归一化的值是幂等的，所以宿主那条路（清单已校验）行为不变。
 */
export function resolveWindowSpec(manifest, mode) {
  if (mode === PLUGIN_WINDOW_MODE.WIDGET) {
    if (!manifest?.widget) return null;
    return normalizeWindowSpec(manifest.widget, PLUGIN_WINDOW_MODE.WIDGET);
  }
  if (!manifest?.window) return defaultWindowSpec(manifest);
  return normalizeWindowSpec(manifest.window, PLUGIN_WINDOW_MODE.WINDOW);
}

/**
 * 规整插件清单里声明的一个工具。
 *
 * 返回 `{ ok: true, value }` 或 `{ ok: false, error }`。
 *
 * **一个坏工具不许把整个插件干掉**：清单里写错一个工具名，
 * 那个工具没有就行，插件照常加载——
 * 与「目录名 ≠ 清单 id 就被静默跳过」同样的宽容度。
 * 原因写进清单的 `toolErrors`，宿主会打一行日志，插件作者看得见。
 */
function normalizeToolDeclaration(raw) {
  if (!isPlainObject(raw)) return { ok: false, error: '工具声明不是一个对象' };
  const name = str(raw.name).trim();
  if (!name) return { ok: false, error: '工具声明缺少 name' };
  if (!TOOL_NAME_RE.test(name)) {
    return { ok: false, error: `工具名「${name}」不合法：只能用小写字母、数字与点` };
  }
  const risk = str(raw.risk).trim();
  if (!TOOL_RISK_ORDER.includes(risk)) {
    return {
      ok: false,
      error: `工具「${name}」的风险等级「${risk || '（空）'}」不合法：只能是 read / write / exec`,
    };
  }
  return {
    ok: true,
    value: {
      name,
      label: str(raw.label).trim() || name,
      description: str(raw.description).trim().slice(0, 2000),
      // 模型是按 JSON Schema 读它的，形状不对的话有的服务端直接 400。
      parameters: isPlainObject(raw.parameters)
        ? raw.parameters
        : { type: 'object', properties: {} },
      // 出参说明：给设置页看（模型主要看 description；这里单独记一份便于展示）。
      returns: str(raw.returns || raw.output || raw.outputDescription).trim().slice(0, 2000),
      risk,
    },
  };
}

/**
 * 技能名的形状：小写字母、数字、连字符（与插件 id 同一种形状）。
 *
 * 技能名是**全局唯一**的：agent 按名字读技能说明，
 * 两个插件叫同一个名字就会有一份读不出来。
 */
export const SKILL_NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** 配置项 key 的形状：字母开头，字母数字下划线。 */
export const PLUGIN_SETTING_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/** 配置项支持的类型。 */
export const PLUGIN_SETTING_TYPES = Object.freeze(['text', 'number', 'boolean', 'select']);

/**
 * 规整插件清单里声明的技能。
 *
 * 返回 `{ ok: true, value }` 或 `{ ok: false, error }`。
 *
 * **坏技能不许把插件干掉**：技能只是这个插件没有说明书而已，
 * 插件照常加载（宽容度与工具声明一致）。
 */
function normalizeSkillDeclaration(raw) {
  if (!isPlainObject(raw)) return { ok: false, error: '技能声明不是一个对象' };
  const name = str(raw.name).trim();
  if (name && !SKILL_NAME_RE.test(name)) {
    return { ok: false, error: `技能名「${name}」不合法：只能用小写字母、数字与连字符` };
  }
  const file = str(raw.file).trim() || 'skill.md';
  if (!isSafeRelativePath(file)) {
    return { ok: false, error: `技能文件「${file}」不合法：必须留在插件目录里` };
  }
  return {
    ok: true,
    value: {
      name,
      description: str(raw.description).trim().slice(0, 500),
      file,
    },
  };
}

/**
 * 规整插件清单里声明的一个配置项。
 *
 * **默认值按类型归一**：清单是文件，作者写 `"true"` 当布尔用，
 * 界面上就会显示成一个说不清的控件。认不出来就报错，
 * 那个配置项没有而已。
 */
function normalizeSettingDeclaration(raw) {
  if (!isPlainObject(raw)) return { ok: false, error: '配置项不是一个对象' };
  const key = str(raw.key).trim();
  if (!key) return { ok: false, error: '配置项缺少 key' };
  if (!PLUGIN_SETTING_KEY_RE.test(key)) {
    return { ok: false, error: `配置项 key「${key}」不合法：字母开头，只能有字母、数字与下划线` };
  }
  const type = str(raw.type).trim() || 'text';
  if (!PLUGIN_SETTING_TYPES.includes(type)) {
    return {
      ok: false,
      error: `配置项「${key}」的类型「${type}」不合法：只能是 ${PLUGIN_SETTING_TYPES.join(' / ')}`,
    };
  }
  const options = Array.isArray(raw.options)
    ? raw.options.map((o) => str(o).trim()).filter(Boolean)
    : [];
  if (type === 'select' && !options.length) {
    return { ok: false, error: `配置项「${key}」是下拉，但没给可选项` };
  }
  const label = str(raw.label).trim() || key;
  let def = raw.default;
  if (type === 'number') {
    const n = Number(def);
    def = Number.isFinite(n) ? n : 0;
  } else if (type === 'boolean') {
    def = Boolean(def);
  } else if (type === 'select') {
    def = str(def).trim() || options[0];
    if (!options.includes(def)) def = options[0];
  } else {
    def = str(def);
  }
  return {
    ok: true,
    value: {
      key,
      label,
      type,
      default: def,
      options,
      hint: str(raw.hint).trim().slice(0, 200),
      // 只收进读写，不画在设置抽屉里（界面由插件自己画，见天气面板）。
      hidden: raw.hidden === true,
    },
  };
}

/**
 * 规整插件清单里声明的「吃面板输入框」那一段。
 *
 * 声明了它的插件，面板会在搜索结果里给它加一行
 * （「翻译「xxx」」那种）：按回车就把输入框里的那段文字交给它。
 *
 * 没写就是没有：面板不会给它加行，插件也拿不到输入框里的字。
 */
function normalizePanelInput(raw) {
  if (!isPlainObject(raw)) return null;
  const label = str(raw.label).trim();
  if (!label) return null;
  return { label: label.slice(0, 40) };
}

/**
 * 校验并规整一份插件清单。
 *
 * 校验失败**不抛错**，而是把问题列出来：宿主要把原因写进日志，
 * 一个坏插件不该把整个应用带崩——它只是不出现而已。
 *
 * @param {unknown} raw 解析出来的 JSON
 * @returns {{ok: boolean, value?: object, errors: string[]}}
 */
export function validateManifest(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['清单不是一个 JSON 对象'] };
  }

  const id = str(raw.id).trim();
  if (!id) errors.push('缺少 id');
  else if (!PLUGIN_ID_RE.test(id)) errors.push(`id「${id}」不合法：只能用小写字母、数字与连字符`);

  const name = str(raw.name).trim();
  if (!name) errors.push('缺少 name');

  const entry = str(raw.entry).trim() || PLUGIN_DEFAULT_ENTRY;
  if (!isSafeRelativePath(entry)) errors.push(`entry「${entry}」不合法：必须留在插件目录里`);

  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords.map((k) => str(k).trim()).filter(Boolean)
    : [];

  const pageRaw = (mode) => str(raw[mode]?.page).trim();
  for (const mode of [PLUGIN_WINDOW_MODE.WINDOW, PLUGIN_WINDOW_MODE.WIDGET]) {
    const page = pageRaw(mode);
    if (page && !isSafeRelativePath(page)) {
      errors.push(`${mode}.page「${page}」不合法：必须留在插件目录里`);
    }
  }

  // 插件给 agent 提供的工具：**声明**在清单里，**实现**在实例的 tools() 钩子里。
  // 两边必须同名（规格 §5.4）。
  //
  // 声明坏了**不**算清单不合法——它只是这个工具没有而已，
  // 插件照常加载（宽容度与「目录名 ≠ id 就跳过」一致）。
  const tools = [];
  const toolErrors = [];
  for (const rawTool of Array.isArray(raw.tools) ? raw.tools : []) {
    const result = normalizeToolDeclaration(rawTool);
    if (!result.ok) {
      toolErrors.push(result.error);
      continue;
    }
    if (tools.some((t) => t.name === result.value.name)) {
      toolErrors.push(`工具「${result.value.name}」重复声明了，只留第一个`);
      continue;
    }
    tools.push(result.value);
  }

  // 插件给 agent 的**技能说明**（怎么用这个插件）：
  // 清单里写 `skill: {name, description, file}`，正文在插件目录里的 markdown 文件。
  // 名字缺省用插件 id。
  //
  // 技能坏了**不**算清单不合法——它只是这个插件没有说明书而已。
  const skillResult = isPlainObject(raw.skill)
    ? normalizeSkillDeclaration(raw.skill)
    : { ok: false, error: '' };
  const skillErrors = [];
  let skill = null;
  if (isPlainObject(raw.skill)) {
    if (!skillResult.ok) skillErrors.push(skillResult.error);
    else skill = { ...skillResult.value, name: skillResult.value.name || id };
  }

  // 插件自己的配置项（设置页按这个渲染）。
  const settings = [];
  const settingErrors = [];
  for (const rawSetting of Array.isArray(raw.settings) ? raw.settings : []) {
    const result = normalizeSettingDeclaration(rawSetting);
    if (!result.ok) {
      settingErrors.push(result.error);
      continue;
    }
    if (settings.some((s) => s.key === result.value.key)) {
      settingErrors.push(`配置项「${result.value.key}」重复声明了，只留第一个`);
      continue;
    }
    settings.push(result.value);
  }

  if (errors.length) return { ok: false, errors };

  const manifest = {
    id,
    name,
    // 图标是**图标集里的名字**（见 shared/icons.js），不是 emoji。
    // 认不出来的（写错了、或者写的是个 emoji）退回默认的那个。
    icon: normalizeIconName(raw.icon),
    description: str(raw.description).trim(),
    keywords,
    entry,
    // 这个插件要吃面板输入框里的字（面板会为它加一行结果）。
    panelInput: normalizePanelInput(raw.panelInput),
    // **没写就是没有**：清单里没提 `window` / `widget` 的插件
    // 就没有独立窗口与小部件（面板上也不给那两个按钮）。
    window: isPlainObject(raw.window)
      ? normalizeWindowSpec(raw.window, PLUGIN_WINDOW_MODE.WINDOW)
      : null,
    widget: isPlainObject(raw.widget)
      ? normalizeWindowSpec(raw.widget, PLUGIN_WINDOW_MODE.WIDGET)
      : null,
    // 插件提供的工具（给 agent 用）与它们的毛病。
    tools,
    toolErrors,
    // 插件的技能说明（渐进式披露的第一级：只有 name 与 description）。
    skill,
    skillErrors,
    // 插件自己的配置项（设置页按这个渲染）。
    settings,
    settingErrors,
  };
  return { ok: true, value: manifest, errors: [] };
}

/** 是不是一个普通对象（不是数组、不是 null）。 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 这个插件能不能「分离成独立窗口」。
 *
 * **恒为 true**：能开独立窗口是 Miya 给所有插件的能力，
 * 清单里没写 `window` 段，宿主会合成一份默认规格出来。
 *
 * 内置功能（设置）不是插件，它们不走这条路——
 * 它们的元数据里 `canDetach` 是显式的 false（见 src/main/builtins.js）。
 */
export function canDetach(manifest) {
  return true;
}

/** 这个插件有没有小部件形态。 */
export function hasWidget(manifest) {
  return Boolean(manifest?.widget);
}
