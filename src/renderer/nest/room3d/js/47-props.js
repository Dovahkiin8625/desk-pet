// ---------- 细节与新道具：窗帘、光柱与浮尘、唱片机、餐桌小物、杂物 ----------

// 音符贴图：符头 + 符干 + 符尾
function makeNoteCanvas() {
  const c = makeCanvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(24, 46, 11, 8, -0.35, 0, TAU); g.fill();
  g.fillRect(32, 10, 4, 38);
  g.beginPath(); g.moveTo(36, 10); g.bezierCurveTo(46, 14, 54, 20, 52, 32); g.bezierCurveTo(50, 24, 44, 20, 36, 20); g.closePath(); g.fill();
  return c;
}

// 光柱贴图：沿长度方向由亮到透明，两侧柔边
function makeShaftCanvas() {
  const W = 64, H = 128, c = makeCanvas(W, H), g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), v = y / (H - 1);
    const a = Math.pow(Math.sin(Math.PI * u), 1.5) * Math.pow(1 - v, 1.6) * smoothstep(0, 0.06, v);
    const i = (y * W + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// 窗帘：一片带竖褶的布，外侧固定在 x = 0，向窗内展开，中段被束带收窄
function curtainGeo(w, h, folds, cinch, dir) {
  const nx = 28, ny = 12, pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) {
    const v = j / ny, k = 1 - cinch * Math.exp(-Math.pow((v - 0.62) / 0.16, 2));
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      pos.push(dir * u * w * k, -v * h, Math.sin(u * folds * TAU) * 0.035 * (0.5 + 0.5 * v) * k);
      uv.push(u * 3, v * 7);
      if (i < nx && j < ny) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildCurtains(G) {
  const g = new THREE.Group(); g.name = 'curtains';
  const rod = mesh(new THREE.CylinderGeometry(0.014, 0.014, 3.56, 10), MAT.woodDark.clone());
  rod.rotation.z = Math.PI / 2; rod.position.set(1.48, 2.37, 0.13); rod.userData.noPick = true; g.add(rod);
  for (const sx of [-0.3, 3.26]) {
    const f = mesh(new THREE.SphereGeometry(0.03, 12, 8), MAT.woodDark.clone(), false, false);
    f.position.set(sx, 2.37, 0.13); f.userData.noPick = true; g.add(f);
  }
  const mat = MAT.fabric.clone(); mat.color.set(0xe4d6ba); mat.side = THREE.DoubleSide;
  const panels = [];
  const mk = (x, dir) => {
    const m = mesh(curtainGeo(0.44, 2.22, 5, 0.55, dir), mat, false, true);
    m.position.set(x, 2.36, 0.1); m.userData.noPick = true; g.add(m); panels.push(m);
    const tie = mesh(new THREE.TorusGeometry(0.07, 0.011, 8, 16, Math.PI), MAT.woodDark.clone(), false, false);
    tie.position.set(x + dir * 0.11, 2.36 - 2.22 * 0.62, 0.1); tie.rotation.set(Math.PI / 2, 0, dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    tie.userData.noPick = true; g.add(tie);
  };
  mk(WIN.x0 - 0.07, 1); mk(WIN.x1 + 0.07, -1);
  ITEMS.curtains = panels;
  G.add(g);
}

// 窗口照进来的光柱与空气里的浮尘（只在有日光时出现）
const SHAFT_N = 5;
let shaftGroup = null, shaftGeo = null, shaftMat = null, dust = null, dustData = [];
const _shDir = new THREE.Vector3();

function buildLightShafts() {
  shaftGroup = new THREE.Group(); shaftGroup.name = 'shafts';
  const pos = new Float32Array(SHAFT_N * 12), uv = new Float32Array(SHAFT_N * 8), idx = [];
  for (let i = 0; i < SHAFT_N; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a, a + 2, a + 3); uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); }
  shaftGeo = new THREE.BufferGeometry();
  shaftGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  shaftGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  shaftGeo.setIndex(idx);
  TEX.shaft = canvasTexture(makeShaftCanvas()); TEX.shaft.flipY = false;
  shaftMat = new THREE.MeshBasicMaterial({ map: TEX.shaft, color: 0xfff2d6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const m = new THREE.Mesh(shaftGeo, shaftMat); m.frustumCulled = false; m.userData.noPick = true; m.renderOrder = 5;
  shaftGroup.add(m);
  // 浮尘只落在光柱里：每粒记下它在窗口上的位置与沿光柱的进度
  const N = 110, dp = new Float32Array(N * 3), dc = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) dustData.push({ u: rng(), v: rng(), t: rng(), sp: 0.012 + rng() * 0.022, ph: rng() * TAU, a: rng() * TAU, b: 0.45 + rng() * 0.55 });
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  dg.setAttribute('color', new THREE.BufferAttribute(dc, 3));
  dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: TEX.glow, color: 0xfff0cc, size: 0.028, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false }));
  dust.frustumCulled = false; dust.userData.noPick = true;
  shaftGroup.add(dust);
  scene.add(shaftGroup);
}

