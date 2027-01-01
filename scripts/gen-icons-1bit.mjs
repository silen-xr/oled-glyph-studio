// 生成内置 1-bit 嵌入式图标库数据（16×16）到 packages/glyph-core/src/iconData.ts
// 用法：node scripts/gen-icons-1bit.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const N = 16;
const RAD = Math.PI / 180;

const grid = () => new Uint8Array(N * N);
const px = (g, x, y, v = 1) => { if (x >= 0 && x < N && y >= 0 && y < N) g[y * N + x] = v; };
const rect = (g, x, y, w, h, v = 1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(g, i, j, v); };
const frame = (g, x, y, w, h) => {
  for (let i = x; i < x + w; i++) { px(g, i, y); px(g, i, y + h - 1); }
  for (let j = y; j < y + h; j++) { px(g, x, j); px(g, x + w - 1, j); }
};
const circle = (g, cx, cy, r, v = 1) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    if (dx * dx + dy * dy <= r * r) g[y * N + x] = v;
  }
};
const ring = (g, cx, cy, rO, rI, v = 1) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d <= rO && d > rI) g[y * N + x] = v;
  }
};
const line = (g, x0, y0, x1, y1, w = 1.2, v = 1) => {
  const half = w / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const pxc = x + 0.5, pyc = y + 0.5;
    const vx = x1 - x0, vy = y1 - y0;
    const len2 = vx * vx + vy * vy || 1;
    let t = ((pxc - x0) * vx + (pyc - y0) * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = x0 + vx * t, qy = y0 + vy * t;
    if (Math.hypot(pxc - qx, pyc - qy) <= half) g[y * N + x] = v;
  }
};
const poly = (g, pts, v = 1) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px0 = x + 0.5, py0 = y + 0.5;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > py0) !== (yj > py0) && px0 < ((xj - xi) * (py0 - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) g[y * N + x] = v;
  }
};
// 角度：0° = +x 方向，顺时针为正（y 向下）；区间 [a0, a1]（a1 可小于 a0 表示跨越）
const arc = (g, cx, cy, r, width, a0, a1, v = 1) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (Math.abs(d - r) > width / 2) continue;
    let a = Math.atan2(dy, dx) / RAD;
    let s = a0, e = a1;
    while (a < s) a += 360;
    while (e < s) e += 360;
    if (a <= e) g[y * N + x] = v;
  }
};

function wifiArc(g, r, halfAngle) {
  arc(g, 8, 12.6, r, 1.7, -90 - halfAngle, -90 + halfAngle);
}
function dot(g) { rect(g, 7, 11, 2, 2); }
function speaker(g) {
  poly(g, [[2, 5.5], [5, 5.5], [8.5, 2], [8.5, 14], [5, 10.5], [2, 10.5]]);
}

const defs = [];
function def(id, name, category, fn) {
  const g = grid();
  fn(g);
  defs.push({ id, name, category, rows: toRows(g) });
}
function toRows(g) {
  const rows = [];
  for (let y = 0; y < N; y++) {
    let s = '';
    for (let x = 0; x < N; x++) s += g[y * N + x] ? '#' : '.';
    rows.push(s);
  }
  return rows;
}

// ============ 电源与电量 ============
def('battery_full', '电池满', 'power', (g) => { frame(g, 1, 4, 12, 9); rect(g, 13, 7, 2, 3); rect(g, 3, 6, 8, 5); });
def('battery_3', '电池 3 格', 'power', (g) => { frame(g, 1, 4, 12, 9); rect(g, 13, 7, 2, 3); rect(g, 3, 6, 6, 5); });
def('battery_2', '电池 2 格', 'power', (g) => { frame(g, 1, 4, 12, 9); rect(g, 13, 7, 2, 3); rect(g, 3, 6, 4, 5); });
def('battery_1', '电池 1 格', 'power', (g) => { frame(g, 1, 4, 12, 9); rect(g, 13, 7, 2, 3); rect(g, 3, 6, 2, 5); });
def('battery_empty', '空电', 'power', (g) => { frame(g, 1, 4, 12, 9); rect(g, 13, 7, 2, 3); });
def('charging', '充电中', 'power', (g) => {
  frame(g, 1, 4, 12, 9); rect(g, 13, 7, 2, 3);
  poly(g, [[9.7, 3.3], [5.8, 8.8], [8.2, 8.8], [7.0, 12.8], [10.7, 7.3], [8.3, 7.3]]);
});

