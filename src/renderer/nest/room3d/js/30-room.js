// ---------- 场景、静态合批与几何辅助 ----------
const scene = new THREE.Scene();
const staticBatches = new Map();

// 把同材质的静态几何合并成一个网格，减少绘制调用
function addStatic(geo, mat, cast = true, receive = true) {
  const key = mat.uuid + (cast ? 'c' : '-') + (receive ? 'r' : '-');
  let b = staticBatches.get(key);
  if (!b) { b = { mat, cast, receive, geos: [] }; staticBatches.set(key, b); }
  b.geos.push(geo.index ? geo.toNonIndexed() : geo);
}
function flushStatic(parent) {
  for (const b of staticBatches.values()) {
    const m = new THREE.Mesh(THREE.mergeGeometries(b.geos, false), b.mat);
    m.castShadow = b.cast; m.receiveShadow = b.receive; m.matrixAutoUpdate = false;
    parent.add(m);
  }
  staticBatches.clear();
}
function mergeGeos(list) { return THREE.mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false); }
function mesh(geo, mat, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

// 只让有体积的大件家具投影；椅子细腿、窗棂、杆件、小摆件这类细几何进阴影贴图后，
// 在部分 GPU 上会被采样成一串黑刺，落到地板/桌面上很难看。
function softShadowGroup(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.forceShadow) return;
    o.castShadow = false;
  });
}

// 给大件家具补一个低多边形的“落地阴影体”：只投影大面积软影，不投影细腿和栏杆
function contactShadow(root, w, d, lift = 0.012) {
  const geo = new THREE.BoxGeometry(w, lift, d);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x4a382a, roughness: 1, fog: false }));
  m.position.y = lift / 2 + 0.001;
  m.castShadow = true;
  m.receiveShadow = false;
  m.userData.noPick = true;
  root.add(m);
  return m;
}

// 按实际尺寸重算 UV（s：每米重复次数；grain：木纹延伸的轴）
// 注意：这里必须用盒子的局部轴向判断朝向，不能用已经旋转过的法线。
// 否则斜腿、斜窗扇等旋转几何会被分到错误的面，UV 沿折线插值时在边角拉出黑刺。
function worldUV(g, s, grain = 'y') {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    // 面朝向仍用局部法线（BoxGeometry 六个面的法线稳定），只在坐标落进面内时取对应平面坐标；
    // 旋转几何的木纹轴向由 grain 控制，避免按倾斜位置误判成另一组面。
    const nax = Math.abs(n.getX(i)), nay = Math.abs(n.getY(i)), naz = Math.abs(n.getZ(i));
    let a, b;
    if (nax > nay && nax > naz) { a = 'z'; b = 'y'; } else if (nay > naz) { a = 'x'; b = 'z'; } else { a = 'x'; b = 'y'; }
    const along = grain === a ? a : b, across = along === a ? b : a;
    uv.setXY(i, p['get' + across.toUpperCase()](i) * s, p['get' + along.toUpperCase()](i) * s);
  }
}
// 以 (x,y,z) 为中心的长方体
function boxGeo(w, h, d, x = 0, y = 0, z = 0, uvScale = 0, grain = 'y') {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  if (uvScale) worldUV(g, uvScale, grain);
  return g;
}

// ---------- 房间结构 ----------
// 坐标：x 向右，y 向上，z 朝向镜头；后墙在 z = 0
const ROOM = { x0: -2.05, x1: 3.15, z0: 0, z1: 7.6, h: 2.6, t: 0.24 };
const WIN = { x0: 0.03, x1: 2.93, y0: 0.96, y1: 2.32 };          // 后墙的大窗
const LWIN = { z0: 1.3, z1: 2.5, y0: 1.2, y1: 1.95 };            // 左墙的侧窗
const WIN_OPEN = { left: 88 * DEG, right: 62 * DEG };            // 两扇窗打开时的角度

