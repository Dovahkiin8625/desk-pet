// ---------- 屋里的 Miya ----------
//
// 她是场景里的一个角色：动作片当贴图，贴在地板上。
// 家具能挡住她，脚下有影子，点地板她会走过去。
//
// 素材是宿主发过来的：待机若干条、走路一条、打招呼一条。

const MIYA_HEIGHT = 1.55;                              // 她的身高（米）
const MIYA_SPEED = 1.15;                               // 走路速度（米/秒）
const MIYA_HOME = { x: -0.55, z: 3.05 };               // 进屋时站的地方
const MIYA_IDLE_SWITCH = 7;                            // 待机片轮换的间隔（秒）

// 侧身走那条片子，前后两截是转身，只有中间这一段是真正侧着走的。
// 走路只放这一段：放整条的话她会走着走着转过来对着镜头。
const MIYA_WALK_LOOP = [1.25, 3.75];

const Miya = {
  group: null,
  plane: null,
  shadow: null,
  clips: { idle: [], walk: '', react: '' },
  loaded: new Map(),          // url → { video, texture }
  visible: false,
  state: 'hidden',            // hidden | idle | walk | react
  target: null,
  facing: 1,
  facingFlip: 1,
  reactUntil: 0,
  idleAt: 0,
  lastClip: '',
  item: null,                // 现在贴在她身上的那一条
  // 她在画面里的位置（每帧量，量出来的是像素，慢慢跟过去免得抖）。
  track: { cx: 0.5, feet: 1, h: 1, ready: false },
};

/* ---------- 与宿主（成长页）对话 ---------- */

/** 场景里要宿主做点什么：打开一个插件之类的。 */
function postToParent(payload) {
  try {
    window.parent.postMessage(payload, '*');
  } catch {
    /* 没有父页面（单独打开场景）时无所谓 */
  }
}

/* ---------- 动作片 ---------- */

/** 放片子的角落：得在文档里，Chromium 才肯解码。 */
function miyaStage() {
  let box = document.getElementById('miya-stage');
  if (!box) {
    box = document.createElement('div');
    box.id = 'miya-stage';
    box.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
    document.body.appendChild(box);
  }
  return box;
}

/** 量片子用的那块小画布：每帧都要画一次，不能每帧新建。 */
let measureCanvas = null;

/**
 * 量一条片子里她占的那一块（视频像素）。
 *
 * 片子里人是抠好的透明背景，可四周还留着当年的绿幕余量。
 * 不量一下，贴到场景里就是一个人形的小人飘在一块方形色块里。
 *
 * 每帧都要量：她在画面里会走动、会转身，量一次定死的位置会把她切掉一半。
 */
function measureSubject(video, w = 96) {
  const h = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * w));
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  if (measureCanvas.width !== w || measureCanvas.height !== h) {
    measureCanvas.width = w;
    measureCanvas.height = h;
  }
  const ctx = measureCanvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(video, 0, 0, w, h);
  let data;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null;
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      if (a <= 40) continue;
      // 绿幕余量：绿得很明显的地方也不算她。
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (g > 90 && g > r * 1.3 && g > b * 1.3) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0 || y1 < 0) return null;
  const sx = video.videoWidth / w, sy = video.videoHeight / h;
  return { x: x0 * sx, y: y0 * sy, w: (x1 - x0 + 1) * sx, h: (y1 - y0 + 1) * sy };
}

/** 载入一条片子：拉下来、播起来、量好她有多高。 */
async function loadMiyaClip(url) {
  if (!url) return null;
  if (Miya.loaded.has(url)) return Miya.loaded.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error('动作片加载失败：' + url);
  const blob = await res.blob();
  const video = document.createElement('video');
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = URL.createObjectURL(blob);
  miyaStage().appendChild(video);
  await new Promise((resolve, reject) => {
    video.addEventListener('canplay', resolve, { once: true });
    video.addEventListener('error', () => reject(new Error('动作片解不开：' + url)), { once: true });
  });
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  const item = { video, texture, ready: false };
  Miya.loaded.set(url, item);
  const ready = () => {
    item.ready = true;
    applyMiyaClip();
  };
  if (video.readyState >= 2) ready();
  else video.addEventListener('loadeddata', ready, { once: true });
  return item;
}

