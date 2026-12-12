/**
 * 角色：Miya 在小窝里。
 *
 * 她是一个透明 WebM clip 当精灵用：
 *   - VideoResource → Texture → Sprite，Sprite 有 zIndex，能被家具挡住；
 *   - 锚点取「这一帧里人物轮廓的底部中点」，脚才踩在地上；
 *   - 高度按纵深算（近大远小），站在哪儿都是那个房间里的合理大小。
 */
import { Container, Sprite, Texture, BaseTexture, VideoResource } from 'pixi7';
import { STAGE_H, STAGE_W, clampToGround, miyaHeight } from '../../shared/house.js';

/** 换动作时旧片淡出、新片淡入的时长（毫秒）。 */
const FADE_IN = 70;
const FADE_OUT = 70;

/**
 * 走路的秒速（舞台像素/秒）。
 *
 * 横向走的片子是「原地走」：脚步由片子负责，位移由这里给。
 * 速度得跟片子里的步幅对得上，脚才不会在地上滑。
 */
const WALK_SPEED = 100;

const lerp = (a, b, k) => a + (b - a) * k;

export class Character {
  /**
   * @param resolveClip  动作 id → { file, url, loop }
   * @param tint         当前房间的光色（角色要跟房间吃同一个色）
   */
  constructor({ resolveClip, tint }) {
    this.resolveClip = resolveClip;
    this.tint = tint;
    this.view = new Container();
    this.items = new Map();
    this.current = null;
    this.foot = { x: 0.42, y: 0.9 };
    this.fades = [];
    this.faceLeft = false;
    /** 正面 / 左侧 / 右侧：决定该播哪段转身片。 */
    this.facing = 'front';
  }

  /** 角色的脚落在哪儿。 */
  setFoot(x, y) {
    this.foot = { x, y };
    this.view.position.set(x * STAGE_W, y * STAGE_H);
    this.view.zIndex = Math.round(y * 1000);
    this.applyScale();
  }

  /** 走路时朝向哪边。 */
  face(left) {
    this.faceLeft = left;
    this.view.scale.x = left ? -1 : 1;
  }

  /** 每条 clip 各自的高度换算到「她在世界里该有多高」。 */
  applyScale() {
    const target = miyaHeight(this.foot.y) * STAGE_H;
    const color = this.tint();
    for (const item of this.items.values()) {
      item.sprite.scale.set(target / item.figH);
      item.sprite.tint = color;
    }
  }

  /** 载入一段片子：等它「够播」了再建 VideoResource。 */
  async load(clipId) {
    if (this.items.has(clipId)) return this.items.get(clipId);
    const clip = this.resolveClip(clipId);
    if (!clip) throw new Error(`没有这个动作：${clipId}`);
    const res = await fetch(clip.url);
    if (!res.ok) throw new Error(`${clip.file} → HTTP ${res.status}`);
    const blob = await res.blob();
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.loop = clip.loop !== false;
    video.playsInline = true;
    video.src = URL.createObjectURL(blob);

    // 等「够播」再创建 VideoResource：停在 readyState 2 时创建，
    // 资源发现视频没准备好会调 video.load() 把已解的帧丢掉，
    // 纹理就永远拿不到内容，画面整块空掉。
    await new Promise((resolve, reject) => {
      const ok = () => { cleanup(); resolve(); };
      const fail = () => { cleanup(); reject(new Error(`读不了：${clip.file}`)); };
      const cleanup = () => {
        video.removeEventListener('error', fail);
        video.removeEventListener('canplay', ok);
        video.removeEventListener('canplaythrough', ok);
      };
      video.addEventListener('canplay', ok, { once: true });
      video.addEventListener('canplaythrough', ok, { once: true });
      video.addEventListener('error', fail, { once: true });
      if (video.readyState >= 3 && video.videoWidth > 0) ok();
    });

    const resource = new VideoResource(video, { autoPlay: false });
    const texture = new Texture(new BaseTexture(resource));
    const sprite = new Sprite(texture);
    const item = { clip, video, texture, sprite, metrics: null };
    this.items.set(clipId, item);
    await this.measure(item);
    return item;
  }

