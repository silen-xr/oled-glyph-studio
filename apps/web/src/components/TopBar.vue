<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useStudio } from '../store';
import { fontRegistry, importFontFile } from '../fontService';
import { loadImageFile } from '../imageService';
import { isDesktop, loadSystemFonts, saveTextNative } from '../desktopBridge';

const studio = useStudio();
const desktop = isDesktop();
const loadingFonts = ref(false);
const logoUrl = ref<string>('');
const logoInput = ref<HTMLInputElement | null>(null);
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

onMounted(() => {
  const saved = localStorage.getItem('liusha-logo');
  if (saved) logoUrl.value = saved;
});

function onLogoPick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    logoUrl.value = String(reader.result);
    localStorage.setItem('liusha-logo', logoUrl.value);
  };
  reader.readAsDataURL(file);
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
      <!-- 左上角 LOGO 预留位：点击可上传替换 -->
      <div class="logo-slot" title="点击上传 LOGO" @click="logoInput?.click()">
        <img v-if="logoUrl" :src="logoUrl" alt="LOGO" />
        <span v-else class="logo-hint">LOGO</span>
      </div>
      <input ref="logoInput" type="file" accept="image/*" hidden @change="onLogoPick" />
      <span class="brand-name">流沙技术</span>
      <span class="brand-divider"></span>
      <span class="app-name">OLED 取模台</span>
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