<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue';
import { useStudio } from '../store';

const studio = useStudio();

type ScreenId = '0.96' | '1.3' | '0.91';
/** 常见模组典型物理参数（显示区/间距取自公开规格书，基板为常见 4 针 I2C 板近似值） */
const SPECS: Record<ScreenId, { board: [number, number]; active: [number, number]; pitch: number; driver: string; rows: number }> = {
  '0.96': { board: [27, 27], active: [21.74, 10.86], pitch: 0.17, driver: 'SSD1306 / SSD1315', rows: 64 },
  '1.3': { board: [35, 34], active: [29.42, 14.70], pitch: 0.23, driver: 'SH1106（部分 SSD1306）', rows: 64 },
  '0.91': { board: [38, 12], active: [22.38, 5.58], pitch: 0.175, driver: 'SSD1306', rows: 32 },
};
const screen = ref<ScreenId>('0.96');
const spec = computed(() => SPECS[screen.value]);
const dualColor = ref(false);
const canvas = ref<HTMLCanvasElement | null>(null);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw() {
  const cv = canvas.value;
  if (!cv) return;
  const { board, active, pitch, rows } = spec.value;
  const [bw, bh] = board;
  const [aw, ah] = active;
  // 物理等比：6 px/mm 上限，窄栏时自动降比例保证放得下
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

  // PCB 基板
  roundRect(ctx, 0.5, 0.5, cssW - 1, cssH - 1, 5);
  ctx.fillStyle = '#1e40af';
  ctx.fill();
  ctx.strokeStyle = '#16337e';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 定位孔
  ctx.fillStyle = '#0f2a66';
  for (const [hx, hy] of [[2.2, 2.2], [bw - 2.2, 2.2], [2.2, bh - 2.2], [bw - 2.2, bh - 2.2]]) {
    ctx.beginPath();
    ctx.arc(hx * S, hy * S, 1.05 * S, 0, Math.PI * 2);
    ctx.fill();
  }
  // 顶部 4 针（I2C：GND VCC SCL SDA）
  ctx.fillStyle = '#e7b549';
  const pinY = 1.7 * S;
  const startX = (bw / 2 - 1.5 * 2.54) * S;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(startX + i * 2.54 * S, pinY, 0.8 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // 玻璃屏（黑底）
  const gx = ((bw - aw) / 2) * S;
  const gy = ((bh - ah) / 2) * S;
  ctx.fillStyle = '#05070b';
  ctx.fillRect(gx, gy, aw * S, ah * S);
  ctx.strokeStyle = '#39404d';
  ctx.strokeRect(gx + 0.5, gy + 0.5, aw * S - 1, ah * S - 1);

  // 128×rows 像素：未点亮近黑，点亮带辉光；当前字模居中放置
  const pitchPx = (aw / 128) * S;
  const dotPx = pitch * 0.87 * S;
  const inset = (pitchPx - dotPx) / 2;
  const bmp = studio.previewBitmap;
  const ox = bmp ? Math.floor((128 - bmp.width) / 2) : 0;
  const oy = bmp ? Math.floor((rows - bmp.height) / 2) : 0;
  const litAt = (x: number, y: number): boolean => {
    if (!bmp) return false;
    const bx = x - ox, by = y - oy;
    if (bx < 0 || by < 0 || bx >= bmp.width || by >= bmp.height) return false;
    return !!bmp.pixels[by * bmp.width + bx];
  };
  ctx.fillStyle = '#0c1016';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < 128; x++) {
      if (!litAt(x, y)) ctx.fillRect(gx + x * pitchPx + inset, gy + y * pitchPx + inset, dotPx, dotPx);
    }
  }
  const dual = dualColor.value && rows === 64;
  const paint = (color: string, glow: string, test: (x: number, y: number) => boolean) => {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 3;
    ctx.fillStyle = color;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < 128; x++) {
        if (litAt(x, y) && test(x, y)) ctx.fillRect(gx + x * pitchPx + inset, gy + y * pitchPx + inset, dotPx, dotPx);
      }
    }
    ctx.restore();
  };
  if (dual) {
    // 黄蓝双色屏：上 16 行黄、下 48 行蓝
    paint('#ffd75e', '#f59e0b', (_x, y) => y < 16);
    paint('#8be0ff', '#38bdf8', (_x, y) => y >= 16);
  } else {
    paint('#8be0ff', '#38bdf8', () => true);
  }

  // 丝印
  ctx.fillStyle = 'rgba(255,255,255,.78)';
  ctx.font = '600 7px -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(`${screen.value}" 128×${rows}`, 3 * S, cssH - 2.4 * S);
}

const onResize = () => draw();
onMounted(() => { draw(); window.addEventListener('resize', onResize); });
onBeforeUnmount(() => window.removeEventListener('resize', onResize));
watch([() => studio.previewBitmap, screen, dualColor], draw);
</script>

<template>
  <section class="realdevice">
    <div class="realdevice-head">
      <span class="realdevice-title">实机预览</span>
      <div class="segmented sm">
        <button :class="{ active: screen === '0.96' }" @click="screen = '0.96'">0.96 寸</button>
        <button :class="{ active: screen === '1.3' }" @click="screen = '1.3'">1.3 寸</button>
        <button :class="{ active: screen === '0.91' }" @click="screen = '0.91'">0.91 寸</button>
      </div>
    </div>
    <div class="realdevice-head" style="margin-bottom:6px">
      <label class="toggle" :class="{ on: dualColor }" @click="spec.rows === 64 && (dualColor = !dualColor)" :title="spec.rows === 64 ? '上 16 行黄、下 48 行蓝' : '128×32 屏无双色分区'">
        <span class="track"></span><span class="lbl">黄蓝双色</span>
      </label>
      <span class="hint-text">128×{{ spec.rows }}</span>
    </div>
    <canvas ref="canvas" class="realdevice-canvas" aria-label="OLED 实机效果预览"></canvas>
    <div class="hint-text realdevice-info">
      显示区 {{ spec.active[0] }}×{{ spec.active[1] }} mm · 间距 {{ spec.pitch }} mm<br>
      {{ spec.driver }} · 基板约 {{ spec.board[0] }}×{{ spec.board[1] }} mm
    </div>
  </section>
</template>