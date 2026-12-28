import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { grayFromRGBA, imageToBitmap, pack, unpack } from '../src';

/**
 * 图片取模金标准对拍：固定 PNG 夹具（scripts_gen_image_fixture.mjs 生成）
 * → 灰度 → 二值化/适配 → 打包，字节写死为回归基线。
 * 任何 image/pack 行为变更必须先解释字节差异再更新基线。
 */
const png = PNG.sync.read(readFileSync(new URL('./fixtures/image-24.png', import.meta.url)));
const gray = grayFromRGBA(png.data, png.width, png.height);

const CASES = [
  {
    name: 'contain 16x16 · pageV · lsb · 阴码',
    opts: { targetW: 16, targetH: 16 },
    pack: { mode: 'pageV', bitOrder: 'lsb', polarity: 'yin' },
    golden: [255, 255, 255, 255, 255, 255, 224, 224, 224, 224, 255, 255, 255, 255, 255, 255, 7, 7, 7, 7, 7, 7, 7, 7, 231, 227, 227, 231, 227, 195, 3, 3],
  },
  {
    name: 'stretch 12x8 · col · msb · 阳码',
    opts: { targetW: 12, targetH: 8, fit: 'stretch' },
    pack: { mode: 'col', bitOrder: 'msb', polarity: 'yang' },
    golden: [7, 7, 7, 7, 231, 231, 230, 230, 6, 6, 7, 7],
  },
  {
    name: 'contain 16x16 · 阈值0.35 · 反色 · bandH · lsb · 阴码',
    opts: { targetW: 16, targetH: 16, threshold: 0.35, invert: true },
    pack: { mode: 'bandH', bitOrder: 'lsb', polarity: 'yin' },
    golden: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 192, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 224, 192, 192],
  },
] as const;

describe('图片取模金标准（固定 PNG → 字节）', () => {
  it('夹具为 24x24 RGBA', () => {
    expect(png.width).toBe(24);
    expect(png.height).toBe(24);
  });

  for (const c of CASES) {
    it(c.name + ' 字节与基线逐位一致', () => {
      const bmp = imageToBitmap(gray, png.width, png.height, c.opts as any);
      const bytes = pack(bmp, c.pack as any);
      expect(Array.from(bytes)).toEqual([...c.golden]);
    });

    it(c.name + ' 打包→解包往返无损', () => {
      const bmp = imageToBitmap(gray, png.width, png.height, c.opts as any);
      const bytes = pack(bmp, c.pack as any);
      const back = unpack(bytes, c.opts.targetW, c.opts.targetH, c.pack as any);
      expect(Array.from(back.pixels)).toEqual(Array.from(bmp.pixels));
    });
  }
});