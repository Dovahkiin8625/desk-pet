// ---------- 家具与摆设（一）：沙发、茶几、地毯、茶杯、吊灯、书架、盆栽 ----------
const interactables = [];                 // 可互动的物品
const ITEMS = { swing: [], props: {}, books: [], candle: null, lamp: null, steam: null, xmas: null };

function interactive(root, name, hint, onClick, opts = {}) {
  const info = { name, hint, onClick, root, meshes: [], highlight: opts.highlight !== false, onHover: opts.onHover || null, lastId: -1 };
  root.traverse((o) => { if (o.isMesh) { o.userData.ix = info; info.meshes.push(o); } });
  interactables.push(info);
  return info;
}

// 拨弄一下（盆栽、摆件）
function shake(obj) {
  const base = obj.rotation.z;
  const to = (z, dur, next) => tween(obj.rotation, { z }, dur, { ease: Ease.out, onDone: next });
  to(base + 0.09, 0.08, () => to(base - 0.07, 0.1, () => to(base + 0.04, 0.1, () => to(base, 0.14, null))));
}

// 鼓鼓的抱枕：四角收尖，边缘薄、中间厚
function pillowGeo(w, h, t) {
  const g = new THREE.BoxGeometry(w, h, t, 10, 10, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = Math.abs(x) / (w / 2), v = Math.abs(y) / (h / 2);
    const puff = Math.pow(Math.max(0, 1 - Math.pow(u, 2.6)), 0.6) * Math.pow(Math.max(0, 1 - Math.pow(v, 2.6)), 0.6);
    z = Math.sign(z) * (t / 2) * (0.12 + 0.88 * puff);
    x *= 1 - 0.07 * v * v; y *= 1 - 0.07 * u * u;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function buildSofa(G) {
  const g = new THREE.Group(); g.position.set(1.25, 0, 0.49);
  const W = 2.84, D = 0.86, parts = [];
  const rb = (w, h, d, x, y, z, rad, rx = 0) => {
    const geo = new THREE.RoundedBoxGeometry(w, h, d, 4, rad);
    if (rx) geo.rotateX(rx);
    geo.translate(x, y, z); worldUV(geo, 5);
    parts.push(geo);
  };
  rb(W, 0.27, D, 0, 0.195, 0, 0.05);                                  // 底座
  rb(0.25, 0.58, D, -W / 2 + 0.125, 0.35, 0, 0.09);                   // 扶手
  rb(0.25, 0.58, D, W / 2 - 0.125, 0.35, 0, 0.09);
  rb(W - 0.44, 0.6, 0.2, 0, 0.6, -D / 2 + 0.13, 0.08, -0.07);         // 靠背
  const sw = (W - 0.5) / 3;
  for (let i = 0; i < 3; i++) rb(sw - 0.012, 0.17, 0.62, (i - 1) * sw, 0.405, 0.1, 0.06);          // 坐垫
  for (let i = 0; i < 3; i++) {                                                                 // 靠垫
    const geo = pillowGeo(sw - 0.03, 0.47, 0.2);
    geo.rotateX(-0.22); geo.translate((i - 1) * sw, 0.69, -D / 2 + 0.3); worldUV(geo, 5);
    parts.push(geo);
  }
  const sofaBody = mesh(mergeGeos(parts), MAT.fabric);
  contactShadow(sofaBody, W, D, 0.012);
  g.add(sofaBody);
  const feet = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) feet.push(boxGeo(0.08, 0.07, 0.08, sx * (W / 2 - 0.12), 0.035, sz * (D / 2 - 0.1), 1, 'y'));
  g.add(mesh(mergeGeos(feet), MAT.woodDark));
  G.add(g);

  // 抱枕（可互动）
  const defs = [
    [-0.98, 0.67, -0.02, 0.46, 0.44, -0.35, 0.25, 0.12, 0xe6dcc6],
    [-0.7, 0.64, 0.07, 0.4, 0.5, -0.42, -0.1, -0.08, 0xcbbd9c],
    [0.6, 0.65, 0.03, 0.42, 0.42, -0.4, -0.2, 0.1, 0xe9dfca],
    [0.9, 0.67, -0.02, 0.48, 0.46, -0.32, -0.3, -0.1, 0xd2c3a2],
  ];
  for (const d of defs) {
    const geo = pillowGeo(d[3], d[4], 0.17); worldUV(geo, 5);
    const mat = MAT.fabric.clone(); mat.color.set(d[8]);
    const p = mesh(geo, mat);
    p.position.set(d[0], d[1], d[2]); p.rotation.set(d[5], d[6], d[7]);
    g.add(p);
    const rz = d[7];
    interactive(p, '抱枕', '点击拍一拍', () => {
      // 压扁再弹回：两段补间必须串起来，同时创建的话后一段会把前一段作废
      tween(p.scale, { y: 0.72, x: 1.08, z: 1.25 }, 0.12, { ease: Ease.out, onDone: () => tween(p.scale, { y: 1, x: 1, z: 1 }, 0.8, { ease: Ease.outElastic }) });
      tween(p.rotation, { z: rz + (rng() - 0.5) * 0.4 }, 0.5, { ease: Ease.outBack });
    });
  }
}

function buildCoffeeTable(G) {
  const g = new THREE.Group(), parts = []; g.position.set(1.455, 0, 1.4);
  parts.push(boxGeo(1.93, 0.06, 0.5, 0, 0.39, 0, 1, 'x'));                       // 桌面
  parts.push(boxGeo(1.66, 0.07, 0.03, 0, 0.325, 0.19, 1, 'x'), boxGeo(1.66, 0.07, 0.03, 0, 0.325, -0.19, 1, 'x'));
  for (const s of [-1, 1]) {                                                    // 两端外撇的桌腿
    const lx = s * 0.78;
    for (const sz of [-1, 1]) {
      const leg = new THREE.BoxGeometry(0.06, 0.4, 0.06);
      leg.rotateZ(s * 0.24); leg.translate(lx + s * 0.045, 0.185, sz * 0.17); worldUV(leg, 1, 'y');
      parts.push(leg);
    }
    parts.push(boxGeo(0.05, 0.05, 0.4, lx, 0.3, 0, 1, 'z'));
  }
  const coffee = mesh(mergeGeos(parts), MAT.woodMid);
  contactShadow(coffee, 1.93, 0.5, 0.012);
  g.add(coffee);
  // 细桌腿和横撑不投影，只保留茶几整体的软阴影
  G.add(g);
}

// 长绒地毯：底布 + 上万根实例化的小绒毛
function buildRug(G) {
  const x0 = 0.1, x1 = 3.0, z0 = 0.98, z1 = 2.4, w = x1 - x0, d = z1 - z0, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
  const base = mesh(new THREE.BoxGeometry(w, 0.02, d), MAT.rugBase, false, true);
  base.position.set(xc, 0.01, zc); G.add(base);
  const N = 26000, tg = new THREE.BufferGeometry();
  // 正反两面各一片且法线都朝上，每根绒毛都能被上方的灯光照亮
  tg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0, 0.5, 0, 0, -0.5, 0, 0, 0, 1, 0], 3));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute([0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 1, 1, 1, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 1, 1, 1], 3));
  const tufts = new THREE.InstancedMesh(tg, MAT.tuft, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    p.set(xc + (rng() - 0.5) * w, 0.018, zc + (rng() - 0.5) * d);
    e.set((rng() - 0.5) * 0.9, rng() * TAU, (rng() - 0.5) * 0.9); q.setFromEuler(e);
    s.set(0.018 + rng() * 0.016, 0.025 + rng() * 0.025, 1);
    tufts.setMatrixAt(i, m.compose(p, q, s));
    const l = 0.7 + rng() * 0.3;
    tufts.setColorAt(i, c.setRGB(0.8 * l, 0.74 * l, 0.62 * l));
  }
  tufts.receiveShadow = true; tufts.userData.noPick = true;
  G.add(tufts);
}

