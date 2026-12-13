// ---------- 四季、天气、昼夜：状态、关键帧与光照 ----------
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_NAME = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
const WEATHER_NAME = { clear: '晴', cloudy: '多云', rain: '雨', snow: '雪', fog: '雾' };

// 季节：昼长（小时）、正午太阳高度（度）、积雪、天空色调
const SEASON_T = {
  spring: { dayLen: 12.2, maxElev: 50, snow: 0, tint: [0.97, 1.0, 0.99] },
  summer: { dayLen: 14.2, maxElev: 62, snow: 0, tint: [1.0, 1.0, 0.97] },
  autumn: { dayLen: 11.6, maxElev: 42, snow: 0, tint: [1.05, 0.98, 0.9] },
  winter: { dayLen: 9.6, maxElev: 28, snow: 0.6, tint: [0.95, 0.99, 1.07] },
};
// 天气：云量、阴天程度、雾、雨、雪、风、室内变暗
const WEATHER_T = {
  clear: { cloud: 0.25, overcast: 0, fog: 0, rain: 0, snow: 0, wind: 0.12, dim: 0 },
  cloudy: { cloud: 0.55, overcast: 0.35, fog: 0, rain: 0, snow: 0, wind: 0.3, dim: 0.25 },
  rain: { cloud: 0.95, overcast: 0.9, fog: 0.1, rain: 1, snow: 0, wind: 0.55, dim: 0.6 },
  snow: { cloud: 0.85, overcast: 0.8, fog: 0.12, rain: 0, snow: 1, wind: 0.2, dim: 0.45 },
  fog: { cloud: 0.7, overcast: 0.65, fog: 1, rain: 0, snow: 0, wind: 0.05, dim: 0.5 },
};
const WX_KEYS = ['cloud', 'overcast', 'fog', 'rain', 'snow', 'wind', 'dim'];

// 目标状态（state）与平滑后的当前值（cur）
const state = { season: 'summer', weather: 'clear', hour: 22.5, hourTarget: null, windowOpen: true };
const cur = { hour: 22.5, cloud: 0.1, overcast: 0, fog: 0, rain: 0, snow: 0, wind: 0.12, dim: 0, snowCover: 0, night: 1, w: { spring: 0, summer: 1, autumn: 0, winter: 0 } };

// 天空关键帧（按太阳高度角插值；颜色为线性空间）
const lin = (r, g, b) => new THREE.Color(r, g, b);
const SKY_KEYS = [-14, -6, 0, 8, 25];
const SKY = [
  {   // 深夜
    zenith: lin(0.004, 0.012, 0.05), horizon: lin(0.008, 0.02, 0.075), sun: lin(1, 0.4, 0.15),
    cloudLit: lin(0.04, 0.06, 0.12), cloudDark: lin(0.006, 0.01, 0.026), fog: lin(0.008, 0.016, 0.05),
    hemiSky: lin(0.1, 0.15, 0.3), hemiGround: lin(0.05, 0.045, 0.05), fill: lin(0.16, 0.22, 0.42),
    sunI: 0, sunGlow: 0, sunDisc: 0, moon: 1, stars: 1, hemiI: 0.8, fillI: 0.3, exposure: 1.05,
  },
  {   // 暮光
    zenith: lin(0.03, 0.05, 0.14), horizon: lin(0.22, 0.13, 0.16), sun: lin(1, 0.42, 0.18),
    cloudLit: lin(0.3, 0.18, 0.2), cloudDark: lin(0.05, 0.05, 0.09), fog: lin(0.1, 0.09, 0.13),
    hemiSky: lin(0.16, 0.19, 0.32), hemiGround: lin(0.08, 0.065, 0.06), fill: lin(0.3, 0.26, 0.34),
    sunI: 0, sunGlow: 0.55, sunDisc: 0, moon: 0.6, stars: 0.45, hemiI: 1.5, fillI: 0.45, exposure: 1.0,
  },
  {   // 日出 / 日落
    zenith: lin(0.07, 0.13, 0.34), horizon: lin(0.8, 0.24, 0.05), sun: lin(1, 0.45, 0.18),
    cloudLit: lin(1.0, 0.45, 0.25), cloudDark: lin(0.14, 0.1, 0.13), fog: lin(0.45, 0.26, 0.2),
    hemiSky: lin(0.28, 0.28, 0.4), hemiGround: lin(0.15, 0.1, 0.075), fill: lin(0.85, 0.45, 0.28),
    sunI: 1.0, sunGlow: 1.0, sunDisc: 0.7, moon: 0.1, stars: 0.05, hemiI: 1.5, fillI: 0.55, exposure: 0.95,
  },
  {   // 黄金时刻
    zenith: lin(0.1, 0.24, 0.6), horizon: lin(0.75, 0.28, 0.06), sun: lin(1, 0.68, 0.38),
    cloudLit: lin(1.0, 0.7, 0.45), cloudDark: lin(0.28, 0.25, 0.28), fog: lin(0.6, 0.4, 0.25),
    hemiSky: lin(0.38, 0.45, 0.66), hemiGround: lin(0.19, 0.15, 0.11), fill: lin(1.0, 0.78, 0.55),
    sunI: 2.4, sunGlow: 0.8, sunDisc: 1, moon: 0, stars: 0, hemiI: 2.0, fillI: 0.75, exposure: 0.9,
  },
  {   // 白天
    zenith: lin(0.05, 0.22, 0.86), horizon: lin(0.42, 0.66, 0.95), sun: lin(1, 0.95, 0.86),
    cloudLit: lin(1.0, 1.0, 1.0), cloudDark: lin(0.4, 0.45, 0.55), fog: lin(0.42, 0.56, 0.78),
    hemiSky: lin(0.55, 0.7, 1.0), hemiGround: lin(0.25, 0.22, 0.18), fill: lin(0.75, 0.86, 1.0),
    sunI: 3.0, sunGlow: 0.45, sunDisc: 1, moon: 0, stars: 0, hemiI: 2.8, fillI: 1.0, exposure: 0.78,
  },
];
const SKY_COLORS = ['zenith', 'horizon', 'sun', 'cloudLit', 'cloudDark', 'fog', 'hemiSky', 'hemiGround', 'fill'];
const SKY_NUMS = ['sunI', 'sunGlow', 'sunDisc', 'moon', 'stars', 'hemiI', 'fillI', 'exposure'];
const _key = {};
for (const k of SKY_COLORS) _key[k] = new THREE.Color();
for (const k of SKY_NUMS) _key[k] = 0;

