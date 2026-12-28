import { reactive } from 'vue';
import { loadBitmapFontJson, loadOutlineFont, type FontSource } from '@liusha/glyph-core';
import arkData from './assets/ark-pixel-12px.json';

export interface FontEntry {
  id: string;
  name: string;
  source: FontSource;
  builtin: boolean;
}

const builtinSource = loadBitmapFontJson(arkData as any);

export const fontRegistry = reactive<FontEntry[]>([
  { id: 'ark-pixel-12', name: '方舟像素 12px（内置点阵）', source: builtinSource, builtin: true },
]);

export function getFont(id: string): FontEntry {
  return fontRegistry.find((f) => f.id === id) ?? fontRegistry[0];
}

/** 从字节缓冲导入字体（桌面端读取系统字体用）。 */
export function importFontBuffer(name: string, buf: ArrayBuffer): FontEntry {
  const source = loadOutlineFont(buf, name);
  const entry: FontEntry = {
    id: 'user-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    name,
    source,
    builtin: false,
  };
  fontRegistry.push(entry);
  return entry;
}

/** 导入 TTF/OTF/TTC/WOFF 字体文件。 */
export async function importFontFile(file: File): Promise<FontEntry> {
  const buf = await file.arrayBuffer();
  return importFontBuffer(file.name.replace(/\.(ttf|otf|ttc|woff)$/i, ''), buf);
}