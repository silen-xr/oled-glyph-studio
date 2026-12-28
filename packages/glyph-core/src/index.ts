export * from './types';
export * from './pack';
export * from './raster';
export * from './font';
export * from './bdf';
export * from './layout';
export * from './charset';
export * from './export';
export * from './image';

import { pack } from './pack';
import { renderGlyph, type FontSource, type GlyphLayoutOptions } from './layout';
import type { GlyphResult, PackOptions } from './types';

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