<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, computed, nextTick } from 'vue';
import { useStudio } from '../store';
import type { Bitmap } from '@liushajishu/glyph-core';

const studio = useStudio();

type ScreenId = '0.96' | '1.3' | '0.91';
/** 常见模组典型物理参数（显示区/间距取自公开规格书，基板为常见 4 针 I2C 板近似值） */
const SPECS: Record<ScreenId, { board: [number, number]; active: [number, number]; pitch: number; driver: string; rows: number }> = {
  '0.96': { board: [27, 27], active: [21.74, 10.86], pitch: 0.17, driver: 'SSD1306 / SSD1315', rows: 64 },
  '1.3': { board: [35, 34], active: [29.42, 14.70], pitch: 0.23, driver: 'SH1106（部分 SSD1306）', rows: 64 },
  '0.91': { board: [38, 12], active: [22.38, 5.58], pitch: 0.175, driver: 'SSD1306', rows: 32 },
};
const spec = computed(() => SPECS[studio.screenId]);
const canvas = ref<HTMLCanvasElement | null>(null);
const zoomOpen = ref(false);
const zoomCanvas = ref<HTMLCanvasElement | null>(null);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 当前应显示的 128×rows 显存内容：单字=居中字模；整屏=排版 buffer。 */
function screenBitmap(): { bmp: Bitmap | null; ox: number; oy: number } {
  const rows = spec.value.rows;
  if (studio.screenMode === 'layout' && !studio.imageMode) {
    return { bmp: studio.layoutResult.bmp, ox: 0, oy: 0 };
  }
  const bmp = studio.previewBitmap;
  if (!bmp) return { bmp: null, ox: 0, oy: 0 };
  return { bmp, ox: Math.floor((128 - bmp.width) / 2), oy: Math.floor((rows - bmp.height) / 2) };
}

function litFactory() {
  const { bmp, ox, oy } = screenBitmap();
  return (x: number, y: number): boolean => {
    if (!bmp) return false;
    const bx = x - ox, by = y - oy;
    if (bx < 0 || by < 0 || bx >= bmp.width || by >= bmp.height) return false;
    return !!bmp.pixels[by * bmp.width + bx];
  };
}

function draw() {
  const cv = canvas.value;
  if (!cv) return;
  const { board, active, pitch, rows } = spec.value;
  const [bw, bh] = board;
  const [aw, ah] = active;
  const avail = (cv.parentElement?.clientWidth ?? 252) - 4;
  const S = Math.max(3, Math.min(6, Math.floor(avail / bw)));
  const cssW = bw * S, cssH = bh * S;
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(cssW * dpr);
  cv.height = Math.round(cssH * dpr);
  cv.style.width = cssW + 'px';
  cv.style.height = cssH + 'px';
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  roundRect(ctx, 0.5, 0.5, cssW - 1, cssH - 1, 5);
  ctx.fillStyle = '#1e40af';
  ctx.fill();
  ctx.strokeStyle = '#16337e';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#0f2a66';
  for (const [hx, hy] of [[2.2, 2.2], [bw - 2.2, 2.2], [2.2, bh - 2.2], [bw - 2.2, bh - 2.2]]) {
    ctx.beginPath();
    ctx.arc(hx * S, hy * S, 1.05 * S, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e7b549';
  const pinY = 1.7 * S;
  const startX = (bw / 2 - 1.5 * 2.54) * S;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(startX + i * 2.54 * S, pinY, 0.8 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  const gx = ((bw - aw) / 2) * S;
  const gy = ((bh - ah) / 2) * S;
  ctx.fillStyle = '#05070b';
  ctx.fillRect(gx, gy, aw * S, ah * S);
  ctx.strokeStyle = '#39404d';
  ctx.strokeRect(gx + 0.5, gy + 0.5, aw * S - 1, ah * S - 1);

  const pitchPx = (aw / 128) * S;
  const dotPx = pitch * 0.87 * S;
  const inset = (pitchPx - dotPx) / 2;
  const lit = litFactory();
  ctx.fillStyle = '#0c1016';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < 128; x++) {
      if (!lit(x, y)) ctx.fillRect(gx + x * pitchPx + inset, gy + y * pitchPx + inset, dotPx, dotPx);
    }
  }
  const dual = studio.dualColor && rows === 64;
  const paint = (color: string, glow: string, test: (x: number, y: number) => boolean) => {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 3;
    ctx.fillStyle = color;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < 128; x++) {
        if (lit(x, y) && test(x, y)) ctx.fillRect(gx + x * pitchPx + inset, gy + y * pitchPx + inset, dotPx, dotPx);
      }
    }
    ctx.restore();
  };
  if (dual) {
    paint('#ffd75e', '#f59e0b', (_x, y) => y < 16);
    paint('#8be0ff', '#38bdf8', (_x, y) => y >= 16);
  } else {
    paint('#8be0ff', '#38bdf8', () => true);
  }

  // 辅助参考线：8px 页边界 / 黄蓝分界 / 溢出提示
  if (studio.screenMode === 'layout' && studio.layoutGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56,189,248,.35)';
    ctx.lineWidth = 1;
    for (let p = 1; p < rows / 8; p++) {
      const yy = gy + p * 8 * pitchPx;
      ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx + aw * S, yy); ctx.stroke();
    }
    if (dual) {
      ctx.strokeStyle = 'rgba(245,158,11,.75)';
      const yy = gy + 16 * pitchPx;
      ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx + aw * S, yy); ctx.stroke();
    }
    if (studio.layoutResult.overflow) {
      ctx.strokeStyle = 'rgba(239,68,68,.9)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(gx + 1.5, gy + 1.5, aw * S - 3, ah * S - 3);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(255,255,255,.78)';
  ctx.font = '600 7px -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(`${studio.screenId}" 128×${rows}`, 3 * S, cssH - 2.4 * S);
}

