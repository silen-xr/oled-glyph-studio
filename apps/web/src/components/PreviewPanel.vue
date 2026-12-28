<script setup lang="ts">
import { ref, watch, onMounted, nextTick } from 'vue';
import { outlinePlacement, flattenPath } from '@liushajishu/glyph-core';
import { useStudio } from '../store';
import { getFont } from '../fontService';

const studio = useStudio();
const canvas = ref<HTMLCanvasElement | null>(null);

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

function onClick(e: MouseEvent) {
  const cv = canvas.value;
  if (!cv) return;
  const rect = cv.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * cv.width / studio.zoom);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * cv.height / studio.zoom);
  studio.togglePixel(x, y);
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
      <span class="preview-meta" v-if="studio.currentGlyph">
        {{ studio.imageMode ? '图片' : 'U+' + studio.currentGlyph.unicode.toString(16).toUpperCase().padStart(4,'0') }}
        · {{ studio.currentGlyph.bitmap.width }}×{{ studio.currentGlyph.bitmap.height }}
        · {{ studio.currentBytesPerGlyph }}B
      </span>
      <span v-if="studio.currentGlyph?.missing" class="badge warn">缺字</span>
      <div class="topbar-spacer"></div>
      <label class="toggle" :class="{on:studio.showGrid}" @click="studio.showGrid=!studio.showGrid">
        <span class="track"></span><span class="lbl">网格</span>
      </label>
      <label class="toggle" :class="{on:studio.showOutline}" @click="studio.showOutline=!studio.showOutline">
        <span class="track"></span><span class="lbl">轮廓</span>
      </label>
      <div class="field-row">
        <span class="field-label">缩放</span>
        <input type="range" min="6" max="34" v-model.number="studio.zoom" />
      </div>
      <button class="btn sm ghost" @click="studio.clearEdit">清除修点</button>
    </div>
    <div class="preview-stage">
      <canvas ref="canvas" class="pixel-canvas" @click="onClick"></canvas>
    </div>
    <div class="hint-text" style="padding:8px 16px;border-top:1px solid var(--line);width:100%">
      预览由导出字节反解绘制 —— 所见即所烧录。点击像素可手动修点，改完立即重新打包。
    </div>
  </section>
</template>