function skyKey(el) {
  const e = clamp(el, SKY_KEYS[0], SKY_KEYS[SKY_KEYS.length - 1]);
  let i = 0;
  while (i < SKY_KEYS.length - 2 && e > SKY_KEYS[i + 1]) i++;
  const t = (e - SKY_KEYS[i]) / (SKY_KEYS[i + 1] - SKY_KEYS[i]), a = SKY[i], b = SKY[i + 1];
  for (const k of SKY_COLORS) _key[k].copy(a[k]).lerp(b[k], t);
  for (const k of SKY_NUMS) _key[k] = lerp(a[k], b[k], t);
  return _key;
}

// 太阳从窗外左后方升起、绕过屋后、在右后方落下（方位角从 -z 轴量起，向 +x 为正）
const SUN_AZ0 = 4, SUN_AZ1 = 46, NIGHT_DEPTH = 48;
const _ss = { el: 0, az: 0, u: 0, v: 0, day: false, rise: 6, set: 18, night: 1, dayF: 0, dir: new THREE.Vector3(), moonDir: new THREE.Vector3() };

function seasonMix(w) {
  let dayLen = 0, maxElev = 0;
  for (const s of SEASONS) { const t = SEASON_T[s], k = w[s]; dayLen += t.dayLen * k; maxElev += t.maxElev * k; }
  return { dayLen, maxElev };
}
const _tint = new THREE.Color();
function seasonTint(w) {
  let r = 0, g = 0, b = 0;
  for (const s of SEASONS) { const t = SEASON_T[s].tint, k = w[s]; r += t[0] * k; g += t[1] * k; b += t[2] * k; }
  return _tint.setRGB(r, g, b);
}

