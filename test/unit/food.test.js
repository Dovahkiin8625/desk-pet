import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISH_LIMIT,
  FISH_LIMIT,
  FISH_SIZES,
  INGREDIENTS,
  RECIPES,
  catLikes,
  cookFood,
  cookResult,
  defaultFood,
  discardFood,
  foodItems,
  gatherFood,
  partsText,
  recipeBook,
  sanitizeFood,
  serveDish,
} from '../../src/shared/food.js';

const withFood = (...steps) =>
  steps.reduce((food, [id, opts]) => {
    const r = gatherFood(food, id, opts);
    assert.equal(r.ok, true, id);
    return r.food;
  }, defaultFood());

test('十种食材：三种鱼、菜园三样、花房一样、潮池三样', () => {
  assert.equal(INGREDIENTS.length, 10);
  assert.deepEqual(INGREDIENTS.filter((it) => it.kind === 'fish').map((it) => it.id), ['silver', 'bream', 'gold']);
  assert.deepEqual(FISH_SIZES.map((it) => it.id), ['s', 'm', 'l']);
});

test('十二道招牌菜，每一道用的都是认识的食材', () => {
  assert.equal(RECIPES.length, 12);
  assert.equal(new Set(RECIPES.map((r) => r.id)).size, 12);
  for (const r of RECIPES) {
    assert.ok(r.parts.length >= 2 && r.parts.length <= 3, r.id);
    for (const id of r.parts) assert.ok(INGREDIENTS.some((it) => it.id === id), r.id + ' ' + id);
  }
});

test('食谱上的搭配出招牌菜，顺序无关', () => {
  for (const r of RECIPES) {
    const result = cookResult([...r.parts].reverse());
    assert.equal(result.kind, 'recipe');
    assert.equal(result.recipe, r.id);
    assert.equal(result.name, r.name);
    assert.equal(result.model, r.id);
    assert.equal(result.heart, 12);
  }
});

test('食谱外的搭配出意外新菜，名字由辅料、做法和主料拼成', () => {
  assert.equal(cookResult(['silver', 'cabbage']).name, '卷心菜银纹鱼煲');
  assert.equal(cookResult(['silver', 'cabbage']).model, 'gen-pot');
  assert.equal(cookResult(['conch', 'tomato']).name, '番茄海螺汤');
  assert.equal(cookResult(['kelp', 'cabbage']).name, '卷心菜海带沙拉');
  assert.equal(cookResult(['citrus', 'tomato']).name, '柑橘番茄沙拉');
  assert.equal(cookResult(['silver', 'silver']).name, '银纹鱼汤');
  assert.equal(cookResult(['bream', 'gold']).name, '桃花鲷金鳞鱼汤');
  assert.equal(cookResult(['silver', 'tomato']).name, '番茄烩银纹鱼');
  assert.equal(cookResult(['silver', 'citrus']).name, '柑橘蒸银纹鱼');
  assert.equal(cookResult(['silver', 'silver']).kind, 'surprise');
  assert.equal(cookResult(['silver', 'silver']).heart, 6);
});

test('黑暗料理：柑橘配南瓜、三种鱼同锅', () => {
  const a = cookResult(['citrus', 'pumpkin']);
  assert.equal(a.kind, 'dark');
  assert.equal(a.name, '橘皮南瓜糊');
  assert.equal(a.heart, 0);
  assert.equal(cookResult(['citrus', 'pumpkin', 'tomato']).name, '橘皮南瓜糊');
  const b = cookResult(['gold', 'silver', 'bream']);
  assert.equal(b.kind, 'dark');
  assert.equal(b.name, '三鱼乱炖');
  // 两种鱼不算。
  assert.equal(cookResult(['bream', 'silver']).kind, 'surprise');
});

