# 更新日志

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [0.4.0] - 2027-01-01

### 新增

- **源码扫描提字 + 死字清理**（字符集面板「源码提字」）：
  - 多文件选择 / 拖拽（`.c .h .cpp .hpp .cc .cxx .hh .ino .py .js .ts .tsx .jsx .txt`）与直接粘贴源码，全部在浏览器本地解析；非 UTF-8 乱码会温和提示。
  - 自动或手动切换语言（C/C++/Arduino、JS/TS、Python、纯文本），剥离 `//`、`/* */`、`#` 注释，并**跳过字符串字面量内的注释符号与 `\"`、`\'` 转义**。
  - 提取模式：仅字符串字面量（默认）/ 全部可见文本；字符过滤：仅中文及全角符号 / 中文 + ASCII 可打印（默认）/ 全部非空白字符；自动去重、忽略控制字符。
  - 与当前字库实时对比：新增 / 已存在 / 未使用（死字）三栏；死字含手动修点时橙框 + 橙点标注，清理确认中明确列出。同步估算合并与清理的 Flash 字节变化。
  - 操作：合并新增字符（保留已有修点与排序偏好）、清理未使用死字（二次确认）、仅保留本次扫描结果（二次确认）、撤销上次字符集变更（含修点快照）、导出工程备份。
- **内置嵌入式 1-bit 图标库**（顶栏「图标库」）：39 个 16×16 手写点阵图标，分 5 类（电源与电量 6 / 连接与状态 7 / 环境与传感器 6 / 系统与控件 11 / 导航与媒体 9），支持分类筛选、关键词搜索与网格缩略图；支持「居中（不缩放）」或「等比最近邻（锐利）」放置到当前画布继续修点（走撤销栈与草稿），或一键复制 `const uint8_t icon_xxx[]` 代码片段。
- **SVG 转点阵**：选择 `.svg` 文件或粘贴 SVG 代码，经 `Blob` + `Image` 离屏 Canvas 渲染（不写入主页面 DOM）；自动规整无 `viewBox` 仅有 `width/height` 的 SVG，消毒脚本/事件属性/外链引用；透明背景按白底合成。参数：适配方式（等比居中 / 铺满 / 拉伸）、内边距、阈值、反色、粗细增强（0–3 级 8 邻域膨胀）、快捷尺寸 12/16/24/32；实时预览后可载入画布继续修点。
- **导入图片**入口同步支持 `.svg`（与 `.gif`）。
- **glyph-core 引擎**新增 `sourceScan`、`svg`、`icons` 模块导出；`imageToBitmap` 增加 `pad`（内边距）与 `dilate`（细线增强）选项，默认参数与旧行为逐位一致。

### 变更

- 实机预览 / 点阵画布 / 导出链路复用 `loadBitmapAsEdit`，图标与 SVG 载入后仍遵循「预览由导出字节反解绘制」。
- 新增数据结构仅通过现有 `edits` 修点表表达，旧版工程 JSON 无需迁移、保持兼容。
- 引擎测试增至 285 项（新增源码扫描 27、SVG 规整 12、图标库 11、图片 pad/dilate 4）。

## [0.3.0] - 2026-12-31

### 新增

- **实机预览 · 整屏排版模式**：多行文本、按 128px 真实宽度自动换行（含 ASCII 半宽）、X/Y 起始偏移、字距/行距、左/中/右对齐；缺字虚线占位 + 计数 + 一键加入字库；溢出裁剪提示；8px 页参考线与黄蓝分界线；整屏放大弹窗；整屏导出取模 C / PNG。
- **黄蓝双色联动**：上 16 行黄 / 下 48 行蓝，单字与整屏同步着色；0.91 寸 128×32 屏可选。
- **P0–P2 增强**：尺寸上限 256 与全屏快捷尺寸、Flash 占用统计、四种二值化抖动与图片预处理、拖拽修点 / 撤销重做 / 平移翻转复制粘贴、工程 JSON 与 localStorage 草稿、逆向 16 组合一键枚举与载入画布、Arduino PROGMEM / U8g2 / MicroPython 格式、成对 .h+.c 导出、旋转 / 镜像 / 十六进制大小写 / Unicode 排序、回退字体三态、GIF 拆帧序列取模。

### 修复

- Flash 估算改为**全字库口径**（单字 B ｜ 全字库 B ＋ 索引），状态栏与代码区同步。
- 128×64 时主画布工具栏换行错乱 → 紧凑徽标 + 间距压缩，常见桌面宽度单行。
- CI publish-npm 守卫改用 step 级 env（secrets 不可用于 job.if）。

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

[Unreleased]: https://github.com/silen-xr/oled-glyph-studio/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/silen-xr/oled-glyph-studio/releases/tag/v0.4.0
[0.3.0]: https://github.com/silen-xr/oled-glyph-studio/releases/tag/v0.3.0
[0.2.0]: https://github.com/silen-xr/oled-glyph-studio/releases/tag/v0.2.0
[0.1.0]: https://github.com/silen-xr/oled-glyph-studio/releases/tag/v0.1.0