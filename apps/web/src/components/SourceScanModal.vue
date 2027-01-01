<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import {
  scanSourceText, diffCharset,
  type SourceFile, type ScanLang, type ExtractMode, type CharFilter, type ScanResult, type CharsetDiff,
} from '@liushajishu/glyph-core';
import { useStudio } from '../store';

const emit = defineEmits<{ (e: 'close'): void }>();
const studio = useStudio();

const ACCEPT = '.c,.h,.cpp,.hpp,.cc,.cxx,.hh,.ino,.py,.js,.ts,.tsx,.jsx,.txt';
const LANG_LABEL: Record<string, string> = { c: 'C/C++', js: 'JS/TS', python: 'Python', plain: '纯文本' };

const files = ref<SourceFile[]>([]);
const pasteText = ref('');
const lang = ref<ScanLang>('auto');
const mode = ref<ExtractMode>('strings');
const filter = ref<CharFilter>('cjkascii');
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const reading = ref(false);

const notice = ref('');
let noticeTimer: any = null;
function showNotice(msg: string) {
  notice.value = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = ''), 2400);
}

async function readFiles(list: File[]) {
  if (!list.length) return;
  reading.value = true;
  let garbled = 0;
  for (const f of list) {
    if (f.size > 4 * 1024 * 1024) { showNotice(`${f.name} 超过 4MB，已跳过`); continue; }
    try {
      const text = await f.text();
      if (text.includes('\uFFFD')) garbled++;
      files.value.push({ name: f.name, text });
    } catch {
      showNotice(`${f.name} 读取失败，已跳过`);
    }
  }
  reading.value = false;
  if (garbled) showNotice(`有 ${garbled} 个文件包含乱码字符，可能不是 UTF-8 编码，提取结果可能不完整`);
}
function onPick(e: Event) {
  const input = e.target as HTMLInputElement;
  readFiles(Array.from(input.files ?? []));
  input.value = '';
}
function onDrop(e: DragEvent) {
  dragging.value = false;
  readFiles(Array.from(e.dataTransfer?.files ?? []));
}
function removeFile(i: number) { files.value.splice(i, 1); }
function clearAll() { files.value = []; pasteText.value = ''; }

const inputs = computed<SourceFile[]>(() => {
  const list = [...files.value];
  if (pasteText.value.trim()) list.push({ name: '粘贴文本', text: pasteText.value });
  return list;
});

const result = computed<ScanResult | null>(() => {
  if (!inputs.value.length) return null;
  try { return scanSourceText(inputs.value, { lang: lang.value, mode: mode.value, filter: filter.value }); }
  catch { return null; }
});

const diff = computed<CharsetDiff | null>(() => (result.value ? diffCharset(studio.chars, result.value.chars) : null));

const addSel = ref<Set<string>>(new Set());
const deadSel = ref<Set<string>>(new Set());
watch(diff, (d) => {
  addSel.value = new Set(d?.added ?? []);
  deadSel.value = new Set(d?.dead ?? []);
}, { immediate: true });

function toggleAdd(c: string) {
  const s = new Set(addSel.value);
  if (s.has(c)) s.delete(c); else s.add(c);
  addSel.value = s;
}
function toggleDead(c: string) {
  const s = new Set(deadSel.value);
  if (s.has(c)) s.delete(c); else s.add(c);
  deadSel.value = s;
}
function selectAllAdded(on: boolean) { addSel.value = on ? new Set(diff.value?.added ?? []) : new Set(); }
function selectAllDead(on: boolean) { deadSel.value = on ? new Set(diff.value?.dead ?? []) : new Set(); }

const sumBytes = (list: string[]) => list.reduce((s, c) => s + studio.charByteEstimate(c), 0);
const addBytes = computed(() => sumBytes(Array.from(addSel.value)));
const deadBytes = computed(() => sumBytes(Array.from(deadSel.value)));
const deadWithEdits = computed(() => (diff.value?.dead ?? []).filter((c) => studio.hasEditFor(c)));
const selDeadWithEdits = computed(() => Array.from(deadSel.value).filter((c) => studio.hasEditFor(c)));

interface Pending { title: string; lines: string[]; danger: boolean; confirmLabel: string; run: () => void }
const pending = ref<Pending | null>(null);

