// ---------- 家具与摆设（二）：餐桌椅、木箱、挂画、窗台小物、四季摆件 ----------

// 椅子：座面朝 +z，靠背在 -z 一侧
function makeChair(mat) {
  const g = new THREE.Group(), parts = [];
  parts.push(boxGeo(0.42, 0.035, 0.4, 0, 0.45, 0, 1, 'x'));
  for (const sx of [-1, 1]) {
    parts.push(boxGeo(0.04, 0.44, 0.04, sx * 0.18, 0.22, 0.17, 1, 'y'));
    parts.push(boxGeo(0.04, 0.92, 0.04, sx * 0.18, 0.46, -0.18, 1, 'y'));
    parts.push(boxGeo(0.03, 0.03, 0.34, sx * 0.18, 0.2, 0, 1, 'z'));
  }
  parts.push(boxGeo(0.4, 0.07, 0.025, 0, 0.87, -0.18, 1, 'x'), boxGeo(0.36, 0.04, 0.02, 0, 0.6, -0.18, 1, 'x'));
  for (const x of [-0.09, 0, 0.09]) parts.push(boxGeo(0.045, 0.24, 0.015, x, 0.735, -0.18, 1, 'y'));
  parts.push(boxGeo(0.36, 0.03, 0.03, 0, 0.2, 0.17, 1, 'x'));
  g.add(mesh(mergeGeos(parts), mat));
  return g;
}

