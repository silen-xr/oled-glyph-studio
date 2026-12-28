import { createBitmap, type Bitmap } from './types.js';

/**
 * 图片取模：灰度 → 阈值二值化 → 缩放/适配到目标点阵。
 * 纯 TS、零 DOM：解码（Canvas/原生）在应用层完成，这里只接收灰度数组，
 * 保证三端（HTML/Windows/Linux）逐位一致。
 */

/** 由 RGBA 像素计算灰度（0=黑,255=白），透明像素按白底合成。 */
export function grayFromRGBA(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): Uint8Array {
  const n = width * height;
  const gray = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2], a = rgba[i * 4 + 3] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = Math.round(lum * a + 255 * (1 - a));
  }
  return gray;
}

export type ImageFit = 'contain' | 'stretch';

export interface ImageToBitmapOptions {
  targetW: number;
  targetH: number;
  /** 二值化阈值：暗度(1-灰/255) >= threshold 记为亮点 1。默认 0.5。 */
  threshold?: number;
  /** 反色：亮点/背景互换。 */
  invert?: boolean;
  /** contain=等比居中留白；stretch=拉伸铺满。默认 contain。 */
  fit?: ImageFit;
}

/** 盒式（面积平均）采样源灰度区间 [a,b)，至少覆盖 1 像素。 */
function boxAvg(gray: Uint8Array, srcW: number, srcH: number, x0: number, x1: number, y0: number, y1: number): number {
  const ix0 = Math.max(0, Math.floor(x0));
  const ix1 = Math.min(srcW, Math.max(ix0 + 1, Math.ceil(x1)));
  const iy0 = Math.max(0, Math.floor(y0));
  const iy1 = Math.min(srcH, Math.max(iy0 + 1, Math.ceil(y1)));
  let sum = 0, cnt = 0;
  for (let y = iy0; y < iy1; y++) {
    for (let x = ix0; x < ix1; x++) { sum += gray[y * srcW + x]; cnt++; }
  }
  return cnt ? sum / cnt : 255;
}

/** 将灰度图转换为目标尺寸的单色点阵（1=点亮/墨迹）。 */
export function imageToBitmap(
  gray: Uint8Array,
  srcW: number,
  srcH: number,
  opts: ImageToBitmapOptions,
): Bitmap {
  const { targetW, targetH } = opts;
  const threshold = opts.threshold ?? 0.5;
  const invert = opts.invert ?? false;
  const fit = opts.fit ?? 'contain';
  const bmp = createBitmap(targetW, targetH);

  let offX = 0, offY = 0, invX: number, invY: number;
  if (fit === 'stretch') {
    invX = srcW / targetW; invY = srcH / targetH;
  } else {
    const s = Math.min(targetW / srcW, targetH / srcH);
    invX = 1 / s; invY = 1 / s;
    offX = (targetW - srcW * s) / 2;
    offY = (targetH - srcH * s) / 2;
  }

  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const sx0 = (x - offX) * invX, sx1 = (x + 1 - offX) * invX;
      const sy0 = (y - offY) * invY, sy1 = (y + 1 - offY) * invY;
      let avg = 255; // 留白区域视为白底
      if (sx1 > 0 && sx0 < srcW && sy1 > 0 && sy0 < srcH) {
        avg = boxAvg(gray, srcW, srcH, sx0, sx1, sy0, sy1);
      }
      const darkness = 1 - avg / 255;
      let lit = darkness >= threshold ? 1 : 0;
      if (invert) lit = lit ? 0 : 1;
      bmp.pixels[y * targetW + x] = lit;
    }
  }
  return bmp;
}