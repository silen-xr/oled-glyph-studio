<script setup lang="ts">
import { ref, nextTick, watch } from 'vue';
import { SCAN_MODE_LABEL, SCAN_MODE_HINT, parseHexBytes, unpack, type ScanMode } from '@liushajishu/glyph-core';
import { useStudio } from '../store';

const studio = useStudio();
const modes: ScanMode[] = ['row', 'col', 'pageV', 'bandH'];
const toast = ref('');
let toastTimer: any = null;
function showToast(msg: string) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 1600);
}

function setSize(w: number, h: number) {
  studio.cellW = w; studio.cellH = h;
  studio.arrayName = `Font${w}x${h}`;
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(studio.codeText);
    showToast('已复制到剪贴板');
  } catch {
    showToast('复制失败，请手动选择复制');
  }
}
function downloadCode() {
  const ext = studio.format === 'python' ? 'py' : studio.format === 'asm' ? 'asm' : studio.format === 'json' ? 'json' : 'c';
  studio.download(`${studio.arrayName}.${ext}`, studio.codeText);
  showToast('已下载');
}

// 逆向校验
const reverseOpen = ref(false);
const reverseText = ref('');
const reverseCanvas = ref<HTMLCanvasElement | null>(null);
const reverseInfo = ref('');
function openReverse() {
  reverseOpen.value = true;
  nextTick(drawReverse);
}
function drawReverse() {
  const cv = reverseCanvas.value;
  if (!cv) return;
  const bytes = parseHexBytes(reverseText.value);
  const w = studio.cellW, h = studio.cellH;
  const bmp = unpack(bytes, w, h, studio.packOpts);
  const z = 14;
  cv.width = w * z; cv.height = h * z;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#17191e';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bmp.pixels[y * w + x]) ctx.fillRect(x * z, y * z, z, z);
  ctx.strokeStyle = 'rgba(37,99,235,0.14)';
  ctx.beginPath();
  for (let x = 0; x <= w; x++) { ctx.moveTo(x * z + .5, 0); ctx.lineTo(x * z + .5, h * z); }
  for (let y = 0; y <= h; y++) { ctx.moveTo(0, y * z + .5); ctx.lineTo(w * z, y * z + .5); }
  ctx.stroke();
  reverseInfo.value = `提取 ${bytes.length} 字节 · 按当前 ${w}×${h} / ${SCAN_MODE_LABEL[studio.mode]} 反解`;
}
watch(reverseText, () => nextTick(drawReverse));
</script>

