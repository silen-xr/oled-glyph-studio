import { describe, it, expect } from 'vitest';
import { decodeGif } from '../src/gif';

/** 构造最小 GIF：clear-code 技巧保持码宽不变（每像素前插 clear）。 */
function buildGif(frames: Array<{ pixels: number[]; delayCs: number }>, w: number, h: number): Uint8Array {
  const bytes: number[] = [];
  const push = (...b: number[]) => bytes.push(...b);
  const u16 = (v: number) => push(v & 0xff, (v >> 8) & 0xff);
  push(...'GIF89a'.split('').map((c) => c.charCodeAt(0)));
  u16(w); u16(h);
  push(0x80, 0, 0); // GCT 2 色
  push(0, 0, 0, 255, 255, 255); // 0=黑 1=白
  for (const f of frames) {
    push(0x21, 0xf9, 4, 0x08, f.delayCs & 0xff, (f.delayCs >> 8) & 0xff, 0, 0); // disposal=2
    push(0x2c); u16(0); u16(0); u16(w); u16(h); push(0);
    push(2); // LZW min code size
    const codes: number[] = [];
    for (const p of f.pixels) codes.push(4, p);
    codes.push(5);
    let acc = 0, nbits = 0;
    const data: number[] = [];
    for (const c of codes) {
      acc |= c << nbits; nbits += 3;
      while (nbits >= 8) { data.push(acc & 0xff); acc >>= 8; nbits -= 8; }
    }
    if (nbits) data.push(acc & 0xff);
    push(data.length, ...data, 0);
  }
  push(0x3b);
  return new Uint8Array(bytes);
}

describe('GIF 拆帧', () => {
  it('单帧像素与延时正确', () => {
    const gif = buildGif([{ pixels: [0, 1, 1, 0], delayCs: 10 }], 2, 2);
    const r = decodeGif(gif);
    expect([r.width, r.height]).toEqual([2, 2]);
    expect(r.frames.length).toBe(1);
    expect(Array.from(r.frames[0].gray)).toEqual([0, 255, 255, 0]);
    expect(r.frames[0].delayMs).toBe(100);
  });
  it('多帧 + disposal=2 清屏合成', () => {
    const gif = buildGif([
      { pixels: [0, 0, 0, 0], delayCs: 5 },
      { pixels: [1, 1, 1, 1], delayCs: 20 },
    ], 2, 2);
    const r = decodeGif(gif);
    expect(r.frames.length).toBe(2);
    expect(Array.from(r.frames[0].gray)).toEqual([0, 0, 0, 0]);
    expect(Array.from(r.frames[1].gray)).toEqual([255, 255, 255, 255]);
    expect(r.frames[1].delayMs).toBe(200);
  });
  it('非 GIF 抛错', () => {
    expect(() => decodeGif(new Uint8Array([1, 2, 3, 4, 5, 6, 7]))).toThrow();
  });
});