function buildTeacup(G) {
  const g = new THREE.Group(); g.position.set(1.3, 0.42, 1.38); g.scale.setScalar(1.3);
  const mat = MAT.ceramic.clone(), cupG = new THREE.Group();
  cupG.position.y = 0.007;
  cupG.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.024, 0], [0.03, 0.004], [0.042, 0.03], [0.048, 0.056], [0.049, 0.064], [0.046, 0.064], [0.044, 0.05], [0.036, 0.024], [0, 0.012]]), 32), mat));
  const tea = mesh(new THREE.CircleGeometry(0.045, 24), MAT.tea, false, false);
  tea.rotation.x = -Math.PI / 2; tea.position.y = 0.054; cupG.add(tea);
  const handle = mesh(new THREE.TorusGeometry(0.017, 0.0045, 8, 18, Math.PI * 1.3), mat);
  handle.position.set(0.058, 0.036, 0); handle.rotation.z = -Math.PI * 0.65; cupG.add(handle);
  g.add(cupG);
  g.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.032, 0], [0.066, 0.009], [0.07, 0.012], [0.034, 0.007], [0, 0.007]]), 32), mat));    // 茶碟
  const steam = [];
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    sp.userData.ph = rng(); sp.userData.sw = 0.6 + rng() * 0.8;
    g.add(sp); steam.push(sp);
  }
  ITEMS.steam = { sprites: steam, amount: 1, target: 1 };
  G.add(g);
  let busy = false;
  interactive(g, '茶杯', '点击喝一口', () => {
    if (busy) return;
    busy = true;
    const y0 = cupG.position.y;
    tween(cupG.position, { y: y0 + 0.09 }, 0.35, { onDone: () => {
      tween(cupG.position, { y: y0 }, 0.45, { delay: 0.25, onDone: () => { busy = false; } });
      tween(cupG.rotation, { z: 0 }, 0.45, { delay: 0.25 });
    } });
    tween(cupG.rotation, { z: 0.5 }, 0.35);
    ITEMS.steam.target = 0.15;
    setTimeout(() => { ITEMS.steam.target = 1; }, 2600);
  });
}

