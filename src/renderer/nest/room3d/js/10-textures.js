// ---------- 程序化纹理：全部用 Canvas 现画，不依赖外部图片 ----------

function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  // 强制用软件画布：显卡加速的 2D 画布在部分显卡上会漏画被裁剪的木纹与木板，
  // 漏画的地方留着透明黑，贴到模型上就成了地板、天花板、桌椅上的黑毛刺。
  c.getContext('2d', { willReadFrequently: true });
  return c;
}

// 手动生成 mip 链：不让显卡去 generateMipmap（个别显卡对 sRGB 画布贴图生成的 mip 是黑的，
// 远处或斜着看时就会取到一层黑）
function mipChain(c) {
  const out = [c];
  let w = c.width, h = c.height, prev = c;
  while (w > 1 || h > 1) {
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    const t = makeCanvas(w, h), g = t.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(prev, 0, 0, w, h);
    out.push(t); prev = t;
  }
  return out;
}

function canvasTexture(c, opts = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = opts.aniso || 1;
  t.mipmaps = mipChain(c);
  return t;
}

function addPixelNoise(g, w, h, amp, r) {
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 2 * amp;
    d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255);
  }
  g.putImageData(img, 0, 0);
}

// 由颜色图按相对亮度生成凹凸图（暗处为凹）
function bumpCanvas(src, contrast, blur = 8) {
  const w = src.width, h = src.height, c = makeCanvas(w, h), g = c.getContext('2d');
  // 先缩小再放大：把木板缝这类硬边抹成缓坡。凹凸贴图靠屏幕空间导数算坡度，
  // 硬边的梯度在斜视角下会爆掉，木地板上就会浮出一层黑色毛刺。
  const tmp = makeCanvas(Math.max(2, w >> blur), Math.max(2, h >> blur)), tg = tmp.getContext('2d');
  tg.imageSmoothingEnabled = true; tg.drawImage(src, 0, 0, tmp.width, tmp.height);
  g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h), d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  const mean = sum / (d.length / 4) / 255;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    const v = clamp((l - mean) * contrast + 0.5) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// 木地板：木板沿画布 Y 方向延伸，可无缝平铺