function updateShafts(dt, time) {
  const ss = sunState(cur.hour, cur.w);
  const k = smoothstep(2, 14, ss.el) * (1 - 0.92 * cur.overcast) * (1 - cur.fog * 0.6);
  shaftGroup.visible = k > 0.01;
  if (!shaftGroup.visible) return;
  shaftMat.opacity = 0.2 * k;
  dust.material.opacity = 0.6 * k;
  const dir = _shDir.copy(ss.dir).multiplyScalar(-1);            // 光线行进的方向
  const L = Math.min(6.5, 2.3 / Math.max(0.2, Math.sin(ss.el * DEG)));
  const pos = shaftGeo.attributes.position.array, w = (WIN.x1 - WIN.x0) / SHAFT_N, y = WIN.y1 - 0.12, z = -0.04;
  for (let i = 0; i < SHAFT_N; i++) {
    const x0 = WIN.x0 + i * w + w * 0.1, x1 = WIN.x0 + (i + 1) * w - w * 0.1, o = i * 12;
    pos[o] = x0; pos[o + 1] = y; pos[o + 2] = z;
    pos[o + 3] = x1; pos[o + 4] = y; pos[o + 5] = z;
    pos[o + 6] = x1 + dir.x * L; pos[o + 7] = y + dir.y * L; pos[o + 8] = z + dir.z * L;
    pos[o + 9] = x0 + dir.x * L; pos[o + 10] = y + dir.y * L; pos[o + 11] = z + dir.z * L;
  }
  shaftGeo.attributes.position.needsUpdate = true;
  const dp = dust.geometry.attributes.position.array, dc = dust.geometry.attributes.color.array, wx = WIN.x1 - WIN.x0;
  for (let i = 0; i < dustData.length; i++) {
    const d = dustData[i], t = (d.t + time * d.sp) % 1, tt = time * 0.25 + d.ph;
    dp[i * 3] = WIN.x0 + d.u * wx + dir.x * L * t + Math.sin(tt) * 0.05;
    dp[i * 3 + 1] = y - d.v * 0.42 + dir.y * L * t + Math.sin(tt * 0.7 + d.a) * 0.04;
    dp[i * 3 + 2] = z + (d.v - 0.5) * 0.16 + dir.z * L * t + Math.cos(tt * 0.9) * 0.05;
    const c = Math.sin(Math.PI * t) * d.b;
    dc[i * 3] = c; dc[i * 3 + 1] = c; dc[i * 3 + 2] = c;
  }
  dust.geometry.attributes.position.needsUpdate = true;
  dust.geometry.attributes.color.needsUpdate = true;
}

