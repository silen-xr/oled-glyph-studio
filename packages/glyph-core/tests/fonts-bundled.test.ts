import { describe, it, expect } from 'vitest';
import { loadBitmapFontJson, makeGlyph, fontHasGlyph } from '../src/index';
import fusionJson from '../../../apps/web/src/assets/fusion-pixel-12px.json';
import ark10Json from '../../../apps/web/src/assets/ark-pixel-10px.json';
import ark12Json from '../../../apps/web/src/assets/ark-pixel-12px.json';

const PO = { mode: 'pageV' as const, bitOrder: 'lsb' as const, polarity: 'yin' as const };

describe('内置点阵字库（缝合像素 / 方舟像素）', () => {
  it('缝合像素 12px 覆盖中文且取模非缺字', () => {
    const src = loadBitmapFontJson(fusionJson as any);
    expect(src.kind).toBe('bitmap');
    expect(fontHasGlyph(src, '流')).toBe(true);
    const g = makeGlyph(src, '中', 16, 16, PO, {});
    expect(g.missing).toBe(false);
    expect(g.bytes.length).toBe(32);
    expect(g.bytes.some((b) => b !== 0)).toBe(true);
  });

  it('方舟像素 10px 小字取模非缺字', () => {
    const src = loadBitmapFontJson(ark10Json as any);
    expect(fontHasGlyph(src, '中')).toBe(true);
    const g = makeGlyph(src, '中', 16, 16, PO, {});
    expect(g.missing).toBe(false);
    expect(g.bytes.length).toBe(32);
  });

  it('字库元数据正确（尺寸/基线）', () => {
    const fusion = loadBitmapFontJson(fusionJson as any);
    const ark10 = loadBitmapFontJson(ark10Json as any);
    const ark12 = loadBitmapFontJson(ark12Json as any);
    expect((fusion as any).pixelSize).toBe(12);
    expect((ark10 as any).pixelSize).toBe(10);
    expect((ark12 as any).pixelSize).toBe(12);
    expect((fusion as any).ascent).toBeGreaterThan(0);
  });
});