// 由钟点与季节权重算出太阳、月亮的方向
function sunState(hour, w) {
  const m = seasonMix(w), dayLen = m.dayLen, rise = 12 - dayLen / 2, set = rise + dayLen;
  const u = (hour - rise) / dayLen;
  let el, az, v = 0;
  const day = u >= 0 && u <= 1;
  if (day) { el = m.maxElev * Math.sin(Math.PI * u); az = lerp(SUN_AZ0, SUN_AZ1, u); }
  else {
    let hn = hour - set;
    if (hn < 0) hn += 24;
    v = hn / (24 - dayLen);
    el = -NIGHT_DEPTH * Math.sin(Math.PI * v); az = lerp(SUN_AZ1, SUN_AZ0 + 360, v);
  }
  const ce = Math.cos(el * DEG);
  _ss.dir.set(Math.sin(az * DEG) * ce, Math.sin(el * DEG), -Math.cos(az * DEG) * ce);
  // 月亮整夜都挂在窗外上方：默认视角里看不到月盘，但月光会斜照进屋
  const maz = (14 + 7 * Math.cos(Math.PI * v)) * DEG, mel = (22 + 8 * Math.sin(Math.PI * v)) * DEG;
  _ss.moonDir.set(Math.sin(maz) * Math.cos(mel), Math.sin(mel), -Math.cos(maz) * Math.cos(mel));
  _ss.el = el; _ss.az = az; _ss.u = u; _ss.v = v; _ss.day = day; _ss.rise = rise; _ss.set = set;
  _ss.night = 1 - smoothstep(-8, 2, el);
  _ss.dayF = smoothstep(-6, 12, el);
  return _ss;
}

// ---------- 灯光 ----------
const LIGHTS = {};
const LAMP_I = 8;                                   // 吊灯亮度（坎德拉）
const BOUNCE_I = 1.5;                               // 灯罩漫反射补光亮度（坎德拉）
const MOON_COLOR = new THREE.Color(0.5, 0.64, 1.0);
const OC_NIGHT = new THREE.Color(0.012, 0.015, 0.026), OC_DAY = new THREE.Color(0.42, 0.46, 0.52);
const RAIN_NIGHT = new THREE.Color(0.16, 0.2, 0.3), RAIN_DAY = new THREE.Color(0.72, 0.78, 0.86);
const SNOW_NIGHT = new THREE.Color(0.3, 0.36, 0.5), SNOW_DAY = new THREE.Color(0.96, 0.97, 1.0);
const _oc = new THREE.Color(), _c = new THREE.Color();

function initLights() {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  scene.add(hemi);

  // 日 / 月光：同一盏平行光，夜里换成月亮方向
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -4.2; sc.right = 4.2; sc.top = 4.2; sc.bottom = -4.2; sc.near = 3; sc.far = 20;
  // 阴影偏移放大，避免斜角、细腿在阴影贴图里产生 peter-panning 或反向遮挡黑刺
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.09; sun.shadow.radius = 3;
  sun.shadow.intensity = 0.45;
  sun.target.position.set(0.75, 1.0, 3.2);
  scene.add(sun, sun.target);

  // 纸灯笼里的暖光
  const lamp = new THREE.PointLight(0xffb060, LAMP_I, 11, 2);
  lamp.position.set(-0.1, 1.6, 2.15);
  lamp.castShadow = false;                         // 点光源立方体阴影最容易在细腿/杆件上产生黑刺；落地阴影交给平行月/日光和接触阴影表现
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 0.35; lamp.shadow.camera.far = 7;
  lamp.shadow.bias = -0.0015; lamp.shadow.normalBias = 0.09; lamp.shadow.radius = 3;
  lamp.shadow.intensity = 0.3;                   // 灯影只压暗三成，保留落地感但不压成纯黑
  scene.add(lamp);

  // 灯罩是一大片发光面：用一盏不投影的暖光模拟它在屋里的漫反射，把灯照不到的角落托起来
  const bounce = new THREE.PointLight(0xffa860, 0, 18, 1.3);
  bounce.position.set(0.7, 1.45, 3.1);
  scene.add(bounce);

  // 室内补光：不参与阴影计算，避免桌椅、窗框在本机 GPU 上把地板和桌面压成黑刺
  const fill = new THREE.HemisphereLight(0xffd9a8, 0x3a2a1e, 0);
  fill.name = 'interiorFill';
  scene.add(fill);

  // 窗口补光：模拟天光从大窗照进屋里
  const mkFill = (x, tx) => {
    const s = new THREE.SpotLight(0xffffff, 1, 0, 0.8, 1, 2);
    s.position.set(x, 2.0, -1.7); s.target.position.set(tx, 0.5, 2.6);
    scene.add(s, s.target);
    return s;
  };

  scene.fog = new THREE.FogExp2(0x000000, 0.0035);
  scene.fog.color = SKY_U.uFogColor.value;          // 雾色与天空地平线共用

  LIGHTS.hemi = hemi; LIGHTS.sun = sun; LIGHTS.lamp = lamp; LIGHTS.bounce = bounce; LIGHTS.interiorFill = fill; LIGHTS.fill = [mkFill(0.9, 0.5), mkFill(2.2, 2.2)];
}