// 纸灯笼吊灯
// 灯罩的发光完全由着色器按 UV 算出来（横向竹篾、竖向纸缝、赤道最亮），不采样任何贴图、也不走自发光通道，
// 这样在任何显卡上都不会出现「只有赤道一条亮、上下全黑」的情况
const LANTERN_U = { uGlow: { value: 0 }, uAmbient: { value: 0.1 } };
function buildLantern(G) {
  const g = new THREE.Group(); g.position.set(-0.1, 1.6, 2.15);
  const shadeMat = new THREE.ShaderMaterial({
    uniforms: LANTERN_U,
    side: THREE.DoubleSide,      // 双面：背面的那一半不会被剔除成黑洞
    vertexShader: 'varying vec2 vUv;\nvarying float vY;\nvoid main() {\n  vUv = uv;\n  vY = position.y;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}',
    fragmentShader: [
      'uniform float uGlow;',
      'uniform float uAmbient;',
      'varying vec2 vUv;',
      'varying float vY;',
      'void main() {',
      '  float eq = 1.0 - abs(vY / 0.222);',                                  // 赤道最亮，上下同样保持明亮
      '  float rib = smoothstep(0.84, 1.0, abs(fract(vY * 58.0) - 0.5) * 2.0) * smoothstep(0.0, 0.03, 0.222 - abs(vY));',
      '  float seam = smoothstep(0.9, 1.0, abs(fract(vUv.x * 8.0) - 0.5) * 2.0);',
      '  vec3 paper = mix(vec3(1.0, 0.78, 0.5), vec3(1.0, 0.94, 0.8), smoothstep(0.0, 0.85, eq));',         // 纸色：两端也不会发黑
      '  paper *= (1.0 - 0.3 * rib) * (1.0 - 0.2 * seam);',
      '  gl_FragColor = vec4(paper * (uAmbient + vec3(1.0, 0.459, 0.12) * uGlow), 1.0);',        // 暖光色取 0xffb561 的线性值
      '}',
    ].join('\n'),
  });
  // 车削出来的纸灯笼轮廓：球体的两极是退化三角形、UV 也走到极限，
  // 在部分显卡上会渲染成一条黑带；车削体顶点分布均匀，没有极点。
  const PROFILE = [[0.062, 0.222], [0.105, 0.214], [0.15, 0.196], [0.195, 0.166], [0.23, 0.12], [0.252, 0.062], [0.26, 0], [0.252, -0.062], [0.23, -0.12], [0.195, -0.166], [0.15, -0.196], [0.105, -0.214], [0.062, -0.222]];
  const shade = mesh(new THREE.LatheGeometry(PROFILE.map((p) => new THREE.Vector2(p[0], p[1])), 44), shadeMat, false, false);
  g.add(shade);
  // 上下木盖与吊绳：同样用不受光照影响的材质，颜色每帧按「环境光 + 灯的暖光」算出来，夜里也不会变成纯黑
  const capMat = new THREE.MeshBasicMaterial({ color: 0x6b4c34 }), cordMat = new THREE.MeshBasicMaterial({ color: 0x2c2723 });
  const capGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.035, 24);
  const c1 = mesh(capGeo, capMat, false, false), c2 = mesh(capGeo, capMat, false, false);
  c1.position.y = 0.225; c2.position.y = -0.225;
  const cord = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), cordMat, false, false);
  cord.position.y = 0.49;
  g.add(c1, c2, cord);
  G.add(g);
  ITEMS.lamp = { on: true, k: 1, capMat, cordMat };
  interactive(g, '吊灯', '点击开 / 关', () => { ITEMS.lamp.on = !ITEMS.lamp.on; }, { highlight: false });
}

