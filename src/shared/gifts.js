/**
 * 送礼：解锁的东西由 Miya 当面送给你。
 *
 * 送礼的片段是**内置**的：素材离线生成好放在 `assets/gifts/`，
 * 运行时只读清单——送礼的时候不生成任何东西。
 */

/** 礼物记录最多留多少条。 */
export const GIFT_MAX_RECORDS = 100;

/** 礼物记录的字段：只认这几个，其余丢掉。 */
export function sanitizeGiftList(list) {
  return (Array.isArray(list) ? list : [])
    .filter((g) => g && typeof g.id === 'string' && g.id && typeof g.label === 'string' && g.label)
    .map((g) => ({
      id: g.id,
      at: Number(g.at) || 0,
      kind: String(g.kind || ''),
      itemId: String(g.itemId || ''),
      label: String(g.label || ''),
      clipId: String(g.clipId || ''),
    }));
}

/**
 * 记一份礼物。
 *
 * 同一个东西只送一次：送过了就不再送。
 */
export function appendGift(state, gift) {
  const s = state && typeof state === 'object' ? state : {};
  const one = sanitizeGiftList([gift])[0];
  if (!one) return { state: s, ok: false };
  const list = sanitizeGiftList(s.gifts?.received);
  if (list.some((g) => g.id === one.id)) return { state: s, ok: false };
  return {
    state: {
      ...s,
      gifts: {
        ...(s.gifts || {}),
        received: [...list, one].slice(-GIFT_MAX_RECORDS),
      },
    },
    ok: true,
  };
}

/**
 * 挑一个送礼片段。
 *
 * 轮着挑：同一个片段不会连着送两次。
 */
export function pickGiftClip(clips, index) {
  const list = Array.isArray(clips) ? clips : [];
  if (!list.length) return null;
  const i = Math.abs(Math.floor(Number(index) || 0)) % list.length;
  return list[i];
}

/** 送礼的那句话：把东西的名字填进句子里。 */
export function giftLine(clip, label) {
  const text = String(clip?.line || '').trim();
  const name = String(label || '').trim();
  if (!text) return name ? `送你「${name}」！` : '';
  return name ? `送你「${name}」！${text}` : text;
}
