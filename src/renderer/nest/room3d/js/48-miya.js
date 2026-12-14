// ---------- 屋里的 Miya ----------
//
// 她就是桌面那只：画面由宿主从桌宠窗口逐帧投过来，原样贴进场景，
// 不是另做的形象。
//
// 她贴在地板上，家具能挡住她，脚下有影子，点地板她会走过去。
// 点她 = 点桌面那只：这一下会转给真正的宠物窗口。

const MIYA_HEIGHT = 1.55;                              // 她本体的身高（米）
const MIYA_SPEED = 1.15;                               // 走路速度（米/秒）
const MIYA_HOME = { x: -0.55, z: 3.05 };               // 进屋时站的地方

const Miya = {
  group: null,
  plane: null,
  shadow: null,
  visible: false,
  state: 'hidden',            // hidden | idle | walk
  target: null,
  // 画面布局：窗口宽高比，以及她本体在画面里的比例（左上角原点）。
  layout: null,
  canvas: null,
  ctx: null,
  texture: null,
  frame: null,                // 复用的 ImageData
  hasFrame: false,
};

/**
 * 画面合成的出口。
 *
 * 她不在主场景里画：最后一遍再贴回屏幕，跳过屋里的调色与色调映射，
 * 像素才与桌面上完全一致。深度用的是屋里那一遍的深度缓冲，
 * 所以家具照样挡得住她。
 */
const miyaComposite = {
  pass: null,
  // 合成那一遍真正生效的 uniform 表：ShaderPass 建好后指过去
  //（它会把传进去的 uniform 克隆一份，写原来那份不会生效）。
  uniforms: null,
  shader: {
    uniforms: {
      tDiffuse: { value: null },
      tMiya: { value: null },
      tDepth: { value: null },
      uRect: { value: new THREE.Vector4(0, 0, 0, 0) },
      uDepth: { value: 1 },
      uOn: { value: 0 },
    },
    vertexShader:
      'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform sampler2D tMiya;',
      'uniform sampler2D tDepth;',
      'uniform vec4 uRect;',
      'uniform float uDepth;',
      'uniform float uOn;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec4 base = texture2D(tDiffuse, vUv);',
      '  if (uOn > 0.5) {',
      '    vec2 p = vUv;',
      '    if (p.x >= uRect.x && p.x <= uRect.z && p.y >= uRect.y && p.y <= uRect.w) {',
      '      vec2 uv = vec2((p.x - uRect.x) / max(1e-5, uRect.z - uRect.x), (p.y - uRect.y) / max(1e-5, uRect.w - uRect.y));',
      '      vec4 c = texture2D(tMiya, uv);',
      '      float d = texture2D(tDepth, p).r;',
      '      if (c.a > 0.004 && d > uDepth - 0.0006) base.rgb = mix(base.rgb, c.rgb, c.a);',
      '    }',
      '  }',
      '  gl_FragColor = base;',
      '}',
    ].join('\n'),
  },
};

/* ---------- 与宿主（小窝页）对话 ---------- */

/** 场景里要宿主做点什么：打开一个插件之类的。 */
function postToParent(payload) {
  try {
    window.parent.postMessage(payload, '*');
  } catch {
    /* 没有父页面（单独打开场景）时无所谓 */
  }
}

/* ---------- 她身上的画面 ---------- */

/** 画面尺寸或本体位置到了：记下比例，把她摆到该在的大小和落点。 */
function miyaSetStreamInfo(info) {
  const width = Number(info?.width) || 0;
  const height = Number(info?.height) || 0;
  if (!width || !height) return;
  const rect = info.visibleRect;
  const hasRect = rect && rect.width > 0 && rect.height > 0;
  const layout = {
    aspect: width / height,
    // 没有量到本体就按整块画面算：她至少不会被摆成一个点。
    vx: hasRect ? rect.x / width : 0,
    vy: hasRect ? rect.y / height : 0,
    vw: hasRect ? rect.width / width : 1,
    vh: hasRect ? rect.height / height : 1,
  };
  Miya.layout = layout;
  miyaResizeCanvas(width, height);
  miyaPlace();
}

