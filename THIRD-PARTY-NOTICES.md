# 第三方许可声明

MIT 许可证（见根目录 `LICENSE`）仅覆盖本项目原创的代码与文档。下列第三方组件依各自许可授权，**不随 MIT 许可再授权**。

## 1. 内置点阵字体数据 — SIL Open Font License 1.1

| 字体 | 版权行 | 上游仓库 | 仓库内许可原文 |
| --- | --- | --- | --- |
| 方舟像素 10px / 12px（Ark Pixel） | Copyright (c) 2021, TakWolf (https://takwolf.com) | https://github.com/TakWolf/ark-pixel-font | `assets/fonts/ark12-bdf/OFL.txt` |
| 缝合像素 12px（Fusion Pixel） | Copyright (c) 2022, TakWolf (https://takwolf.com) | https://github.com/TakWolf/fusion-pixel-font | `assets/fonts/fusion-OFL.txt` |

说明：

- 仓库内置的 JSON 点阵为上游 BDF 的格式转换，字形数据未作修改。再分发时须保留上述版权行与 OFL 许可原文（随附文本文件即可满足）。
- 方舟像素保留字体名称「方舟像素 / Ark Pixel」（见上游 README 授权说明）；未经书面许可，修改版不得使用保留字体名。缝合像素为拼合字体，其上游组件（美咲フォント、美績点陣體、精品點陣體 7×7 / 9×9、俐方體 11 號、Galmuri 等）均为 OFL-1.1 或兼容 OFL 的许可，明细见上游 README「许可证」一节。
- OFL 要点：字体不得单独出售；可随任何软件捆绑、再分发或出售，但须附版权行与许可；字体及其衍生作品必须继续以 OFL 发布，不得换用其他许可。
- **输出例外**：使用字体产生的输出作品（例如本工具导出、烧录进固件的字模数组与显示画面）不受 OFL 约束。用户可自由使用导出结果，无需开源自己的固件或产品。

## 2. MiSans — 专有许可（仅在线加载）

- 版权：小米公司。许可协议：https://hyperos.mi.com/font-download/MiSans%E5%AD%97%E4%BD%93%E7%9F%A5%E8%AF%86%E4%BA%A7%E6%9D%83%E8%AE%B8%E5%8F%AF%E5%8D%8F%E8%AE%AE.pdf ；官方 FAQ：https://hyperos.mi.com/font/zh/faq/
- 本软件仅经 CDN 在线按需加载原样 MiSans webfont，仓库与安装包**不含** MiSans 字体文件，不改编、不子集化、不单独再分发。
- 许可三条件：保留署名；禁止改编与子集化；禁止单独再分发。署名位置：本 README「字体许可」小节与软件界面状态栏。

## 3. 主要依赖

| 组件 | 许可 |
| --- | --- |
| vue、pinia | MIT |
| opentype.js | MIT |
| vite、@vitejs/plugin-vue、vite-plugin-singlefile | MIT |
| vitest | MIT |
| typescript | Apache-2.0 |
| tauri（桌面壳） | MIT OR Apache-2.0 |

以上均为宽松许可，与本项目 MIT 兼容。二进制再分发时请按各依赖自带 LICENSE 保留相应版权与许可声明。

## 4. 名称与商标

「流沙技术」「OLED 取模台 / 嵌入式OLED取模工具箱」为本项目标识。MiSans、方舟像素、缝合像素等第三方名称仅用于事实描述与署名，不暗示任何权利人对本项目的背书。