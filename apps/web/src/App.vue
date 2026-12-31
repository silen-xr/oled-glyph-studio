<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import TopBar from './components/TopBar.vue';
import CharsetPanel from './components/CharsetPanel.vue';
import RealDevicePanel from './components/RealDevicePanel.vue';
import PreviewPanel from './components/PreviewPanel.vue';
import ParamPanel from './components/ParamPanel.vue';
import StatusBar from './components/StatusBar.vue';
import { useStudio } from './store';

const studio = useStudio();
// 桌面端版本检查：仅 Tauri 环境生效，非阻塞横幅，手动下载更新（签名自动更新留待后续）
const APP_VERSION = __APP_VERSION__;
const updateTag = ref('');
const updateDismissed = ref(false);
const isNewer = (a: string, b: string) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return true;
    if ((pa[i] || 0) < (pb[i] || 0)) return false;
  }
  return false;
};
// 移动端（≤760px）：底部页签单面板布局
const mq = window.matchMedia('(max-width: 760px)');
const isMobile = ref(mq.matches);
const onMq = (e: MediaQueryListEvent) => { isMobile.value = e.matches; };
onMounted(() => {
  mq.addEventListener('change', onMq);
  window.addEventListener('keydown', onKey);
  const h = location.hash.replace('#', '');
  if (h === 'charset' || h === 'preview' || h === 'params') studio.mobileTab = h;
  if ('__TAURI_INTERNALS__' in window) {
    fetch('https://api.github.com/repos/silen-xr/oled-glyph-studio/releases/latest')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const t = String(j?.tag_name || '').replace(/^v/, '');
        if (t && isNewer(t, APP_VERSION)) updateTag.value = t;
      })
      .catch(() => { /* 离线或接口不可达时静默 */ });
  }
});
onBeforeUnmount(() => {
  mq.removeEventListener('change', onMq);
  window.removeEventListener('keydown', onKey);
});
// 全局撤销/重做快捷键（输入框内不拦截）
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); studio.undo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); studio.redo(); }
}
</script>

<template>
  <div class="app-shell">
    <TopBar />
    <div v-if="updateTag && !updateDismissed" class="update-banner">
      <span>发现新版本 v{{ updateTag }}（当前 v{{ APP_VERSION }}），桌面端不自动更新，请手动下载新包。</span>
      <a href="https://github.com/silen-xr/oled-glyph-studio/releases/latest" target="_blank" rel="noopener">前往下载</a>
      <button class="update-close" aria-label="关闭提示" @click="updateDismissed = true">×</button>
    </div>
    <div class="main" :data-mtab="studio.mobileTab">
      <div class="panel panel-left col-left">
        <CharsetPanel />
        <RealDevicePanel />
      </div>
      <PreviewPanel />
      <ParamPanel />
    </div>
    <nav v-if="isMobile" class="mobile-tabs">
      <button :class="{ active: studio.mobileTab === 'charset' }" @click="studio.mobileTab = 'charset'">字符集</button>
      <button :class="{ active: studio.mobileTab === 'preview' }" @click="studio.mobileTab = 'preview'">预览</button>
      <button :class="{ active: studio.mobileTab === 'params' }" @click="studio.mobileTab = 'params'">参数与导出</button>
    </nav>
    <StatusBar />
  </div>
</template>