/**
 * 取模引擎核心类型。
 * 约定：Bitmap.pixels 中 1 表示“有墨迹/点亮”，0 表示背景；阴码/阳码只在打包阶段翻转。
 */

/** 四种取模扫描方式（与 PCtoLCD2002 对齐，几何定义见 pack.ts 注释）。 */
export type ScanMode =
  | 'row'    // 逐行式：横向字节（每字节 8 列），行优先
  | 'col'    // 逐列式：纵向字节（每字节 8 行），列优先
  | 'pageV'  // 列行式：纵向字节，页优先（每 8 行一页，页内逐列）—— SSD1306/SH1106/ST7565
  | 'bandH'; // 行列式：横向字节，带优先（每 8 列一带，带内逐行）

/** 取模走向：顺向=高位在前(MSB)，逆向=低位在前(LSB)。 */
export type BitOrder = 'msb' | 'lsb';

/** 点阵格式：阴码=亮点为 1（OLED 常用），阳码=亮点为 0。 */
export type Polarity = 'yin' | 'yang';

export interface PackOptions {
  mode: ScanMode;
  bitOrder: BitOrder;
  polarity: Polarity;
}

/** 单色点阵，pixels[y*width + x] ∈ {0,1}。 */
export interface Bitmap {
  width: number;
  height: number;
  pixels: Uint8Array;
}

export interface GlyphResult {
  char: string;
  unicode: number;
  bitmap: Bitmap;
  bytes: Uint8Array;
  /** 该字符在字库中是否存在字形（缺字时为空白占位）。 */
  missing: boolean;
  /** 字形来自回退字体（主字体缺字时自动补齐）。 */
  fallback?: boolean;
}

export const SCAN_MODE_LABEL: Record<ScanMode, string> = {
  row: '逐行式',
  col: '逐列式',
  pageV: '列行式',
  bandH: '行列式',
};

export const SCAN_MODE_HINT: Record<ScanMode, string> = {
  row: '横向字节 · 行优先',
  col: '纵向字节 · 列优先',
  pageV: '纵向字节 · 8行页优先（SSD1306）',
  bandH: '横向字节 · 8列带优先',
};

export function createBitmap(width: number, height: number): Bitmap {
  return { width, height, pixels: new Uint8Array(width * height) };
}

export function cloneBitmap(b: Bitmap): Bitmap {
  return { width: b.width, height: b.height, pixels: new Uint8Array(b.pixels) };
}