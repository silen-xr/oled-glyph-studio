import type { GlyphResult, PackOptions } from './types.js';
import { SCAN_MODE_LABEL } from './types.js';

export type ExportFormat = 'c-stm32' | 'c51' | 'asm' | 'python' | 'json' | 'arduino' | 'u8g2' | 'mpy';

export interface ExportOptions {
  format: ExportFormat;
  fontName: string;
  width: number;
  height: number;
  pack: PackOptions;
  withIndex: boolean;
  bytesPerLine: number;
  arrayName: string;
  /** 十六进制大小写，默认 upper（与历史输出一致）。 */
  hexCase?: 'upper' | 'lower';
  /** 字符排序：input=保持输入顺序；unicode=按码点升序（便于二分查找）。默认 input。 */
  sort?: 'input' | 'unicode';
  /** C · STM32 / Arduino 模式下附带最小查找/显示示例注释。默认 false。 */
  withExample?: boolean;
  /** 多帧动画元数据（图片序列/GIF）：写入头部注释。 */
  frames?: Array<{ name: string; delayMs: number }>;
}

const makeHex = (c: 'upper' | 'lower') => (b: number) => {
  const s = b.toString(16).padStart(2, '0');
  return '0x' + (c === 'upper' ? s.toUpperCase() : s);
};

function header(o: ExportOptions): string {
  const pol = o.pack.polarity === 'yin' ? '阴码' : '阳码';
  const ord = o.pack.bitOrder === 'msb' ? '顺向(高位在前)' : '逆向(低位在前)';
  const lines = [
    '/* 由 OLED取模台 · 流沙技术 生成',
    ` * 字体: ${o.fontName}   点阵: ${o.width}x${o.height}`,
    ` * 取模: ${SCAN_MODE_LABEL[o.pack.mode]} / ${pol} / ${ord}`,
    ` * 字符数: 见数组   每字符字节数: 按扫描方式与补零规则确定 */`,
  ];
  if (o.frames && o.frames.length > 1) {
    lines.push(`/* 动画序列: ${o.frames.length} 帧`);
    o.frames.forEach((f, i) => lines.push(` *   帧${i}: ${f.name}  时长 ${f.delayMs}ms`));
    lines.push(' * 播放: 按帧序写入显存，每帧间隔 delayMs */');
  }
  return lines.join('\n');
}

function chunkBytes(bytes: Uint8Array, perLine: number, indent: string, hex: (b: number) => string): string {
  const lines: string[] = [];
  for (let i = 0; i < bytes.length; i += perLine) {
    lines.push(indent + Array.from(bytes.slice(i, i + perLine)).map(hex).join(','));
  }
  return lines.join(',\n');
}

function utf8Literal(char: string): string {
  return '"' + Array.from(char).map((c) => {
    const cp = c.codePointAt(0)!;
    if (cp === 0x22) return '\\"';
    if (cp === 0x5c) return '\\\\';
    if (cp >= 0x20 && cp <= 0x7e) return c;
    // UTF-8 字节转义，避免源文件编码问题
    const bytes = new TextEncoder().encode(c);
    return Array.from(bytes).map((b) => '\\x' + b.toString(16).padStart(2, '0')).join('');
  }).join('') + '"';
}

function sortedGlyphs(glyphs: GlyphResult[], o: ExportOptions): GlyphResult[] {
  return o.sort === 'unicode' ? [...glyphs].sort((a, b) => a.unicode - b.unicode) : glyphs;
}