// ---- 书 ----
const BOOK_COLORS = [0x6b2f24, 0x2f4a3a, 0x25364f, 0x7a5a2e, 0x4a2f1f, 0x8a7a5a, 0x5c2f45, 0x3b3b3b, 0xa0522d, 0x6e7b5b, 0xc2a66b, 0x1f2a2a];
const bookSpecs = [];

// 在一层隔板上摆一排书。origin：这一排左下角的起点；right：排列方向；out：书脊朝向
function addBookRow(origin, right, up, out, width, maxH, depth, fill) {
  const r = makeRng(bookSpecs.length * 97 + 13);
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, out));
  let x = 0.004;
  while (x < width * fill) {
    const mode = r();
    if (mode < 0.07 && x < width - 0.27) {            // 横放一摞
      const len = 0.2 + r() * 0.05, n = 2 + Math.floor(r() * 3);
      let y = 0;
      for (let k = 0; k < n; k++) {
        const t = 0.025 + r() * 0.025;
        const pos = origin.clone().addScaledVector(right, x + len / 2).addScaledVector(up, y + t / 2).addScaledVector(out, -0.09);
        bookSpecs.push({ pos, quat, w: len, h: t, d: 0.15 + r() * 0.03, rotZ: Math.PI / 2 + (r() - 0.5) * 0.12, color: new THREE.Color(pick(BOOK_COLORS)), out, t: 0, target: 0, shown: 0 });
        y += t;
      }
      x += len + 0.02;
      continue;
    }
    if (mode < 0.12) { x += 0.03 + r() * 0.06; continue; }   // 留一点空隙
    const t = 0.022 + r() * 0.036, h = maxH * (0.62 + r() * 0.33), d = depth * (0.75 + r() * 0.2);
    const lean = r() < 0.06 ? 0.16 + r() * 0.1 : 0;
    const pos = origin.clone().addScaledVector(right, x + t / 2 + Math.sin(lean) * h / 2).addScaledVector(up, h / 2 * Math.cos(lean)).addScaledVector(out, -d / 2);
    bookSpecs.push({ pos, quat, w: t, h, d, rotZ: -lean, color: new THREE.Color(pick(BOOK_COLORS)), out, t: 0, target: 0, shown: 0 });
    x += t + 0.0015 + Math.sin(lean) * h;
  }
}

