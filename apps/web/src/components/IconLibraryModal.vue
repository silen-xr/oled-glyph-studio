<script setup lang="ts">
import { ref, computed, watch, watchEffect, nextTick } from 'vue';
import {
  ICONS, ICON_CATEGORIES, ICON_SIZE, iconPixels, iconToBitmap, imageToBitmap, pack,
  type IconCategory, type IconDef, type IconPlaceMode, type ImageFit, type Bitmap,
} from '@liushajishu/glyph-core';
import { useStudio } from '../store';
import { svgTextToGray, readSvgFile } from '../svgService';

const emit = defineEmits<{ (e: 'close'): void }>();
const studio = useStudio();

const activeTab = ref<'icons' | 'svg'>('icons');
const notice = ref('');
let noticeTimer: any = null;
function showNotice(msg: string) {
  notice.value = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = ''), 2200);
}

// ==================== 内置图标库 ====================
const category = ref<'all' | IconCategory>('all');
const query = ref('');
const selectedId = ref<string>(ICONS[0]?.id ?? '');
const placeMode = ref<IconPlaceMode>('center');

const filteredIcons = computed<IconDef[]>(() => {
  const q = query.value.trim().toLowerCase();
  return ICONS.filter((i) => {
    if (category.value !== 'all' && i.category !== category.value) return false;
    if (!q) return true;
    return i.name.toLowerCase().includes(q) || i.id.toLowerCase().includes(q) || i.id.replace(/_/g, ' ').includes(q);
  });
});
const selectedIcon = computed<IconDef | null>(() => ICONS.find((i) => i.id === selectedId.value) ?? null);
const targetSizeLabel = computed(() =>
  studio.displayW === ICON_SIZE && studio.displayH === ICON_SIZE
    ? `${studio.displayW}×${studio.displayH}（与图标同尺寸）`
    : `${studio.displayW}×${studio.displayH}`);

const finalIconBitmap = computed<Bitmap | null>(() => {
  const icon = selectedIcon.value;
  if (!icon) return null;
  return iconToBitmap(icon, studio.displayW, studio.displayH, placeMode.value);
});
const iconBytes = computed(() => (finalIconBitmap.value ? pack(finalIconBitmap.value, studio.packOpts).length : 0));

// 缩略图 dataURL（16×16 原尺寸，CSS 放大 + pixelated）
const tileUrls = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  if (typeof document === 'undefined') return map;
  const cv = document.createElement('canvas');
  cv.width = ICON_SIZE; cv.height = ICON_SIZE;
  const ctx = cv.getContext('2d');
  if (!ctx) return map;
  for (const icon of ICONS) {
    ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
    const px = iconPixels(icon);
    ctx.fillStyle = '#111827';
    for (let y = 0; y < icon.height; y++) for (let x = 0; x < icon.width; x++) if (px[y * icon.width + x]) ctx.fillRect(x, y, 1, 1);
    map[icon.id] = cv.toDataURL();
  }
  return map;
});

const iconCanvas = ref<HTMLCanvasElement | null>(null);
const previewScale = computed(() => Math.max(1, Math.floor(176 / Math.max(1, studio.displayW, studio.displayH))));
const previewStyle = computed(() => ({
  width: `${studio.displayW * previewScale.value}px`,
  height: `${studio.displayH * previewScale.value}px`,
}));

function paintBitmap(cv: HTMLCanvasElement | null, bmp: Bitmap | null) {
  if (!cv) return;
  const w = bmp?.width ?? 16, h = bmp?.height ?? 16;
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  if (!bmp) return;
  ctx.fillStyle = '#111827';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bmp.pixels[y * w + x]) ctx.fillRect(x, y, 1, 1);
}

watchEffect(() => {
  void activeTab.value;
  void studio.displayW; void studio.displayH;
  void placeMode.value; void selectedId.value; void category.value; void query.value;
  paintBitmap(iconCanvas.value, finalIconBitmap.value);
}, { flush: 'post' });

function loadIconToCanvas() {
  const bmp = finalIconBitmap.value;
  if (!bmp) return;
  if (studio.loadBitmapAsEdit(bmp)) {
    showNotice('已载入当前画布，可继续修点');
    emit('close');
  } else {
    showNotice('当前没有可编辑的字符（请先设置字符集或尺寸）');
  }
}
async function copyIconCode() {
  const icon = selectedIcon.value;
  const bmp = finalIconBitmap.value;
  if (!icon || !bmp) return;
  const code = studio.exportBitmapCode(`icon_${icon.id}`, bmp);
  try {
    await navigator.clipboard.writeText(code);
    showNotice(`已复制 icon_${icon.id} 代码片段（${bmp.width}×${bmp.height} · ${iconBytes.value} B）`);
  } catch {
    showNotice('复制失败，请检查剪贴板权限');
  }
}

// ==================== SVG 转点阵 ====================
const svgText = ref('');
const svgGray = ref<{ gray: Uint8Array; width: number; height: number } | null>(null);
const svgError = ref('');
const svgBusy = ref(false);
const svgInput = ref<HTMLInputElement | null>(null);
const svgFit = ref<ImageFit>('contain');
const svgPad = ref(1);
const svgThreshold = ref(0.5);
const svgInvert = ref(false);
const svgDilate = ref(0);
const svgCanvas = ref<HTMLCanvasElement | null>(null);
let svgToken = 0;
let svgTimer: any = null;

