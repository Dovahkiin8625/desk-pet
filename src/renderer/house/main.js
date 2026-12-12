/**
 * 小窝：客厅。
 *
 * 这一页是**一间真的房间**，不是一段片子的播放器：
 *   - 房间的几何由代码定义（一点透视的几个四边形），地板和墙是「可贴面」，
 *     材质用透视贴图铺上去；
 *   - 家具是带脚点的贴片，按纵深缩放、按 y 排序；
 *   - 角色是桌宠自己的动作片当精灵，能被家具挡住；
 *   - 摆件从背包里拖进来，位置存在成长存档里。
 */
import { Application, BLEND_MODES, Container, Graphics, Point, Rectangle, Sprite, Texture } from 'pixi7';
import { PROPS, propById } from '../../shared/backpack.js';
import {
  FLOOR_TOP,
  STAGE_H,
  STAGE_W,
  WINDOW,
  defaultPlacement,
  miyaHeight,
  newPlacement,
  sanitizeHouseState,
} from '../../shared/house.js';
import { Character } from './character.js';
import { Nature3D } from './nature.js';
import { Prop, glowTexture, handleTexture, shadowTexture } from './props.js';
import { RoomView, SKY_RECT, lightGrade } from './room.js';

const MODEL_DIR = '/assets/models/miya';
const OUTFIT = 'default';
const SCENE_DIR = '/assets/house/living';
const BACKPACK_DIR = '/assets/backpack';

const stageEl = document.getElementById('stage');
const bubbleEl = document.getElementById('bubble');
const drawerEl = document.getElementById('drawer');
const bagBodyEl = document.getElementById('bag-body');
const bagCountEl = document.getElementById('bag-count');
const ghostEl = document.getElementById('ghost');

// ---------------------------------------------------------------- 数据

/** 主进程给的状态：房间的样子、解锁了的装饰与唱片。 */
const view = (await window.pet?.houseView?.()) || {};
const state = sanitizeHouseState(view.layout, propById);
const unlockedProps = new Set(Array.isArray(view.props) ? view.props : []);
const records = Array.isArray(view.records) ? view.records : [];

/** 模型级清单：动作模板的唯一台账。 */
let modelManifest = { clips: [] };
try {
  const res = await fetch(`${MODEL_DIR}/avatar.json`);
  if (res.ok) modelManifest = await res.json();
} catch (err) {
  console.warn('[house] 模型清单没拿到', err);
}

/** 场景自己的动作片：转身与横向走。 */
let sceneManifest = { clips: [] };
try {
  const res = await fetch(`${SCENE_DIR}/manifest.json`);
  if (res.ok) sceneManifest = await res.json();
} catch (err) {
  console.warn('[house] 场景清单没拿到', err);
}

const CLIP_BY_ID = new Map();
for (const c of modelManifest.clips || []) CLIP_BY_ID.set(c.id, c);
for (const c of sceneManifest.clips || []) CLIP_BY_ID.set(c.id, c);

/** 动作片的地址：场景自己的片在场景目录，模型的片在模型目录。 */
function clipUrl(clip) {
  const file = String(clip.file || '');
  if (file.startsWith('clips/')) return `${SCENE_DIR}/${file}`;
  return `${MODEL_DIR}/${OUTFIT}/${file.split('/').map(encodeURIComponent).join('/')}`;
}

function resolveClip(id) {
  const clip = CLIP_BY_ID.get(id);
  if (!clip) return null;
  return { file: clip.file, url: clipUrl(clip), loop: clip.loop !== false };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`读不了 ${url}`));
    img.src = url;
  });
}

/** 装饰的素材：墙纸、地板与家具的贴片。 */
const propImages = new Map();
await Promise.all(PROPS.map(async (p) => {
  try {
    propImages.set(p.id, await loadImage(`${BACKPACK_DIR}/${p.file}`));
  } catch (err) {
    console.warn('[house] 道具读不出来', p.id, err);
  }
}));

// ---------------------------------------------------------------- 场景

