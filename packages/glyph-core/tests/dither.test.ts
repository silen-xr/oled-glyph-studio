import { describe, it, expect } from 'vitest';
import { imageToBitmap, cropWhiteBorder, adjustGray } from '../src/image';

const fill = (w: number, h: number, v: number) => new Uint8Array(w * h).fill(v);

describe('二值化算法', () => {
  it('默认与显式 threshold 逐位一致（历史行为不变）', () => {
    const g = fill(8, 8, 100);
    const a = imageToBitmap(g, 8, 8, { targetW: 8, targetH: 8 });
    const b = imageToBitmap(g, 8, 8, { targetW: 8, targetH: 8, dither: 'threshold' });
    expect(Array.from(a.pixels)).toEqual(Array.from(b.pixels));
    expect(Array.from(a.pixels)).toEqual(Array.from(fill(8, 8, 1)));
  });
  it('Floyd-Steinberg：中灰产生混合点且密度接近平均暗度', () => {
    const g = fill(16, 16, 128); // 暗度 0.498
    const bmp = imageToBitmap(g, 16, 16, { targetW: 16, targetH: 16, dither: 'floyd' });
    const sum = bmp.pixels.reduce((s, v) => s + v, 0);
    expect(sum).toBeGreaterThan(16 * 16 * 0.35);
    expect(sum).toBeLessThan(16 * 16 * 0.65);
    const again = imageToBitmap(g, 16, 16, { targetW: 16, targetH: 16, dither: 'floyd' });
    expect(Array.from(again.pixels)).toEqual(Array.from(bmp.pixels));
  });
  it('Atkinson 与 Bayer 在中灰下均产生 0/1 混合', () => {
    const g = fill(16, 16, 128);
    for (const dither of ['atkinson', 'bayer'] as const) {
      const bmp = imageToBitmap(g, 16, 16, { targetW: 16, targetH: 16, dither });
      const sum = bmp.pixels.reduce((s, v) => s + v, 0);
      expect(sum).toBeGreaterThan(0);
      expect(sum).toBeLessThan(256);
    }
  });
  it('反相翻转结果', () => {
    const g = fill(8, 8, 100);
    const a = imageToBitmap(g, 8, 8, { targetW: 8, targetH: 8 });
    const b = imageToBitmap(g, 8, 8, { targetW: 8, targetH: 8, invert: true });
    expect(Array.from(b.pixels)).toEqual(Array.from(a.pixels).map((v) => (v ? 0 : 1)));
  });
});

describe('预处理', () => {
  it('自动裁白边后等比放大铺满', () => {
    const g = fill(8, 8, 255);
    for (let y = 3; y < 5; y++) for (let x = 3; x < 5; x++) g[y * 8 + x] = 0;
    const bmp = imageToBitmap(g, 8, 8, { targetW: 4, targetH: 4, autoCrop: true });
    expect(Array.from(bmp.pixels)).toEqual(Array.from(fill(4, 4, 1)));
  });
  it('cropWhiteBorder 全白原样返回', () => {
    const g = fill(4, 4, 255);
    const c = cropWhiteBorder(g, 4, 4);
    expect(c.width).toBe(4);
    expect(c.height).toBe(4);
  });
  it('亮度/对比度线性调整并钳位', () => {
    const g = new Uint8Array([0, 128, 255]);
    const up = adjustGray(g, 100, 0);
    expect(up[0]).toBeGreaterThan(0);
    expect(up[2]).toBe(255);
    const down = adjustGray(g, -100, 0);
    expect(down[0]).toBe(0);
    expect(down[2]).toBeLessThan(255);
  });
  it('cover 等比铺满裁切两侧', () => {
    const g = new Uint8Array(4 * 2);
    for (let y = 0; y < 2; y++) { g[y * 4 + 0] = 0; g[y * 4 + 1] = 0; g[y * 4 + 2] = 255; g[y * 4 + 3] = 255; }
    const bmp = imageToBitmap(g, 4, 2, { targetW: 2, targetH: 2, fit: 'cover' });
    expect(Array.from(bmp.pixels)).toEqual([1, 0, 1, 0]);
  });
});