// 左墙边的餐桌和三把椅子
function buildDiningSet(G) {
  const tx = -1.6, tz = 1.9, tw = 0.85, td = 1.2, th = 0.75, parts = [];
  parts.push(boxGeo(tw, 0.045, td, tx, th - 0.0225, tz, 1, 'z'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(boxGeo(0.065, th - 0.045, 0.065, tx + sx * (tw / 2 - 0.07), (th - 0.045) / 2, tz + sz * (td / 2 - 0.07), 1, 'y'));
  parts.push(boxGeo(tw - 0.2, 0.08, 0.025, tx, th - 0.085, tz - td / 2 + 0.07, 1, 'x'), boxGeo(tw - 0.2, 0.08, 0.025, tx, th - 0.085, tz + td / 2 - 0.07, 1, 'x'));
  parts.push(boxGeo(0.025, 0.08, td - 0.2, tx - tw / 2 + 0.07, th - 0.085, tz, 1, 'z'), boxGeo(0.025, 0.08, td - 0.2, tx + tw / 2 - 0.07, th - 0.085, tz, 1, 'z'));
  const tableTop = mesh(mergeGeos(parts), MAT.woodMid);
  contactShadow(tableTop, tw, td, 0.012);
  G.add(tableTop);
  // 桌腿和横撑是细几何，不进阴影贴图；只保留桌面的软落地阴影，避免 GPU 把细腿采样成黑刺
  tableTop.traverse((o) => { if (o.isMesh) o.userData.noFineShadow = false; });
  // 桌上的木筐和陶罐
  const crate = mesh(mergeGeos([
    boxGeo(0.34, 0.02, 0.26, 0, 0.01, 0, 1, 'x'), boxGeo(0.34, 0.2, 0.015, 0, 0.11, 0.125, 1, 'x'), boxGeo(0.34, 0.2, 0.015, 0, 0.11, -0.125, 1, 'x'),
    boxGeo(0.015, 0.2, 0.26, 0.165, 0.11, 0, 1, 'z'), boxGeo(0.015, 0.2, 0.26, -0.165, 0.11, 0, 1, 'z'),
  ]), MAT.woodLight);
  crate.position.set(-1.78, th, 1.62); crate.rotation.y = 0.2; G.add(crate);
  const jug = mesh(new THREE.LatheGeometry(V2([[0, 0], [0.05, 0], [0.075, 0.06], [0.07, 0.13], [0.04, 0.18], [0.045, 0.21], [0.035, 0.21], [0.03, 0.18]]), 24), MAT.ceramic);
  jug.position.set(-1.65, th, 2.15); G.add(jug);

  const chairs = [[-1.4, 2.9, Math.PI, 0, 1, 0.35], [-1.6, 0.92, 0, 0, -1, 0.35], [-0.92, 1.9, -Math.PI / 2, 1, 0, 0.5]];
  for (const c of chairs) {
    const ch = makeChair(MAT.woodMid.clone());
    ch.position.set(c[0], 0, c[1]); ch.rotation.y = c[2]; G.add(ch);
    let out = false;
    interactive(ch, '椅子', '点击拉开 / 推回', () => {
      out = !out;
      tween(ch.position, { x: c[0] + c[3] * (out ? 0.38 : 0), z: c[1] + c[4] * (out ? 0.38 : 0) }, 0.6);
      tween(ch.rotation, { y: c[2] + (out ? c[5] : 0) }, 0.6);
    });
  }
}

// 沙发左边的木箱（盖子可开合）
function buildChest(G) {
  const g = new THREE.Group(), parts = []; g.position.set(-0.44, 0, 0.29);
  parts.push(boxGeo(0.48, 0.5, 0.42, 0, 0.33, 0, 1, 'x'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(boxGeo(0.06, 0.08, 0.06, sx * 0.19, 0.04, sz * 0.16, 1, 'y'));
  g.add(mesh(mergeGeos(parts), MAT.woodMid));
  g.add(mesh(mergeGeos([boxGeo(0.5, 0.035, 0.44, -0.14, 0.5, 0), boxGeo(0.5, 0.035, 0.44, 0.14, 0.5, 0)]), MAT.metal));
  const inner = mesh(new THREE.PlaneGeometry(0.42, 0.36), new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 1, fog: false }), false, false);
  inner.rotation.x = -Math.PI / 2; inner.position.y = 0.581; g.add(inner);
  const lid = new THREE.Group(); lid.position.set(0, 0.58, -0.21);       // 绕后沿转动
  lid.add(mesh(boxGeo(0.52, 0.09, 0.45, 0, 0.045, 0.225, 1, 'x'), MAT.woodMid.clone()));
  lid.add(mesh(mergeGeos([boxGeo(0.54, 0.04, 0.47, -0.14, 0.045, 0.225), boxGeo(0.54, 0.04, 0.47, 0.14, 0.045, 0.225)]), MAT.metal.clone()));
  g.add(lid); G.add(g);
  let open = false;
  interactive(lid, '木箱', '点击开 / 合盖子', () => { open = !open; tween(lid.rotation, { x: open ? -1.25 : 0 }, 0.7); });
}

// 挂画：原点在挂点（上沿中点），画朝向本地 +z
function makeFrame(w, h, idx) {
  const g = new THREE.Group(), b = 0.035, d = 0.03;
  g.add(mesh(mergeGeos([
    boxGeo(w + 2 * b, b, d, 0, b / 2, d / 2, 1, 'x'), boxGeo(w + 2 * b, b, d, 0, -h - b / 2, d / 2, 1, 'x'),
    boxGeo(b, h, d, -w / 2 - b / 2, -h / 2, d / 2, 1, 'y'), boxGeo(b, h, d, w / 2 + b / 2, -h / 2, d / 2, 1, 'y'),
  ]), MAT.woodDark.clone()));
  const art = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: TEX.paintings[idx], roughness: 0.9, fog: false }), false, true);
  art.position.set(0, -h / 2, 0.012); g.add(art);
  return { g, art };
}
function buildPictures(G) {
  const defs = [
    [-1.72, 2.5, 0.006, 0, 0.32, 0.4, 0],
    [-1.72, 1.96, 0.006, 0, 0.28, 0.3, 2],
    [ROOM.x1 - 0.005, 1.9, 0.8, -Math.PI / 2, 0.48, 0.38, 3],
  ];
  for (const d of defs) {
    const f = makeFrame(d[4], d[5], d[6]);
    f.g.position.set(d[0], d[1], d[2]); f.g.rotation.y = d[3]; G.add(f.g);
    let cur = d[6];
    const sw = { g: f.g, t: 0 };
    ITEMS.swing.push(sw);
    interactive(f.g, '挂画', '点击换一幅', () => {
      cur = (cur + 1) % TEX.paintings.length;
      f.art.material.map = TEX.paintings[cur]; f.art.material.needsUpdate = true;
      sw.t = 1;
    });
  }
  // 右墙挂画下面的小挂饰
  const ring = mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 14), MAT.metal, false, false);
  ring.rotation.y = Math.PI / 2; ring.position.set(ROOM.x1 - 0.02, 1.36, 0.8); G.add(ring);
  const nail = mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.08, 4), MAT.metal, false, false);
  nail.position.set(ROOM.x1 - 0.012, 1.42, 0.8); G.add(nail);
}

