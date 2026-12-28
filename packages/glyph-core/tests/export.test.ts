import { describe, it, expect } from 'vitest';
import { generateExport, generateBin } from '../src/export';
import { parseHexBytes } from '../src/pack';
import type { GlyphResult } from '../src/types';

const glyphs: GlyphResult[] = [
  { char: '青', unicode: 0x9752, bitmap: { width: 16, height: 16, pixels: new Uint8Array(256) }, bytes: new Uint8Array([0x01, 0x02, 0xfe, 0xff]), missing: false },
  { char: 'A', unicode: 0x41, bitmap: { width: 16, height: 16, pixels: new Uint8Array(256) }, bytes: new Uint8Array([0x10, 0x20, 0x30, 0x40]), missing: false },
];
const base = { fontName: '测试', width: 16, height: 16, pack: { mode: 'pageV' as const, bitOrder: 'lsb' as const, polarity: 'yin' as const }, withIndex: true, bytesPerLine: 8, arrayName: 'Font16' };

describe('导出格式', () => {
  it('C STM32 含数组与索引，字节可被逆向提取还原', () => {
    const code = generateExport(glyphs, { ...base, format: 'c-stm32' });
    expect(code).toContain('const uint8_t Font16[][4]');
    expect(code).toContain('GlyphIndex');
    expect(code).toContain('U+9752');
    const extracted = parseHexBytes(code.split('Font16_index')[0]);
    expect(Array.from(extracted)).toEqual([0x01, 0x02, 0xfe, 0xff, 0x10, 0x20, 0x30, 0x40]);
  });
  it('C51 使用 code 关键字', () => {
    const code = generateExport(glyphs, { ...base, format: 'c51' });
    expect(code).toContain('unsigned char code Font16[][4]');
  });
  it('汇编 DB 带 h 后缀', () => {
    const code = generateExport(glyphs, { ...base, format: 'asm' });
    expect(code).toContain('DB 01H,02H,FEH,FFH');
  });
  it('Python 字典', () => {
    const code = generateExport(glyphs, { ...base, format: 'python' });
    expect(code).toContain('FONT = {');
    expect(code).toContain('bytes([1,2,254,255])');
  });
  it('JSON 含元信息', () => {
    const obj = JSON.parse(generateExport(glyphs, { ...base, format: 'json' }));
    expect(obj.mode).toBe('pageV');
    expect(obj.glyphs[0].unicode).toBe(0x9752);
  });
  it('BIN 顺序拼接', () => {
    expect(Array.from(generateBin(glyphs))).toEqual([1, 2, 254, 255, 16, 32, 48, 64]);
  });
});