function buildBooks(G) {
  const lists = [[], [], [], []];
  bookSpecs.forEach((b, i) => { b.variant = (i * 7 + Math.floor(i / 3)) % 4; lists[b.variant].push(b); ITEMS.books.push(b); });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  // 面的顺序是 +x -x +y -y +z -z；上下两面是书页，不随实例颜色着色
  geo.setAttribute('aTint', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1], 1));
  const patch = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTint;')
      .replace('#include <color_vertex>', 'vColor = vec4(1.0);\nvColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aTint);');
  };
  const q = new THREE.Quaternion(), qz = new THREE.Quaternion(), m = new THREE.Matrix4(), s = new THREE.Vector3(), p = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  const setBook = (b) => {
    qz.setFromAxisAngle(Z, b.rotZ); q.copy(b.quat).multiply(qz);
    p.copy(b.pos).addScaledVector(b.out, b.t * 0.1); s.set(b.w, b.h, b.d);
    b.mesh.setMatrixAt(b.index, m.compose(p, q, s)); b.mesh.instanceMatrix.needsUpdate = true; b.shown = b.t;
  };
  lists.forEach((list, v) => {
    if (!list.length) return;
    const cover = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, fog: false }); cover.onBeforeCompile = patch;
    const spine = new THREE.MeshStandardMaterial({ map: TEX.spine[v], roughness: 0.8, fog: false }); spine.onBeforeCompile = patch;
    const pages = new THREE.MeshStandardMaterial({ map: TEX.pages, color: 0xe6dcc4, roughness: 0.95, fog: false });
    const im = new THREE.InstancedMesh(geo, [cover, cover, pages, pages, spine, cover], list.length);
    list.forEach((b, i) => { b.mesh = im; b.index = i; setBook(b); im.setColorAt(i, b.color); });
    im.castShadow = true; im.receiveShadow = true;
    G.add(im);
    const hi = new THREE.Color();
    const info = interactive(im, '书', '点击抽出 / 推回', (hit) => { const b = list[hit.instanceId]; b.target = b.target ? 0 : 1; tween(b, { t: b.target }, 0.4, { ease: Ease.out }); });
    info.onHover = (on, hit) => {
      if (info.lastId >= 0) { im.setColorAt(info.lastId, list[info.lastId].color); info.lastId = -1; im.instanceColor.needsUpdate = true; }
      if (on && hit) { info.lastId = hit.instanceId; im.setColorAt(info.lastId, hi.copy(list[info.lastId].color).multiplyScalar(1.9)); im.instanceColor.needsUpdate = true; }
    };
  });
}

