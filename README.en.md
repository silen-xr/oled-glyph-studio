# OLED Glyph Studio · Liusha Tech

[中文](README.md) | **English**

[![Build](https://github.com/silen-xr/oled-glyph-studio/actions/workflows/build.yml/badge.svg)](https://github.com/silen-xr/oled-glyph-studio/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/github/license/silen-xr/oled-glyph-studio.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/silen-xr/oled-glyph-studio.svg)](https://github.com/silen-xr/oled-glyph-studio/releases/latest)

A glyph extraction (font-to-byte-array) tool for embedded OLED / LCD development. **One engine, three platforms**: the HTML web app, Windows client and Linux client produce bit-identical output. Clean white, tool-style UI.

[Use online](https://silen-xr.github.io/oled-glyph-studio/) · [Download clients](https://github.com/silen-xr/oled-glyph-studio/releases/latest) · [User guide (Feishu, Chinese)](https://my.feishu.cn/docx/BePBdULhUolKCrxTzjJcefqtnnh) · [Report issues](https://github.com/silen-xr/oled-glyph-studio/issues) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

![Main UI: the preview is the data](docs/screenshot.png)

## Why extraction bugs cannot hide

1. **The preview is the data**: the preview bitmap is *reverse-decoded* from the exported bytes, not drawn independently — what you see is exactly what gets burned into Flash.
2. **Golden-reference regression**: the public domain "中" 16×16 glyph (identical to PCtoLCD2002) is used for bit-exact regression across 4 scan modes × bit order × polarity.
3. **Lossless round-trip**: pack → unpack restores the original exactly (285 automated tests, including zero-padding for non-multiple-of-8 sizes, source scanning, SVG sanitization and a fixed-PNG image golden reference).
4. **Reverse validation**: paste an existing C array to decode its bitmap and instantly identify the legacy extraction settings.
5. **Manual pixel editing**: click any pixel to fix it; bytes are repacked immediately.

## Three platforms

| Platform | How to use |
| --- | --- |
| **HTML** | Visit GitHub Pages: <https://silen-xr.github.io/oled-glyph-studio/>; or open `apps/web/dist/index.html` (single file, double-click, works offline) |
| **Windows** | Install the CI-built `*.exe` (NSIS), or build locally with `npm run desktop:build` |
| **Linux** | Install the CI-built `*.deb` / `*.AppImage` |
| **macOS** | Install the CI-built `*.dmg` (Apple Silicon); Intel Macs: build from source |

Windows installers and portable builds are **unsigned**: SmartScreen may warn on first run — choose "More info → Run anyway". Prefer the portable exe, or build from source and verify (see [CONTRIBUTING](CONTRIBUTING.md)).

> The HTML build ships bitmap fonts: **Ark Pixel 12px / 10px and Fusion Pixel 12px** (40,000+ characters incl. comprehensive Chinese), fully offline. Also available: **MiSans (online, Xiaomi)**, import of any TTF/OTF/TTC/WOFF, and system-font enumeration on desktop.

On narrow screens (≤760px) the layout switches to a single panel with bottom tabs "Charset / Preview / Params"; touch targets and input font sizes are enlarged for mobile:

![Mobile preview tab](docs/screenshot-mobile.png)

## Extraction parameters

| Parameter | Options | Notes |
| --- | --- | --- |
| Scan mode | row-major / column-major / column-row (page) / row-column | column-row = vertical bytes, 8-row pages first, matching SSD1306/SH1106/ST7565 GRAM |
| Polarity | inverted / normal | inverted: lit pixel = 1 (common for OLED); normal: lit pixel = 0 |
| Bit order | forward / reverse | forward = MSB first, reverse = LSB first |
| Size | any W×H | non-multiple-of-8 auto zero-padded; ASCII can be half-width |
| Output | C·STM32 / C·C51 / ASM / Python / JSON / .bin | optional UTF-8/Unicode index table |

## Image extraction

Besides characters and fonts, **images can be imported** (PNG/JPG/BMP/WebP/SVG, etc.) and extracted directly: grayscale → threshold binarization (adjustable, invertible) → aspect-preserving centering or stretch-to-fill → the same pack/export/pixel-edit/reverse-validation pipeline. Ideal for turning logos, icons, monochrome art or QR codes into OLED GRAM data; the preview remains "what you see is what you burn". Editing the character text or clicking "clear image" returns to character extraction.

## Source scanning, icons & full-screen preview

- **Scan source code** (Charset panel → "源码提字"): scans C/C++/Arduino/Python/JS/TS/TXT sources, strips comments while keeping `//`, `/*`, `#` and escaped quotes inside string literals intact; shows added / existing / unused (dead) characters side by side (dead characters with manual pixel edits are flagged), estimates Flash delta, and supports merge, cleanup, replace-with-scan and undo.
- **Icon library & SVG to bitmap** (top bar → "图标库"): 39 built-in 16×16 1-bit embedded icons across 5 categories (power, connectivity, environment, system, navigation/media) with search and crisp centering or nearest-neighbor scaling into the canvas, plus copy-as-C-array; SVG files or pasted SVG code are rasterized off-DOM through Canvas (fit mode, padding, threshold, invert, stroke thickening).
- **Device preview**: simulated 0.96 / 1.3 / 0.91-inch OLED panels with single-glyph and full-screen layout modes and yellow/blue dual-color zones, always decoded from the exported bytes.

## Development

```bash
npm install          # install workspace dependencies
npm test             # engine tests (vitest)
npm run dev          # web dev server
npm run build        # single-file HTML → apps/web/dist/index.html
npm run desktop:dev  # Tauri desktop dev (Rust toolchain required)
npm run desktop:build# desktop installers
```

Native desktop builds need the Rust toolchain; Windows needs WebView2, Linux needs `libwebkit2gtk-4.1-dev` and friends.
Pushing a `v*` tag or manually triggering `.github/workflows/build.yml` makes CI produce Windows / Linux installers. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full release checklist.

## Architecture

```
packages/glyph-core   pure-TS extraction engine (zero DOM, shared by all platforms)
  font / bdf          font loading (opentype.js + built-in bitmap fonts)
  layout / raster     baseline layout + scanline rasterization (supersampling + threshold, no platform Canvas)
  pack                4 scan modes × bit order × polarity pack/unpack (shared byte layout, lossless round-trip)
  charset / export    charset presets + C/ASM/Python/JSON/BIN export
apps/web              Vite + Vue3 + Pinia white three-column UI (single-file HTML)
apps/desktop          Tauri 2 thin shell (system fonts / native save / font file reading)
```

## Font licenses

Built-in [Ark Pixel Font](https://github.com/TakWolf/ark-pixel-font) and [Fusion Pixel Font](https://github.com/TakWolf/fusion-pixel-font) are under the SIL Open Font License 1.1 (license texts in `assets/fonts/`).

**MiSans** © Xiaomi, free for commercial use under the [MiSans Font IP License](https://hyperos.mi.com/font/): this software only **loads the original font online on demand and never redistributes font files**; attribution appears here and in the app status bar.

Note: built-in bitmaps and imported outline fonts go through the pure-TS engine and are bit-identical across platforms; online webfonts such as MiSans are rasterized by the browser/WebView, so output varies slightly with platform font rendering.

Copyright lines, license text locations and the dependency license table are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## License

- **Project code**: MIT, see `LICENSE` (Copyright (c) 2026 Liusha Tech / silen-xr).
- **Built-in bitmap font data**: OFL-1.1, not covered by the MIT grant; license texts in `assets/fonts/`.
- **MiSans**: proprietary license, online loading only, no redistribution.
- Exported glyph arrays and other outputs are output works: when using the built-in OFL fonts, the output is not subject to the OFL and may be used freely in closed-source firmware and commercial products.

## Contact & feedback

- Issues & suggestions: [GitHub Issues](https://github.com/silen-xr/oled-glyph-studio/issues)
- Email: [desertvisionxr@outlook.com](mailto:desertvisionxr@outlook.com)
- Feishu topic group: scan to join the "OLED 取模" group (QR never expires; preferred channel for usage questions)
- Feishu personal card: scan to add the author (please mention your purpose)

| Feishu topic group | Author's personal card |
| --- | --- |
| ![OLED glyph topic group QR](docs/feishu-group.png) | ![Feishu contact QR](docs/feishu-contact.png) |

Feishu is a Chinese workplace IM; international users are welcome to use Issues or email in English.