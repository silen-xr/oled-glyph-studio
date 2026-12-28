<script setup lang="ts">
import TopBar from './components/TopBar.vue';
import CharsetPanel from './components/CharsetPanel.vue';
import PreviewPanel from './components/PreviewPanel.vue';
import ParamPanel from './components/ParamPanel.vue';
import StatusBar from './components/StatusBar.vue';
</script>

<template>
  <div class="app-shell">
    <TopBar />
    <div class="main">
      <CharsetPanel />
      <PreviewPanel />
      <ParamPanel />
    </div>
    <StatusBar />
  </div>
</template>