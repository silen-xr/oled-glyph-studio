export * from './types.js';
export * from './pack.js';
export * from './raster.js';
export * from './font.js';
export * from './bdf.js';
export * from './layout.js';
export * from './charset.js';
export * from './export.js';
export * from './image.js';
export * from './transform.js';
export * from './gif.js';
export * from './sourceScan.js';
export * from './svg.js';
export * from './icons.js';

import { pack } from './pack.js';
import { renderGlyph, type FontSource, type GlyphLayoutOptions } from './layout.js';
import type { GlyphResult, PackOptions } from './types.js';

/** 一站式：渲染字符并打包。 */
export function makeGlyph(
  f: FontSource,
  char: string,
  cellW: number,
  cellH: number,
  packOpts: PackOptions,
  layoutOpts: GlyphLayoutOptions = {},
): GlyphResult {
  const { bitmap, missing } = renderGlyph(f, char, cellW, cellH, layoutOpts);
  const bytes = pack(bitmap, packOpts);
  return { char, unicode: char.codePointAt(0)!, bitmap, bytes, missing };
}