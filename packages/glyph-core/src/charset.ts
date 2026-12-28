import { GB2312_L1, GB2312_L2 } from './gb2312.js';

function range(start: number, end: number): string {
  let s = '';
  for (let c = start; c <= end; c++) s += String.fromCharCode(c);
  return s;
}

export interface CharsetPreset { id: string; label: string; chars: string; }

export const PRESETS: CharsetPreset[] = [
  { id: 'ascii', label: 'ASCII 可打印', chars: range(0x20, 0x7e) },
  { id: 'digits', label: '数字 0-9', chars: '0123456789' },
  { id: 'upper', label: '大写字母', chars: range(65, 90) },
  { id: 'lower', label: '小写字母', chars: range(97, 122) },
  { id: 'punct', label: '常用标点', chars: '.,:;!?+-*/=()[]{}<>%#@&_|~^"\'\\' },
  { id: 'gb2312-l1', label: 'GB2312 一级(3755)', chars: GB2312_L1 },
  { id: 'gb2312-l2', label: 'GB2312 二级(3008)', chars: GB2312_L2 },
  { id: 'gb2312-all', label: 'GB2312 全部(6763)', chars: GB2312_L1 + GB2312_L2 },
];

/** 从任意文本构建字符集：去掉换行/制表符，按出现顺序去重。 */
export function buildCharset(text: string, dedup = true): string[] {
  const chars = Array.from(text.replace(/[\r\n\t]/g, ''));
  if (!dedup) return chars;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of chars) if (!seen.has(c)) { seen.add(c); out.push(c); }
  return out;
}