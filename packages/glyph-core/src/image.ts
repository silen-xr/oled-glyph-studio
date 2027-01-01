import { createBitmap, type Bitmap } from './types.js';

/**
 * 图片取模：灰度 → 预处理（裁白边/亮度/对比度）→ 缩放适配 → 二值化（阈值/抖动）。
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

export type ImageFit = 'contain' | 'stretch' | 'cover';

/** 二值化算法：阈值 / Floyd-Steinberg / Atkinson / Bayer 4×4 有序抖动。 */
export type DitherAlgo = 'threshold' | 'floyd' | 'atkinson' | 'bayer';

export interface ImageToBitmapOptions {
  targetW: number;
  targetH: number;
  /** 二值化阈值：暗度(1-灰/255) >= threshold 记为亮点 1。默认 0.5。抖动时作为误差扩散/有序抖动的中心阈值。 */
  threshold?: number;
  /** 反色：亮点/背景互换。 */
  invert?: boolean;
  /** contain=等比居中留白；stretch=拉伸铺满；cover=等比铺满裁切。默认 contain。 */
  fit?: ImageFit;
  /** 二值化算法，默认 threshold（与历史行为逐位一致）。 */
  dither?: DitherAlgo;
  /** 亮度 -100..100（线性叠加），默认 0。 */
  brightness?: number;
  /** 对比度 -100..100（围绕 128 线性拉伸），默认 0。 */
  contrast?: number;
  /** 自动裁剪四周近白边（灰度 > 248 视为白边），默认 false。 */
  autoCrop?: boolean;
  /** 目标画布内边距（像素）：内容适配到 (targetW-2*pad)×(targetH-2*pad) 区域并居中。默认 0。 */
  pad?: number;
  /** 墨迹加粗：二值化后做 N 次 8 邻域膨胀（细线条 SVG 小尺寸防丢线），范围 0–3，默认 0。 */
  dilate?: number;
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

/** 裁剪近白边：返回内容包围盒子图；全白时原样返回。 */
export function cropWhiteBorder(gray: Uint8Array, w: number, h: number): { gray: Uint8Array; width: number; height: number } {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (gray[y * w + x] <= 248) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { gray, width: w, height: h };
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const out = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) out.set(gray.subarray((y + y0) * w + x0, (y + y0) * w + x0 + cw), y * cw);
  return { gray: out, width: cw, height: ch };
}

/** 亮度/对比度调整（围绕中灰 128）。 */
export function adjustGray(gray: Uint8Array, brightness: number, contrast: number): Uint8Array {
  if (!brightness && !contrast) return gray;
  const cf = (100 + contrast) / 100;
  const b = brightness * 1.275;
  const out = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    const v = (gray[i] - 128) * cf + 128 + b;
    out[i] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  }
  return out;
}

const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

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
  const dither = opts.dither ?? 'threshold';

  let src = gray, sw = srcW, sh = srcH;
  if (opts.autoCrop) {
    const c = cropWhiteBorder(src, sw, sh);
    src = c.gray; sw = c.width; sh = c.height;
  }
  src = adjustGray(src, opts.brightness ?? 0, opts.contrast ?? 0);

  // 内边距（默认 0：与历史布局逐位一致）
  const maxPad = Math.max(0, Math.floor((Math.min(targetW, targetH) - 1) / 2));
  const pad = Math.min(maxPad, Math.max(0, Math.round(opts.pad ?? 0)));
  const innerW = targetW - pad * 2;
  const innerH = targetH - pad * 2;

  let offX = 0, offY = 0, invX: number, invY: number;
  if (fit === 'stretch') {
    invX = sw / innerW; invY = sh / innerH;
    offX = pad; offY = pad;
  } else {
    const s = fit === 'cover' ? Math.max(innerW / sw, innerH / sh) : Math.min(innerW / sw, innerH / sh);
    invX = 1 / s; invY = 1 / s;
    offX = pad + (innerW - sw * s) / 2;
    offY = pad + (innerH - sh * s) / 2;
  }

  // 目标分辨率暗度场（0=白,1=黑），留白区域视为白底
  const dark = new Float32Array(targetW * targetH);
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const sx0 = (x - offX) * invX, sx1 = (x + 1 - offX) * invX;
      const sy0 = (y - offY) * invY, sy1 = (y + 1 - offY) * invY;
      let avg = 255;
      if (sx1 > 0 && sx0 < sw && sy1 > 0 && sy0 < sh) {
        avg = boxAvg(src, sw, sh, sx0, sx1, sy0, sy1);
      }
      dark[y * targetW + x] = 1 - avg / 255;
    }
  }

  const bmp = createBitmap(targetW, targetH);
  const lit = bmp.pixels;
  if (dither === 'threshold') {
    for (let i = 0; i < dark.length; i++) lit[i] = dark[i] >= threshold ? 1 : 0;
  } else if (dither === 'bayer') {
    for (let y = 0; y < targetH; y++) {
      for (let x = 0; x < targetW; x++) {
        const t = threshold - 0.5 + (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        lit[y * targetW + x] = dark[y * targetW + x] >= t ? 1 : 0;
      }
    }
  } else {
    // 误差扩散：Floyd-Steinberg / Atkinson
    const spread: Array<[number, number, number]> = dither === 'floyd'
      ? [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]]
      : [[1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]];
    for (let y = 0; y < targetH; y++) {
      for (let x = 0; x < targetW; x++) {
        const i = y * targetW + x;
        const d = dark[i];
        const on = d >= threshold ? 1 : 0;
        lit[i] = on;
        const err = d - on;
        for (const [dx, dy, wgt] of spread) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < targetW && ny < targetH) dark[ny * targetW + nx] += err * wgt;
        }
      }
    }
  }
  // 墨迹加粗（细线条 SVG 小尺寸下防丢线）；默认 0：不改变历史输出
  const dilateN = Math.min(3, Math.max(0, Math.round(opts.dilate ?? 0)));
  for (let k = 0; k < dilateN; k++) {
    const prev = lit.slice();
    for (let y = 0; y < targetH; y++) {
      for (let x = 0; x < targetW; x++) {
        const i = y * targetW + x;
        if (prev[i]) continue;
        let hit = 0;
        for (let dy = -1; dy <= 1 && !hit; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= targetH) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= targetW) continue;
            if (prev[ny * targetW + nx]) { hit = 1; break; }
          }
        }
        if (hit) lit[i] = 1;
      }
    }
  }
  if (invert) for (let i = 0; i < lit.length; i++) lit[i] = lit[i] ? 0 : 1;
  return bmp;
}