function snowTarget() { return Math.max(SEASON_T[state.season].snow, WEATHER_T[state.weather].snow * 0.75); }

let lastSig = '';
// 季节、积雪或夜色变化到一定幅度才重刷户外颜色
function seasonSig() {
  return Math.round(cur.w.spring * 50) + ',' + Math.round(cur.w.summer * 50) + ',' + Math.round(cur.w.autumn * 50) + ',' + Math.round(cur.w.winter * 50) + ',' + Math.round(cur.snowCover * 50) + ',' + Math.round(cur.night * 20);
}
function applySeason(night) { updateOutdoor(cur.w, cur.snowCover, night); }

function updateEnv(dt, time) {
  // 离散状态 → 平滑量
  const rate = 1.7;
  for (const s of SEASONS) cur.w[s] = damp(cur.w[s], state.season === s ? 1 : 0, rate, dt);
  const wt = WEATHER_T[state.weather];
  for (const k of WX_KEYS) cur[k] = damp(cur[k], wt[k], rate * 1.3, dt);

  // 时间：点预设时只向前流动，中途扫过整段天色
  if (state.hourTarget !== null) {
    const diff = (state.hourTarget - cur.hour + 24) % 24;
    const step = Math.max(dt * 2.2, diff * dt * 2.4);
    if (diff < 0.03 || step >= diff) { state.hour = state.hourTarget; state.hourTarget = null; cur.hour = state.hour; }
    else cur.hour = (cur.hour + step) % 24;
    shadowsDirty = Math.max(shadowsDirty, 2);
  }

  const ss = sunState(cur.hour, cur.w), key = skyKey(ss.el);
  const dayF = ss.dayF, oc = cur.overcast, dim = cur.dim;
  cur.night = ss.night;
  const tint = seasonTint(cur.w);
  _oc.copy(OC_NIGHT).lerp(OC_DAY, dayF).multiplyScalar(1 - dim * 0.45);

  // 天空
  SKY_U.uZenith.value.copy(key.zenith).multiply(tint).lerp(_c.copy(_oc).multiplyScalar(0.8), oc * 0.9);
  SKY_U.uHorizon.value.copy(key.horizon).multiply(tint).lerp(_oc, oc * 0.9);
  SKY_U.uSunDir.value.copy(ss.dir);
  SKY_U.uSunColor.value.copy(key.sun);
  SKY_U.uSunDisc.value = key.sunDisc * (1 - oc);
  SKY_U.uSunGlow.value = key.sunGlow * (1 - oc * 0.85);
  SKY_U.uMoonDir.value.copy(ss.moonDir);
  SKY_U.uMoon.value = key.moon * (1 - oc);
  SKY_U.uStars.value = key.stars * (1 - smoothstep(0.25, 0.8, cur.cloud));
  SKY_U.uCloudCover.value = cur.cloud;
  SKY_U.uCloudLit.value.copy(key.cloudLit).lerp(_c.copy(_oc).multiplyScalar(1.25), oc * 0.7);
  SKY_U.uCloudDark.value.copy(key.cloudDark).lerp(_c.copy(_oc).multiplyScalar(0.6), oc * 0.7);
  const fogCol = SKY_U.uFogColor.value.copy(key.fog).multiply(tint).lerp(_oc, oc * 0.85);
  fogCol.lerp(_c.copy(_oc).multiplyScalar(1.15).addScalar(0.012), cur.fog * 0.6);
  SKY_U.uFog.value = cur.fog;
  SKY_U.uTime.value = time;
  SKY_U.uFlash.value = 0;

  // 灯光
  const L = LIGHTS;
  if (ss.el > -3) {
    L.sun.position.copy(L.sun.target.position).addScaledVector(ss.dir, 16);
    L.sun.color.copy(key.sun);
    L.sun.intensity = key.sunI * smoothstep(-3, 1, ss.el) * (1 - dim * 0.85);
  } else {
    L.sun.position.copy(L.sun.target.position).addScaledVector(ss.moonDir, 16);
    L.sun.color.copy(MOON_COLOR);
    L.sun.intensity = 0.55 * smoothstep(-3, -9, ss.el) * (1 - oc * 0.85);
  }
  L.hemi.color.copy(key.hemiSky); L.hemi.groundColor.copy(key.hemiGround);
  L.hemi.intensity = key.hemiI * (1 - dim * 0.3);
  for (const f of L.fill) { f.color.copy(key.fill).lerp(_oc, oc * 0.6); f.intensity = key.fillI * 30 * (1 - dim * 0.4); }
  scene.fog.density = 0.0035 + cur.fog * 0.055 + cur.rain * 0.006 + cur.snow * 0.012;
  renderer.toneMappingExposure = key.exposure;

  // 吊灯
  const lamp = ITEMS.lamp;
  lamp.k = damp(lamp.k, lamp.on ? 1 : 0, 10, dt);
  const flick = 1 + 0.025 * Math.sin(time * 13.1) * Math.sin(time * 7.3);
  L.lamp.intensity = LAMP_I * lamp.k * flick;
  L.bounce.intensity = BOUNCE_I * lamp.k * flick;
  // 室内环境补光随夜灯和夜空抬升，保证木面暗部不会被灯光/阴影打到近黑
  L.interiorFill.intensity = 0.35 * lamp.k * flick + 0.25 * cur.night * (1 - dim * 0.4);
  LANTERN_U.uGlow.value = 0.02 + 1.9 * lamp.k * flick;
  LANTERN_U.uAmbient.value = 0.05 + 0.1 * Math.min(1, L.hemi.intensity);
  if (lamp.capMat) {
    const amb = clamp(0.1 + 0.28 * L.hemi.intensity, 0.1, 0.85), gk = lamp.k * flick;
    lamp.capMat.color.setRGB(0.147 * amb + 0.85 * gk, 0.072 * amb + 0.42 * gk, 0.034 * amb + 0.11 * gk);
    lamp.cordMat.color.setRGB(0.03 * amb + 0.42 * gk, 0.025 * amb + 0.2 * gk, 0.02 * amb + 0.06 * gk);
  }

  // 雨雪粒子
  const R = WX.rain, S = WX.snow;
  R.mesh.visible = cur.rain > 0.01;
  if (R.mesh.visible) {
    const u = R.mat.uniforms;
    u.uTime.value = time; u.uAmount.value = cur.rain; u.uWind.value = cur.wind;
    u.uColor.value.copy(RAIN_NIGHT).lerp(RAIN_DAY, dayF); u.uOpacity.value = lerp(0.3, 0.5, dayF);
  }
  S.mesh.visible = cur.snow > 0.01;
  if (S.mesh.visible) {
    const u = S.mat.uniforms;
    u.uTime.value = time; u.uAmount.value = cur.snow; u.uWind.value = cur.wind;
    u.uColor.value.copy(SNOW_NIGHT).lerp(SNOW_DAY, dayF);
    u.uSize.value = 42 * renderer.getPixelRatio() * (renderer.domElement.clientHeight / 900);
  }

  // 户外：季节、积雪、夜色
  cur.snowCover = damp(cur.snowCover, snowTarget(), rate * 0.9, dt);
  const sig = seasonSig();
  if (sig !== lastSig) { lastSig = sig; applySeason(ss.night); shadowsDirty = Math.max(shadowsDirty, 2); }
}

