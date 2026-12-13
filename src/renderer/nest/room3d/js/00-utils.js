// ============================================================
//  小屋客厅 · 3D 场景
//  源码由多个片段按顺序拼接而成；THREE 及其附加模块由构建脚本内联。
// ============================================================

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

// 可复现的伪随机数
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = makeRng(20261213);
const rr = (a, b) => a + (b - a) * rng();
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

// 可平铺的值噪声
const NOISE_N = 256;
const noiseTable = (() => { const r = makeRng(977); const a = new Float32Array(NOISE_N * NOISE_N); for (let i = 0; i < a.length; i++) a[i] = r(); return a; })();
function vnoise(x, y, period) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  // 周期超过表宽时再对表宽取模，避免下标越界
  const x0 = ((xi % period) + period) % period % NOISE_N, x1 = (x0 + 1) % NOISE_N;
  const y0 = ((yi % period) + period) % period % NOISE_N, y1 = (y0 + 1) % NOISE_N;
  const a = noiseTable[y0 * NOISE_N + x0], b = noiseTable[y0 * NOISE_N + x1];
  const c = noiseTable[y1 * NOISE_N + x0], d = noiseTable[y1 * NOISE_N + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// x、y 取 [0,1)：在周期为 period 的格点上叠加 fbm，可无缝平铺
function fbm(x, y, oct = 4, period = 8) {
  let amp = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * vnoise(x * period * f, y * period * f, period * f); norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}

// sRGB(0-255) → 线性工作色彩空间
const srgb = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

// 旋转体截面点
const V2 = (a) => a.map((p) => new THREE.Vector2(p[0], p[1]));

// 缓动与补间
const Ease = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};

let shadowsDirty = 4;            // > 0 时下一帧刷新阴影贴图
const tweens = [];
function tween(obj, props, dur, opts = {}) {
  const tw = { obj, props: {}, from: {}, t: -(opts.delay || 0), dur, ease: opts.ease || Ease.inOut, onUpdate: opts.onUpdate || null, onDone: opts.onDone || null };
  for (const k in props) {
    // 同一对象同一属性的旧补间作废
    for (let i = tweens.length - 1; i >= 0; i--) { const o = tweens[i]; if (o.obj === obj) { delete o.props[k]; if (!Object.keys(o.props).length) tweens.splice(i, 1); } }
    tw.props[k] = props[k]; tw.from[k] = obj[k];
  }
  tweens.push(tw);
  return tw;
}
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    if (tw.t < 0) continue;
    const k = tw.ease(clamp(tw.t / tw.dur));
    for (const p in tw.props) tw.obj[p] = lerp(tw.from[p], tw.props[p], k);
    if (tw.onUpdate) tw.onUpdate(k);
    if (tw.t >= tw.dur) { tweens.splice(i, 1); if (tw.onDone) tw.onDone(); }
  }
  if (tweens.length) shadowsDirty = Math.max(shadowsDirty, 2);
}

// 由主程序创建、全局共用的对象
let renderer, camera, controls, composer;