test('鱼越大，做出来的菜心意越足', () => {
  const heart = (size) => cookResult([{ id: 'gold', size }, 'pumpkin']).heart;
  assert.equal(heart('s'), 12);
  assert.equal(heart('m'), 14);
  assert.equal(heart('l'), 16);
  assert.equal(cookResult([{ id: 'silver', size: 'l' }, { id: 'silver', size: 'l' }]).heart, 14);
});

test('一锅只收两到三样认识的食材', () => {
  assert.equal(cookResult(['tomato']), null);
  assert.equal(cookResult(['tomato', 'cabbage', 'pumpkin', 'kelp']), null);
  assert.equal(cookResult(['tomato', 'nope']), null);
  assert.equal(cookResult(['tomato', 'cabbage']).kind, 'surprise');
});

test('采到的食材进柜子：鱼一条一件，其余按份数', () => {
  const food = withFood(['tomato'], ['tomato'], ['silver', { uid: 'f1', size: 'l', at: 5 }]);
  assert.equal(food.stock.tomato, 2);
  assert.deepEqual(food.fish, [{ uid: 'f1', id: 'silver', size: 'l', at: 5 }]);
  assert.equal(food.caught.silver, 1);
  assert.equal(gatherFood(food, 'nope').ok, false);
  assert.equal(gatherFood(food, 'silver').ok, false);
  assert.equal(gatherFood(defaultFood(), 'tomato', { at: 1 }).food.stock.tomato, 1);
});

test('柜子满了就采不进来', () => {
  let food = defaultFood();
  for (let i = 0; i < FISH_LIMIT; i += 1) food = gatherFood(food, 'bream', { uid: 'f' + i, size: 's' }).food;
  assert.equal(gatherFood(food, 'bream', { uid: 'extra', size: 's' }).reason, 'full');
});

test('下锅：扣掉食材，出锅的菜放进背包，食谱记一次', () => {
  const food = withFood(['tomato'], ['kelp'], ['kelp']);
  const r = cookFood(food, ['kelp', 'tomato'], { uid: 'd1', at: 9 });
  assert.equal(r.ok, true);
  assert.equal(r.firstTime, false);
  assert.equal(r.food.stock.kelp, 1);
  assert.equal(r.food.stock.tomato, 0);
  assert.deepEqual(r.dish, {
    uid: 'd1',
    kind: 'surprise',
    recipe: '',
    name: '番茄海带沙拉',
    model: 'gen-plate',
    heart: 6,
    parts: [{ id: 'kelp' }, { id: 'tomato' }],
    at: 9,
  });
  assert.equal(r.food.stats.cooked, 1);
  const again = cookFood(food, [{ id: 'kelp' }, { id: 'silver' }], { uid: 'd2' });
  assert.equal(again.reason, 'missing');
});

test('第一次做出招牌菜算学会，食谱上记着', () => {
  const food = withFood(['tomato'], ['cabbage'], ['pumpkin']);
  const first = cookFood(food, ['pumpkin', 'tomato', 'cabbage'], { uid: 'd1' });
  assert.equal(first.firstTime, true);
  assert.equal(first.food.recipes['garden-pot'], 1);
  const restocked = ['tomato', 'cabbage', 'pumpkin'].reduce((f, id) => gatherFood(f, id).food, first.food);
  const second = cookFood(restocked, ['tomato', 'cabbage', 'pumpkin'], { uid: 'd2' });
  assert.equal(second.firstTime, false);
  assert.equal(second.food.recipes['garden-pot'], 2);
  const book = recipeBook(second.food);
  assert.equal(book.length, 12);
  assert.deepEqual(book.find((r) => r.id === 'garden-pot'), {
    id: 'garden-pot',
    name: '田园蔬菜煲',
    parts: ['卷心菜', '南瓜', '番茄'],
    cooked: 2,
  });
});