const app = new Application({
  backgroundAlpha: 0,
  resizeTo: stageEl,
  antialias: true,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
});
stageEl.appendChild(app.view);

const root = new Container();
app.stage.addChild(root);

const room = new RoomView();
const roomTexture = Texture.from(room.canvas);
const roomSprite = new Sprite(roomTexture);
roomSprite.width = STAGE_W;
roomSprite.height = STAGE_H;
root.addChild(roomSprite);

// 天空层：在房间之上、角色之下——Miya 要能走到窗前面把窗外挡住。
const skyTexture = Texture.from(room.skyCanvas);
const skySprite = new Sprite(skyTexture);
skySprite.position.set(SKY_RECT.x, SKY_RECT.y);
root.addChild(skySprite);

const world = new Container();
world.sortableChildren = true;
root.addChild(world);

const glowTex = Texture.from(glowTexture());
const shadowTex = Texture.from(shadowTexture());
const handleTex = Texture.from(handleTexture());

/** 舞台是固定的 1280×720，窗口变了就整体缩放居中。 */
function layout() {
  const w = app.screen.width;
  const h = app.screen.height;
  const s = Math.min(w / STAGE_W, h / STAGE_H);
  root.scale.set(s);
  root.position.set((w - STAGE_W * s) / 2, (h - STAGE_H * s) / 2);
  app.stage.hitArea = new Rectangle(0, 0, w, h);
}
layout();
app.renderer.on('resize', layout);
app.stage.eventMode = 'static';

// ---------------------------------------------------------------- 浮尘

/** 光柱里的浮尘：白天在窗前，夜里在灯边。 */
const motes = new Container();
motes.blendMode = BLEND_MODES.ADD;
root.addChild(motes);
const moteList = [];
for (let i = 0; i < 46; i++) {
  const dot = new Graphics();
  dot.beginFill(0xffffff, 0.5).drawCircle(0, 0, 0.8 + Math.random() * 1.8).endFill();
  moteList.push({ dot, vy: 3 + Math.random() * 9, vx: (Math.random() - 0.5) * 6, phase: Math.random() * 6 });
  motes.addChild(dot);
}

function tickMotes(dt, t) {
  const night = state.room.period === 'night';
  for (const m of moteList) {
    m.dot.y -= (m.vy * dt) / 1000;
    m.dot.x += ((m.vx + Math.sin(t * 0.7 + m.phase) * 5) * dt) / 1000;
    if (m.dot.y < WINDOW.y1 * STAGE_H - 40) {
      m.dot.y = STAGE_H - 20;
      m.dot.x = WINDOW.x0 * STAGE_W - 200 + Math.random() * ((WINDOW.x1 - WINDOW.x0) * STAGE_W + 420);
    }
    m.dot.alpha = night ? 0.1 : 0.28 + Math.sin(t * 1.3 + m.phase) * 0.12;
  }
}

// ---------------------------------------------------------------- 角色

const character = new Character({
  resolveClip,
  tint: () => lightGrade(state.room.period, warmth()).tint,
});
world.addChild(character.view);

// ---------------------------------------------------------------- 摆件

/** 场景里的摆件：id → 实例。 */
const propItems = new Map();
let selected = null;

/** 屋里点着的灯给房间带来多少暖意。 */
function warmth() {
  let sum = 0;
  for (const item of propItems.values()) sum += item.warmth;
  return Math.min(1, sum);
}

/** 选中的道具亮一个圈。 */
function updateSelection() {
  const tint = lightGrade(state.room.period, warmth()).tint;
  for (const item of propItems.values()) item.setSelected(item === selected, tint);
}

