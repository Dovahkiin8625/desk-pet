// ---------- 户外：地形、山坡小镇、树林、窗外的树、落叶 ----------
const HOUSE = { x: 0.75, z: 3.8 };          // 屋子中心，地形从这里起算
const OUT = { terrain: null, town: null, trees: null, fallers: null, snowSill: null };

// 河：从左后方远山蜿蜒流向右前方的一条约 26 米宽的河。控制点是绕屋子的方位角（度）、距离（米）与河面高度。
// 河面比视线高出一截，又朝屋子一侧微微倾着（RIVER_TILT），这样从窗里才看得见水面。
const RIVER_W = 26, RIVER_HALF = RIVER_W / 2, RIVER_TILT = 0.16, RIVER_GN = 0.10, RIVER_GF = 0.10;
const RIVER = (() => {
  const P = [[-72, 178, 10.5], [-52, 156, 9.6], [-34, 132, 8.6], [-18, 110, 7.5], [-6, 94, 6.5], [3, 80, 6.2], [12, 67, 4.7], [20, 57, 4.0], [28, 49, 3.3], [38, 44, 3.0], [50, 42, 2.8], [65, 44, 2.6], [80, 50, 2.4], [95, 60, 2.2]];
  const curve = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(HOUSE.x + Math.sin(p[0] * DEG) * p[1], p[2], HOUSE.z - Math.cos(p[0] * DEG) * p[1])));
  const out = curve.getSpacedPoints(180).map((v) => ({ x: v.x, y: v.y, z: v.z, r: Math.hypot(v.x - HOUSE.x, v.z - HOUSE.z), nx: 0, nz: 0 }));
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)];
    const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
    let nx = -tz / tl, nz = tx / tl;
    if (nx * (HOUSE.x - out[i].x) + nz * (HOUSE.z - out[i].z) < 0) { nx = -nx; nz = -nz; }   // 法线指向屋子一侧
    out[i].nx = nx; out[i].nz = nz;
  }
  return out;
})();

// 点到河道的最近距离、带符号的横向距离（负 = 屋子一侧）与该处的河面高度
function riverNear(x, z) {
  let best = 1e9, bi = 0, bt = 0;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const a = RIVER[i], b = RIVER[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const px = a.x + dx * t - x, pz = a.z + dz * t - z, d = px * px + pz * pz;
    if (d < best) { best = d; bi = i; bt = t; }
  }
  const a = RIVER[bi], b = RIVER[bi + 1], qx = lerp(a.x, b.x, bt), qz = lerp(a.z, b.z, bt);
  const nx = lerp(a.nx, b.nx, bt), nz = lerp(a.nz, b.nz, bt), nl = Math.hypot(nx, nz) || 1;
  // 法线指向屋子，所以朝屋子一侧的横向距离取负
  return { d: Math.sqrt(best), s: -((x - qx) * nx + (z - qz) * nz) / nl, y: lerp(a.y, b.y, bt) };
}

// 某个方位角上河道的距离与河面高度
function riverAtAz(az) {
  let bi = 0, bd = 1e9;
  for (let i = 0; i < RIVER.length; i++) { const d = Math.abs(Math.atan2(RIVER[i].x - HOUSE.x, HOUSE.z - RIVER[i].z) - az); if (d < bd) { bd = d; bi = i; } }
  const a = RIVER[Math.max(0, bi - 1)], b = RIVER[Math.min(RIVER.length - 1, bi + 1)];
  const da = Math.abs(Math.atan2(a.x - HOUSE.x, HOUSE.z - a.z) - az), db = Math.abs(Math.atan2(b.x - HOUSE.x, HOUSE.z - b.z) - az);
  const t = da + db > 1e-6 ? da / (da + db) : 0;
  return { r: lerp(a.r, b.r, t), y: lerp(a.y, b.y, t) };
}

// 实际地形高度：河道附近按河谷剖面走 —— 屋子一侧朝屋子缓缓下降（不挡视线），对岸朝小镇一侧抬升；
// 离河远了回到自然地形（屋后先低后高，对面山坡上坐落着小镇，远处是一道山脊）
function terrainH(x, z, q) {
  const r = Math.hypot(x - HOUSE.x, z - HOUSE.z);
  if (!q) q = riverNear(x, z);
  const s = q.s;
  const az = Math.atan2(x - HOUSE.x, HOUSE.z - z);
  const cone = smoothstep(-42 * DEG, -14 * DEG, az) * (1 - smoothstep(46 * DEG, 74 * DEG, az));
  // 窗前这片草坡不起伏，保证从窗里看得见河
  const bump = (fbm(x * 0.011 + 40, z * 0.011 + 40, 4, 256) - 0.5) * 6 * smoothstep(18, 75, r) * (s < 0 ? 1 - 0.92 * cone : 1);
  const ridge = smoothstep(125, 205, r) * (1.5 + 5 * fbm(x * 0.007 + 9, z * 0.007 + 3, 4, 256));
  let h;
  if (s <= -RIVER_HALF) {
    const prof = q.y - RIVER_HALF * RIVER_TILT - 0.15 + (s + RIVER_HALF) * RIVER_GN + bump * smoothstep(RIVER_HALF, RIVER_HALF + 26, -s) + ridge;
    h = lerp(prof, -0.7 + smoothstep(14, 85, r) * 4.2 + bump + ridge, smoothstep(40, 80, q.d));
  } else if (s >= RIVER_HALF) {
    const u = s - RIVER_HALF;
    h = q.y + RIVER_HALF * RIVER_TILT - 0.15 + (u < 140 ? u : 14 + (u - 140) * 0.25) * RIVER_GF + bump * smoothstep(RIVER_HALF, RIVER_HALF + 26, u) + ridge;
  } else h = q.y + s * RIVER_TILT - 0.45;
  return lerp(-0.7, h, smoothstep(6, 18, r));            // 屋子周围压平
}

