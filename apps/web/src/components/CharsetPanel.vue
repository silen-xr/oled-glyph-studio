<script setup lang="ts">
import { PRESETS } from '@liushajishu/glyph-core';
import { useStudio } from '../store';
import { getFont } from '../fontService';
import { fontHasGlyph } from '@liushajishu/glyph-core';

const studio = useStudio();

function isMissing(char: string): boolean {
  if (studio.imageMode) return false;
  const e = getFont(studio.fontId);
  if (e.kind === 'webfont' || !e.source) return false;
  return !fontHasGlyph(e.source, char);
}

// 移动端点字符后直接跳预览页签
function pick(i: number) {
  studio.activeIndex = i;
  if (window.matchMedia('(max-width: 760px)').matches) studio.mobileTab = 'preview';
}
</script>

<template>
  <aside class="panel charset-panel">
    <div class="panel-head">字符集</div>
    <div class="panel-body">
      <div class="panel-section">
        <div v-if="studio.imageMode" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
          <span class="hint-text">图片模式：{{ studio.imageRaw?.name }}</span>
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
        <div class="field-label" style="margin-bottom:8px">字符列表 · 点击切换预览</div>
        <div class="char-list">
          <button
            v-for="(c, i) in studio.chars"
            :key="i"
            class="char-cell"
            :class="{ active: i === studio.activeIndex, missing: isMissing(c) }"
            :title="`U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4,'0')}`"
            @click="pick(i)"
          >{{ c === ' ' ? '␣' : c }}</button>
        </div>
        <div class="hint-text" style="margin-top:10px">红点表示当前字体缺少该字形。</div>
      </div>
    </div>
  </aside>
</template>