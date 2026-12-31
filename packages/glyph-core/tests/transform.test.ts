import { describe, it, expect } from 'vitest';
import { transformBitmap, shiftBitmap, flipBitmap } from '../src/transform';
import { createBitmap } from '../src/types';

const pattern = () => {
  const b = createBitmap(3, 2);
  b.pixels.set([1, 0, 0, 0, 1, 0]);
  return b;
};

describe('几何变换', () => {
  it('旋转 90° 尺寸互换且位置正确', () => {
    const r = transformBitmap(pattern(), 90);
    expect([r.width, r.height]).toEqual([2, 3]);
    // src(0,0)→dst(1,0); src(1,1)→dst(0,1)
    expect(Array.from(r.pixels)).toEqual([0, 1, 1, 0, 0, 0]);
  });
  it('90° + 270° = 恒等', () => {
    const b = pattern();
    const back = transformBitmap(transformBitmap(b, 90), 270);
    expect(Array.from(back.pixels)).toEqual(Array.from(b.pixels));
  });
  it('180° 两次 = 恒等；镜像两次 = 恒等', () => {
    const b = pattern();
    expect(Array.from(transformBitmap(transformBitmap(b, 180), 180).pixels)).toEqual(Array.from(b.pixels));
    expect(Array.from(flipBitmap(flipBitmap(b, 'h'), 'h').pixels)).toEqual(Array.from(b.pixels));
    expect(Array.from(flipBitmap(flipBitmap(b, 'v'), 'v').pixels)).toEqual(Array.from(b.pixels));
  });
  it('水平镜像位置正确', () => {
    const f = flipBitmap(pattern(), 'h');
    expect(Array.from(f.pixels)).toEqual([0, 0, 1, 0, 1, 0]);
  });
  it('平移不循环、出界丢弃', () => {
    const s = shiftBitmap(pattern(), 1, 0);
    expect(Array.from(s.pixels)).toEqual([0, 1, 0, 0, 0, 1]);
    const back = shiftBitmap(s, -1, 0);
    expect(Array.from(back.pixels)).toEqual(Array.from(pattern().pixels));
  });
});