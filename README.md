# OLED 取模台 · 流沙技术

**中文** | [English](README.en.md)

[![Build](https://github.com/silen-xr/oled-glyph-studio/actions/workflows/build.yml/badge.svg)](https://github.com/silen-xr/oled-glyph-studio/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/github/license/silen-xr/oled-glyph-studio.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/silen-xr/oled-glyph-studio.svg)](https://github.com/silen-xr/oled-glyph-studio/releases/latest)

面向嵌入式 OLED / LCD 开发的字模取模工具。**一套取模引擎，三端共用**：HTML 网页、Windows 客户端、Linux 客户端输出逐位一致。白色主调，简洁工具风。

[在线使用](https://silen-xr.github.io/oled-glyph-studio/) · [下载客户端](https://github.com/silen-xr/oled-glyph-studio/releases/latest) · [使用指南](https://my.feishu.cn/docx/BePBdULhUolKCrxTzjJcefqtnnh) · [问题反馈](https://github.com/silen-xr/oled-glyph-studio/issues) · [更新日志](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md)

![主界面：预览即数据](docs/screenshot.png)

## 为什么不会再有取模 bug

1. **预览即数据**：预览点阵由导出字节*反解*绘制，不是独立再画一遍——你看到的就是烧进 Flash 的字节。
2. **金标准对拍**：用公开“中”字 16×16 字模（与 PCtoLCD2002 一致）逐位回归测试，覆盖 4 种扫描方式 × 顺/逆向 × 阴/阳码。
3. **往返一致性**：打包→解包无损还原（285 项自动化测试，含非 8 倍数尺寸补零、源码扫描、SVG 消毒与固定 PNG 图片金标准）。
4. **逆向校验**：粘贴现有 C 数组即可反解点阵，一眼看出旧字库的取模方式。
5. **手动修点**：点击像素即可修改，改完立即重新打包。

## 三端使用

| 端 | 怎么用 |
|---|---|
| **HTML** | 在线访问 GitHub Pages：<https://silen-xr.github.io/oled-glyph-studio/>；或打开 `apps/web/dist/index.html`（单文件，双击离线可用） |
| **Windows** | 安装 CI 产出的 `*.exe`（NSIS），或本地 `npm run desktop:build` |
| **Linux** | 安装 CI 产出的 `*.deb` / `*.AppImage` |
| **macOS** | 安装 CI 产出的 `*.dmg`（Apple Silicon）；Intel 机型请自行构建 |

Windows 安装包与便携版均**未代码签名**：首次运行可能触发 SmartScreen 提示，选「更多信息 → 仍要运行」；介意安装版可改用便携版 exe，或按 [CONTRIBUTING](CONTRIBUTING.md) 自行构建核对。

> HTML 端内置点阵字库：**方舟像素 12px / 10px、缝合像素 12px**（中文更全，合计四万余字符），离线可用；另提供 **MiSans（在线·小米）**、导入任意 TTF/OTF/TTC/WOFF，桌面端还可枚举系统字体。

手机端（窄屏 ≤760px）自动切换为底部「字符 / 预览 / 参数」页签的单面板布局，触控目标与输入字号已按移动习惯放大：

![移动端预览页签](docs/screenshot-mobile.png)

## 取模参数

| 参数 | 选项 | 说明 |
|---|---|---|
| 取模方式 | 逐行式 / 逐列式 / 列行式 / 行列式 | 列行式 = 纵向字节 8 行页优先，对应 SSD1306/SH1106/ST7565 显存 |
| 点阵格式 | 阴码 / 阳码 | 阴码亮点为 1（OLED 常用），阳码亮点为 0 |
| 取模走向 | 顺向 / 逆向 | 顺向高位在前(MSB)，逆向低位在前(LSB) |
| 尺寸 | 任意 W×H | 非 8 倍数自动补零；ASCII 可半宽 |
| 输出 | C·STM32 / C·C51 / 汇编 / Python / JSON / .bin | 可生成 UTF-8/Unicode 索引表 |

## 图片取模

除字符/字体外，支持**导入图片**（PNG/JPG/BMP/WebP/SVG 等）直接取模：灰度化 → 阈值二值化（可调、可反色）→ 等比居中或拉伸铺满到目标点阵 → 复用同一套打包/导出/修点/逆向校验。适合把 logo、图标、单色插画、二维码转成 OLED 显存数据；预览同样「所见即所烧录」。编辑字符文本或点「清除图片」即回到字符取模。

## 提字、图标与整屏预览

- **源码提字**（字符集面板「源码提字」）：扫描 C/C++/Arduino/Python/JS/TS/TXT 源码，正确剥离注释并跳过字符串内的 `//`、`/*`、`#` 与转义引号；三栏对比新增 / 已存在 / 未使用死字（含手动修点的死字橙点标注），估算 Flash 变化，支持合并新增、清理死字、仅保留扫描结果与整步撤销。
- **图标库与 SVG 转点阵**（顶栏「图标库」）：内置 39 个 16×16 1-bit 嵌入式图标（电池 / WiFi / 蓝牙 / 温度 / 设置 / 箭头 / 媒体控制等 5 类），支持搜索、分类、居中或等比锐利放置到画布继续修点、复制 C 数组；也可粘贴或选择 SVG，经离屏 Canvas 安全栅格化为 1-bit 点阵（适配方式、内边距、阈值、反色、粗细增强）。
- **实机预览**：0.96 / 1.3 / 0.91 寸 OLED 模拟，支持「单字 / 整屏排版」两种模式与黄蓝双色分区，整屏画面由导出字节反解绘制。

## 开发

```bash
npm install          # 安装工作区依赖
npm test             # 运行引擎测试（vitest）
npm run dev          # Web 开发服务器
npm run build        # 构建单文件 HTML → apps/web/dist/index.html
npm run desktop:dev  # Tauri 桌面开发（需 Rust 工具链）
npm run desktop:build# 构建桌面安装包
```

桌面端原生构建需要 Rust 工具链；Windows 需 WebView2，Linux 需 `libwebkit2gtk-4.1-dev` 等。
推 `v*` 标签或手动触发 `.github/workflows/build.yml`，CI 自动产出 Windows / Linux 安装包。

## 架构

```
packages/glyph-core   纯 TS 取模引擎（零 DOM 依赖，三端共用）
  font / bdf          字体加载（opentype.js + 内置点阵字库）
  layout / raster     基线排版 + 扫描线栅格化（超采样+阈值，不依赖平台 Canvas）
  pack                4 扫描方式 × 位序 × 阴阳码 打包/解包（共用字节布局，保证往返无损）
  charset / export    字符集预设 + C/ASM/Python/JSON/BIN 导出
apps/web              Vite + Vue3 + Pinia 白色三栏 UI（单文件 HTML）
apps/desktop          Tauri 2 薄壳（系统字体枚举 / 原生保存 / 读字体文件）
```

## 字体许可

内置 [方舟像素字体](https://github.com/TakWolf/ark-pixel-font) 与 [缝合像素字体](https://github.com/TakWolf/fusion-pixel-font)，SIL Open Font License 1.1（许可证文本见 `assets/fonts/`）。

**MiSans** © 小米，依 [MiSans 字体知识产权许可协议](https://hyperos.mi.com/font/) 免费商用：本软件仅**在线按需加载原样字体、不再分发字体文件**，并在此与界面状态栏注明使用了 MiSans 字体。

注意：内置点阵与导入轮廓字体走纯 TS 引擎，三端逐位一致；MiSans 等在线 webfont 经浏览器/WebView 栅格化，输出随平台字体渲染略有差异。

第三方组件的版权行、许可原文位置与依赖许可清单见 `THIRD-PARTY-NOTICES.md`。

## 许可

- **项目代码**：MIT，见 `LICENSE`（Copyright (c) 2026 流沙技术 / silen-xr）。
- **内置点阵字体数据**：OFL-1.1，不随 MIT 覆盖；许可原文在 `assets/fonts/`。
- **MiSans**：专有许可，仅在线加载、不再分发。
- 工具导出的字模数组等输出属于输出作品：使用内置 OFL 字体时，输出不受 OFL 约束，可自由用于闭源固件与商业产品。

## 联系与反馈

- 问题与建议：[GitHub Issues](https://github.com/silen-xr/oled-glyph-studio/issues)
- 邮箱：[desertvisionxr@outlook.com](mailto:desertvisionxr@outlook.com)
- 飞书话题群：扫码加入「OLED 取模」话题群（二维码永久有效，用法交流与反馈优先走群）
- 飞书个人：扫码添加作者为好友（添加时备注来意）

| 飞书话题群 | 作者个人名片 |
| --- | --- |
| ![OLED 取模话题群二维码](docs/feishu-group.png) | ![飞书联系人二维码](docs/feishu-contact.png) |