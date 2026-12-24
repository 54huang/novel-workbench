# Changelog

本项目的变更记录。格式遵循 Keep a Changelog 的简单写法。

## [1.0.0] — 2026-12-24

首个公开版本。

### 新增

- 一键初始化一个给小说作者用的写作工作台：资料库（基调、设定、世界观、人物、时间线、大纲）、正文、模板、
  契约、变更提案、研究、发布台账、质检、脚本。
- 10 个可抄写模板（人物卡、设定卡、世界观卡、基调卡、时间线事件、卷纲、章纲、章节正文、变更提案、文风研究）
  以及**模拟试写稿模板**。
- 零依赖可读性审读脚本：句长、段长、对话占比、重复短语、标点密度；JSON / Markdown 输出、`--strict`；
  没有正文时是 `no-input` 而非通过。
- 零依赖项目自查脚本：必需文件、manifest、资料库 frontmatter、id 与状态。
- **模拟试写稿 ≠ 正文**流程：`试写/SIM-…`、【模拟试写稿 · 非正文】、读后诊断、只可作者明确指令转正。
- **语音 / 谐音容错**硬约束：按拼音与上下文理解指令；正典专名保持原字面。
- 复述确认门、正典状态与优先级、变更提案、诚实边界、编辑立场、本地母本与发布差异流程。
- 通用 CLI：`novel-workbench init / repair / check / audit / prompt`（Node 20+，无依赖）。
- 可选 DSH 插件：`novel_init` 工具、`/novel-init` 命令、按会话工作目录注入的项目级约束。
- 任意 AI 适配入口：`AGENTS.md`、`CLAUDE.md`、`GEMINI.md`、Cursor rule、Copilot instructions、
  `适配/通用提示词.md`。
- 安全闸：非空目录默认 `blocked-nonempty`、同名冲突 `blocked-conflict`、缺文件 `needs-repair` 与只补缺失的 `repair`。
- 19 项 `node:test` 测试、GitHub Actions CI、Issue/PR 模板。

### 已知边界

- 不包含浏览器 MCP 配置、不自动发布、不自动抓取或同步平台内容；发布同步只有契约、台账与差异报告。
- DSH 插件是 Host-only；插件图标/详情页的实际渲染未在 CI 中验证。
- 公开仓库不包含个人小说、AI 试写稿或真实作者数据。