/**
 * 给两块 ping-pong 缓冲各挂一张深度纹理。
 *
 * 场景每帧画进哪一块由帧数奇偶决定，最后一遍要读的正是那块的深度：
 * 两块都备着，读的时候取当前 readBuffer 的那张。
 */
function miyaResizeDepth() {
  if (!composer) return;
  const pr = renderer.getPixelRatio();
  const width = Math.max(1, Math.round(window.innerWidth * pr));
  const height = Math.max(1, Math.round(window.innerHeight * pr));
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    const old = rt.depthTexture;
    if (old && old.image.width === width && old.image.height === height) continue;
    rt.depthTexture = new THREE.DepthTexture(width, height);
    old?.dispose();
  }
}

/** 画布按画面的真实像素尺寸建：一像素对一像素，缩放交给 3D。 */
function miyaResizeCanvas(width, height) {
  if (Miya.canvas && Miya.canvas.width === width && Miya.canvas.height === height) return;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  Miya.canvas = canvas;
  Miya.ctx = canvas.getContext('2d');
  Miya.frame = null;
  if (Miya.texture) Miya.texture.dispose();
  const texture = new THREE.CanvasTexture(canvas);
  // 画面本来就是屏幕上看到的颜色（sRGB 字节）：最后一遍原样贴回去，
  // 不能再让 GPU 解码一次，否则她会整体变暗。
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  Miya.texture = texture;
  if (miyaComposite.uniforms) miyaComposite.uniforms.tMiya.value = texture;
}

/** 一帧到了：把 BGRA 位图画进画布，再让纹理重上一遍。 */
function miyaDrawFrame(frame) {
  if (!frame?.bitmap) return;
  const width = Number(frame.width) || 0;
  const height = Number(frame.height) || 0;
  if (!width || !height) return;
  if (!Miya.canvas || Miya.canvas.width !== width || Miya.canvas.height !== height) {
    // 窗口尺寸变了（缩放之类）：按旧的比例重新摆一次。
    miyaResizeCanvas(width, height);
    if (Miya.layout) Miya.layout.aspect = width / height;
    miyaPlace();
  }
  const bmp = frame.bitmap;
  if (!Miya.frame || Miya.frame.width !== width || Miya.frame.height !== height) {
    Miya.frame = Miya.ctx.createImageData(width, height);
  }
  const out = Miya.frame.data;
  // 原始位图是 BGRA；画布要 RGBA。
  for (let i = 0, n = width * height * 4; i < n; i += 4) {
    out[i] = bmp[i + 2];
    out[i + 1] = bmp[i + 1];
    out[i + 2] = bmp[i];
    out[i + 3] = bmp[i + 3];
  }
  Miya.ctx.putImageData(Miya.frame, 0, 0);
  Miya.texture.needsUpdate = true;
  Miya.hasFrame = true;
}

/** 把她摆到世界里：她本体多高，画面就按比例多大。 */
function miyaPlace() {
  const L = Miya.layout;
  if (!L || !Miya.plane) return;
  const planeH = MIYA_HEIGHT / L.vh;
  const planeW = planeH * L.aspect;
  Miya.plane.scale.set(planeW, planeH, 1);
  Miya.plane.position.set(
    -planeW * (L.vx + L.vw / 2 - 0.5),
    planeH * (L.vy + L.vh - 0.5),
    0,
  );
}

/* ---------- 她的行为 ---------- */

/** 她出场：站在门口那块地板上。 */
function miyaShow(at) {
  if (!Miya.group) return;
  Miya.visible = true;
  Miya.group.visible = true;
  Miya.state = 'idle';
  const p = at || MIYA_HOME;
  Miya.group.position.set(p.x, 0, p.z);
  Miya.target = null;
  miyaPlace();
}

/** 她回桌面：场景里就别留人了。 */
function miyaHide() {
  Miya.visible = false;
  Miya.state = 'hidden';
  Miya.target = null;
  if (Miya.group) Miya.group.visible = false;
  if (miyaComposite.uniforms) miyaComposite.uniforms.uOn.value = 0;
}

