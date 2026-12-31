<script setup lang="ts">
import { ref, nextTick, watch } from 'vue';
import { SCAN_MODE_LABEL, SCAN_MODE_HINT, parseHexBytes, unpack, generatePair, bytesPerGlyph, type ScanMode, type Polarity, type BitOrder, type Bitmap } from '@liushajishu/glyph-core';
import { useStudio } from '../store';
import { isDesktop, saveTextNative } from '../desktopBridge';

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
  const ext = studio.format === 'python' || studio.format === 'mpy' ? 'py' : studio.format === 'asm' ? 'asm' : studio.format === 'json' ? 'json' : 'c';
  studio.download(`${studio.arrayName}.${ext}`, studio.codeText);
  showToast('已下载');
}
const pairable = () => studio.format === 'c-stm32' || studio.format === 'arduino';
function downloadPair() {
  const glyphs = studio.codeScope === 'current' ? (studio.currentGlyph ? [studio.currentGlyph] : []) : studio.allGlyphs;
  const { h, c } = generatePair(glyphs, studio.exportOptions);
  const name = studio.arrayName;
  if (isDesktop()) { saveTextNative(`${name}.h`, h); saveTextNative(`${name}.c`, c); }
  else { studio.download(`${name}.h`, h); setTimeout(() => studio.download(`${name}.c`, c), 350); }
  showToast('已下载 .h + .c');
}

// 工程保存/恢复
const projInput = ref<HTMLInputElement | null>(null);
async function onProjectPick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    studio.importProject(await file.text());
    showToast('工程已载入');
  } catch (err) {
    alert('工程载入失败：' + (err as Error).message);
  }
  (e.target as HTMLInputElement).value = '';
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
  const w = studio.displayW, h = studio.displayH;
  const bmp = unpack(bytes, w, h, studio.packOpts);
  const z = Math.max(2, Math.min(14, Math.floor(220 / Math.max(w, h))));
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

