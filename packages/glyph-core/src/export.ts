import type { GlyphResult, PackOptions } from './types.js';
import { SCAN_MODE_LABEL } from './types.js';

export type ExportFormat = 'c-stm32' | 'c51' | 'asm' | 'python' | 'json';

export interface ExportOptions {
  format: ExportFormat;
  fontName: string;
  width: number;
  height: number;
  pack: PackOptions;
  withIndex: boolean;
  bytesPerLine: number;
  arrayName: string;
}

const hex = (b: number) => '0x' + b.toString(16).padStart(2, '0').toUpperCase();

function header(o: ExportOptions): string {
  const pol = o.pack.polarity === 'yin' ? '阴码' : '阳码';
  const ord = o.pack.bitOrder === 'msb' ? '顺向(高位在前)' : '逆向(低位在前)';
  return [
    '/* 由 OLED取模台 · 流沙技术 生成',
    ` * 字体: ${o.fontName}   点阵: ${o.width}x${o.height}`,
    ` * 取模: ${SCAN_MODE_LABEL[o.pack.mode]} / ${pol} / ${ord}`,
    ` * 字符数: 见数组   每字符字节数: 按扫描方式与补零规则确定 */`,
  ].join('\n');
}

function chunkBytes(bytes: Uint8Array, perLine: number, indent: string): string {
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

export function generateExport(glyphs: GlyphResult[], o: ExportOptions): string {
  const name = o.arrayName || `Font_${o.width}x${o.height}`;
  const bpg = glyphs.length ? glyphs[0].bytes.length : 0;
  const head = header(o);

  if (o.format === 'json') {
    return JSON.stringify({
      generator: 'OLED取模台 · 流沙技术',
      font: o.fontName, width: o.width, height: o.height,
      mode: o.pack.mode, polarity: o.pack.polarity, bitOrder: o.pack.bitOrder,
      glyphs: glyphs.map((g) => ({ char: g.char, unicode: g.unicode, bytes: Array.from(g.bytes) })),
    }, null, 2);
  }

  if (o.format === 'python') {
    const lines = glyphs.map((g) => `    ${JSON.stringify(g.char)}: bytes([${Array.from(g.bytes).join(',')}]),  # U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')}`);
    return `# 由 OLED取模台 · 流沙技术 生成\n# 字体 ${o.fontName} ${o.width}x${o.height} ${SCAN_MODE_LABEL[o.pack.mode]}\nFONT = {\n${lines.join('\n')}\n}\n`;
  }

  if (o.format === 'asm') {
    const lines = glyphs.map((g) => `  ; ${g.char} U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')}\n  DB ${Array.from(g.bytes).map((b) => b.toString(16).padStart(2, '0').toUpperCase() + 'H').join(',')}`);
    return `; 由 OLED取模台 · 流沙技术 生成\n; ${o.fontName} ${o.width}x${o.height} ${SCAN_MODE_LABEL[o.pack.mode]}\n${name}:\n${lines.join('\n')}\n`;
  }

  // C 风格
  const isC51 = o.format === 'c51';
  const decl = isC51 ? `unsigned char code ${name}[][${bpg}]` : `const uint8_t ${name}[][${bpg}]`;
  const rows = glyphs.map((g) => {
    const comment = `/* ${g.char} U+${g.unicode.toString(16).toUpperCase().padStart(4, '0')} */`;
    return `  { ${comment}\n${chunkBytes(g.bytes, o.bytesPerLine, '    ')}\n  }`;
  });
  let out = `${head}\n`;
  if (!isC51) out += '#include <stdint.h>\n\n';
  out += `${decl} = {\n${rows.join(',\n')}\n};\n`;

  if (o.withIndex) {
    if (isC51) {
      out += `\n/* 索引：UTF-8 字符串 + Unicode + 数组下标 */\n`;
      out += `typedef struct { unsigned char *utf8; unsigned int unicode; unsigned int index; } GlyphIndex;\n`;
      out += `GlyphIndex code ${name}_index[] = {\n`;
    } else {
      out += `\n/* 索引：UTF-8 字符串 + Unicode + 数组下标 */\n`;
      out += `typedef struct { const char *utf8; uint32_t unicode; uint16_t index; } GlyphIndex;\n`;
      out += `const GlyphIndex ${name}_index[] = {\n`;
    }
    out += glyphs.map((g, i) => `  { ${utf8Literal(g.char)}, 0x${g.unicode.toString(16).toUpperCase().padStart(4, '0')}, ${i} }`).join(',\n');
    out += '\n};\n';
  }
  return out;
}

/** 二进制字库：所有字符字节顺序拼接。 */
export function generateBin(glyphs: GlyphResult[]): Uint8Array {
  const total = glyphs.reduce((s, g) => s + g.bytes.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const g of glyphs) { out.set(g.bytes, off); off += g.bytes.length; }
  return out;
}