/** 点地板：她走过去。 */
function miyaWalkTo(point) {
  if (!Miya.visible || !point) return;
  const x = clamp(point.x, ROOM.x0 + 0.45, ROOM.x1 - 0.45);
  const z = clamp(point.z, ROOM.z0 + 0.45, ROOM.z1 - 0.45);
  Miya.target = { x, z };
  Miya.state = 'walk';
}

/** 点了她：把这一下转给桌面那只。 */
function miyaTap(uv) {
  if (!Miya.visible || !uv) return;
  postToParent({ type: 'miya-input', kind: 'click', nx: uv.x, ny: 1 - uv.y });
}

/** 每帧推进。 */
function updateMiya(dt) {
  if (!Miya.visible || !Miya.group) return;

  if (Miya.state === 'walk' && Miya.target) {
    const dx = Miya.target.x - Miya.group.position.x;
    const dz = Miya.target.z - Miya.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      Miya.group.position.x = Miya.target.x;
      Miya.group.position.z = Miya.target.z;
      Miya.target = null;
      Miya.state = 'idle';
    } else {
      const step = Math.min(dist, MIYA_SPEED * dt);
      Miya.group.position.x += (dx / dist) * step;
      Miya.group.position.z += (dz / dist) * step;
    }
  }

  // 她是平面的：永远正对镜头，绕自己的脚转，走动时也不会变成侧片。
  Miya.group.rotation.y = Math.atan2(
    camera.position.x - Miya.group.position.x,
    camera.position.z - Miya.group.position.z,
  );

  // 影子跟着她：贴在地上，跟着地面的光走。
  if (Miya.shadow) {
    Miya.shadow.position.set(0, 0.014, 0);
    const s = Miya.state === 'walk' ? 1 : 0.94;
    Miya.shadow.scale.set(s, s, 1);
  }

  miyaUpdateComposite();
}

/** 把她在屏幕上的矩形与深度交给最后一遍合成。 */
function miyaUpdateComposite() {
  const u = miyaComposite.uniforms;
  if (!u) return;
  if (!Miya.hasFrame || !Miya.plane) {
    u.uOn.value = 0;
    return;
  }
  const corners = [
    [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5],
  ];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const p = new THREE.Vector3();
  for (const [cx, cy] of corners) {
    p.set(cx, cy, 0);
    Miya.plane.localToWorld(p);
    p.project(camera);
    const sx = p.x * 0.5 + 0.5;
    const sy = p.y * 0.5 + 0.5;
    if (sx < x0) x0 = sx;
    if (sx > x1) x1 = sx;
    if (sy < y0) y0 = sy;
    if (sy > y1) y1 = sy;
  }
  p.set(0, 0, 0);
  Miya.plane.localToWorld(p);
  p.project(camera);
  u.uRect.value.set(x0, y0, x1, y1);
  u.uDepth.value = p.z * 0.5 + 0.5;
  u.uOn.value = 1;
}

/* ---------- 建她 ---------- */

function buildMiya() {
  const g = new THREE.Group();
  g.name = 'miya';
  g.visible = false;

  // 这一块只用来拾取（点她），不参与画面：她的像素在最后一遍合成里贴。
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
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

  // 点她：这一下转给桌面那只。
  interactive(plane, 'Miya', '点点她', (hit) => miyaTap(hit?.uv), { highlight: false });
}

/* ---------- 宿主给的东西 ---------- */

/** 她在不在屋里。 */
function miyaSetVisible(on, at) {
  if (on) miyaShow(at);
  else miyaHide();
}

/** 宿主把消息递进来。 */
function miyaOnMessage(data) {
  if (!data || typeof data !== 'object') return;
  if (data.type === 'miya-stream-info') miyaSetStreamInfo(data);
  else if (data.type === 'miya-frame') miyaDrawFrame(data);
  else if (data.type === 'miya-visible') miyaSetVisible(Boolean(data.on), data.at);
}
