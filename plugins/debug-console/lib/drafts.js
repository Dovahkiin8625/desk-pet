/**
 * 调优参数的草稿。
 *
 * 草稿是**调试台自己**的一份副本：它只跟着调试请求发出去，
 * 桌宠的生效设置一个字段都不动。
 * 还原 = 把草稿丢回当前生效值。
 */

/** LLM 域能调的键。 */
export const LLM_KEYS = ['model', 'baseUrl', 'temperature', 'maxTokens', 'system', 'prompt'];

/** 语音域能调的键。 */
export const TTS_KEYS = ['text', 'voiceId', 'speed', 'vol', 'pitch', 'model'];

/** 两个域合起来的白名单：只有这些键能被草稿收下。 */
const ALL_KEYS = [...new Set([...LLM_KEYS, ...TTS_KEYS])];

/** 键的中文名：保存前列出差异时用。 */
const LABELS = {
  model: '模型',
  baseUrl: '接口地址',
  temperature: '温度',
  maxTokens: '最大长度',
  system: 'system prompt',
  prompt: '试跑输入',
  text: '试听文本',
  voiceId: '音色',
  speed: '语速',
  vol: '音量',
  pitch: '音高',
};

/** 复制一份底稿。 */
export function makeDraft(base) {
  const out = {};
  for (const [k, v] of Object.entries(base || {})) {
    out[k] = v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
  }
  return out;
}

/** 合并补丁：只认白名单里的键，返回新草稿。 */
export function mergeDraft(draft, patch) {
  const out = { ...draft };
  for (const [k, v] of Object.entries(patch || {})) {
    if (!ALL_KEYS.includes(k)) continue;
    out[k] = v;
  }
  return out;
}

/** 还原：回到当前生效值（不是出厂值，也不是最初那份草稿）。 */
export function resetDraft(base) {
  return makeDraft(base);
}

/** 草稿与生效值的差异：只列不一样的。 */
export function diffDraft(base, draft) {
  const keys = [...new Set([...Object.keys(base || {}), ...Object.keys(draft || {})])];
  const diff = [];
  for (const key of keys) {
    if (!ALL_KEYS.includes(key)) continue;
    const from = base?.[key];
    const to = draft?.[key];
    if (String(from ?? '') === String(to ?? '')) continue;
    diff.push({ key, label: LABELS[key] || key, from, to });
  }
  return diff;
}
