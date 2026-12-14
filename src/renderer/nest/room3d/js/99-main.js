// ---------- 启动、渲染循环 ----------
let lastT = 0, time = 0;

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  miyaResizeDepth();
  camera.aspect = w / h;
  // 画面变窄时加大视角，保持横向视野
  camera.fov = clamp(2 * Math.atan(Math.tan(20 * DEG) * 1.6 / camera.aspect) / DEG, 34, 78);
  camera.updateProjectionMatrix();
}

function frame(dt) {
  updateTweens(dt);
  updateEnv(dt, time);
  updateItems(dt, time);
  updateFallers(dt, time, cur.w);
  updateRiver(time);
  updateGrass(time);
  updateTrees(dt, time);
  updateExtras(dt, time);
  updateMiya(dt);
  controls.update();
  clampCamera();
  updateHover(dt, time);
  if (shadowsDirty > 0) { renderer.shadowMap.needsUpdate = true; shadowsDirty--; }
  // 这一帧的场景画进哪块缓冲，就取哪块的深度：最后贴她的时候要用。
  if (miyaComposite.uniforms && composer.readBuffer?.depthTexture) {
    miyaComposite.uniforms.tDepth.value = composer.readBuffer.depthTexture;
  }
  composer.render(dt);
  syncClock();
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  time += dt;
  frame(dt);
}

function showError(e) {
  const el = document.getElementById('error');
  el.textContent = '场景初始化失败：' + (e && e.message ? e.message : e) + '。请使用支持 WebGL2 的现代浏览器（Chrome / Edge / Firefox / Safari）。';
  el.classList.add('show');
  document.getElementById('loading').classList.add('hide');
  console.error(e && e.stack ? e.stack : String(e));
}

// 后期调色：提饱和、暖高光冷暗部、轻微暗角与纸纹颗粒，让画面更接近手绘背景
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.16 }, uContrast: { value: 1.05 }, uVig: { value: 0.3 }, uGrain: { value: 0.035 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: document.getElementById('grade-frag').textContent,
};

function init() {
  const canvas = document.getElementById('scene');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;        // 只在场景变化时重算阴影

  initMaterials(Math.min(16, renderer.capabilities.getMaxAnisotropy()));
  initCamera();
  ITEMS.room = buildRoom();
  scene.add(ITEMS.room.group);
  buildFurniture();
  buildOutdoor();
  buildSky();
  buildWeather();
  buildMiya();
  initLights();
  parseHash();

  // 后期：辉光 → 调色 → 输出。不传自定义 HDR 离屏目标，避免不同 GPU 在 HalfFloat 多采样/帧缓冲上把暗部边缘压成黑刺；
  // 若浏览器不支持默认组合，EffectComposer 会自动回退。
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  composer = new THREE.EffectComposer(renderer);
  composer.addPass(new THREE.RenderPass(scene, camera));
  composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.5, 1.25));
  const gradePass = new THREE.ShaderPass(GRADE);
  // 调色只写字，不碰深度：深度要留给最后一遍判断她有没有被家具挡住。
  gradePass.material.depthTest = false;
  gradePass.material.depthWrite = false;
  composer.addPass(gradePass);
  const outputPass = new THREE.OutputPass();
  outputPass.material.depthTest = false;
  outputPass.material.depthWrite = false;
  composer.addPass(outputPass);
  // 她最后上屏：不进屋里的调色与色调映射，像素与桌面上一致。
  miyaComposite.pass = new THREE.ShaderPass(miyaComposite.shader);
  miyaComposite.pass.material.depthTest = false;
  miyaComposite.pass.material.depthWrite = false;
  miyaComposite.uniforms = miyaComposite.pass.uniforms;
  if (Miya.texture) miyaComposite.uniforms.tMiya.value = Miya.texture;
  composer.addPass(miyaComposite.pass);
  onResize();

  initInteraction();
  setFloorPicker((p) => miyaWalkTo(p));
  initUI();
  window.addEventListener('resize', onResize);
  window.addEventListener('message', (e) => { miyaOnMessage(e.data); nestOnMessage(e.data); });

  settle();
  frame(0);
  document.getElementById('loading').classList.add('hide');
  window.LivingRoom.ready = true;
  lastT = performance.now();
  requestAnimationFrame(animate);
}

// 调试：不渲染，直接把模拟推进若干秒（自动化验证用）
function advance(sec, step = 1 / 60) {
  for (let t = 0; t < sec; t += step) {
    time += step;
    updateTweens(step); updateEnv(step, time); updateItems(step, time);
    updateFallers(step, time, cur.w); updateRiver(time); updateGrass(time); updateTrees(step, time); updateExtras(step, time); updateMiya(step); updateHover(step, time);
  }
  scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);      // 拾取用的是世界矩阵，不渲染时也要跟上
}

// 对外接口：调试与自动化验证用
window.LivingRoom = {
  ready: false, state, cur, settle, advance, resetView, clickAt, timePreset, scene, interactables, ITEMS,
  miya: Miya, miyaShow, miyaHide, miyaWalkTo, miyaSetVisible,
  names: () => interactables.map((i) => i.name),
  setSeason: (s) => { state.season = s; syncUI(); },
  setWeather: (w) => { state.weather = w; syncUI(); },
  setHour: (h) => { state.hour = h; state.hourTarget = null; cur.hour = h; syncUI(); },
  camera: () => camera, controls: () => controls, renderer: () => renderer,
};

try { init(); } catch (e) { showError(e); }
