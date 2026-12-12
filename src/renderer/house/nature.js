/**
 * 窗外的 3D 自然景观。
 *
 * 窗外不是一张片子，是一个真的 3D 场景：远山一层层退到雾里，
 * 近处的林子有树，夜里有月亮有萤火虫，白天有云在飘。
 *
 * 关键是**几个房间可以共用同一片风景**：
 * 每扇窗是同一个场景里的一台摄影机，镜头放在不同的位置与角度，
 * 横向拼成横条时，窗外是一条连得上的山河，不是每间房各看各的。
 */
import * as THREE from 'three';

/** 随机数：固定种子，每次打开都是同一片风景。 */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 一维噪声：几层正弦叠起来，当山脊的起伏用。 */
function ridgeNoise(seed) {
  const rand = rng(seed);
  const waves = [];
  for (let i = 0; i < 4; i++) {
    waves.push({ f: 1 + rand() * 5, p: rand() * 6.28, a: 1 / (i + 1) });
  }
  return (t) => {
    let v = 0;
    let sum = 0;
    for (const w of waves) {
      v += Math.sin(t * w.f * 6.28 + w.p) * w.a;
      sum += w.a;
    }
    return (v / sum) * 0.5 + 0.5;
  };
}

/** 天空：程序画的渐变，底下压一层云带。 */
function skyTexture(night, seed) {
  const w = 64;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  if (night) {
    grad.addColorStop(0, '#04060e');
    grad.addColorStop(0.42, '#0d1730');
    grad.addColorStop(0.68, '#1f2c4c');
    grad.addColorStop(0.86, '#33405e');
    grad.addColorStop(1, '#4a4f6a');
  } else {
    grad.addColorStop(0, '#2a6ec0');
    grad.addColorStop(0.42, '#6ba3dc');
    grad.addColorStop(0.72, '#b6d3ea');
    grad.addColorStop(0.9, '#e2dfc8');
    grad.addColorStop(1, '#f0dcb4');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  const rand = rng(seed);
  for (let i = 0; i < 46; i++) {
    const y = h * (0.3 + rand() * 0.55);
    const alpha = 0.05 + rand() * 0.14;
    g.fillStyle = night ? `rgba(120,134,176,${alpha})` : `rgba(255,255,255,${alpha})`;
    g.beginPath();
    g.ellipse(rand() * w, y, 6 + rand() * 20, 1.2 + rand() * 3.4, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 一团光晕：月亮、太阳、萤火虫都靠它。 */
function glowTexture(color = '255,236,190') {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, `rgba(${color},1)`);
  grad.addColorStop(0.22, `rgba(${color},0.5)`);
  grad.addColorStop(0.55, `rgba(${color},0.12)`);
  grad.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 一层远山：一条带山脊的幕，顶上是山棱，底下拖到雾里。
 *
 * 靠一层层不同深度的幕拉开纵深，镜头一动就有视差。
 */
function ridgeLayer(width, height, base, seed, topColor, bottomColor) {
  const segs = 120;
  const noise = ridgeNoise(seed);
  const pos = [];
  const col = [];
  const idx = [];
  const cTop = new THREE.Color(topColor);
  const cBot = new THREE.Color(bottomColor);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = (t - 0.5) * width;
    // 山脊：起伏再叠几个尖峰。
    let h = base + height * (0.25 + 0.75 * noise(t));
    const peak = Math.pow(noise(t * 2.7 + 11.3), 3);
    h += height * 0.55 * peak;
    pos.push(x, h, 0);
    col.push(cTop.r, cTop.g, cTop.b);
    pos.push(x, base - 260, 0);
    col.push(cBot.r, cBot.g, cBot.b);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  }));
  return mesh;
}

/** 起伏的草地：一张被推挤过的平面。 */
function hillsGeometry(size, seed) {
  const geo = new THREE.PlaneGeometry(size, size, 90, 90);
  geo.rotateX(-Math.PI / 2);
  const noise = ridgeNoise(seed);
  const noise2 = ridgeNoise(seed + 17);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / size;
    const z = pos.getZ(i) / size;
    const h = (noise(x * 2 + 0.5) * 26 + noise2(z * 2 + 0.5) * 22 - 22);
    pos.setY(i, h);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 一片树林：低多边形的针叶树，一根一根摆进去。 */
function forest(count, seed, area, night) {
  const rand = rng(seed);
  const geo = new THREE.ConeGeometry(1, 1, 6, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshLambertMaterial({
    color: night ? 0x24442f : 0x3d7040,
    flatShading: true,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * area;
    const z = -60 - rand() * area * 0.7;
    const h = 9 + rand() * 16;
    const w = h * (0.24 + rand() * 0.16);
    v.set(x, -14 + rand() * 8, z);
    s.set(w, h, w);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
    m.compose(v, q, s);
    mesh.setMatrixAt(i, m);
    const k = 0.72 + rand() * 0.5;
    color.setRGB(k * (night ? 0.7 : 1), k, k * (night ? 0.75 : 0.9));
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/** 一条软软的雾带。 */
function mistTexture() {
  const w = 256;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Nature3D {
  /**
   * @param {number} width  渲染出来的画面宽（像素，跟窗洞同宽）
   * @param {number} height 渲染出来的画面高
   */
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.ok = false;
    this.clock = 0;
    this.period = 'night';

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      return;
    }
    if (!this.renderer.getContext()) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.glowTex = glowTexture();
    this.moonGlowTex = glowTexture('214,232,255');
    this.flyGlowTex = glowTexture('210,255,150');

    this.buildSky();
    this.buildLand();
    this.buildLife();
    this.buildCameras();

    this.ok = true;
  }

  // ------------------------------------------------------------ 天空

  buildSky() {
    this.skyTex = { night: skyTexture(true, 3), day: skyTexture(false, 3) };
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTex.night,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 24), this.skyMat));

    // 星。
    const rand = rng(555);
    const count = 600;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = rand() * 0.75;
      const r = 2000;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r * 0.9 + 120;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xdfe8ff,
      size: 3.2,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    }));
    this.scene.add(this.stars);

    // 月亮。
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.moonGlowTex,
      color: 0xdfe9ff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }));
    this.moon.position.set(420, 520, -1500);
    this.moon.scale.set(280, 280, 1);
    this.scene.add(this.moon);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(42, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4f7ff, fog: false }),
    );
    disc.position.copy(this.moon.position);
    disc.position.z += 2;
    this.scene.add(disc);
    this.moonDisc = disc;

    // 太阳（白天）。
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xfff1cc,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }));
    this.sunSprite.position.set(-520, 460, -1600);
    this.sunSprite.scale.set(300, 300, 1);
    this.scene.add(this.sunSprite);

    // 云：软贴片，慢慢飘。
    this.clouds = [];
    const rand2 = rng(909);
    for (let i = 0; i < 20; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        fog: false,
      }));
      sprite.position.set((rand2() - 0.5) * 2200, 260 + rand2() * 420, -700 - rand2() * 1200);
      const s = 260 + rand2() * 460;
      sprite.scale.set(s, s * 0.4, 1);
      this.scene.add(sprite);
      this.clouds.push({ sprite, speed: 5 + rand2() * 12 });
    }

    // 光。
    this.hemi = new THREE.HemisphereLight(0x9ab4e0, 0x1b2416, 0.6);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffe2b4, 0);
    this.sun.position.set(-400, 500, 200);
    this.scene.add(this.sun);

    // 月光：冷的一层，山与林子才有形。
    this.moonLight = new THREE.DirectionalLight(0x9fc0f0, 0);
    this.moonLight.position.set(420, 520, -800);
    this.scene.add(this.moonLight);
  }

  // ------------------------------------------------------------ 地

  buildLand() {
    // 远处的山：三层，越远越淡。
    const layers = [
      { z: -1250, w: 4200, h: 320, base: 40, top: 0x8fa3c4, bottom: 0x6d7fa4, seed: 3 },
      { z: -900, w: 3200, h: 260, base: 20, top: 0x6b7c9c, bottom: 0x4c5a7a, seed: 8 },
      { z: -640, w: 2400, h: 200, base: 0, top: 0x44536e, bottom: 0x2c374b, seed: 15 },
    ];
    this.ridges = layers.map((l) => {
      const mesh = ridgeLayer(l.w, l.h, l.base, l.seed, l.top, l.bottom);
      mesh.position.z = l.z;
      this.scene.add(mesh);
      return mesh;
    });

    // 近处的山：真的锥体，不是幕，镜头一动山峰会错开。
    this.peaks = new THREE.Group();
    const rand2 = rng(2024);
    for (let i = 0; i < 9; i++) {
      const h = 90 + rand2() * 150;
      const r = h * (0.45 + rand2() * 0.35);
      const geo = new THREE.ConeGeometry(r, h, 5 + Math.floor(rand2() * 3), 1);
      const mat = new THREE.MeshLambertMaterial({
        color: 0x8fa3c4,
        flatShading: true,
      });
      const peak = new THREE.Mesh(geo, mat);
      peak.position.set((rand2() - 0.5) * 1500, h / 2 - 30, -430 - rand2() * 260);
      peak.rotation.y = rand2() * 6.28;
      this.peaks.add(peak);
    }
    this.scene.add(this.peaks);

    // 山脚下的湖。
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(2600, 1600),
      new THREE.MeshStandardMaterial({
        color: 0x1d2c44,
        roughness: 0.18,
        metalness: 0.65,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -12, -700);
    this.scene.add(water);
    this.water = water;

    // 月光落在水上的一条路。
    this.glitter = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0x9fb8e8,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    this.glitter.position.set(420, -10, -620);
    this.glitter.scale.set(150, 420, 1);
    this.scene.add(this.glitter);

    // 水面上的雾：把远近两层分开。
    this.mist = new THREE.Mesh(
      new THREE.PlaneGeometry(3000, 260),
      new THREE.MeshBasicMaterial({
        map: mistTexture(),
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
    this.mist.position.set(0, 26, -520);
    this.scene.add(this.mist);

    // 近处的草地。
    this.hills = new THREE.Mesh(
      hillsGeometry(1400, 41),
      new THREE.MeshLambertMaterial({ color: 0x5c8a4e, flatShading: true }),
    );
    this.hills.position.set(0, -26, -120);
    this.scene.add(this.hills);

    // 岸边的树。
    this.forest = forest(220, 77, 900, false);
    this.scene.add(this.forest);
  }

  // ------------------------------------------------------------ 活物

  buildLife() {
    // 萤火虫（夜里）。
    const rand = rng(313);
    const count = 160;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 700;
      pos[i * 3 + 1] = -20 + rand() * 90;
      pos[i * 3 + 2] = -80 - rand() * 500;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.fireflies = new THREE.Points(geo, new THREE.PointsMaterial({
      map: this.flyGlowTex,
      color: 0xd6ffa0,
      size: 7,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.scene.add(this.fireflies);
    this.fireflyBase = pos.slice();

    // 飞鸟：白天，三只，慢慢掠过。
    this.birds = [];
    const birdGeo = new THREE.BufferGeometry();
    birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      -1, 0, 0, 0, 0.35, 0, 1, 0, 0,
    ], 3));
    birdGeo.computeVertexNormals();
    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Mesh(birdGeo, new THREE.MeshBasicMaterial({
        color: 0x3a3a44,
        side: THREE.DoubleSide,
        fog: false,
      }));
      bird.position.set(-900 + i * 120, 180 + i * 40, -600 - i * 60);
      bird.scale.setScalar(3 + i * 0.4);
      this.scene.add(bird);
      this.birds.push({ mesh: bird, speed: 26 + i * 4 });
    }
  }

  /**
   * 每扇窗一台摄影机。
   *
   * 同一个场景，几台镜头放在不同的地方——
   * 房间横向拼起来时，窗外是连着的一片山河。
   */
  buildCameras() {
    this.cameras = [
      { pos: new THREE.Vector3(0, 40, 60), look: new THREE.Vector3(20, 52, -700) },
      { pos: new THREE.Vector3(220, 52, 20), look: new THREE.Vector3(-160, 60, -820) },
      { pos: new THREE.Vector3(-240, 34, 40), look: new THREE.Vector3(260, 46, -640) },
    ];
    this.cameras.forEach((c, i) => {
      c.cam = new THREE.PerspectiveCamera(44, this.width / this.height, 1, 6000);
      c.base = c.pos.clone();
      c.look0 = c.look.clone();
      c.phase = i * 1.7;
    });
    this.view = 0;
  }

  /** 换时段：白天与夜里是两套光、两套天空。 */
  setPeriod(period) {
    this.period = period;
    if (!this.ok) return;
    const night = period !== 'day';
    this.skyMat.map = night ? this.skyTex.night : this.skyTex.day;
    this.skyMat.needsUpdate = true;
    this.hemi.intensity = night ? 0.55 : 1.25;
    this.hemi.color.setHex(night ? 0x8ea6d8 : 0xd2e6ff);
    this.hemi.groundColor.setHex(night ? 0x141a12 : 0x4e6a3c);
    this.sun.intensity = night ? 0 : 1.7;
    this.moonLight.intensity = night ? 0.75 : 0;
    this.stars.visible = night;
    this.moon.visible = night;
    this.moonDisc.visible = night;
    this.sunSprite.visible = !night;
    this.fireflies.visible = night;
    this.birds.forEach((b) => { b.mesh.visible = !night; });
    this.clouds.forEach((c) => { c.sprite.visible = true; });
    this.forest.material.color.setHex(night ? 0x24442f : 0x3d7040);
    this.hills.material.color.setHex(night ? 0x2b4a32 : 0x5c8a4e);
    this.peaks.children.forEach((p) => {
      p.material.color.setHex(night ? 0x3d4c68 : 0x93a7c6);
    });
    this.mist.material.opacity = night ? 0.7 : 0.45;
    this.water.material.color.setHex(night ? 0x1b2c4c : 0x4b7fa0);
    this.glitter.visible = night;
    this.mist.material.color.setHex(night ? 0x6f7f9e : 0xdfe8f0);
    this.scene.fog = new THREE.FogExp2(night ? 0x1c2740 : 0xc6d8e6, night ? 0.00075 : 0.0009);
  }

  /** 换到第几扇窗（横条里的第几间房）。 */
  setView(index) {
    this.view = index % this.cameras.length;
  }

  update(dt) {
    if (!this.ok) return;
    this.clock += dt;
    const t = this.clock;
    const night = this.period !== 'day';

    // 镜头：很慢地横移，远处几层山就有了视差。
    const c = this.cameras[this.view];
    c.cam.position.set(
      c.base.x + Math.sin(t * 0.035 + c.phase) * 34,
      c.base.y + Math.sin(t * 0.06 + c.phase) * 3,
      c.base.z + Math.cos(t * 0.028 + c.phase) * 16,
    );
    c.cam.lookAt(c.look0.x + Math.sin(t * 0.04 + c.phase) * 18, c.look0.y, c.look0.z);

    // 云飘。
    for (const cl of this.clouds) {
      cl.sprite.position.x += cl.speed * dt;
      if (cl.sprite.position.x > 1400) cl.sprite.position.x = -1400;
    }

    // 萤火虫一亮一暗，还乱飘。
    if (night) {
      const arr = this.fireflies.geometry.attributes.position.array;
      for (let i = 0; i < arr.length / 3; i++) {
        const ph = i * 1.7;
        arr[i * 3] = this.fireflyBase[i * 3] + Math.sin(t * 0.5 + ph) * 26;
        arr[i * 3 + 1] = this.fireflyBase[i * 3 + 1] + Math.sin(t * 0.7 + ph * 1.3) * 12;
        arr[i * 3 + 2] = this.fireflyBase[i * 3 + 2] + Math.cos(t * 0.4 + ph) * 18;
      }
      this.fireflies.geometry.attributes.position.needsUpdate = true;
      this.fireflies.material.opacity = 0.55 + 0.35 * Math.sin(t * 1.6);
    }

    // 鸟飞过。
    if (!night) {
      for (const b of this.birds) {
        b.mesh.position.x += b.speed * dt;
        b.mesh.position.y += Math.sin(t * 1.4 + b.speed) * 0.6;
        if (b.mesh.position.x > 1100) b.mesh.position.x = -1100;
      }
    }
  }

  /** 渲染并贴到画布上。 */
  draw(ctx, x, y, w, h) {
    if (!this.ok) return false;
    this.renderer.render(this.scene, this.cameras[this.view].cam);
    ctx.drawImage(this.renderer.domElement, x, y, w, h);
    return true;
  }
}
