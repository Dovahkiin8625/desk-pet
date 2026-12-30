/**
 * 食材、食谱与下锅：纯函数，不引 electron，可单测。
 *
 * 采回来的食材和做好的菜都存在成长存档的 `food` 里，
 * 背包的「食材」「食物」两页直接读这份数据（见 src/main/growth.js）。
 */

/** 鱼分三档大小：越大的鱼，做出来的菜心意越足。 */
export const FISH_SIZES = Object.freeze([
  { id: 's', name: '小', heart: 0 },
  { id: 'm', name: '中', heart: 2 },
  { id: 'l', name: '大', heart: 4 },
]);

/** 十种食材：三种鱼、菜园三样、花房一样、潮池三样。 */
export const INGREDIENTS = Object.freeze([
  { id: 'silver', name: '银纹鱼', kind: 'fish', from: '南湾' },
  { id: 'bream', name: '桃花鲷', kind: 'fish', from: '南湾' },
  { id: 'gold', name: '金鳞鱼', kind: 'fish', from: '南湾' },
  { id: 'tomato', name: '番茄', kind: 'veg', from: '菜园' },
  { id: 'cabbage', name: '卷心菜', kind: 'veg', from: '菜园' },
  { id: 'pumpkin', name: '南瓜', kind: 'veg', from: '菜园' },
  { id: 'citrus', name: '柑橘', kind: 'fruit', from: '柑橘花房' },
  { id: 'clam', name: '蛤蜊', kind: 'shell', from: '潮池' },
  { id: 'conch', name: '海螺', kind: 'shell', from: '潮池' },
  { id: 'kelp', name: '海带', kind: 'sea', from: '潮池' },
]);

const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((it) => [it.id, it]));
const SIZE_BY_ID = new Map(FISH_SIZES.map((it) => [it.id, it]));

/** 某种食材。 */
export function ingredientById(id) {
  return INGREDIENT_BY_ID.get(String(id || '')) || null;
}

/** 鱼的某一档大小。 */
export function sizeById(id) {
  return SIZE_BY_ID.get(String(id || '')) || null;
}

/** 是不是鱼。 */
export function isFish(id) {
  return ingredientById(id)?.kind === 'fish';
}

/** 十二道招牌菜：食材对上了就按食谱出菜。 */
export const RECIPES = Object.freeze([
  { id: 'kelp-silver-soup', name: '海带银纹汤', parts: ['kelp', 'silver'] },
  { id: 'tomato-silver', name: '番茄烩银纹鱼', parts: ['silver', 'tomato'] },
  { id: 'citrus-bream', name: '柑橘蒸桃花鲷', parts: ['bream', 'citrus'] },
  { id: 'pumpkin-gold', name: '金鳞南瓜羹', parts: ['gold', 'pumpkin'] },
  { id: 'fisher-pot', name: '南湾渔夫锅', parts: ['bream', 'cabbage', 'silver'] },
  { id: 'clam-silver-soup', name: '蛤蜊银纹汤', parts: ['clam', 'silver'] },
  { id: 'tomato-clam', name: '番茄蛤蜊汤', parts: ['clam', 'tomato'] },
  { id: 'pumpkin-clam', name: '南瓜蛤蜊浓汤', parts: ['clam', 'pumpkin'] },
  { id: 'citrus-kelp', name: '柑橘海带沙拉', parts: ['citrus', 'kelp'] },
  { id: 'garden-pot', name: '田园蔬菜煲', parts: ['cabbage', 'pumpkin', 'tomato'] },
  { id: 'reef-pot', name: '潮池海鲜锅', parts: ['clam', 'conch', 'kelp'] },
  { id: 'gold-silver-soup', name: '金银鲜鱼汤', parts: ['gold', 'silver'] },
]);

const RECIPE_BY_KEY = new Map(RECIPES.map((r) => [r.parts.join('+'), r]));

