// ---------- 纹理与材质 ----------
const TEX = {}, MAT = {};

function initMaterials(aniso) {
  const floorC = makePlankCanvas(1024, 12, 11, [132, 90, 52]);
  TEX.floor = canvasTexture(floorC, { repeat: true, aniso });
  TEX.floorBump = canvasTexture(bumpCanvas(floorC, 1.4, 16), { repeat: true, srgb: false, aniso });
  const woodC = makeWoodCanvas(512, 23);
  TEX.wood = canvasTexture(woodC, { repeat: true, aniso });
  TEX.woodBump = canvasTexture(bumpCanvas(woodC, 2.0, 12), { repeat: true, srgb: false });
  const plasterC = makePlasterCanvas(512, 5);
  TEX.plaster = canvasTexture(plasterC, { repeat: true, aniso });
  TEX.plasterBump = canvasTexture(bumpCanvas(plasterC, 2.4, 12), { repeat: true, srgb: false });
  const fabricC = makeFabricCanvas(256, 9);
  TEX.fabric = canvasTexture(fabricC, { repeat: true });
  TEX.fabricBump = canvasTexture(fabricC, { repeat: true, srgb: false });
  TEX.rug = canvasTexture(makeRugCanvas(512, 31), { repeat: true });
  TEX.glow = canvasTexture(makeGlowCanvas(128));
  TEX.spine = [0, 1, 2, 3].map((i) => canvasTexture(makeSpineCanvas(i)));
  TEX.pages = canvasTexture(makePagesCanvas());
  TEX.paintings = [0, 1, 2, 3].map((i) => canvasTexture(makePaintingCanvas(i)));

  const std = (o) => new THREE.MeshStandardMaterial(o);
  // 地板不再用凹凸图：凹凸靠屏幕空间导数算坡度，斜着看时最容易在板缝上炸出黑毛刺；
  // 板缝的立体感本来就画在颜色贴图里，去掉凹凸几乎看不出差别。
  MAT.floor = std({ map: TEX.floor, roughness: 0.72 });
  MAT.ceiling = std({ map: TEX.floor, color: 0x6a5038, roughness: 0.9 });
  MAT.wall = std({ map: TEX.plaster, bumpMap: TEX.plasterBump, bumpScale: 0.003, color: 0xa39480, roughness: 0.96 });
  MAT.woodDark = std({ map: TEX.wood, color: 0x6b4c34, roughness: 0.82 });
  MAT.woodMid = std({ map: TEX.wood, color: 0x9a6f48, roughness: 0.7 });
  MAT.woodLight = std({ map: TEX.wood, color: 0xb89268, roughness: 0.75 });
  MAT.woodPanel = std({ map: TEX.floor, color: 0x7d5c40, roughness: 0.8 });
  // 室内木面几乎都是斜视角；不开各向异性时，远处/斜看的木纹 mip 会碎成黑刺
  for (const m of [MAT.floor, MAT.ceiling, MAT.woodDark, MAT.woodMid, MAT.woodLight, MAT.woodPanel]) {
    if (m.map) m.map.anisotropy = aniso;
  }
  MAT.fabric = std({ map: TEX.fabric, bumpMap: TEX.fabricBump, bumpScale: 0.003, color: 0xdccfb4, roughness: 1 });
  MAT.rugBase = std({ map: TEX.rug, color: 0xb9ab8c, roughness: 1 });
  MAT.tuft = std({ vertexColors: true, roughness: 1 });
  MAT.ceramic = std({ color: 0xddd6c8, roughness: 0.28 });
  MAT.terracotta = std({ color: 0x9a5a3c, roughness: 0.9 });
  MAT.soil = std({ color: 0x2a1f17, roughness: 1 });
  MAT.metal = std({ color: 0x2c2723, roughness: 0.45, metalness: 0.85 });
  MAT.leaf = std({ color: 0xffffff, roughness: 0.65, side: THREE.DoubleSide });
  MAT.vine = std({ color: 0x4d6b33, roughness: 0.8 });
  MAT.glass = std({ color: 0xa9c4d6, transparent: true, opacity: 0.07, roughness: 0.06, side: THREE.DoubleSide, depthWrite: false });
  MAT.tea = std({ color: 0x6b3a1c, roughness: 0.2 });
  MAT.wax = std({ color: 0xe9dfc6, roughness: 0.6, emissive: 0xff9a40, emissiveIntensity: 0.12 });
  // 室内材质不受户外雾影响
  for (const k in MAT) MAT[k].fog = false;
}
