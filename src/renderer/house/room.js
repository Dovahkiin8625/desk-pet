/**
 * 房间的画法：把一间客厅画到一张画布上。
 *
 * 房间的几何由代码定义（一点透视的几个四边形），地板和墙是「可贴面」，
 * 材质用透视贴图铺上去。家具不在这一层——它们是贴在房间之上的精灵。
 *
 * 画的时候分四步：材质 → 建筑 → 光 → 调色。
 * 每一步都按同一份光的参数上色，否则角色跟房间永远是两个世界。
 */
import { drawQuad } from './perspective.js';
import { CEIL_TOP, FLOOR_TOP, ROOM_QUADS, SIDE, WINDOW } from '../../shared/house.js';

const STAGE_W = 1280;
const STAGE_H = 720;

const px = (p) => [p[0] * STAGE_W, p[1] * STAGE_H];

/** 主光源：后墙的大窗。影子往背光方向偏。 */
const LAMP = { x: (WINDOW.x0 + WINDOW.x1) / 2, y: 0.3 };

/** 窗洞在舞台上的位置。 */
const WIN = {
  x0: WINDOW.x0 * STAGE_W,
  x1: WINDOW.x1 * STAGE_W,
  y0: WINDOW.y0 * STAGE_H,
  y1: WINDOW.y1 * STAGE_H,
};

/** 窗外这一层比窗洞大一圈：窗框与窗台要画在洞外。 */
const SKY_PAD = 18;
export const SKY_RECT = {
  x: WIN.x0 - SKY_PAD,
  y: WIN.y0 - SKY_PAD,
  w: WIN.x1 - WIN.x0 + SKY_PAD * 2,
  h: WIN.y1 - WIN.y0 + SKY_PAD * 2 + 30,
};

/** 夜里与白天的两套光。 */
export function lightGrade(period, warmth) {
  const night = period !== 'day';
  const base = night
    ? { tint: 0x76809c, warm: '255,196,132', cool: '150,178,225' }
    : { tint: 0xf3ede3, warm: '255,234,200', cool: '212,230,248' };
  // 屋里点了灯，夜色就往暖里退一点。
  const k = Math.max(0, Math.min(1, warmth || 0));
  const tint = night ? mixTint(base.tint, 0xffd9a8, k * 0.55) : base.tint;
  return { ...base, tint, lit: k };
}