// 一键枚举：4 扫描 × 阴/阳 × 顺/逆 = 16 组合缩略图
interface EnumCandidate { mode: ScanMode; polarity: Polarity; bitOrder: BitOrder; url: string; label: string }
const enumList = ref<EnumCandidate[]>([]);
function thumbURL(bmp: Bitmap): string {
  const z = Math.max(1, Math.floor(96 / Math.max(bmp.width, bmp.height)));
  const cv = document.createElement('canvas');
  cv.width = bmp.width * z; cv.height = bmp.height * z;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#17191e';
  for (let y = 0; y < bmp.height; y++)
    for (let x = 0; x < bmp.width; x++)
      if (bmp.pixels[y * bmp.width + x]) ctx.fillRect(x * z, y * z, z, z);
  return cv.toDataURL();
}
function enumerate() {
  const bytes = parseHexBytes(reverseText.value);
  const w = studio.displayW, h = studio.displayH;
  if (bytes.length < bytesPerGlyph(w, h, 'row')) { showToast('字节数不足当前尺寸'); return; }
  const list: EnumCandidate[] = [];
  for (const mode of modes) {
    for (const polarity of ['yin', 'yang'] as Polarity[]) {
      for (const bitOrder of ['msb', 'lsb'] as BitOrder[]) {
        const bmp = unpack(bytes, w, h, { mode, polarity, bitOrder });
        list.push({
          mode, polarity, bitOrder, url: thumbURL(bmp),
          label: `${SCAN_MODE_LABEL[mode]} · ${polarity === 'yin' ? '阴' : '阳'} · ${bitOrder === 'msb' ? '顺' : '逆'}`,
        });
      }
    }
  }
  enumList.value = list;
}
function applyEnum(c: EnumCandidate) {
  studio.mode = c.mode; studio.polarity = c.polarity; studio.bitOrder = c.bitOrder;
  nextTick(drawReverse);
  showToast(`已应用：${c.label}`);
}
function loadToCanvas() {
  const bytes = parseHexBytes(reverseText.value);
  const bmp = unpack(bytes, studio.displayW, studio.displayH, studio.packOpts);
  if (studio.loadBitmapAsEdit(bmp)) {
    reverseOpen.value = false;
    studio.mobileTab = 'preview';
    showToast('已载入画布，可继续修点');
  } else {
    showToast('反解尺寸与当前字不符');
  }
}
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
          <div class="field-row" style="flex-wrap:wrap">
            <input class="num-input" type="number" min="1" max="256" v-model.number="studio.cellW" />
            <span style="color:var(--faint)">×</span>
            <input class="num-input" type="number" min="1" max="256" v-model.number="studio.cellH" />
            <button class="btn sm" @click="setSize(8,16)">8×16</button>
            <button class="btn sm" @click="setSize(16,16)">16×16</button>
            <button class="btn sm" @click="setSize(24,24)">24×24</button>
            <button class="btn sm" @click="setSize(128,64)">128×64</button>
            <button class="btn sm" @click="setSize(128,32)">128×32</button>
          </div>
          <span class="hint-text">支持 1–256；全屏图/启动 Logo 可用 128×64、128×32。</span>
          <label class="toggle" :class="{on:studio.halfWidthAscii}" @click="studio.halfWidthAscii=!studio.halfWidthAscii" style="margin-top:6px">
            <span class="track"></span><span class="lbl">ASCII 半宽（中英混排）</span>
          </label>
        </div>

        <div class="field">
          <span class="field-label">阈值 {{ studio.threshold.toFixed(2) }}（二值化：字体/图片通用）</span>
          <input type="range" min="0.15" max="0.85" step="0.05" v-model.number="studio.threshold" />
        </div>

        <div class="field" v-if="studio.imageMode">
          <span class="field-label">二值化算法</span>
          <div class="segmented">
            <button :class="{active:studio.imageDither==='threshold'}" @click="studio.imageDither='threshold'">阈值</button>
            <button :class="{active:studio.imageDither==='floyd'}" @click="studio.imageDither='floyd'">FS 抖动</button>
            <button :class="{active:studio.imageDither==='atkinson'}" @click="studio.imageDither='atkinson'">Atkinson</button>
            <button :class="{active:studio.imageDither==='bayer'}" @click="studio.imageDither='bayer'">Bayer</button>
          </div>
          <span class="field-label" style="margin-top:6px">图片适配</span>
          <div class="field-row" style="gap:10px;align-items:center;flex-wrap:wrap">
            <div class="segmented">
              <button :class="{active:studio.imageFit==='contain'}" @click="studio.imageFit='contain'">等比居中</button>
              <button :class="{active:studio.imageFit==='cover'}" @click="studio.imageFit='cover'">等比裁切</button>
              <button :class="{active:studio.imageFit==='stretch'}" @click="studio.imageFit='stretch'">拉伸铺满</button>
            </div>
            <label class="toggle" :class="{on:studio.imageInvert}" @click="studio.imageInvert=!studio.imageInvert">
              <span class="track"></span><span class="lbl">反相</span>
            </label>
            <label class="toggle" :class="{on:studio.imageAutoCrop}" @click="studio.imageAutoCrop=!studio.imageAutoCrop">
              <span class="track"></span><span class="lbl">裁白边</span>
            </label>
          </div>
          <div class="field-row" style="gap:10px;margin-top:6px">
            <div class="field" style="flex:1"><span class="field-label">亮度 {{ studio.imageBrightness }}</span><input type="range" min="-100" max="100" step="5" v-model.number="studio.imageBrightness" /></div>
            <div class="field" style="flex:1"><span class="field-label">对比度 {{ studio.imageContrast }}</span><input type="range" min="-100" max="100" step="5" v-model.number="studio.imageContrast" /></div>
          </div>
          <span class="hint-text">源图 {{ studio.imageRaw?.width }}×{{ studio.imageRaw?.height }}{{ studio.imageFrames.length > 1 ? ` · ${studio.imageFrames.length} 帧序列` : '' }} · 暗于阈值记为亮点</span>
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
              <option value="arduino">Arduino PROGMEM</option>
              <option value="u8g2">U8g2 · XBM</option>
              <option value="mpy">MicroPython framebuf</option>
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
        <div class="field-row" style="gap:10px;flex-wrap:wrap">
          <div class="field">
            <span class="field-label">十六进制</span>
            <div class="segmented sm">
              <button :class="{active:studio.hexCase==='upper'}" @click="studio.hexCase='upper'">0xAB</button>
              <button :class="{active:studio.hexCase==='lower'}" @click="studio.hexCase='lower'">0xab</button>
            </div>
          </div>
          <div class="field">
            <span class="field-label">旋转</span>
            <select class="select" v-model.number="studio.rotation" style="width:76px">
              <option :value="0">0°</option>
              <option :value="90">90°</option>
              <option :value="180">180°</option>
              <option :value="270">270°</option>
            </select>
          </div>
          <label class="toggle" :class="{on:studio.mirror}" @click="studio.mirror=!studio.mirror" style="margin-top:18px">
            <span class="track"></span><span class="lbl">镜像</span>
          </label>
          <div class="field">
            <span class="field-label">字符排序</span>
            <select class="select" v-model="studio.sortOrder" style="width:110px">
              <option value="input">输入顺序</option>
              <option value="unicode">Unicode</option>
            </select>
          </div>
        </div>
        <label v-if="studio.format==='c-stm32' || studio.format==='arduino'" class="toggle" :class="{on:studio.withExample}" @click="studio.withExample=!studio.withExample">
          <span class="track"></span><span class="lbl">附带查找/显示示例注释</span>
        </label>
      </div>

      <div class="param-grid panel-section">
        <div class="field-label">工程</div>
        <div class="field-row" style="gap:8px;flex-wrap:wrap">
          <button class="btn sm" @click="studio.exportProject(); showToast('工程 JSON 已下载')">导出工程</button>
          <button class="btn sm" @click="projInput?.click()">导入工程</button>
          <input ref="projInput" type="file" accept=".json,application/json" hidden @change="onProjectPick" />
          <label class="toggle" :class="{on:studio.autoDraft}" @click="studio.autoDraft=!studio.autoDraft">
            <span class="track"></span><span class="lbl">自动保存草稿</span>
          </label>
        </div>
        <span class="hint-text">工程含字符集、字体、尺寸、取模/图片参数与全部手动修点；草稿存于本机浏览器，下次打开自动恢复。</span>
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
        <div class="hint-text" style="margin-top:6px">
          Flash 估算：单字 {{ studio.singleBytes }} B ｜ 全字库 {{ studio.fontTotalBytes }} B（{{ (studio.fontTotalBytes / 1024).toFixed(2) }} KB）＋索引约 {{ studio.indexBytes }} B ≈ {{ studio.flashKB.toFixed(2) }} KB
        </div>
        <div class="code-actions">
          <button class="btn primary sm" @click="copyCode">复制</button>
          <button class="btn sm" @click="downloadCode">下载</button>
          <button class="btn sm" :disabled="!pairable()" @click="downloadPair">下载 .h/.c</button>
          <button class="btn sm" @click="studio.exportBin()">下载 .bin</button>
        </div>
      </div>
    </div>

    <!-- 逆向校验弹层 -->
    <div v-if="reverseOpen" class="modal-mask" @click.self="reverseOpen=false">
      <div class="modal wide">
        <h3>逆向校验 · 粘贴现有 C 数组反解点阵</h3>
        <p class="hint-text" style="margin:0 0 10px">把已有字库的十六进制数据粘进来，按当前尺寸与取模参数反解；不确定旧字库参数时用「一键枚举匹配」平铺 16 种组合对比。</p>
        <textarea v-model="reverseText" placeholder="{0x00,0x00,0x0F,0x08, ... } 或 DB 01H,00H..." spellcheck="false"></textarea>
        <div class="field-row" style="margin-top:12px;align-items:flex-start;gap:16px;flex-wrap:wrap">
          <canvas ref="reverseCanvas" class="pixel-canvas"></canvas>
          <div class="hint-text">{{ reverseInfo }}</div>
        </div>
        <div class="code-actions" style="margin-top:12px">
          <button class="btn sm primary" @click="enumerate">一键枚举匹配</button>
          <button class="btn sm" @click="loadToCanvas">载入画布编辑</button>
        </div>
        <div v-if="enumList.length" class="enum-grid">
          <button
            v-for="c in enumList" :key="c.label"
            class="enum-cell"
            :class="{active: c.mode===studio.mode && c.polarity===studio.polarity && c.bitOrder===studio.bitOrder}"
            @click="applyEnum(c)"
          >
            <img :src="c.url" :alt="c.label" />
            <div class="enum-label">{{ c.label }}</div>
          </button>
        </div>
        <div class="code-actions" style="justify-content:flex-end">
          <button class="btn" @click="reverseOpen=false">关闭</button>
        </div>
      </div>
    </div>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </aside>
</template>