import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';
import {
  makeGlyph, renderGlyph, pack, unpack, generateExport, generateBin,
  buildCharset, PRESETS, bytesPerGlyph,
  type GlyphResult, type PackOptions, type ScanMode, type BitOrder, type Polarity,
  type Bitmap, type ExportFormat,
} from '@liusha/glyph-core';
import { getFont } from './fontService';

export const useStudio = defineStore('studio', () => {
  // 字体与字符集
  const fontId = ref('ark-pixel-12');
  const charsetText = ref('流沙技术0123456789');
  const chars = computed(() => buildCharset(charsetText.value));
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

  // 预览
  const zoom = ref(18);
  const showGrid = ref(true);
  const showOutline = ref(false);

  // 导出
  const format = ref<ExportFormat>('c-stm32');
  const withIndex = ref(true);
  const bytesPerLine = ref(16);
  const arrayName = ref('Font16x16');
  const codeScope = ref<'current' | 'all'>('current');

  // 手动修点覆盖：key = char|WxH|fontId
  const edits = ref<Map<string, Uint8Array>>(new Map());
  const editKey = (char: string, w: number, h: number) => `${char}|${w}x${h}|${fontId.value}`;

  function layoutOpts() {
    return {
      offsetX: offsetX.value, offsetY: offsetY.value, scale: scale.value,
      threshold: threshold.value, halfWidthAscii: halfWidthAscii.value,
    };
  }

  /** 渲染当前字（含手动修点），并打包。 */
  const currentGlyph = computed<GlyphResult | null>(() => {
    const char = currentChar.value;
    if (!char) return null;
    const font = getFont(fontId.value).source;
    const w = halfWidthAscii.value && char.codePointAt(0)! <= 0x7e ? Math.max(1, Math.round(cellW.value / 2)) : cellW.value;
    const { bitmap, missing } = renderGlyph(font, char, cellW.value, cellH.value, layoutOpts());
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
    const key = editKey(g.char, w, h);
    let arr = edits.value.get(key);
    if (!arr) { arr = new Uint8Array(g.bitmap.pixels); edits.value.set(key, arr); }
    arr[y * w + x] = arr[y * w + x] ? 0 : 1;
    // 触发响应
    edits.value = new Map(edits.value);
  }

  function clearEdit() {
    const g = currentGlyph.value;
    if (!g) return;
    edits.value.delete(editKey(g.char, g.bitmap.width, g.bitmap.height));
    edits.value = new Map(edits.value);
  }

  // 批量结果
  const allGlyphs = ref<GlyphResult[]>([]);
  const batchProgress = ref(1);
  const batching = ref(false);
  let batchToken = 0;

  async function refreshAll() {
    const token = ++batchToken;
    batching.value = true;
    batchProgress.value = 0;
    const font = getFont(fontId.value).source;
    const list = chars.value;
    const out: GlyphResult[] = [];
    const opts = layoutOpts();
    const po = packOpts.value;
    const chunk = 120;
    for (let i = 0; i < list.length; i++) {
      const char = list[i];
      const g = makeGlyph(font, char, cellW.value, cellH.value, po, opts);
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
    fontName: getFont(fontId.value).name,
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
  watch([charsetText, fontId, cellW, cellH, halfWidthAscii, offsetX, offsetY, scale, threshold, mode, bitOrder, polarity, edits], scheduleRefresh, { deep: true });
  watch(codeScope, (v) => { if (v === 'all') refreshAll(); });
  watch(chars, (list) => { if (activeIndex.value >= list.length) activeIndex.value = Math.max(0, list.length - 1); });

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

  return {
    fontId, charsetText, chars, activeIndex, currentChar,
    cellW, cellH, halfWidthAscii, offsetX, offsetY, scale, threshold,
    mode, bitOrder, polarity, packOpts,
    zoom, showGrid, showOutline,
    format, withIndex, bytesPerLine, arrayName, codeScope,
    currentGlyph, previewBitmap, currentBytesPerGlyph,
    togglePixel, clearEdit,
    allGlyphs, batchProgress, batching, refreshAll,
    codeText, totalBytes, exportOptions,
    applyPreset, download, exportBin,
  };
});