// 矮书架顶上的老式唱片机：点击播放 / 停止，播放时唱片转动、喇叭口飘出音符
function buildGramophone(G) {
  const g = new THREE.Group(); g.position.set(2.93, 1.25, 1.74); g.rotation.y = 0.35;
  const wood = MAT.woodMid.clone(); wood.color.set(0x7a4a30);
  const top = MAT.woodDark.clone(); top.color.set(0x4a3122);
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.55, fog: false });
  const black = new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.35, fog: false });
  g.add(mesh(boxGeo(0.3, 0.085, 0.3, 0, 0.0425, 0, 1, 'x'), wood));
  g.add(mesh(boxGeo(0.32, 0.012, 0.32, 0, 0.091, 0, 1, 'x'), top));
  const platter = mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.01, 36), new THREE.MeshStandardMaterial({ color: 0x5c2b22, roughness: 0.95, fog: false }));
  platter.position.y = 0.102; g.add(platter);
  const rec = new THREE.Group(); rec.position.y = 0.109;
  rec.add(mesh(new THREE.CylinderGeometry(0.116, 0.116, 0.004, 40), black, false, false));
  rec.add(mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.0046, 24), new THREE.MeshStandardMaterial({ color: 0xc8553a, roughness: 0.7, fog: false }), false, false));
  rec.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 8), brass, false, false));
  g.add(rec);
  const arm = new THREE.Group(); arm.position.set(0.105, 0.125, -0.115);
  const rod = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.2, 6), brass, false, false);
  rod.rotation.x = Math.PI / 2; rod.position.z = 0.1; arm.add(rod);
  const head = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 10), brass, false, false);
  head.position.set(0, -0.006, 0.2); arm.add(head);
  arm.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10), brass, false, false));
  g.add(arm);
  // 喇叭：细喉到宽口，斜着朝向屋里
  const prof = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(0.013 + 0.145 * Math.pow(t, 2.3), t * 0.3)); }
  const tilt = new THREE.Group(); tilt.rotation.z = 0.95;
  tilt.add(mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.55, side: THREE.DoubleSide, fog: false })));
  const lip = mesh(new THREE.TorusGeometry(0.158, 0.006, 8, 28), brass, false, false);
  lip.rotation.x = Math.PI / 2; lip.position.y = 0.3; tilt.add(lip);
  const horn = new THREE.Group(); horn.position.set(0.09, 0.1, -0.1); horn.add(tilt); g.add(horn);
  // 手摇曲柄
  const crank = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6), brass, false, false);
  crank.rotation.x = Math.PI / 2; crank.position.set(0.1, 0.045, 0.17); g.add(crank);
  const knob = mesh(new THREE.SphereGeometry(0.012, 10, 8), wood, false, false);
  knob.position.set(0.1, 0.075, 0.195); g.add(knob);
  TEX.note = canvasTexture(makeNoteCanvas());
  const notes = [];
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.note, color: 0xffe2a8, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    sp.userData.ph = i / 5; sp.userData.sw = 0.8 + rng() * 0.5;
    g.add(sp); notes.push(sp);
  }
  ITEMS.gram = { on: true, k: 1, rec, arm, notes, bell: new THREE.Vector3(-0.154, 0.275, -0.1) };
  interactive(g, '唱片机', '点击打开音乐播放器', () => {
    ITEMS.gram.on = true;
    postToParent({ type: 'open-plugin', id: 'music-player' });
  });
  G.add(g);
}