function makePlankCanvas(size, planks, seed, base) {
  const c = makeCanvas(size, size), g = c.getContext('2d'), r = makeRng(seed);
  // 木板边界一律取整：整数矩形不会留下半透明的抗锯齿边，画布上每个像素都是不透明的
  const xs = [];
  for (let i = 0; i <= planks; i++) xs.push(Math.round(i * size / planks));
  for (let i = 0; i < planks; i++) {
    const x0 = xs[i], pw = xs[i + 1] - x0;
    // 每列木板分成两段，接缝错开
    const j1 = Math.round(r() * size), j2 = Math.round((j1 + size * (0.3 + r() * 0.4)) % size);
    const lo = Math.min(j1, j2), hi = Math.max(j1, j2);
    for (const seg of [[lo, hi], [hi, lo + size]]) {
      const ya = seg[0], yb = seg[1], span = yb - ya;
      const tone = 0.76 + r() * 0.4, warm = (r() - 0.5) * 18;
      const col = 'rgb(' + Math.round(base[0] * tone + warm) + ',' + Math.round(base[1] * tone) + ',' + Math.round(base[2] * tone - warm * 0.6) + ')';
      // 这一段的木纹与木节先定好，偏移 ±size 的两份共用同一套参数，画布上下才能无缝衔接
      const lines = [];
      for (let k = 0; k < 22; k++) {
        lines.push({ lx: x0 + 3 + r() * (pw - 6), amp: 1 + r() * 4, ph: r() * TAU, fr: 0.004 + r() * 0.012, dark: r() < 0.78, a: 0.035 + r() * 0.1, w: 1.4 + r() * 2.6 });
      }
      let knot = null;
      if (r() < 0.3) {
        const kr = 3 + r() * 6, kx = x0 + pw * (0.25 + r() * 0.5);
        if (span > kr * 8 + 12) knot = { kx, kr, ky: ya + kr * 4 + 6 + (span - kr * 8 - 12) * (0.15 + r() * 0.7) };
      }
      for (const off of [0, -size]) {
        g.save(); g.translate(0, off);
        g.fillStyle = col; g.fillRect(x0, ya, pw, span);
        // 木纹只画在木板自己的范围内，不用 clip：显卡加速的画布在部分显卡上会漏画被裁剪的图形
        for (const L of lines) {
          g.strokeStyle = 'rgba(' + (L.dark ? '58,30,12' : '255,226,180') + ',' + L.a.toFixed(3) + ')';
          g.lineWidth = L.w;
          g.beginPath();
          for (let y = ya; y <= yb; y += 8) { const x = L.lx + Math.sin(y * L.fr + L.ph) * L.amp; if (y === ya) g.moveTo(x, y); else g.lineTo(x, y); }
          g.stroke();
        }
        if (knot) {
          for (let q = 4; q >= 1; q--) { g.strokeStyle = 'rgba(30,14,5,' + (0.1 + 0.07 * (5 - q)) + ')'; g.lineWidth = 1; g.beginPath(); g.ellipse(knot.kx, knot.ky, knot.kr * q * 0.42, knot.kr * q, 0, 0, TAU); g.stroke(); }
          g.fillStyle = 'rgba(40,21,9,0.45)'; g.beginPath(); g.ellipse(knot.kx, knot.ky, knot.kr * 0.38, knot.kr * 0.8, 0, 0, TAU); g.fill();
        }
        // 端头接缝：同样用渐变，别用硬黑线
        const eg = g.createLinearGradient(0, ya - 2.5, 0, ya + 2.5);
        eg.addColorStop(0, 'rgba(14,7,3,0)');
        eg.addColorStop(0.5, 'rgba(52,30,15,0.5)');
        eg.addColorStop(1, 'rgba(14,7,3,0)');
        g.fillStyle = eg; g.fillRect(x0, ya - 2.5, pw, 5);
        g.restore();
      }
    }
    // 板缝：3 像素的近黑硬线在斜视角下不足一个像素，欠采样后会碎成一串黑点（黑毛刺）。
    // 改成 7 像素的渐变暗带，任何缩放级别下都只会糊成一条柔和的暗线。
    const sg = g.createLinearGradient(x0 - 3.5, 0, x0 + 3.5, 0);
    sg.addColorStop(0, 'rgba(10,5,2,0)');
    sg.addColorStop(0.5, 'rgba(56,32,15,0.55)');
    sg.addColorStop(1, 'rgba(10,5,2,0)');
    g.fillStyle = sg; g.fillRect(x0 - 3.5, 0, 7, size);
    g.fillStyle = 'rgba(255,224,180,0.05)'; g.fillRect(x0 + 2.6, 0, 1.4, size);
  }
  const eg2 = g.createLinearGradient(size - 3.5, 0, size + 3.5, 0);
  eg2.addColorStop(0, 'rgba(10,5,2,0)');
  eg2.addColorStop(0.5, 'rgba(56,32,15,0.55)');
  eg2.addColorStop(1, 'rgba(10,5,2,0)');
  g.fillStyle = eg2; g.fillRect(size - 3.5, 0, 7, size);
  addPixelNoise(g, size, size, 5, r);
  return c;
}

// 通用木纹：沿画布 Y 方向的纹理，浅色底，方便用材质颜色染成深浅不同的木头
function makeWoodCanvas(size, seed) {
  const c = makeCanvas(size, size), g = c.getContext('2d'), r = makeRng(seed);
  g.fillStyle = 'rgb(176,134,92)'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 44; i++) {
    const x = r() * size, w = 6 + r() * 40;
    g.fillStyle = 'rgba(' + (r() < 0.5 ? '60,35,15' : '255,230,190') + ',' + (0.03 + r() * 0.07).toFixed(3) + ')';
    g.fillRect(x, 0, w, size); if (x + w > size) g.fillRect(x - size, 0, w, size);
  }
  for (let i = 0; i < 240; i++) {
    const x = r() * size, amp = 1 + r() * 5, ph = r() * TAU, cyc = 1 + Math.floor(r() * 3);
    g.strokeStyle = 'rgba(' + (r() < 0.8 ? '62,34,14' : '255,235,200') + ',' + (0.03 + r() * 0.1).toFixed(3) + ')';
    g.lineWidth = 1.3 + r() * 2.2;
    for (const off of [0, -size]) {
      g.beginPath();
      for (let y = 0; y <= size; y += 8) { const xx = x + off + Math.sin(y / size * TAU * cyc + ph) * amp; if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y); }
      g.stroke();
    }
  }
  addPixelNoise(g, size, size, 5, r);
  return c;
}