const EXAMPLE_C = (name: string, bpg: number, sorted: boolean, height: number) => `
/* ---- 最小使用示例（按需裁剪） ----
 * 查找: ${sorted ? '索引已按 Unicode 升序，可二分查找' : '索引为输入顺序，线性查找'}
 * static const GlyphIndex *find_glyph(uint32_t cp) {
 *   ${sorted ? `int lo = 0, hi = ${name}_COUNT - 1;
 *   while (lo <= hi) { int mid = (lo + hi) / 2;
 *     if (${name}_index[mid].unicode == cp) return &${name}_index[mid];
 *     if (${name}_index[mid].unicode < cp) lo = mid + 1; else hi = mid - 1; }
 *   return 0;` : `for (int i = 0; i < ${name}_COUNT; i++)
 *     if (${name}_index[i].unicode == cp) return &${name}_index[i];
 *   return 0;`}
 * }
 * 显示: 列行式/逆向/阴码 时字节序与 SSD1306 显存一致，可按页 memcpy：
 *   for (page = 0; page < ${Math.ceil(height / 8)}; page++) ...  // 页数 = ceil(点阵高/8)
 *   ssd1306_write_data(${name}[idx], ${bpg});                // 整字一次性写入
 * 逐行式/逆向/阴码 时位序与 XBM 一致，可直接 u8g2_DrawXBM(u8g2, x, y, w, h, ${name}[idx]);
 */`;

export function generateExport(glyphs: GlyphResult[], o: ExportOptions): string {
  const list = sortedGlyphs(glyphs, o);
  const name = o.arrayName || `Font_${o.width}x${o.height}`;
  const bpg = list.length ? list[0].bytes.length : 0;
  const head = header(o);
  const hex = makeHex(o.hexCase ?? 'upper');

  if (o.format === 'json') {
    return JSON.stringify({
      generator: 'OLED取模台 · 流沙技术',
      font: o.fontName, width: o.width, height: o.height,
      mode: o.pack.mode, polarity: o.pack.polarity, bitOrder: o.pack.bitOrder,
      glyphs: list.map((g) => ({ char: g.char, unicode: g.unicode, bytes: Array.from(g.bytes) })),
      ...(o.frames && o.frames.length > 1 ? { frames: o.frames } : {}),
    }, null, 2);
  }

  if (o.format === 'python') {
    const lines = list.map((g) => `    ${JSON.stringify(g.char)}: bytes([${Array.from(g.bytes).join(',')}]),  # U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')}`);
    return `# 由 OLED取模台 · 流沙技术 生成\n# 字体 ${o.fontName} ${o.width}x${o.height} ${SCAN_MODE_LABEL[o.pack.mode]}\nFONT = {\n${lines.join('\n')}\n}\n`;
  }

  if (o.format === 'mpy') {
    const esc = (b: number) => '\\x' + b.toString(16).padStart(2, '0');
    const lines = list.map((g) => `    ${JSON.stringify(g.char)}: bytearray(b'${Array.from(g.bytes).map(esc).join('')}'),  # U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')}`);
    return [
      '# 由 OLED取模台 · 流沙技术 生成',
      `# 字体 ${o.fontName} ${o.width}x${o.height} ${SCAN_MODE_LABEL[o.pack.mode]}`,
      '# MicroPython framebuf 位序对照:',
      '#   列行式/逆向/阴码 -> framebuf.MONO_VLSB (SSD1306 页格式)',
      '#   逐行式/顺向/阴码 -> framebuf.MONO_HMSB',
      '#   逐行式/逆向/阴码 -> framebuf.MONO_HLSB',
      '# 用法: fb = framebuf.FrameBuffer(FONT[ch], W, H, framebuf.MONO_VLSB)',
      'FONT = {',
      lines.join('\n'),
      '}',
      '',
    ].join('\n');
  }

  if (o.format === 'asm') {
    const hx = (b: number) => {
      const s = b.toString(16).padStart(2, '0');
      return (o.hexCase === 'lower' ? s : s.toUpperCase()) + 'H';
    };
    const lines = list.map((g) => `  ; ${g.char} U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')}\n  DB ${Array.from(g.bytes).map(hx).join(',')}`);
    return `; 由 OLED取模台 · 流沙技术 生成\n; ${o.fontName} ${o.width}x${o.height} ${SCAN_MODE_LABEL[o.pack.mode]}\n${name}:\n${lines.join('\n')}\n`;
  }

  // C 风格
  const isC51 = o.format === 'c51';
  const isArduino = o.format === 'arduino';
  const isU8g2 = o.format === 'u8g2';
  const progmem = isArduino ? ' PROGMEM' : '';
  const decl = isC51 ? `unsigned char code ${name}[][${bpg}]` : `const uint8_t ${name}[][${bpg}]${progmem}`;
  const rows = list.map((g) => {
    const comment = `/* ${g.char} U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')} */`;
    return `  { ${comment}\n${chunkBytes(g.bytes, o.bytesPerLine, '    ', hex)}\n  }`;
  });
  let out = `${head}\n`;
  if (isArduino) out += '#include <avr/pgmspace.h>\n#include <stdint.h>\n\n';
  else if (!isC51) out += '#include <stdint.h>\n\n';
  if (isU8g2) {
    out += '/* U8g2 兼容说明: 逐行式/逆向/阴码 的位序与 XBM 完全一致，\n * 可直接 u8g2_DrawXBM(&u8g2, x, y, W, H, ' + name + '[i]);\n * 其余扫描方式请按字节序自行 memcpy 到显存或改用 drawXBM 对应参数重取模。 */\n';
  }
  out += `${decl} = {\n${rows.join(',\n')}\n};\n`;
  out += `#define ${name}_COUNT ${list.length}\n`;

  if (o.withIndex) {
    if (isC51) {
      out += `\n/* 索引：UTF-8 字符串 + Unicode + 数组下标 */\n`;
      out += `typedef struct { unsigned char *utf8; unsigned int unicode; unsigned int index; } GlyphIndex;\n`;
      out += `GlyphIndex code ${name}_index[] = {\n`;
    } else {
      out += `\n/* 索引：UTF-8 字符串 + Unicode + 数组下标 */\n`;
      out += `typedef struct { const char *utf8; uint32_t unicode; uint16_t index; } GlyphIndex;\n`;
      out += `const GlyphIndex ${name}_index[]${progmem} = {\n`;
    }
    out += list.map((g, i) => `  { ${utf8Literal(g.char)}, 0x${g.unicode.toString(16).toUpperCase().padStart(4, '0')}, ${i} }`).join(',\n');
    out += '\n};\n';
  }
  if (o.withExample && (o.format === 'c-stm32' || isArduino)) {
    out += EXAMPLE_C(name, bpg, o.sort === 'unicode', o.height);
  }
  return out;
}