/** 当前该播哪条片子。 */
function miyaCurrentUrl() {
  if (Miya.state === 'walk') return Miya.clips.walk;
  if (Miya.state === 'react') return Miya.clips.react;
  const idle = Miya.clips.idle;
  return idle.length ? idle[Math.floor(Math.random() * idle.length)] : '';
}

/** 把当前这条片子贴到她身上。 */
function applyMiyaClip() {
  if (!Miya.plane) return;
  const url = miyaCurrentUrl();
  if (!url || url === Miya.lastClip) return;
  const item = Miya.loaded.get(url);
  if (!item || !item.ready) return;
  Miya.lastClip = url;
  Miya.item = item;
  const mat = Miya.plane.material;
  mat.map = item.texture;
  mat.needsUpdate = true;
  // 整帧都贴上去：她在画面里会走动，裁一刀反而会把她切掉。
  item.texture.repeat.set(1, 1);
  item.texture.offset.set(0, 0);
  // 走路只放侧身那一段，所以这一段不能自己从头循环。
  const loop = Miya.state === 'walk' ? miyaWalkLoop(item) : null;
  item.video.loop = !loop;
  item.video.currentTime = loop ? loop[0] : 0;
  Miya.track.ready = false;
  void item.video.play().catch(() => {});
}

/** 走路要放的那一段：片子太短就整条放。 */
function miyaWalkLoop(item) {
  const dur = item?.video?.duration;
  if (!Number.isFinite(dur) || dur < MIYA_WALK_LOOP[1] + 0.5) return null;
  return MIYA_WALK_LOOP;
}

/**
 * 把量出来的她摆到世界里：脚踩在地板上，人就那么高。
 *
 * 她在画面里会走动、会转身，每帧量一次才知道她在哪。
 * 量一次定死的话，她会一边走一边从画面里滑出去，腿还会被裁掉一半。
 */
function placeMiya() {
  const item = Miya.item;
  if (!item || !item.ready || !Miya.plane) return;
  const box = measureSubject(item.video);
  if (!box) return;
  const vw = item.video.videoWidth;
  const vh = item.video.videoHeight;
  const cx = (box.x + box.w / 2) / vw;
  const feet = (box.y + box.h) / vh;
  const h = box.h / vh;
  const t = Miya.track;
  if (!t.ready) {
    t.cx = cx; t.feet = feet; t.h = h; t.ready = true;
  } else {
    // 量出来的是像素级的，抖一下就看得出来：慢慢跟过去。
    t.cx += (cx - t.cx) * 0.45;
    t.feet += (feet - t.feet) * 0.45;
    t.h += (h - t.h) * 0.45;
  }
  const worldH = MIYA_HEIGHT / t.h;
  const planeW = worldH * (vw / vh);
  const sx = Miya.facingFlip * planeW;
  Miya.plane.scale.set(sx, worldH, 1);
  Miya.plane.position.set(-sx * (t.cx - 0.5), worldH * (t.feet - 0.5), 0);
}

/* ---------- 她的行为 ---------- */

/** 她出场：站在门口那块地板上。 */
async function miyaShow(at) {
  if (!Miya.group) return;
  Miya.visible = true;
  Miya.group.visible = true;
  Miya.state = 'idle';
  const p = at || MIYA_HOME;
  Miya.group.position.set(p.x, 0, p.z);
  Miya.target = null;
  await miyaLoadClips();
  Miya.lastClip = '';
  applyMiyaClip();
}

/** 她回桌面：场景里就别留人了。 */
function miyaHide() {
  Miya.visible = false;
  Miya.state = 'hidden';
  Miya.target = null;
  if (Miya.group) Miya.group.visible = false;
}

/** 点地板：她走过去。 */
function miyaWalkTo(point) {
  if (!Miya.visible || !point) return;
  const x = clamp(point.x, ROOM.x0 + 0.45, ROOM.x1 - 0.45);
  const z = clamp(point.z, ROOM.z0 + 0.45, ROOM.z1 - 0.45);
  Miya.target = { x, z };
  Miya.state = 'walk';
  Miya.lastClip = '';
  applyMiyaClip();
}