// ============ 连接与状态 ============
def('wifi_strong', 'WiFi 强', 'conn', (g) => { dot(g); wifiArc(g, 4.2, 58); wifiArc(g, 8.2, 50); wifiArc(g, 12.2, 38); });
def('wifi_medium', 'WiFi 中', 'conn', (g) => { dot(g); wifiArc(g, 4.2, 58); wifiArc(g, 8.2, 50); });
def('wifi_weak', 'WiFi 弱', 'conn', (g) => { dot(g); wifiArc(g, 4.2, 58); });
def('wifi_off', 'WiFi 断开', 'conn', (g) => {
  dot(g); wifiArc(g, 4.2, 58); wifiArc(g, 8.2, 50); wifiArc(g, 12.2, 38);
  line(g, 13.2, 2.8, 2.8, 13.2, 2.2);
});
def('bluetooth', '蓝牙', 'conn', (g) => {
  line(g, 7.5, 1.5, 10.5, 4.5, 1.3);
  line(g, 10.5, 4.5, 4.5, 10.5, 1.3);
  line(g, 4.5, 4.5, 10.5, 10.5, 1.3);
  line(g, 10.5, 10.5, 7.5, 13.5, 1.3);
  line(g, 7.5, 1.5, 7.5, 13.5, 1.3);
});
def('gps', '定位', 'conn', (g) => {
  circle(g, 8, 6.6, 5.0);
  poly(g, [[3.2, 9.4], [12.8, 9.4], [8, 15.2]]);
  circle(g, 8, 6.6, 2.2, 0);
});
def('signal', '信号格', 'conn', (g) => {
  rect(g, 1, 10, 2, 3); rect(g, 5, 8, 2, 5); rect(g, 9, 6, 2, 7); rect(g, 13, 4, 2, 9);
});

// ============ 环境与传感器 ============
def('thermometer', '温度计', 'env', (g) => {
  rect(g, 7, 1, 2, 10);
  circle(g, 8, 11.2, 3.4);
  rect(g, 10, 3, 2, 1); rect(g, 10, 5, 2, 1); rect(g, 10, 7, 2, 1);
});
def('droplet', '湿度水滴', 'env', (g) => {
  circle(g, 8, 10.3, 4.6);
  poly(g, [[8, 0.8], [4.2, 7.6], [11.8, 7.6]]);
});
def('sun', '太阳', 'env', (g) => {
  circle(g, 8, 8, 3.4);
  for (let k = 0; k < 8; k++) {
    const a = k * 45 * RAD;
    line(g, 8 + Math.cos(a) * 5.3, 8 + Math.sin(a) * 5.3, 8 + Math.cos(a) * 7.4, 8 + Math.sin(a) * 7.4, 1.6);
  }
});
def('moon', '月亮', 'env', (g) => {
  circle(g, 8, 8, 5.9);
  circle(g, 11.4, 5.8, 5.1, 0);
});
def('cloud', '云', 'env', (g) => {
  circle(g, 5.2, 9.6, 3.0);
  circle(g, 9.4, 8.0, 3.6);
  circle(g, 12.6, 10.4, 2.6);
  rect(g, 4, 10, 10, 3);
});
def('fan', '风扇', 'env', (g) => {
  for (const a of [-90, 30, 150]) {
    circle(g, 8 + Math.cos(a * RAD) * 4.2, 8 + Math.sin(a * RAD) * 4.2, 2.7);
  }
  circle(g, 8, 8, 1.6);
});

// ============ 系统与控件 ============
def('gear', '设置齿轮', 'sys', (g) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - 8, dy = y + 0.5 - 8, d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    if (d <= 2.2) g[y * N + x] = 0;
    else if (d <= 5.0) g[y * N + x] = 1;
    else if (d <= 6.9 && Math.cos(a * 8) > 0.45) g[y * N + x] = 1;
  }
});
def('lock', '锁定', 'sys', (g) => {
  arc(g, 8, 7.6, 3.6, 1.9, 180, 360);
  rect(g, 3, 4, 2, 6); rect(g, 11, 4, 2, 6);
  rect(g, 2, 7, 12, 7);
  circle(g, 8, 10.3, 1.8, 0);
  rect(g, 7, 10, 2, 3, 0);
});
def('unlock', '解锁', 'sys', (g) => {
  arc(g, 8, 7.6, 3.6, 1.9, 185, 305);
  rect(g, 3, 4, 2, 6);
  rect(g, 2, 7, 12, 7);
  circle(g, 8, 10.3, 1.8, 0);
  rect(g, 7, 10, 2, 3, 0);
});
def('volume', '音量', 'sys', (g) => {
  speaker(g);
  arc(g, 8.6, 8, 3.6, 1.5, -58, 58);
  arc(g, 8.6, 8, 6.0, 1.5, -55, 55);
});
def('mute', '静音', 'sys', (g) => {
  speaker(g);
  line(g, 10.5, 5.5, 14, 9, 1.7);
  line(g, 14, 5.5, 10.5, 9, 1.7);
});
def('home', '首页', 'sys', (g) => {
  poly(g, [[8, 1.2], [15, 8.2], [1, 8.2]]);
  rect(g, 2, 8, 12, 6);
  rect(g, 6, 10, 4, 4, 0);
});
def('refresh', '刷新', 'sys', (g) => {
  arc(g, 8, 8, 5.0, 1.7, 40, 272);
  const a = 318 * RAD;
  const P = [8 + 5.0 * Math.cos(a), 8 + 5.0 * Math.sin(a)];
  const t = [-Math.sin(a), Math.cos(a)];
  const n = [Math.cos(a), Math.sin(a)];
  poly(g, [
    [P[0] + t[0] * 2.9, P[1] + t[1] * 2.9],
    [P[0] + n[0] * 1.9, P[1] + n[1] * 1.9],
    [P[0] - n[0] * 1.9, P[1] - n[1] * 1.9],
  ]);
});
def('warning', '警告', 'sys', (g) => {
  poly(g, [[8, 1.2], [14.8, 13.8], [1.2, 13.8]]);
  poly(g, [[8, 4.7], [12, 12.1], [4, 12.1]], 0);
  rect(g, 7, 5, 2, 4);
  rect(g, 7, 10, 2, 2);
});
def('check', '成功勾', 'sys', (g) => {
  line(g, 2.6, 8.2, 6.3, 12, 2.3);
  line(g, 6.3, 12, 13.4, 3.8, 2.3);
});
def('close', '关闭叉', 'sys', (g) => {
  line(g, 3.2, 3.2, 12.6, 12.6, 2.3);
  line(g, 12.6, 3.2, 3.2, 12.6, 2.3);
});
def('info', '信息', 'sys', (g) => {
  ring(g, 8, 8, 6.9, 4.9);
  rect(g, 7, 4, 2, 2);
  rect(g, 7, 7, 2, 5);
});

