/**
 * 透视贴图：把一张平铺贴图按四边形贴到场景里。
 *
 * 做法是经典的纹理三角剖分：
 *   1. 用四点求单应矩阵（homography），把源矩形映射到目标四边形；
 *   2. 把目标四边形切成网格，每格拆成两个三角形；
 *   3. 每个三角形用一次仿射变换把源三角形贴过去（源三角形用 clip 裁出来）。
 *
 * 房间的几何由代码定义，所以墙和地板天然是「可贴面」——
 * 换地板、换墙纸只是换贴图，不用碰几何。
 */

/** 8×8 高斯消元，解 A·x = b。 */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    }
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    const d = A[i][i];
    if (Math.abs(d) < 1e-12) return null;
    for (let c = i; c < n; c++) A[i][c] /= d;
    b[i] /= d;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = A[r][i];
      if (!f) continue;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  return b;
}

/**
 * 单应矩阵：把 src 的四个点映射到 dst 的四个点。
 * 点用 [x, y]。
 */
export function homography(src, dst) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [X, Y] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]);
    b.push(X);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]);
    b.push(Y);
  }
  const h = solve(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/** 单应矩阵作用在归一化坐标 (u, v) 上。 */
export function mapPoint(h, u, v) {
  const w = h[6] * u + h[7] * v + h[8];
  return [
    (h[0] * u + h[1] * v + h[2]) / w,
    (h[3] * u + h[4] * v + h[5]) / w,
  ];
}

/** 三点仿射变换：源三角形三点 → 目标三角形三点。返回 ctx.setTransform 的六个参数。 */
function affine(srcTri, dstTri) {
  const [s0, s1, s2] = srcTri;
  const [d0, d1, d2] = dstTri;
  const sx1 = s1[0] - s0[0];
  const sy1 = s1[1] - s0[1];
  const sx2 = s2[0] - s0[0];
  const sy2 = s2[1] - s0[1];
  const det = sx1 * sy2 - sx2 * sy1;
  const dx1 = d1[0] - d0[0];
  const dy1 = d1[1] - d0[1];
  const dx2 = d2[0] - d0[0];
  const dy2 = d2[1] - d0[1];
  const a = (dx1 * sy2 - dx2 * sy1) / det;
  const c = (dx2 * sx1 - dx1 * sx2) / det;
  const b = (dy1 * sy2 - dy2 * sy1) / det;
  const e = (dy2 * sx1 - dy1 * sx2) / det;
  return [a, b, c, e, d0[0] - a * s0[0] - c * s0[1], d0[1] - b * s0[0] - e * s0[1]];
}

/**
 * 把 img 透视贴到 quad 上。
 *
 * @param ctx   2D 上下文
 * @param img   源图（贴图）
 * @param quad  目标四边形 [[x,y] × 4]，顺序对应源图左上、右上、右下、左下
 * @param div   网格细分数，越大越贴合透视
 * @param tiles 贴几遍 [横, 纵]：整张图重复几次，贴图的尺度才不会离谱
 */
export function drawQuad(ctx, img, quad, div = 16, tiles = [1, 1]) {
  const w = img.width;
  const h = img.height;
  const src = [[0, 0], [w, 0], [w, h], [0, h]];
  const [nx, ny] = tiles;

  /** 把源矩形的一小块贴到目标四边形上。 */
  const patch = (srcRect, dstQuad) => {
    // 单应矩阵用归一化的源坐标（与 mapPoint 的入参一致），
    // 源像素坐标只用来裁剪和绘制。
    const H = homography(
      [
        [srcRect[0][0] / w, srcRect[0][1] / h],
        [srcRect[1][0] / w, srcRect[1][1] / h],
        [srcRect[2][0] / w, srcRect[2][1] / h],
        [srcRect[3][0] / w, srcRect[3][1] / h],
      ],
      dstQuad,
    );
    const at = (u, v) => mapPoint(H, u, v);
    const sx0 = srcRect[0][0];
    const sy0 = srcRect[1][1];
    const sw = srcRect[1][0] - srcRect[0][0];
    const sh = srcRect[2][1] - srcRect[1][1];

    const cell = (c0, c1) => {
      const s = [
        [sx0 + c0 * sw, sy0],
        [sx0 + c1 * sw, sy0],
        [sx0 + c1 * sw, sy0 + sh],
        [sx0 + c0 * sw, sy0 + sh],
      ];
      const d = [at(c0, 0), at(c1, 0), at(c1, 1), at(c0, 1)];
      const tri = (i0, i1, i2) => {
        const m = affine([s[i0], s[i1], s[i2]], [d[i0], d[i1], d[i2]]);
        // 裁剪的三角形往外放一点，格与格之间就不会留缝。
        const c = [
          (s[i0][0] + s[i1][0] + s[i2][0]) / 3,
          (s[i0][1] + s[i1][1] + s[i2][1]) / 3,
        ];
        const grow = (p) => [
          c[0] + (p[0] - c[0]) * 1.02,
          c[1] + (p[1] - c[1]) * 1.02,
        ];
        const g = [grow(s[i0]), grow(s[i1]), grow(s[i2])];
        ctx.save();
        ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
        ctx.beginPath();
        ctx.moveTo(g[0][0], g[0][1]);
        ctx.lineTo(g[1][0], g[1][1]);
        ctx.lineTo(g[2][0], g[2][1]);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, -sx0, -sy0);
        ctx.restore();
      };
      tri(0, 1, 2);
      tri(0, 2, 3);
    };

    for (let c = 0; c < div; c++) {
      cell(c / div, (c + 1) / div);
    }
  };

  if (nx === 1 && ny === 1) {
    patch(src, quad);
    return;
  }

  // 整张贴图重复铺：先算整张图铺开后的大四边形，再按份切开。
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad);
  const at = (u, v) => mapPoint(H, u, v);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const dstQuad = [
        at(i / nx, j / ny),
        at((i + 1) / nx, j / ny),
        at((i + 1) / nx, (j + 1) / ny),
        at(i / nx, (j + 1) / ny),
      ];
      patch(src, dstQuad);
    }
  }
}
