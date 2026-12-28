import { createBitmap, type Bitmap } from './types.js';

export interface PathCommand {
  type: 'M' | 'L' | 'C' | 'Q' | 'Z';
  x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number;
}

/** 将 opentype 路径命令（屏幕坐标，y 向下）展平为闭合多边形轮廓。 */
export function flattenPath(commands: PathCommand[], subdivisions = 24): Array<Array<[number, number]>> {
  const contours: Array<Array<[number, number]>> = [];
  let cur: Array<[number, number]> = [];
  let cx = 0, cy = 0, sx = 0, sy = 0;
  const push = (x: number, y: number) => cur.push([x, y]);
  for (const cmd of commands) {
    switch (cmd.type) {
      case 'M':
        if (cur.length > 1) contours.push(cur);
        cur = []; cx = cmd.x!; cy = cmd.y!; sx = cx; sy = cy; push(cx, cy);
        break;
      case 'L':
        cx = cmd.x!; cy = cmd.y!; push(cx, cy);
        break;
      case 'C': {
        const x0 = cx, y0 = cy, x1 = cmd.x1!, y1 = cmd.y1!, x2 = cmd.x2!, y2 = cmd.y2!, x3 = cmd.x!, y3 = cmd.y!;
        for (let i = 1; i <= subdivisions; i++) {
          const t = i / subdivisions, mt = 1 - t;
          push(
            mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * x2 + t * t * t * x3,
            mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * y2 + t * t * t * y3,
          );
        }
        cx = x3; cy = y3;
        break;
      }
      case 'Q': {
        const x0 = cx, y0 = cy, x1 = cmd.x1!, y1 = cmd.y1!, x2 = cmd.x!, y2 = cmd.y!;
        for (let i = 1; i <= subdivisions; i++) {
          const t = i / subdivisions, mt = 1 - t;
          push(mt * mt * x0 + 2 * mt * t * x1 + t * t * x2, mt * mt * y0 + 2 * mt * t * y1 + t * t * y2);
        }
        cx = x2; cy = y2;
        break;
      }
      case 'Z':
        if (cur.length) { push(sx, sy); contours.push(cur); cur = []; }
        cx = sx; cy = sy;
        break;
    }
  }
  if (cur.length > 1) contours.push(cur);
  return contours;
}

/**
 * 扫描线填充（非零环绕规则）+ 超采样 + 阈值二值化。
 * 不依赖任何平台 Canvas，保证三端逐位一致。
 */
export function rasterizeContours(
  contours: Array<Array<[number, number]>>,
  width: number,
  height: number,
  threshold = 0.5,
  supersample = 4,
): Bitmap {
  const S = supersample, sw = width * S, sh = height * S;
  const sub = new Uint8Array(sw * sh);
  interface Edge { x0: number; y0: number; x1: number; y1: number; dir: number }
  const edges: Edge[] = [];
  for (const c of contours) {
    for (let i = 0; i < c.length; i++) {
      const [ax, ay] = c[i];
      const [bx, by] = c[(i + 1) % c.length];
      const y0 = ay * S, y1 = by * S;
      if (y0 === y1) continue;
      edges.push({ x0: ax * S, y0, x1: bx * S, y1, dir: y1 > y0 ? 1 : -1 });
    }
  }
  for (let yc = 0; yc < sh; yc++) {
    const y = yc + 0.5;
    const xs: Array<{ x: number; dir: number }> = [];
    for (const e of edges) {
      const minY = Math.min(e.y0, e.y1), maxY = Math.max(e.y0, e.y1);
      if (y < minY || y >= maxY) continue;
      const t = (y - e.y0) / (e.y1 - e.y0);
      xs.push({ x: e.x0 + t * (e.x1 - e.x0), dir: e.dir });
    }
    xs.sort((a, b) => a.x - b.x);
    let wind = 0;
    for (let i = 0; i < xs.length - 1; i++) {
      wind += xs[i].dir;
      if (wind !== 0) {
        const xa = Math.max(0, Math.ceil(xs[i].x - 0.5));
        const xb = Math.min(sw - 1, Math.ceil(xs[i + 1].x - 0.5) - 1);
        for (let x = xa; x <= xb; x++) sub[yc * sw + x] = 1;
      }
    }
  }
  const bmp = createBitmap(width, height);
  const total = S * S, thr = threshold * total;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let cnt = 0;
      for (let dy = 0; dy < S; dy++)
        for (let dx = 0; dx < S; dx++)
          cnt += sub[(y * S + dy) * sw + (x * S + dx)];
      bmp.pixels[y * width + x] = cnt >= thr ? 1 : 0;
    }
  }
  return bmp;
}