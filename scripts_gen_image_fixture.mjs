// 生成图片取模金标准测试夹具：24x24 RGBA PNG（filter 0，zlib deflate）。
// 用法：node scripts_gen_image_fixture.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const W = 24, H = 24;
const rgba = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    let r = 255, g = 255, b = 255, a = 255;
    if (y < 8 && x < 8) { r = g = b = 0; }                    // 纯黑块
    else if (y < 8 && x < 16) { r = g = b = 128; }            // 中灰块（阈值边界）
    else if (y < 16 && x < 16) { r = g = b = 0; a = 128; }    // 半透明黑（白底合成）
    else if (y < 16) { r = 255; g = 0; b = 0; }               // 纯红（亮度权重）
    else if (y === 16) { r = g = b = x * 10; }                // 横向灰阶（盒式平均）
    else if (y >= 20 && x >= 12 && x < 20) { r = g = b = 0; } // 底部黑条
    rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = a;
  }
}
const raw = Buffer.alloc(H * (W * 4 + 1));
for (let y = 0; y < H; y++) {
  raw[y * (W * 4 + 1)] = 0;
  rgba.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
}
const crcTable = [...Array(256)].map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
mkdirSync(new URL('./packages/glyph-core/tests/fixtures/', import.meta.url), { recursive: true });
writeFileSync(new URL('./packages/glyph-core/tests/fixtures/image-24.png', import.meta.url), png);
console.log('FIXTURE_OK', png.length, 'bytes');