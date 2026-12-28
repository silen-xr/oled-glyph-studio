import * as opentype from 'opentype.js';
import type { Font } from 'opentype.js';

export interface OutlineFont {
  kind: 'outline';
  name: string;
  font: Font;
}

/** 加载 TTF/OTF/WOFF；对 TTC 集合取第一个子字体（可扩展 index）。 */
export function loadOutlineFont(buffer: ArrayBuffer, name = 'font', ttcIndex = 0): OutlineFont {
  let buf = buffer;
  const tag = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  if (tag === 'ttcf') {
    const dv = new DataView(buffer);
    const off = dv.getUint32(12 + ttcIndex * 4);
    buf = buffer.slice(off);
  }
  const font = opentype.parse(buf);
  return { kind: 'outline', name, font };
}

export interface RenderOptions {
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  threshold?: number;
  supersample?: number;
}

export function outlineMetrics(f: OutlineFont) {
  const ot = f.font;
  return { unitsPerEm: ot.unitsPerEm, ascender: ot.ascender, descender: ot.descender };
}

/** 计算轮廓字体在给定字格中的字号与基线位置（统一基线对齐）。 */
export function outlinePlacement(f: OutlineFont, cellH: number, opts: RenderOptions) {
  const { unitsPerEm, ascender, descender } = outlineMetrics(f);
  const scale = opts.scale ?? 1;
  const fontSize = (cellH * unitsPerEm) / (ascender - descender) * scale;
  const baselineY = ascender * (fontSize / unitsPerEm) + (opts.offsetY ?? 0);
  return { fontSize, baselineY };
}

export function hasGlyph(f: OutlineFont, char: string): boolean {
  if (char === ' ') return true;
  const g = f.font.charToGlyph(char);
  return g.index !== 0;
}