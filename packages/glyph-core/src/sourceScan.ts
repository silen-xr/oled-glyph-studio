/**
 * 源码扫描提字：去注释（语言感知，跳过字符串字面量内部的注释符号）→ 提取字符串 / 可见文本 → 按字符集过滤去重。
 * 纯 TS、零 DOM，便于单测与三端复用。
 */

export type ScanLang = 'auto' | 'c' | 'js' | 'python' | 'plain';
export type ExtractMode = 'strings' | 'all';
export type CharFilter = 'cjk' | 'cjkascii' | 'all';

export interface SourceFile {
  name: string;
  text: string;
}

export interface ScanOptions {
  lang?: ScanLang;
  mode?: ExtractMode;
  filter?: CharFilter;
}

export interface ScanResult {
  /** 去重后的提取结果（按出现顺序）。 */
  chars: string[];
  /** 各文件贡献的字符数。 */
  perFile: Array<{ name: string; lang: ScanLang; chars: number }>;
  /** 解析到的字符串字面量数量。 */
  stringLiterals: number;
}

/** 按扩展名/内容推断语言。 */
export function detectLang(name: string, text = ''): Exclude<ScanLang, 'auto'> {
  const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
  if (ext === 'py' || ext === 'pyw') return 'python';
  if (ext === 'js' || ext === 'jsx' || ext === 'ts' || ext === 'tsx' || ext === 'mjs' || ext === 'vue') return 'js';
  if (['c', 'h', 'cpp', 'cc', 'cxx', 'hpp', 'hh', 'ino'].includes(ext)) return 'c';
  if (ext === 'txt' || ext === 'md' || ext === 'csv' || ext === 'json') return 'plain';
  // 未知扩展名：按内容猜测
  if (/^\s*(#include|#define|#if|void\s+\w+\s*\()/m.test(text) || /\/\*[\s\S]*?\*\//.test(text)) return 'c';
  if (/^\s*(def|import|from)\s+\w+/m.test(text) || /^\s*#.*$/m.test(text)) return 'python';
  if (/\b(const|let|var|function)\s+\w+/.test(text) || /=>/.test(text)) return 'js';
  return 'plain';
}

/** 解析 C/JS 字符串转义（只处理常见转义；未知转义原样保留）。 */
function unescapeLiteral(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== '\\' || i + 1 >= raw.length) { out += c; continue; }
    const n = raw[i + 1];
    i++;
    switch (n) {
      case 'n': out += '\n'; break;
      case 't': out += '\t'; break;
      case 'r': out += '\r'; break;
      case '0': out += '\0'; break;
      case '\\': out += '\\'; break;
      case '"': out += '"'; break;
      case "'": out += "'"; break;
      case '`': out += '`'; break;
      case 'x': {
        const h = raw.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(h)) { out += String.fromCharCode(parseInt(h, 16)); i += 2; } else out += '\\x';
        break;
      }
      case 'u': {
        const h = raw.slice(i + 1, i + 5);
        if (/^[0-9a-fA-F]{4}$/.test(h)) { out += String.fromCharCode(parseInt(h, 16)); i += 4; } else out += '\\u';
        break;
      }
      default: out += '\\' + n;
    }
  }
  return out;
}

/**
 * C / C++ / Arduino / JS 系注释剥离：
 * - 识别 `//`、`/* *\/` 注释（字符串/字符字面量内部的注释符号不会被误删）
 * - 收集 `"..."` 字符串字面量（JS 另收集 `'...'` 与模板字符串）并正确解码 `\"`、`\'`、`\\` 转义
 * - C 系的 `'x'` 字符字面量只跳过，不当作可显示文本；同时避免 `'"'` 导致的引号错位
 */
