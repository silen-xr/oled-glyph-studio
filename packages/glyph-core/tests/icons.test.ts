import { describe, it, expect } from 'vitest';
import {
  ICONS,
  ICON_CATEGORIES,
  ICON_SIZE,
  iconBitmap,
  iconPixels,
  iconToBitmap,
  pack,
  unpack,
} from '../src';

describe('内置图标库数据', () => {
  it('数量 30–40，覆盖 5 个分类', () => {
    expect(ICONS.length).toBeGreaterThanOrEqual(30);
    expect(ICONS.length).toBeLessThanOrEqual(40);
    expect(ICON_CATEGORIES.map((c) => c.id)).toEqual(['power', 'conn', 'env', 'sys', 'nav']);
    for (const c of ICON_CATEGORIES) {
      expect(ICONS.some((i) => i.category === c.id)).toBe(true);
    }
  });

  it('每个图标 16×16 且非空、非全满、无重复 id', () => {
    const ids = new Set<string>();
    for (const icon of ICONS) {
      expect(ids.has(icon.id)).toBe(false);
      ids.add(icon.id);
      expect(icon.width).toBe(ICON_SIZE);
      expect(icon.height).toBe(ICON_SIZE);
      expect(icon.rows.length).toBe(ICON_SIZE);
      for (const row of icon.rows) expect(row.length).toBe(ICON_SIZE);
      const lit = iconPixels(icon).filter((v) => v).length;
      expect(lit).toBeGreaterThan(12);
      expect(lit).toBeLessThan(16 * 16 * 0.7);
    }
  });

  it('关键图标都在（电池满/空/充电、wifi、蓝牙、gps、信号、温度计、水滴、太阳、月亮、云、风扇、齿轮、锁/解锁、喇叭/静音、首页、刷新、警告、勾、叉、信息、四箭头、播放/暂停/停止、加减）', () => {
    const want = [
      'battery_full', 'battery_3', 'battery_2', 'battery_1', 'battery_empty', 'charging',
      'wifi_strong', 'wifi_medium', 'wifi_weak', 'wifi_off', 'bluetooth', 'gps', 'signal',
      'thermometer', 'droplet', 'sun', 'moon', 'cloud', 'fan',
      'gear', 'lock', 'unlock', 'volume', 'mute', 'home', 'refresh', 'warning', 'check', 'close', 'info',
      'arrow_up', 'arrow_down', 'arrow_left', 'arrow_right', 'play', 'pause', 'stop', 'plus', 'minus',
    ];
    for (const id of want) expect(ICONS.some((i) => i.id === id)).toBe(true);
  });

  it('iconBitmap 与 rows 逐位一致', () => {
    for (const icon of ICONS) {
      const bmp = iconBitmap(icon);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        expect(bmp.pixels[y * 16 + x]).toBe(icon.rows[y][x] === '#' ? 1 : 0);
      }
    }
  });
});

describe('iconToBitmap 放置与缩放', () => {
  const icon = ICONS.find((i) => i.id === 'check')!;

  it('center 同尺寸：与源逐位一致', () => {
    const b = iconToBitmap(icon, 16, 16, 'center');
    expect(Array.from(b.pixels)).toEqual(Array.from(iconBitmap(icon).pixels));
  });

  it('center 到 24×24：居中偏移 4px', () => {
    const src = iconBitmap(icon);
    const b = iconToBitmap(icon, 24, 24, 'center');
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const sx = x - 4, sy = y - 4;
      const want = sx >= 0 && sx < 16 && sy >= 0 && sy < 16 ? src.pixels[sy * 16 + sx] : 0;
      expect(b.pixels[y * 24 + x]).toBe(want);
    }
  });

  it('center 到更小尺寸 12×12：居中裁剪不缩放', () => {
    const src = iconBitmap(icon);
    const b = iconToBitmap(icon, 12, 12, 'center');
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      expect(b.pixels[y * 12 + x]).toBe(src.pixels[(y + 2) * 16 + (x + 2)]);
    }
  });

  it('scale 到 32×32：最近邻 2 倍放大（像素块、锐利）', () => {
    const b = iconToBitmap(icon, 32, 32, 'scale');
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      expect(b.pixels[y * 32 + x]).toBe(icon.rows[y >> 1][x >> 1] === '#' ? 1 : 0);
    }
  });

  it('scale 到 12×12：宽高精确为目标尺寸且有内容', () => {
    const b = iconToBitmap(icon, 12, 12, 'scale');
    expect(b.width).toBe(12);
    expect(b.height).toBe(12);
    expect(b.pixels.filter((v) => v).length).toBeGreaterThan(4);
  });

  it('scale 非方形目标（24×12）：等比适配并居中', () => {
    const b = iconToBitmap(icon, 24, 12, 'scale');
    expect(b.width).toBe(24);
    expect(b.height).toBe(12);
    // 12 高 → 内容铺满 12 行，横向居中（左右各留 6 列）
    for (let y = 0; y < 12; y++) {
      expect(b.pixels[y * 24 + 0]).toBe(0);
      expect(b.pixels[y * 24 + 23]).toBe(0);
    }
  });

  it('图标放置后打包 → 反解逐位一致（走现有 pack/unpack）', () => {
    const b = iconToBitmap(icon, 24, 24, 'scale');
    for (const mode of ['row', 'col', 'pageV', 'bandH'] as const) {
      for (const polarity of ['yin', 'yang'] as const) {
        const bytes = pack(b, { mode, bitOrder: 'lsb', polarity });
        const back = unpack(bytes, 24, 24, { mode, bitOrder: 'lsb', polarity });
        expect(Array.from(back.pixels)).toEqual(Array.from(b.pixels));
      }
    }
  });
});
