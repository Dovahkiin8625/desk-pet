/**
 * 工具的 parameters schema → 表单字段。
 *
 * 认识的就给对应控件，不认识的退化成 JSON 文本框——
 * 总比让用户对着 schema 手写 JSON 强。
 */

/** 从 schema 里取出字段描述。 */
export function fieldsFromSchema(parameters) {
  const properties = parameters?.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return [];
  const required = Array.isArray(parameters?.required) ? parameters.required : [];
  return Object.entries(properties).map(([key, spec]) => {
    const schema = spec && typeof spec === 'object' ? spec : {};
    const enumValues = Array.isArray(schema.enum) ? schema.enum : [];
    let type = 'json';
    if (enumValues.length) type = 'enum';
    else if (schema.type === 'number' || schema.type === 'integer') type = 'number';
    else if (schema.type === 'boolean') type = 'boolean';
    else if (schema.type === 'string') type = 'string';
    return {
      key,
      type,
      required: required.includes(key),
      enumValues,
      default: schema.default,
    };
  });
}

/**
 * 表单控件的当前值 → 工具参数。
 *
 * 每个参数都留在自己的键下；空值不出现在参数里（工具才拿得到默认值）。
 */
export function argsFromInputs(inputs) {
  const args = {};
  for (const input of Array.isArray(inputs) ? inputs : []) {
    const key = String(input?.key || '');
    if (!key) continue;
    const type = String(input?.type || 'string');
    if (type === 'boolean') {
      args[key] = Boolean(input.checked);
      continue;
    }
    const value = input?.value ?? '';
    const text = typeof value === 'string' ? value.trim() : value;
    if (text === '' || text === undefined || text === null) continue;
    if (type === 'number') {
      const n = Number(text);
      args[key] = Number.isFinite(n) ? n : text;
      continue;
    }
    if (type === 'json') {
      try {
        args[key] = JSON.parse(text);
      } catch {
        args[key] = text;
      }
      continue;
    }
    args[key] = value;
  }
  return args;
}
