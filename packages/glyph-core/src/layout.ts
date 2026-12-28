import { createBitmap, type Bitmap } from './types.js';
import { flattenPath, rasterizeContours } from './raster.js';
import { outlinePlacement, hasGlyph, type OutlineFont, type RenderOptions } from './font.js';
import { bitmapHasGlyph, type BitmapFont } from './bdf.js';

export type FontSource = OutlineFont | BitmapFont;

export interface GlyphLayoutOptions extends RenderOptions {
  /** 半角字符（ASCII）宽度减半，常用于 8×16 ASCII + 16×16 中文混排。 */
  halfWidthAscii?: boolean;
}

export function isAscii(char: string): boolean {
  const c = char.codePointAt(0)!;
  return c >= 0x20 && c <= 0x7e;
}

export function cellWidthFor(char: string, cellW: number, opts: GlyphLayoutOptions): number {
  return opts.halfWidthAscii && isAscii(char) ? Math.max(1, Math.round(cellW / 2)) : cellW;
}

export function fontHasGlyph(f: FontSource, char: string): boolean {
  return f.kind === 'outline' ? hasGlyph(f, char) : bitmapHasGlyph(f, char);
}

/** 渲染单个字符到字格点阵（1=墨迹）。缺字返回空白并标记 missing。 */
export function renderGlyph(
  f: FontSource,
  char: string,
  cellW: number,
  cellH: number,
  opts: GlyphLayoutOptions = {},
): { bitmap: Bitmap; missing: boolean } {
  const w = cellWidthFor(char, cellW, opts);
  const missing = !fontHasGlyph(f, char);
  const bmp = createBitmap(w, cellH);
  if (missing || char === ' ') return { bitmap: bmp, missing };
  const ox = opts.offsetX ?? 0, oy = opts.offsetY ?? 0;

  if (f.kind === 'outline') {
    const { fontSize, baselineY } = outlinePlacement(f, cellH, opts);
    const glyph = f.font.charToGlyph(char);
    const path = glyph.getPath(ox, baselineY, fontSize);
    const contours = flattenPath(path.commands as any);
    const rendered = rasterizeContours(contours, w, cellH, opts.threshold ?? 0.5, opts.supersample ?? 4);
    bmp.pixels.set(rendered.pixels);
    return { bitmap: bmp, missing };
  }

  // 点阵字体：按基线放置原生像素
  const g = f.glyphs.get(char)!;
  const baselineY = Math.round((cellH * f.ascent) / (f.ascent + f.descent)) + oy;
  const top = baselineY - g.yoff - g.height;
  const left = g.xoff + ox;
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const dx = left + x, dy = top + y;
      if (dx >= 0 && dx < w && dy >= 0 && dy < cellH) {
        bmp.pixels[dy * w + dx] = g.pixels[y * g.width + x];
      }
    }
  }
  return { bitmap: bmp, missing };
}