import { describe, it, expect } from 'vitest';
import { pack, unpack, byteLayout, bytesPerGlyph, parseHexBytes } from '../src/pack';
import { createBitmap, type Bitmap, type ScanMode, type BitOrder, type Polarity } from '../src/types';

const hex = (s: string) => new Uint8Array(s.trim().split(/\s+/).map((x) => parseInt(x, 16)));
const toHex = (b: Uint8Array) => Array.from(b).map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join(' ');

/**
 * 金标准：公开“中”字 16×16 字模（来源 go-tools.org 在线取模，与 PCtoLCD2002 一致）。
 * 用逐行式顺向数据反解出参考点阵，再断言其余扫描方式/走向的打包结果与公开数据逐位相同。
 */
const ZHONG_ROW_MSB = hex(`
01 00 01 00 01 00 01 00 3F F8 21 08 21 08 21 08
21 08 21 08 3F F8 21 08 01 00 01 00 01 00 01 00`);
const ZHONG_ROW_LSB = hex(`
80 00 80 00 80 00 80 00 FC 1F 84 10 84 10 84 10
84 10 84 10 FC 1F 84 10 80 00 80 00 80 00 80 00`);
const ZHONG_COL_MSB = hex(`
00 00 00 00 0F F0 08 20 08 20 08 20 08 20 FF FF
08 20 08 20 08 20 08 20 0F F0 00 00 00 00 00 00`);
const ZHONG_COL_LSB = hex(`
00 00 00 00 F0 0F 10 04 10 04 10 04 10 04 FF FF
10 04 10 04 10 04 10 04 F0 0F 00 00 00 00 00 00`);
const ZHONG_PAGEV_MSB = hex(`
00 00 0F 08 08 08 08 FF 08 08 08 08 0F 00 00 00
00 00 F0 20 20 20 20 FF 20 20 20 20 F0 00 00 00`);

function zhongBitmap(): Bitmap {
  return unpack(ZHONG_ROW_MSB, 16, 16, { mode: 'row', bitOrder: 'msb', polarity: 'yin' });
}

describe('金标准对拍：公开“中”字 16×16 字模', () => {
  const bmp = zhongBitmap();
  it('逐行式 顺向', () => {
    expect(toHex(pack(bmp, { mode: 'row', bitOrder: 'msb', polarity: 'yin' }))).toBe(toHex(ZHONG_ROW_MSB));
  });
  it('逐行式 逆向', () => {
    expect(toHex(pack(bmp, { mode: 'row', bitOrder: 'lsb', polarity: 'yin' }))).toBe(toHex(ZHONG_ROW_LSB));
  });
  it('逐列式 顺向', () => {
    expect(toHex(pack(bmp, { mode: 'col', bitOrder: 'msb', polarity: 'yin' }))).toBe(toHex(ZHONG_COL_MSB));
  });
  it('逐列式 逆向', () => {
    expect(toHex(pack(bmp, { mode: 'col', bitOrder: 'lsb', polarity: 'yin' }))).toBe(toHex(ZHONG_COL_LSB));
  });
  it('列行式 顺向（SSD1306 页顺序）', () => {
    expect(toHex(pack(bmp, { mode: 'pageV', bitOrder: 'msb', polarity: 'yin' }))).toBe(toHex(ZHONG_PAGEV_MSB));
  });
  it('阳码 = 阴码逐位取反', () => {
    const yin = pack(bmp, { mode: 'pageV', bitOrder: 'lsb', polarity: 'yin' });
    const yang = pack(bmp, { mode: 'pageV', bitOrder: 'lsb', polarity: 'yang' });
    expect(Array.from(yang)).toEqual(Array.from(yin).map((x) => x ^ 0xff));
  });
});