  /** 量出这一帧里人物的轮廓，才能把脚钉在地面上。 */
  async measure(item) {
    const { video, texture } = item;
    video.currentTime = 0;
    await video.play().catch(() => {});
    await new Promise((resolve) => {
      const done = () => { texture.baseTexture.off('update', done); resolve(); };
      texture.baseTexture.once('update', done);
      setTimeout(done, 1500);
    });
    video.pause();

    const w = video.videoWidth;
    const h = video.videoHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(video, 0, 0);
    let data = null;
    try {
      data = g.getImageData(0, 0, w, h).data;
    } catch {
      data = null;
    }
    let top = h;
    let bottom = -1;
    let left = w;
    let right = -1;
    if (data) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 24) {
            if (y < top) top = y;
            if (y > bottom) bottom = y;
            if (x < left) left = x;
            if (x > right) right = x;
          }
        }
      }
    }
    item.metrics = bottom < 0
      ? { top: 0, bottom: h, left: 0, right: w, w, h }
      : { top, bottom, left, right, w, h };
    item.figH = item.metrics.bottom - item.metrics.top || 1;
    item.sprite.anchor.set(
      (item.metrics.left + item.metrics.right) / 2 / w,
      item.metrics.bottom / h,
    );
    this.applyScale();
  }

  /**
   * 换一段动作。
   *
   * 旧的立刻开始淡出，新的同时淡入——**旧的不能一直全亮着**，
   * 不然换个姿势时上一帧的鬼影会赖在原地不走（拖影）。
   */
  async play(clipId) {
    const item = await this.load(clipId);
    if (this.current === item) {
      item.video.play().catch(() => {});
      return item;
    }
    const old = this.current;
    item.video.currentTime = 0;
    item.video.play().catch(() => {});
    item.sprite.alpha = 0;
    this.view.addChild(item.sprite);
    this.fades.push({ sprite: item.sprite, t: 0, dur: FADE_IN, out: false });
    if (old && old !== item) {
      // 旧片子可能正在淡入：那条淡入得撤掉，不然两个淡入淡出抢同一个 sprite 的 alpha。
      this.fades = this.fades.filter((f) => f.sprite !== old.sprite);
      this.fades.push({
        sprite: old.sprite,
        t: 0,
        dur: FADE_OUT,
        out: true,
        video: old.video,
        alpha0: old.sprite.alpha,
      });
    }
    this.current = item;
    return item;
  }

  /** 等淡入结束、片子真的在播。截图前必须等，不然拍到半透明的鬼影。 */
  async settled() {
    while (this.fades.length) {
      await new Promise((r) => requestAnimationFrame(r));
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  /** 播一段不循环的片子，等它放完。转身片要这样等，不然会被下一段盖掉。 */
  async playUntilEnd(clipId) {
    const item = await this.play(clipId);
    if (item.video.loop) return item;
    await new Promise((resolve) => {
      const done = () => { item.video.removeEventListener('ended', done); resolve(); };
      item.video.addEventListener('ended', done);
      item.video.currentTime = 0;
      item.video.play().catch(() => resolve());
    });
    return item;
  }

  /**
   * 转到侧面。
   *
   * 转身片只有一段（正面→右侧），往左就把整段镜像；
   * 侧身→正面用倒放的那段。左右都转到时才绕正面走一圈。
   */
  async turnTo(side) {
    if (this.facing === side) return;
    if (this.facing === 'front') {
      this.face(side === 'left');
      await this.playUntilEnd('house-turn');
    } else {
      await this.turnToFront();
      await this.turnTo(side);
    }
    this.facing = side;
  }

  /** 转回正面。 */
  async turnToFront() {
    if (this.facing === 'front') return;
    await this.playUntilEnd('house-turn-back');
    this.facing = 'front';
    this.face(false);
  }

  /**
   * 走到某个位置。
   *
   * 先转身到要走的那个侧面，再播横向走的片子循环着往前走，
   * 到了再转回正面。
   */
  async walkTo(x, y) {
    const from = { ...this.foot };
    const to = clampToGround(x, y);
    const distPx = Math.hypot((to.x - from.x) * STAGE_W, (to.y - from.y) * STAGE_H);
    if (distPx < 8) {
      await this.turnToFront();
      await this.play('home-idle');
      return;
    }
    await this.turnTo(to.x < from.x ? 'left' : 'right');
    await this.play('house-walk-side');
    const dur = Math.max(700, (distPx / WALK_SPEED) * 1000);
    await tween(dur, (k) => {
      const e = k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2;
      this.setFoot(lerp(from.x, to.x, e), lerp(from.y, to.y, e));
    });
    await this.turnToFront();
    await this.play('home-idle');
  }

  /** 每帧推进淡入淡出。 */
  tick(dt) {
    for (let i = this.fades.length - 1; i >= 0; i--) {
      const f = this.fades[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.sprite.alpha = f.out ? f.alpha0 * (1 - k) : k;
      if (k >= 1) {
        if (f.out) {
          this.view.removeChild(f.sprite);
          f.video?.pause();
        }
        this.fades.splice(i, 1);
      }
    }
  }
}

/** 一段补间动画。 */
export function tween(ms, onStep) {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / ms);
      onStep(k);
      if (k < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}
