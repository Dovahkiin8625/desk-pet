// ---------- 天空穹顶：渐变、日月、星空与银河、云、雾 ----------
// 着色器写在 index.html 的 <script type="x-shader"> 里
const SKY_U = {
  uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
  uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
  uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uFogColor: { value: new THREE.Color() },
  uMwNormal: { value: new THREE.Vector3(0.684, -0.725, 0.07).normalize() },      // 银河所在大圆的法线
  uSunDisc: { value: 0 }, uSunGlow: { value: 0 }, uMoon: { value: 0 }, uStars: { value: 0 },
  uTime: { value: 0 }, uCloudCover: { value: 0 }, uFog: { value: 0 }, uFlash: { value: 0 },
};
let sky;

function buildSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: SKY_U,
    vertexShader: document.getElementById('sky-vert').textContent,
    fragmentShader: document.getElementById('sky-frag').textContent,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
  sky.renderOrder = 10;                 // 最后画，只着色没被挡住的像素
  sky.frustumCulled = false; sky.userData.noPick = true;
  scene.add(sky);
}
