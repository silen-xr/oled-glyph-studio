import { describe, it, expect } from 'vitest';
import { rasterizeContours, flattenPath } from '../src/raster';

describe('栅格化：扫描线填充 + 超采样', () => {
  it('实心矩形 12×12 中 (2,2)-(10,10) → x,y∈[2,9] 为墨迹', () => {
    const rect: Array<[number, number]> = [[2, 2], [10, 2], [10, 10], [2, 10]];
    const bmp = rasterizeContours([rect], 12, 12, 0.5, 4);
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        const want = x >= 2 && x < 10 && y >= 2 && y < 10 ? 1 : 0;
        expect(bmp.pixels[y * 12 + x]).toBe(want);
      }
    }
  });

  it('非零环绕：反向内轮廓形成孔洞', () => {
    const outer: Array<[number, number]> = [[1, 1], [11, 1], [11, 11], [1, 11]];
    const inner: Array<[number, number]> = [[4, 4], [4, 8], [8, 8], [8, 4]]; // 与外轮廓反向
    const bmp = rasterizeContours([outer, inner], 12, 12, 0.5, 4);
    expect(bmp.pixels[2 * 12 + 2]).toBe(1);   // 边框有墨迹
    expect(bmp.pixels[6 * 12 + 6]).toBe(0);   // 中心孔洞
  });

  it('阈值影响边缘：高阈值收缩，低阈值扩张', () => {
    const rect: Array<[number, number]> = [[2.4, 2.4], [9.6, 2.4], [9.6, 9.6], [2.4, 9.6]];
    const low = rasterizeContours([rect], 12, 12, 0.2, 4);
    const high = rasterizeContours([rect], 12, 12, 0.8, 4);
    const count = (b: typeof low) => b.pixels.reduce((s, v) => s + v, 0);
    expect(count(low)).toBeGreaterThanOrEqual(count(high));
  });

  it('flattenPath 将二次贝塞尔展平为多段折线', () => {
    const contours = flattenPath([
      { type: 'M', x: 0, y: 0 },
      { type: 'Q', x1: 5, y1: 10, x: 10, y: 0 },
      { type: 'Z' },
    ] as any, 16);
    expect(contours.length).toBe(1);
    expect(contours[0].length).toBeGreaterThan(10);
  });
});