// 单本书（非实例化）。flat：平放时朝上的应是封面
function makeBook(w, h, d, color, variant, flat) {
  const cover = new THREE.MeshStandardMaterial({ color, roughness: 0.85, fog: false });
  const spine = new THREE.MeshStandardMaterial({ map: TEX.spine[variant], color, roughness: 0.8, fog: false });
  const pages = new THREE.MeshStandardMaterial({ map: TEX.pages, color: 0xe6dcc4, roughness: 0.95, fog: false });
  const mats = flat ? [pages, pages, cover, cover, spine, pages] : [cover, cover, pages, pages, spine, cover];
  return mesh(new THREE.BoxGeometry(w, h, d), mats);
}

// 窗台：一摞书、蜡烛、盆栽
function buildSillItems(G) {
  const stack = new THREE.Group(); stack.position.set(2.32, WIN.y0, 0.12);
  const defs = [[0.27, 0.035, 0.2, 0x6b2f24, 0.06], [0.24, 0.03, 0.18, 0x2f4a3a, -0.1], [0.22, 0.04, 0.17, 0x7a5a2e, 0.14], [0.2, 0.025, 0.15, 0x25364f, -0.04]];
  let y = 0;
  defs.forEach((d, i) => {
    const b = makeBook(d[0], d[1], d[2], d[3], i, true);
    b.position.set(0, y + d[1] / 2, 0); b.rotation.y = d[4]; stack.add(b); y += d[1];
    let out = false;
    interactive(b, '书', '点击抽出 / 推回', () => { out = !out; tween(b.position, { x: out ? (i % 2 ? -0.07 : 0.07) : 0 }, 0.35, { ease: Ease.out }); });
  });
  G.add(stack);

  const cg = new THREE.Group(); cg.position.set(2.3, WIN.y0 + y, 0.12);
  const wax = mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.085, 16), MAT.wax); wax.position.y = 0.0425; cg.add(wax);
  const wick = mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.014, 5), MAT.metal, false, false); wick.position.y = 0.092; cg.add(wick);
  const flame = mesh(new THREE.SphereGeometry(0.011, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 2.2, 0.7), fog: false }), false, false);
  flame.scale.set(1, 2.3, 1); flame.position.y = 0.112; cg.add(flame);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffa040, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.scale.set(0.3, 0.3, 1); glow.position.y = 0.115; cg.add(glow);
  const light = new THREE.PointLight(0xff9a48, 0.5, 4, 2); light.position.y = 0.13; cg.add(light);
  // 蜡烛在画面里只有十来个像素宽，加一个看不见的拾取代理，方便点中
  const proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.17, 10), new THREE.MeshBasicMaterial({ visible: false, fog: false }));
  proxy.position.y = 0.085; cg.add(proxy);
  G.add(cg);
  ITEMS.candle = { on: true, k: 1, flame, glow, light, smoke: [] };
  interactive(cg, '蜡烛', '点击点燃 / 吹灭', () => {
    ITEMS.candle.on = !ITEMS.candle.on;
    if (!ITEMS.candle.on) puffSmoke();
  }, { highlight: false });

  buildSillPlant(G, 2.62, WIN.y0, 0.12);
}

// 吹灭蜡烛时的一缕烟
function puffSmoke() {
  const c = ITEMS.candle;
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xbbbbbb, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    sp.position.set(0, 0.12, 0);
    c.flame.parent.add(sp);
    c.smoke.push({ sp, life: 0, dur: 1.4 + rng() * 0.8, dx: (rng() - 0.5) * 0.06, ph: rng() * TAU });
  }
}

// 南瓜：球面沿经线压出八道棱
function pumpkinGeo(r) {
  const g = new THREE.SphereGeometry(r, 24, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.09 * Math.cos(Math.atan2(z, x) * 8) * (1 - Math.pow(Math.abs(y / r), 2));
    p.setXYZ(i, x * k, y * 0.67, z * k);
  }
  g.computeVertexNormals();
  return g;
}

