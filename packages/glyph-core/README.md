# @liushajishu/glyph-core

Zero-DOM OLED / LCD glyph extraction engine — the shared core of [OLED Glyph Studio](https://github.com/silen-xr/oled-glyph-studio). Pure TypeScript, no browser/Node APIs, so HTML / Windows / Linux produce **bit-identical** bytes.

零 DOM 的 OLED / LCD 取模引擎，[OLED 取模台](https://github.com/silen-xr/oled-glyph-studio) 三端共用内核：4 种扫描方式 × 顺/逆向位序 × 阴/阳码，打包→解包往返无损。

## Install

```bash
npm i @liushajishu/glyph-core
```

## Quick start

```ts
import {
  makeGlyph, loadOutlineFont,
  pack, unpack,
  grayFromRGBA, imageToBitmap,
  generateExport,
} from '@liushajishu/glyph-core';

// 轮廓字体（TTF/OTF/TTC/WOFF 的 ArrayBuffer）→ 字符字模
const font = loadOutlineFont(await (await fetch('MyFont.ttf')).arrayBuffer());
const g = makeGlyph(font, '流', 16, 16, { mode: 'pageV', bitOrder: 'lsb', polarity: 'yin' });
g.bytes; // Uint8Array —— 预览即数据，所见即所烧录

// 图片取模：RGBA → 灰度 → 二值化/适配 → 同一套打包
const gray = grayFromRGBA(rgba, w, h);
const bmp = imageToBitmap(gray, w, h, { targetW: 16, targetH: 16, threshold: 0.5, fit: 'contain' });
const bytes = pack(bmp, { mode: 'pageV', bitOrder: 'lsb', polarity: 'yin' });

// 逆向校验：旧 C 数组 → 点阵
const back = unpack(bytes, 16, 16, { mode: 'pageV', bitOrder: 'lsb', polarity: 'yin' });

// 导出 C·STM32 / C·C51 / ASM / Python / JSON
const code = generateExport([g], { format: 'c-stm32' /* 见 ExportOptions */ });
```

Scan modes: `row`（逐行）/ `col`（逐列）/ `pageV`（列行·页优先，SSD1306/SH1106/ST7565 显存）/ `bandH`（行列）。

## Package layout

- `development` condition exports TS source for bundler dev servers; default export is compiled ESM (`dist/`) with type declarations.
- `sideEffects: false`, tree-shakeable.
- Built-in bitmap font data (Ark Pixel / Fusion Pixel, OFL-1.1) lives in the app repo, not in this package; this package is MIT.

## License

MIT © 2026 Liusha Tech (silen-xr). Font assets in the main repository remain under their own licenses (OFL-1.1 / MiSans proprietary).