const QUICK_SIZES = [12, 16, 24, 32];

async function renderSvgSource(text: string) {
  const token = ++svgToken;
  svgError.value = '';
  if (!text.trim()) { svgGray.value = null; svgBusy.value = false; return; }
  svgBusy.value = true;
  try {
    const g = await svgTextToGray(text);
    if (token !== svgToken) return;
    svgGray.value = g;
  } catch (err) {
    if (token !== svgToken) return;
    svgGray.value = null;
    svgError.value = (err as Error).message || 'SVG 解析失败';
  } finally {
    if (token === svgToken) svgBusy.value = false;
  }
}
watch(svgText, (t) => {
  clearTimeout(svgTimer);
  svgTimer = setTimeout(() => renderSvgSource(t), 260);
});
async function onSvgPick(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    svgText.value = await readSvgFile(f);
    clearTimeout(svgTimer);
    await renderSvgSource(svgText.value);
  } catch (err) {
    svgError.value = (err as Error).message || 'SVG 文件读取失败';
  }
}

const svgBitmap = computed<Bitmap | null>(() => {
  const g = svgGray.value;
  if (!g) return null;
  return imageToBitmap(g.gray, g.width, g.height, {
    targetW: studio.displayW, targetH: studio.displayH,
    threshold: svgThreshold.value, invert: svgInvert.value, fit: svgFit.value,
    dither: 'threshold', pad: svgPad.value, dilate: svgDilate.value,
  });
});
const svgBytes = computed(() => (svgBitmap.value ? pack(svgBitmap.value, studio.packOpts).length : 0));

watchEffect(() => {
  void activeTab.value;
  void svgBitmap.value;
  paintBitmap(svgCanvas.value, svgBitmap.value);
}, { flush: 'post' });

function setQuickSize(n: number) {
  studio.cellW = n;
  studio.cellH = n;
}
function loadSvgToCanvas() {
  const bmp = svgBitmap.value;
  if (!bmp) { showNotice('SVG 尚未渲染成功'); return; }
  if (studio.loadBitmapAsEdit(bmp)) {
    showNotice('SVG 点阵已载入当前画布，可继续修点');
    emit('close');
  } else {
    showNotice('当前没有可编辑的字符（请先设置字符集）');
  }
}