// 河面贴图：沿水流方向的细碎波纹，灰度底，颜色由材质给出
function makeWaterCanvas() {
  const W = 256, H = 512, c = makeCanvas(W, H), g = c.getContext('2d'), r = makeRng(88);
  g.fillStyle = '#bdbdbd'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 30; i++) {                             // 柔和的明暗带：水面深浅起伏
    const y = r() * H, h = 8 + r() * 30, a = 0.04 + r() * 0.08;
    g.fillStyle = (r() < 0.55 ? 'rgba(255,255,255,' : 'rgba(30,50,80,') + a.toFixed(3) + ')';
    for (const off of [0, -H, H]) g.fillRect(0, y + off, W, h);
  }
  for (let i = 0; i < 170; i++) {                            // 细碎的波光：短而柔的弧线
    const x = 10 + r() * (W - 20), y = r() * H, len = 12 + r() * 46;
    g.strokeStyle = 'rgba(255,255,255,' + (0.1 + r() * 0.24).toFixed(3) + ')';
    g.lineWidth = 1 + r() * 1.8;
    for (const off of [0, -H]) { g.beginPath(); g.moveTo(x, y + off); g.quadraticCurveTo(x + (r() - 0.5) * 10, y + off + len / 2, x + (r() - 0.5) * 8, y + off + len); g.stroke(); }
  }
  return c;
}
const RIVER_COL = { spring: [0.3, 0.55, 0.82], summer: [0.22, 0.5, 0.8], autumn: [0.34, 0.52, 0.62], winter: [0.48, 0.7, 0.9] };

// 屋顶：三棱柱，屋脊沿 x
function roofGeo() {
  const A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], C = [0.5, 0, 0.5], D = [-0.5, 0, 0.5], E = [-0.5, 1, 0], F = [0.5, 1, 0];
  const tris = [D, C, F, D, F, E, B, A, E, B, E, F, A, D, E, C, B, F];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

// 各季节的草地与树叶颜色（线性空间）
const GRASS = {
  spring: [[0.3, 0.5, 0.16], [0.52, 0.6, 0.22]],
  summer: [[0.16, 0.34, 0.09], [0.26, 0.42, 0.12]],
  autumn: [[0.4, 0.31, 0.11], [0.52, 0.27, 0.09]],
  winter: [[0.34, 0.31, 0.23], [0.28, 0.26, 0.2]],
};
const FOLIAGE = {
  spring: [[0.3, 0.52, 0.14], [0.42, 0.6, 0.2], [0.95, 0.68, 0.76]],
  summer: [[0.1, 0.28, 0.07], [0.16, 0.36, 0.1], [0.08, 0.22, 0.07]],
  autumn: [[0.72, 0.3, 0.06], [0.6, 0.13, 0.05], [0.8, 0.55, 0.1]],
  winter: [[0.8, 0.84, 0.9], [0.8, 0.84, 0.9], [0.8, 0.84, 0.9]],
};
const LEAF_COL = {
  spring: [[0.36, 0.62, 0.2], [1.0, 0.72, 0.8], [1.0, 0.88, 0.92]],
  summer: [[0.12, 0.34, 0.09], [0.18, 0.42, 0.12], [0.09, 0.26, 0.07]],
  autumn: [[0.78, 0.33, 0.06], [0.62, 0.13, 0.05], [0.86, 0.6, 0.1]],
  winter: [[0.82, 0.86, 0.92], [0.82, 0.86, 0.92], [0.82, 0.86, 0.92]],
};
const SNOW_WHITE = new THREE.Color(0.82, 0.86, 0.94);