/** 点她：打个招呼。 */
function miyaReact() {
  if (!Miya.visible || !Miya.clips.react) return;
  Miya.state = 'react';
  Miya.lastClip = '';
  applyMiyaClip();
  Miya.reactUntil = performance.now() + 4000;
}

/** 每帧推进。 */
function updateMiya(dt) {
  if (!Miya.visible || !Miya.group) return;
  const now = performance.now();

  if (Miya.state === 'react' && now > Miya.reactUntil) {
    Miya.state = Miya.target ? 'walk' : 'idle';
    Miya.lastClip = '';
    applyMiyaClip();
  }

  if (Miya.state === 'idle' && now - Miya.idleAt > MIYA_IDLE_SWITCH * 1000) {
    Miya.idleAt = now;
    Miya.lastClip = '';
    applyMiyaClip();
  }

  if (Miya.state === 'walk' && Miya.target) {
    const dx = Miya.target.x - Miya.group.position.x;
    const dz = Miya.target.z - Miya.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      Miya.group.position.x = Miya.target.x;
      Miya.group.position.z = Miya.target.z;
      Miya.target = null;
      Miya.state = 'idle';
      Miya.idleAt = now;
      Miya.lastClip = '';
      applyMiyaClip();
    } else {
      const step = Math.min(dist, MIYA_SPEED * dt);
      Miya.group.position.x += (dx / dist) * step;
      Miya.group.position.z += (dz / dist) * step;
      // 片子是侧着往右走的：往左走就把她翻过来。
      const flip = dx < 0 ? -1 : 1;
      if (flip !== Miya.facingFlip) Miya.facingFlip = flip;
    }
  }

  // 走路只放侧身那一段：放到头就从头再放。
  if (Miya.state === 'walk') {
    const item = Miya.loaded.get(Miya.clips.walk);
    const loop = item ? miyaWalkLoop(item) : null;
    if (loop && item.video.currentTime >= loop[1]) {
      item.video.currentTime = loop[0];
    }
  }

  placeMiya();

  // 影子跟着她：贴在地上，跟着地面的光走。
  if (Miya.shadow) {
    Miya.shadow.position.set(0, 0.014, 0);
    const s = Miya.state === 'walk' ? 1 : 0.94;
    Miya.shadow.scale.set(s, s, 1);
  }
}

/* ---------- 建她 ---------- */

function buildMiya() {
  const g = new THREE.Group();
  g.name = 'miya';
  g.visible = false;

  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, alphaTest: 0.03,
      side: THREE.DoubleSide, toneMapped: false,
    }),
  );
  plane.position.y = 0.5;
  plane.renderOrder = 3;
  g.add(plane);

  // 影子：一块软软的黑椭圆。
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const grd = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(40,26,16,0.5)');
  grd.addColorStop(1, 'rgba(40,26,16,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  const shTex = new THREE.CanvasTexture(cv);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.5),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  shadow.renderOrder = 2;
  g.add(shadow);

  Miya.group = g;
  Miya.plane = plane;
  Miya.shadow = shadow;
  scene.add(g);

  // 点她：打个招呼。
  interactive(plane, 'Miya', '点点她', () => miyaReact(), { highlight: false });
}

/* ---------- 宿主给的东西 ---------- */

/** 把手上这几条片子都拉下来。 */
async function miyaLoadClips() {
  const urls = [...Miya.clips.idle, Miya.clips.walk, Miya.clips.react].filter(Boolean);
  await Promise.all(urls.map((u) => loadMiyaClip(u).catch(() => null)));
}

/** 动作片清单。 */
function miyaSetClips(clips) {
  Miya.clips = {
    idle: Array.isArray(clips?.idle) ? clips.idle.filter(Boolean) : [],
    walk: String(clips?.walk || ''),
    react: String(clips?.react || ''),
  };
  Miya.lastClip = '';
  if (!Miya.visible) return;
  void miyaLoadClips().then(() => applyMiyaClip());
}

/** 她在不在屋里。 */
function miyaSetVisible(on, at) {
  if (on) void miyaShow(at);
  else miyaHide();
}

/** 宿主把消息递进来。 */
function miyaOnMessage(data) {
  if (!data || typeof data !== 'object') return;
  if (data.type === 'miya-clips') miyaSetClips(data.clips);
  else if (data.type === 'miya-visible') miyaSetVisible(Boolean(data.on), data.at);
}
