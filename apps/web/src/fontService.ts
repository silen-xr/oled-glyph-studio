import { reactive } from 'vue';
import {
  loadBitmapFontJson, loadOutlineFont, grayFromRGBA, imageToBitmap,
  type FontSource, type Bitmap,
} from '@liushajishu/glyph-core';
import ark12Data from './assets/ark-pixel-12px.json';
import ark10Data from './assets/ark-pixel-10px.json';
import fusion12Data from './assets/fusion-pixel-12px.json';

export interface FontEntry {
  id: string;
  name: string;
  builtin: boolean;
  kind: 'bitmap' | 'outline' | 'webfont';
  source?: FontSource;
  /** 在线 webfont（如 MiSans）：运行时按需加载，不再分发字体文件。 */
  webfont?: { family: string; cssUrl: string };
  loaded?: boolean;
}

export const fontRegistry = reactive<FontEntry[]>([
  { id: 'ark-pixel-12', name: '方舟像素 12px（内置点阵）', kind: 'bitmap', source: loadBitmapFontJson(ark12Data as any), builtin: true },
  { id: 'fusion-pixel-12', name: '缝合像素 12px（内置点阵·中文更全）', kind: 'bitmap', source: loadBitmapFontJson(fusion12Data as any), builtin: true },
  { id: 'ark-pixel-10', name: '方舟像素 10px（内置点阵·小字）', kind: 'bitmap', source: loadBitmapFontJson(ark10Data as any), builtin: true },
  {
    id: 'misans', name: 'MiSans（在线·小米）', kind: 'webfont', builtin: true,
    webfont: { family: 'MiSans', cssUrl: 'https://cdn.jsdelivr.net/npm/misans@5.0.0/lib/Normal/MiSans-Regular.min.css' },
  },
]);

export function getFont(id: string): FontEntry {
  return fontRegistry.find((f) => f.id === id) ?? fontRegistry[0];
}

/** 从字节缓冲导入字体（桌面端读取系统字体用）。 */
export function importFontBuffer(name: string, buf: ArrayBuffer): FontEntry {
  const source = loadOutlineFont(buf, name);
  const entry: FontEntry = {
    id: 'user-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    name, kind: 'outline', source, builtin: false,
  };
  fontRegistry.push(entry);
  return entry;
}

/** 导入 TTF/OTF/TTC/WOFF 字体文件。 */
export async function importFontFile(file: File): Promise<FontEntry> {
  const buf = await file.arrayBuffer();
  return importFontBuffer(file.name.replace(/\.(ttf|otf|ttc|woff)$/i, ''), buf);
}

const injectedCss = new Set<string>();

/** 注入 webfont 样式并预载探针字符（首次选择时调用）。 */
export async function ensureWebfont(entry: FontEntry): Promise<void> {
  if (!entry.webfont || entry.loaded) return;
  const { family, cssUrl } = entry.webfont;
  if (!injectedCss.has(cssUrl)) {
    injectedCss.add(cssUrl);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = cssUrl;
    document.head.appendChild(link);
  }
  try {
    await document.fonts.load(`16px "${family}"`, '中文Abc0');
  } catch { /* 离线时忽略，渲染按缺字处理 */ }
  entry.loaded = true;
}

/** 确保某字符的 webfont 子集已加载（unicode-range 分包）。 */
export async function ensureWebfontChar(entry: FontEntry, char: string): Promise<void> {
  if (!entry.webfont) return;
  try { await document.fonts.load(`16px "${entry.webfont.family}"`, char); } catch { /* ignore */ }
}

/**
 * webfont 栅格化：Canvas 超采样渲染 → 灰度 → 阈值二值化到目标点阵。
 * 仅用于在线轮廓字体（MiSans）；内置点阵与导入轮廓字体仍走引擎纯 TS 路径。
 */
export function renderWebfontBitmap(entry: FontEntry, char: string, w: number, h: number, threshold: number): { bitmap: Bitmap; missing: boolean } {
  const family = entry.webfont!.family;
  const S = 4, sw = w * S, sh = h * S;
  const cv = document.createElement('canvas');
  cv.width = sw; cv.height = sh;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw, sh);
  ctx.fillStyle = '#000000';
  ctx.font = `${h * S}px "${family}"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, sw / 2, sh / 2);
  const gray = grayFromRGBA(ctx.getImageData(0, 0, sw, sh).data, sw, sh);
  const bitmap = imageToBitmap(gray, sw, sh, { targetW: w, targetH: h, threshold });
  const missing = !document.fonts.check(`16px "${family}"`, char);
  return { bitmap, missing };
}