/** 黑暗料理：这两种搭配怎么炖都救不回来。 */
const DARK = Object.freeze([
  { id: 'dark-pumpkin', name: '橘皮南瓜糊', needs: ['citrus', 'pumpkin'] },
  { id: 'dark-fish', name: '三鱼乱炖', only: ['bream', 'gold', 'silver'] },
]);

/** 意外新菜按主料定做法，主料是这几样里优先级最高的那一样。 */
const MAIN_ORDER = ['gold', 'bream', 'silver', 'conch', 'clam', 'kelp', 'pumpkin', 'tomato', 'cabbage', 'citrus'];

/** 做法 → 用哪只碗碟。 */
const FORM_MODEL = Object.freeze({
  汤: 'gen-soup',
  浓汤: 'gen-soup',
  羹: 'gen-soup',
  蒸: 'gen-plate',
  烩: 'gen-plate',
  沙拉: 'gen-plate',
  煲: 'gen-pot',
});

/** 菜的种类。 */
export const DISH_KINDS = Object.freeze({ recipe: '招牌菜', surprise: '意外新菜', dark: '黑暗料理' });

/** 招牌菜与意外新菜的基础心意值。 */
const HEART_BASE = Object.freeze({ recipe: 12, surprise: 6, dark: 0 });

/** 背包里最多放多少：一份菜、几条鱼、几道菜。 */
export const STOCK_LIMIT = 99;
export const FISH_LIMIT = 30;
export const DISH_LIMIT = 20;

/** 一锅至少两样、至多三样。 */
export const POT_MIN = 2;
export const POT_MAX = 3;

/** 新的食材柜。 */
export function defaultFood() {
  return {
    /** 每条鱼一件：鱼种、大小、什么时候钓到的。 */
    fish: [],
    /** 其余食材按份数存。 */
    stock: {},
    /** 做好的菜：每道一件，带着用了什么。 */
    dishes: [],
    /** 每道招牌菜做过几次。 */
    recipes: {},
    /** 每种鱼钓到过几条。 */
    caught: {},
    stats: { cooked: 0, served: 0, catFed: 0 },
  };
}

const uidOk = (v) => typeof v === 'string' && /^[a-z0-9]{1,24}$/.test(v);
const when = (v) => Math.max(0, Math.floor(Number(v)) || 0);
const countOf = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));

/**
 * 把一锅食材规整成 `{ id, size? }`：鱼一定带大小。
 *
 * 不是两到三样认识的食材就返回 null。
 */
export function normalizeParts(parts) {
  if (!Array.isArray(parts) || parts.length < POT_MIN || parts.length > POT_MAX) return null;
  const out = [];
  for (const p of parts) {
    const id = typeof p === 'string' ? p : p?.id;
    const ing = ingredientById(id);
    if (!ing) return null;
    if (ing.kind === 'fish') {
      const size = sizeById(typeof p === 'string' ? '' : p.size) || FISH_SIZES[0];
      const uid = typeof p === 'string' ? '' : p.uid;
      out.push(uidOk(uid) ? { id: ing.id, size: size.id, uid } : { id: ing.id, size: size.id });
    } else {
      out.push({ id: ing.id });
    }
  }
  return out;
}

function formOf(ids) {
  const has = (id) => ids.includes(id);
  const fish = ids.some((id) => isFish(id));
  const shell = ids.some((id) => ingredientById(id).kind === 'shell');
  if (fish) {
    if (has('citrus')) return '蒸';
    if (has('pumpkin')) return '羹';
    if (has('tomato')) return '烩';
    if (has('cabbage')) return '煲';
    return '汤';
  }
  if (shell) {
    if (has('pumpkin')) return '浓汤';
    if (has('cabbage')) return '煲';
    return '汤';
  }
  if (has('kelp')) return '沙拉';
  if (has('pumpkin')) return '羹';
  return has('citrus') ? '沙拉' : '煲';
}

/** 蒸和烩是动词，放在主料前面；汤、羹、煲、沙拉是名词，垫在最后。 */
const VERB_FORMS = new Set(['蒸', '烩']);