export function stripAndCollect(code: string, js: boolean): { cleaned: string; literals: string[] } {
  const literals: string[] = [];
  const cleaned: string[] = [];
  const n = code.length;
  let i = 0;
  const readString = (quote: string, allowNewlineEscape: boolean): { value: string; next: number } => {
    let raw = '';
    let j = i + 1;
    while (j < n) {
      const c = code[j];
      if (c === '\\' && j + 1 < n) {
        if (code[j + 1] === '\n' && !allowNewlineEscape) { raw += '\n'; j += 2; continue; }
        raw += c + code[j + 1];
        j += 2;
        continue;
      }
      if (c === quote) { j++; break; }
      if (c === '\n' && quote !== '`') break; // 未闭合并遇换行：容错结束
      raw += c;
      j++;
    }
    return { value: unescapeLiteral(raw), next: j };
  };
  while (i < n) {
    const c = code[i], d = code[i + 1];
    if (c === '/' && d === '/') {
      let j = i + 2;
      while (j < n && code[j] !== '\n') j++;
      i = j;
      continue;
    }
    if (c === '/' && d === '*') {
      let j = i + 2;
      while (j < n && !(code[j] === '*' && code[j + 1] === '/')) j++;
      j = Math.min(n, j + 2);
      // 保留注释中的换行，避免行号漂移影响可读性
      const seg = code.slice(i, j);
      for (const ch of seg) if (ch === '\n') cleaned.push('\n');
      cleaned.push(' ');
      i = j;
      continue;
    }
    if (c === '"') {
      const r = readString('"', false);
      literals.push(r.value);
      cleaned.push(code.slice(i, r.next));
      i = r.next;
      continue;
    }
    if (c === "'") {
      if (js) {
        const r = readString("'", false);
        literals.push(r.value);
        cleaned.push(code.slice(i, r.next));
        i = r.next;
      } else {
        // C 字符字面量：跳过（含转义如 '\'' / '"'）
        let j = i + 1;
        while (j < n) {
          if (code[j] === '\\') { j += 2; continue; }
          if (code[j] === "'" || code[j] === '\n') { j++; break; }
          j++;
        }
        cleaned.push(code.slice(i, j));
        i = j;
      }
      continue;
    }
    if (js && c === '`') {
      const r = readString('`', true);
      literals.push(r.value);
      cleaned.push(code.slice(i, r.next));
      i = r.next;
      continue;
    }
    cleaned.push(c);
    i++;
  }
  return { cleaned: cleaned.join(''), literals };
}

/**
 * Python 注释剥离：`#` 行注释 + 单/双引号、三引号字符串（含 r/R 原始串前缀）。
 * 注释符号在字符串内不会被误删。
 */
export function stripAndCollectPy(code: string): { cleaned: string; literals: string[] } {
  const literals: string[] = [];
  const cleaned: string[] = [];
  const n = code.length;
  let i = 0;
  const isIdent = (ch: string | undefined) => !!ch && /[A-Za-z0-9_]/.test(ch);
  while (i < n) {
    const c = code[i];
    if (c === '#') {
      let j = i;
      while (j < n && code[j] !== '\n') j++;
      i = j;
      continue;
    }
    // 字符串前缀（r/R/u/U/b/B/f/F 组合），需紧贴引号
    let prefixLen = 0;
    if (/[rRuUbBfF]/.test(c)) {
      let k = i;
      while (k < n && k - i < 2 && /[rRuUbBfF]/.test(code[k])) k++;
      if (code[k] === '"' || code[k] === "'") {
        // 前缀前不能是标识符字符（避免把 foo"bar" 当成原始串）
        if (i === 0 || !isIdent(code[i - 1])) prefixLen = k - i;
      }
    }
    const qStart = i + prefixLen;
    if (code[qStart] === '"' || code[qStart] === "'") {
      const prefix = code.slice(i, qStart).toLowerCase();
      const raw = prefix.includes('r');
      const quote = code[qStart];
      const triple = code.slice(qStart, qStart + 3) === quote.repeat(3);
      const delim = triple ? quote.repeat(3) : quote;
      let j = qStart + delim.length;
      let body = '';
      while (j < n) {
        const ch = code[j];
        if (ch === '\\' && j + 1 < n) {
          if (raw) { body += code.slice(j, j + 2); j += 2; continue; }
          body += code.slice(j, j + 2); j += 2; continue;
        }
        if (code.slice(j, j + delim.length) === delim) { j += delim.length; break; }
        if (!triple && ch === '\n') break;
        body += ch;
        j++;
      }
      literals.push(raw ? body : unescapeLiteral(body));
      cleaned.push(code.slice(i, j));
      i = j;
      continue;
    }
    cleaned.push(c);
    i++;
  }
  return { cleaned: cleaned.join(''), literals };
}

