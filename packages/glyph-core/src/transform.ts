import { createBitmap, type Bitmap } from './types.js';

export type Rotation = 0 | 90 | 180 | 270;

/**
 * 点阵几何变换：先水平镜像，再顺时针旋转。
 * 放在打包之前应用（渲染→变换→修点→pack），因此预览反解与导出字节仍逐位一致。
 */
export function transformBitmap(bmp: Bitmap, rotation: Rotation = 0, mirror = false): Bitmap {
  const { width: w, height: h, pixels } = bmp;
  const swap = rotation === 90 || rotation === 270;
  const out = createBitmap(swap ? h : w, swap ? w : h);
  const ow = out.width;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = pixels[y * w + x];
      if (!v) continue;
      const mx = mirror ? w - 1 - x : x;
      let nx: number, ny: number;
      switch (rotation) {
        case 90: nx = h - 1 - y; ny = mx; break;
        case 180: nx = w - 1 - mx; ny = h - 1 - y; break;
        case 270: nx = y; ny = w - 1 - mx; break;
        default: nx = mx; ny = y; break;
      }
      out.pixels[ny * ow + nx] = 1;
    }
  }
  return out;
}

/** 平移（不循环，出界丢弃，空位补 0）。 */
export function shiftBitmap(bmp: Bitmap, dx: number, dy: number): Bitmap {
  const { width: w, height: h, pixels } = bmp;
  const out = createBitmap(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = x - dx, sy = y - dy;
      if (sx >= 0 && sx < w && sy >= 0 && sy < h) out.pixels[y * w + x] = pixels[sy * w + sx];
    }
  }
  return out;
}

/** 水平/垂直翻转。 */
export function flipBitmap(bmp: Bitmap, axis: 'h' | 'v'): Bitmap {
  const { width: w, height: h, pixels } = bmp;
  const out = createBitmap(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = axis === 'h' ? w - 1 - x : x;
      const sy = axis === 'v' ? h - 1 - y : y;
      out.pixels[y * w + x] = pixels[sy * w + sx];
    }
  }
  return out;
}