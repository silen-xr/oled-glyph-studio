import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';
import {
  makeGlyph, renderGlyph, pack, unpack, generateExport, generateBin,
  buildCharset, PRESETS, bytesPerGlyph, imageToBitmap, cloneBitmap,
  type GlyphResult, type PackOptions, type ScanMode, type BitOrder, type Polarity,
  type Bitmap, type ExportFormat, type ImageFit,
} from '@liushajishu/glyph-core';
import { getFont, ensureWebfont, ensureWebfontChar, renderWebfontBitmap } from './fontService';
import type { LoadedImage } from './imageService';

export const useStudio = defineStore('studio', () => {
  // 字体与字符集
  const fontId = ref('ark-pixel-12');
  // webfont 异步加载完成后自增，触发预览/导出重算
  const fontTick = ref(0);
  const charsetText = ref('流沙技术0123456789');
  // 图片取模源：导入图片后取代字符集，直到清除或编辑文本
  const imageRaw = ref<LoadedImage | null>(null);
  const imageInvert = ref(false);
  const imageFit = ref<ImageFit>('contain');
  const imageMode = computed(() => !!imageRaw.value);
  const chars = computed(() => (imageRaw.value ? [imageRaw.value.name] : buildCharset(charsetText.value)));
  const activeIndex = ref(0);
  const currentChar = computed(() => chars.value[activeIndex.value] ?? '');

  // 字格与排版
  const cellW = ref(16);
  const cellH = ref(16);
  const halfWidthAscii = ref(true);
  const offsetX = ref(0);
  const offsetY = ref(0);
  const scale = ref(1);
  const threshold = ref(0.5);

  // 取模参数
  const mode = ref<ScanMode>('pageV');
  const bitOrder = ref<BitOrder>('lsb');
  const polarity = ref<Polarity>('yin');
  const packOpts = computed<PackOptions>(() => ({ mode: mode.value, bitOrder: bitOrder.value, polarity: polarity.value }));

  // 图片 → 目标点阵（灰度二值化 + 适配缩放）
  const imageBitmap = computed<Bitmap | null>(() => {
    const img = imageRaw.value;
    if (!img) return null;
    return imageToBitmap(img.gray, img.width, img.height, {
      targetW: cellW.value, targetH: cellH.value,
      threshold: threshold.value, invert: imageInvert.value, fit: imageFit.value,
    });
  });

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

  // 手动修点覆盖：key = char|WxH|fontId
  const edits = ref<Map<string, Uint8Array>>(new Map());
  const editKey = (char: string, w: number, h: number, src: string = fontId.value) => `${char}|${w}x${h}|${src}`;
  const editSrc = () => (imageMode.value ? 'img' : fontId.value);

  function layoutOpts() {
    return {
      offsetX: offsetX.value, offsetY: offsetY.value, scale: scale.value,
      threshold: threshold.value, halfWidthAscii: halfWidthAscii.value,
    };
  }

  /** 渲染当前字（含手动修点），并打包。 */
  const currentGlyph = computed<GlyphResult | null>(() => {
    if (imageMode.value && imageBitmap.value) {
      const bitmap = cloneBitmap(imageBitmap.value);
      const key = editKey(imageRaw.value!.name, bitmap.width, bitmap.height, 'img');
      const override = edits.value.get(key);
      if (override && override.length === bitmap.pixels.length) bitmap.pixels.set(override);
      const bytes = pack(bitmap, packOpts.value);
      return { char: imageRaw.value!.name, unicode: 0, bitmap, bytes, missing: false };
    }
    const char = currentChar.value;
    if (!char) return null;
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
    const key = editKey(char, bitmap.width, bitmap.height);
    const override = edits.value.get(key);
    if (override && override.length === bitmap.pixels.length) bitmap.pixels.set(override);
    const bytes = pack(bitmap, packOpts.value);
    return { char, unicode: char.codePointAt(0)!, bitmap, bytes, missing };
  });

  /** 预览点阵：从打包字节反解 —— 保证“预览即数据”。 */
  const previewBitmap = computed<Bitmap | null>(() => {
    const g = currentGlyph.value;
    if (!g) return null;
    return unpack(g.bytes, g.bitmap.width, g.bitmap.height, packOpts.value);
  });

  const currentBytesPerGlyph = computed(() => {
    const g = currentGlyph.value;
    return g ? g.bytes.length : bytesPerGlyph(cellW.value, cellH.value, mode.value);
  });

  function togglePixel(x: number, y: number) {
    const g = currentGlyph.value;
    if (!g) return;
    const { width: w, height: h } = g.bitmap;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const key = editKey(g.char, w, h, editSrc());
    let arr = edits.value.get(key);
    if (!arr) { arr = new Uint8Array(g.bitmap.pixels); edits.value.set(key, arr); }
    arr[y * w + x] = arr[y * w + x] ? 0 : 1;
    // 触发响应
    edits.value = new Map(edits.value);
  }

  function clearEdit() {
    const g = currentGlyph.value;
    if (!g) return;
    edits.value.delete(editKey(g.char, g.bitmap.width, g.bitmap.height, editSrc()));
    edits.value = new Map(edits.value);
  }

  // 批量结果
  const allGlyphs = ref<GlyphResult[]>([]);
  const batchProgress = ref(1);
  const batching = ref(false);
  let batchToken = 0;

  async function refreshAll() {
    const token = ++batchToken;
    if (imageMode.value) {
      allGlyphs.value = currentGlyph.value ? [currentGlyph.value] : [];
      batchProgress.value = 1; batching.value = false;
      return;
    }
    batching.value = true;
    batchProgress.value = 0;
    const entry = getFont(fontId.value);
    const list = chars.value;
    const out: GlyphResult[] = [];
    const opts = layoutOpts();
    const po = packOpts.value;
    const chunk = 120;
    for (let i = 0; i < list.length; i++) {
      const char = list[i];
      let g: GlyphResult;
      if (entry.kind === 'webfont') {
        await ensureWebfontChar(entry, char);
        const w = halfWidthAscii.value && char.codePointAt(0)! <= 0x7e ? Math.max(1, Math.round(cellW.value / 2)) : cellW.value;
        const r = renderWebfontBitmap(entry, char, w, cellH.value, threshold.value);
        g = { char, unicode: char.codePointAt(0)!, bitmap: r.bitmap, bytes: pack(r.bitmap, po), missing: r.missing };
      } else {
        g = makeGlyph(entry.source!, char, cellW.value, cellH.value, po, opts);
      }
      const key = editKey(char, g.bitmap.width, g.bitmap.height);
      const override = edits.value.get(key);
      if (override && override.length === g.bitmap.pixels.length) {
        g.bitmap.pixels.set(override);
        g.bytes = pack(g.bitmap, po);
      }
      out.push(g);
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
    fontName: imageMode.value ? `图片 ${imageRaw.value!.name}` : getFont(fontId.value).name,
    width: cellW.value,
    height: cellH.value,
    pack: packOpts.value,
    withIndex: withIndex.value,
    bytesPerLine: bytesPerLine.value,
    arrayName: arrayName.value,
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

  // 参数变化时，若处于“全部”视图则重算
  let debounce: any = null;
  function scheduleRefresh() {
    if (codeScope.value !== 'all') return;
    clearTimeout(debounce);
    debounce = setTimeout(() => refreshAll(), 220);
  }
  watch([charsetText, fontId, cellW, cellH, halfWidthAscii, offsetX, offsetY, scale, threshold, mode, bitOrder, polarity, edits, imageRaw, imageInvert, imageFit], scheduleRefresh, { deep: true });
  // 编辑文本 / 应用预设时退出图片模式
  watch(charsetText, () => { if (imageRaw.value) imageRaw.value = null; });
  watch(codeScope, (v) => { if (v === 'all') refreshAll(); });
  watch(chars, (list) => { if (activeIndex.value >= list.length) activeIndex.value = Math.max(0, list.length - 1); });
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

  function setImage(img: LoadedImage | null) { imageRaw.value = img; activeIndex.value = 0; }
  function clearImage() { imageRaw.value = null; }

  return {
    fontId, charsetText, chars, activeIndex, currentChar,
    imageRaw, imageInvert, imageFit, imageMode, imageBitmap, setImage, clearImage,
    cellW, cellH, halfWidthAscii, offsetX, offsetY, scale, threshold,
    mode, bitOrder, polarity, packOpts,
    zoom, showGrid, showOutline, mobileTab,
    format, withIndex, bytesPerLine, arrayName, codeScope,
    currentGlyph, previewBitmap, currentBytesPerGlyph,
    togglePixel, clearEdit,
    allGlyphs, batchProgress, batching, refreshAll,
    codeText, totalBytes, exportOptions,
    applyPreset, download, exportBin,
  };
});