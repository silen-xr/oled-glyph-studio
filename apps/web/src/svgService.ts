import { grayFromRGBA, prepareSvg } from '@liushajishu/glyph-core';

export interface SvgGray {
  gray: Uint8Array;
  width: number;
  height: number;
}

/**
 * 把 SVG 文本安全地渲染成灰度图：
 * - 先经 core 的 prepareSvg 消毒/补齐 viewBox（纯字符串处理，不写入主页面 DOM）
 * - 再通过 Blob + <img> 绘制到离屏 Canvas（<img> 内的 SVG 脚本不会执行）
 * - 透明背景由 grayFromRGBA 按白底合成
 */
export async function svgTextToGray(svgText: string, maxRender = 256): Promise<SvgGray> {
  const { svg, width, height } = prepareSvg(svgText);
  const maxDim = Math.max(width, height);
  // 限制渲染分辨率：大画布缩小，小坐标系放大（提升细线条采样精度）；整数像素尺寸
  const scale = Math.min(16, Math.max(1, maxRender / maxDim));
  const cw = Math.max(1, Math.min(1024, Math.round(width * scale)));
  const ch = Math.max(1, Math.min(1024, Math.round(height * scale)));

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('SVG 渲染失败：内容不是合法的 SVG 图形'));
      img.src = url;
    });
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('无法创建 Canvas 上下文');
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    const data = ctx.getImageData(0, 0, cw, ch).data;
    return { gray: grayFromRGBA(data, cw, ch), width: cw, height: ch };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 读取本地 .svg 文件文本（UTF-8）。 */
export async function readSvgFile(file: File): Promise<string> {
  return await file.text();
}