// 弹窗打开且切到 SVG 页签时，若已有文本自动渲染一次
watch(activeTab, async (t) => {
  if (t === 'svg' && svgText.value && !svgGray.value && !svgBusy.value) await renderSvgSource(svgText.value);
  await nextTick();
});
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="modal wide icon-modal">
      <div class="modal-head">
        <h3>图标库 · SVG 转点阵</h3>
        <button class="btn sm ghost" @click="emit('close')">关闭</button>
      </div>

      <div class="segmented sm" style="margin-bottom:12px">
        <button :class="{ active: activeTab === 'icons' }" @click="activeTab = 'icons'">内置图标库（{{ ICONS.length }}）</button>
        <button :class="{ active: activeTab === 'svg' }" @click="activeTab = 'svg'">SVG 转点阵</button>
      </div>

      <!-- ============ 内置图标库 ============ -->
      <div v-if="activeTab === 'icons'" class="icon-layout">
        <div class="icon-browser">
          <div class="icon-toolbar">
            <input class="text-input" v-model="query" placeholder="搜索图标，如：电池 / WiFi / 箭头…" spellcheck="false" />
            <div class="icon-cats">
              <button class="chip" :class="{ active: category === 'all' }" @click="category = 'all'">全部</button>
              <button v-for="c in ICON_CATEGORIES" :key="c.id" class="chip" :class="{ active: category === c.id }" @click="category = c.id">{{ c.label }}</button>
            </div>
          </div>
          <div class="icon-grid">
            <button
              v-for="i in filteredIcons" :key="i.id" class="icon-tile"
              :class="{ active: selectedId === i.id }" :title="`${i.name}（${i.id}）`"
              @click="selectedId = i.id"
            >
              <img class="icon-tile-img" :src="tileUrls[i.id]" :alt="i.name" width="32" height="32" />
              <span class="icon-tile-name">{{ i.name }}</span>
            </button>
            <div v-if="!filteredIcons.length" class="hint-text" style="padding:8px">没有匹配的图标。</div>
          </div>
        </div>

        <div class="icon-detail">
          <div class="field-label">放置到当前画布</div>
          <div class="hint-text" style="margin-bottom:6px">目标尺寸：<b>{{ targetSizeLabel }}</b>（跟随当前画布宽高）</div>
          <div class="segmented sm" style="margin-bottom:8px">
            <button :class="{ active: placeMode === 'center' }" @click="placeMode = 'center'">居中（不缩放）</button>
            <button :class="{ active: placeMode === 'scale' }" @click="placeMode = 'scale'">等比缩放（锐利）</button>
          </div>
          <div class="icon-preview-box">
            <canvas ref="iconCanvas" class="icon-preview-canvas" :style="previewStyle"></canvas>
          </div>
          <div class="hint-text" v-if="selectedIcon" style="margin:6px 0 10px">
            {{ selectedIcon.name }} · 原生 {{ selectedIcon.width }}×{{ selectedIcon.height }} · 导出 {{ iconBytes }} B（{{ studio.cellW }}×{{ studio.cellH }} / {{ studio.mode }} / {{ studio.polarity === 'yin' ? '阴码' : '阳码' }}）
          </div>
          <div class="icon-detail-actions">
            <button class="btn primary" :disabled="!selectedIcon" @click="loadIconToCanvas">载入画布继续修点</button>
            <button class="btn" :disabled="!selectedIcon" @click="copyIconCode">复制 C 代码片段</button>
          </div>
          <div class="hint-text" style="margin-top:8px">
            载入后作为当前字符的修点像素（可撤销、随工程 JSON / 草稿自动保存），并走现有“打包 → 反解 → 预览 → 导出”链路。
          </div>
        </div>
      </div>

      <!-- ============ SVG 转点阵 ============ -->
      <div v-else class="svg-layout">
        <div class="svg-left">
          <div class="field-row" style="justify-content:space-between;margin-bottom:6px">
            <span class="field-label">① 选择 .svg 文件或粘贴 SVG 代码</span>
            <button class="btn sm" @click="svgInput?.click()">选择 SVG 文件</button>
            <input ref="svgInput" type="file" accept=".svg,image/svg+xml" hidden @change="onSvgPick" />
          </div>
          <textarea
            class="scan-paste svg-paste"
            v-model="svgText"
            spellcheck="false"
            placeholder="在此粘贴 SVG 代码，例如：&#10;<svg width=&quot;24&quot; height=&quot;24&quot;><path d=&quot;M12 2L15 9H22L16 13L18 20L12 16L6 20L8 13L2 9H9Z&quot; fill=&quot;#000&quot;/></svg>"
          ></textarea>
          <div v-if="svgBusy" class="hint-text">渲染中…</div>
          <div v-if="svgError" class="badge warn" style="margin-top:6px">{{ svgError }}</div>
          <div class="hint-text" style="margin-top:6px">
            SVG 经 Blob + 图片离屏渲染到 Canvas，不写入页面 DOM；透明背景按白底合成，支持无 viewBox（仅 width/height）与细线条路径。
          </div>
        </div>

        <div class="svg-right">
          <div class="field-label">② 转换参数（实时预览）</div>
          <div class="svg-opts">
            <label class="field-row">
              <span class="scan-opt-name">适配方式</span>
              <select class="select" v-model="svgFit">
                <option value="contain">等比居中（含留白）</option>
                <option value="cover">铺满（裁切）</option>
                <option value="stretch">拉伸</option>
              </select>
            </label>
            <label class="field-row">
              <span class="scan-opt-name">内边距</span>
              <input class="num-input" type="number" min="0" max="16" v-model.number="svgPad" />
              <span class="hint-text">px</span>
            </label>
            <label class="field-row">
              <span class="scan-opt-name">阈值</span>
              <input type="range" min="0.1" max="0.9" step="0.05" v-model.number="svgThreshold" style="flex:1" />
              <span class="hint-text" style="width:34px">{{ svgThreshold.toFixed(2) }}</span>
            </label>
            <label class="field-row">
              <span class="scan-opt-name">粗细增强</span>
              <div class="segmented sm">
                <button v-for="n in [0, 1, 2, 3]" :key="n" :class="{ active: svgDilate === n }" @click="svgDilate = n">{{ n === 0 ? '无' : `+${n}` }}</button>
              </div>
            </label>
            <label class="toggle" :class="{ on: svgInvert }" @click="svgInvert = !svgInvert">
              <span class="track"></span><span class="lbl">反相（黑底白字）</span>
            </label>
          </div>

          <div class="field-label" style="margin-top:8px">目标尺寸（跟随画布 {{ studio.displayW }}×{{ studio.displayH }}）</div>
          <div class="preset-chips" style="margin:6px 0 8px">
            <button v-for="n in QUICK_SIZES" :key="n" class="chip" :class="{ active: studio.cellW === n && studio.cellH === n }" @click="setQuickSize(n)">{{ n }}×{{ n }}</button>
          </div>

          <div class="icon-preview-box svg-preview-box">
            <canvas ref="svgCanvas" class="icon-preview-canvas" :style="previewStyle"></canvas>
            <div v-if="!svgBitmap && !svgBusy" class="hint-text svg-preview-empty">粘贴或选择 SVG 后显示预览</div>
          </div>
          <div class="icon-detail-actions" style="margin-top:10px">
            <button class="btn primary" :disabled="!svgBitmap" @click="loadSvgToCanvas">载入画布继续修点</button>
            <span class="hint-text" v-if="svgBitmap">导出 {{ svgBytes }} B</span>
          </div>
        </div>
      </div>

      <div v-if="notice" class="toast scan-toast">{{ notice }}</div>
    </div>
  </div>
</template>
