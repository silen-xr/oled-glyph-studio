<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import TopBar from './components/TopBar.vue';
import CharsetPanel from './components/CharsetPanel.vue';
import PreviewPanel from './components/PreviewPanel.vue';
import ParamPanel from './components/ParamPanel.vue';
import StatusBar from './components/StatusBar.vue';
import { useStudio } from './store';

const studio = useStudio();
// 移动端（≤760px）：底部页签单面板布局
const mq = window.matchMedia('(max-width: 760px)');
const isMobile = ref(mq.matches);
const onMq = (e: MediaQueryListEvent) => { isMobile.value = e.matches; };
onMounted(() => {
  mq.addEventListener('change', onMq);
  const h = location.hash.replace('#', '');
  if (h === 'charset' || h === 'preview' || h === 'params') studio.mobileTab = h;
});
onBeforeUnmount(() => mq.removeEventListener('change', onMq));
</script>

<template>
  <div class="app-shell">
    <TopBar />
    <div class="main" :data-mtab="studio.mobileTab">
      <CharsetPanel />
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