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
