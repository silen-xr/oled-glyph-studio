import type { Bitmap, PackOptions, ScanMode } from './types.js';

/**
 * 字节布局描述符：[startX, startY, dx, dy]。
 * 第 k 个取到的点 (k=0..7) 位于 (startX + dx*k, startY + dy*k)。
 * 顺向(MSB)时 k=0 放 bit7，逆向(LSB)时 k=0 放 bit0。
 *
 * 四种扫描方式的几何定义（已用公开“中”字 16×16 字模逐位对拍验证）：
 *  - row   逐行式：横向字节，行优先。bytesPerRow=ceil(W/8)，先扫完一行再下一行。
 *  - col   逐列式：纵向字节，列优先。bytesPerCol=ceil(H/8)，先扫完一列再下一列。
 *  - pageV 列行式：纵向字节，页优先。把高度切成 8 行的页，页内从左到右逐列；对应 SSD1306 显存。
 *  - bandH 行列式：横向字节，带优先。把宽度切成 8 列的带，带内从上到下逐行。
 *
 * pack 与 unpack 共用同一份布局描述符，从结构上保证“打包→解包”无损往返。
 */
export function byteLayout(width: number, height: number, mode: ScanMode): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  const bpr = Math.ceil(width / 8);   // 横向每行字节数
  const bpc = Math.ceil(height / 8);  // 纵向每列字节数
  switch (mode) {
    case 'row':
      for (let y = 0; y < height; y++)
        for (let bx = 0; bx < bpr; bx++)
          out.push([bx * 8, y, 1, 0]);
      break;
    case 'bandH':
      for (let bx = 0; bx < bpr; bx++)
        for (let y = 0; y < height; y++)
          out.push([bx * 8, y, 1, 0]);
      break;
    case 'col':
      for (let x = 0; x < width; x++)
        for (let by = 0; by < bpc; by++)
          out.push([x, by * 8, 0, 1]);
      break;
    case 'pageV':
      for (let py = 0; py < bpc; py++)
        for (let x = 0; x < width; x++)
          out.push([x, py * 8, 0, 1]);
      break;
  }
  return out;
}

/** 每字符字节数。 */
export function bytesPerGlyph(width: number, height: number, mode: ScanMode): number {
  return byteLayout(width, height, mode).length;
}

/** 点阵 → 字节。超出点阵范围的补位按背景(0 墨迹)处理，再经阴/阳码翻转。 */
export function pack(bmp: Bitmap, opts: PackOptions): Uint8Array {
  const layout = byteLayout(bmp.width, bmp.height, opts.mode);
  const out = new Uint8Array(layout.length);
  const { width: W, height: H, pixels } = bmp;
  for (let i = 0; i < layout.length; i++) {
    const [sx, sy, dx, dy] = layout[i];
    let v = 0;
    for (let k = 0; k < 8; k++) {
      const x = sx + dx * k;
      const y = sy + dy * k;
      const ink = x < W && y < H ? pixels[y * W + x] : 0;
      const bit = opts.polarity === 'yin' ? ink : ink ? 0 : 1;
      const shift = opts.bitOrder === 'msb' ? 7 - k : k;
      v |= (bit & 1) << shift;
    }
    out[i] = v;
  }
  return out;
}

/** 字节 → 点阵（pack 的逆运算，用于“预览即数据”和逆向校验）。 */
export function unpack(bytes: Uint8Array, width: number, height: number, opts: PackOptions): Bitmap {
  const layout = byteLayout(width, height, opts.mode);
  const bmp: Bitmap = { width, height, pixels: new Uint8Array(width * height) };
  const n = Math.min(bytes.length, layout.length);
  for (let i = 0; i < n; i++) {
    const [sx, sy, dx, dy] = layout[i];
    const byte = bytes[i];
    for (let k = 0; k < 8; k++) {
      const shift = opts.bitOrder === 'msb' ? 7 - k : k;
      const bit = (byte >> shift) & 1;
      const ink = opts.polarity === 'yin' ? bit : bit ? 0 : 1;
      const x = sx + dx * k;
      const y = sy + dy * k;
      if (x < width && y < height) bmp.pixels[y * width + x] = ink;
    }
  }
  return bmp;
}

/** 从 C/汇编文本中提取十六进制字节序列（逆向校验用）。 */
export function parseHexBytes(text: string): Uint8Array {
  const matches = text.match(/0[xX][0-9a-fA-F]{1,2}\b|\b[0-9a-fA-F]{2}\s*[hH]\b/g) || [];
  const bytes: number[] = [];
  for (const m of matches) {
    const hex = m.replace(/^0[xX]/, '').replace(/[hH]$/, '');
    bytes.push(parseInt(hex, 16) & 0xff);
  }
  return new Uint8Array(bytes);
}