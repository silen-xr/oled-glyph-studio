import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';
import {
  makeGlyph, renderGlyph, pack, unpack, generateExport, generateBin,
  buildCharset, PRESETS, bytesPerGlyph, imageToBitmap, cloneBitmap, createBitmap,
  transformBitmap, shiftBitmap, flipBitmap, fontHasGlyph,
  type GlyphResult, type PackOptions, type ScanMode, type BitOrder, type Polarity,
  type Bitmap, type ExportFormat, type ImageFit, type DitherAlgo, type Rotation,
} from '@liushajishu/glyph-core';
import { getFont, ensureWebfont, ensureWebfontChar, renderWebfontBitmap } from './fontService';
import type { LoadedImage } from './imageService';

const DRAFT_KEY = 'oled-glyph-studio-draft';
const DRAFT_ON_KEY = 'oled-glyph-studio-draft-on';
const hasLS = typeof localStorage !== 'undefined';

export const useStudio = defineStore('studio', () => {
  // 字体与字符集
  const fontId = ref('ark-pixel-12');
  // webfont 异步加载完成后自增，触发预览/导出重算
  const fontTick = ref(0);
  const charsetText = ref('流沙技术0123456789');
  // 图片取模源：导入图片（可多帧/GIF）后取代字符集，直到清除或编辑文本
  const imageFrames = ref<LoadedImage[]>([]);
  const imageInvert = ref(false);
  const imageFit = ref<ImageFit>('contain');
  const imageDither = ref<DitherAlgo>('threshold');
  const imageBrightness = ref(0);
  const imageContrast = ref(0);
  const imageAutoCrop = ref(false);
  const imageMode = computed(() => imageFrames.value.length > 0);
  const imageRaw = computed<LoadedImage | null>(() => imageFrames.value[activeIndex.value] ?? null);
  const chars = computed(() => (imageMode.value ? imageFrames.value.map((f) => f.name) : buildCharset(charsetText.value)));
  const activeIndex = ref(0);
  const currentChar = computed(() => chars.value[activeIndex.value] ?? '');
  // 缺字回退字体（'' = 不回退）
  const fallbackFontId = ref('');

  // 字格与排版
  const cellW = ref(16);
  const cellH = ref(16);
  const halfWidthAscii = ref(true);
  const offsetX = ref(0);
  const offsetY = ref(0);
  const scale = ref(1);
  const threshold = ref(0.5);
  // 几何变换（打包前应用，预览与导出仍逐位一致）
  const rotation = ref<Rotation>(0);
  const mirror = ref(false);
  const displayW = computed(() => (rotation.value === 90 || rotation.value === 270 ? cellH.value : cellW.value));
  const displayH = computed(() => (rotation.value === 90 || rotation.value === 270 ? cellW.value : cellH.value));

  // 取模参数
  const mode = ref<ScanMode>('pageV');
  const bitOrder = ref<BitOrder>('lsb');
  const polarity = ref<Polarity>('yin');
  const packOpts = computed<PackOptions>(() => ({ mode: mode.value, bitOrder: bitOrder.value, polarity: polarity.value }));

  // 图片 → 目标点阵（预处理 + 二值化/抖动 + 适配缩放）
  function frameBitmap(img: LoadedImage): Bitmap {
    return imageToBitmap(img.gray, img.width, img.height, {
      targetW: cellW.value, targetH: cellH.value,
      threshold: threshold.value, invert: imageInvert.value, fit: imageFit.value,
      dither: imageDither.value, brightness: imageBrightness.value,
      contrast: imageContrast.value, autoCrop: imageAutoCrop.value,
    });
  }
  const imageBitmap = computed<Bitmap | null>(() => (imageRaw.value ? frameBitmap(imageRaw.value) : null));

  // 预览
  const zoom = ref(18);
  const showGrid = ref(true);
  const showOutline = ref(false);
  // 移动端页签（≤760px 时单面板显示）：charset / preview / params
  const mobileTab = ref<'charset' | 'preview' | 'params'>('preview');

  // 导出
  const format = ref<ExportFormat>('c-stm32');
  const withIndex = ref(true);
  const bytesPerLine = ref(16);
  const arrayName = ref('Font16x16');
  const codeScope = ref<'current' | 'all'>('current');
  const hexCase = ref<'upper' | 'lower'>('upper');
  const sortOrder = ref<'input' | 'unicode'>('input');
  const withExample = ref(false);

  // 手动修点覆盖：key = char|WxH|fontId（尺寸为变换后显示尺寸）
  const edits = ref<Map<string, Uint8Array>>(new Map());
  const editKey = (char: string, w: number, h: number, src: string = fontId.value) => `${char}|${w}x${h}|${src}`;
  const editSrc = () => (imageMode.value ? 'img' : fontId.value);

  function layoutOpts() {
    return {
      offsetX: offsetX.value, offsetY: offsetY.value, scale: scale.value,
      threshold: threshold.value, halfWidthAscii: halfWidthAscii.value,
    };
  }

  /** 渲染基础字形（含回退字体补齐），不含变换与修点。 */
  function renderBase(char: string): { bitmap: Bitmap; missing: boolean; fallback: boolean } {
    void fontTick.value;
    const entry = getFont(fontId.value);
    const w = halfWidthAscii.value && char.codePointAt(0)! <= 0x7e ? Math.max(1, Math.round(cellW.value / 2)) : cellW.value;
    let bitmap: Bitmap, missing: boolean;
    if (entry.kind === 'webfont') {
      const r = renderWebfontBitmap(entry, char, w, cellH.value, threshold.value);
      bitmap = r.bitmap; missing = r.missing;
    } else {
      const r = renderGlyph(entry.source!, char, cellW.value, cellH.value, layoutOpts());
      bitmap = r.bitmap; missing = r.missing;
    }
    let fallback = false;
    if (missing && fallbackFontId.value && fallbackFontId.value !== fontId.value) {
      const fb = getFont(fallbackFontId.value);
      const fbHas = fb.kind === 'webfont' ? true : fontHasGlyph(fb.source!, char);
      if (fbHas) {
        if (fb.kind === 'webfont') {
          const r = renderWebfontBitmap(fb, char, w, cellH.value, threshold.value);
          if (!r.missing) { bitmap = r.bitmap; missing = false; fallback = true; }
        } else {
          const r = renderGlyph(fb.source!, char, cellW.value, cellH.value, layoutOpts());
          if (!r.missing) { bitmap = r.bitmap; missing = false; fallback = true; }
        }
      }
    }
    return { bitmap, missing, fallback };
  }

  /** 变换 → 修点覆盖 → 打包。预览再由字节反解，保证所见即所烧录。 */
  function finalize(char: string, base: { bitmap: Bitmap; missing: boolean; fallback: boolean }, src: string): GlyphResult {
    const bitmap = transformBitmap(base.bitmap, rotation.value, mirror.value);
    const key = editKey(char, bitmap.width, bitmap.height, src);
    const override = edits.value.get(key);
    if (override && override.length === bitmap.pixels.length) bitmap.pixels.set(override);
    const bytes = pack(bitmap, packOpts.value);
    return { char, unicode: char.codePointAt(0) ?? 0, bitmap, bytes, missing: base.missing, fallback: base.fallback };
  }

  /** 渲染当前字（含手动修点），并打包。 */
  const currentGlyph = computed<GlyphResult | null>(() => {
    if (imageMode.value && imageBitmap.value && imageRaw.value) {
      return finalize(imageRaw.value.name, { bitmap: cloneBitmap(imageBitmap.value), missing: false, fallback: false }, 'img');
    }
    const char = currentChar.value;
    if (!char) return null;
    return finalize(char, renderBase(char), fontId.value);
  });

  /** 预览点阵：从打包字节反解 —— 保证“预览即数据”。 */
  const previewBitmap = computed<Bitmap | null>(() => {
    const g = currentGlyph.value;
    if (!g) return null;
    return unpack(g.bytes, g.bitmap.width, g.bitmap.height, packOpts.value);
  });

  const currentBytesPerGlyph = computed(() => {
    const g = currentGlyph.value;
    return g ? g.bytes.length : bytesPerGlyph(displayW.value, displayH.value, mode.value);
  });

  // ---------- 修点编辑：拖拽笔画 + 撤销/重做 ----------
  interface EditEntry { key: string; before: Uint8Array | null; after: Uint8Array }
  const undoStack = ref<EditEntry[]>([]);
  const redoStack = ref<EditEntry[]>([]);
  const canUndo = computed(() => undoStack.value.length > 0);
  const canRedo = computed(() => redoStack.value.length > 0);
  let strokeKey: string | null = null;
  let strokeBefore: Uint8Array | null = null;

  function currentEditTarget(): { key: string; w: number; h: number; pixels: Uint8Array } | null {
    const g = currentGlyph.value;
    if (!g) return null;
    return { key: editKey(g.char, g.bitmap.width, g.bitmap.height, editSrc()), w: g.bitmap.width, h: g.bitmap.height, pixels: g.bitmap.pixels };
  }
  function ensureOverlay(key: string, pixels: Uint8Array): Uint8Array {
    let arr = edits.value.get(key);
    if (!arr || arr.length !== pixels.length) { arr = new Uint8Array(pixels); edits.value.set(key, arr); }
    return arr;
  }
  function commitEntry(key: string, before: Uint8Array | null) {
    const cur = edits.value.get(key);
    const after = cur ? new Uint8Array(cur) : null;
    if (before && after && before.every((v, i) => v === after[i])) return;
    if (!before && !after) return;
    undoStack.value.push({ key, before, after });
    if (undoStack.value.length > 60) undoStack.value.shift();
    redoStack.value = [];
  }
  /** 按下开始一笔：记录笔画前快照。 */
  function beginStroke() {
    const t = currentEditTarget();
    if (!t) return;
    strokeKey = t.key;
    const cur = edits.value.get(t.key);
    strokeBefore = cur ? new Uint8Array(cur) : null;
  }
  /** 笔画内画/擦单个像素（val 由首像素决定）。 */
  function paintPixel(x: number, y: number, val: 0 | 1) {
    const t = currentEditTarget();
    if (!t || x < 0 || y < 0 || x >= t.w || y >= t.h) return;
    const arr = ensureOverlay(t.key, t.pixels);
    arr[y * t.w + x] = val;
    edits.value = new Map(edits.value);
  }
  /** 抬起结束一笔：入撤销栈。 */
  function endStroke() {
    if (strokeKey == null) return;
    commitEntry(strokeKey, strokeBefore);
    strokeKey = null; strokeBefore = null;
  }
  /** 单击修点（兼容旧入口）。 */
  function togglePixel(x: number, y: number) {
    const bmp = previewBitmap.value;
    if (!bmp) return;
    const val = bmp.pixels[y * bmp.width + x] ? 0 : 1;
    beginStroke();
    paintPixel(x, y, val as 0 | 1);
    endStroke();
  }
  /** 整幅替换当前字修点（平移/翻转/粘贴/逆向载入共用），可撤销。 */
  function applyPixels(pixels: Uint8Array) {
    const t = currentEditTarget();
    if (!t || pixels.length !== t.pixels.length) return false;
    const cur = edits.value.get(t.key);
    const before = cur ? new Uint8Array(cur) : null;
    edits.value.set(t.key, new Uint8Array(pixels));
    edits.value = new Map(edits.value);
    commitEntry(t.key, before);
    return true;
  }
  function undo() {
    const e = undoStack.value.pop();
    if (!e) return;
    if (e.before) edits.value.set(e.key, new Uint8Array(e.before));
    else edits.value.delete(e.key);
    edits.value = new Map(edits.value);
    redoStack.value.push(e);
  }
  function redo() {
    const e = redoStack.value.pop();
    if (!e) return;
    if (e.after) edits.value.set(e.key, new Uint8Array(e.after));
    else edits.value.delete(e.key);
    edits.value = new Map(edits.value);
    undoStack.value.push(e);
  }
  function shiftPixels(dx: number, dy: number) {
    const g = currentGlyph.value;
    if (g) applyPixels(shiftBitmap(g.bitmap, dx, dy).pixels);
  }
  function flipPixels(axis: 'h' | 'v') {
    const g = currentGlyph.value;
    if (g) applyPixels(flipBitmap(g.bitmap, axis).pixels);
  }
  const glyphClipboard = ref<{ w: number; h: number; pixels: Uint8Array } | null>(null);
  function copyGlyph() {
    const g = currentGlyph.value;
    if (g) glyphClipboard.value = { w: g.bitmap.width, h: g.bitmap.height, pixels: new Uint8Array(g.bitmap.pixels) };
  }
  function pasteGlyph(): boolean {
    const c = glyphClipboard.value;
    const g = currentGlyph.value;
    if (!c || !g || c.w !== g.bitmap.width || c.h !== g.bitmap.height) return false;
    return applyPixels(new Uint8Array(c.pixels));
  }
  /** 逆向校验：把反解点阵载入主画布作为修点。 */
  function loadBitmapAsEdit(bmp: Bitmap): boolean {
    const g = currentGlyph.value;
    if (!g || bmp.width !== g.bitmap.width || bmp.height !== g.bitmap.height) return false;
    return applyPixels(new Uint8Array(bmp.pixels));
  }
  function clearEdit() {
    const g = currentGlyph.value;
    if (!g) return;
    const key = editKey(g.char, g.bitmap.width, g.bitmap.height, editSrc());
    const cur = edits.value.get(key);
    edits.value.delete(key);
    edits.value = new Map(edits.value);
    commitEntry(key, cur ? new Uint8Array(cur) : null);
  }

  // ---------- 字符集级操作（源码提字合并 / 死字清理 / 整库替换），带快照撤销 ----------
  /** 某字符在所有尺寸/来源下是否存在手动修点记录。 */
  function hasEditFor(char: string): boolean {
    const prefix = char + '|';
    for (const k of edits.value.keys()) if (k.startsWith(prefix)) return true;
    return false;
  }
  /** 单个字符在当前参数下的字节数估算（与 fontTotalBytes 口径一致）。 */
  function charByteEstimate(ch: string): number {
    const rotSwap = rotation.value === 90 || rotation.value === 270;
    const w = halfWidthAscii.value && ch.codePointAt(0)! <= 0x7e ? Math.max(1, Math.round(cellW.value / 2)) : cellW.value;
    return bytesPerGlyph(rotSwap ? cellH.value : w, rotSwap ? w : cellH.value, mode.value);
  }
  interface CharsetSnapshot { text: string; edits: Map<string, Uint8Array> }
  const charsetUndo = ref<CharsetSnapshot | null>(null);
  const canUndoCharset = computed(() => !!charsetUndo.value);
  function snapshotCharset() {
    charsetUndo.value = { text: charsetText.value, edits: new Map(edits.value) };
  }
  /** 撤销上一次字符集级操作（清理死字 / 合并 / 整库替换），含被清理字符的修点。 */
  function undoCharsetChange(): boolean {
    const s = charsetUndo.value;
    if (!s) return false;
    charsetText.value = s.text;
    edits.value = new Map(s.edits);
    edits.value = new Map(edits.value);
    charsetUndo.value = null;
    return true;
  }
  function dropEditsFor(del: Set<string>) {
    const next = new Map<string, Uint8Array>();
    for (const [k, v] of edits.value) {
      let hit = false;
      for (const c of del) { if (k.startsWith(c + '|')) { hit = true; break; } }
      if (!hit) next.set(k, v);
    }
    edits.value = next;
    edits.value = new Map(edits.value);
  }
  /** 合并新增字符到字符集末尾（按当前出现顺序，保留已有修点）。返回实际新增数量。 */
  function mergeCharset(add: string[]): number {
    const existing = new Set(chars.value);
    const fresh: string[] = [];
    for (const c of add) {
      if (!c || /\s/.test(c) || existing.has(c)) continue;
      existing.add(c);
      fresh.push(c);
    }
    if (!fresh.length) return 0;
    snapshotCharset();
    charsetText.value = charsetText.value + fresh.join('');
    return fresh.length;
  }
  /** 从字符集删除指定字符（死字），同时清理其手动修点（快照可撤销）。返回删除数。 */
  function removeCharsetChars(remove: string[]): number {
    const del = new Set(remove.filter((c) => !!c && !/\s/.test(c)));
    if (!del.size) return 0;
    const arr = Array.from(charsetText.value);
    const kept = arr.filter((c) => !del.has(c));
    const removed = arr.length - kept.length;
    if (!removed) return 0;
    snapshotCharset();
    charsetText.value = kept.join('');
    dropEditsFor(del);
    return removed;
  }
  /** 用给定字符列表整体替换字符集（仅保留本次扫描结果）；被移除字符的修点一并清理（可撤销）。 */
  function replaceCharsetWith(list: string[]): number {
    const unique: string[] = [];
    const keep = new Set<string>();
    for (const c of list) {
      if (!c || /\s/.test(c) || keep.has(c)) continue;
      keep.add(c);
      unique.push(c);
    }
    snapshotCharset();
    const drop = new Set<string>();
    for (const c of Array.from(charsetText.value)) if (!keep.has(c)) drop.add(c);
    charsetText.value = unique.join('');
    if (drop.size) dropEditsFor(drop);
    activeIndex.value = 0;
    return unique.length;
  }
  /** 针对单个位图（图标/全屏等）按当前取模参数生成 C 代码片段（无索引表）。 */
  function exportBitmapCode(name: string, bmp: Bitmap): string {
    const g: GlyphResult = { char: name, unicode: 0, bitmap: bmp, bytes: pack(bmp, packOpts.value), missing: false };
    return generateExport([g], {
      ...exportOptions.value, format: 'c-stm32', width: bmp.width, height: bmp.height,
      withIndex: false, withExample: false, frames: undefined, arrayName: name,
    });
  }

  // 批量结果
  const allGlyphs = ref<GlyphResult[]>([]);  const batchProgress = ref(1);
  const batching = ref(false);
  let batchToken = 0;

  async function refreshAll() {
    const token = ++batchToken;
    if (imageMode.value) {
      allGlyphs.value = imageFrames.value.map((f) =>
        finalize(f.name, { bitmap: frameBitmap(f), missing: false, fallback: false }, 'img'));
      batchProgress.value = 1; batching.value = false;
      return;
    }
    batching.value = true;
    batchProgress.value = 0;
    const entry = getFont(fontId.value);
    const list = chars.value;
    const out: GlyphResult[] = [];
    const chunk = 120;
    for (let i = 0; i < list.length; i++) {
      const char = list[i];
      if (entry.kind === 'webfont') await ensureWebfontChar(entry, char);
      if (fallbackFontId.value) {
        const fb = getFont(fallbackFontId.value);
        if (fb.kind === 'webfont') await ensureWebfontChar(fb, char);
      }
      out.push(finalize(char, renderBase(char), fontId.value));
      if (i % chunk === 0) {
        batchProgress.value = i / Math.max(1, list.length);
        await new Promise((r) => setTimeout(r, 0));
        if (token !== batchToken) return; // 已被新任务取代
      }
    }
    if (token !== batchToken) return;
    allGlyphs.value = out;
    batchProgress.value = 1;
    batching.value = false;
  }

  const exportOptions = computed(() => ({
    format: format.value,
    fontName: imageMode.value ? `图片 ${imageRaw.value?.name ?? ''}` : getFont(fontId.value).name,
    width: displayW.value,
    height: displayH.value,
    pack: packOpts.value,
    withIndex: withIndex.value,
    bytesPerLine: bytesPerLine.value,
    arrayName: arrayName.value,
    hexCase: hexCase.value,
    sort: sortOrder.value,
    withExample: withExample.value,
    frames: imageFrames.value.length > 1
      ? imageFrames.value.map((f) => ({ name: f.name, delayMs: f.delayMs ?? 100 }))
      : undefined,
  }));

  const codeText = computed(() => {
    if (codeScope.value === 'current') {
      const g = currentGlyph.value;
      if (!g) return '';
      return generateExport([g], exportOptions.value);
    }
    if (batching.value) return `正在生成字库… ${Math.round(batchProgress.value * 100)}%`;
    return generateExport(allGlyphs.value, exportOptions.value);
  });

  const totalBytes = computed(() =>
    codeScope.value === 'current'
      ? (currentGlyph.value?.bytes.length ?? 0)
      : allGlyphs.value.reduce((s, g) => s + g.bytes.length, 0));

  // Flash 占用估算：始终按【全部字库】口径 = 全字符数据字节 + 索引表 + UTF-8 字符串
  const singleBytes = computed(() => currentGlyph.value?.bytes.length ?? 0);
  const glyphCount = computed(() => (imageMode.value ? imageFrames.value.length : chars.value.length));
  const fontTotalBytes = computed(() => {
    if (imageMode.value) return imageFrames.value.length * bytesPerGlyph(displayW.value, displayH.value, mode.value);
    if (codeScope.value === 'all' && !batching.value && allGlyphs.value.length)
      return allGlyphs.value.reduce((s, g) => s + g.bytes.length, 0);
    return chars.value.reduce((s, ch) => s + charByteEstimate(ch), 0);
  });
  const indexBytes = computed(() => {
    if (!withIndex.value) return 0;
    const list = imageMode.value ? imageFrames.value.map((f) => f.name) : chars.value;
    const enc = new TextEncoder();
    const utf8 = list.reduce((s, c) => s + (c ? enc.encode(c).length : 0), 0);
    return list.length * 12 + utf8;
  });
  const flashKB = computed(() => (fontTotalBytes.value + indexBytes.value) / 1024);

  /** 字符字形来源：ok=主字体 / fallback=回退补齐 / missing=缺失。 */
  function charState(char: string): 'ok' | 'fallback' | 'missing' {
    if (imageMode.value) return 'ok';
    const e = getFont(fontId.value);
    if (e.kind === 'webfont' || !e.source) return 'ok';
    if (fontHasGlyph(e.source, char)) return 'ok';
    if (fallbackFontId.value && fallbackFontId.value !== fontId.value) {
      const fb = getFont(fallbackFontId.value);
      if (fb.kind !== 'webfont' && fb.source && fontHasGlyph(fb.source, char)) return 'fallback';
    }
    return 'missing';
  }

  // ---------- 实机屏幕与整屏排版 ----------
  const screenId = ref<'0.96' | '1.3' | '0.91'>('0.96');
  const screenRows = computed(() => (screenId.value === '0.91' ? 32 : 64));
  const dualColor = ref(false);
  const screenMode = ref<'single' | 'layout'>('single');
  const layoutText = ref('流沙技术\n0123456789\n流沙 0123 技术');
  const layoutWrap = ref(true);
  const layoutX = ref(0);
  const layoutY = ref(0);
  const layoutGapX = ref(1);
  const layoutGapY = ref(2);
  const layoutAlign = ref<'left' | 'center' | 'right'>('left');
  const layoutGuides = ref(false);

  /** 排版用到的字：仅取当前字库内字符的真实打包结果（含修点/回退/旋转/阴阳/半宽）。 */
  const layoutGlyphMap = computed<Map<string, GlyphResult>>(() => {
    const m = new Map<string, GlyphResult>();
    if (imageMode.value) return m;
    const inSet = new Set(chars.value);
    const need = Array.from(new Set(Array.from(layoutText.value.replace(/\n/g, ''))));
    for (const ch of need) {
      if (inSet.has(ch)) m.set(ch, finalize(ch, renderBase(ch), fontId.value));
    }
    return m;
  });

  /** 虚线占位框（缺字/不在字库）。 */
  function drawDash(bmp: Bitmap, x: number, y: number, w: number, h: number) {
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const border = xx === 0 || yy === 0 || xx === w - 1 || yy === h - 1;
        if (!border || (xx + yy) % 4 >= 2) continue;
        const px = x + xx, py = y + yy;
        if (px >= 0 && py >= 0 && px < bmp.width && py < bmp.height) bmp.pixels[py * bmp.width + px] = 1;
      }
    }
  }

  /** 整屏虚拟显存：128×rows，逐字用导出字节反解后 blit，超屏裁剪并标记 overflow。 */
  const layoutResult = computed(() => {
    const W = 128, H = screenRows.value;
    const bmp = createBitmap(W, H);
    const missing: string[] = [];
    const fontMissing: string[] = [];
    let overflow = false;
    const gapX = layoutGapX.value, gapY = layoutGapY.value;
    const map = layoutGlyphMap.value;
    const inSet = new Set(chars.value);
    const rotSwap = rotation.value === 90 || rotation.value === 270;
    const widthOf = (ch: string) => {
      const g = map.get(ch);
      if (g) return g.bitmap.width;
      const w = halfWidthAscii.value && ch.codePointAt(0)! <= 0x7e ? Math.max(1, Math.round(cellW.value / 2)) : cellW.value;
      return rotSwap ? cellH.value : w;
    };
    const heightOf = (ch: string) => map.get(ch)?.bitmap.height ?? (rotSwap ? cellW.value : cellH.value);
    let y = layoutY.value;
    for (const para of layoutText.value.split('\n')) {
      const list = Array.from(para);
      const lines: string[][] = [];
      let cur: string[] = [];
      let curW = 0;
      for (const ch of list) {
        const w = widthOf(ch);
        const add = cur.length ? gapX + w : w;
        if (layoutWrap.value && cur.length && curW + add > W) { lines.push(cur); cur = [ch]; curW = w; }
        else { cur.push(ch); curW += add; }
      }
      if (cur.length) lines.push(cur);
      if (!lines.length) { y += heightOf(' ') + gapY; continue; }
      for (const line of lines) {
        const lw = line.reduce((s, ch, i) => s + widthOf(ch) + (i ? gapX : 0), 0);
        const lh = line.reduce((s, ch) => Math.max(s, heightOf(ch)), 1);
        const base = layoutAlign.value === 'center' ? Math.floor((W - lw) / 2)
          : layoutAlign.value === 'right' ? W - lw : 0;
        let x = base + layoutX.value;
        for (const ch of line) {
          const w = widthOf(ch), h = heightOf(ch);
          const g = map.get(ch) ?? null;
          if (ch === ' ') {
            // 空格：只占位前进，不画缺字框
          } else if (!inSet.has(ch)) {
            if (!missing.includes(ch)) missing.push(ch);
            drawDash(bmp, x, y, w, h);
          } else if (g && g.missing) {
            if (!fontMissing.includes(ch)) fontMissing.push(ch);
            drawDash(bmp, x, y, w, h);
          } else if (g) {
            // 复用打包字节反解的真实点阵 —— 所见即所烧录
            const src = unpack(g.bytes, g.bitmap.width, g.bitmap.height, packOpts.value);
            for (let yy = 0; yy < h; yy++) {
              for (let xx = 0; xx < w; xx++) {
                if (!src.pixels[yy * w + xx]) continue;
                const px = x + xx, py = y + yy;
                if (px < 0 || py < 0 || px >= W || py >= H) { overflow = true; continue; }
                bmp.pixels[py * W + px] = 1;
              }
            }
          }
          if (x < 0 || y < 0 || x + w > W || y + h > H) overflow = true;
          x += w + gapX;
        }
        y += lh + gapY;
      }
    }
    if (y - gapY > H) overflow = true;
    return { bmp, missing, fontMissing, overflow };
  });

  /** 一键把不在字库的排版字符加入字符集。 */
  function addLayoutMissing() {
    const miss = layoutResult.value.missing;
    if (miss.length) charsetText.value = charsetText.value + miss.join('');
  }
  /** 整屏画面导出为全屏取模 C 数组（128×rows，无索引）。 */
  function exportScreenCode() {
    const r = layoutResult.value;
    const g: GlyphResult = { char: 'screen', unicode: 0, bitmap: r.bmp, bytes: pack(r.bmp, packOpts.value), missing: false };
    const code = generateExport([g], {
      ...exportOptions.value, format: 'c-stm32', width: 128, height: screenRows.value,
      withIndex: false, withExample: false, frames: undefined, arrayName: `${arrayName.value}_screen`,
    });
    download(`${arrayName.value}_screen.c`, code);
  }
  // 在线字体：排版文本变化时按需加载子集
  watch(layoutText, (t) => {
    const e = getFont(fontId.value);
    if (e.kind !== 'webfont') return;
    const uniq = Array.from(new Set(Array.from(t.replace(/\s/g, ''))));
    Promise.all(uniq.map((c) => ensureWebfontChar(e, c))).then(() => { fontTick.value++; });
  }, { immediate: true });

  // 参数变化时，若处于“全部”视图则重算
  let debounce: any = null;
  function scheduleRefresh() {
    if (codeScope.value !== 'all') return;
    clearTimeout(debounce);
    debounce = setTimeout(() => refreshAll(), 220);
  }
  const paramWatch = [charsetText, fontId, fallbackFontId, cellW, cellH, halfWidthAscii, offsetX, offsetY, scale, threshold, mode, bitOrder, polarity, rotation, mirror, edits, imageFrames, imageInvert, imageFit, imageDither, imageBrightness, imageContrast, imageAutoCrop];
  watch(paramWatch, scheduleRefresh, { deep: true });
  // 编辑文本 / 应用预设时退出图片模式
  watch(charsetText, () => { if (imageMode.value) imageFrames.value = []; });
  watch(codeScope, (v) => { if (v === 'all') refreshAll(); });
  watch(chars, (list) => { if (activeIndex.value >= list.length) activeIndex.value = Math.max(0, list.length - 1); });
  // 尺寸上限保护（1–256）
  watch([cellW, cellH], () => {
    cellW.value = Math.min(256, Math.max(1, Math.round(cellW.value) || 1));
    cellH.value = Math.min(256, Math.max(1, Math.round(cellH.value) || 1));
  });
  // 在线 webfont：选择时预载，切换字符时按需加载子集
  watch(fontId, (id) => {
    const e = getFont(id);
    if (e.kind === 'webfont') ensureWebfont(e).then(() => { fontTick.value++; });
  }, { immediate: true });
  watch(currentChar, (c) => {
    const e = getFont(fontId.value);
    if (e.kind === 'webfont' && c) ensureWebfontChar(e, c).then(() => { fontTick.value++; });
  });

  function applyPreset(id: string) {
    const p = PRESETS.find((x) => x.id === id);
    if (p) { charsetText.value = p.chars; activeIndex.value = 0; }
  }

  function download(filename: string, content: string | Uint8Array, mime = 'text/plain') {
    const blob = content instanceof Uint8Array ? new Blob([content], { type: 'application/octet-stream' }) : new Blob([content], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportBin() {
    const glyphs = codeScope.value === 'current' ? (currentGlyph.value ? [currentGlyph.value] : []) : allGlyphs.value;
    download(`${arrayName.value}.bin`, generateBin(glyphs));
  }

  function setImage(img: LoadedImage | null) { setImageFrames(img ? [img] : []); }
  function setImageFrames(list: LoadedImage[]) { imageFrames.value = list; activeIndex.value = 0; }
  function clearImage() { imageFrames.value = []; }

  // ---------- 工程保存/恢复 + localStorage 草稿 ----------
  function projectJSON(includeImage = true) {
    const framesPx = imageFrames.value.reduce((s, f) => s + f.gray.length, 0);
    return {
      app: 'oled-glyph-studio', version: 1,
      charsetText: charsetText.value, fontId: fontId.value, fallbackFontId: fallbackFontId.value,
      cellW: cellW.value, cellH: cellH.value, halfWidthAscii: halfWidthAscii.value,
      offsetX: offsetX.value, offsetY: offsetY.value, scale: scale.value, threshold: threshold.value,
      rotation: rotation.value, mirror: mirror.value,
      mode: mode.value, bitOrder: bitOrder.value, polarity: polarity.value,
      format: format.value, withIndex: withIndex.value, bytesPerLine: bytesPerLine.value,
      arrayName: arrayName.value, hexCase: hexCase.value, sort: sortOrder.value, withExample: withExample.value,
      imageInvert: imageInvert.value, imageFit: imageFit.value, imageDither: imageDither.value,
      imageBrightness: imageBrightness.value, imageContrast: imageContrast.value, imageAutoCrop: imageAutoCrop.value,
      screenId: screenId.value, dualColor: dualColor.value, screenMode: screenMode.value,
      layoutText: layoutText.value, layoutWrap: layoutWrap.value, layoutX: layoutX.value, layoutY: layoutY.value,
      layoutGapX: layoutGapX.value, layoutGapY: layoutGapY.value, layoutAlign: layoutAlign.value, layoutGuides: layoutGuides.value,
      edits: Array.from(edits.value.entries()).map(([key, px]) => ({ key, pixels: Array.from(px) })),
      frames: includeImage && framesPx <= 2_000_000
        ? imageFrames.value.map((f) => ({ name: f.name, width: f.width, height: f.height, delayMs: f.delayMs ?? 100, gray: Array.from(f.gray) }))
        : [],
    };
  }
  function importProject(text: string): boolean {
    const o = JSON.parse(text);
    if (o?.app !== 'oled-glyph-studio') throw new Error('不是取模台工程文件');
    charsetText.value = String(o.charsetText ?? charsetText.value);
    if (getFont(o.fontId).id === o.fontId) fontId.value = o.fontId;
    fallbackFontId.value = typeof o.fallbackFontId === 'string' ? o.fallbackFontId : '';
    cellW.value = o.cellW ?? 16; cellH.value = o.cellH ?? 16;
    halfWidthAscii.value = !!o.halfWidthAscii;
    offsetX.value = o.offsetX ?? 0; offsetY.value = o.offsetY ?? 0;
    scale.value = o.scale ?? 1; threshold.value = o.threshold ?? 0.5;
    rotation.value = ([0, 90, 180, 270] as number[]).includes(o.rotation) ? o.rotation : 0;
    mirror.value = !!o.mirror;
    if (['row', 'col', 'pageV', 'bandH'].includes(o.mode)) mode.value = o.mode;
    if (['msb', 'lsb'].includes(o.bitOrder)) bitOrder.value = o.bitOrder;
    if (['yin', 'yang'].includes(o.polarity)) polarity.value = o.polarity;
    if (typeof o.format === 'string') format.value = o.format;
    withIndex.value = o.withIndex !== false;
    bytesPerLine.value = o.bytesPerLine ?? 16;
    arrayName.value = String(o.arrayName ?? 'Font16x16');
    hexCase.value = o.hexCase === 'lower' ? 'lower' : 'upper';
    sortOrder.value = o.sort === 'unicode' ? 'unicode' : 'input';
    withExample.value = !!o.withExample;
    imageInvert.value = !!o.imageInvert;
    if (['contain', 'stretch', 'cover'].includes(o.imageFit)) imageFit.value = o.imageFit;
    if (['threshold', 'floyd', 'atkinson', 'bayer'].includes(o.imageDither)) imageDither.value = o.imageDither;
    imageBrightness.value = o.imageBrightness ?? 0;
    imageContrast.value = o.imageContrast ?? 0;
    imageAutoCrop.value = !!o.imageAutoCrop;
    if (['0.96', '1.3', '0.91'].includes(o.screenId)) screenId.value = o.screenId;
    dualColor.value = !!o.dualColor;
    screenMode.value = o.screenMode === 'layout' ? 'layout' : 'single';
    if (typeof o.layoutText === 'string') layoutText.value = o.layoutText;
    layoutWrap.value = o.layoutWrap !== false;
    layoutX.value = o.layoutX ?? 0; layoutY.value = o.layoutY ?? 0;
    layoutGapX.value = o.layoutGapX ?? 1; layoutGapY.value = o.layoutGapY ?? 2;
    layoutAlign.value = ['left', 'center', 'right'].includes(o.layoutAlign) ? o.layoutAlign : 'left';
    layoutGuides.value = !!o.layoutGuides;
    edits.value = new Map((o.edits ?? []).map((e: any) => [String(e.key), new Uint8Array(e.pixels)]));
    imageFrames.value = (o.frames ?? []).map((f: any) => ({ name: String(f.name), width: f.width, height: f.height, delayMs: f.delayMs ?? 100, gray: new Uint8Array(f.gray) }));
    activeIndex.value = 0;
    undoStack.value = []; redoStack.value = [];
    return true;
  }
  function exportProject() {
    download('oled-glyph-project.json', JSON.stringify(projectJSON(), null, 2), 'application/json');
  }
  const autoDraft = ref(hasLS && localStorage.getItem(DRAFT_ON_KEY) === '1');
  watch(autoDraft, (v) => { if (hasLS) localStorage.setItem(DRAFT_ON_KEY, v ? '1' : '0'); });
  let draftTimer: any = null;
  watch([...paramWatch, format, withIndex, bytesPerLine, arrayName, hexCase, sortOrder, withExample,
    screenId, dualColor, screenMode, layoutText, layoutWrap, layoutX, layoutY, layoutGapX, layoutGapY, layoutAlign, layoutGuides], () => {
    if (!autoDraft.value || !hasLS) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(projectJSON())); } catch { /* 配额满忽略 */ }
    }, 900);
  }, { deep: true });
  if (autoDraft.value && hasLS) {
    const draft = localStorage.getItem(DRAFT_KEY);
    if (draft) { try { importProject(draft); } catch { /* 草稿损坏忽略 */ } }
  }

  return {
    fontId, fallbackFontId, charsetText, chars, activeIndex, currentChar,
    imageRaw, imageFrames, imageInvert, imageFit, imageDither, imageBrightness, imageContrast, imageAutoCrop,
    imageMode, imageBitmap, setImage, setImageFrames, clearImage,
    cellW, cellH, displayW, displayH, halfWidthAscii, offsetX, offsetY, scale, threshold,
    rotation, mirror,
    mode, bitOrder, polarity, packOpts,
    zoom, showGrid, showOutline, mobileTab,
    format, withIndex, bytesPerLine, arrayName, codeScope, hexCase, sortOrder, withExample,
    currentGlyph, previewBitmap, currentBytesPerGlyph,
    togglePixel, clearEdit, beginStroke, paintPixel, endStroke,
    undo, redo, canUndo, canRedo, shiftPixels, flipPixels,
    glyphClipboard, copyGlyph, pasteGlyph, loadBitmapAsEdit,
    hasEditFor, charByteEstimate, charsetUndo, canUndoCharset, undoCharsetChange,
    mergeCharset, removeCharsetChars, replaceCharsetWith, exportBitmapCode,
    allGlyphs, batchProgress, batching, refreshAll,
    codeText, totalBytes, singleBytes, fontTotalBytes, indexBytes, flashKB, glyphCount, exportOptions,
    charState, applyPreset, download, exportBin,
    screenId, screenRows, dualColor, screenMode,
    layoutText, layoutWrap, layoutX, layoutY, layoutGapX, layoutGapY, layoutAlign, layoutGuides,
    layoutResult, addLayoutMissing, exportScreenCode,
    projectJSON, importProject, exportProject, autoDraft,
  };
});