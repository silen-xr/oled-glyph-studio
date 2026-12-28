import { importFontBuffer, type FontEntry } from './fontService';

/** 是否运行在 Tauri 桌面壳中（浏览器端为 false，所有原生能力自动降级）。 */
export function isDesktop(): boolean {
  return typeof window !== 'undefined' && !!window.__TAURI__;
}

function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return window.__TAURI__.core.invoke(cmd, args) as Promise<T>;
}

/** 枚举并加载系统字体（限量，避免一次性读取过多）。 */
export async function loadSystemFonts(limit = 80): Promise<FontEntry[]> {
  const list = await invoke<Array<{ name: string; path: string }>>('list_system_fonts');
  const added: FontEntry[] = [];
  for (const f of list.slice(0, limit)) {
    try {
      const bytes = await invoke<number[]>('read_font_file', { path: f.path });
      added.push(importFontBuffer(f.name, new Uint8Array(bytes).buffer));
    } catch {
      /* 跳过无法解析的字体 */
    }
  }
  return added;
}

/** 打开外部链接：桌面端调系统默认浏览器，网页端新标签页。 */
export async function openExternal(url: string): Promise<void> {
  if (isDesktop()) {
    await invoke('open_external', { url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

/** 原生保存对话框 + 写盘。返回是否成功保存。 */
export async function saveTextNative(defaultName: string, content: string): Promise<boolean> {
  const path = await invoke<string | null>('pick_save_path', { defaultName });
  if (!path) return false;
  const data = Array.from(new TextEncoder().encode(content));
  await invoke('write_file', { path, data });
  return true;
}