// ---------- 细节树：递归分枝 + 成簇的叶片，窗外的树都用它，叶子看得清 ----------
const DETAIL_TREES = [];
let LEAF_GEO = null;
function leafGeoShared() { if (!LEAF_GEO) LEAF_GEO = leafGeo(1, 0.6, 0.2, 0.12, 4); return LEAF_GEO; }
function buildDetailTree(G, x, z, h, seed, dist) {
  leafGeoShared();
  const r = makeRng(seed), rb = makeRng(seed * 7 + 13), K = h / 4.4, branchGeos = [], tips = [], up = new THREE.Vector3(0, 1, 0);
  const rr2 = (a, b) => a + (b - a) * r();
  const branch = (start, dir, len, rad2, depth) => {
    const rs = depth > 1 ? 7 : 5;
    const g = new THREE.CylinderGeometry(rad2 * 0.62, rad2, len, rs, 1, true);
    // 树皮：同一列上下同色 → 竖向的树皮纹路；每根枝条深浅略有不同，根部深、梢部浅
    const ridges = []; for (let i = 0; i < rs; i++) ridges.push(0.84 + 0.3 * rb());
    const tint = 0.86 + 0.28 * rb(), col = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < 2; j++) for (let i = 0; i <= rs; i++) {
      const k = (j * (rs + 1) + i) * 3, s = tint * ridges[i % rs] * (j ? 1.1 : 0.82);
      col[k] = s; col[k + 1] = s; col[k + 2] = s;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    g.translate(start.x, start.y, start.z);
    branchGeos.push(g);
    const end = start.clone().addScaledVector(dir, len);
    if (depth === 0) { tips.push(end); return; }
    for (let i = 0; i < (depth >= 2 ? 3 : 2); i++) {
      branch(end, new THREE.Vector3(dir.x + rr2(-0.75, 0.75), dir.y + rr2(-0.1, 0.55), dir.z + rr2(-0.75, 0.75)).normalize(), len * rr2(0.6, 0.78), rad2 * 0.6, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 1, 0).normalize(), 2.2 * K, 0.2 * K, 4);
  const group = new THREE.Group();
  group.position.set(x, terrainH(x, z), z);
  // 树皮取偏浅的暖褐：这些树多半逆着光，树皮太深就只剩一根黑柱，看不出枝干细节
  group.add(new THREE.Mesh(mergeGeos(branchGeos), new THREE.MeshStandardMaterial({ color: 0x7c5c40, roughness: 1, vertexColors: true })));
  // 叶片：每根枝梢一团，尺寸随距离放大，远处也看得清
  const per = dist < 55 ? 34 : 24, NL = tips.length * per, size0 = clamp(0.0062 * dist, 0.14, 0.5);
  const leaves = new THREE.InstancedMesh(leafGeoShared(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), NL);
  leaves.userData.noPick = true;
  leaves.frustumCulled = false;
  const leafData = [];
  for (let i = 0; i < NL; i++) {
    const tip = tips[i % tips.length];
    leafData.push({
      pos: new THREE.Vector3(tip.x + (r() - 0.5) * 0.9 * K, tip.y + (r() - 0.5) * 0.7 * K, tip.z + (r() - 0.5) * 0.9 * K),
      dir: new THREE.Vector3(r() - 0.5, r() - 0.7, r() - 0.5).normalize(),
      up: new THREE.Vector3(r() - 0.5, 1, r() - 0.5),
      size: size0 * (0.75 + r() * 0.55), v: r(),
    });
  }
  group.add(leaves);
  // 拾取代理：罩住树冠的隐形球，点树冠任意位置都能点中
  const c = new THREE.Vector3();
  for (const t of tips) c.add(t);
  c.multiplyScalar(1 / tips.length);
  let rad = 0;
  for (const t of tips) rad = Math.max(rad, t.distanceTo(c));
  const proxy = new THREE.Mesh(new THREE.SphereGeometry(rad + size0 * 1.5, 12, 10), new THREE.MeshBasicMaterial({ visible: false, fog: false }));
  proxy.position.copy(c);
  group.add(proxy);
  const tree = { group, leaves, leafData, size0, shake: 0, x, z, y: group.position.y };
  DETAIL_TREES.push(tree);
  G.add(group);
  return tree;
}

// 摇树时飘下的叶：共用一个实例池
const BURST_N = 200;
let burstMesh = null;
const burstData = [];
function buildBurst(G) {
  burstMesh = new THREE.InstancedMesh(leafGeoShared(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), BURST_N);
  burstMesh.userData.noPick = true; burstMesh.frustumCulled = false; burstMesh.visible = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < BURST_N; i++) {
    burstData.push({ on: false, was: false, p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), life: 0, dur: 1, size: 0.3, sway: 0, ph: 0, v0: 0, ground: 0 });
    burstMesh.setMatrixAt(i, zero);
  }
  burstMesh.instanceMatrix.needsUpdate = true;
  G.add(burstMesh);
}

// 点击：整棵树摇一摇，同时从树冠里飘下一阵叶子
function shakeTree(tree) {
  tree.shake = 1.5;
  let n = 0;
  for (let i = 0; i < BURST_N && n < 26; i++) {
    const d = burstData[i];
    if (d.on) continue;
    const ld = tree.leafData[Math.floor(Math.random() * tree.leafData.length)];
    d.on = true;
    d.p.set(tree.x + ld.pos.x, tree.y + ld.pos.y, tree.z + ld.pos.z);
    d.v.set((Math.random() - 0.5) * 1.2, -0.3 - Math.random() * 0.6, (Math.random() - 0.5) * 1.2);
    d.rot.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);
    d.spin.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    d.life = 0; d.dur = 3.6 + Math.random() * 2.2;
    d.size = tree.size0 * (1.2 + Math.random() * 0.9);
    d.sway = 0.25 + Math.random() * 0.45; d.ph = Math.random() * TAU;
    d.v0 = ld.v; d.ground = tree.y + 0.05;
    n++;
  }
}

// 每帧：树的摇晃与飘落的叶
function updateTrees(dt, time) {
  for (const t of DETAIL_TREES) {
    if (t.shake > 0) {
      t.shake = Math.max(0, t.shake - dt);
      const a = (t.shake / 1.5) * (t.shake / 1.5);
      t.group.rotation.z = Math.sin(time * 21) * 0.045 * a;
      t.group.rotation.x = Math.cos(time * 17) * 0.03 * a;
    } else if (t.group.rotation.z !== 0 || t.group.rotation.x !== 0) { t.group.rotation.z = 0; t.group.rotation.x = 0; }
  }
  if (!burstMesh) return;
  let any = false;
  for (let i = 0; i < BURST_N; i++) {
    const d = burstData[i];
    if (!d.on) {
      if (d.was) { d.was = false; burstMesh.setMatrixAt(i, _fm.makeScale(0, 0, 0)); any = true; }
      continue;
    }
    any = true; d.was = true;
    d.life += dt;
    const t = d.life / d.dur;
    if (t >= 1 || d.p.y < d.ground) { d.on = false; continue; }
    d.v.y = Math.max(-1.5, d.v.y - 1.6 * dt);                 // 空气阻力：很快匀速下落
    const drag = Math.max(0, 1 - 0.8 * dt);
    d.v.x *= drag; d.v.z *= drag;
    d.p.x += (d.v.x + Math.sin(d.life * 2.4 + d.ph) * d.sway) * dt;
    d.p.z += (d.v.z + Math.cos(d.life * 2.1 + d.ph) * d.sway) * dt;
    d.p.y += d.v.y * dt;
    d.rot.x += d.spin.x * dt; d.rot.y += d.spin.y * dt; d.rot.z += d.spin.z * dt;
    const sc = d.size * smoothstep(0, 0.06, t) * (1 - smoothstep(0.85, 1, t));
    burstMesh.setMatrixAt(i, _fm.compose(_fp.copy(d.p), _fq.setFromEuler(_fe.copy(d.rot)), _fs.set(sc, sc, sc)));
    let r = 0, g = 0, b = 0;
    for (const sn of SEASONS) { const wt = cur.w[sn]; if (wt < 0.001) continue; const k = LEAF_COL[sn][Math.min(2, Math.floor(d.v0 * 3))]; r += wt * k[0]; g += wt * k[1]; b += wt * k[2]; }
    burstMesh.setColorAt(i, _fc.setRGB(r, g, b));
  }
  burstMesh.visible = any;
  if (any) { burstMesh.instanceMatrix.needsUpdate = true; if (burstMesh.instanceColor) burstMesh.instanceColor.needsUpdate = true; }
}