// 抹灰墙面：斑驳色块 + 竖向水渍 + 细裂纹
function makePlasterCanvas(size, seed) {
  const c = makeCanvas(size, size), g = c.getContext('2d'), r = makeRng(seed);
  const img = g.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const big = fbm(u, v, 4, 4), mid = fbm(u + 0.37, v + 0.11, 3, 16);
    const streak = vnoise(u * 64, v * 4, 64);
    const l = clamp(0.82 + (big - 0.5) * 0.36 + (mid - 0.5) * 0.14 - smoothstep(0.55, 0.9, streak) * 0.09);
    const i = (y * size + x) * 4;
    d[i] = l * 234; d[i + 1] = l * 224; d[i + 2] = l * 202; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 6; k++) {
    let x = r() * size, y = r() * size, a = r() * TAU;
    g.strokeStyle = 'rgba(60,45,30,0.32)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 26; s++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 7; y += Math.sin(a) * 7; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

// 织物：经纬线 + 轻微色差
function makeFabricCanvas(size, seed) {
  const c = makeCanvas(size, size), g = c.getContext('2d');
  const img = g.createImageData(size, size), d = img.data, k = 40;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const weave = Math.sin(u * TAU * k) * Math.sin(v * TAU * k) * 0.5 + 0.5;
    const l = clamp(0.84 + weave * 0.07 + (fbm(u, v, 3, 8) - 0.5) * 0.1);
    const i = (y * size + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = l * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// 长绒地毯的底色
function makeRugCanvas(size, seed) {
  const c = makeCanvas(size, size), g = c.getContext('2d'), r = makeRng(seed);
  const img = g.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = clamp(0.8 + (fbm(x / size, y / size, 4, 8) - 0.5) * 0.3 + (r() - 0.5) * 0.16);
    const i = (y * size + x) * 4;
    d[i] = l * 236; d[i + 1] = l * 224; d[i + 2] = l * 200; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// 柔和的圆形光斑（光晕、热气）
function makeGlowCanvas(size) {
  const c = makeCanvas(size, size), g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  return c;
}

// 书脊：浅灰底 + 装饰线，实例颜色相乘后成为书色
function makeSpineCanvas(variant) {
  const c = makeCanvas(64, 256), g = c.getContext('2d'), r = makeRng(300 + variant);
  g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.03 + r() * 0.06).toFixed(3) + ')'; g.fillRect(r() * 64, 0, 1 + r() * 2, 256); }
  if (variant === 0) {            // 烫金横带
    g.fillStyle = '#fff6dc';
    for (const y of [18, 26, 60, 196, 230, 238]) g.fillRect(0, y, 64, 3);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 4; i++) g.fillRect(12, 96 + i * 12, 40 - (i % 2) * 10, 4);
  } else if (variant === 1) {     // 标签块
    g.fillStyle = '#efe9dc'; g.fillRect(8, 40, 48, 60);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    for (let i = 0; i < 4; i++) g.fillRect(14, 52 + i * 11, 36 - (i % 2) * 12, 3);
    g.fillStyle = '#fff6dc'; g.fillRect(0, 222, 64, 4); g.fillRect(0, 14, 64, 2);
  } else if (variant === 2) {     // 条纹
    for (let y = 0; y < 256; y += 16) { g.fillStyle = 'rgba(255,246,220,0.55)'; g.fillRect(0, y, 64, 5); }
  } else {                        // 素面 + 小徽记
    g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(32, 120, 9, 0, TAU); g.fill();
    g.fillRect(0, 20, 64, 2); g.fillRect(0, 232, 64, 2);
  }
  const grd = g.createLinearGradient(0, 0, 0, 256);       // 上下磨损变暗
  grd.addColorStop(0, 'rgba(0,0,0,0.25)'); grd.addColorStop(0.08, 'rgba(0,0,0,0)'); grd.addColorStop(0.92, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 256);
  return c;
}

// 书页侧面
function makePagesCanvas() {
  const c = makeCanvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) { g.fillStyle = 'rgba(120,100,70,' + (y % 6 === 0 ? 0.22 : 0.08) + ')'; g.fillRect(0, y, 64, 1); }
  return c;
}