// 餐桌上的可互动小物：茶壶与茶杯、饼干盘、手账
function buildTableItems(G) {
  const ceramic = MAT.ceramic.clone();
  // 茶壶
  const pot = new THREE.Group(); pot.position.set(-1.45, 0.75, 1.74);
  pot.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.05, 0], [0.075, 0.03], [0.08, 0.06], [0.065, 0.09], [0.042, 0.1], [0.042, 0.106]]), 28), ceramic));
  pot.add(mesh(new THREE.LatheGeometry(V2([[0, 0.106], [0.044, 0.106], [0.042, 0.116], [0.016, 0.126], [0.012, 0.136], [0, 0.139]]), 20), ceramic));
  const spoutCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.07, 0.045, 0), new THREE.Vector3(0.105, 0.07, 0), new THREE.Vector3(0.128, 0.112, 0)]);
  pot.add(mesh(new THREE.TubeGeometry(spoutCurve, 10, 0.011, 8), ceramic));
  const handle = mesh(new THREE.TorusGeometry(0.036, 0.007, 8, 20, Math.PI * 1.2), ceramic);
  handle.position.set(-0.072, 0.055, 0); handle.rotation.z = Math.PI * 0.4; pot.add(handle);
  G.add(pot);
  // 茶杯：倒茶后冒热气
  const cup = new THREE.Group(); cup.position.set(-1.3, 0.75, 1.9);
  cup.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.02, 0], [0.032, 0.02], [0.036, 0.045], [0.033, 0.045], [0.029, 0.022], [0, 0.01]]), 20), ceramic));
  const tea = mesh(new THREE.CircleGeometry(0.031, 20), MAT.tea, false, false);
  tea.rotation.x = -Math.PI / 2; tea.position.y = 0.038; cup.add(tea);
  const steam = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    sp.userData.ph = rng(); sp.userData.sw = 0.6 + rng() * 0.8;
    cup.add(sp); steam.push(sp);
  }
  G.add(cup);
  ITEMS.potSteam = { sprites: steam, amount: 0, t: 0 };
  let busy = false;
  interactive(pot, '茶壶', '点击倒茶', () => {
    if (busy) return;
    busy = true;
    const y0 = pot.position.y;
    tween(pot.position, { y: y0 + 0.07 }, 0.3, { ease: Ease.out, onDone: () => tween(pot.position, { y: y0 }, 0.45, { delay: 0.3, onDone: () => { busy = false; } }) });
    tween(pot.rotation, { z: -0.55 }, 0.3, { ease: Ease.out, onDone: () => tween(pot.rotation, { z: 0 }, 0.45, { delay: 0.3 }) });
    ITEMS.potSteam.t = 3.2;
  });

  // 饼干盘：点一下拿一块，吃完过一会儿又长出来
  const plate = new THREE.Group(); plate.position.set(-1.38, 0.75, 2.2);
  plate.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.06, 0], [0.095, 0.012], [0.1, 0.017], [0.092, 0.017], [0.06, 0.007], [0, 0.007]]), 28), ceramic));
  const cmat = new THREE.MeshStandardMaterial({ color: 0xc98d4f, roughness: 0.9, fog: false }), cookies = [];
  for (const p of [[0, 0.012, 0.04, 0], [0.045, 0.014, 0.01, 0.3], [-0.04, 0.014, 0.02, -0.4], [0.01, 0.014, -0.04, 0.2], [-0.02, 0.026, -0.005, 0.5]]) {
    const c = mesh(new THREE.CylinderGeometry(0.027, 0.029, 0.011, 14), cmat);
    c.position.set(p[0], p[1], p[2]); c.rotation.z = p[3] * 0.3; plate.add(c); cookies.push(c);
  }
  G.add(plate);
  let ci = 0;
  interactive(plate, '饼干', '点击拿一块', () => {
    const c = cookies[ci++ % cookies.length];
    if (c.userData.gone) return;
    c.userData.gone = true;
    const y0 = c.position.y;
    tween(c.position, { y: y0 + 0.13 }, 0.22, { ease: Ease.out, onDone: () => {
      tween(c.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.25, { ease: Ease.inOut, onDone: () => {
        tween(c.position, { y: y0 }, 0.01, { delay: 2.5, onDone: () => tween(c.scale, { x: 1, y: 1, z: 1 }, 0.35, { ease: Ease.outBack, onDone: () => { c.userData.gone = false; } }) });
      } });
    } });
  });

  // 手账：斜靠在阅读架上（平放的话从屋里几乎看不见），点击翻开 / 合上
  const bk = new THREE.Group(); bk.position.set(-1.29, 0.75, 1.47); bk.rotation.y = 0.1;
  const slope = new THREE.Group(); slope.rotation.x = 0.75; slope.position.set(0, 0.088, 0); bk.add(slope);
  const wmat = MAT.woodLight.clone();
  slope.add(mesh(new THREE.BoxGeometry(0.19, 0.012, 0.24), wmat));
  const cover = new THREE.MeshStandardMaterial({ color: 0x7a3b2e, roughness: 0.8, fog: false });
  const paper = new THREE.MeshStandardMaterial({ map: TEX.pages, color: 0xe6dcc4, roughness: 0.95, fog: false });
  const pages = mesh(new THREE.BoxGeometry(0.15, 0.016, 0.21), paper); pages.position.set(0, 0.02, 0); slope.add(pages);
  const back = mesh(new THREE.BoxGeometry(0.16, 0.004, 0.22), cover); back.position.set(0, 0.008, 0); slope.add(back);
  const hinge = new THREE.Group(); hinge.position.set(-0.08, 0.03, 0);
  const front = mesh(new THREE.BoxGeometry(0.16, 0.004, 0.22), cover); front.position.set(0.08, 0.002, 0); hinge.add(front);
  const inner = mesh(new THREE.BoxGeometry(0.15, 0.002, 0.21), paper, false, false); inner.position.set(0.08, -0.0012, 0); hinge.add(inner);
  const label = mesh(new THREE.BoxGeometry(0.07, 0.0012, 0.032), new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.9, fog: false }), false, false);
  label.position.set(0.08, 0.0046, -0.045); hinge.add(label);
  slope.add(hinge);
  const prop = mesh(new THREE.BoxGeometry(0.15, 0.012, 0.19), wmat); prop.position.set(0, 0.085, -0.128); prop.rotation.x = -1.1; bk.add(prop);
  G.add(bk);
  let open = false;
  interactive(bk, '手账', '点击翻开待办', () => {
    open = !open; tween(hinge.rotation, { z: open ? 1.85 : 0 }, 0.5);
    postToParent({ type: 'open-plugin', id: 'todos' });
  });
}