// 立即收敛到目标状态（截图与初始化用）
function settle() {
  for (const s of SEASONS) cur.w[s] = state.season === s ? 1 : 0;
  const wt = WEATHER_T[state.weather];
  for (const k of WX_KEYS) cur[k] = wt[k];
  if (state.hourTarget !== null) { state.hour = state.hourTarget; state.hourTarget = null; }
  cur.hour = state.hour;
  cur.snowCover = snowTarget();
  for (let i = 0; i < 10 && tweens.length; i++) updateTweens(10);
  for (let i = 0; i < 60; i++) { updateEnv(0.5, time); updateItems(0.5, time); }
  lastSig = '';
  updateEnv(0, time);
  shadowsDirty = 3;
}

// 地址栏参数：#season=winter&weather=snow&hour=20&lamp=0&candle=0&window=0
function parseHash() {
  const h = (window.location.hash || '').replace(/^#/, '');
  if (!h) return;
  const q = new URLSearchParams(h);
  const s = q.get('season'), w = q.get('weather'), hr = parseFloat(q.get('hour'));
  if (s && SEASON_T[s]) state.season = s;
  if (w && WEATHER_T[w]) state.weather = w;
  if (isFinite(hr)) state.hour = ((hr % 24) + 24) % 24;
  if (q.get('lamp') === '0') ITEMS.lamp.on = false;
  if (q.get('candle') === '0') ITEMS.candle.on = false;
  if (q.get('window') === '0') { state.windowOpen = false; ITEMS.room.paneL.rotation.y = 0; ITEMS.room.paneR.rotation.y = 0; }
}
