/**
 * 摆件：房间里的家具、挂画、地毯与灯。
 *
 * 一件摆件是**一个带落点的贴片**：
 *   - 站在地上的按纵深缩放，底边就是落地点；
 *   - 平铺的（地毯）按宽度缩放；
 *   - 挂墙上的按墙高缩放，以中心点定位；
 *   - 吊在天花板上的从挂点往下垂。
 *
 * 挂哪儿由道具自己的 `mount` 决定，位置一律交给 shared/house.js 的
 * `clampPlacement` 夹取——一件东西只有一个落点，挂着的东西不会掉到地上。
 */
import { Container, Graphics, Sprite, Texture, BLEND_MODES } from 'pixi7';
import {
  CEIL_TOP,
  STAGE_H,
  STAGE_W,
  WALL_SPAN,
  ceilingDepth,
  clampPlacement,
  miyaHeight,
} from '../../shared/house.js';

/** 暖光晕：灯的光都靠它。 */
export function glowTexture(inner = 'rgba(255,201,138,0.85)') {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, 'rgba(255,201,138,0.24)');
  grad.addColorStop(1, 'rgba(255,201,138,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return c;
}

/** 软影子：中间实、边上化开，比一个硬椭圆好看得多。 */
export function shadowTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.26)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return c;
}