// 四季摆件：随季节渐显 / 渐隐
function buildSeasonalProps(G) {
  const m4 = new THREE.Matrix4(), c = new THREE.Color();

  // 春：茶几上的花瓶与花枝
  const spring = new THREE.Group(); spring.position.set(0.82, 0.42, 1.38);
  spring.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.035, 0], [0.05, 0.04], [0.045, 0.1], [0.022, 0.14], [0.028, 0.17], [0.02, 0.17], [0.016, 0.14]]), 24), MAT.ceramic.clone()));
  const twigs = [], blooms = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.3, lean = 0.25 + rng() * 0.3, hgt = 0.3 + rng() * 0.16;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.15, 0), new THREE.Vector3(Math.cos(a) * lean * 0.4, 0.15 + hgt * 0.5, Math.sin(a) * lean * 0.4), new THREE.Vector3(Math.cos(a) * lean, 0.15 + hgt, Math.sin(a) * lean)]);
    twigs.push(new THREE.TubeGeometry(curve, 10, 0.0035, 5));
    for (let k = 0; k < 9; k++) { const p = curve.getPoint(0.35 + k * 0.075); blooms.push(new THREE.Vector3(p.x + (rng() - 0.5) * 0.05, p.y + (rng() - 0.5) * 0.04, p.z + (rng() - 0.5) * 0.05)); }
  }
  spring.add(mesh(mergeGeos(twigs), MAT.vine.clone()));
  const bl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.014, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, fog: false }), blooms.length);
  blooms.forEach((p, i) => { bl.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)); bl.setColorAt(i, c.setRGB(1.0, 0.62 + rng() * 0.25, 0.72 + rng() * 0.2)); });
  spring.add(bl);
  G.add(spring); ITEMS.props.spring = spring;
  interactive(spring, '花瓶', '点击拨弄花枝', () => shake(spring));

  // 夏：果盘
  const summer = new THREE.Group(); summer.position.set(0.82, 0.42, 1.38);
  summer.add(mesh(new THREE.LatheGeometry(V2([[0, 0], [0.05, 0], [0.1, 0.03], [0.115, 0.055], [0.108, 0.055], [0.09, 0.035], [0, 0.02]]), 28), MAT.ceramic.clone()));
  const fruit = [[0.036, 0.9, 0.4, 0.05, 0.0, 0.02, 0], [0.034, 0.9, 0.42, 0.06, -0.05, 0.0, 0.03], [0.033, 0.35, 0.6, 0.12, 0.03, 0.05, -0.03], [0.03, 0.92, 0.8, 0.18, 0.0, 0.0, -0.05]];
  for (const f of fruit) {
    const m = mesh(new THREE.SphereGeometry(f[0], 16, 12), new THREE.MeshStandardMaterial({ color: new THREE.Color(f[1], f[2], f[3]), roughness: 0.45, fog: false }));
    m.position.set(f[4], 0.02 + f[0], f[5]); summer.add(m);
  }
  G.add(summer); ITEMS.props.summer = summer;
  let hop = 0;
  interactive(summer, '果盘', '点击拿一个水果', () => {
    const m = summer.children[1 + (hop++ % 4)], y0 = m.position.y;
    tween(m.position, { y: y0 + 0.12 }, 0.18, { ease: Ease.out, onDone: () => tween(m.position, { y: y0 }, 0.3) });
  });

  // 秋：沙发旁地上的南瓜
  const autumn = new THREE.Group();
  for (const p of [[-0.42, 1.02, 0.14], [-0.18, 1.17, 0.09]]) {
    const k = new THREE.Group(); k.position.set(p[0], 0, p[1]); k.rotation.y = rng() * TAU;
    const body = mesh(pumpkinGeo(p[2]), new THREE.MeshStandardMaterial({ color: 0xd9661a, roughness: 0.6, fog: false })); body.position.y = p[2] * 0.67; k.add(body);
    const stem = mesh(new THREE.CylinderGeometry(p[2] * 0.08, p[2] * 0.13, p[2] * 0.4, 6), MAT.vine.clone()); stem.position.y = p[2] * 1.42; stem.rotation.z = 0.25; k.add(stem);
    autumn.add(k);
    interactive(k, '南瓜', '点击晃一晃', () => shake(k));
  }
  G.add(autumn); ITEMS.props.autumn = autumn;

  // 冬：沙发右边的小圣诞树
  const winter = new THREE.Group(); winter.position.set(-0.55, 0, 1.1);
  const pine = [], trunk = new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8); trunk.translate(0, 0.11, 0); pine.push(trunk);
  for (const tier of [[0.26, 0.4, 0.16], [0.21, 0.36, 0.42], [0.16, 0.32, 0.66], [0.1, 0.28, 0.9]]) {
    const cone = new THREE.ConeGeometry(tier[0], tier[1], 14, 1, true); cone.translate(0, tier[2] + tier[1] / 2, 0); pine.push(cone);
  }
  winter.add(mesh(mergeGeos(pine), new THREE.MeshStandardMaterial({ color: 0x1f4a2a, roughness: 0.9, side: THREE.DoubleSide, fog: false })));
  const nb = 30, palette = [[1, 0.25, 0.15], [1, 0.75, 0.25], [0.3, 0.8, 0.4], [0.35, 0.6, 1]], cols = [];
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.013, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), nb);
  for (let i = 0; i < nb; i++) {
    const t = i / (nb - 1), a = t * TAU * 4.2, rad = lerp(0.25, 0.05, t) + 0.012;
    bulbs.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * rad, 0.2 + t * 0.92, Math.sin(a) * rad));
    cols.push(new THREE.Color(palette[i % 4][0], palette[i % 4][1], palette[i % 4][2])); bulbs.setColorAt(i, cols[i]);
  }
  winter.add(bulbs);
  const star = mesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), false, false);
  star.position.y = 1.22; star.scale.set(1, 1.4, 0.4); winter.add(star);
  const ribbon = new THREE.MeshStandardMaterial({ color: 0xe8c66a, roughness: 0.5, fog: false });
  for (const gf of [[0.17, 0.1, 0.17, 0x9c2b22, -0.2, 0.26, 0.3], [0.12, 0.14, 0.12, 0x2f5a3a, 0.16, 0.3, -0.4]]) {     // 礼物盒
    const g = new THREE.Group(); g.position.set(gf[4], 0, gf[5]); g.rotation.y = gf[6];
    g.add(mesh(new THREE.BoxGeometry(gf[0], gf[1], gf[2]), new THREE.MeshStandardMaterial({ color: gf[3], roughness: 0.7, fog: false })));
    const r1 = mesh(new THREE.BoxGeometry(gf[0] + 0.006, gf[1] + 0.006, 0.025), ribbon), r2 = mesh(new THREE.BoxGeometry(0.025, gf[1] + 0.006, gf[2] + 0.006), ribbon);
    r1.position.y = r2.position.y = gf[1] / 2; g.add(r1, r2);
    winter.add(g);
  }
  G.add(winter); ITEMS.props.winter = winter;
  ITEMS.xmas = { bulbs, star, cols, on: true, k: 1, n: nb };
  interactive(winter, '圣诞树', '点击开关灯串', () => { ITEMS.xmas.on = !ITEMS.xmas.on; }, { highlight: false });
}