// ============ 导航与媒体 ============
def('arrow_up', '上箭头', 'nav', (g) => { poly(g, [[8, 1.6], [14.1, 8.6], [10.1, 8.6], [10.1, 14.4], [5.9, 14.4], [5.9, 8.6], [1.9, 8.6]]); });
def('arrow_down', '下箭头', 'nav', (g) => { poly(g, [[8, 14.4], [14.1, 7.4], [10.1, 7.4], [10.1, 1.6], [5.9, 1.6], [5.9, 7.4], [1.9, 7.4]]); });
def('arrow_left', '左箭头', 'nav', (g) => { poly(g, [[1.6, 8], [8.6, 1.9], [8.6, 5.9], [14.4, 5.9], [14.4, 10.1], [8.6, 10.1], [8.6, 14.1]]); });
def('arrow_right', '右箭头', 'nav', (g) => { poly(g, [[14.4, 8], [7.4, 1.9], [7.4, 5.9], [1.6, 5.9], [1.6, 10.1], [7.4, 10.1], [7.4, 14.1]]); });
def('play', '播放', 'nav', (g) => { poly(g, [[4.2, 2.2], [13.4, 7.5], [4.2, 12.8]]); });
def('pause', '暂停', 'nav', (g) => { rect(g, 4, 2, 3, 12); rect(g, 9, 2, 3, 12); });
def('stop', '停止', 'nav', (g) => { rect(g, 4, 4, 8, 8); });
def('plus', '加', 'nav', (g) => { line(g, 7.5, 2.8, 7.5, 13.2, 2.2); line(g, 2.8, 7.5, 13.2, 7.5, 2.2); });
def('minus', '减', 'nav', (g) => { line(g, 2.8, 7.5, 13.2, 7.5, 2.2); });

// ============ 输出 ============
const header = `// 本文件由 scripts/gen-icons-1bit.mjs 生成，请勿手改点阵数据；修改图形请改生成器后重新运行。
// 39 个 16×16 内置 1-bit 嵌入式图标（'#' = 点亮/墨迹，'.' = 背景）。

export type IconCategory = 'power' | 'conn' | 'env' | 'sys' | 'nav';

export interface IconDef {
  id: string;
  /** 中文名称。 */
  name: string;
  category: IconCategory;
  width: number;
  height: number;
  /** 16 行 × 16 列字符点阵。 */
  rows: string[];
}

export const ICON_SIZE = ${N};

export const ICONS: IconDef[] = [
`;
let body = '';
for (const d of defs) {
  body += `  {\n    id: '${d.id}',\n    name: '${d.name}',\n    category: '${d.category}',\n    width: ${N},\n    height: ${N},\n    rows: [\n`;
  for (const r of d.rows) body += `      '${r}',\n`;
  body += `    ],\n  },\n`;
}
const footer = `];
`;
const outPath = resolve(ROOT, 'packages/glyph-core/src/iconData.ts');
writeFileSync(outPath, header + body + footer, 'utf8');
console.log(`generated ${defs.length} icons → ${outPath}`);

// 控制台打印 ASCII 拼图供人工目检（每行 8 个图标）
for (let start = 0; start < defs.length; start += 8) {
  const chunk = defs.slice(start, start + 8);
  console.log('\n' + chunk.map((c) => c.id.padEnd(17)).join(''));
  for (let y = 0; y < N; y++) console.log(chunk.map((c) => c.rows[y].padEnd(17)).join(''));
}
