<script setup lang="ts">
import { ref } from 'vue';
import { useStudio } from '../store';
import { fontRegistry, importFontFile } from '../fontService';
import { loadImageFile } from '../imageService';
import { isDesktop, loadSystemFonts, saveTextNative } from '../desktopBridge';

const studio = useStudio();
const desktop = isDesktop();
const loadingFonts = ref(false);
const fontInput = ref<HTMLInputElement | null>(null);
const imageInput = ref<HTMLInputElement | null>(null);

async function onImagePick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    const img = await loadImageFile(file);
    studio.setImage(img);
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
    </div>

    <div class="topbar-spacer"></div>

    <div class="topbar-actions">
      <select class="select" v-model="studio.fontId" style="max-width:220px">
        <option v-for="f in fontRegistry" :key="f.id" :value="f.id">{{ f.name }}</option>
      </select>
      <button class="btn" @click="imageInput?.click()">导入图片</button>
      <input ref="imageInput" type="file" accept="image/*" hidden @change="onImagePick" />
      <button class="btn" @click="fontInput?.click()">导入字体</button>
      <input ref="fontInput" type="file" accept=".ttf,.otf,.ttc,.woff" hidden @change="onFontPick" />
      <button v-if="desktop" class="btn" :disabled="loadingFonts" @click="loadSysFonts">{{ loadingFonts ? '加载中…' : '系统字体' }}</button>
      <button class="btn primary" @click="exportCode">导出字库</button>
    </div>
  </header>
</template>