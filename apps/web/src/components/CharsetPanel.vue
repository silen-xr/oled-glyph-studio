<script setup lang="ts">
import { ref } from 'vue';
import { PRESETS } from '@liushajishu/glyph-core';
import { useStudio } from '../store';
import { fontRegistry } from '../fontService';
import SourceScanModal from './SourceScanModal.vue';

const studio = useStudio();
const scanOpen = ref(false);

// 移动端点字符后直接跳预览页签
function pick(i: number) {
  studio.activeIndex = i;
  if (window.matchMedia('(max-width: 760px)').matches) studio.mobileTab = 'preview';
}
</script>

<template>
  <aside class="panel charset-panel">
    <div class="panel-head">
      <span>字符集</span>
      <button class="btn sm" title="从 C/Python/JS 源码中扫描字符串，对比字库并清理死字" @click="scanOpen = true">源码提字</button>
    </div>
    <div class="panel-body">
      <div class="panel-section">
        <div v-if="studio.imageMode" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
          <span class="hint-text">图片模式：{{ studio.imageRaw?.name }}{{ studio.imageFrames.length > 1 ? `（${studio.imageFrames.length} 帧）` : '' }}</span>
          <button class="btn sm ghost" @click="studio.clearImage()">清除图片</button>
        </div>
        <div class="preset-chips">
          <button v-for="p in PRESETS" :key="p.id" class="chip" @click="studio.applyPreset(p.id)">{{ p.label }}</button>
        </div>
        <textarea
          class="charset-input"
          v-model="studio.charsetText"
          placeholder="输入要取模的字符，支持中英文混排，自动去重…"
          spellcheck="false"
        ></textarea>
        <div class="char-count">共 {{ studio.chars.length }} 个字符（按出现顺序去重）</div>
      </div>

      <div class="panel-section">
        <div class="field-row" style="justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px">
          <span class="field-label">字符列表 · 点击切换预览</span>
          <select class="select" v-model="studio.fallbackFontId" style="height:26px;font-size:11px;max-width:150px" title="主字体缺字时自动用回退字体补齐">
            <option value="">不回退</option>
            <option v-for="f in fontRegistry.filter(x => x.id !== studio.fontId)" :key="f.id" :value="f.id">回退: {{ f.name }}</option>
          </select>
        </div>
        <div class="char-list">
          <button
            v-for="(c, i) in studio.chars"
            :key="i"
            class="char-cell"
            :class="{ active: i === studio.activeIndex, missing: studio.charState(c) === 'missing', fallback: studio.charState(c) === 'fallback' }"
            :title="`U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4,'0')}`"
            @click="pick(i)"
          >{{ c === ' ' ? '␣' : c }}</button>
        </div>
        <div class="hint-text" style="margin-top:10px">红点=主字体缺字；橙点=回退字体补齐。</div>
      </div>
    </div>
  </aside>
  <SourceScanModal v-if="scanOpen" @close="scanOpen = false" />
</template>
