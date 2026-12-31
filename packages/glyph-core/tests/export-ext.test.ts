import { describe, it, expect } from 'vitest';
import { generateExport, generatePair } from '../src/export';
import type { GlyphResult } from '../src/types';

const glyphs: GlyphResult[] = [
  { char: '青', unicode: 0x9752, bitmap: { width: 16, height: 16, pixels: new Uint8Array(256) }, bytes: new Uint8Array([0x01, 0x02, 0xfe, 0xff]), missing: false },
  { char: 'A', unicode: 0x41, bitmap: { width: 16, height: 16, pixels: new Uint8Array(256) }, bytes: new Uint8Array([0x10, 0x20, 0x30, 0x40]), missing: false },
];
const base = { fontName: '测试', width: 16, height: 16, pack: { mode: 'pageV' as const, bitOrder: 'lsb' as const, polarity: 'yin' as const }, withIndex: true, bytesPerLine: 8, arrayName: 'Font16' };

describe('导出扩展选项', () => {
  it('十六进制小写', () => {
    const code = generateExport(glyphs, { ...base, format: 'c-stm32', hexCase: 'lower' });
    expect(code).toContain('0xfe,0xff');
    expect(code).not.toContain('0xFE');
  });
  it('按 Unicode 排序后 A 在青前', () => {
    const code = generateExport(glyphs, { ...base, format: 'c-stm32', sort: 'unicode' });
    expect(code.indexOf('U+0041')).toBeLessThan(code.indexOf('U+9752'));
  });
  it('Arduino PROGMEM', () => {
    const code = generateExport(glyphs, { ...base, format: 'arduino' });
    expect(code).toContain('#include <avr/pgmspace.h>');
    expect(code).toContain('PROGMEM');
  });
  it('U8g2 附 XBM 位序说明', () => {
    const code = generateExport(glyphs, { ...base, format: 'u8g2' });
    expect(code).toContain('u8g2_DrawXBM');
  });
  it('MicroPython framebuf bytearray + 位序对照', () => {
    const code = generateExport(glyphs, { ...base, format: 'mpy' });
    expect(code).toContain('bytearray(b\'');
    expect(code).toContain('MONO_VLSB');
  });
  it('示例注释含查找函数与页数', () => {
    const code = generateExport(glyphs, { ...base, format: 'c-stm32', withExample: true, sort: 'unicode' });
    expect(code).toContain('find_glyph');
    expect(code).toContain('page < 2');
  });
  it('多帧元数据写入头部', () => {
    const code = generateExport(glyphs, { ...base, format: 'c-stm32', frames: [{ name: 'f0', delayMs: 100 }, { name: 'f1', delayMs: 200 }] });
    expect(code).toContain('动画序列: 2 帧');
    expect(code).toContain('200ms');
  });
  it('成对 .h/.c：guard + extern + 数量宏', () => {
    const { h, c } = generatePair(glyphs, { ...base, format: 'c-stm32' });
    expect(h).toContain('#ifndef FONT16_H');
    expect(h).toContain('extern const uint8_t Font16[][4];');
    expect(h).toContain('#define Font16_COUNT 2');
    expect(c).toContain('#include "Font16.h"');
    expect(c).toContain('const uint8_t Font16[][4]');
  });
});