// ---- 叶片 ----
// 沿 +Y 生长，基部在原点；bend 让叶尖下垂，fold 让两侧沿主脉微微上折
function leafGeo(len, wid, bend, fold, n = 6) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = wid * Math.sin(Math.PI * Math.pow(t, 0.75)) * 0.5 + 0.001, y = t * len, zc = -bend * t * t * len;
    pos.push(-w, y, zc + fold * w, 0, y, zc, w, y, zc + fold * w);
    if (i < n) { const a = i * 3, b = a + 3; idx.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const _lx = new THREE.Vector3(), _ly = new THREE.Vector3(), _lz = new THREE.Vector3(), _lm = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _ls = new THREE.Vector3();
function leafMatrix(pos, dir, up, size) {
  _ly.copy(dir).normalize();
  _lx.crossVectors(_ly, up);
  if (_lx.lengthSq() < 1e-6) _lx.set(1, 0, 0); else _lx.normalize();
  _lz.crossVectors(_lx, _ly);
  _lq.setFromRotationMatrix(_lm.makeBasis(_lx, _ly, _lz));
  return new THREE.Matrix4().compose(pos, _lq, _ls.set(size, size, size));
}
function makeLeaves(list, mat) {
  const im = new THREE.InstancedMesh(leafGeo(1, 0.62, 0.28, 0.18), mat, list.length), c = new THREE.Color();
  list.forEach((l, i) => {
    im.setMatrixAt(i, leafMatrix(l.pos, l.dir, l.up, l.size));
    const v = 0.75 + rng() * 0.5;
    im.setColorAt(i, c.setRGB(0.13 * v * (l.hue || 1), 0.3 * v, 0.08 * v));
  });
  // 叶片不投影：叶片只有几厘米宽又是薄面，投影进阴影贴图后会被采样成一串撕裂的黑毛刺，
  // 落在地板上就像地板长出了黑头发（植物的叶影本来就几乎看不出来）。
  im.castShadow = false; im.receiveShadow = true;
  return im;
}

// 书架顶上的垂吊绿萝
function buildPothos(G, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const pot = mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 20), MAT.terracotta.clone()); pot.position.y = 0.08; g.add(pot);
  const soil = mesh(new THREE.CircleGeometry(0.1, 16), MAT.soil.clone(), false, false); soil.rotation.x = -Math.PI / 2; soil.position.y = 0.155; g.add(soil);
  const leaves = [], vines = [];
  const defs = [[0.25, 1, 1.0], [-0.7, 0.75, 0.75], [1, 0.25, 0.6], [0.7, 0.8, 1.15], [-1, 0.1, 0.85], [0, 1, 0.55], [-0.3, 1, 0.9]];
  for (const def of defs) {
    const d = new THREE.Vector3(def[0], 0, def[1]).normalize(), side = new THREE.Vector3(-d.z, 0, d.x), len = def[2];
    const P = (k, yy, w) => new THREE.Vector3().addScaledVector(d, k).addScaledVector(side, w).setY(yy);
    const curve = new THREE.CatmullRomCurve3([P(0.02, 0.17, 0), P(0.12, 0.22, 0.01), P(0.2, 0.17, -0.01), P(0.215, 0.17 - len * 0.35, 0.015), P(0.205, 0.17 - len * 0.7, -0.015), P(0.19, 0.17 - len, 0.01)]);
    vines.push(new THREE.TubeGeometry(curve, 20, 0.0045, 5));
    const n = Math.floor(len / 0.065);
    for (let i = 1; i <= n; i++) {
      const pt = curve.getPoint(i / (n + 0.5)), tan = curve.getTangent(i / (n + 0.5));
      const dir = new THREE.Vector3().copy(tan).multiplyScalar(0.5).addScaledVector(side, (i % 2 ? 1 : -1) * 0.8).addScaledVector(d, 0.45);
      dir.y -= 0.35; dir.normalize();
      leaves.push({ pos: pt, dir, up: new THREE.Vector3(0, 1, 0).addScaledVector(d, 0.6), size: 0.075 + rng() * 0.045, hue: 0.9 + rng() * 0.5 });
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = rng() * TAU, r = rng() * 0.08;
    leaves.push({ pos: new THREE.Vector3(Math.cos(a) * r, 0.17 + rng() * 0.06, Math.sin(a) * r), dir: new THREE.Vector3(Math.cos(a) * 0.8, 0.5 + rng() * 0.5, Math.sin(a) * 0.8).normalize(), up: new THREE.Vector3(0, 1, 0), size: 0.07 + rng() * 0.04, hue: 1 + rng() * 0.4 });
  }
  g.add(mesh(mergeGeos(vines), MAT.vine.clone(), false, false));
  g.add(makeLeaves(leaves, MAT.leaf.clone()));
  G.add(g);
  interactive(g, '盆栽', '点击拨弄枝叶', () => shake(g));
  return g;
}

