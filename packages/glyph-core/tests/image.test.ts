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

  it('pad：内容缩进内边距区域并保持居中', () => {
    // 16x16 全黑 → pad=4 后只有中央 8x8 点亮
    const g = new Uint8Array(16 * 16).fill(0);
    const b = imageToBitmap(g, 16, 16, { targetW: 16, targetH: 16, pad: 4 });
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const want = x >= 4 && x < 12 && y >= 4 && y < 12 ? 1 : 0;
      expect(b.pixels[y * 16 + x]).toBe(want);
    }
    // 默认 pad=0 与旧行为一致（全点亮）
    const b0 = imageToBitmap(g, 16, 16, { targetW: 16, targetH: 16 });
    expect(b0.pixels.every((v) => v === 1)).toBe(true);
  });

  it('pad 超界被钳制，不会产生空画布', () => {
    const g = new Uint8Array([0, 255, 255, 255]);
    const b = imageToBitmap(g, 2, 2, { targetW: 4, targetH: 4, pad: 99 });
    expect(b.pixels.some((v) => v === 1)).toBe(true);
  });

  it('dilate：单个墨点膨胀为 3x3（默认 0 不变）', () => {
    const g = new Uint8Array(8 * 8).fill(255);
    g[3 * 8 + 3] = 0; // 仅 (3,3) 为黑
    const b0 = imageToBitmap(g, 8, 8, { targetW: 8, targetH: 8 });
    expect(b0.pixels.filter((v) => v).length).toBe(1);
    const b1 = imageToBitmap(g, 8, 8, { targetW: 8, targetH: 8, dilate: 1 });
    expect(b1.pixels.filter((v) => v).length).toBe(9);
    for (let y = 2; y <= 4; y++) for (let x = 2; x <= 4; x++) expect(b1.pixels[y * 8 + x]).toBe(1);
    // dilate 后再 invert：线加粗后整体反色
    const b2 = imageToBitmap(g, 8, 8, { targetW: 8, targetH: 8, dilate: 1, invert: true });
    expect(b2.pixels.filter((v) => v).length).toBe(64 - 9);
  });

  it('dilate 对细线有效：阈值保留的墨迹可继续加粗', () => {
    // 32x32 白底，一条 1px 黑竖线在 x=15
    const g = new Uint8Array(32 * 32).fill(255);
    for (let y = 0; y < 32; y++) g[y * 32 + 15] = 0;
    const base = { targetW: 12, targetH: 12, threshold: 0.25 };
    const thin = imageToBitmap(g, 32, 32, base);
    const thick = imageToBitmap(g, 32, 32, { ...base, dilate: 1 });
    const count = (b: { pixels: Uint8Array }) => b.pixels.filter((v) => v).length;
    expect(count(thin)).toBeGreaterThan(0);
    expect(count(thick)).toBeGreaterThan(count(thin));
  });
});