/** 意外新菜的名字：辅料 + 主料，做法夹在中间或垫在最后。 */
function surpriseName(ids) {
  const main = MAIN_ORDER.find((id) => ids.includes(id));
  const others = MAIN_ORDER.filter((id) => id !== main && ids.includes(id));
  const form = formOf(ids);
  const head = others.map((id) => ingredientById(id).name).join('');
  const tail = ingredientById(main).name;
  return VERB_FORMS.has(form) ? head + form + tail : head + tail + form;
}

/**
 * 这一锅会出什么菜：招牌菜、意外新菜还是黑暗料理。
 *
 * 鱼越大心意越足；黑暗料理没有心意。
 */
export function cookResult(parts) {
  const list = normalizeParts(parts);
  if (!list) return null;
  const ids = list.map((p) => p.id);
  const key = [...ids].sort().join('+');
  const dark = DARK.find((d) =>
    d.only ? d.only.join('+') === key : d.needs.every((id) => ids.includes(id)),
  );
  if (dark) return { kind: 'dark', recipe: dark.id, name: dark.name, model: dark.id, heart: 0 };
  const recipe = RECIPE_BY_KEY.get(key);
  const bonus = list.reduce((sum, p) => sum + (p.size ? sizeById(p.size).heart : 0), 0);
  if (recipe) {
    return { kind: 'recipe', recipe: recipe.id, name: recipe.name, model: recipe.id, heart: HEART_BASE.recipe + bonus };
  }
  const form = formOf(ids);
  return {
    kind: 'surprise',
    recipe: '',
    name: surpriseName(ids),
    model: FORM_MODEL[form],
    heart: HEART_BASE.surprise + bonus,
  };
}

/** 把读到的（可能损坏的）食材柜规整成合法状态。 */
export function sanitizeFood(raw) {
  const base = defaultFood();
  if (!raw || typeof raw !== 'object') return base;
  const fish = [];
  const fishUids = new Set();
  for (const f of Array.isArray(raw.fish) ? raw.fish : []) {
    if (!f || !isFish(f.id) || !sizeById(f.size) || !uidOk(f.uid) || fishUids.has(f.uid)) continue;
    fishUids.add(f.uid);
    fish.push({ uid: f.uid, id: f.id, size: f.size, at: when(f.at) });
  }
  const stock = {};
  for (const ing of INGREDIENTS) {
    if (ing.kind !== 'fish') stock[ing.id] = countOf(raw.stock?.[ing.id], STOCK_LIMIT);
  }
  const dishes = [];
  const dishUids = new Set();
  for (const d of Array.isArray(raw.dishes) ? raw.dishes : []) {
    if (!d || !uidOk(d.uid) || dishUids.has(d.uid)) continue;
    const parts = normalizeParts(d.parts);
    const result = parts && cookResult(parts);
    if (!result) continue;
    dishUids.add(d.uid);
    dishes.push({ uid: d.uid, ...result, parts: parts.map(({ id, size }) => (size ? { id, size } : { id })), at: when(d.at) });
  }
  const recipes = {};
  for (const r of RECIPES) recipes[r.id] = countOf(raw.recipes?.[r.id], 99999);
  const caught = {};
  for (const ing of INGREDIENTS) {
    if (ing.kind === 'fish') caught[ing.id] = countOf(raw.caught?.[ing.id], 99999);
  }
  return {
    fish: fish.slice(-FISH_LIMIT),
    stock,
    dishes: dishes.slice(-DISH_LIMIT),
    recipes,
    caught,
    stats: {
      cooked: countOf(raw.stats?.cooked, 99999),
      served: countOf(raw.stats?.served, 99999),
      catFed: countOf(raw.stats?.catFed, 99999),
    },
  };
}

/**
 * 采到一样食材。
 *
 * 鱼是一条一件（`opts.uid` 是它的编号，`opts.size` 是大小），其余按份数加一。
 */
