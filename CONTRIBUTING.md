# 贡献指南

感谢参与 OLED 取模台。本仓库为 npm workspaces  monorepo：`packages/glyph-core`（零 DOM 取模引擎）、`apps/web`（Vue3 单文件网页）、`apps/desktop`（Tauri 2 薄壳）。

## 环境要求

- Node.js ≥ 18（建议 20 LTS），npm ≥ 9
- 仅改引擎 / 网页：无需 Rust
- 桌面端：Rust stable + Tauri 2 前置依赖
  - Windows：MSVC 构建工具 + WebView2 Runtime
  - Linux：`libwebkit2gtk-4.1-dev`、`build-essential`、`libssl-dev`、`libayatana-appindicator3-dev`、`librsvg2-dev` 等

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm install` | 安装工作区依赖 |
| `npm test` | 引擎 vitest（159 项，含字模金标准对拍） |
| `npm run dev` | Web 开发服务器（localhost:5173） |
| `npm run build` | 单文件 HTML → `apps/web/dist/index.html` |
| `npm run desktop:dev` | Tauri 桌面开发 |
| `npm run desktop:build` | 桌面安装包（NSIS / deb / AppImage） |

Windows 免安装便携版（不走 bundle）：

```powershell
# 先加载 MSVC 环境（路径按本机 VS/BuildTools 安装位置调整）
cmd /c "`"D:\Program Files\VSCode\VC\Auxiliary\Build\vcvars64.bat`" && cd /d E:\oled-glyph-studio\apps\desktop && npx tauri build --no-bundle"
# 产物：apps/desktop/src-tauri/target/release/oled-glyph-studio.exe
```

## 代码约定

- **引擎零 DOM**：`packages/glyph-core` 不得引入浏览器 / Node 专属 API，保证三端逐位一致。
- **改打包 / 栅格化必补测试**：任何 `pack` / `raster` / `layout` 行为变更，必须新增或更新 vitest 用例（期望字节写死为金标准），`npm test` 全绿才可提交。
- **字体红线**：不改内置点阵字形数据与 `assets/fonts/` 的 OFL 原文；MiSans 仅在线加载，禁止把字体文件放进仓库或安装包；改字形再发布须避开保留字体名（见 `THIRD-PARTY-NOTICES.md`）。
- **提交信息**：`type: 中文描述`，type 取 `feat / fix / docs / test / chore / ci / refactor`，例：`docs: README 增加联系与反馈`。
- **界面文案**：白色主调、简洁工具风；不出现与项目无关的机构名称。

## 提交与评审流程

1. fork / 新建分支，改动保持单一主题。
2. 本地 `npm test` 全绿；涉及 UI 时附桌面 + 移动（≤760px）截图。
3. PR 描述写清：动机、改动点、验证方式；取模行为变更必须附「扫描方式 / 位序 / 阴阳码 / 尺寸 / 期望字节 vs 实际字节」。
4. CI（test 门禁 + 双平台构建）通过后方可合并。

## Issue 约定

- 缺陷走 Bug 模板：端与版本、取模参数、复现步骤、期望字节与实际字节缺一不可（字节差异是本类问题唯一可靠证据）。
- 日常用法交流优先飞书话题群（README「联系与反馈」扫码），可追踪的缺陷与建议走 Issues。

## 发布流程（维护者）

1. **同步版本号**（6 处）：根 / `apps/web` / `apps/desktop` / `packages/glyph-core` 的 `package.json`，`apps/desktop/src-tauri/tauri.conf.json` 的 `version`，以及 `apps/desktop/src-tauri/Cargo.toml` 的 `version`。
2. 更新 `CHANGELOG.md`（新增版本条目 + 底部对比链接）。
3. `git tag v0.x.y && git push origin v0.x.y` → 触发 `.github/workflows/build.yml`（test → windows / ubuntu 矩阵）。
4. 下载 CI artifacts 并**一律 ASCII 命名**（GitHub 会清洗中文资产名）：
   - `oled-glyph-studio-<ver>-web.html`
   - `oled-glyph-studio-<ver>-windows-x64-portable.exe`
   - `oled-glyph-studio-<ver>-windows-x64-setup.exe`
   - `oled-glyph-studio-<ver>-linux-x64.deb`
   - `oled-glyph-studio-<ver>-linux-x64.AppImage`
5. 创建 Release，正文含：本版内容、ASCII 资产表、许可节（代码 MIT / 字体 OFL / MiSans 在线）。
6. push main 自动部署 Pages；部署后用原始 HTML 正则计数核验关键标记（渲染摘要会漏按钮文字，不可靠）。

## npm 发包（维护者）

- 包名 `@liushajishu/glyph-core`：作用域对应 npm 组织 `liushajishu`（流沙技术，账号 aaaxr97 下的免费公开组织；`liusha` 一名已被他人占用）。
- CI 自动发布：仓库 Settings → Secrets 添加 `NPM_TOKEN`（bypass-2FA 的 granular token）；推 `v*` 标签触发 `publish-npm.yml`（`npm ci` → `build:core` → `npm publish --access public`）。注意 npm 将于 2027-02-28 收回 bypass-2FA token 的直接发布权限，届时应迁移 Trusted Publishing（OIDC）。
- 本地手动：`npm login --auth-type=web --registry=https://registry.npmjs.org/` → `npm publish -w @liushajishu/glyph-core --access public`（publishConfig 已锁定官方源，不受本机镜像影响）。
- 账号 aaaxr97 已启用 2FA；无 2FA 凭据的发布会进入 staged 待审（包页显示 `0.0.0-stage` 占位），需在 Staged Packages 页批准后才上架。
- 包产物为 `dist/`（ESM + d.ts）；`development` 条件导出 TS 源码供 bundler 开发态使用；根 `postinstall` 会自动 `build:core`，克隆后无需手动预编译。

## 许可

贡献默认以 MIT 并入（见 `LICENSE`）；涉及字体资产的改动遵循 `THIRD-PARTY-NOTICES.md` 的 OFL / 专有许可边界。