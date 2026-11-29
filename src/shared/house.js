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
 * 房间解锁：等级到了就是解锁了。
 */
export function isHouseRoomUnlocked(room, level) {
  if (!room) return false;
  const need = Math.max(1, Number(room.level) || 1);
  return Number(level || 1) >= need;
}

/**
 * 给界面用的房间表：标出解锁与否，并给每间房选好当前该播的那条。
 *
 * 按解锁等级从低到高排：房间是随等级一个个开的，
 * 列表顺序就该是解锁顺序，跟清单里写入的先后无关。
 */
export function houseRoomsFor(manifest, { level = 1, hour } = {}) {
  const rooms = Array.isArray(manifest?.rooms) ? manifest.rooms : [];
  const sorted = [...rooms].sort(
    (a, b) => (Math.max(1, Number(a?.level) || 1)) - (Math.max(1, Number(b?.level) || 1)),
  );
  return sorted.map((room) => {
    const unlocked = isHouseRoomUnlocked(room, level);
    const looks = Array.isArray(room.looks) ? room.looks : [];
    const look = pickHouseLook(looks, { hour });
    return {
      id: room.id,
      label: room.label,
      level: Math.max(1, Number(room.level) || 1),
      unlocked,
      looks,
      current: look ? { lookId: look.id } : null,
    };
  });
}
