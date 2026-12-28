import { describe, it, expect } from 'vitest';
import data from '../../../apps/web/src/assets/ark-pixel-12px.json';
import { loadBitmapFontJson } from '../src/bdf';
import { makeGlyph } from '../src/index';
import type { PackOptions } from '../src/types';

const font = loadBitmapFontJson(data as any);
const packOpts: PackOptions = { mode: 'pageV', bitOrder: 'lsb', polarity: 'yin' };

describe('内置方舟像素 12px 字库', () => {
  it('覆盖常用汉字与 ASCII', () => {
    for (const c of ['青', '岛', '大', '学', '中', 'A', '0', '流', '沙']) expect(font.glyphs.has(c)).toBe(true);
    expect(font.ascent).toBe(10);
    expect(font.descent).toBe(2);
  });
  it('渲染“中”12×12 非空、确定、24 字节', () => {
    const g = makeGlyph(font, '中', 12, 12, packOpts);
    expect(g.missing).toBe(false);
    const ink = g.bitmap.pixels.reduce((s, v) => s + v, 0);
    expect(ink).toBeGreaterThan(20);
    expect(g.bytes.length).toBe(24);
    const g2 = makeGlyph(font, '中', 12, 12, packOpts);
    expect(Array.from(g2.bytes)).toEqual(Array.from(g.bytes));
  });
  it('ASCII 半宽：16 字格中 A 宽 8', () => {
    const g = makeGlyph(font, 'A', 16, 16, packOpts, { halfWidthAscii: true });
    expect(g.bitmap.width).toBe(8);
  });
  it('缺字返回空白并标记 missing', () => {
    const g = makeGlyph(font, '\uFFFF', 12, 12, packOpts);
    expect(g.missing).toBe(true);
    expect(g.bitmap.pixels.reduce((s, v) => s + v, 0)).toBe(0);
  });
  it('空格为空白但不算缺字', () => {
    const g = makeGlyph(font, ' ', 12, 12, packOpts);
    expect(g.missing).toBe(false);
  });
});