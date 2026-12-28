/** BDF 点阵字体解析（用于内置像素字体，原生点阵、无锯齿、逐位精确）。 */

export interface BdfGlyph {
  width: number;
  height: number;
  xoff: number;
  yoff: number;
  advance: number;
  pixels: Uint8Array; // width*height, 1=墨迹
}

export interface BitmapFont {
  kind: 'bitmap';
  name: string;
  pixelSize: number;
  ascent: number;
  descent: number;
  glyphs: Map<string, BdfGlyph>;
}

export function parseBdf(text: string, name = 'pixel'): BitmapFont {
  const lines = text.split(/\r?\n/);
  const glyphs = new Map<string, BdfGlyph>();
  let ascent = 0, descent = 0, pixelSize = 0;
  let i = 0;
  const next = () => lines[i++];
  while (i < lines.length) {
    const line = next();
    if (line.startsWith('FONT_ASCENT')) ascent = parseInt(line.split(/\s+/)[1], 10);
    else if (line.startsWith('FONT_DESCENT')) descent = parseInt(line.split(/\s+/)[1], 10);
    else if (line.startsWith('SIZE')) pixelSize = parseInt(line.split(/\s+/)[1], 10);
    else if (line.startsWith('STARTCHAR')) {
      let encoding = -1, advance = 0, bw = 0, bh = 0, bx = 0, by = 0;
      const rows: number[] = [];
      let inBitmap = false;
      while (i < lines.length) {
        const l = next();
        if (l.startsWith('ENDCHAR')) break;
        if (inBitmap) {
          const t = l.trim();
          if (t && /^[0-9A-Fa-f]+$/.test(t)) rows.push(parseInt(t, 16));
          continue;
        }
        if (l.startsWith('ENCODING')) encoding = parseInt(l.split(/\s+/)[1], 10);
        else if (l.startsWith('DWIDTH')) advance = parseInt(l.split(/\s+/)[1], 10);
        else if (l.startsWith('BBX')) {
          const p = l.split(/\s+/);
          bw = +p[1]; bh = +p[2]; bx = +p[3]; by = +p[4];
        } else if (l.startsWith('BITMAP')) inBitmap = true;
      }
      if (encoding < 0 || bw <= 0 || bh <= 0) continue;
      const pixels = new Uint8Array(bw * bh);
      const rowBytes = Math.ceil(bw / 8);
      for (let y = 0; y < bh; y++) {
        const row = rows[y] ?? 0;
        for (let x = 0; x < bw; x++) {
          const byteIdx = x >> 3;
          const byte = (row >> ((rowBytes - 1 - byteIdx) * 8)) & 0xff;
          pixels[y * bw + x] = (byte >> (7 - (x & 7))) & 1;
        }
      }
      glyphs.set(String.fromCodePoint(encoding), { width: bw, height: bh, xoff: bx, yoff: by, advance, pixels });
    }
  }
  if (!ascent && !descent) { ascent = pixelSize; descent = 0; }
  return { kind: 'bitmap', name, pixelSize, ascent, descent, glyphs };
}

export function bitmapHasGlyph(f: BitmapFont, char: string): boolean {
  return char === ' ' || f.glyphs.has(char);
}

/** 紧凑 JSON 字库格式（构建期由 BDF 转换，base64  packed 像素）。 */
export interface BitmapFontJson {
  name: string;
  pixelSize: number;
  ascent: number;
  descent: number;
  glyphs: Record<string, [number, number, number, number, number, string]>;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 将紧凑 JSON 字库还原为 BitmapFont。 */
export function loadBitmapFontJson(data: BitmapFontJson): BitmapFont {
  const glyphs = new Map<string, BdfGlyph>();
  for (const [ch, entry] of Object.entries(data.glyphs)) {
    const [w, h, xoff, yoff, advance, b64] = entry;
    const bytes = base64ToBytes(b64);
    const rb = Math.ceil(w / 8);
    const pixels = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const byte = bytes[y * rb + (x >> 3)] ?? 0;
        pixels[y * w + x] = (byte >> (7 - (x & 7))) & 1;
      }
    }
    glyphs.set(ch, { width: w, height: h, xoff, yoff, advance, pixels });
  }
  return { kind: 'bitmap', name: data.name, pixelSize: data.pixelSize, ascent: data.ascent, descent: data.descent, glyphs };
}