function mixTint(a, b, k) {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

/** 噪声颗粒：给整幅画面一点纸感，把贴图与手绘笔触揉到一块。 */
let grainTile = null;
function getGrainTile() {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const v = 96 + Math.random() * 76;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 30;
  }
  g.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

function quadPath(g, quad) {
  const pts = quad.map(px);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}

function fillQuad(g, quad, style) {
  quadPath(g, quad);
  g.fillStyle = style;
  g.fill();
}

export class RoomView {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = STAGE_W;
    this.canvas.height = STAGE_H;
    this.ctx = this.canvas.getContext('2d');
    // 窗外是单独一张画布，逐帧重画：它要动，房间本身不动。
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = SKY_RECT.w;
    this.skyCanvas.height = SKY_RECT.h;
    this.skyCtx = this.skyCanvas.getContext('2d');
    this.wall = null;
    this.floor = null;
  }

  /** 换墙纸与地板：两张贴图，都是平铺的正视图。 */
  setMaterial(wall, floor) {
    this.wall = wall;
    this.floor = floor;
  }

  /**
   * 画一遍。
   *
   * `warmth` 是屋里点着的灯带来的暖意（0 一点也没有，1 满屋亮）。
   */
  draw({ period = 'night', warmth = 0 } = {}) {
    const g = this.ctx;
    const night = period !== 'day';
    const grade = lightGrade(period, warmth);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, STAGE_W, STAGE_H);
    g.fillStyle = '#1d1720';
    g.fillRect(0, 0, STAGE_W, STAGE_H);

    this.drawMaterials(g);
    this.drawArchitecture(g, night);
    this.drawLights(g, night, grade);
    this.drawGrade(g, night, grade);
  }

  /** 材质：地板与四面墙。贴图重复铺开，板子与条纹才是这个尺度的。 */
  drawMaterials(g) {
    if (!this.floor || !this.wall) return;
    // 三面墙贴同一张壁纸，转角才像同一个房间。
    drawQuad(g, this.floor, ROOM_QUADS.floor.map(px), 20, [4, 1]);
    drawQuad(g, this.wall, ROOM_QUADS.wall.map(px), 10, [2, 1]);
    drawQuad(g, this.wall, ROOM_QUADS.left.map(px), 16, [2, 1]);
    drawQuad(g, this.wall, ROOM_QUADS.right.map(px), 16, [2, 1]);
  }

  /** 天花板、转折、踢脚线。 */
  drawArchitecture(g, night) {
    // 天花板：一条往观众那边张开的梯形，把房间的「高度」封住。
    const ceilGrad = g.createLinearGradient(0, 0, 0, CEIL_TOP * STAGE_H);
    ceilGrad.addColorStop(0, night ? '#0b0912' : '#8d857a');
    ceilGrad.addColorStop(1, night ? '#171320' : '#b3aa9b');
    fillQuad(g, ROOM_QUADS.ceil, ceilGrad);

    // 侧墙往转折处压暗：靠近镜头的一侧更暗，但不压成死黑。
    const shade = (quad, from, to, a0, a1) => {
      const grad = g.createLinearGradient(...px(from), ...px(to));
      grad.addColorStop(0, `rgba(12,9,16,${a0})`);
      grad.addColorStop(1, `rgba(12,9,16,${a1})`);
      fillQuad(g, quad, grad);
    };
    shade(ROOM_QUADS.left, [0, 0], [SIDE, 0.6], night ? 0.42 : 0.24, 0.06);
    shade(ROOM_QUADS.right, [1, 0], [1 - SIDE, 0.6], night ? 0.42 : 0.24, 0.06);

    // 踢脚线：后墙一条，两侧墙各一条。
    const skirt = (x0, y0, x1, y1, th) => {
      g.fillStyle = night ? 'rgba(44,37,42,0.9)' : 'rgba(224,216,203,0.92)';
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.lineTo(x1, y1 - th);
      g.lineTo(x0, y0 - th);
      g.closePath();
      g.fill();
      g.fillStyle = night ? 'rgba(255,220,180,0.10)' : 'rgba(255,255,255,0.35)';
      g.fillRect(Math.min(x0, x1), Math.min(y0, y1) - th, Math.abs(x1 - x0), 2);
    };
    const wallBase = FLOOR_TOP * STAGE_H;
    skirt(SIDE * STAGE_W, wallBase, (1 - SIDE) * STAGE_W, wallBase, 10);
    skirt(SIDE * STAGE_W, wallBase, 0 * STAGE_W, STAGE_H, 14);
    skirt((1 - SIDE) * STAGE_W, wallBase, 1 * STAGE_W, STAGE_H, 14);
  }

  /**
   * 房间里的光。
   *
   * 三层：
   *   1. 环境遮蔽——墙脚、墙角、地板贴墙的地方要暗下去；
   *   2. 光源——窗光（白天）落在地板上的光斑；
   *   3. 体积光——窗前的光柱。
   */
  drawLights(g, night, grade) {
    const wallBase = FLOOR_TOP * STAGE_H;

    // 环境遮蔽：地墙交界。只铺在地板上，不能溢到墙上去。
    //
    // 下面几段遮蔽全是「压暗」：一律用 multiply，
    // 不然就把墙纸整个盖掉了（会剩两块死板的方块）。
    g.globalCompositeOperation = 'multiply';

    g.save();
    quadPath(g, ROOM_QUADS.floor);
    g.clip();
    const ao = g.createLinearGradient(0, wallBase, 0, wallBase + 150);
    ao.addColorStop(0, 'rgba(120,112,124,1)');
    ao.addColorStop(0.35, 'rgba(188,182,192,1)');
    ao.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = ao;
    g.fillRect(0, wallBase, STAGE_W, 150);
    g.restore();

    // 墙角：只压在墙上，不能溢到地板上。
    g.save();
    quadPath(g, ROOM_QUADS.wall);
    g.clip();
    const corner = (x, dir) => {
      const cx = x + dir * 10;
      const cy = wallBase - 6;
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 230);
      grad.addColorStop(0, 'rgba(70,60,72,1)');
      grad.addColorStop(0.5, 'rgba(168,160,172,1)');
      grad.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = grad;
      g.fillRect(Math.min(x, x + dir * 260), wallBase - 300, 260, 300);
    };
    corner(SIDE * STAGE_W, 1);
    corner((1 - SIDE) * STAGE_W, -1);
    g.restore();

    // 天花板投在后墙上的阴影：墙顶要暗下去，房间才有高度。
    g.save();
    quadPath(g, ROOM_QUADS.wall);
    g.clip();
    g.filter = 'blur(18px)';
    const ceilAO = g.createLinearGradient(0, CEIL_TOP * STAGE_H - 10, 0, CEIL_TOP * STAGE_H + 190);
    ceilAO.addColorStop(0, 'rgba(38,30,44,0.55)');
    ceilAO.addColorStop(1, 'rgba(38,30,44,0)');
    g.fillStyle = ceilAO;
    g.fillRect(0, 0, STAGE_W, CEIL_TOP * STAGE_H + 200);
    g.filter = 'none';
    g.restore();

    // 两侧墙与后墙的交界也压一道。
    g.save();
    quadPath(g, ROOM_QUADS.left);
    g.clip();
    const leftSeam = g.createLinearGradient(SIDE * STAGE_W, 0, 0, 0);
    leftSeam.addColorStop(0, 'rgba(96,86,96,1)');
    leftSeam.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = leftSeam;
    g.fillRect(0, CEIL_TOP * STAGE_H, SIDE * STAGE_W, wallBase - CEIL_TOP * STAGE_H);
    g.restore();

    g.save();
    quadPath(g, ROOM_QUADS.right);
    g.clip();
    const rightSeam = g.createLinearGradient((1 - SIDE) * STAGE_W, 0, 1, 0);
    rightSeam.addColorStop(0, 'rgba(96,86,96,1)');
    rightSeam.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = rightSeam;
    g.fillRect((1 - SIDE) * STAGE_W, CEIL_TOP * STAGE_H, SIDE * STAGE_W, wallBase - CEIL_TOP * STAGE_H);
    g.restore();

    g.globalCompositeOperation = 'source-over';

    // 窗光：只落在地板上。
    g.save();
    quadPath(g, ROOM_QUADS.floor);
    g.clip();
    g.globalCompositeOperation = 'lighter';
    g.filter = 'blur(16px)';
    const shaft = g.createLinearGradient(0, wallBase, 0, STAGE_H);
    shaft.addColorStop(0, night ? `rgba(${grade.cool},0.10)` : `rgba(${grade.warm},0.30)`);
    shaft.addColorStop(0.55, night ? `rgba(${grade.cool},0.05)` : `rgba(${grade.warm},0.12)`);
    shaft.addColorStop(1, `rgba(${grade.warm},0)`);
    g.fillStyle = shaft;
    g.beginPath();
    g.moveTo(WINDOW.x0 * STAGE_W + 40, wallBase);
    g.lineTo(WINDOW.x1 * STAGE_W - 40, wallBase);
    g.lineTo(WINDOW.x1 * STAGE_W + 250, STAGE_H);
    g.lineTo(WINDOW.x0 * STAGE_W + 110, STAGE_H);
    g.closePath();
    g.fill();
    g.filter = 'none';
    g.restore();

    // 窗子周围在墙上留一圈柔光，别是硬边。
    g.save();
    quadPath(g, ROOM_QUADS.wall);
    g.clip();
    g.globalCompositeOperation = 'lighter';
    g.filter = 'blur(26px)';
    const wash = g.createRadialGradient(
      ((WINDOW.x0 + WINDOW.x1) / 2) * STAGE_W, WINDOW.y1 * STAGE_H, 10,
      ((WINDOW.x0 + WINDOW.x1) / 2) * STAGE_W, WINDOW.y1 * STAGE_H, 300,
    );
    wash.addColorStop(0, night ? `rgba(${grade.cool},0.10)` : `rgba(${grade.warm},0.20)`);
    wash.addColorStop(1, `rgba(${grade.warm},0)`);
    g.fillStyle = wash;
    g.fillRect(0, 0, STAGE_W, STAGE_H);
    g.filter = 'none';
    g.restore();

    // 地上那块光斑：窗子投在地板上的。
    const poolY = wallBase + 46;
    g.save();
    g.translate(((WINDOW.x0 + WINDOW.x1) / 2) * STAGE_W, poolY);
    g.scale(1, 0.26);
    const pool = g.createRadialGradient(0, 0, 0, 0, 0, STAGE_W * 0.42);
    pool.addColorStop(0, night ? `rgba(${grade.cool},0.13)` : `rgba(${grade.warm},0.22)`);
    pool.addColorStop(1, `rgba(${grade.warm},0)`);
    g.fillStyle = pool;
    g.beginPath();
    g.arc(0, 0, STAGE_W * 0.42, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 窗的辉光：光源本身要有一圈溢光。
    const lx = LAMP.x * STAGE_W;
    const ly = LAMP.y * STAGE_H;
    const bloom = g.createRadialGradient(lx, ly + 40, 0, lx, ly + 40, STAGE_H * 0.7);
    bloom.addColorStop(0, night ? `rgba(${grade.cool},0.13)` : `rgba(${grade.warm},0.15)`);
    bloom.addColorStop(1, `rgba(${grade.cool},0)`);
    g.fillStyle = bloom;
    g.fillRect(0, 0, STAGE_W, STAGE_H);
    g.globalCompositeOperation = 'source-over';
  }

  /**
   * 窗外这一层：风景、空气、玻璃、窗框。
   *
   * 窗外是一片真的 3D 风景：远山一层层退进雾里，近处有林子有湖，
   * 夜里月亮出来、萤火虫飘，白天有云有鸟。
   */
  drawSky(nature, period) {
    const g = this.skyCtx;
    const night = period !== 'day';
    const gx = WIN.x0 - SKY_RECT.x;
    const gy = WIN.y0 - SKY_RECT.y;
    const gw = WIN.x1 - WIN.x0;
    const gh = WIN.y1 - WIN.y0;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, SKY_RECT.w, SKY_RECT.h);

    if (!nature.draw(g, gx, gy, gw, gh)) {
      const sky = g.createLinearGradient(0, gy, 0, gy + gh);
      sky.addColorStop(0, night ? '#050a20' : '#3f83c4');
      sky.addColorStop(1, night ? '#4a3f5e' : '#f2e6cf');
      g.fillStyle = sky;
      g.fillRect(gx, gy, gw, gh);
    }

    // 空气：远处的山隔着雾。少了这一层，窗外像贴在墙上的一张画。
    const haze = g.createLinearGradient(0, gy + gh * 0.25, 0, gy + gh);
    haze.addColorStop(0, night ? 'rgba(58,66,104,0.05)' : 'rgba(226,236,246,0.06)');
    haze.addColorStop(1, night ? 'rgba(96,104,150,0.34)' : 'rgba(240,232,214,0.42)');
    g.fillStyle = haze;
    g.fillRect(gx, gy, gw, gh);

    // 玻璃：斜着压下来的一道反光。
    g.globalCompositeOperation = 'lighter';
    const glass = g.createLinearGradient(gx, gy + gh, gx + gw * 0.5, gy);
    glass.addColorStop(0, night ? 'rgba(150,175,235,0.05)' : 'rgba(255,255,255,0.10)');
    glass.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glass;
    g.beginPath();
    g.moveTo(gx, gy + gh);
    g.lineTo(gx + gw * 0.42, gy);
    g.lineTo(gx + gw * 0.60, gy);
    g.lineTo(gx + gw * 0.18, gy + gh);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';

    this.drawWindowFrame(g, night);
  }

  /** 窗框与窗台。 */
  drawWindowFrame(g, night) {
    const gx = WIN.x0 - SKY_RECT.x;
    const gy = WIN.y0 - SKY_RECT.y;
    const gw = WIN.x1 - WIN.x0;
    const gh = WIN.y1 - WIN.y0;

    // 洞口里的阴影：墙厚。
    g.fillStyle = 'rgba(0,0,0,0.30)';
    g.fillRect(gx - 7, gy - 7, gw + 14, gh + 14);

    // 外框。
    g.strokeStyle = '#3a2e27';
    g.lineWidth = 9;
    g.strokeRect(gx - 4.5, gy - 4.5, gw + 9, gh + 9);
    g.strokeStyle = '#5b4839';
    g.lineWidth = 3;
    g.strokeRect(gx - 9, gy - 9, gw + 18, gh + 18);
    g.fillStyle = 'rgba(255,228,192,0.16)';
    g.fillRect(gx - 9, gy - 9, gw + 18, 3);

    // 中挺与横档。
    g.fillStyle = '#3a2e27';
    g.fillRect(gx + gw / 2 - 3, gy, 6, gh);
    g.fillRect(gx, gy + gh * 0.44 - 3, gw, 6);
    g.fillStyle = 'rgba(255,228,192,0.12)';
    g.fillRect(gx + gw / 2 - 3, gy, 2, gh);

    // 窗台。
    g.fillStyle = 'rgba(0,0,0,0.26)';
    g.fillRect(gx - 14, gy + gh + 17, gw + 28, 7);
    g.fillStyle = '#4a3b31';
    g.fillRect(gx - 20, gy + gh + 8, gw + 40, 11);
    g.fillStyle = '#604c3d';
    g.fillRect(gx - 20, gy + gh + 8, gw + 40, 4);
  }

  /** 最后统一过一遍色调：所有材质、角色、家具都吃同一个色。 */
  drawGrade(g, night, grade) {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = `#${grade.tint.toString(16).padStart(6, '0')}`;
    g.fillRect(0, 0, STAGE_W, STAGE_H);

    // 冷暗部、暖高光：分开调，比一层灰蒙蒙的乘法有味道。
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = night ? 0.5 : 0.35;
    const cool = g.createLinearGradient(0, 0, 0, STAGE_H);
    cool.addColorStop(0, night ? '#2a3a66' : '#5d7ea8');
    cool.addColorStop(1, night ? '#100c1c' : '#2b2b33');
    g.fillStyle = cool;
    g.fillRect(0, 0, STAGE_W, STAGE_H);
    g.globalAlpha = 1;

    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = 0.42;
    g.fillStyle = g.createPattern(getGrainTile(), 'repeat');
    g.fillRect(0, 0, STAGE_W, STAGE_H);
    g.globalAlpha = 1;

    g.globalCompositeOperation = 'source-over';
    const vign = g.createRadialGradient(
      STAGE_W * 0.5, STAGE_H * 0.45, STAGE_H * 0.3,
      STAGE_W * 0.5, STAGE_H * 0.45, STAGE_W * 0.78,
    );
    vign.addColorStop(0, 'rgba(0,0,0,0)');
    vign.addColorStop(1, night ? 'rgba(10,6,14,0.6)' : 'rgba(24,16,10,0.34)');
    g.fillStyle = vign;
    g.fillRect(0, 0, STAGE_W, STAGE_H);
  }
}