// 一扇向内开的窗：dir = 1 从铰链向 +x 延伸，-1 向 -x 延伸
function makeCasement(width, height, dir) {
  const g = new THREE.Group(), th = 0.045, st = 0.06, parts = [];
  const add = (w, h, x, y, grain) => parts.push(boxGeo(w, h, th, dir * x, y, 0, 1, grain));
  add(st, height, st / 2, height / 2, 'y'); add(st, height, width - st / 2, height / 2, 'y');
  add(width - 2 * st, st, width / 2, st / 2, 'x'); add(width - 2 * st, st, width / 2, height - st / 2, 'x');
  add(width - 2 * st, 0.035, width / 2, height * 0.52, 'x');
  g.add(mesh(mergeGeos(parts), MAT.woodDark.clone(), false, false));      // 窗扇不投影，免得吊灯把窗框的影子投到沙发上
  const glass = mesh(new THREE.PlaneGeometry(width - 2 * st + 0.01, height - 2 * st + 0.01), MAT.glass, false, false);
  glass.position.set(dir * width / 2, height / 2, 0);
  g.add(glass);
  return g;
}

function buildRoom() {
  const G = new THREE.Group(); G.name = 'room';
  const x0 = ROOM.x0, x1 = ROOM.x1, z0 = ROOM.z0, z1 = ROOM.z1, h = ROOM.h, t = ROOM.t;
  const W = x1 - x0, D = z1 - z0, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2, H = h + 0.2;
  const wall = (w, hh, d, x, y, z) => addStatic(boxGeo(w, hh, d, x, y, z, 1 / 3), MAT.wall);
  const beam = (w, hh, d, x, y, z, grain = 'x') => addStatic(boxGeo(w, hh, d, x, y, z, 0.8, grain), MAT.woodDark);

  // 地板、天花板：木板沿房间进深 z 方向纵向铺设
  addStatic(boxGeo(W + 2 * t, 0.2, D + 2 * t, xc, -0.1, zc, 0.42, 'z'), MAT.floor, false);
  addStatic(boxGeo(W + 2 * t, 0.2, D + 2 * t, xc, h + 0.1, zc, 0.5, 'z'), MAT.ceiling);

  // 后墙（留出窗洞）
  const zb = z0 - t / 2;
  wall(WIN.x0 - (x0 - t), H, t, (WIN.x0 + x0 - t) / 2, H / 2, zb);
  wall(x1 + t - WIN.x1, H, t, (x1 + t + WIN.x1) / 2, H / 2, zb);
  wall(WIN.x1 - WIN.x0, WIN.y0, t, (WIN.x0 + WIN.x1) / 2, WIN.y0 / 2, zb);
  wall(WIN.x1 - WIN.x0, H - WIN.y1, t, (WIN.x0 + WIN.x1) / 2, (H + WIN.y1) / 2, zb);
  // 左墙（留出侧窗洞）
  const xl = x0 - t / 2;
  wall(t, H, LWIN.z0 - (z0 - t), xl, H / 2, (LWIN.z0 + z0 - t) / 2);
  wall(t, H, z1 + t - LWIN.z1, xl, H / 2, (z1 + t + LWIN.z1) / 2);
  wall(t, LWIN.y0, LWIN.z1 - LWIN.z0, xl, LWIN.y0 / 2, (LWIN.z0 + LWIN.z1) / 2);
  wall(t, H - LWIN.y1, LWIN.z1 - LWIN.z0, xl, (H + LWIN.y1) / 2, (LWIN.z0 + LWIN.z1) / 2);
  // 右墙、前墙
  wall(t, H, D + 2 * t, x1 + t / 2, H / 2, zc);
  wall(W + 2 * t, H, t, xc, H / 2, z1 + t / 2);

  // 护墙板
  addStatic(boxGeo(0.03, 1.0, D, x0 + 0.015, 0.5, zc, 1.2, 'y'), MAT.woodPanel);
  addStatic(boxGeo(0.03, 1.0, D, x1 - 0.015, 0.5, zc, 1.2, 'y'), MAT.woodPanel);
  beam(0.06, 0.05, D, x0 + 0.03, 1.025, zc, 'z'); beam(0.06, 0.05, D, x1 - 0.03, 1.025, zc, 'z');

  // 梁与立柱
  beam(W, 0.22, 0.1, xc, h - 0.11, z0 + 0.05);
  for (const z of [1.1, 2.2, 3.4, 4.7, 6.0]) beam(W, 0.28, 0.2, xc, h - 0.14, z);
  beam(0.1, 0.22, D, x0 + 0.05, h - 0.11, zc, 'z'); beam(0.1, 0.22, D, x1 - 0.05, h - 0.11, zc, 'z');
  beam(0.19, h - 0.22, 0.1, -0.83, (h - 0.22) / 2, z0 + 0.05, 'y');
  beam(0.16, h, 0.16, x0 + 0.08, h / 2, z0 + 0.08, 'y'); beam(0.16, h, 0.16, x1 - 0.08, h / 2, z0 + 0.08, 'y');
  for (const z of [2.75, 4.5, 6.2]) {
    beam(0.1, h - 0.22, 0.18, x0 + 0.05, (h - 0.22) / 2, z, 'y');
    beam(0.1, h - 0.22, 0.18, x1 - 0.05, (h - 0.22) / 2, z, 'y');
  }
  beam(WIN.x0 - x0 - 0.16, 0.08, 0.05, (x0 + 0.16 + WIN.x0) / 2, WIN.y0 - 0.04, z0 + 0.025);     // 窗下横档

  // 大窗的窗框、窗台与贴脸
  const wx0 = WIN.x0, wx1 = WIN.x1, wy0 = WIN.y0, wy1 = WIN.y1, wxc = (wx0 + wx1) / 2, wyc = (wy0 + wy1) / 2;
  beam(0.06, wy1 - wy0, t, wx0 + 0.03, wyc, zb, 'y'); beam(0.06, wy1 - wy0, t, wx1 - 0.03, wyc, zb, 'y');
  beam(wx1 - wx0, 0.06, t, wxc, wy1 - 0.03, zb);
  beam(wx1 - wx0 + 0.26, 0.05, t + 0.34, wxc, wy0 - 0.025, zb + 0.1);
  beam(0.11, wy1 - wy0 + 0.14, 0.035, wx0 - 0.055, wyc + 0.07, z0 + 0.0175, 'y');
  beam(0.11, wy1 - wy0 + 0.14, 0.035, wx1 + 0.055, wyc + 0.07, z0 + 0.0175, 'y');
  beam(wx1 - wx0 + 0.22, 0.11, 0.035, wxc, wy1 + 0.055, z0 + 0.0175);

  // 左墙的侧窗
  const lz = (LWIN.z0 + LWIN.z1) / 2, ly = (LWIN.y0 + LWIN.y1) / 2, ll = LWIN.z1 - LWIN.z0, lh = LWIN.y1 - LWIN.y0;
  beam(t + 0.08, 0.05, ll + 0.12, xl + 0.04, LWIN.y0 + 0.025, lz, 'z');
  beam(0.06, lh, 0.06, xl, ly, LWIN.z0 + 0.03, 'y'); beam(0.06, lh, 0.06, xl, ly, LWIN.z1 - 0.03, 'y');
  beam(0.06, 0.06, ll, xl, LWIN.y1 - 0.03, lz, 'z');
  beam(0.04, 0.04, ll, xl, ly, lz, 'z'); beam(0.04, lh, 0.04, xl, ly, lz, 'y');
  const lg = mesh(new THREE.PlaneGeometry(ll, lh), MAT.glass, false, false);
  lg.rotation.y = Math.PI / 2; lg.position.set(xl, ly, lz); G.add(lg);

  // 前墙的门
  beam(0.95, 2.02, 0.05, 1.3, 1.01, z1 - 0.025, 'y');
  beam(0.08, 2.1, 0.07, 0.78, 1.05, z1 - 0.035, 'y'); beam(0.08, 2.1, 0.07, 1.82, 1.05, z1 - 0.035, 'y');
  beam(1.12, 0.08, 0.07, 1.3, 2.1, z1 - 0.035, 'x');

  // 两扇可开合的窗
  const pw = (wx1 - wx0 - 0.12) / 2, ph = wy1 - wy0 - 0.06;
  const paneL = makeCasement(pw, ph, 1), paneR = makeCasement(pw, ph, -1);
  paneL.position.set(wx0 + 0.06, wy0, z0 - 0.06); paneR.position.set(wx1 - 0.06, wy0, z0 - 0.06);
  paneL.rotation.y = -WIN_OPEN.left; paneR.rotation.y = WIN_OPEN.right;
  G.add(paneL, paneR);

  flushStatic(G);
  return { group: G, paneL, paneR };
}