// ---------- 窗外近处的草：一簇簇草叶，随风轻轻摆动 ----------
const GRASS_U = { uTime: { value: 0 }, uWind: { value: 0.5 } };
const RIVER_U = { uTime: { value: 0 }, uRain: { value: 0 } };

// 一簇草：n 片叶，每片两段、略微外弯，根部宽、叶尖收尖；颜色从根到尖只略有深浅，法线统一朝上
function tuftGeo(n) {
  const r = makeRng(4711), pos = [], col = [], nor = [], idx = [];
  for (let b = 0; b < n; b++) {
    const a = (b / n) * TAU + r() * 0.9, rad = 0.03 + r() * 0.13, lean = 0.12 + r() * 0.34, h = 0.5 + r() * 0.5, w = 0.06 + r() * 0.05;
    const cx = Math.sin(a) * rad, cz = Math.cos(a) * rad, ox = Math.sin(a) * lean, oz = Math.cos(a) * lean;
    const px = Math.cos(a) * w, pz = -Math.sin(a) * w, i0 = pos.length / 3;
    const mx = cx + ox * h * 0.5, my = h * 0.58, mz = cz + oz * h * 0.5;          // 中段
    pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, mx - px * 0.72, my, mz - pz * 0.72, mx + px * 0.72, my, mz + pz * 0.72, cx + ox * h * 1.3, h, cz + oz * h * 1.3);
    col.push(0.78, 0.78, 0.78, 0.78, 0.78, 0.78, 0.95, 0.95, 0.95, 0.95, 0.95, 0.95, 1.12, 1.12, 1.12);
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2, i0 + 2, i0 + 3, i0 + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function buildGrass(G, treeSpots) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
  const r = makeRng(90210), data = [], specs = [];
  const put = (th, dist, size0) => {
    const x = HOUSE.x + Math.sin(th) * dist, z = HOUSE.z - Math.cos(th) * dist, q2 = riverNear(x, z);
    if (q2.d < RIVER_HALF + 2.5) return;                      // 河里不长草
    if (z > -0.5 && x > ROOM.x0 - 0.3 && x < ROOM.x1 + 0.3) return;   // 也不长进屋里
    specs.push({ x, z, y: terrainH(x, z, q2), s: size0 * (0.75 + r() * 0.6), rot: r() * TAU, v: r(), v2: r() });
  };
  // 近岸：从窗根一直铺到河岸，越靠近屋子越密；草越远越大，远处的才看得清。左侧（侧窗那边）只铺到 28 米
  for (let i = 0; i < 9000; i++) {
    const th = (-45 + r() * 93) * DEG;
    const rMax = Math.min(riverAtAz(th).r - RIVER_HALF - 4, th < -12 * DEG ? 28 : 999);
    const dist = 4.6 + Math.pow(r(), 1.35) * (rMax - 4.6);
    put(th, dist, 0.2 + 0.021 * dist);
  }
  // 树下的草：每棵树脚下一圈，越远越稀、越小
  for (const t of (treeSpots || [])) {
    const far = Math.hypot(t.x - HOUSE.x, t.z - HOUSE.z);
    const n = far > 80 ? 15 : 26;
    const size = clamp(0.2 + 0.021 * far, 0.25, 1.7);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.pow(r(), 0.6) * (1.3 + t.h * 0.42);
      const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d, q2 = riverNear(x, z);
      if (q2.d < RIVER_HALF + 1.5) continue;
      specs.push({ x, z, y: terrainH(x, z, q2), s: size * (0.75 + r() * 0.6), rot: r() * TAU, v: r(), v2: r() });
    }
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = GRASS_U.uTime;
    sh.uniforms.uWind = GRASS_U.uWind;
    sh.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + sh.vertexShader.replace('#include <project_vertex>', [
      'vec4 mvPosition = vec4( transformed, 1.0 );',
      '#ifdef USE_INSTANCING',
      '  mvPosition = instanceMatrix * mvPosition;',
      '#endif',
      'vec3 gpos = ( modelMatrix * mvPosition ).xyz;',
      'float gh = clamp( position.y, 0.0, 1.0 );',
      'float gw = sin( uTime * 1.2 + gpos.x * 0.23 + gpos.z * 0.17 ) * 0.62 + sin( uTime * 2.4 + gpos.x * 0.6 - gpos.z * 0.43 ) * 0.24;',
      'mvPosition.x += gw * uWind * gh * gh;',
      'mvPosition.z += gw * uWind * 0.6 * gh * gh;',
      'mvPosition = modelViewMatrix * mvPosition;',
      'gl_Position = projectionMatrix * mvPosition;',
    ].join('\n'));
    // 双面材质会把背面的法线翻到朝下，背对镜头的草叶就会发黑；统一用朝上的法线，整片草地受光一致才柔和
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
  };
  const im = new THREE.InstancedMesh(tuftGeo(7), mat, specs.length);
  specs.forEach((d, i) => {
    e.set(0, d.rot, 0); q.setFromEuler(e);
    im.setMatrixAt(i, m4.compose(p.set(d.x, d.y - 0.03, d.z), q, s.set(d.s, d.s, d.s)));
    im.setColorAt(i, c.setRGB(0.2, 0.35, 0.1));
    data.push(d);
  });
  im.instanceMatrix.needsUpdate = true;
  im.frustumCulled = false;
  im.userData.noPick = true;
  G.add(im);
  OUT.grass = { mesh: im, data };
}

function updateGrass(time) {
  GRASS_U.uTime.value = time;
  GRASS_U.uWind.value = 0.18 + 0.55 * (cur.wind || 0);        // 摆幅约为草高的两成，柔和不夸张
}