/** 成对 .h + .c 导出：header guard + extern 声明 + 数量宏。仅 C 风格格式适用。 */
export function generatePair(glyphs: GlyphResult[], o: ExportOptions): { h: string; c: string } {
  const list = sortedGlyphs(glyphs, o);
  const name = o.arrayName || `Font_${o.width}x${o.height}`;
  const bpg = list.length ? list[0].bytes.length : 0;
  const guard = name.replace(/[^A-Za-z0-9]/g, '_').toUpperCase() + '_H';
  const isArduino = o.format === 'arduino';
  const progmem = isArduino ? ' PROGMEM' : '';
  const h = [
    `/* 由 OLED取模台 · 流沙技术 生成 · ${o.fontName} ${o.width}x${o.height} */`,
    `#ifndef ${guard}`,
    `#define ${guard}`,
    '',
    '#include <stdint.h>',
    ...(isArduino ? ['#include <avr/pgmspace.h>'] : []),
    '',
    `#define ${name}_COUNT ${list.length}`,
    `#define ${name}_BYTES_PER_GLYPH ${bpg}`,
    '',
    `extern const uint8_t ${name}[][${bpg}]${progmem};`,
    ...(o.withIndex ? [
      'typedef struct { const char *utf8; uint32_t unicode; uint16_t index; } GlyphIndex;',
      `extern const GlyphIndex ${name}_index[]${progmem};`,
    ] : []),
    '',
    `#endif /* ${guard} */`,
    '',
  ].join('\n');
  const c = generateExport(list, { ...o, format: isArduino ? 'arduino' : 'c-stm32' })
    .replace('#include <stdint.h>\n', `#include "${name}.h"\n`);
  return { h, c };
}

/** 二进制字库：所有字符字节顺序拼接。 */
export function generateBin(glyphs: GlyphResult[]): Uint8Array {
  const total = glyphs.reduce((s, g) => s + g.bytes.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const g of glyphs) { out.set(g.bytes, off); off += g.bytes.length; }
  return out;
}