<script setup lang="ts">
import { ref, watch, onMounted, nextTick } from 'vue';
import { outlinePlacement, flattenPath } from '@liushajishu/glyph-core';
import { useStudio } from '../store';
import { getFont } from '../fontService';

const studio = useStudio();
const canvas = ref<HTMLCanvasElement | null>(null);
const stage = ref<HTMLDivElement | null>(null);
const toast = ref('');
let toastTimer: any = null;
function showToast(msg: string) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 1600);
}

function draw() {
  const cv = canvas.value;
  const bmp = studio.previewBitmap;
  if (!cv || !bmp) return;
  const z = studio.zoom;
  const w = bmp.width, h = bmp.height;
  cv.width = w * z;
  cv.height = h * z;
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  // 背景
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  // 墨迹像素（预览来自字节反解，所见即所烧录）
  ctx.fillStyle = '#17191e';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (bmp.pixels[y * w + x]) ctx.fillRect(x * z, y * z, z, z);
    }
  }
  // 网格
  if (studio.showGrid && z >= 6) {
    ctx.strokeStyle = 'rgba(37,99,235,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x++) { ctx.moveTo(x * z + 0.5, 0); ctx.lineTo(x * z + 0.5, h * z); }
    for (let y = 0; y <= h; y++) { ctx.moveTo(0, y * z + 0.5); ctx.lineTo(w * z, y * z + 0.5); }
    ctx.stroke();
  }
  // 轮廓叠加（仅轮廓字体）
  if (studio.showOutline) {
    const entry = getFont(studio.fontId);
    const char = studio.currentChar;
    if (entry.kind === 'outline' && entry.source && char && char !== ' ') {
      const font = entry.source;
      const { fontSize, baselineY } = outlinePlacement(font, studio.cellH, {
        offsetX: studio.offsetX, offsetY: studio.offsetY, scale: studio.scale,
      });
      const glyph = font.font.charToGlyph(char);
      const path = glyph.getPath(studio.offsetX, baselineY, fontSize);
      const contours = flattenPath(path.commands as any);
      ctx.strokeStyle = 'rgba(37,99,235,0.75)';
      ctx.lineWidth = 1.2;
      for (const c of contours) {
        ctx.beginPath();
        c.forEach(([x, y], i) => { const px = x * z, py = y * z; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
        ctx.closePath();
        ctx.stroke();
      }
    }
  }
}

function cellFromEvent(e: PointerEvent): { x: number; y: number } | null {
  const cv = canvas.value;
  if (!cv) return null;
  const rect = cv.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * cv.width / studio.zoom);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * cv.height / studio.zoom);
  return { x, y };
}

// 拖拽连续绘制/擦除：首像素状态决定本笔是画还是擦
let painting = false;
let paintVal: 0 | 1 = 0;
let last: { x: number; y: number } | null = null;
function onDown(e: PointerEvent) {
  const c = cellFromEvent(e);
  const bmp = studio.previewBitmap;
  if (!c || !bmp) return;
  e.preventDefault();
  canvas.value?.setPointerCapture(e.pointerId);
  paintVal = bmp.pixels[c.y * bmp.width + c.x] ? 0 : 1;
  painting = true;
  last = c;
  studio.beginStroke();
  studio.paintPixel(c.x, c.y, paintVal);
}
function onMove(e: PointerEvent) {
  if (!painting) return;
  const c = cellFromEvent(e);
  if (!c || !last) return;
  // 线性插值补点，快速拖动不留缝
  const steps = Math.max(Math.abs(c.x - last.x), Math.abs(c.y - last.y));
  for (let i = 1; i <= steps; i++) {
    const x = Math.round(last.x + ((c.x - last.x) * i) / steps);
    const y = Math.round(last.y + ((c.y - last.y) * i) / steps);
    studio.paintPixel(x, y, paintVal);
  }
  if (steps === 0) studio.paintPixel(c.x, c.y, paintVal);
  last = c;
}
function onUp() {
  if (!painting) return;
  painting = false;
  last = null;
  studio.endStroke();
}

function fitZoom() {
  const el = stage.value;
  const bmp = studio.previewBitmap;
  if (!el || !bmp) return;
  const z = Math.floor(Math.min((el.clientWidth - 48) / bmp.width, (el.clientHeight - 48) / bmp.height));
  studio.zoom = Math.min(34, Math.max(2, z));
}
function doPaste() {
  if (!studio.pasteGlyph()) showToast('剪贴板为空或尺寸与当前字不符');
  else showToast('已粘贴字形');
}

