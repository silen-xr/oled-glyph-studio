/**
 * 内置 1-bit 嵌入式图标库：分类、像素解码、放置（居中/最近邻缩放）到目标画布尺寸。
 * 点阵数据由 scripts/gen-icons-1bit.mjs 生成在 iconData.ts。
 */
import { createBitmap, type Bitmap } from './types.js';
import { ICONS, ICON_SIZE, type IconCategory, type IconDef } from './iconData.js';

export { ICONS, ICON_SIZE, type IconCategory, type IconDef };

export const ICON_CATEGORIES: Array<{ id: IconCategory; label: string }> = [
  { id: 'power', label: '电源与电量' },
  { id: 'conn', label: '连接与状态' },
  { id: 'env', label: '环境与传感器' },
  { id: 'sys', label: '系统与控件' },
  { id: 'nav', label: '导航与媒体' },
];

export type IconPlaceMode = 'center' | 'scale';

/** 将图标 rows 解码为 1-bit 像素数组（1 = 点亮/墨迹）。 */
export function iconPixels(icon: IconDef): Uint8Array {
  const { width: w, height: h, rows } = icon;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < w; x++) out[y * w + x] = row[x] === '#' ? 1 : 0;
  }
  return out;
}

/** 图标原尺寸位图。 */
export function iconBitmap(icon: IconDef): Bitmap {
  const bmp = createBitmap(icon.width, icon.height);
  bmp.pixels.set(iconPixels(icon));
  return bmp;
}

/**
 * 把图标放置到 targetW×targetH 的画布：
 * - center：不缩放，居中放置（目标更小时居中裁剪）；
 * - scale：等比最近邻缩放（保持像素边缘锐利，无抗锯齿），居中留白。
 */
export function iconToBitmap(
  icon: IconDef,
  targetW: number,
  targetH: number,
  mode: IconPlaceMode = 'center',
): Bitmap {
  const src = iconPixels(icon);
  const iw = icon.width, ih = icon.height;
  const out = createBitmap(targetW, targetH);
  const dst = out.pixels;

  if (mode === 'center' || targetW === iw && targetH === ih) {
    const ox = Math.floor((targetW - iw) / 2);
    const oy = Math.floor((targetH - ih) / 2);
    for (let sy = 0; sy < ih; sy++) {
      const ty = sy + oy;
      if (ty < 0 || ty >= targetH) continue;
      for (let sx = 0; sx < iw; sx++) {
        const tx = sx + ox;
        if (tx < 0 || tx >= targetW) continue;
        if (src[sy * iw + sx]) dst[ty * targetW + tx] = 1;
      }
    }
    return out;
  }

  const s = Math.min(targetW / iw, targetH / ih);
  const dw = Math.max(1, Math.min(targetW, Math.round(iw * s)));
  const dh = Math.max(1, Math.min(targetH, Math.round(ih * s)));
  const ox = Math.floor((targetW - dw) / 2);
  const oy = Math.floor((targetH - dh) / 2);
  for (let ty = 0; ty < dh; ty++) {
    const sy = Math.min(ih - 1, Math.floor((ty * ih) / dh));
    for (let tx = 0; tx < dw; tx++) {
      const sx = Math.min(iw - 1, Math.floor((tx * iw) / dw));
      if (src[sy * iw + sx]) dst[(ty + oy) * targetW + (tx + ox)] = 1;
    }
  }
  return out;
}
