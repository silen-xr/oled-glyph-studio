<script setup lang="ts">
import { SCAN_MODE_LABEL } from '@liushajishu/glyph-core';
import { useStudio } from '../store';
import { getFont } from '../fontService';

const studio = useStudio();
</script>

<template>
  <footer class="statusbar">
    <span class="dot"></span>
    <span>{{ getFont(studio.fontId).name }}</span>
    <span>共 {{ studio.chars.length }} 字符</span>
    <span title="当前单字字节数">单字 {{ studio.singleBytes }} B</span>
    <span title="全部字库数据字节 = 各字符字节之和（含半宽/旋转差异）">全字库 {{ studio.fontTotalBytes }} B</span>
    <span v-if="studio.withIndex" title="索引表估算：每条 指针4+Unicode4+下标2 对齐按12B，另加 UTF-8 字符串">索引 +≈{{ studio.indexBytes }} B</span>
    <span title="全字库数据字节 + 索引表估算">Flash ≈ {{ studio.flashKB.toFixed(2) }} KB</span>
    <span>{{ SCAN_MODE_LABEL[studio.mode] }} / {{ studio.polarity === 'yin' ? '阴码' : '阳码' }} / {{ studio.bitOrder === 'msb' ? '顺向' : '逆向' }}</span>
    <span v-if="getFont(studio.fontId).kind === 'webfont'">本软件使用 MiSans 字体 © 小米 · 依 MiSans 许可在线加载</span>
    <span class="spacer"></span>
    <span>嵌入式OLED取模工具箱 · 流沙技术</span>
  </footer>
</template>