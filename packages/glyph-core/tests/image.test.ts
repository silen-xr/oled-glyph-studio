import { describe, it, expect } from 'vitest';
import { grayFromRGBA, imageToBitmap, pack, unpack } from '../src';

describe('grayFromRGBA', () => {
  it('黑/白/透明灰度正确', () => {
    // 黑、白、半透明黑(按白底合成→中灰)、纯红
    const rgba = new Uint8ClampedArray([
      0, 0, 0, 255,
      255, 255, 255, 255,
      0, 0, 0, 128,
      255, 0, 0, 255,
    ]);
    const g = grayFromRGBA(rgba, 4, 1);
    expect(g[0]).toBe(0);
    expect(g[1]).toBe(255);
    expect(g[2]).toBeGreaterThan(100); // 半透明黑合成后偏亮
    expect(g[2]).toBeLessThan(160);
    expect(g[3]).toBe(Math.round(0.299 * 255));
  });
});

describe('imageToBitmap', () => {
  // 2x2 源：左上黑、其余白
  const src = new Uint8Array([0, 255, 255, 255]);

  it('contain 放大到 4x4：左上 2x2 点亮', () => {
    const b = imageToBitmap(src, 2, 2, { targetW: 4, targetH: 4 });
    expect(b.width).toBe(4); expect(b.height).toBe(4);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const want = x < 2 && y < 2 ? 1 : 0;
      expect(b.pixels[y * 4 + x]).toBe(want);
    }
  });

  it('invert 反色', () => {
    const b = imageToBitmap(src, 2, 2, { targetW: 2, targetH: 2, invert: true });
    expect(Array.from(b.pixels)).toEqual([0, 1, 1, 1]);
  });

  it('threshold 提高后黑仍亮、中灰不亮', () => {
    const g = new Uint8Array([0, 128, 200, 255]);
    const lo = imageToBitmap(g, 2, 2, { targetW: 2, targetH: 2, threshold: 0.2 });
    const hi = imageToBitmap(g, 2, 2, { targetW: 2, targetH: 2, threshold: 0.6 });
    expect(lo.pixels[0]).toBe(1);
    expect(lo.pixels[1]).toBe(1); // 128 → 暗度0.498 >= 0.2
    expect(hi.pixels[1]).toBe(0); // 0.498 < 0.6
    expect(hi.pixels[0]).toBe(1);
  });

  it('stretch 非等比铺满', () => {
    const b = imageToBitmap(src, 2, 2, { targetW: 4, targetH: 2, fit: 'stretch' });
    // 源左上黑 → 目标左半上行点亮
    expect(b.pixels[0]).toBe(1); expect(b.pixels[1]).toBe(1);
    expect(b.pixels[2]).toBe(0); expect(b.pixels[4]).toBe(0);
  });

  it('contain 留白区域为背景', () => {
    // 1x2 源(上黑下白) 放到 4x4 → 居中 2 行? s=min(4/1,4/2)=2 → drawn 2x4, offX=1
    const g = new Uint8Array([0, 255]);
    const b = imageToBitmap(g, 1, 2, { targetW: 4, targetH: 4 });
    expect(b.pixels[0]).toBe(0); // 左留白
    expect(b.pixels[1]).toBe(1); // 黑
    expect(b.pixels[3]).toBe(0); // 右留白
  });

  it('打包→解包往返无损（复用 pack/unpack）', () => {
    const b = imageToBitmap(src, 2, 2, { targetW: 16, targetH: 16 });
    for (const mode of ['row', 'col', 'pageV', 'bandH'] as const) {
      const bytes = pack(b, { mode, bitOrder: 'lsb', polarity: 'yin' });
      const back = unpack(bytes, 16, 16, { mode, bitOrder: 'lsb', polarity: 'yin' });
      expect(Array.from(back.pixels)).toEqual(Array.from(b.pixels));
    }
  });
});