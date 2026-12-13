// ---------- 天气粒子：雨丝、雪花（着色器在 index.html 里） ----------
const WX = { rain: null, snow: null };
const WX_BOX = { min: new THREE.Vector3(-14, -1, -22), size: new THREE.Vector3(28, 11, 28.5) };

function buildWeather() {
  // 雨：每滴是一条面向镜头的细长四边形
  const NR = 9000, quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const off = new Float32Array(NR * 3), rnd = new Float32Array(NR * 2);
  for (let i = 0; i < NR; i++) { off[i * 3] = rng(); off[i * 3 + 1] = rng(); off[i * 3 + 2] = rng(); rnd[i * 2] = rng(); rnd[i * 2 + 1] = rng(); }
  quad.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
  quad.setAttribute('aRand', new THREE.InstancedBufferAttribute(rnd, 2));
  quad.instanceCount = NR;
  const rainMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uWind: { value: 0 }, uColor: { value: new THREE.Color(0.6, 0.68, 0.8) }, uOpacity: { value: 0.42 }, uBoxMin: { value: WX_BOX.min }, uBoxSize: { value: WX_BOX.size } },
    vertexShader: document.getElementById('rain-vert').textContent,
    fragmentShader: document.getElementById('rain-frag').textContent,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const rain = new THREE.Mesh(quad, rainMat);
  rain.frustumCulled = false; rain.visible = false; rain.userData.noPick = true; rain.renderOrder = 5;
  scene.add(rain);
  WX.rain = { mesh: rain, mat: rainMat };

  // 雪：圆点
  const NS = 6000, sp = new Float32Array(NS * 3), sr = new Float32Array(NS * 2);
  for (let i = 0; i < NS; i++) { sp[i * 3] = rng(); sp[i * 3 + 1] = rng(); sp[i * 3 + 2] = rng(); sr[i * 2] = rng(); sr[i * 2 + 1] = rng(); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('aRand', new THREE.BufferAttribute(sr, 2));
  const snowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uWind: { value: 0 }, uColor: { value: new THREE.Color(0.9, 0.93, 1) }, uSize: { value: 40 }, uBoxMin: { value: WX_BOX.min }, uBoxSize: { value: WX_BOX.size } },
    vertexShader: document.getElementById('snow-vert').textContent,
    fragmentShader: document.getElementById('snow-frag').textContent,
    transparent: true, depthWrite: false,
  });
  const snow = new THREE.Points(sg, snowMat);
  snow.frustumCulled = false; snow.visible = false; snow.userData.noPick = true; snow.renderOrder = 5;
  scene.add(snow);
  WX.snow = { mesh: snow, mat: snowMat };
}