export function gatherFood(food, id, opts = {}) {
  const ing = ingredientById(id);
  if (!ing) return { ok: false, reason: 'unknown', food };
  if (ing.kind === 'fish') {
    if (!uidOk(opts.uid)) return { ok: false, reason: 'unknown', food };
    if (food.fish.length >= FISH_LIMIT) return { ok: false, reason: 'full', food };
    const size = sizeById(opts.size) || FISH_SIZES[0];
    return {
      ok: true,
      food: {
        ...food,
        fish: [...food.fish, { uid: opts.uid, id: ing.id, size: size.id, at: when(opts.at) }],
        caught: { ...food.caught, [ing.id]: (food.caught[ing.id] || 0) + 1 },
      },
    };
  }
  const have = food.stock[ing.id] || 0;
  if (have >= STOCK_LIMIT) return { ok: false, reason: 'full', food };
  return { ok: true, food: { ...food, stock: { ...food.stock, [ing.id]: have + 1 } } };
}

/**
 * 下锅：食材从柜子里扣掉，出锅的菜放进背包。
 *
 * 鱼按点名的编号拿（没点名就拿这一种里最先钓到的），同一条鱼不能下两次。
 */
export function cookFood(food, parts, opts = {}) {
  const list = normalizeParts(parts);
  if (!list) return { ok: false, reason: 'invalid', food };
  if (!uidOk(opts.uid)) return { ok: false, reason: 'invalid', food };
  if (food.dishes.length >= DISH_LIMIT) return { ok: false, reason: 'full', food };

  const fish = [...food.fish];
  const taken = [];
  for (const p of list) {
    if (!p.size) continue;
    let index = p.uid ? fish.findIndex((f) => f.uid === p.uid && f.id === p.id) : -1;
    if (index < 0) index = fish.findIndex((f, i) => f.id === p.id && !taken.includes(i));
    if (index < 0 || taken.includes(index)) return { ok: false, reason: 'missing', food };
    taken.push(index);
    p.size = fish[index].size;
  }
  const stock = { ...food.stock };
  for (const p of list) {
    if (p.size) continue;
    if ((stock[p.id] || 0) < 1) return { ok: false, reason: 'missing', food };
    stock[p.id] -= 1;
  }

  const result = cookResult(list);
  const dish = {
    uid: opts.uid,
    ...result,
    parts: list.map(({ id, size }) => (size ? { id, size } : { id })),
    at: when(opts.at),
  };
  const firstTime = result.kind === 'recipe' && !food.recipes[result.recipe];
  return {
    ok: true,
    food: {
      ...food,
      fish: fish.filter((_, i) => !taken.includes(i)),
      stock,
      dishes: [...food.dishes, dish],
      recipes: result.kind === 'recipe' ? { ...food.recipes, [result.recipe]: (food.recipes[result.recipe] || 0) + 1 } : food.recipes,
      stats: { ...food.stats, cooked: food.stats.cooked + 1 },
    },
    dish,
    firstTime,
  };
}

/** 小猫只吃带鱼或贝类的菜，黑暗料理它看都不看。 */
export function catLikes(dish) {
  return (
    dish?.kind !== 'dark' &&
    (dish?.parts || []).some((p) => isFish(p.id) || ingredientById(p.id)?.kind === 'shell')
  );
}

/**
 * 把一道菜端出去：给 Miya 吃，或者分给小猫。
 *
 * 菜从背包里消失；`heart` 是 Miya 因此加的好感度（分给小猫只算一半）。
 */
export function serveDish(food, uid, who) {
  const dish = food.dishes.find((d) => d.uid === String(uid || ''));
  if (!dish) return { ok: false, reason: 'unknown', food };
  if (who !== 'miya' && who !== 'cat') return { ok: false, reason: 'unknown', food };
  if (who === 'cat' && !catLikes(dish)) return { ok: false, reason: 'refused', food };
  return {
    ok: true,
    food: {
      ...food,
      dishes: food.dishes.filter((d) => d.uid !== dish.uid),
      stats: {
        ...food.stats,
        served: food.stats.served + (who === 'miya' ? 1 : 0),
        catFed: food.stats.catFed + (who === 'cat' ? 1 : 0),
      },
    },
    dish,
    heart: who === 'cat' ? Math.ceil(dish.heart / 2) : dish.heart,
  };
}