/** 放大弹窗：整屏 buffer 以 6px/像素 绘制，含参考线。 */
function drawZoom() {
  const cv = zoomCanvas.value;
  if (!cv) return;
  const rows = spec.value.rows;
  const S = 6;
  const cssW = 128 * S, cssH = rows * S;
  const dpr = window.devicePixelRatio || 1;
  cv.width = cssW * dpr; cv.height = cssH * dpr;
  cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, cssW, cssH);
  const lit = litFactory();
  const dual = studio.dualColor && rows === 64;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < 128; x++) {
      ctx.fillStyle = lit(x, y) ? (dual && y < 16 ? '#ffd75e' : '#8be0ff') : '#0c1016';
      ctx.fillRect(x * S, y * S, S - 1, S - 1);
    }
  }
  if (studio.layoutGuides) {
    ctx.strokeStyle = 'rgba(56,189,248,.3)';
    for (let p = 1; p < rows / 8; p++) {
      ctx.beginPath(); ctx.moveTo(0, p * 8 * S); ctx.lineTo(cssW, p * 8 * S); ctx.stroke();
    }
    if (dual) {
      ctx.strokeStyle = 'rgba(245,158,11,.7)';
      ctx.beginPath(); ctx.moveTo(0, 16 * S); ctx.lineTo(cssW, 16 * S); ctx.stroke();
    }
  }
}

/** 导出整屏 PNG（4× 像素，含双色着色，不含参考线）。 */
async function exportPNG() {
  const rows = spec.value.rows;
  const S = 4;
  const cv = document.createElement('canvas');
  cv.width = 128 * S; cv.height = rows * S;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, cv.width, cv.height);
  const lit = litFactory();
  const dual = studio.dualColor && rows === 64;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < 128; x++) {
      if (!lit(x, y)) continue;
      ctx.fillStyle = dual && y < 16 ? '#ffd75e' : '#8be0ff';
      ctx.fillRect(x * S, y * S, S, S);
    }
  }
  const blob: Blob | null = await new Promise((r) => cv.toBlob(r, 'image/png'));
  if (!blob) return;
  studio.download(`screen-128x${rows}.png`, new Uint8Array(await blob.arrayBuffer()));
}

const onResize = () => draw();
onMounted(() => { draw(); window.addEventListener('resize', onResize); });
onBeforeUnmount(() => window.removeEventListener('resize', onResize));
watch(
  () => [studio.previewBitmap, studio.layoutResult, studio.screenId, studio.dualColor, studio.screenMode, studio.layoutGuides],
  () => { draw(); if (zoomOpen.value) nextTick(drawZoom); },
  { deep: true },
);
watch(zoomOpen, (v) => { if (v) nextTick(drawZoom); });
</script>