function buildFurniture() {
  const G = new THREE.Group(); G.name = 'furniture';
  scene.add(G);
  buildSofa(G); buildCoffeeTable(G); buildRug(G); buildTeacup(G); buildLantern(G);
  buildBookshelf(G); buildShelfUnit(G); buildPothos(G, -1.275, 2.25, 0.19);
  buildDiningSet(G); buildChest(G); buildPictures(G); buildSillItems(G); buildSeasonalProps(G);
  buildBooks(G); buildExtras(G);
  softShadowGroup(G);
  const toggleWindow = () => {
    const open = !state.windowOpen; state.windowOpen = open;
    tween(ITEMS.room.paneL.rotation, { y: open ? -WIN_OPEN.left : 0 }, 1.1);
    tween(ITEMS.room.paneR.rotation, { y: open ? WIN_OPEN.right : 0 }, 1.3);
  };
  interactive(ITEMS.room.paneL, '窗户', '点击打开 / 合上', toggleWindow);
  interactive(ITEMS.room.paneR, '窗户', '点击打开 / 合上', toggleWindow);
  return G;
}

const _bq = new THREE.Quaternion(), _bqz = new THREE.Quaternion(), _bm = new THREE.Matrix4(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3(), _bZ = new THREE.Vector3(0, 0, 1);
function setBookMatrix(b) {
  _bqz.setFromAxisAngle(_bZ, b.rotZ); _bq.copy(b.quat).multiply(_bqz);
  _bp.copy(b.pos).addScaledVector(b.out, b.t * 0.1); _bs.set(b.w, b.h, b.d);
  b.mesh.setMatrixAt(b.index, _bm.compose(_bp, _bq, _bs));
  b.mesh.instanceMatrix.needsUpdate = true; b.shown = b.t;
  b.mesh.boundingSphere = null; b.mesh.boundingBox = null;      // 书被抽出后重算包围球，否则射线拾取与视锥剔除会漏掉它
}
const _xc = new THREE.Color();
// 每帧更新：热气、烛火、挂画、书、四季摆件
function updateItems(dt, time) {
  const st = ITEMS.steam;
  st.amount = damp(st.amount, st.target, 1.5, dt);
  for (const s of st.sprites) {
    const t = (time * 0.22 * s.userData.sw + s.userData.ph) % 1;
    s.position.set(Math.sin(t * 6 + s.userData.ph * 20) * 0.022 * (0.3 + t), 0.08 + t * 0.3, Math.cos(t * 5 + s.userData.ph * 11) * 0.015);
    const sc = 0.05 + t * 0.13;
    s.scale.set(sc, sc * 1.4, 1);
    s.material.opacity = Math.sin(Math.PI * t) * 0.12 * st.amount;
  }

  const c = ITEMS.candle;
  c.k = damp(c.k, c.on ? 1 : 0, 7, dt);
  const fl = 0.85 + 0.15 * Math.sin(time * 11.0) * Math.sin(time * 7.3 + 1.0) + 0.06 * Math.sin(time * 23.0);
  c.flame.visible = c.k > 0.02;
  c.flame.scale.set(c.k * (0.9 + 0.1 * fl), 2.3 * c.k * (0.85 + 0.3 * fl), c.k * (0.9 + 0.1 * fl));
  c.flame.position.x = Math.sin(time * 5.0) * 0.0015;
  c.glow.material.opacity = 0.55 * c.k * fl;
  c.light.intensity = 0.5 * c.k * fl;
  MAT.wax.emissiveIntensity = 0.12 * c.k;
  for (let i = c.smoke.length - 1; i >= 0; i--) {
    const sm = c.smoke[i];
    sm.life += dt;
    const t = sm.life / sm.dur;
    if (t >= 1) { sm.sp.parent.remove(sm.sp); sm.sp.material.dispose(); c.smoke.splice(i, 1); continue; }
    sm.sp.position.set(sm.dx * t + Math.sin(t * 6 + sm.ph) * 0.012, 0.12 + t * 0.35, 0);
    sm.sp.scale.set(0.04 + t * 0.1, 0.04 + t * 0.1, 1);
    sm.sp.material.opacity = (1 - t) * 0.3 * Math.min(1, t * 8);
  }

  for (const s of ITEMS.swing) if (s.t > 0) { s.t = Math.max(0, s.t - dt * 0.7); s.g.rotation.z = Math.sin(s.t * 16) * 0.2 * s.t; }
  for (const b of ITEMS.books) if (b.t !== b.shown) setBookMatrix(b);

  for (const s of SEASONS) {
    const g = ITEMS.props[s], k = smoothstep(0.15, 0.85, cur.w[s]);
    g.visible = k > 0.011;
    if (s === 'autumn') for (const c of g.children) c.scale.setScalar(Math.max(0.001, k));      // 南瓜各自原地缩放
    else g.scale.setScalar(Math.max(0.001, k));
  }
  const x = ITEMS.xmas;
  if (x && ITEMS.props.winter.visible) {
    x.k = damp(x.k, x.on ? 1 : 0, 6, dt);
    for (let i = 0; i < x.n; i++) x.bulbs.setColorAt(i, _xc.copy(x.cols[i]).multiplyScalar(x.k * (0.55 + 0.45 * Math.sin(time * 2.2 + i * 1.7)) * 2.4));
    x.bulbs.instanceColor.needsUpdate = true;
    x.star.material.color.setRGB(3 * x.k, 2.3 * x.k, 0.9 * x.k);
  }
}