<template>
  <aside class="panel panel-right">
    <div class="panel-head">
      <span>取模参数</span>
      <button class="btn sm ghost" @click="openReverse">逆向校验</button>
    </div>
    <div class="panel-body">
      <div class="param-grid panel-section">
        <div class="field">
          <span class="field-label">取模方式</span>
          <div class="segmented">
            <button v-for="m in modes" :key="m" :class="{active:studio.mode===m}" @click="studio.mode=m">{{ SCAN_MODE_LABEL[m] }}</button>
          </div>
          <span class="hint-text">{{ SCAN_MODE_HINT[studio.mode] }}</span>
        </div>

        <div class="field-row" style="gap:14px">
          <div class="field" style="flex:1">
            <span class="field-label">点阵格式</span>
            <div class="segmented">
              <button :class="{active:studio.polarity==='yin'}" @click="studio.polarity='yin'">阴码</button>
              <button :class="{active:studio.polarity==='yang'}" @click="studio.polarity='yang'">阳码</button>
            </div>
          </div>
          <div class="field" style="flex:1">
            <span class="field-label">取模走向</span>
            <div class="segmented">
              <button :class="{active:studio.bitOrder==='msb'}" @click="studio.bitOrder='msb'">顺向</button>
              <button :class="{active:studio.bitOrder==='lsb'}" @click="studio.bitOrder='lsb'">逆向</button>
            </div>
          </div>
        </div>

        <div class="field">
          <span class="field-label">点阵尺寸（宽 × 高）</span>
          <div class="field-row">
            <input class="num-input" type="number" min="1" max="64" v-model.number="studio.cellW" />
            <span style="color:var(--faint)">×</span>
            <input class="num-input" type="number" min="1" max="64" v-model.number="studio.cellH" />
            <button class="btn sm" @click="setSize(8,16)">8×16</button>
            <button class="btn sm" @click="setSize(16,16)">16×16</button>
            <button class="btn sm" @click="setSize(24,24)">24×24</button>
          </div>
          <label class="toggle" :class="{on:studio.halfWidthAscii}" @click="studio.halfWidthAscii=!studio.halfWidthAscii" style="margin-top:6px">
            <span class="track"></span><span class="lbl">ASCII 半宽（中英混排）</span>
          </label>
        </div>

        <div class="field">
          <span class="field-label">阈值 {{ studio.threshold.toFixed(2) }}（二值化：字体/图片通用）</span>
          <input type="range" min="0.15" max="0.85" step="0.05" v-model.number="studio.threshold" />
        </div>

        <div class="field" v-if="studio.imageMode">
          <span class="field-label">图片适配</span>
          <div class="field-row" style="gap:10px;align-items:center">
            <div class="segmented">
              <button :class="{active:studio.imageFit==='contain'}" @click="studio.imageFit='contain'">等比居中</button>
              <button :class="{active:studio.imageFit==='stretch'}" @click="studio.imageFit='stretch'">拉伸铺满</button>
            </div>
            <label class="toggle" :class="{on:studio.imageInvert}" @click="studio.imageInvert=!studio.imageInvert">
              <span class="track"></span><span class="lbl">反色</span>
            </label>
          </div>
          <span class="hint-text">源图 {{ studio.imageRaw?.width }}×{{ studio.imageRaw?.height }} · 暗于阈值记为亮点</span>
        </div>

        <div class="field-row" style="gap:10px">
          <div class="field"><span class="field-label">X 偏移</span><input class="num-input" type="number" v-model.number="studio.offsetX" /></div>
          <div class="field"><span class="field-label">Y 偏移</span><input class="num-input" type="number" v-model.number="studio.offsetY" /></div>
          <div class="field"><span class="field-label">缩放 {{ studio.scale.toFixed(2) }}</span><input type="range" min="0.5" max="1.5" step="0.05" v-model.number="studio.scale" style="width:80px" /></div>
        </div>
      </div>

      <div class="param-grid panel-section">
        <div class="field-row" style="gap:10px">
          <div class="field" style="flex:1">
            <span class="field-label">输出格式</span>
            <select class="select" v-model="studio.format" style="width:100%">
              <option value="c-stm32">C · STM32</option>
              <option value="c51">C · C51</option>
              <option value="asm">汇编 DB</option>
              <option value="python">Python</option>
              <option value="json">JSON</option>
            </select>
          </div>
          <div class="field">
            <span class="field-label">每行字节</span>
            <input class="num-input" type="number" min="1" max="32" v-model.number="studio.bytesPerLine" />
          </div>
        </div>
        <div class="field-row" style="gap:10px">
          <div class="field" style="flex:1"><span class="field-label">数组名</span><input class="text-input" style="width:100%" v-model="studio.arrayName" /></div>
          <label class="toggle" :class="{on:studio.withIndex}" @click="studio.withIndex=!studio.withIndex" style="margin-top:18px">
            <span class="track"></span><span class="lbl">索引表</span>
          </label>
        </div>
      </div>

      <div class="panel-section" style="display:flex;flex-direction:column;flex:1;min-height:220px">
        <div class="field-row" style="justify-content:space-between;margin-bottom:8px">
          <div class="segmented" style="width:180px">
            <button :class="{active:studio.codeScope==='current'}" @click="studio.codeScope='current'">当前字</button>
            <button :class="{active:studio.codeScope==='all'}" @click="studio.codeScope='all'">全部字库</button>
          </div>
          <span class="badge ok">✓ 与预览逐位一致</span>
        </div>
        <div v-if="studio.batching" class="progress" style="margin-bottom:8px"><i :style="{width:(studio.batchProgress*100)+'%'}"></i></div>
        <textarea class="code-output" readonly :value="studio.codeText" spellcheck="false"></textarea>
        <div class="code-actions">
          <button class="btn primary sm" @click="copyCode">复制</button>
          <button class="btn sm" @click="downloadCode">下载</button>
          <button class="btn sm" @click="studio.exportBin()">下载 .bin</button>
        </div>
      </div>
    </div>

    <!-- 逆向校验弹层 -->
    <div v-if="reverseOpen" class="modal-mask" @click.self="reverseOpen=false">
      <div class="modal">
        <h3>逆向校验 · 粘贴现有 C 数组反解点阵</h3>
        <p class="hint-text" style="margin:0 0 10px">把已有字库的十六进制数据粘进来，按当前尺寸与取模参数反解，快速判断旧字库用的是哪种取模方式。</p>
        <textarea v-model="reverseText" placeholder="{0x00,0x00,0x0F,0x08, ... } 或 DB 01H,00H..." spellcheck="false"></textarea>
        <div class="field-row" style="margin-top:12px;align-items:flex-start;gap:16px">
          <canvas ref="reverseCanvas" class="pixel-canvas"></canvas>
          <div class="hint-text">{{ reverseInfo }}</div>
        </div>
        <div class="code-actions" style="justify-content:flex-end">
          <button class="btn" @click="reverseOpen=false">关闭</button>
        </div>
      </div>
    </div>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </aside>
</template>