/**
 * 设置页的控件表机制。
 *
 * 一个设置项要管三件事：控件上的值读出来存盘、主进程推来的状态写回控件、
 * 控件变了要落盘。三处各写一份清单，加一个设置项就得改三处——
 * 这里用一张表把三件事合在一起。
 *
 * 表里一行一个控件：
 *
 *   el        控件本身
 *   path      值在偏好里的位置（如 'llm.temperature'）
 *   type      bool / text / number / select（默认按 type 取值）
 *   read      自定义读（默认按 type 取）
 *   readMany  自定义读：一个控件管好几个位置时用，返回 { 位置: 值 }
 *   write     自定义写（默认按 type 写）
 *   event     监听的事件（默认 change）
 *   onChange  变了之后要做的别的事（改提示、确认弹窗……）
 *   persist   置 false 表示这个控件不落盘（自己在 onChange 里处理）
 */

/** 取嵌套对象里的一个位置：'llm.temperature'。 */
export function getPath(root, path) {
  if (!root || !path) return undefined;
  let cur = root;
  for (const key of String(path).split('.')) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[key];
  }
  return cur;
}

/** 往嵌套对象里写一个位置：中间层没有就建。 */
export function setPath(root, path, value) {
  const keys = String(path).split('.');
  let cur = root;
  for (const key of keys.slice(0, -1)) {
    if (typeof cur[key] !== 'object' || cur[key] === null) cur[key] = {};
    cur = cur[key];
  }
  cur[keys[keys.length - 1]] = value;
  return root;
}

/** 照表读一个控件。 */
function readField(field) {
  if (field.read) return field.read();
  const el = field.el;
  if (field.type === 'bool') return el.checked;
  if (field.type === 'number') return Number(el.value);
  if (field.type === 'text') return el.value.trim();
  return el.value;
}

/** 照表写一个控件。 */
function writeField(field, root) {
  if (field.write) {
    field.write(root);
    return;
  }
  const value = getPath(root, field.path);
  const el = field.el;
  if (field.type === 'bool') el.checked = Boolean(value);
  else el.value = String(value ?? field.fallback ?? '');
}

/**
 * 照表把控件上的值收成一份补丁。
 *
 * 表里没写 path 的控件不收（它们自己管存盘）。
 */
export function patchFromFields(fields) {
  const patch = {};
  for (const field of fields) {
    if (field.patch === false) continue;
    if (field.readMany) {
      for (const [path, value] of Object.entries(field.readMany())) setPath(patch, path, value);
      continue;
    }
    if (!field.path) continue;
    setPath(patch, field.path, readField(field));
  }
  return patch;
}

/** 照表把一份状态写回控件。 */
export function applyFields(fields, root) {
  for (const field of fields) {
    if (!field.el) continue;
    writeField(field, root);
  }
}

/**
 * 照表给控件挂监听。
 *
 * 监听里先跑这个控件自己的 onChange（改提示、弹确认……），
 * 再跑共同的落盘。
 */
export function bindFields(fields, onChange) {
  for (const field of fields) {
    if (!field.el) continue;
    field.el.addEventListener(field.event || 'change', () => {
      field.onChange?.();
      if (field.persist !== false) onChange?.(field);
    });
  }
}