function syncProps() {
  const seen = new Set();
  for (const data of state.props) {
    const def = propById(data.id);
    if (!def) continue;
    seen.add(data.id);
    let item = propItems.get(data.id);
    if (!item) {
      const image = propImages.get(data.id);
      if (!image) continue;
      item = new Prop({
        def,
        data,
        art: Texture.from(image),
        glow: glowTex,
        shadow: shadowTex,
        handle: handleTex,
      });
      propItems.set(data.id, item);
      world.addChild(item.view);
      item.art.eventMode = 'static';
      item.art.on('pointerdown', (e) => onPropPointerDown(e, item));
      item.handle.eventMode = 'static';
      item.handle.on('pointerdown', (e) => onHandlePointerDown(e, item));
    } else {
      item.data = data;
      item.applyTransform();
    }
  }
  for (const [id, item] of propItems) {
    if (seen.has(id)) continue;
    world.removeChild(item.view);
    item.view.destroy({ children: true });
    propItems.delete(id);
  }
  updateSelection();
}

/** 换房间的材质：墙纸与地板。 */
function syncMaterial() {
  const wall = propById(state.room.wall) || PROPS.find((p) => p.kind === 'wall');
  const floor = propById(state.room.floor) || PROPS.find((p) => p.kind === 'floor');
  room.setMaterial(propImages.get(wall?.id) || null, propImages.get(floor?.id) || null);
  redrawRoom();
}

/** 重画房间：材质或灯光变了就要重来一遍。 */
function redrawRoom() {
  room.draw({ period: state.room.period, warmth: warmth() });
  roomTexture.update();
  updateSelection();
  character.applyScale();
}

// ---------------------------------------------------------------- 存盘

let saveTimer = null;
function save() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    window.pet?.saveHouseLayout?.(state)?.catch?.(() => {});
  }, 300);
}

// ---------------------------------------------------------------- 界面

/** Miya 头顶冒一个泡。 */
function speak(text) {
  const head = character.view.toGlobal(new Point(0, 0));
  const rect = app.view.getBoundingClientRect();
  bubbleEl.textContent = text;
  bubbleEl.style.display = 'block';
  bubbleEl.style.left = `${rect.left + head.x}px`;
  bubbleEl.style.top = `${rect.top + head.y - miyaHeight(character.foot.y) * STAGE_H - 12}px`;
  setTimeout(() => { bubbleEl.style.display = 'none'; }, 2200);
}

/** 背包里能用的东西：解锁了的装饰。 */
function buildBag() {
  bagBodyEl.replaceChildren();
  const owned = PROPS.filter((p) => unlockedProps.has(p.id));
  bagCountEl.textContent = `${owned.length} 件`;

  const group = (title) => {
    const wrap = document.createElement('div');
    wrap.className = 'bag-group';
    const h = document.createElement('h4');
    h.textContent = title;
    wrap.appendChild(h);
    const grid = document.createElement('div');
    grid.className = 'bag-grid';
    wrap.appendChild(grid);
    bagBodyEl.appendChild(wrap);
    return grid;
  };

  const rooms = group('房间');
  for (const p of owned.filter((x) => x.kind === 'wall' || x.kind === 'floor')) {
    rooms.appendChild(chip(p, true));
  }
  const furniture = group('家具');
  for (const p of owned.filter((x) => x.kind === 'furniture')) {
    furniture.appendChild(chip(p, false));
  }
  if (!owned.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = '还没有解锁装饰。升一级就会开出一件。';
    bagBodyEl.appendChild(empty);
  }
}

/** 背包里的一件东西。 */
function chip(prop, isRoom) {
  const el = document.createElement('div');
  el.className = 'bag-chip';
  const img = document.createElement('img');
  img.src = `${BACKPACK_DIR}/${prop.file}`;
  img.alt = prop.label;
  el.appendChild(img);
  const lv = document.createElement('span');
  lv.className = 'lv';
  lv.textContent = `Lv${prop.level}`;
  el.appendChild(lv);
  el.title = prop.label;

  if (isRoom) {
    // 墙面与地板：点一下就换。
    el.addEventListener('click', () => {
      state.room[prop.kind] = prop.id;
      syncMaterial();
      save();
      buildBag();
    });
    return el;
  }

  const placed = state.props.some((x) => x.id === prop.id);
  el.classList.toggle('placed', placed);
  if (placed) {
    el.title = `${prop.label}（已经摆过了）`;
    return el;
  }
  el.addEventListener('pointerdown', (e) => startDragFromBag(e, prop));
  return el;
}

