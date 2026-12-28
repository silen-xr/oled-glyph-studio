import { grayFromRGBA } from '@liushajishu/glyph-core';

export interface LoadedImage {
  name: string;
  gray: Uint8Array;
  width: number;
  height: number;
}

/** 解码图片文件为灰度数组（浏览器/WebView Canvas，三端共用引擎后续处理）。 */
export async function loadImageFile(file: File): Promise<LoadedImage> {
  const bmp = await createImageBitmap(file);
  const w = bmp.width, h = bmp.height;
  if (!w || !h) throw new Error('图片尺寸无效');
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('无法创建 Canvas 上下文');
  ctx.drawImage(bmp, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const gray = grayFromRGBA(data, w, h);
  bmp.close();
  return { name: file.name.replace(/\.[^.]+$/, '') || 'image', gray, width: w, height: h };
}