// 远处的圆树冠：球面加随机起伏，做成不规则的一团，不再是规整的绿色圆球
function crownGeo() {
  const g = new THREE.IcosahedronGeometry(1, 2), pos = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453;
    v.multiplyScalar(0.76 + 0.42 * (k - Math.floor(k)));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function buildOutdoor() {
  const G = new THREE.Group(); G.name = 'outdoor';
  scene.add(G);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
  const add = (o) => { o.userData.noPick = true; G.add(o); return o; };

  // 地形
  const SEG = 200, SIZE = 460;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2); geo.translate(HOUSE.x, 0, -60);
  const pos = geo.attributes.position, n = pos.count;
  const rad = new Float32Array(n), v1 = new Float32Array(n), v2 = new Float32Array(n), rv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), z = pos.getZ(i), q = riverNear(x, z);
    pos.setY(i, terrainH(x, z, q));
    rv[i] = q.d;
    rad[i] = Math.hypot(x - HOUSE.x, z - HOUSE.z);
    v1[i] = fbm(x * 0.03 + 7, z * 0.03 + 3, 3, 256); v2[i] = fbm(x * 0.11 + 1, z * 0.11 + 9, 2, 256);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  add(mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), false, false));
  OUT.terrain = { geo, rad, v1, v2, rv };

  // 河面：沿河道铺一条带子，近岸低、对岸高（朝屋子倾着），贴图顺流滚动
  const rp = [], ruv = [], ridx = [];
  let acc = 0;
  for (let i = 0; i < RIVER.length; i++) {
    const p = RIVER[i];
    if (i > 0) acc += Math.hypot(p.x - RIVER[i - 1].x, p.z - RIVER[i - 1].z);
    rp.push(p.x + p.nx * RIVER_HALF, p.y - RIVER_HALF * RIVER_TILT, p.z + p.nz * RIVER_HALF, p.x - p.nx * RIVER_HALF, p.y + RIVER_HALF * RIVER_TILT, p.z - p.nz * RIVER_HALF);
    ruv.push(0, acc / 16, 1, acc / 16);
    if (i < RIVER.length - 1) { const k = i * 2; ridx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const rgeo = new THREE.BufferGeometry();
  rgeo.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  rgeo.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2));
  rgeo.setIndex(ridx);
  const rtex = canvasTexture(makeWaterCanvas(), { repeat: true });
  const rmat = new THREE.MeshBasicMaterial({ map: rtex, color: 0x3f7fc0, side: THREE.DoubleSide });
  // 下雨：水面发暗发灰，每个格子里一圈圈扩散的涟漪
  rmat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = RIVER_U.uTime;
    sh.uniforms.uRain = RIVER_U.uRain;
    sh.vertexShader = 'varying vec3 vRiverPos;\nvarying vec2 vRiverUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRiverPos = ( modelMatrix * vec4( position, 1.0 ) ).xyz;\n  vRiverUv = uv;');
    sh.fragmentShader = [
      'uniform float uTime;',
      'uniform float uRain;',
      'varying vec3 vRiverPos;',
      'varying vec2 vRiverUv;',
      'vec2 riverHash( vec2 p ) {',
      '  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );',
      '  p3 += dot( p3, p3.yzx + 33.33 );',
      '  return fract( ( p3.xx + p3.yz ) * p3.zy );',
      '}',
      'float riverNoise( vec2 p ) {',
      '  vec2 i = floor( p ), f = fract( p );',
      '  f = f * f * ( 3.0 - 2.0 * f );',
      '  return mix( mix( riverHash( i ).x, riverHash( i + vec2( 1.0, 0.0 ) ).x, f.x ), mix( riverHash( i + vec2( 0.0, 1.0 ) ).x, riverHash( i + vec2( 1.0, 1.0 ) ).x, f.x ), f.y );',
      '}',
    ].join('\n') + sh.fragmentShader.replace('#include <map_fragment>', [
      '#include <map_fragment>',
      // 顺流的细波：横向密、纵向疏，远处收敛，避免远处起摩尔纹
      'float across = ( vRiverUv.x - 0.5 ) * 26.0;',
      'float along = vRiverUv.y * 16.0;',
      'float camDist = distance( vRiverPos, cameraPosition );',
      'float nearW = 1.0 - smoothstep( 16.0, 80.0, camDist );',
      'float wob = riverNoise( vec2( across * 0.22, along * 0.07 + uTime * 0.05 ) ) - 0.5;',
      'float w1 = sin( across * 1.1 + along * 0.26 + uTime * 0.8 + wob * 3.0 );',
      'float w2 = sin( across * 2.5 - along * 0.14 + uTime * 1.3 + wob * 4.0 );',
      'float wave = w1 * 0.62 + w2 * 0.38;',
      'float crest = smoothstep( 0.55, 0.97, wave ) * nearW;',
      'float trough = smoothstep( 0.62, 1.0, -wave ) * nearW;',
      'diffuseColor.rgb *= 1.0 + 0.14 * wave * nearW;',
      'diffuseColor.rgb += vec3( 0.55, 0.62, 0.66 ) * crest * 0.2;',
      'diffuseColor.rgb -= vec3( 0.04, 0.06, 0.08 ) * trough * 0.4;',
      // 岸边浅滩：越靠岸越浅，带一点沙色，岸边还有一线细浪花
      'float bank = min( vRiverUv.x, 1.0 - vRiverUv.x ) * 26.0;',
      'float shallow = 1.0 - smoothstep( 0.0, 3.4, bank );',
      'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.34, 0.37, 0.29 ), shallow * 0.55 );',
      'float foam = ( 1.0 - smoothstep( 0.0, 0.8, bank ) ) * ( 0.5 + 0.5 * sin( along * 2.4 + uTime * 1.4 ) );',
      'diffuseColor.rgb += vec3( 0.5, 0.52, 0.5 ) * foam * 0.28;',
      'if ( uRain > 0.01 ) {',
      '  vec2 rp = vRiverPos.xz * 0.38;',
      '  vec2 cell = floor( rp ), f = fract( rp );',
      '  float ring = 0.0;',
      '  for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) {',
      '    vec2 o = vec2( float( i ), float( j ) );',
      '    vec2 h = riverHash( cell + o );',
      '    float life = fract( uTime * ( 0.5 + 0.55 * h.x ) + h.y );',
      '    vec2 d = f - o - ( 0.2 + 0.6 * h );',
      '    float rad = life * 1.2;',
      '    ring += ( 1.0 - smoothstep( 0.0, 0.2, abs( length( d ) - rad ) ) ) * ( 1.0 - life ) * ( 1.0 - life );',
      '  }',
      '  diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.7 + vec3( 0.035, 0.05, 0.065 ), uRain * 0.65 );',
      '  diffuseColor.rgb += vec3( 0.72, 0.8, 0.9 ) * ring * uRain * 0.7;',
      '}',
    ].join('\n'));
  };
  add(new THREE.Mesh(rgeo, rmat));
  OUT.river = { mat: rmat, tex: rtex };

  // 山坡上的小镇：墙、屋顶、亮灯的窗
  const N = 130, r2 = makeRng(4242), WP = 5;
  const body = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), N));
  const roof = add(new THREE.InstancedMesh(roofGeo(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), N));
  const wins = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), N * WP));
  const winData = [], roofBase = [];
  for (let i = 0; i < N; i++) {
    const th = rr(-85, 95) * DEG;
    let dist = 110 + Math.pow(r2(), 0.8) * 90, x, z;
    for (let k = 0; k < 4; k++) {                       // 落在河里的房子往外挪
      x = HOUSE.x + Math.sin(th) * dist; z = HOUSE.z - Math.cos(th) * dist;
      if (riverNear(x, z).d > RIVER_W * 0.5 + 8) break;
      dist += 16;
    }
    const y = terrainH(x, z) - 0.6;
    const w = 3.2 + r2() * 2.4, h = 2.2 + r2() * 1.5, d = 3.2 + r2() * 2;
    e.set(0, -th + (r2() - 0.5) * 0.7, 0); q.setFromEuler(e);                 // 正面朝向屋子
    body.setMatrixAt(i, m4.compose(p.set(x, y + h / 2, z), q, s.set(w, h, d)));
    roof.setMatrixAt(i, m4.compose(p.set(x, y + h, z), q, s.set(w * 1.12, 1.6 + r2() * 1.6, d * 1.12)));
    const tone = 0.5 + r2() * 0.5;
    body.setColorAt(i, c.setRGB(0.36 * tone + 0.1, 0.31 * tone + 0.08, 0.27 * tone + 0.07));
    roofBase.push(new THREE.Color(0.16 + r2() * 0.06, 0.1, 0.08)); roof.setColorAt(i, roofBase[i]);
    for (let k = 0; k < WP; k++) {
      const side = k < 3 ? 0 : (k === 3 ? 1 : -1), u = (k % 3 - 1) * 0.3 + (r2() - 0.5) * 0.08, vv = r2() < 0.5 ? 0.36 : 0.68;
      const lp = new THREE.Vector3(), lq = q.clone();
      if (side === 0) lp.set(u * w, (vv - 0.5) * h, d / 2 + 0.04);
      else { lp.set(side * (w / 2 + 0.04), (vv - 0.5) * h, u * d); lq.multiply(qy.setFromAxisAngle(Y, side * Math.PI / 2)); }
      lp.applyQuaternion(q).add(p.set(x, y + h / 2, z));
      wins.setMatrixAt(i * WP + k, m4.compose(lp, lq, s.set(0.36 + r2() * 0.2, 0.5 + r2() * 0.2, 1)));
      winData.push({ lit: r2() < 0.34, hue: r2() });
    }
  }
  OUT.town = { body, roof, wins, winData, roofBase };

  // 远处的树：树干 + 三团树冠
  const trunkParts = [], t0 = new THREE.CylinderGeometry(0.022, 0.04, 0.6, 6);
  t0.translate(0, 0.3, 0); trunkParts.push(t0);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.CylinderGeometry(0.006, 0.014, 0.3, 4);
    b.translate(0, 0.15, 0); b.rotateZ(0.7 + (i % 2) * 0.25); b.rotateY(i * 1.7 + 0.4); b.translate(0, 0.45 + i * 0.07, 0);
    trunkParts.push(b);
  }
  // 远处的树：随机撒在山坡上，再特意在正对窗户的方向上补几棵 —— 近岸三棵、对岸四棵，高低错落地夹在河与小镇之间
  const specs = [];
  while (specs.length < 120) {
    let th = rr(-110, 115) * DEG;
    const dist = 24 + Math.pow(rng(), 0.7) * 130;
    // 窗口正前方不撒随机的树，交给下面那几棵
    if (th > -8 * DEG && th < 34 * DEG && dist < 120) th = (th < 13 * DEG ? -8 - rng() * 40 : 34 + rng() * 40) * DEG;
    if (riverNear(HOUSE.x + Math.sin(th) * dist, HOUSE.z - Math.cos(th) * dist).d < RIVER_HALF + 5) continue;   // 河里不长树
    specs.push({ th, dist, h: th > -8 * DEG && th < 34 * DEG ? 4 + rng() * 3.5 : 6 + rng() * 6 });
  }

  const TN = specs.length;
  const trunks = add(new THREE.InstancedMesh(mergeGeos(trunkParts), new THREE.MeshStandardMaterial({ color: 0x5c4432, roughness: 1 }), TN));
  const blobs = add(new THREE.InstancedMesh(crownGeo(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), TN * 7));
  const blobData = [];
  specs.forEach((sp, i) => {
    const x = HOUSE.x + Math.sin(sp.th) * sp.dist, z = HOUSE.z - Math.cos(sp.th) * sp.dist, y = terrainH(x, z), h = sp.h;
    trunks.setMatrixAt(i, m4.compose(p.set(x, y - 0.3, z), q.setFromEuler(e.set(0, rng() * TAU, 0)), s.set(h, h, h)));
    // 一棵树散开七八个小团，轮廓不再是规整的绿色圆球
    for (let k = 0; k < 7; k++) {
      const a = rng() * TAU, rr3 = 0.45 + rng() * 0.75;
      blobData.push({ x: x + Math.cos(a) * h * 0.26 * rr3, y: y + h * (0.5 + rng() * 0.48), z: z + Math.sin(a) * h * 0.26 * rr3, rad: h * (0.13 + rng() * 0.12), sy: 0.72 + rng() * 0.5, v: rng() });
    }
  });
  OUT.trees = { trunks, blobs, blobData };
  // 草最后铺：近岸铺满，再给每棵圆树脚下补一圈
  buildGrass(G, specs.map((sp) => ({ x: HOUSE.x + Math.sin(sp.th) * sp.dist, z: HOUSE.z - Math.cos(sp.th) * sp.dist, h: sp.h })));

  // 正对窗户的几棵细节树：近岸三棵（中间那棵正对窗心，原先在右前方的那棵挪到这里）、对岸四棵，高低错落地夹在河与小镇之间
  for (const v of [[14.5, -16, 5.2], [7.5, -19, 6.2], [25, -8, 4.8]]) {
    const th = v[0] * DEG, dist = riverAtAz(th).r - RIVER_HALF + v[1];
    const t = buildDetailTree(G, HOUSE.x + Math.sin(th) * dist, HOUSE.z - Math.cos(th) * dist, v[2], 100 + Math.round(v[0] * 7), dist + 5.7);
    interactive(t.group, '树', '点击摇一摇，飘落叶', () => shakeTree(t), { highlight: false });
  }
  for (const v of [[3.5, 8, 8], [10.5, 6, 7.5], [20, 10, 8], [27.5, 7, 7]]) {
    const th = v[0] * DEG, dist = riverAtAz(th).r + RIVER_HALF + v[1];
    const t = buildDetailTree(G, HOUSE.x + Math.sin(th) * dist, HOUSE.z - Math.cos(th) * dist, v[2], 200 + Math.round(v[0] * 5), dist + 5.7);
    interactive(t.group, '树', '点击摇一摇，飘落叶', () => shakeTree(t), { highlight: false });
  }
  buildBurst(G);

  // 秋天飘落的叶、春天飘落的花瓣
  const NF = 70, fallers = add(new THREE.InstancedMesh(leafGeoShared(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), NF));
  const fallData = [];
  for (let i = 0; i < NF; i++) fallData.push({ x: 2.5 + rng() * 6, z: -5.5 + rng() * 4.5, ph: rng(), sp: 0.07 + rng() * 0.06, sway: rng() * TAU, rot: rng() * TAU, v: rng(), size: 0.1 + rng() * 0.08 });
  fallers.visible = false;
  OUT.fallers = { mesh: fallers, data: fallData };

  // 窗台外侧的积雪
  const snowSill = add(mesh(new THREE.BoxGeometry(WIN.x1 - WIN.x0 + 0.2, 0.07, 0.2), new THREE.MeshStandardMaterial({ color: 0xe8eef6, roughness: 0.9 }), false, false));
  snowSill.position.set((WIN.x0 + WIN.x1) / 2, WIN.y0 + 0.035, -ROOM.t - 0.02); snowSill.visible = false;
  OUT.snowSill = snowSill;
}

