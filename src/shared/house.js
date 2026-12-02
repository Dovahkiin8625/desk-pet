/**
 * 「家」的场景片：选片。
 *
 * 一间房分**白天**与**夜晚**两档，每档下有若干**动作**片。
 * 不分季节与天气——那些都长在素材里。
 *
 * 纯函数，不引 electron，可单测。
 */

/** 时段：只有白天与夜晚。 */
export const HOUSE_PERIODS = Object.freeze(['day', 'night']);

/**
 * 小时 → 时段。
 *
 * 7 点到 18 点算白天，其余算夜晚。
 */
export function periodForHour(hour) {
  const h = Math.floor(Number(hour));
  if (!Number.isFinite(h)) return 'day';
  return h >= 7 && h < 18 ? 'day' : 'night';
}

/**
 * 此刻的时段。
 */
export function houseCondition({ hour } = {}) {
  return { period: periodForHour(hour) };
}

/**
 * 挑一档画面：时段对上的那档，没有就拿第一档。
 */
export function pickHouseLook(looks, { hour } = {}) {
  const list = Array.isArray(looks) ? looks.filter((l) => l && l.clips?.length) : [];
  if (!list.length) return null;
  const { period } = houseCondition({ hour });
  return list.find((l) => l.period === period) || list[0];
}

/**
 * 下一段放哪一段。
 *
 * 候选里挑一个，尽量不挑刚放过的那个；**候选只有一段时就接着放它**——
 * 一间房里只有一段片是常事（书房夜里的「灯下读书」），
 * 挑不出别的就不换，把这一段重放一遍，画面才不会定在那儿不动。
 */
export function nextHouseClip(clips, currentId) {
  const list = Array.isArray(clips) ? clips.filter(Boolean) : [];
  if (!list.length) return null;
  const pool = list.length > 1 ? list.filter((c) => c.id !== currentId) : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * 场景画面的缩图路径。
 *
 * 原图是 4K，几 MB 一张，界面里铺几十张会把窗口拖垮。
 * `kind` 决定用哪一份：`thumbs` 给卡片，`preview` 给弹窗。
 */
export function houseImageVariant(image, kind) {
  const base = String(image || '')
    .replace(/^house\//, '')
    .replace(/\.[^.]+$/, '');
  return `house/${kind}/${base}.jpg`;
}

/**
 * 场景片的键：房间 / 时段 / 片段。
 *
 * 家的藏品按片段解锁，键就是这一段的身份。
 */
export function houseClipKey(roomId, lookId, clipId) {
  return `${roomId}/${lookId}/${clipId}`;
}

/**
 * 给界面用的房间表：只留解锁了的，并给每间房选好当前该播的那条。
 *
 * `isUnlocked` 回答某段场景片解锁了没：一段都没解锁的房间不进表。
 */
export function houseRoomsFor(manifest, { hour = 12, isUnlocked } = {}) {
  const rooms = Array.isArray(manifest?.rooms) ? manifest.rooms : [];
  const gate = typeof isUnlocked === 'function' ? isUnlocked : () => true;
  const out = [];
  for (const room of rooms) {
    if (!room || typeof room.id !== 'string') continue;
    const looks = [];
    for (const look of Array.isArray(room.looks) ? room.looks : []) {
      if (!look || typeof look.id !== 'string') continue;
      const clips = (Array.isArray(look.clips) ? look.clips : []).filter(
        (c) => c && gate(houseClipKey(room.id, look.id, c.id)),
      );
      if (!clips.length) continue;
      looks.push({ id: look.id, label: look.label, period: look.period, clips });
    }
    if (!looks.length) continue;
    const look = pickHouseLook(looks, { hour });
    out.push({
      id: room.id,
      label: room.label,
      unlocked: true,
      looks,
      current: look ? { lookId: look.id } : null,
    });
  }
  return out;
}