describe('行列式（bandH）手工算例 16×8', () => {
  // 左带 cols4-7 全行有墨迹(0x0F)，右带 cols8-11 全行有墨迹(0xF0)
  const bmp = createBitmap(16, 8);
  for (let y = 0; y < 8; y++) {
    for (let x = 4; x < 12; x++) bmp.pixels[y * 16 + x] = 1;
  }
  it('bandH 顺向 = 左带8字节0F + 右带8字节F0', () => {
    const expectBytes = new Uint8Array([...Array(8).fill(0x0f), ...Array(8).fill(0xf0)]);
    expect(toHex(pack(bmp, { mode: 'bandH', bitOrder: 'msb', polarity: 'yin' }))).toBe(toHex(expectBytes));
  });
  it('同行优先 row 顺向 = 每行 0F F0', () => {
    const expectBytes = new Uint8Array(Array.from({ length: 8 }, () => [0x0f, 0xf0]).flat());
    expect(toHex(pack(bmp, { mode: 'row', bitOrder: 'msb', polarity: 'yin' }))).toBe(toHex(expectBytes));
  });
  it('col 顺向：col4-11=FF 其余=00', () => {
    const expectBytes = new Uint8Array(Array.from({ length: 16 }, (_, x) => (x >= 4 && x < 12 ? 0xff : 0x00)));
    expect(toHex(pack(bmp, { mode: 'col', bitOrder: 'msb', polarity: 'yin' }))).toBe(toHex(expectBytes));
  });
});

// 确定性伪随机
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('往返一致性：pack → unpack 无损（全组合 × 多尺寸）', () => {
  const modes: ScanMode[] = ['row', 'col', 'pageV', 'bandH'];
  const orders: BitOrder[] = ['msb', 'lsb'];
  const pols: Polarity[] = ['yin', 'yang'];
  const sizes: Array<[number, number]> = [[8, 8], [16, 16], [12, 12], [5, 7], [24, 24], [13, 19], [8, 16], [10, 10], [128, 64], [128, 32]];
  for (const [w, h] of sizes) {
    for (const mode of modes) {
      for (const bitOrder of orders) {
        for (const polarity of pols) {
          it(`${w}x${h} ${mode}/${bitOrder}/${polarity}`, () => {
            const rnd = mulberry32(w * 1000 + h * 7 + mode.length * 31 + (bitOrder === 'msb' ? 1 : 2) + (polarity === 'yin' ? 3 : 5));
            const bmp = createBitmap(w, h);
            for (let i = 0; i < bmp.pixels.length; i++) bmp.pixels[i] = rnd() < 0.4 ? 1 : 0;
            const bytes = pack(bmp, { mode, bitOrder, polarity });
            const back = unpack(bytes, w, h, { mode, bitOrder, polarity });
            expect(Array.from(back.pixels)).toEqual(Array.from(bmp.pixels));
          });
        }
      }
    }
  }
});

describe('字节数与补零规则', () => {
  it('16×16 各方式均 32 字节', () => {
    for (const m of ['row', 'col', 'pageV', 'bandH'] as ScanMode[]) expect(bytesPerGlyph(16, 16, m)).toBe(32);
  });
  it('8×16 各方式均 16 字节', () => {
    for (const m of ['row', 'col', 'pageV', 'bandH'] as ScanMode[]) expect(bytesPerGlyph(8, 16, m)).toBe(16);
  });
  it('12×12 → 24 字节（非8倍数补零）', () => {
    for (const m of ['row', 'col', 'pageV', 'bandH'] as ScanMode[]) expect(bytesPerGlyph(12, 12, m)).toBe(24);
  });
  it('5×7：横向方式 7 字节，纵向方式 5 字节', () => {
    expect(bytesPerGlyph(5, 7, 'row')).toBe(7);
    expect(bytesPerGlyph(5, 7, 'bandH')).toBe(7);
    expect(bytesPerGlyph(5, 7, 'col')).toBe(5);
    expect(bytesPerGlyph(5, 7, 'pageV')).toBe(5);
  });
});

describe('parseHexBytes', () => {
  it('提取 C 数组中的 0x 字节', () => {
    expect(Array.from(parseHexBytes('{0x01,0x00,0x3F,0xF8, /* 中 */ 0x21}'))).toEqual([1, 0, 0x3f, 0xf8, 0x21]);
  });
  it('提取汇编 DB 的 h 后缀字节', () => {
    expect(Array.from(parseHexBytes('DB 01H,00H,3FH,F8H'))).toEqual([1, 0, 0x3f, 0xf8]);
  });
});