/** 缩放手柄：一个空心小圈。 */
export function handleTexture() {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(S / 2, S / 2, 16, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(30,22,34,0.6)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(S / 2, S / 2, 16, 0, Math.PI * 2);
  g.stroke();
  return c;
}

export class Prop {
  /**
   * @param def   道具定义（来自背包清单）
   * @param data  这一件在存档里的样子
   * @param art   素材贴图
   * @param glow  光晕贴图
   * @param shadow 影子贴图
   * @param handle 手柄贴图
   */
  constructor({ def, data, art, glow, shadow, handle }) {
    this.def = def;
    this.data = data;

    this.view = new Container();
    this.pool = new Sprite(glow);
    this.pool.anchor.set(0.5);
    this.pool.blendMode = BLEND_MODES.ADD;
    this.view.addChild(this.pool);

    this.halo = new Sprite(glow);
    this.halo.anchor.set(0.5);
    this.halo.blendMode = BLEND_MODES.ADD;
    this.view.addChild(this.halo);

    this.shadow = new Sprite(shadow);
    this.shadow.anchor.set(0.5);
    this.view.addChild(this.shadow);

    // 光与影子不是可点的东西：点它们等于点旁边的家具。
    for (const deco of [this.pool, this.halo, this.shadow]) deco.eventMode = 'none';

    this.art = new Sprite(art);
    this.view.addChild(this.art);

    // 正在放唱片时冒出来的一个小音符。
    this.note = new Graphics();
    this.note.eventMode = 'none';
    this.note.visible = false;
    this.view.addChild(this.note);

    this.handle = new Sprite(handle);
    this.handle.anchor.set(0.5);
    this.handle.width = 26;
    this.handle.height = 26;
    this.handle.visible = false;
    this.view.addChild(this.handle);

    this.artW = art.width || 1;
    this.artH = art.height || 1;
    this.applyTransform();
  }

  /** 这件东西挂在哪儿。 */
  get mount() {
    return this.def.mount || 'floor';
  }

  /** 它点一下会发生什么。 */
  get use() {
    return this.def.use || '';
  }

  /** 亮着的灯给房间带来多少暖意（0 到 1）。 */
  get warmth() {
    if (!this.def.glow || !this.data.on) return 0;
    return this.mount === 'ceiling' ? 1 : 0.45;
  }

  /** 落点：按挂载面夹取，挂在墙上的不会掉到地上。 */
  place(x, y) {
    const spot = clampPlacement(this.def, x, y, this.data.scale);
    this.data.x = spot.x;
    this.data.y = spot.y;
    this.applyTransform();
    return spot;
  }

  /** 按当前的数据摆好：位置、大小、影子、光晕。 */
  applyTransform() {
    const { data, view, art, shadow, halo, pool, handle } = this;
    view.position.set(data.x * STAGE_W, data.y * STAGE_H);

    if (this.mount === 'wall') {
      // 挂画：以中心点定位，大小是墙高的比例。
      const target = this.def.size * WALL_SPAN * STAGE_H * data.scale;
      const s = target / this.artH;
      art.anchor.set(0.5);
      art.scale.set(data.flip ? -s : s, s);
      shadow.visible = false;
      halo.visible = false;
      pool.visible = false;
      view.zIndex = Math.round(data.y * 1000);
      handle.position.set((this.artW * s) / 2 + 16, 0);
      this.note.position.set(0, -(this.artH * s) / 2 - 18);
      return;
    }

    if (this.mount === 'ceiling') {
      // 吊在天花板上的：从挂点往下垂，越靠里越小。
      const u = ceilingDepth(data.y);
      const factor = WALL_SPAN * (0.54 + 0.1 * (1 - u));
      const target = this.def.size * factor * STAGE_H * data.scale;
      const s = target / this.artH;
      art.anchor.set(0.5, 0);
      art.scale.set(data.flip ? -s : s, s);
      shadow.visible = false;
      halo.visible = Boolean(this.def.glow && data.on);
      halo.width = target * 1.5;
      halo.height = target * 1.5;
      halo.position.set(0, target * 0.45);
      pool.visible = false;
      view.zIndex = Math.round(data.y * 1000) + 100000;
      handle.position.set((this.artW * s) / 2 + 16, target * 0.5);
      this.note.position.set(0, target + 12);
      return;
    }

    // 站在地上的：高度是 Miya 身高的倍数。
    const target = this.def.size * miyaHeight(data.y) * STAGE_H * data.scale;
    // 平铺的（地毯）：宽度说了算，高度压扁——它躺在地上，不是立着的。
    const sx = this.def.flat ? target / this.artW : target / this.artH;
    const sy = this.def.flat ? (target * 0.42) / this.artH : sx;
    art.anchor.set(0.5, 1);
    art.scale.set(data.flip ? -sx : sx, sy);
    // 画出来多高：平铺的是压扁后的高度，立着的是原高。
    const artH = this.def.flat ? this.artH * sy : target;

    // 影子：压在物品脚下，只朝背光的方向偏开一点。
    const shadowW = this.artW * sx * (this.def.flat ? 1 : 0.72);
    shadow.width = shadowW;
    shadow.height = shadowW * 0.26;
    shadow.alpha = 0.72;
    shadow.visible = !this.def.flat;
    shadow.position.set((data.x - 0.5) * 36, shadow.height * 0.12);

    // 灯罩上的光晕：贴着灯罩，大小跟灯走。
    const lit = Boolean(this.def.glow && data.on);
    halo.visible = lit;
    halo.width = artH * 0.62;
    halo.height = artH * 0.62;
    halo.position.set(0, -artH * 0.8);
    halo.alpha = 0.85;

    // 地面光斑：灯下那一圈暖光。
    pool.visible = lit;
    pool.width = artH * 1.5;
    pool.height = artH * 0.5;
    pool.position.set((data.x - 0.5) * 90, 2);
    pool.alpha = 0.5;

    view.zIndex = this.def.flat ? -50 : Math.round(data.y * 1000);
    handle.position.set((this.artW * sx) / 2 + 16, -(artH * 0.35));
    this.note.position.set(0, -artH - 14);
  }

  /** 正在放唱片：冒一个小音符。 */
  setPlaying(on) {
    this.note.visible = on;
    if (!on) return;
    this.note.clear();
    this.note.beginFill(0xffe6b0, 0.95);
    this.note.drawCircle(0, 0, 7);
    this.note.endFill();
    this.note.beginFill(0xffe6b0, 0.95);
    this.note.drawRect(5, -16, 3, 16);
    this.note.endFill();
  }

  /** 选中时亮一个圈，手柄露出来。 */
  setSelected(on, tint) {
    this.handle.visible = on;
    this.art.tint = on ? 0xfff2d0 : tint;
  }
}
