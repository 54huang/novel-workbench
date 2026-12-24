# novel-workbench · 小说工作台

[![tests](https://github.com/54huang/novel-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/54huang/novel-workbench/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**给小说作者的写作工作台初始化套件。**  
把散落的设定、人物、时间线、大纲、章节与更新记录，整理成一个能长期维护的工程——**不是 AI 自动写小说机器**。

> 作者动笔；工具和 AI 助手帮忙整理、审读、提醒。AI 可以在作者要求下写一份
> 「**模拟试写稿**」预演剧情、提前看出哪里跳脱，但它是参考，不是正文，不能自动转正，也不能自动发布。

[English README](README.en.md)

## 它解决什么

- 设定越写越多、前后对不上：资料库分区 + 正典状态 + 优先规则。
- 人物、时间线、伏笔一团乱：人物卡、时间线总表、大纲账本。
- 更新没有记录、本地与发布端混在一起：发布台账 + 差异报告 + 本地母本原则。
- 不知道写出来的东西哪里读着累：零依赖的可读性审读脚本（只做启发式体检）。
- AI 助手老爱乱改、乱编、装懂：复述确认门、谐音容错、正典契约、诚实边界。
- 想先用 AI 把剧情"演一遍"看缺什么：**模拟试写稿**流程（参考稿，不是正文）。

## 快速开始

### 方式一：通用 CLI（任意 AI · 只要 Node 20+）

克隆仓库后：

```bash
git clone https://github.com/54huang/novel-workbench.git
cd novel-workbench

node bin/novel-workbench.mjs init ../我的小说 --title "我的书名"
```

也可以 `npm install -g .` 后用 `novel-workbench init ../我的小说`。  
`init` 默认只接受空目录；不覆盖任何已有文件。非空目录会被阻止，需要你明确同意时用 `--allow-nonempty`。

初始化后，**任何能读写这个目录的 AI 都可以用**：

- DSH、Claude Code、Codex、Cursor、Gemini CLI 等：打开项目根目录，它会读 `AGENTS.md` 或对应的适配入口
  （`CLAUDE.md` / `GEMINI.md` / `.cursor/rules/novel-workbench.mdc` / `.github/copilot-instructions.md`）。
- 纯聊天 AI（ChatGPT、Claude 网页等）：把 `适配/通用提示词.md` 粘进对话，再给它相关文件。
  详细做法见 `适配/README.md`。

> 这个工作台是普通 Markdown + JSON + Node 脚本，不绑定任何 AI 厂商。

### 方式二：DSH 插件（可选）

本仓库同时是一个 DeepSeek Harness bundle（`dsh.bundle.patch`）。在 DSH 的 **Plugins** 里添加这个目录安装，或用 `plugin_manager` 的 `install_bundle`。

- 在聊天框输入 `/novel-init`（可带书名：`/novel-init 我的书名`）。
- 代理也可以调用 `novel_init` 工具。
- 初始化后，在项目内的会话会自动收到项目级强制约束（复述确认门、谐音容错、正典优先级等）。
- 安全闸：非空目录默认 `blocked-nonempty` 且不改文件；同名冲突 `blocked-conflict`；缺文件 `needs-repair`，作者确认后 `/novel-init --repair` 只补缺失。

> DSH 插件只是"适配在 DSH 里的开头"。没有 DSH，CLI + 模板 + 契约一样完整可用。

## 初始化会得到什么

```
AGENTS.md                项目级 AI 约束（先读这个）
CLAUDE.md / GEMINI.md    其他 AI 工具的入口（指向 AGENTS.md）
中心思想.md              作品主题罗盘（空白，等作者亲自填）
契约/                    宪章 · 协作协议 · 设定契约 · 平台编辑视角 · 文风 · 同步 · 质检
资料库/                  基调 / 设定 / 世界观 / 人物 / 时间线 / 大纲 + 总索引
模板/                    新增信息先抄的模板（人物卡、设定卡、章纲、模拟试写稿…）
正文/第01卷/             作者的小说正文
试写/                    AI 的模拟试写稿（参考，不是正文）
变更提案/                正典冲突与改动要走 CHG 流程
研究/                    文风研究与外部参考（不是正典）
发布/                    番茄 / 起点的发布台账与差异报告
质检/                    审读报告
脚本/                    零依赖：项目自查 + 可读性审读
适配/                    任意 AI 的接入说明 + 通用提示词
.claude / .cursor / .github 等适配入口
.novel/workbench.json    机器可读清单（schema、书名、平台、模板版本）
```

## 核心规则（写进 `AGENTS.md` 与契约）

1. **复述确认门**：收到作者的新指令，先用「我的复述」说清理解，等作者明确确认后才动手。
2. **语音 / 谐音容错（硬约束）**：我们以语音输入为主。字面不通或与上下文不符时，按**拼音与上下文**找近音理解
   （同音、近音、声调不同、平翘舌、前后鼻音、多音字都算），并在复述里写明「字面：… → 我按发音理解为：…（依据：…）」再等确认。
   **这条只用于理解指令**：正文、人名、地名、设定名、术语、引文按作者写定的字面保留，不因同音擅自改字。
3. **正典有状态、有优先级**：作者本轮确认的明确指令 > 已发布正文 > `canon` 最新条目 > 大纲等计划 > 草稿。
   `draft` / `proposed` / `retired` 不是事实；新且不冲突的设定走「模板 → draft → 总索引 → 作者确认 → canon」，
   改已确认条目或裁决冲突才先写 `CHG-…` 提案。
4. **模拟试写稿 ≠ 正文**：AI 可以按作者要求把大纲与口述串起来“模拟写一遍”，用来发现剧情哪里跳脱、缺什么。
   稿子存 `试写/SIM-…`，醒目标注【模拟试写稿 · 非正文】，不得写进 `正文/` 或当正典。
   交付时要附读后诊断，并提醒作者：参考大纲的逻辑、剧情走向和节奏，**后续由作者自己写**。
   **只有作者明确指出**，才能转正或发布；绝不自动转正、自动发布。
5. **诚实**：不知道就说不知道；外部事实有出处和日期；不编造设定、引文、平台规则。
6. **编辑立场**：有主见、可反驳，但按「结论 → 依据 → 代价 → 替代方案」说；`【硬伤】` / `【建议】` / `【口味】` 分级。
7. **本地是母本**：没有真实比对证据不能说已同步；发现差异先停下报告，不自动发布、不自动改线上。

完整内容见初始化后的 `AGENTS.md` 与 `契约/README.md`。

## 推荐工作流

1. 填 `中心思想.md`（作者亲自）。
2. 用模板建立第一批人物 / 世界观 / 设定，状态先是 `draft`，作者确认才 `canon`。
3. 写大纲（总纲 → 卷纲 → 章纲）。
4. 想让 AI 预演剧情：让 AI 做 **模拟试写** → 读「读后诊断」→ 按缺什么补大纲/设定 → **作者自己写正文**。
5. 写完一章：`node 脚本/项目自查.mjs`、`node 脚本/可读性审读.mjs`（启发式体检，不是文学评分）。
6. 发布：记发布台账；用浏览器 MCP 核实后比对本地与线上，发现差异写报告并停下等作者裁定。

更细的作者流程见 [docs/author-workflow.md](docs/author-workflow.md)。

## CLI

```bash
novel-workbench init [目录] [--title 书名] [--allow-nonempty] [--json]
novel-workbench repair [目录]            # 只补缺失的种子文件
novel-workbench check [目录]             # 运行 脚本/项目自查.mjs
novel-workbench audit [目录] [--stdout|--json|--strict|--out 路径]
novel-workbench prompt [目录]            # 打印可粘贴的通用 AI 提示词
novel-workbench --help | --version
```

- 退出码：`0` 成功 / 已审读；`1` 被安全闸阻止 / needs-repair / 未审读，或 `--strict` 下有「需关注」项；`2` 用法或运行错误。
- 没有正文时 `audit` 是「未审读」：`--strict` 退出码为 1，**空稿不是通过**。

## 安全与边界（诚实说明）

- **不覆盖已有内容**：非空目录默认 `blocked-nonempty`；同名内容不同时 `blocked-conflict`，即使 `--allow-nonempty` 也阻止；
  只有与种子逐字节一致的残留文件才自动续完；`repair` 只补缺失文件。
- **不包含**：浏览器 MCP 配置、自动发布、自动抓取或同步番茄/起点、自动改线上内容。这些只在契约与台账里定了规矩。
- **没有可用浏览器工具时**，同步结论只能是 `未知`；工作台不假装已连接。
- 本仓库**不包含**任何个人小说、AI 试写稿或真实作品数据；公开仓库只放工具、模板、文档与测试。
- 当前版本的 UI 不在本仓库里（DSH 插件是纯 Host 插件：工具、命令、system prompt 注入）。Plugin Manager 的详情页/图标渲染未在 CI 中验证。

## 仓库结构

```
index.js                 DSH Host 插件入口（novel_init / /novel-init / system prompt 注入）
lib/scaffold.js          脚手架核心：初始化、续完、修复、安全检查（无依赖）
lib/prompt.js            项目级约束注入（复述门、谐音容错、正典、模拟试写…）
bin/novel-workbench.mjs  通用 CLI
assets/seed/             真正被写入初始化项目的种子目录（契约、模板、脚本、适配…）
locale/ icon.svg          DSH 插件展示元数据
test/                    node:test 测试（脚手架、CLI、审计、安全闸）
docs/                    作者流程与架构说明
```

## 开发与测试

```bash
npm test
```

无需安装依赖。Node 20+。19 个测试覆盖：种子完整性、首次初始化、幂等、非空目录阻止、冲突不覆盖、
中断续完、缺文件 repair、子目录识别、约束注入文本、自查脚本、可读性审读、空稿与超长句告警、CLI 全流程。

## 贡献 · 安全 · 许可

- 欢迎 issue / PR，见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 行为准则见 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)；安全问题见 [SECURITY.md](SECURITY.md)。
- 变更记录见 [CHANGELOG.md](CHANGELOG.md)。
- **License: MIT** — 可自由使用、修改、再分发（保留版权与许可声明）。

---

**一句话：作者写。工具帮你把世界、人物、时间线、更新和下一次动笔之前的东西理清楚。**
