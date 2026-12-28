# 更新日志

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [0.2.0] - 2026-12-28

### 新增

- **macOS 客户端**：CI 矩阵加入 macos-latest，产出 Apple Silicon `dmg` 并入 Release；bundle targets 增加 dmg。
- **桌面端版本检查**：Tauri 环境启动时比对 GitHub latest release 与内置版本，非阻塞横幅引导手动下载更新（签名自动更新留待后续）。
- **图片取模金标准**：固定 24×24 PNG 夹具（`scripts_gen_image_fixture.mjs` 可复现）→ 灰度 / 二值化 / 适配 → 打包字节逐位回归，3 组参数 ×（基线 + 往返）共 7 项新用例，总计 159 项。
- **glyph-core npm 发包就绪**：`dist/` ESM + d.ts、`exports` / `files` / `publishConfig`、包 README、`publish-npm.yml`（需仓库 `NPM_TOKEN` secret 与 npm `liusha` 组织，见 CONTRIBUTING）。

### 变更

- 引擎源码相对导入统一 `.js` 后缀，Node ESM 可直接消费；根 `postinstall` 自动 `build:core`，克隆后无需手动预编译。
- 文档：README 中英补充 Windows 未签名 / SmartScreen 说明与 macOS 行；测试计数更新为 159。

## [0.1.0] - 2026-12-28

### 新增

- **取模引擎**：逐行 / 逐列 / 列行 / 行列 4 种扫描方式 × 顺向 / 逆向位序 × 阴码 / 阳码打包与解包，往返无损；152 项 vitest 自动化测试，含公开「中」字 16×16 金标准对拍（与 PCtoLCD2002 一致）与非 8 倍数尺寸补零。
- **预览即数据**：预览点阵由导出字节反解绘制；支持点击像素手动修点、改完立即重新打包。
- **逆向校验**：粘贴现有 C 数组即可反解点阵，识别旧字库的取模方式与位序。
- **字体**：内置方舟像素 10px / 12px、缝合像素 12px 点阵字库（合计四万余字符，离线可用）；MiSans 在线按需加载；导入任意 TTF / OTF / TTC / WOFF；桌面端枚举系统字体。
- **图片取模**：灰度化 → 阈值二值化（可调、可反色）→ 等比居中或拉伸铺满 → 复用同一套打包 / 导出 / 修点 / 逆向校验。
- **导出**：C·STM32 / C·C51 / 汇编 / Python / JSON / .bin，可生成 UTF-8 / Unicode 索引表。
- **三端**：单文件 HTML（双击离线可用）、Windows NSIS 安装包与便携版、Linux deb / AppImage；Tauri 2 桌面薄壳。
- **移动端**：≤760px 自动切换底部「字符 / 预览 / 参数」页签单面板布局，触控目标与输入字号放大。
- **CI / 部署**：test 门禁 + Windows / Linux 矩阵构建；push main 自动部署 GitHub Pages。
- **文档与门面**：README 徽章 / 真实截图 / 入口链接 / 联系渠道（飞书话题群 + 个人名片 + 邮箱）；飞书使用指南。

### 许可

- 项目代码 MIT（`LICENSE`）；内置点阵字体数据 OFL-1.1（许可原文在 `assets/fonts/`），不随 MIT 覆盖；MiSans 专有许可、仅在线加载不再分发；第三方明细见 `THIRD-PARTY-NOTICES.md`。
- 工具导出的字模数组等输出属于输出作品，使用内置 OFL 字体时不受 OFL 约束。

[Unreleased]: https://github.com/silen-xr/oled-glyph-studio/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/silen-xr/oled-glyph-studio/releases/tag/v0.2.0
[0.1.0]: https://github.com/silen-xr/oled-glyph-studio/releases/tag/v0.1.0