test('鱼按点名的那一条下锅，同一条不能下两次', () => {
  const food = withFood(
    ['silver', { uid: 'f1', size: 'l' }],
    ['silver', { uid: 'f2', size: 's' }],
  );
  const both = cookFood(food, [{ id: 'silver', uid: 'f1' }, { id: 'silver', uid: 'f2' }], { uid: 'd1' });
  assert.equal(both.ok, true);
  assert.equal(both.dish.heart, 10);
  assert.equal(both.food.fish.length, 0);
  assert.equal(cookFood(food, [{ id: 'silver', uid: 'f1' }, { id: 'silver', uid: 'f1' }], { uid: 'd2' }).reason, 'missing');
  // 没点名就拿这一种里还没下锅的那条。
  const auto = cookFood(food, [{ id: 'silver', uid: 'f1' }, { id: 'silver' }], { uid: 'd3' });
  assert.equal(auto.ok, true);
  assert.deepEqual(auto.dish.parts, [{ id: 'silver', size: 'l' }, { id: 'silver', size: 's' }]);
  assert.equal(auto.food.fish.length, 0);
  // 点名的鱼得是那个鱼种。
  assert.equal(cookFood(food, [{ id: 'bream', uid: 'f1' }, { id: 'silver', uid: 'f2' }], { uid: 'd4' }).reason, 'missing');
});

test('背包里的菜放满了就不再下锅', () => {
  let food = withFood(['tomato'], ['kelp']);
  for (let i = 0; i < DISH_LIMIT; i += 1) {
    food = { ...food, stock: { tomato: 1, kelp: 1 } };
    food = cookFood(food, ['kelp', 'tomato'], { uid: 'd' + i }).food;
  }
  assert.equal(cookFood({ ...food, stock: { tomato: 1, kelp: 1 } }, ['kelp', 'tomato'], { uid: 'dx' }).reason, 'full');
});

test('端给 Miya：菜没了，好感度是菜的心意', () => {
  const food = withFood(['tomato'], ['kelp']);
  const cooked = cookFood(food, ['kelp', 'tomato'], { uid: 'd1' }).food;
  const r = serveDish(cooked, 'd1', 'miya');
  assert.equal(r.ok, true);
  assert.equal(r.heart, 6);
  assert.equal(r.food.dishes.length, 0);
  assert.equal(r.food.stats.served, 1);
  assert.equal(serveDish(cooked, 'nope', 'miya').reason, 'unknown');
});

test('分给小猫：只吃带鱼或贝类的菜，黑暗料理不碰', () => {
  const veg = cookFood(withFood(['tomato'], ['kelp']), ['kelp', 'tomato'], { uid: 'd1' }).food;
  assert.equal(catLikes(veg.dishes[0]), false);
  assert.equal(serveDish(veg, 'd1', 'cat').reason, 'refused');
  assert.equal(veg.dishes.length, 1);

  const sea = cookFood(withFood(['clam'], ['kelp']), ['kelp', 'clam'], { uid: 'd2' }).food;
  assert.equal(catLikes(sea.dishes[0]), true);
  const r = serveDish(sea, 'd2', 'cat');
  assert.equal(r.ok, true);
  assert.equal(r.heart, 3);
  assert.equal(r.food.stats.catFed, 1);

  const dark = cookFood(withFood(['citrus'], ['pumpkin'], ['clam']), ['citrus', 'pumpkin', 'clam'], { uid: 'd3' }).food;
  assert.equal(catLikes(dark.dishes[0]), false);
  assert.equal(serveDish(dark, 'd3', 'cat').reason, 'refused');
  assert.equal(serveDish(dark, 'd3', 'miya').heart, 0);
});

test('丢掉：一份菜、一条鱼、一道菜', () => {
  const food = withFood(['tomato'], ['tomato'], ['silver', { uid: 'f1', size: 'm' }]);
  const cooked = cookFood(food, ['tomato', 'tomato'], { uid: 'd1' }).food;
  assert.equal(discardFood(food, 'food:tomato').food.stock.tomato, 1);
  assert.equal(discardFood(cooked, 'fish:f1').food.fish.length, 0);
  assert.equal(discardFood(cooked, 'dish:d1').food.dishes.length, 0);
  assert.equal(discardFood(cooked, 'dish:nope').ok, false);
  assert.equal(discardFood(cooked, 'food:silver').ok, false);
  assert.equal(discardFood(cooked, 'food:tomato').ok, false);
});

