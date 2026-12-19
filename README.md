<div align="center">

# 绿构 · EcoSpace

**低碳建筑与生态空间 AI 3D 改造工坊**

面向**第三届青年绿色科技创新大赛**的应用类交互式 3D 绿色建筑与生态庭院改造平台

[![MIT License](https://img.shields.io/badge/license-MIT-emerald.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-09090B.svg)](https://nextjs.org/)
[![Three.js / R3F](https://img.shields.io/badge/3D-Three.js%20%2F%20R3F-059669.svg)](https://threejs.org/)
[![Qwen AI](https://img.shields.io/badge/AI-通义千问%20qwen--plus-2563EB.svg)](https://dashscope.aliyun.com/)

</div>

---

## 项目简介

**绿构 · EcoSpace** 打破传统“纯静态图表大屏”模式，将**交互式 3D 建筑建模、低碳绿色构件一键改造、实时光伏/集雨/固碳测算、通义千问自然语言改图、3D 爆炸分层与 Blender 联动工作流**整合到统一浏览器工作台中，适用于北方农宅零碳改造、双层生态社区驿站与海绵庭院微更新等真实场景。

### 核心特性

- **极简 `shadcn/ui` 浅色建筑工坊界面**：重构首页工作台、3D 编辑器与设置页，采用清晰浅色视觉体系与真实 3D 样板渲染预览。
- **开箱即用 3D 绿色建筑示范样板库**：
  - `北方零碳农家小院（A+ 示范）`：单层农宅 + 屋顶分布式光伏 + 雨水花园 + 防风遮阴林。
  - `双层低碳生态社区模块（多层演示）`：双层公共空间 + 二层生态木露台 + 20 块坡屋顶光伏组件，支持 3D 爆炸分层展示。
  - `待改造老旧农宅（改造前基线）`：C 级原始现状，用于答辩现场点击「一键零碳全套改造」实时演示从 C 级跃升至 A+ 级。
- **一键 3D 绿色构件改造与实时低碳评估**：支持一键或分项生成屋顶光伏阵列、雨水天沟/通风脊/天窗、防风松林与海绵草坪花境（完整支持 `Ctrl+Z` 撤销），并实时联动测算年发电量、年减碳量（tCO₂e）、雨水集蓄量与投资回收期。
- **60FPS 极速渲染模式 + 本地 PBR 贴图服务**：默认关闭 14 层重型后处理与阴影，并自动从本地 `public/material/` 加载真实木地板、深色屋面瓦等 PBR 材质，轻薄本亦可流畅交互；顶部支持一键切换「流畅模式 / 高画质」。
- **原生接入通义千问 AI 设计助手**：支持中文自然语言提出采光、光伏、庭院绿化与室内软装改造建议，并与当前 3D 场景联动。
- **全站 100% 中文化 + Blender / 3D 打印联动**：完整支持导出 `GLB / USDZ / STL / OBJ / IFC`、一键发送至 Blender 精修渲染以及 `3MF / STL` 3D 打印导出。

---

## 界面预览

| 工作台首页与 3D 示范样板 | 3D 流畅模式与真实 PBR 材质 |
| :---: | :---: |
| ![工作台首页](./docs/screenshots/home.png) | ![3D 编辑器](./docs/screenshots/editor-light.png) |

| 双层建筑 3D 爆炸分层视图 | 全中文导出与 Blender 联动设置 |
| :---: | :---: |
| ![3D 爆炸分层](./docs/screenshots/exploded-light.png) | ![导出与设置](./docs/screenshots/settings-zh.png) |

---

## 快速启动

### 1. 环境要求
- Node.js >= 20（或 Bun >= 1.4）

### 2. 配置环境变量
复制 `.env.example` 为 `apps/editor/.env.local`，填入你的阿里云百炼（通义千问）`AI_API_KEY`：

```bash
cp .env.example apps/editor/.env.local
```

### 3. 安装依赖并启动（推荐生产构建，交互最流畅）

```bash
# 安装依赖
bun install

# 构建并启动本地工坊（http://127.0.0.1:3002）
cd apps/editor
bun run next build
bun run next start --hostname 127.0.0.1 --port 3002
```

开发模式可使用：

```bash
cd apps/editor
bun run next dev --hostname 127.0.0.1 --port 3002
```

---

## 开源协议与致谢

本项目采用 [MIT License](./LICENSE) 开源，底层 3D 建筑编辑器与几何引擎基于开源项目 [Aedifex](https://github.com/TangSY/aedifex)（Pascal 架构，MIT License）进行深度二次开发与中文重构，界面设计参考 [shadcn/ui](https://ui.shadcn.com/)。