// 窗台上的小盆栽
function buildSillPlant(G, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const pot = mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.13, 20), MAT.terracotta.clone()); pot.position.y = 0.065; g.add(pot);
  const soil = mesh(new THREE.CircleGeometry(0.08, 16), MAT.soil.clone(), false, false); soil.rotation.x = -Math.PI / 2; soil.position.y = 0.126; g.add(soil);
  const leaves = [], stems = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + rng() * 0.5, R = 0.05 + rng() * 0.16, H = 0.2 + rng() * 0.2;
    const tip = new THREE.Vector3(Math.cos(a) * R, 0.13 + H, Math.sin(a) * R), mid = new THREE.Vector3(Math.cos(a) * R * 0.3, 0.13 + H * 0.6, Math.sin(a) * R * 0.3);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.12, 0), mid, tip]);
    stems.push(new THREE.TubeGeometry(curve, 8, 0.003, 5));
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    for (let k = 0; k < 8; k++) {
      const t = 0.25 + k * 0.1, pt = curve.getPoint(Math.min(t, 1));
      const dir = new THREE.Vector3().copy(out).multiplyScalar(0.5).addScaledVector(side, (k % 2 ? 1 : -1) * (0.5 + rng() * 0.4));
      dir.y = 0.25 - t * 0.5; dir.normalize();
      leaves.push({ pos: pt, dir, up: new THREE.Vector3(0, 1, 0), size: 0.05 + rng() * 0.04, hue: 0.9 + rng() * 0.5 });
    }
  }
  g.add(mesh(mergeGeos(stems), MAT.vine.clone(), false, false));
  g.add(makeLeaves(leaves, MAT.leaf.clone()));
  G.add(g);
  interactive(g, '盆栽', '点击拨弄枝叶', () => shake(g));
  return g;
}

// 靠后墙的高书架
function buildBookshelf(G) {
  const W = 0.55, D = 0.34, H = 2.25, th = 0.03, x = -1.275, z = 0.19, parts = [];
  parts.push(boxGeo(th, H, D, x - W / 2 + th / 2, H / 2, z, 1, 'y'), boxGeo(th, H, D, x + W / 2 - th / 2, H / 2, z, 1, 'y'));
  parts.push(boxGeo(W, th, D, x, H - th / 2, z, 1, 'x'), boxGeo(W, 0.08, D, x, 0.04, z, 1, 'x'));
  parts.push(boxGeo(W - 2 * th, H - 0.1, 0.012, x, H / 2 + 0.03, z - D / 2 + 0.006, 1, 'y'));
  const tops = [0.08, 0.42, 0.76, 1.1, 1.44, 1.78];
  for (const y of tops.slice(1)) parts.push(boxGeo(W - 2 * th, th, D - 0.02, x, y - th / 2, z + 0.005, 1, 'x'));
  G.add(mesh(mergeGeos(parts), MAT.woodMid));
  tops.forEach((y, i) => addBookRow(new THREE.Vector3(x - W / 2 + th + 0.005, y, z + D / 2 - 0.02), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), W - 2 * th - 0.01, i === 5 ? 0.3 : 0.31, 0.2, 0.93));
}

// 右墙边的矮书架
function buildShelfUnit(G) {
  const D = 0.38, L = 0.85, H = 1.25, th = 0.03, x = 2.94, z = 1.675, parts = [];
  parts.push(boxGeo(D, H, th, x, H / 2, z - L / 2 + th / 2, 1, 'y'), boxGeo(D, H, th, x, H / 2, z + L / 2 - th / 2, 1, 'y'));
  parts.push(boxGeo(D, th, L, x, H - th / 2, z, 1, 'z'), boxGeo(D, 0.08, L, x, 0.04, z, 1, 'z'));
  parts.push(boxGeo(0.012, H - 0.1, L - 2 * th, x + D / 2 - 0.006, H / 2 + 0.03, z, 1, 'y'));
  const tops = [0.08, 0.47, 0.86];
  for (const y of tops.slice(1)) parts.push(boxGeo(D - 0.02, th, L - 2 * th, x - 0.005, y - th / 2, z, 1, 'z'));
  G.add(mesh(mergeGeos(parts), MAT.woodMid));
  for (const y of tops) addBookRow(new THREE.Vector3(x - D / 2 + 0.02, y, z - L / 2 + th + 0.005), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), L - 2 * th - 0.01, 0.34, 0.2, 0.88);
  // 顶上的小陶罐
  const jar = mesh(new THREE.LatheGeometry(V2([[0, 0], [0.04, 0], [0.06, 0.05], [0.055, 0.11], [0.03, 0.14], [0.036, 0.16], [0.028, 0.16], [0.024, 0.14]]), 20), MAT.terracotta);
  jar.position.set(x, H, z - 0.2); G.add(jar);
}