// 季节 / 积雪 / 夜色变化时，刷新户外的颜色
function updateOutdoor(w, snow, night) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  // 地形：草地 → 远山岩色 → 积雪
  const t = OUT.terrain, col = t.geo.attributes.color.array;
  for (let i = 0, j = 0; i < t.rad.length; i++, j += 3) {
    let r = 0, g = 0, b = 0;
    for (const sn of SEASONS) {
      const wt = w[sn];
      if (wt < 0.001) continue;
      const a = GRASS[sn][0], b2 = GRASS[sn][1], k = smoothstep(0.42, 0.62, t.v1[i]);
      r += wt * lerp(a[0], b2[0], k); g += wt * lerp(a[1], b2[1], k); b += wt * lerp(a[2], b2[2], k);
    }
    const shade = 0.7 + 0.6 * t.v2[i], far = smoothstep(125, 200, t.rad[i]);
    r = lerp(r * shade, 0.2 * shade, far); g = lerp(g * shade, 0.19 * shade, far); b = lerp(b * shade, 0.18 * shade, far);
    const bank = (1 - smoothstep(RIVER_W * 0.5 - 1, RIVER_W * 0.5 + 9, t.rv[i])) * 0.92;     // 河岸露出沙色
    r = lerp(r, 0.52 * shade, bank); g = lerp(g, 0.44 * shade, bank); b = lerp(b, 0.3 * shade, bank);
    const sn2 = clamp(snow * 1.7 - t.v1[i] * 0.7);
    col[j] = lerp(r, SNOW_WHITE.r, sn2); col[j + 1] = lerp(g, SNOW_WHITE.g, sn2); col[j + 2] = lerp(b, SNOW_WHITE.b, sn2);
  }
  t.geo.attributes.color.needsUpdate = true;

  // 草：颜色随季节变，冬天盖上一层雪
  const gr = OUT.grass;
  if (gr) {
    for (let i = 0; i < gr.data.length; i++) {
      const d = gr.data[i];
      let gr2 = 0, gg2 = 0, gb2 = 0;
      for (const sn of SEASONS) { const wt = w[sn]; if (wt < 0.001) continue; const k = GRASS[sn][d.v < 0.5 ? 0 : 1]; gr2 += wt * k[0]; gg2 += wt * k[1]; gb2 += wt * k[2]; }
      const sn2 = clamp(snow * 1.6 - d.v * 0.6);
      gr.mesh.setColorAt(i, c.setRGB(lerp(gr2, SNOW_WHITE.r, sn2), lerp(gg2, SNOW_WHITE.g, sn2), lerp(gb2, SNOW_WHITE.b, sn2)).multiplyScalar(0.8 + 0.5 * d.v2));
    }
    gr.mesh.instanceColor.needsUpdate = true;
  }

  // 河水：白天映着天色，入夜只剩一点月光，冬天泛着冰蓝
  let wr = 0, wg = 0, wb = 0;
  for (const sn of SEASONS) { const wt = w[sn]; if (wt < 0.001) continue; const k = RIVER_COL[sn]; wr += wt * k[0]; wg += wt * k[1]; wb += wt * k[2]; }
  const dk = lerp(0.36, 1, 1 - night);
  OUT.river.mat.color.setRGB(wr * dk, wg * dk, wb * dk);

  // 屋顶积雪
  const town = OUT.town;
  for (let i = 0; i < town.roofBase.length; i++) town.roof.setColorAt(i, c.copy(town.roofBase[i]).lerp(SNOW_WHITE, snow * 0.92));
  town.roof.instanceColor.needsUpdate = true;

  // 远处的树：冬天树冠缩成枝头残雪
  const tr = OUT.trees, bare = 1 - 0.97 * w.winter;
  for (let i = 0; i < tr.blobData.length; i++) {
    const d = tr.blobData[i];
    let r = 0, g = 0, b = 0;
    for (const sn of SEASONS) {
      const wt = w[sn];
      if (wt < 0.001) continue;
      const k = FOLIAGE[sn][d.v < 0.2 ? 2 : (d.v < 0.6 ? 0 : 1)];
      r += wt * k[0]; g += wt * k[1]; b += wt * k[2];
    }
    const shade = 0.7 + 0.5 * d.v;
    tr.blobs.setMatrixAt(i, m4.compose(p.set(d.x, d.y, d.z), q.identity(), s.set(d.rad * bare, d.rad * d.sy * bare, d.rad * bare)));
    tr.blobs.setColorAt(i, c.setRGB(r * shade, g * shade, b * shade));
  }
  tr.blobs.instanceMatrix.needsUpdate = true; tr.blobs.instanceColor.needsUpdate = true;

  // 窗外的细节树：叶色随季节变化，冬天叶子缩成枝头残叶
  for (const t of DETAIL_TREES) {
    for (let i = 0; i < t.leafData.length; i++) {
      const d = t.leafData[i];
      let r = 0, g = 0, b = 0;
      for (const sn of SEASONS) {
        const wt = w[sn];
        if (wt < 0.001) continue;
        const k = LEAF_COL[sn][Math.min(2, Math.floor(d.v * 3))];
        r += wt * k[0]; g += wt * k[1]; b += wt * k[2];
      }
      t.leaves.setMatrixAt(i, leafMatrix(d.pos, d.dir, d.up, d.size * (1 - 0.62 * w.winter) * (0.8 + 0.4 * d.v)));
      t.leaves.setColorAt(i, c.setRGB(r, g, b));
    }
    t.leaves.instanceMatrix.needsUpdate = true; t.leaves.instanceColor.needsUpdate = true;
  }

  // 小镇的灯火：入夜后亮起
  for (let i = 0; i < town.winData.length; i++) {
    const d = town.winData[i];
    if (d.lit) c.setRGB(1.0, lerp(0.72, 0.5, d.hue), lerp(0.36, 0.2, d.hue)).multiplyScalar(0.1 + 1.7 * night * (0.5 + 0.5 * d.hue));
    else c.setRGB(0.03, 0.045, 0.07).multiplyScalar(0.25 + 2.2 * (1 - night));
    town.wins.setColorAt(i, c);
  }
  town.wins.instanceColor.needsUpdate = true;

  OUT.snowSill.visible = snow > 0.02;
  OUT.snowSill.scale.y = Math.max(0.02, snow);
}