function askMerge() {
  const sel = Array.from(addSel.value);
  if (!sel.length) { showNotice('没有勾选可合并的新增字符'); return; }
  const n = studio.mergeCharset(sel);
  showNotice(n ? `已合并 ${n} 个新字符（已有手动修点不受影响）` : '这些字符已在字库中');
}
function askCleanupDead() {
  const sel = Array.from(deadSel.value);
  if (!sel.length) { showNotice('没有勾选要清理的死字'); return; }
  const edited = selDeadWithEdits.value;
  const lines = [`将删除 ${sel.length} 个字（预计 -${deadBytes.value} B）。`];
  if (edited.length) {
    lines.push(`⚠ 其中 ${edited.length} 个字符包含手动修点：${edited.slice(0, 16).join(' ')}${edited.length > 16 ? '…' : ''}，清理后其修点记录会一并移除。`);
  }
  lines.push('清理后可用“撤销上次字符集变更”恢复；也建议先导出工程备份。');
  pending.value = {
    title: '确认清理未使用死字？', lines, danger: edited.length > 0, confirmLabel: '确认清理',
    run: () => {
      const n = studio.removeCharsetChars(sel);
      showNotice(`已清理 ${n} 个死字（“撤销上次字符集变更”可恢复）`);
    },
  };
}
function askReplace() {
  const r = result.value;
  if (!r || !r.chars.length) { showNotice('本次扫描没有提取到字符'); return; }
  const keep = new Set(r.chars);
  const removed = studio.chars.filter((c) => !keep.has(c));
  const edited = removed.filter((c) => studio.hasEditFor(c));
  const lines = [`将把当前字库（${studio.chars.length} 字）替换为本次扫描结果（${r.chars.length} 字）。`];
  if (removed.length) lines.push(`其中 ${removed.length} 个原字符会被移除${edited.length ? `（${edited.length} 个含手动修点）` : ''}。`);
  lines.push('可撤销；建议先导出工程备份。');
  pending.value = {
    title: '确认仅保留本次扫描结果？', lines, danger: edited.length > 0, confirmLabel: '确认替换',
    run: () => {
      const n = studio.replaceCharsetWith(r.chars);
      showNotice(`字库已替换为扫描结果（${n} 字）`);
    },
  };
}
function confirmPending() {
  const p = pending.value;
  if (!p) return;
  pending.value = null;
  p.run();
}
function undoCharset() {
  if (studio.undoCharsetChange()) showNotice('已撤销上一次字符集变更（含修点）');
  else showNotice('没有可撤销的字符集变更');
}
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="modal wide scan-modal">
      <div class="modal-head">
        <h3>源码扫描提字</h3>
        <button class="btn sm ghost" @click="emit('close')">关闭</button>
      </div>

      <div class="scan-grid">
        <div class="panel-section">
          <div class="field-label">① 源码输入（多文件 / 拖拽 / 直接粘贴，全部在浏览器本地解析）</div>
          <div
            class="scan-drop"
            :class="{ over: dragging }"
            @dragover.prevent="dragging = true"
            @dragleave.prevent="dragging = false"
            @drop.prevent="onDrop"
            @click="fileInput?.click()"
          >
            <span>{{ reading ? '读取中…' : '点击选择或拖拽源码文件到此处（.c .h .cpp .hpp .ino .py .js .ts .txt）' }}</span>
            <input ref="fileInput" type="file" :accept="ACCEPT" multiple hidden @change="onPick" />
          </div>
          <div v-if="files.length" class="scan-files">
            <span v-for="(f, i) in files" :key="i" class="badge badge-meta">
              {{ f.name }} · {{ f.text.length }} 字符
              <button class="scan-x" title="移除" @click.stop="removeFile(i)">×</button>
            </span>
          </div>
          <textarea
            class="scan-paste"
            v-model="pasteText"
            spellcheck="false"
            placeholder="或直接粘贴源码 / 文案文本…（例如：const char* msg = &quot;温度 25℃&quot;;）"
          ></textarea>
        </div>

        <div class="panel-section">
          <div class="field-label">② 解析选项</div>
          <div class="scan-opts">
            <label class="field-row">
              <span class="scan-opt-name">语言</span>
              <select class="select" v-model="lang">
                <option value="auto">自动识别</option>
                <option value="c">C / C++ / Arduino</option>
                <option value="js">JS / TS</option>
                <option value="python">Python</option>
                <option value="plain">纯文本（不剥离注释）</option>
              </select>
            </label>
            <label class="field-row">
              <span class="scan-opt-name">提取模式</span>
              <select class="select" v-model="mode">
                <option value="strings">仅提取字符串字面量（推荐）</option>
                <option value="all">提取全部可见文本</option>
              </select>
            </label>
            <label class="field-row">
              <span class="scan-opt-name">字符过滤</span>
              <select class="select" v-model="filter">
                <option value="cjk">仅中文及全角符号</option>
                <option value="cjkascii">中文 + ASCII 可打印（默认）</option>
                <option value="all">全部非空白字符</option>
              </select>
            </label>
          </div>
          <div class="hint-text">
            会先剥离注释（C/JS 的 <code>//</code> 与 <code>/* */</code>、Python 的 <code>#</code>），并跳过字符串内部的注释符号与转义引号；换行/制表/空格等空白字符不提取，自动去重。
          </div>
        </div>

        <div class="panel-section">
          <div class="field-row" style="justify-content:space-between;align-items:center">
            <span class="field-label">③ 对比分析与差异预览</span>
            <span v-if="result" class="hint-text">
              {{ result.perFile.length }} 个输入 · {{ result.stringLiterals }} 个字面量 · 共提取 {{ result.chars.length }} 字
            </span>
          </div>

          <div v-if="!result" class="hint-text" style="padding:14px 0">选择文件或粘贴源码后，这里会实时显示与当前字库的差异。</div>

          <template v-else-if="diff">
            <div v-if="result.perFile.length > 1" class="scan-perfile">
              <span v-for="(p, i) in result.perFile" :key="i" class="badge badge-meta">
                {{ p.name }} · {{ LANG_LABEL[p.lang] ?? p.lang }} · {{ p.chars }} 字
              </span>
            </div>

            <div class="scan-cols">
              <!-- 新增 -->
              <div class="scan-col">
                <div class="scan-col-head">
                  <span class="badge ok">新增 {{ diff.added.length }}</span>
                  <span class="scan-col-tools">
                    <button class="btn sm ghost" @click="selectAllAdded(true)">全选</button>
                    <button class="btn sm ghost" @click="selectAllAdded(false)">清空</button>
                  </span>
                </div>
                <div class="scan-chars">
                  <button
                    v-for="c in diff.added" :key="c" class="char-cell scan-cell"
                    :class="{ picked: addSel.has(c) }"
                    :title="`U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`"
                    @click="toggleAdd(c)"
                  >{{ c }}</button>
                  <span v-if="!diff.added.length" class="hint-text">无新增字符</span>
                </div>
              </div>
              <!-- 已存在 -->
              <div class="scan-col">
                <div class="scan-col-head">
                  <span class="badge badge-meta">已存在 {{ diff.existing.length }}</span>
                </div>
                <div class="scan-chars">
                  <span v-for="c in diff.existing" :key="c" class="char-cell scan-cell readonly" :title="`U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`">{{ c }}</span>
                  <span v-if="!diff.existing.length" class="hint-text">无</span>
                </div>
              </div>
              <!-- 死字 -->
              <div class="scan-col">
                <div class="scan-col-head">
                  <span class="badge warn">未使用 {{ diff.dead.length }}</span>
                  <span class="scan-col-tools">
                    <button class="btn sm ghost" @click="selectAllDead(true)">全选</button>
                    <button class="btn sm ghost" @click="selectAllDead(false)">清空</button>
                  </span>
                </div>
                <div class="scan-chars">
                  <button
                    v-for="c in diff.dead" :key="c" class="char-cell scan-cell"
                    :class="{ picked: deadSel.has(c), edited: studio.hasEditFor(c) }"
                    :title="studio.hasEditFor(c) ? '该字符含手动修点，清理需谨慎' : `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`"
                    @click="toggleDead(c)"
                  >{{ c }}<i v-if="studio.hasEditFor(c)" class="scan-edit-dot" title="含手动修点"></i></button>
                  <span v-if="!diff.dead.length" class="hint-text">无死字</span>
                </div>
                <div v-if="diff.dead.length" class="hint-text" style="margin-top:4px">
                  <template v-if="deadWithEdits.length">⚠ {{ deadWithEdits.length }} 个死字含手动修点（橙点标记），清理前请确认。</template>
                  <template v-else>死字均无手动修点。</template>
                </div>
              </div>
            </div>

            <div class="scan-flash">
              <span class="badge ok">合并 +{{ addSel.size }} 字 ≈ +{{ addBytes }} B</span>
              <span class="badge warn">清理 -{{ deadSel.size }} 字 ≈ -{{ deadBytes }} B</span>
              <span class="hint-text">单字 {{ studio.charByteEstimate('中') }} B · 当前字库 {{ studio.chars.length }} 字（按当前 {{ studio.cellW }}×{{ studio.cellH }} / 扫描模式估算）</span>
            </div>

            <div class="scan-actions">
              <button class="btn primary" :disabled="!addSel.size" @click="askMerge">合并新增字符</button>
              <button class="btn" :disabled="!deadSel.size" @click="askCleanupDead">清理未使用死字</button>
              <button class="btn" @click="askReplace">仅保留本次扫描结果</button>
              <button class="btn ghost" :disabled="!studio.canUndoCharset" @click="undoCharset">撤销上次字符集变更</button>
              <button class="btn ghost" @click="studio.exportProject(); showNotice('工程 JSON 已下载')">导出工程备份</button>
              <button class="btn ghost" @click="clearAll">清空输入</button>
            </div>
            <div v-if="studio.imageMode" class="hint-text" style="margin-top:6px">当前处于图片模式：修改字符集后会退出图片模式（与手动编辑字符集一致）。</div>

            <div v-if="pending" class="scan-confirm" :class="{ danger: pending.danger }">
              <div class="scan-confirm-title">{{ pending.title }}</div>
              <div v-for="(l, i) in pending.lines" :key="i" class="scan-confirm-line">{{ l }}</div>
              <div class="field-row" style="margin-top:8px">
                <button class="btn primary" :class="{ danger: pending.danger }" @click="confirmPending">{{ pending.confirmLabel }}</button>
                <button class="btn ghost" @click="pending = null">取消</button>
              </div>
            </div>
          </template>
        </div>
      </div>

      <div v-if="notice" class="toast scan-toast">{{ notice }}</div>
    </div>
  </div>
</template>