// 杂物：藤篮与毛毯、拖鞋、茶几上的书和多肉、矮书架顶上的小瓶子、吊盆
function buildClutter(G) {
  // 藤篮
  const bk = new THREE.Group(); bk.position.set(2.5, 0, 1.95);
  bk.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.15, 0], [0.19, 0.08], [0.2, 0.2], [0.21, 0.22], [0.19, 0.22], [0.18, 0.08], [0.14, 0.02], [0, 0.02]]), 24), new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.9, fog: false })));
  const b1 = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0xc96f4a, roughness: 1, fog: false }));
  b1.position.set(-0.05, 0.2, 0.02); b1.rotation.z = 0.5; bk.add(b1);
  const b2 = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 14), new THREE.MeshStandardMaterial({ color: 0xe6d9b8, roughness: 1, fog: false }));
  b2.position.set(0.06, 0.19, -0.03); b2.rotation.set(0, 0.6, -0.4); bk.add(b2);
  G.add(bk);

  // 拖鞋
  const smat = new THREE.MeshStandardMaterial({ color: 0x9c5a44, roughness: 1, fog: false });
  for (const p of [[0.28, 2.78, 0.2], [0.42, 2.84, 0.35]]) {
    const s = new THREE.Group(); s.position.set(p[0], 0, p[1]); s.rotation.y = p[2];
    const sole = mesh(new THREE.RoundedBoxGeometry(0.09, 0.022, 0.24, 3, 0.011), smat); sole.position.y = 0.011; s.add(sole);
    const vamp = mesh(new THREE.SphereGeometry(0.046, 14, 10, 0, TAU, 0, Math.PI / 2), smat);
    vamp.scale.set(1, 0.75, 1.9); vamp.position.set(0, 0.02, 0.045); s.add(vamp);
    G.add(s);
  }

  // 茶几上的一摞书和一盆多肉
  const tb = new THREE.Group(); tb.position.set(1.98, 0.42, 1.42);
  let y = 0;
  [[0.26, 0.035, 0.19, 0x2f4a3a], [0.24, 0.03, 0.17, 0x8a5a2e], [0.2, 0.028, 0.15, 0x6b2f24]].forEach((d, i) => {
    const b = mesh(new THREE.BoxGeometry(d[0], d[1], d[2]), new THREE.MeshStandardMaterial({ color: d[3], roughness: 0.85, fog: false }));
    b.position.y = y + d[1] / 2; b.rotation.y = (i - 1) * 0.25; tb.add(b); y += d[1];
  });
  const pot = mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.05, 16), MAT.terracotta.clone()); pot.position.y = y + 0.025; tb.add(pot);
  const leaves = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU, r = 0.012 + (i % 3) * 0.01;
    leaves.push({ pos: new THREE.Vector3(Math.cos(a) * r, y + 0.055, Math.sin(a) * r), dir: new THREE.Vector3(Math.cos(a) * 0.7, 0.75, Math.sin(a) * 0.7).normalize(), up: new THREE.Vector3(0, 1, 0), size: 0.035 + (i % 3) * 0.008, hue: 1.1 });
  }
  tb.add(makeLeaves(leaves, MAT.leaf.clone()));
  G.add(tb);

  // 矮书架顶上的小瓶子
  for (const p of [[2.98, 2.03, 0.035, 0.11, 0x3f6b5a], [2.86, 2.0, 0.03, 0.085, 0x8a5a2e]]) {
    const b = mesh(new THREE.LatheGeometry(V2([[0, 0], [p[2], 0], [p[2], p[3] * 0.6], [p[2] * 0.45, p[3] * 0.8], [p[2] * 0.45, p[3]], [p[2] * 0.35, p[3]], [p[2] * 0.35, p[3] * 0.8], [0, p[3] * 0.6]]), 18), new THREE.MeshStandardMaterial({ color: p[4], roughness: 0.25, fog: false }));
    b.position.set(p[0], 1.25, p[1]); G.add(b);
  }

  // 吊盆
  const hg = new THREE.Group(); hg.position.set(3.0, 2.6, 0.98);
  const lines = [];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.4;
    lines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * 0.05, -0.3, Math.sin(a) * 0.05), new THREE.Vector3(Math.cos(a) * 0.085, -0.62, Math.sin(a) * 0.085)]), 8, 0.004, 5));
  }
  hg.add(mesh(mergeGeos(lines), new THREE.MeshStandardMaterial({ color: 0xcdb891, roughness: 1, fog: false }), false, false));
  const hpot = mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.12, 18), MAT.terracotta.clone()); hpot.position.y = -0.68; hg.add(hpot);
  const hl = [], hv = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + rng(), len = 0.35 + rng() * 0.4, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(d.x * 0.07, -0.62, d.z * 0.07), new THREE.Vector3(d.x * 0.13, -0.6, d.z * 0.13), new THREE.Vector3(d.x * 0.14, -0.62 - len * 0.5, d.z * 0.14), new THREE.Vector3(d.x * 0.12, -0.62 - len, d.z * 0.12)]);
    hv.push(new THREE.TubeGeometry(c, 14, 0.004, 5));
    const n = Math.floor(len / 0.06);
    for (let k = 1; k <= n; k++) {
      const pt = c.getPoint(k / (n + 0.5));
      hl.push({ pos: pt, dir: new THREE.Vector3(d.x * 0.6 + (rng() - 0.5) * 0.8, -0.35, d.z * 0.6 + (rng() - 0.5) * 0.8).normalize(), up: new THREE.Vector3(0, 1, 0), size: 0.06 + rng() * 0.035, hue: 0.9 + rng() * 0.5 });
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = rng() * TAU, r = rng() * 0.07;
    hl.push({ pos: new THREE.Vector3(Math.cos(a) * r, -0.61 + rng() * 0.05, Math.sin(a) * r), dir: new THREE.Vector3(Math.cos(a) * 0.8, 0.5 + rng() * 0.5, Math.sin(a) * 0.8).normalize(), up: new THREE.Vector3(0, 1, 0), size: 0.06 + rng() * 0.03, hue: 1 + rng() * 0.4 });
  }
  hg.add(mesh(mergeGeos(hv), MAT.vine.clone(), false, false));
  hg.add(makeLeaves(hl, MAT.leaf.clone()));
  G.add(hg);
}