// 四幅小画：远山、落日、帆船、枝叶
function makePaintingCanvas(i) {
  const W = 256, H = 320, c = makeCanvas(W, H), g = c.getContext('2d'), r = makeRng(100 + i);
  const grad = (stops) => { const gr = g.createLinearGradient(0, 0, 0, H); stops.forEach((s) => gr.addColorStop(s[0], s[1])); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const ridge = (y0, amp, col, seed) => {
    const q = makeRng(seed);
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    let y = y0;
    for (let x = 0; x <= W; x += 8) { y = clamp(y + (q() - 0.5) * amp, y0 - amp * 2, y0 + amp * 2); g.lineTo(x, y); }
    g.lineTo(W, H); g.closePath(); g.fill();
  };
  if (i === 0) {
    grad([[0, '#e6d8bd'], [0.55, '#d9b98a'], [1, '#b98f62']]);
    g.fillStyle = 'rgba(255,244,214,0.9)'; g.beginPath(); g.arc(178, 92, 24, 0, TAU); g.fill();
    ridge(150, 16, '#9a8468', 1); ridge(185, 14, '#6f5f4d', 2); ridge(225, 10, '#463a2e', 3);
  } else if (i === 1) {
    grad([[0, '#3f4a6b'], [0.45, '#c9714a'], [0.7, '#f0b765'], [1, '#5a3b36']]);
    g.fillStyle = '#fff0c2'; g.beginPath(); g.arc(128, 196, 34, 0, TAU); g.fill();
    ridge(226, 9, '#2b2430', 4); ridge(250, 7, '#1c181f', 5);
  } else if (i === 2) {
    grad([[0, '#c9d6d2'], [0.5, '#eadcb9'], [0.52, '#5d7f88'], [1, '#2f4c57']]);
    g.fillStyle = '#3a2c26'; g.beginPath(); g.moveTo(86, 196); g.lineTo(176, 196); g.lineTo(160, 214); g.lineTo(100, 214); g.closePath(); g.fill();
    g.fillStyle = '#f4ecd9';
    g.beginPath(); g.moveTo(132, 96); g.lineTo(132, 190); g.lineTo(186, 190); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(124, 116); g.lineTo(124, 190); g.lineTo(88, 190); g.closePath(); g.fill();
  } else {
    g.fillStyle = '#ece2cb'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#4a3b2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(60, 300); g.bezierCurveTo(100, 220, 120, 150, 180, 60); g.stroke();
    for (let k = 0; k < 13; k++) {
      const t = 0.12 + k * 0.066, x = 60 + 120 * t + Math.sin(t * 3) * 10, y = 300 - 240 * t;
      g.save(); g.translate(x, y); g.rotate((k % 2 ? 1 : -1) * (0.9 + r() * 0.4));
      g.fillStyle = k % 3 ? '#5f7048' : '#7c8c58'; g.beginPath(); g.ellipse(0, -22, 9, 22, 0, 0, TAU); g.fill();
      g.restore();
    }
  }
  const v = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 210);      // 做旧：暗角 + 噪点
  v.addColorStop(0, 'rgba(40,25,10,0)'); v.addColorStop(1, 'rgba(40,25,10,0.5)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  addPixelNoise(g, W, H, 10, r);
  return c;
}