/** 丢掉一样食材或一道菜：`food:<id>`、`fish:<uid>`、`dish:<uid>`。 */
export function discardFood(food, key) {
  const [kind, id] = String(key || '').split(':');
  if (kind === 'dish') {
    if (!food.dishes.some((d) => d.uid === id)) return { ok: false, reason: 'unknown', food };
    return { ok: true, food: { ...food, dishes: food.dishes.filter((d) => d.uid !== id) } };
  }
  if (kind === 'fish') {
    if (!food.fish.some((f) => f.uid === id)) return { ok: false, reason: 'unknown', food };
    return { ok: true, food: { ...food, fish: food.fish.filter((f) => f.uid !== id) } };
  }
  if (kind === 'food' && ingredientById(id) && !isFish(id) && (food.stock[id] || 0) > 0) {
    return { ok: true, food: { ...food, stock: { ...food.stock, [id]: food.stock[id] - 1 } } };
  }
  return { ok: false, reason: 'unknown', food };
}

/** 一道菜用了什么：「银纹鱼（中）、海带」。 */
export function partsText(parts) {
  return (parts || [])
    .map((p) => {
      const ing = ingredientById(p.id);
      const size = p.size ? sizeById(p.size) : null;
      return ing ? ing.name + (size ? `（${size.name}）` : '') : '';
    })
    .filter(Boolean)
    .join('、');
}

const iconOf = (id) => `/assets/food/icons/${id}.webp`;

function item(base) {
  return {
    cover: '',
    video: '',
    reverseVideo: '',
    poster: '',
    media: '',
    mediaType: '',
    place: '',
    unlocked: true,
    builtin: false,
    trashed: false,
    ...base,
  };
}

/** 背包里的食材与食物：给界面看的每件东西。 */
export function foodItems(food) {
  const f = food || defaultFood();
  const items = [];
  for (const ing of INGREDIENTS) {
    if (ing.kind === 'fish') continue;
    const count = f.stock[ing.id] || 0;
    if (!count) continue;
    items.push(
      item({
        key: `food:${ing.id}`,
        id: ing.id,
        category: 'food',
        label: ing.name,
        word: `来自${ing.from}，拿到厨房下锅。`,
        image: iconOf(ing.id),
        count,
        unlockedAt: 0,
      }),
    );
  }
  for (const fish of f.fish) {
    const ing = ingredientById(fish.id);
    const size = sizeById(fish.size);
    items.push(
      item({
        key: `fish:${fish.uid}`,
        id: fish.id,
        category: 'food',
        label: `${ing.name}（${size.name}）`,
        word: `在${ing.from}钓到的${size.name}鱼，越大心意越足。`,
        image: iconOf(fish.id),
        size: fish.size,
        fishUid: fish.uid,
        unlockedAt: fish.at,
      }),
    );
  }
  for (const dish of f.dishes) {
    items.push(
      item({
        key: `dish:${dish.uid}`,
        id: dish.uid,
        category: 'dish',
        label: dish.name,
        word: `${DISH_KINDS[dish.kind]} · 用了 ${partsText(dish.parts)} · 心意 ${dish.heart}`,
        image: iconOf(dish.model),
        heart: dish.heart,
        kind: dish.kind,
        recipe: dish.recipe,
        model: dish.model,
        parts: dish.parts,
        unlockedAt: dish.at,
      }),
    );
  }
  return items;
}

/** 食谱：每道招牌菜与它做过几次。 */
export function recipeBook(food) {
  const f = food || defaultFood();
  return RECIPES.map((r) => ({
    id: r.id,
    name: r.name,
    parts: r.parts.map((id) => ingredientById(id).name),
    cooked: f.recipes[r.id] || 0,
  }));
}