// 河面贴图顺流缓缓滚动
function updateRiver(time) {
  if (!OUT.river) return;
  OUT.river.tex.offset.y = -time * 0.035;
  RIVER_U.uTime.value = time;
  RIVER_U.uRain.value = cur.rain || 0;
}

// 落叶 / 花瓣：秋天橙色，春天粉色
const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fp = new THREE.Vector3(), _fs = new THREE.Vector3(), _fe = new THREE.Euler(), _fc = new THREE.Color();
function updateFallers(dt, time, w) {
  const f = OUT.fallers, amount = Math.max(w.autumn, w.spring * 0.7);
  f.mesh.visible = amount > 0.02;
  if (!f.mesh.visible) return;
  const autumn = w.autumn >= w.spring * 0.7;
  for (let i = 0; i < f.data.length; i++) {
    const d = f.data[i], t = (time * d.sp + d.ph) % 1;
    _fe.set(d.rot + t * 9, d.sway + t * 6, Math.sin(t * 12 + d.rot) * 1.2);
    const sc = d.size * amount * smoothstep(0, 0.08, t) * (1 - smoothstep(0.92, 1, t));
    f.mesh.setMatrixAt(i, _fm.compose(_fp.set(d.x + Math.sin(t * 9 + d.sway) * 0.35 + t * 0.8, lerp(5.2, -0.6, t), d.z + Math.cos(t * 7 + d.sway) * 0.25), _fq.setFromEuler(_fe), _fs.set(sc, sc, sc)));
    const shade = 0.6 + 0.6 * d.v;
    if (autumn) _fc.setRGB(0.8 * shade, 0.36 * shade, 0.08 * shade); else _fc.setRGB(1.0 * shade, 0.72 * shade, 0.8 * shade);
    f.mesh.setColorAt(i, _fc);
  }
  f.mesh.instanceMatrix.needsUpdate = true; f.mesh.instanceColor.needsUpdate = true;
}
