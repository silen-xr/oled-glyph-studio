import { grayFromRGBA, decodeGif } from '@liushajishu/glyph-core';
import { svgTextToGray } from './svgService';

export interface LoadedImage {
  name: string;
  gray: Uint8Array;
  width: number;
  height: number;
  /** 动画帧时长（GIF 自带；普通图片默认 100ms）。 */
  delayMs?: number;
}

/** 解码图片文件为灰度帧序列（GIF 自动拆帧；浏览器/WebView Canvas，引擎后续处理三端一致）。 */
export async function loadImageFile(file: File): Promise<LoadedImage[]> {
  const base = file.name.replace(/\.[^.]+$/, '') || 'image';
  // SVG：走 Blob + Image 离屏渲染（createImageBitmap 对部分 SVG 支持不稳定）
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const g = await svgTextToGray(await file.text());
    return [{ name: base, gray: g.gray, width: g.width, height: g.height }];
  }
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    const gif = decodeGif(buf);
    return gif.frames.map((f, i) => ({
      name: `${base}#${i + 1}`, gray: f.gray, width: gif.width, height: gif.height, delayMs: f.delayMs,
    }));
  }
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
  return [{ name: base, gray, width: w, height: h }];
}