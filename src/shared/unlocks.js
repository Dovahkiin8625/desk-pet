/**
 * 藏品解锁：每升一级，随机开出一两件。
 *
 * 藏品分六类——头像、头像框、壁纸、主题、动作、家的场景片。
 * 六类轮着发：先给一类里的一件，再换下一类；同一类里抽到哪件是随机的，
 * 但由存档里的种子决定，重开应用不会换一批。
 *
 * 纯函数，不引 electron，可单测。
 */

/** 藏品的种类。发的时候按这个顺序轮着来。 */
export const COLLECTIBLE_KINDS = Object.freeze([
  'avatar',
  'frame',
  'wallpaper',
  'theme',
  'action',
  'house',
]);

/** 藏品键：种类 + id。 */
export function collectibleKey(kind, id) {
  return `${kind}:${id}`;
}

/** 一件藏品。 */
export function collectible(kind, id, label) {
  return { key: collectibleKey(kind, id), kind, id, label: String(label || id) };
}

/** 小随机数发生器：同一个种子永远给同一个序列。 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 种子与等级混在一起的散列：每一级的抽取互不相干。 */
function mix(seed, level) {
  let h = (seed >>> 0) ^ Math.imul(level >>> 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * 从池子里抽一件：种类按游标轮转，抽中的那件从池子里去掉。
 *
 * 某一类抽空了就跳过它，接着发下一类。
 */
function pickItem(groups, cursor, rand) {
  for (let i = 0; i < COLLECTIBLE_KINDS.length; i += 1) {
    const kind = COLLECTIBLE_KINDS[(cursor + i) % COLLECTIBLE_KINDS.length];
    const group = groups.get(kind);
    if (!group || !group.length) continue;
    const index = Math.min(group.length - 1, Math.floor(rand() * group.length));
    const [item] = group.splice(index, 1);
    return item;
  }
  return null;
}

/**
 * 把等级解锁的藏品算出来。
 *
 * `state.unlocked` 是「键 → 解锁时的等级」，`state.unlockLevels` 是
 * 「等级 → 那一级开了几件」。已经发过的等级会跳过，
 * 所以这个函数可以随时重放：升级时调一次，读盘后补算时再调一次，
 * 结果一样，不会重复发。
 *
 * 返回 `{ unlocked, unlockLevels, granted }`：前者是新的解锁表，
 * `granted` 是这次新开出来的。
 */
export function grantUnlocks(state, pool, level) {
  const unlocked = { ...(state?.unlocked || {}) };
  const unlockLevels = { ...(state?.unlockLevels || {}) };
  const granted = [];
  const items = (Array.isArray(pool) ? pool : []).filter((it) => it && it.key && it.kind);
  if (!items.length) return { unlocked, unlockLevels, granted };

  const groups = new Map(COLLECTIBLE_KINDS.map((kind) => [kind, []]));
  for (const item of items) {
    const group = groups.get(item.kind);
    if (group) group.push(item);
  }
  // 开过的那些不再进池子。
  for (const [kind, group] of groups) {
    groups.set(
      kind,
      group.filter((item) => !unlocked[item.key]),
    );
  }

  const seed = Number(state?.unlockSeed) || 0;
  const maxLevel = Math.max(1, Math.floor(Number(level)) || 1);

  // 轮转的游标接着已开的件数往下走。
  let cursor = Object.keys(unlocked).length;

  // 1 级是起点，不发东西；从升到 2 级开始每级开一两件。
  if (unlockLevels[1] === undefined) unlockLevels[1] = 0;

  for (let l = 2; l <= maxLevel; l += 1) {
    if (unlockLevels[l] !== undefined) continue;
    const rand = mulberry32(mix(seed, l));
    const count = rand() < 0.5 ? 1 : 2;
    let opened = 0;
    for (let i = 0; i < count; i += 1) {
      const item = pickItem(groups, cursor, rand);
      if (!item) break;
      cursor += 1;
      unlocked[item.key] = l;
      granted.push({ ...item, level: l });
      opened += 1;
    }
    unlockLevels[l] = opened;
  }
  return { unlocked, unlockLevels, granted };
}

/** 某件藏品解锁了没。 */
export function isUnlocked(state, key) {
  return Boolean(state?.unlocked?.[key]);
}

/** 某一类里已经解锁的键。 */
export function unlockedKeys(state, kind) {
  const prefix = `${kind}:`;
  return Object.keys(state?.unlocked || {}).filter((key) => key.startsWith(prefix));
}
