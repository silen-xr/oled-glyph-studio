/**
 * GIF87a/89a 拆帧（纯 TS、零 DOM）：LZW 解码 + 隔行还原 +  disposal 合成。
 * 输出整幅画布的灰度帧序列（透明按白底），供图片取模管线逐帧二值化。
 */

export interface GifFrame {
  gray: Uint8Array;
  delayMs: number;
}

export interface GifResult {
  width: number;
  height: number;
  frames: GifFrame[];
}

class BitReader {
  private pos = 0;
  constructor(private data: Uint8Array) {}
  read(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const byte = this.data[this.pos >> 3] ?? 0;
      v |= ((byte >> (this.pos & 7)) & 1) << i;
      this.pos++;
    }
    return v;
  }
  get done(): boolean { return this.pos >= this.data.length * 8; }
}

function lzwDecode(data: Uint8Array, minCodeSize: number, pixelCount: number): Uint8Array {
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  let codeSize = minCodeSize + 1;
  let dict: number[][] = [];
  const resetDict = () => {
    dict = [];
    for (let i = 0; i < clear; i++) dict.push([i]);
    dict.push([], []);
    codeSize = minCodeSize + 1;
  };
  resetDict();
  const out = new Uint8Array(pixelCount);
  let oi = 0;
  let prev: number[] | null = null;
  const br = new BitReader(data);
  while (oi < pixelCount && !br.done) {
    const code = br.read(codeSize);
    if (code === clear) { resetDict(); prev = null; continue; }
    if (code === end) break;
    let entry: number[];
    if (code < dict.length && dict[code].length) entry = dict[code];
    else if (prev && code === dict.length) entry = [...prev, prev[0]];
    else break; // 损坏流：停止
    for (const v of entry) { if (oi < pixelCount) out[oi++] = v; }
    if (prev) {
      dict.push([...prev, entry[0]]);
      if (dict.length === (1 << codeSize) && codeSize < 12) codeSize++;
    }
    prev = entry;
  }
  return out;
}

export function decodeGif(buf: Uint8Array): GifResult {
  const sig = String.fromCharCode(...buf.subarray(0, 6));
  if (sig !== 'GIF87a' && sig !== 'GIF89a') throw new Error('不是 GIF 文件');
  let p = 6;
  const u16 = () => { const v = buf[p] | (buf[p + 1] << 8); p += 2; return v; };
  const width = u16(), height = u16();
  const packed = buf[p++];
  p += 2; // bg color, aspect
  let gct: Uint8Array | null = null;
  if (packed & 0x80) {
    const n = 3 * (1 << ((packed & 7) + 1));
    gct = buf.subarray(p, p + n); p += n;
  }
  // 画布索引缓冲：-1 = 透明（合成时按白底）
  let canvas = new Int16Array(width * height).fill(-1);
  let disposal = 0, delayCs = 10, transparent = -1;
  const frames: GifFrame[] = [];

  const subBlocks = (): Uint8Array => {
    const chunks: number[] = [];
    while (p < buf.length) {
      const n = buf[p++];
      if (!n) break;
      for (let i = 0; i < n; i++) chunks.push(buf[p++]);
    }
    return new Uint8Array(chunks);
  };

  while (p < buf.length) {
    const block = buf[p++];
    if (block === 0x3b) break;
    if (block === 0x21) {
      const label = buf[p++];
      if (label === 0xf9) {
        const n = buf[p++];
        const gp = buf[p];
        disposal = (gp >> 2) & 7;
        delayCs = buf[p + 1] | (buf[p + 2] << 8);
        transparent = (gp & 1) ? buf[p + 3] : -1;
        p += n;
        while (p < buf.length && buf[p]) p += buf[p] + 1;
        p++;
      } else {
        subBlocks();
      }
      continue;
    }
    if (block !== 0x2c) continue;
    const left = u16(), top = u16(), fw = u16(), fh = u16();
    const ip = buf[p++];
    let palette = gct;
    if (ip & 0x80) {
      const n = 3 * (1 << ((ip & 7) + 1));
      palette = buf.subarray(p, p + n); p += n;
    }
    const interlace = !!(ip & 0x40);
    const minCode = buf[p++];
    const indices = lzwDecode(subBlocks(), minCode, fw * fh);
    // 隔行还原
    let rows = indices;
    if (interlace) {
      rows = new Uint8Array(fw * fh);
      const passes: Array<[number, number]> = [[0, 8], [4, 8], [2, 4], [1, 2]];
      let src = 0;
      for (const [start, step] of passes) {
        for (let y = start; y < fh; y += step) {
          rows.set(indices.subarray(src, src + fw), y * fw);
          src += fw;
        }
      }
    }
    const snapshot = disposal === 3 ? new Int16Array(canvas) : null;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const idx = rows[y * fw + x];
        if (idx === transparent) continue;
        const cx = left + x, cy = top + y;
        if (cx < width && cy < height) canvas[cy * width + cx] = idx;
      }
    }
    // 合成灰度帧（透明→白）
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < canvas.length; i++) {
      const idx = canvas[i];
      if (idx < 0 || !palette) { gray[i] = 255; continue; }
      const r = palette[idx * 3], g = palette[idx * 3 + 1], b = palette[idx * 3 + 2];
      gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }
    frames.push({ gray, delayMs: Math.max(20, delayCs * 10) });
    // 处置方式作用于下一帧前的画布
    if (disposal === 2) {
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < fw; x++) {
          const cx = left + x, cy = top + y;
          if (cx < width && cy < height) canvas[cy * width + cx] = -1;
        }
    } else if (disposal === 3 && snapshot) {
      canvas = snapshot;
    }
    disposal = 0; transparent = -1;
  }
  if (!frames.length) throw new Error('GIF 中没有可用帧');
  return { width, height, frames };
}