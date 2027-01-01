<script setup lang="ts">
import { ref } from 'vue';
import { useStudio } from '../store';
import { fontRegistry, importFontFile } from '../fontService';
import { loadImageFile } from '../imageService';
import { isDesktop, loadSystemFonts, openExternal, saveTextNative } from '../desktopBridge';
import IconLibraryModal from './IconLibraryModal.vue';

const HELP_URL = 'https://my.feishu.cn/docx/BePBdULhUolKCrxTzjJcefqtnnh';

function openHelp() {
  openExternal(HELP_URL).catch((err) => alert('打开使用帮助失败：' + (err as Error).message));
}

const studio = useStudio();
const desktop = isDesktop();
const loadingFonts = ref(false);
const fontInput = ref<HTMLInputElement | null>(null);
const imageInput = ref<HTMLInputElement | null>(null);
const iconLibOpen = ref(false);

async function onImagePick(e: Event) {
  const files = Array.from((e.target as HTMLInputElement).files ?? []);
  if (!files.length) return;
  try {
    const frames = [];
    for (const f of files) frames.push(...(await loadImageFile(f)));
    studio.setImageFrames(frames);
  } catch (err) {
    alert('图片加载失败：' + (err as Error).message);
  }
  (e.target as HTMLInputElement).value = '';
}

async function onFontPick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    const entry = await importFontFile(file);
    studio.fontId = entry.id;
  } catch (err) {
    alert('字体加载失败：' + (err as Error).message);
  }
  (e.target as HTMLInputElement).value = '';
}

function exportCode() {
  const ext = studio.format === 'python' ? 'py' : studio.format === 'asm' ? 'asm' : studio.format === 'json' ? 'json' : 'c';
  const name = `${studio.arrayName}.${ext}`;
  if (desktop) {
    saveTextNative(name, studio.codeText);
  } else {
    studio.download(name, studio.codeText);
  }
}

async function loadSysFonts() {
  loadingFonts.value = true;
  try {
    await loadSystemFonts();
  } catch (err) {
    alert('系统字体加载失败：' + (err as Error).message);
  } finally {
    loadingFonts.value = false;
  }
}
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <span class="brand-name">流沙技术</span>
      <span class="brand-divider"></span>
      <span class="app-name">嵌入式OLED取模工具箱</span>
      <button class="btn ghost sm help-btn" title="打开飞书使用说明文档" @click="openHelp">使用帮助</button>
    </div>

    <div class="topbar-spacer"></div>

    <div class="topbar-actions">
      <select class="select" v-model="studio.fontId" style="max-width:220px">
        <option v-for="f in fontRegistry" :key="f.id" :value="f.id">{{ f.name }}</option>
      </select>
      <button class="btn" title="内置 1-bit 图标库与 SVG 转点阵" @click="iconLibOpen = true">图标库</button>
      <button class="btn" @click="imageInput?.click()">导入图片</button>
      <input ref="imageInput" type="file" accept="image/*,.gif,.svg" multiple hidden @change="onImagePick" />
      <button class="btn" @click="fontInput?.click()">导入字体</button>
      <input ref="fontInput" type="file" accept=".ttf,.otf,.ttc,.woff" hidden @change="onFontPick" />
      <button v-if="desktop" class="btn" :disabled="loadingFonts" @click="loadSysFonts">{{ loadingFonts ? '加载中…' : '系统字体' }}</button>
      <button class="btn primary" @click="exportCode">导出字库</button>
    </div>
  </header>
  <IconLibraryModal v-if="iconLibOpen" @close="iconLibOpen = false" />
</template>