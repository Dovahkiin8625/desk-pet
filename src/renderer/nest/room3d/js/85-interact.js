// ---------- 相机控制、拾取与悬停提示 ----------
const VIEW0 = { pos: new THREE.Vector3(0, 1.72, 6.25), target: new THREE.Vector3(0.4, 0.8, 1.3) };
const pickList = [], raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
const pointer = { x: 0, y: 0, inside: false, t: 1 };
const HI_COLOR = new THREE.Color(0xffb45a);
let hover = null, hoverHit = null;

function initCamera() {
  camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 2000);
  camera.position.copy(VIEW0.pos);
  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.copy(VIEW0.target);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 1.6; controls.maxDistance = 5.6;
  controls.minAzimuthAngle = -0.32; controls.maxAzimuthAngle = 0.42;     // 只在屋内空地上方环视
  controls.minPolarAngle = 1.32; controls.maxPolarAngle = 1.66;
  controls.rotateSpeed = 0.5; controls.zoomSpeed = 0.7;
  controls.update();
}

// 兜底：无论如何不让镜头穿出房间
function clampCamera() {
  const p = camera.position;
  const cx = clamp(p.x, ROOM.x0 + 0.35, ROOM.x1 - 0.35), cy = clamp(p.y, 0.5, ROOM.h - 0.4), cz = clamp(p.z, 0.8, ROOM.z1 - 0.5);
  if (cx !== p.x || cy !== p.y || cz !== p.z) { p.set(cx, cy, cz); camera.lookAt(controls.target); }
}

function resetView() {
  tween(camera.position, { x: VIEW0.pos.x, y: VIEW0.pos.y, z: VIEW0.pos.z }, 0.9);
  tween(controls.target, { x: VIEW0.target.x, y: VIEW0.target.y, z: VIEW0.target.z }, 0.9);
}

function isShown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

// 拾取：可互动的网格与挡住它们的家具一起参与，取最近的一个可互动的
function pickAt(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(pickList, false);
  for (const h of hits) {
    if (!isShown(h.object)) continue;
    const info = h.object.userData.ix;
    if (info) return { info, hit: h };
  }
  return null;
}

// 地板：没点着任何可互动的东西时，往地上算一个点
const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let floorPicker = null;

function setFloorPicker(fn) { floorPicker = fn; }

function pickFloor(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (raycaster.ray.direction.y >= -0.02) return null;
  const p = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(FLOOR_PLANE, p)) return null;
  if (p.x < ROOM.x0 || p.x > ROOM.x1 || p.z < ROOM.z0 || p.z > ROOM.z1) return null;
  return p;
}

function highlight(info, on) {
  if (info.onHover) { info.onHover(on, on ? hoverHit : null); return; }
  if (!info.highlight) return;
  for (const m of info.meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (mat.transparent || !mat.emissive) continue;
      if (on) {
        if (!mat.userData.hi) { mat.userData.hi = 1; mat.userData.e0 = mat.emissive.clone(); mat.userData.i0 = mat.emissiveIntensity; }
      } else if (mat.userData.hi) {
        mat.userData.hi = 0; mat.emissive.copy(mat.userData.e0); mat.emissiveIntensity = mat.userData.i0;
      }
    }
  }
}

function setHover(info, hit) {
  if (info === hover) {
    if (info && info.onHover && hit && (!hoverHit || hit.instanceId !== hoverHit.instanceId)) info.onHover(true, hit);
    hoverHit = hit || null;
    return;
  }
  if (hover) highlight(hover, false);
  hover = info; hoverHit = hit || null;
  if (hover) highlight(hover, true);
  const tip = document.getElementById('tip');
  renderer.domElement.style.cursor = hover ? 'pointer' : '';
  tip.classList.toggle('show', !!hover);
  if (hover) tip.textContent = hover.name + ' · ' + hover.hint;
}

function updateHover(dt, time) {
  if (!pointer.inside) return;
  pointer.t += dt;
  if (pointer.t < 0.04) return;
  pointer.t = 0;
  const r = pickAt(pointer.x, pointer.y);
  setHover(r ? r.info : null, r ? r.hit : null);
  if (hover && !hover.onHover && hover.highlight) {
    const k = 0.2 + 0.06 * Math.sin(time * 5);
    for (const m of hover.meshes) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) if (mat.userData.hi) { mat.emissive.copy(mat.userData.e0).lerp(HI_COLOR, k); mat.emissiveIntensity = mat.userData.i0 + 0.4; }
    }
  }
}

function initInteraction() {
  scene.traverse((o) => { if (o.isMesh && !o.userData.noPick) pickList.push(o); });
  const el = renderer.domElement, tip = document.getElementById('tip');
  let downX = 0, downY = 0;
  el.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  el.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true; pointer.t = 1;
    tip.style.transform = 'translate(' + (e.clientX + 16) + 'px,' + (e.clientY + 18) + 'px)';
  });
  el.addEventListener('pointerleave', () => { pointer.inside = false; setHover(null, null); });
  el.addEventListener('pointerup', (e) => {
    // 拖动旋转不算点击。只看位移：机器卡顿时按下与抬起之间可能隔着一帧慢渲染，不能按时长吞掉点击
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const r = pickAt(e.clientX, e.clientY);
    if (r) { r.info.onClick(r.hit); return; }
    if (floorPicker) {
      const p = pickFloor(e.clientX, e.clientY);
      if (p) floorPicker(p);
    }
  });
}

// 供调试与自动化验证：按屏幕坐标点击
function clickAt(x, y) { const r = pickAt(x, y); if (r) { r.info.onClick(r.hit); return r.info.name; } return null; }