<template>
  <section class="realdevice">
    <div class="realdevice-head">
      <span class="realdevice-title">实机预览</span>
      <div class="segmented sm">
        <button :class="{ active: studio.screenMode === 'single' }" @click="studio.screenMode = 'single'">单字</button>
        <button :class="{ active: studio.screenMode === 'layout' }" :disabled="studio.imageMode"
                :title="studio.imageMode ? '图片模式请用单字/整帧预览' : '多行文本整屏排版'"
                @click="studio.screenMode = 'layout'">整屏排版</button>
      </div>
    </div>
    <div class="realdevice-head" style="margin-bottom:6px">
      <div class="segmented sm">
        <button :class="{ active: studio.screenId === '0.96' }" @click="studio.screenId = '0.96'">0.96 寸</button>
        <button :class="{ active: studio.screenId === '1.3' }" @click="studio.screenId = '1.3'">1.3 寸</button>
        <button :class="{ active: studio.screenId === '0.91' }" @click="studio.screenId = '0.91'">0.91 寸</button>
      </div>
      <label class="toggle" :class="{ on: studio.dualColor }" @click="spec.rows === 64 && (studio.dualColor = !studio.dualColor)" :title="spec.rows === 64 ? '上 16 行黄、下 48 行蓝' : '128×32 屏无双色分区'">
        <span class="track"></span><span class="lbl">双色</span>
      </label>
    </div>

    <div v-if="studio.screenMode === 'layout' && !studio.imageMode" class="layout-controls">
      <textarea v-model="studio.layoutText" rows="3" spellcheck="false" aria-label="整屏排版文本" placeholder="多行文本，回车换行"></textarea>
      <div class="layout-row">
        <label class="toggle" :class="{ on: studio.layoutWrap }" @click="studio.layoutWrap = !studio.layoutWrap">
          <span class="track"></span><span class="lbl">自动换行</span>
        </label>
        <label class="toggle" :class="{ on: studio.layoutGuides }" @click="studio.layoutGuides = !studio.layoutGuides">
          <span class="track"></span><span class="lbl">参考线</span>
        </label>
        <div class="segmented sm">
          <button :class="{ active: studio.layoutAlign === 'left' }" @click="studio.layoutAlign = 'left'">左</button>
          <button :class="{ active: studio.layoutAlign === 'center' }" @click="studio.layoutAlign = 'center'">中</button>
          <button :class="{ active: studio.layoutAlign === 'right' }" @click="studio.layoutAlign = 'right'">右</button>
        </div>
      </div>
      <div class="layout-row">
        <span class="field-label">X</span><input class="num-input" type="number" min="-64" max="128" v-model.number="studio.layoutX" />
        <span class="field-label">Y</span><input class="num-input" type="number" min="-64" max="64" v-model.number="studio.layoutY" />
      </div>
      <div class="layout-row">
        <span class="field-label">字距</span><input class="num-input" type="number" min="0" max="16" v-model.number="studio.layoutGapX" />
        <span class="field-label">行距</span><input class="num-input" type="number" min="0" max="32" v-model.number="studio.layoutGapY" />
      </div>
      <div class="layout-row" v-if="studio.layoutResult.missing.length || studio.layoutResult.fontMissing.length || studio.layoutResult.overflow">
        <span v-if="studio.layoutResult.missing.length" class="badge warn" :title="studio.layoutResult.missing.join('')">
          {{ studio.layoutResult.missing.length }} 字不在字库
        </span>
        <button v-if="studio.layoutResult.missing.length" class="btn sm" @click="studio.addLayoutMissing">加入字库</button>
        <span v-if="studio.layoutResult.fontMissing.length" class="badge warn" :title="studio.layoutResult.fontMissing.join('')">
          {{ studio.layoutResult.fontMissing.length }} 字形缺失
        </span>
        <span v-if="studio.layoutResult.overflow" class="badge warn">溢出已裁剪</span>
      </div>
      <div class="layout-row">
        <button class="btn sm ghost" @click="studio.exportScreenCode">导出取模 C</button>
        <button class="btn sm ghost" @click="exportPNG">导出 PNG</button>
        <button class="btn sm ghost" @click="zoomOpen = true">放大查看</button>
      </div>
    </div>

    <canvas ref="canvas" class="realdevice-canvas" aria-label="OLED 实机效果预览"></canvas>
    <div class="hint-text realdevice-info">
      显示区 {{ spec.active[0] }}×{{ spec.active[1] }} mm · 间距 {{ spec.pitch }} mm · 128×{{ spec.rows }}<br>
      {{ spec.driver }} · 基板约 {{ spec.board[0] }}×{{ spec.board[1] }} mm
    </div>

    <div v-if="zoomOpen" class="modal-mask" @click.self="zoomOpen = false">
      <div class="modal zoom-modal">
        <div class="modal-head">
          <h3>整屏放大 · 128×{{ spec.rows }}</h3>
          <button class="btn sm ghost" @click="zoomOpen = false">关闭</button>
        </div>
        <div class="modal-body" style="overflow:auto">
          <canvas ref="zoomCanvas" class="zoom-canvas"></canvas>
        </div>
      </div>
    </div>
  </section>
</template>