/** 从背包里拖一件东西出来。 */
function startDragFromBag(e, prop) {
  e.preventDefault();
  ghostEl.innerHTML = '';
  const img = document.createElement('img');
  img.src = `${BACKPACK_DIR}/${prop.file}`;
  ghostEl.appendChild(img);
  ghostEl.hidden = false;
  moveGhost(e.clientX, e.clientY);

  const onMove = (ev) => moveGhost(ev.clientX, ev.clientY);
  const onUp = (ev) => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    ghostEl.hidden = true;
    const over = stageEl.getBoundingClientRect();
    if (ev.clientX < over.left || ev.clientX > over.right) return;
    if (ev.clientY < over.top || ev.clientY > over.bottom) return;
    placeProp(prop, ev.clientX, ev.clientY);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function moveGhost(x, y) {
  ghostEl.style.left = `${x}px`;
  ghostEl.style.top = `${y}px`;
}

/** 把一件东西放进屋里。 */
function placeProp(prop, clientX, clientY) {
  const spot = newPlacement(prop);
  const data = defaultPlacement(prop, spot.x, spot.y);
  state.props.push(data);
  syncProps();
  buildBag();
  const at = clientToScene(clientX, clientY);
  propItems.get(prop.id)?.place(at.x, at.y);
  save();
}

/** 屏幕坐标 → 场景归一化坐标。 */
function clientToScene(clientX, clientY) {
  const rect = app.view.getBoundingClientRect();
  const x = (clientX - rect.left - root.x) / root.scale.x;
  const y = (clientY - rect.top - root.y) / root.scale.y;
  return { x: x / STAGE_W, y: y / STAGE_H };
}

/** 指针事件的坐标 → 场景归一化坐标。 */
function toScene(e) {
  const p = root.toLocal(e.global);
  return { x: p.x / STAGE_W, y: p.y / STAGE_H };
}

// ---------------------------------------------------------------- 交互

let drag = null;
let scaling = null;

/** 点住摆件：动就是拖，不动就是点它。 */
function onPropPointerDown(e, item) {
  selected = item;
  updateSelection();
  const p = toScene(e);
  drag = {
    item,
    dx: item.data.x - p.x,
    dy: item.data.y - p.y,
    moved: false,
    startX: e.global.x,
    startY: e.global.y,
  };
}

function onHandlePointerDown(e, item) {
  e.stopPropagation();
  selected = item;
  updateSelection();
  const p = toScene(e);
  scaling = {
    item,
    start: Math.hypot(p.x - item.data.x, p.y - item.data.y) || 0.01,
    scale0: item.data.scale,
  };
}

app.stage.on('pointermove', (e) => {
  lastPointer = toScene(e);
  if (scaling) {
    const p = lastPointer;
    const dx = p.x - scaling.item.data.x;
    const dy = p.y - scaling.item.data.y;
    const dist = Math.hypot(dx, dy);
    scaling.item.data.scale = Math.max(0.35, Math.min(2.4, scaling.scale0 * (dist / scaling.start)));
    scaling.item.applyTransform();
    return;
  }
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.global.x - drag.startX, e.global.y - drag.startY) < 4) return;
  drag.moved = true;
  // 抓住哪儿就跟着哪儿：落地点加上抓取时的偏移。
  drag.item.place(lastPointer.x + drag.dx, lastPointer.y + drag.dy);
});

app.stage.on('pointerup', () => {
  if (scaling) {
    scaling = null;
    save();
    return;
  }
  if (drag) {
    const item = drag.item;
    const moved = drag.moved;
    drag = null;
    if (moved) save();
    else useProp(item);
    return;
  }
  // 点的不是摆件：那就是点地面，让 Miya 走过去。
  walkToPoint();
});

/** 点地面：Miya 走过去。 */
async function walkToPoint() {
  const p = lastPointer;
  if (!p || p.y < FLOOR_TOP) return;
  await character.walkTo(p.x, p.y);
  state.miya = { ...character.foot };
  save();
}

/** 最近一次指针在场景里的位置。 */
let lastPointer = null;