function prev() { if (studio.activeIndex > 0) studio.activeIndex--; }
function next() { if (studio.activeIndex < studio.chars.length - 1) studio.activeIndex++; }

onMounted(() => nextTick(draw));
watch(
  () => [studio.previewBitmap, studio.zoom, studio.showGrid, studio.showOutline, studio.fontId, studio.offsetX, studio.offsetY, studio.scale, studio.currentChar],
  () => nextTick(draw),
  { deep: true },
);
</script>

<template>
  <section class="panel preview-panel">
    <div class="preview-toolbar">
      <div class="preview-nav">
        <button class="nav-btn" @click="prev" :disabled="studio.activeIndex<=0">‹</button>
        <span class="preview-char">{{ studio.currentChar === ' ' ? '␣' : studio.currentChar }}</span>
        <button class="nav-btn" @click="next" :disabled="studio.activeIndex>=studio.chars.length-1">›</button>
      </div>
      <span class="preview-meta badge-meta" v-if="studio.currentGlyph">
        {{ studio.imageMode ? '图片' : 'U+' + studio.currentGlyph.unicode.toString(16).toUpperCase().padStart(4,'0') }}
        · {{ studio.currentGlyph.bitmap.width }}×{{ studio.currentGlyph.bitmap.height }}
        · {{ studio.currentBytesPerGlyph }}B
      </span>
      <span v-if="studio.currentGlyph?.missing" class="badge warn">缺字</span>
      <span v-else-if="studio.currentGlyph?.fallback" class="badge fallback">回退字形</span>
      <div class="topbar-spacer"></div>
      <label class="toggle" :class="{on:studio.showGrid}" @click="studio.showGrid=!studio.showGrid">
        <span class="track"></span><span class="lbl">网格</span>
      </label>
      <label class="toggle" :class="{on:studio.showOutline}" @click="studio.showOutline=!studio.showOutline">
        <span class="track"></span><span class="lbl">轮廓</span>
      </label>
      <div class="field-row">
        <span class="field-label">缩放</span>
        <input type="range" min="2" max="34" v-model.number="studio.zoom" />
      </div>
      <button class="btn sm ghost" @click="fitZoom">适应窗口</button>
      <button class="btn sm ghost" @click="studio.clearEdit">清除修点</button>
    </div>
    <div class="preview-toolbar sub">
      <button class="btn sm ghost" :disabled="!studio.canUndo" @click="studio.undo()" title="Ctrl/Cmd+Z">撤销</button>
      <button class="btn sm ghost" :disabled="!studio.canRedo" @click="studio.redo()" title="Ctrl/Cmd+Shift+Z / Ctrl+Y">重做</button>
      <span class="tool-divider"></span>
      <button class="btn sm ghost" @click="studio.shiftPixels(0,-1)" title="上移 1px">↑</button>
      <button class="btn sm ghost" @click="studio.shiftPixels(0,1)" title="下移 1px">↓</button>
      <button class="btn sm ghost" @click="studio.shiftPixels(-1,0)" title="左移 1px">←</button>
      <button class="btn sm ghost" @click="studio.shiftPixels(1,0)" title="右移 1px">→</button>
      <span class="tool-divider"></span>
      <button class="btn sm ghost" @click="studio.flipPixels('h')">水平翻转</button>
      <button class="btn sm ghost" @click="studio.flipPixels('v')">垂直翻转</button>
      <span class="tool-divider"></span>
      <button class="btn sm ghost" @click="studio.copyGlyph(); showToast('已复制当前字形')">复制</button>
      <button class="btn sm ghost" :disabled="!studio.glyphClipboard" @click="doPaste">粘贴</button>
    </div>
    <div class="preview-stage" ref="stage">
      <canvas
        ref="canvas" class="pixel-canvas"
        @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
      ></canvas>
    </div>
    <div class="hint-text" style="padding:8px 16px;border-top:1px solid var(--line);width:100%">
      预览由导出字节反解绘制 —— 所见即所烧录。按住拖拽连续画/擦（首像素决定），Ctrl/Cmd+Z 撤销、Ctrl/Cmd+Shift+Z 重做。
    </div>
    <div v-if="toast" class="toast">{{ toast }}</div>
  </section>
</template>