function buildExtras(G) {
  buildCurtains(G);
  buildGramophone(G);
  buildTableItems(G);
  buildClutter(G);
  buildLightShafts();
}

// 每帧更新：光柱与浮尘、唱片机、茶杯热气、窗帘轻摆
function updateExtras(dt, time) {
  updateShafts(dt, time);
  const gr = ITEMS.gram;
  gr.k = damp(gr.k, gr.on ? 1 : 0, 3, dt);
  gr.rec.rotation.y -= dt * 3.4 * gr.k;
  gr.arm.rotation.y = lerp(0.55, 0, gr.k);
  gr.arm.rotation.x = lerp(-0.22, 0, gr.k);
  for (const s of gr.notes) {
    const t = (time * 0.28 * s.userData.sw + s.userData.ph) % 1, p = gr.bell;
    s.position.set(p.x - t * 0.55 + Math.sin(t * 7 + s.userData.ph * 9) * 0.05, p.y + 0.05 + t * 0.5, p.z + t * 0.25 + Math.cos(t * 5) * 0.04);
    const sc = 0.05 + t * 0.05;
    s.scale.set(sc, sc, 1);
    s.material.opacity = Math.sin(Math.PI * t) * 0.85 * gr.k;
  }
  const ps = ITEMS.potSteam;
  ps.t = Math.max(0, ps.t - dt);
  ps.amount = damp(ps.amount, ps.t > 0 ? 1 : 0, 2, dt);
  for (const s of ps.sprites) {
    const t = (time * 0.25 * s.userData.sw + s.userData.ph) % 1;
    s.position.set(Math.sin(t * 6 + s.userData.ph * 20) * 0.012 * (0.3 + t), 0.05 + t * 0.16, Math.cos(t * 5 + s.userData.ph * 11) * 0.01);
    const sc = 0.03 + t * 0.08;
    s.scale.set(sc, sc * 1.4, 1);
    s.material.opacity = Math.sin(Math.PI * t) * 0.16 * ps.amount;
  }
  if (ITEMS.curtains) ITEMS.curtains.forEach((m, i) => { m.rotation.z = Math.sin(time * 0.5 + i * 1.7) * 0.008; });
}