/** 点一下摆件：按它的性质做点事。 */
async function useProp(item) {
  const def = item.def;
  if (def.use === 'toggle') {
    item.data.on = !item.data.on;
    item.applyTransform();
    redrawRoom();
    save();
    speak(item.data.on ? `${def.label}亮了` : `${def.label}关了`);
    return;
  }
  if (def.use === 'music') {
    openRecordPicker(item);
    return;
  }
  // 别的道具：走过去，跟它待一会儿。
  await character.walkTo(item.data.x, item.data.y);
  state.miya = { ...character.foot };
  save();
  speak(def.interact || def.label);
}

// ---------------------------------------------------------------- 唱片机

/** 唱片机：挑一张已经拿到的唱片放上去。 */
let picker = null;

function openRecordPicker(item) {
  closePicker();
  if (!records.length) {
    speak('还没有唱片。升一级就会开出来。');
    return;
  }
  picker = document.createElement('div');
  picker.id = 'record-picker';
  const title = document.createElement('b');
  title.textContent = '放哪一张？';
  picker.appendChild(title);
  const list = document.createElement('div');
  list.className = 'record-list';
  for (const rec of records) {
    const row = document.createElement('button');
    row.type = 'button';
    row.textContent = rec.label;
    row.addEventListener('click', () => {
      item.data.record = rec.id;
      playRecord(item, rec);
      closePicker();
    });
    list.appendChild(row);
  }
  picker.appendChild(list);
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'cancel';
  cancel.textContent = '算了';
  cancel.addEventListener('click', closePicker);
  picker.appendChild(cancel);
  document.body.appendChild(picker);
}

function closePicker() {
  picker?.remove();
  picker = null;
}

/** 放唱片。 */
let audio = null;
function playRecord(item, rec) {
  audio?.pause();
  audio = new Audio(rec.media);
  audio.loop = true;
  audio.play().catch(() => {});
  item.setPlaying(true);
  speak(`♪ ${rec.label}`);
}

// ---------------------------------------------------------------- 界面按钮

document.querySelectorAll('#bar [data-period]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.room.period = btn.dataset.period;
    nature.setPeriod(state.room.period);
    document.querySelectorAll('#bar [data-period]').forEach((b) => {
      b.classList.toggle('on', b.dataset.period === state.room.period);
    });
    redrawRoom();
    save();
  });
});

document.getElementById('btn-bag').addEventListener('click', (e) => {
  const open = drawerEl.classList.toggle('open');
  e.currentTarget.classList.toggle('on', open);
});

document.getElementById('btn-win-close').addEventListener('click', () => {
  window.pet?.closeHouse?.();
});

// ---------------------------------------------------------------- 窗外

const nature = new Nature3D(
  Math.round((WINDOW.x1 - WINDOW.x0) * STAGE_W),
  Math.round((WINDOW.y1 - WINDOW.y0) * STAGE_H),
);
nature.setPeriod(state.room.period);

// ---------------------------------------------------------------- 启动

character.setFoot(state.miya.x, state.miya.y);
syncMaterial();
syncProps();
buildBag();
character.play('home-idle').catch((err) => console.warn('[house] 角色加载失败', err));

let clock = 0;
app.ticker.add((dt) => {
  clock += dt / 1000;
  character.tick(dt);
  tickMotes(dt, clock);
  nature.update(dt / 1000);
  room.drawSky(nature, state.room.period);
  skyTexture.update();
});

window.__ready = true;
// E2E 用：测试要读现在摆成了什么样。
window.__houseState = () => state;
// E2E 用：测试要确认画面不是空的。
window.__housePixels = () => app.renderer.extract.pixels(app.stage);
// E2E 用：摆件在屏幕上的位置，测试好去点它。
window.__housePropAt = (id) => {
  const item = propItems.get(id);
  if (!item) return null;
  const b = item.art.getBounds();
  const rect = app.view.getBoundingClientRect();
  return { x: rect.left + b.x + b.width / 2, y: rect.top + b.y + b.height / 2 };
};