test('存档里的坏数据丢掉，菜按食材重新算', () => {
  const s = sanitizeFood({
    fish: [
      { uid: 'f1', id: 'silver', size: 'l', at: 5 },
      { uid: 'f1', id: 'bream', size: 's', at: 6 },
      { uid: 'bad uid', id: 'gold', size: 's' },
      { uid: 'f2', id: 'tomato', size: 's' },
      { uid: 'f3', id: 'gold', size: 'xl' },
    ],
    stock: { tomato: 3, bogus: 5, silver: 2, kelp: -1 },
    dishes: [
      { uid: 'd1', parts: ['citrus', 'pumpkin'], name: '乱写的', heart: 99, at: 7 },
      { uid: 'd2', parts: ['tomato'] },
      { uid: 'd1', parts: ['tomato', 'kelp'] },
    ],
    recipes: { 'garden-pot': 2, nope: 1 },
    caught: { silver: 1, bogus: 9 },
    stats: { cooked: 2, served: -3 },
  });
  assert.deepEqual(s.fish, [{ uid: 'f1', id: 'silver', size: 'l', at: 5 }]);
  assert.deepEqual(s.stock, { tomato: 3, cabbage: 0, pumpkin: 0, citrus: 0, clam: 0, conch: 0, kelp: 0 });
  assert.deepEqual(s.dishes, [
    {
      uid: 'd1',
      kind: 'dark',
      recipe: 'dark-pumpkin',
      name: '橘皮南瓜糊',
      model: 'dark-pumpkin',
      heart: 0,
      parts: [{ id: 'citrus' }, { id: 'pumpkin' }],
      at: 7,
    },
  ]);
  assert.equal(Object.keys(s.recipes).length, 12);
  assert.equal(s.recipes['garden-pot'], 2);
  assert.deepEqual(s.caught, { silver: 1, bream: 0, gold: 0 });
  assert.deepEqual(s.stats, { cooked: 2, served: 0, catFed: 0 });
  assert.deepEqual(sanitizeFood(null), defaultFood());
  assert.deepEqual(sanitizeFood('nope'), defaultFood());
});

test('背包里的食材与食物', () => {
  const food = withFood(['tomato'], ['tomato'], ['silver', { uid: 'f1', size: 'm', at: 4 }]);
  const cooked = cookFood(food, ['tomato', 'tomato'], { uid: 'd1', at: 8 }).food;
  const items = foodItems(cooked);
  assert.deepEqual(items.map((it) => it.key), ['fish:f1', 'dish:d1']);
  const fish = items[0];
  assert.equal(fish.category, 'food');
  assert.equal(fish.label, '银纹鱼（中）');
  assert.equal(fish.image, '/assets/food/icons/silver.webp');
  assert.equal(fish.unlockedAt, 4);
  const dish = items[1];
  assert.equal(dish.category, 'dish');
  assert.equal(dish.label, '番茄煲');
  assert.equal(dish.image, '/assets/food/icons/gen-pot.webp');
  assert.equal(dish.heart, 6);
  assert.equal(dish.kind, 'surprise');
  assert.equal(dish.word, '意外新菜 · 用了 番茄、番茄 · 心意 6');
  assert.equal(partsText([{ id: 'silver', size: 'm' }, { id: 'kelp' }]), '银纹鱼（中）、海带');

  const stocked = foodItems(food);
  assert.deepEqual(stocked.map((it) => it.key), ['food:tomato', 'fish:f1']);
  assert.equal(stocked[0].count, 2);
  for (const it of items) {
    assert.equal(it.unlocked, true);
    assert.equal(it.trashed, false);
    assert.equal(it.builtin, false);
  }
});