/** 中文及全角符号判断（CJK 统一表意文字、扩展 A、CJK 标点、全角字符、中文常见标点/引号）。 */
export function isCjkOrFullWidth(cp: number): boolean {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x3000 && cp <= 0x303f) ||
    (cp >= 0xff00 && cp <= 0xffef) ||
    (cp >= 0x2000 && cp <= 0x206f) ||
    (cp >= 0x2100 && cp <= 0x214f) || // ℃ ℉ № 等中文排版常用符号
    (cp >= 0x00b0 && cp <= 0x00b1) || // ° ±
    cp === 0x00d7 || cp === 0x00f7 || // × ÷
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x2e80 && cp <= 0x2eff)
  );
}

const isWs = (ch: string) => /\s/u.test(ch);
const isControl = (cp: number) => cp < 0x20 || (cp >= 0x7f && cp <= 0x9f);

/** 字符是否通过过滤（同时排除空白/控制字符）。 */
export function charPassesFilter(ch: string, filter: CharFilter): boolean {
  if (!ch || isWs(ch)) return false;
  const cp = ch.codePointAt(0)!;
  if (isControl(cp)) return false;
  if (filter === 'all') return true;
  const cjk = isCjkOrFullWidth(cp);
  if (filter === 'cjk') return cjk;
  // cjkascii：中文及全角 + ASCII 可打印（0x21–0x7E，空格已在前面排除）
  return cjk || (cp >= 0x21 && cp <= 0x7e);
}

/** 从一段可见文本里按过滤规则提取字符并去重（保持出现顺序）。 */
export function extractFromText(text: string, filter: CharFilter): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of Array.from(text)) {
    if (!charPassesFilter(ch, filter)) continue;
    if (seen.has(ch)) continue;
    seen.add(ch);
    out.push(ch);
  }
  return out;
}

/** 解析单个文件。 */
export function scanSourceText(
  files: SourceFile[],
  opts: ScanOptions = {},
): ScanResult {
  const langOpt = opts.lang ?? 'auto';
  const mode: ExtractMode = opts.mode ?? 'strings';
  const filter: CharFilter = opts.filter ?? 'cjkascii';
  const seen = new Set<string>();
  const chars: string[] = [];
  const perFile: ScanResult['perFile'] = [];
  let stringLiterals = 0;

  for (const f of files) {
    const lang: Exclude<ScanLang, 'auto'> = langOpt === 'auto' ? detectLang(f.name, f.text) : langOpt;
    let literals: string[] = [];
    let cleaned = f.text;
    if (lang === 'c' || lang === 'js') {
      const r = stripAndCollect(f.text, lang === 'js');
      literals = r.literals; cleaned = r.cleaned;
    } else if (lang === 'python') {
      const r = stripAndCollectPy(f.text);
      literals = r.literals; cleaned = r.cleaned;
    }
    stringLiterals += literals.length;
    // plain 文本没有“字符串字面量”概念：无论模式都按全部可见文本处理
    const source = mode === 'strings' && lang !== 'plain' ? literals.join('\n') : cleaned;
    const got = extractFromText(source, filter);
    for (const ch of got) {
      if (seen.has(ch)) continue;
      seen.add(ch);
      chars.push(ch);
    }
    perFile.push({ name: f.name, lang, chars: got.length });
  }
  return { chars, perFile, stringLiterals };
}

export interface CharsetDiff {
  /** 扫描结果中有、当前字库没有（保持扫描顺序）。 */
  added: string[];
  /** 两边都有（保持当前字库顺序）。 */
  existing: string[];
  /** 当前字库有、扫描结果里没出现（死字，保持当前字库顺序）。 */
  dead: string[];
}

/** 扫描结果 vs 当前字库 的差异对比。 */
export function diffCharset(current: string[], scanned: string[]): CharsetDiff {
  const curSet = new Set(current);
  const scanSet = new Set(scanned);
  const added = scanned.filter((c) => !curSet.has(c));
  const existing = current.filter((c) => scanSet.has(c));
  const dead = current.filter((c) => !scanSet.has(c));
  return { added, existing, dead };
}
