/**
 * 送礼：解锁的东西由 Miya 当面送给你。
 */

/** Miya 送礼物时播的那个片段。 */
export const GIFT_CLIP_ID = 'gift';

/** 各类东西在气泡里的叫法。 */
const KIND_LABEL = {
  action: '新动作',
  theme: '新主题',
  avatar: '新头像',
  frame: '新头像框',
  wallpaper: '新壁纸',
  house: '新场景',
};

/** 一次最多念出几样东西。 */
const MAX_NAMED = 3;

/** 送礼的那句话：把东西的名字填进句子里。 */
export function giftLine(items) {
  const list = (Array.isArray(items) ? items : []).filter((i) => i && i.label);
  if (!list.length) return '';
  const named = list
    .slice(0, MAX_NAMED)
    .map((i) => `${KIND_LABEL[i.kind] || '新东西'}「${i.label}」`);
  const rest = list.length - named.length;
  return `送你${named.join('、')}${rest > 0 ? `，共 ${list.length} 样` : ''}！`;
}
