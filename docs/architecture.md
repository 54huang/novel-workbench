# 架构与实现说明

## 三层

| 层 | 在哪里 | 作用 |
|---|---|---|
| 种子 | `assets/seed/` | 初始化后写进项目的全部文件：契约、资料库骨架、模板、脚本、适配 |
| 核心 | `lib/scaffold.js`、`lib/prompt.js` | 初始化 / 续完 / 修复 / 安全闸；项目级提示词 |
| 入口 | `bin/novel-workbench.mjs`、`index.js` | 通用 CLI；DSH Host 插件（工具、命令、system prompt 注入） |

通用用户在 CLI 或任何能读写文件的 AI；DSH 用户额外获得 `/novel-init` 与自动约束注入。
模板、契约、审读脚本本身不依赖 DSH。

## 初始化后的目录（1.1 起）

```
我的小说/
  README.md     给作者的上手说明
  设定集.html    从 资料库/ 生成的阅读版设定集（自动生成）
  资料库/        唯一事实源：类型、基调、设定、世界观、人物、时间线、大纲
  正文/          作者的正文
  工作台内部/     其余全部：契约、模板、脚本、试写、研究、发布、质检、变更提案、适配、README
  AGENTS.md      AI 入口（根目录，DSH 等会自动读）
  .novel/workbench.json   manifest
```

作者每天只看 `README.md`、`设定集.html`、`资料库/`、`正文/`。
根目录不放厂商专用适配文件；它们收在 `工作台内部/适配/claude|gemini|cursor|copilot/`，要用时按该目录的 README 复制到工具会读的位置。

## 初始化状态机

`lib/scaffold.js` 的 `initNovelProject({ root, title, allowNonEmpty, repair })` 只做文件层操作，不依赖 DSH：

| 状态 | 何时 | 是否写文件 |
|---|---|---|
| `initialized` | 空目录；或仅含与种子逐字节一致的残留（中断续完）；或 `allowNonEmpty` 且无冲突 | 写缺失种子 + manifest + 设定集.html |
| `already-initialized` | 有 manifest 且种子文件齐全 | 不写 |
| `blocked-nonempty` | 目录非空、无 manifest、非残留、未给 `allowNonEmpty` | 不写 |
| `blocked-conflict` | 存在种子同名但内容不同的文件（即使 `allowNonEmpty`） | 不写 |
| `needs-repair` | 有 manifest 但缺种子文件（未给 `repair`） | 不写 |
| `repaired` | `repair: true` 后只补缺失的种子 → 完整 | 只写缺失 |

安全不变量：

1. 只写缺失文件；写入种子回滚点之前不会覆盖任何已有文件。
2. manifest 存在但缺文件时绝不谎称完整；`buildWorkbenchPrompt` 会注入「初始化不完整」警告。
3. 中断续完只接受**所有已存在种子文件都与种子逐字节一致**的目录。
4. 不联网、不改正文；除写种子外只运行随包自带的 `生成设定集.mjs` 生成 `设定集.html`（失败只记 warning）。
5. 非空目录中若已有 `设定集.html` 且不是种子残留 → 视为冲突，不覆盖；只有可确认是中断残留时才重写。

`manifest` 位于 `.novel/workbench.json`：`schema: novel-workbench/v1`、`name`、`language`、`platforms`（番茄、起点）、
`templateVersion`、`initializedAt`、`localMaster: true`。

## 约束注入（DSH）

- `index.js` 导出 `apply(ctx)`，`inject = ['tools','systemPrompt','workingDirectory','commands']`。
- `ctx.tools.register` → `novel_init`（Host 工具）；`ctx.commands.register` → `/novel-init`（含 `--repair` / `--allow-nonempty`）。
- `ctx.systemPrompt.section({ name: 'novel-workbench:contract', order: 9500, ... })` 在每次组装时根据
  **当前会话工作目录**（及其祖先）找 `.novel/workbench.json`。
  - 不在工作台 → 空文本。
  - 关键文件缺失 → 「初始化不完整」警告（仍保复述门）。
  - 完整 → 项目级强制约束（复述门、谐音容错、正典、诚实、编辑立场、本地母本、模拟试写）。
- 打包为 DSH bundle：`package.json` 的 `dsh.bundle.patch` → `cordis.patch.yml` 的 insert。
  `engines.dsh` 绑定当前运行的 DSH 版本范围。
- 无 Client 资源、无自定义 UI、无外部依赖。

## 通用 AI 适配（无 DSH）

- 根目录 `AGENTS.md` 是完整约束。具体工具的入口指针藏起来了：
  `工作台内部/适配/claude/CLAUDE.md`、`gemini/GEMINI.md`、`cursor/novel-workbench.mdc`、
  `copilot/copilot-instructions.md`。要用对应工具时，按 `工作台内部/适配/README.md` 复制回它认的位置。
- `工作台内部/适配/通用提示词.md` 是可粘贴进聊天 AI 的摘要入口；`工作台内部/适配/README.md` 解释纯聊天界面无文件读写时的限制。
- `bin/novel-workbench.mjs prompt` 打印它。

## 新手引导

- `assets/seed/工作台内部/新手引导.md` 是给 AI 的操作手册：一次只走一步、只问一个问题。
- 触发：作者说「第一次用 / 第一次安装 / 教我如何使用 / 怎么开始」→ `AGENTS.md`、system prompt
  与 `novel_init` 工具说明都会指向它；先按复述确认门确认，再开始。
- 流程：看 `.novel/workbench.json` 是否已初始化 → 带作者打开 `设定集.html` → 一句话故事（填 OUT-001）
  → 主角（CHAR-001）→ 可选世界规矩（WORLD-001）→ 收尾并告诉他「想知道什么直接问」。
- 修改数据后调用 `node 工作台内部/脚本/生成设定集.mjs` 刷新；`设定集.html` 是派生物，不是事实源。

## 资料库状态与优先级

- 状态：`draft` / `proposed` / `canon` / `published` / `retired`。
  `draft` 与 `proposed` 不能当事实，`published` 是冻结的读者已见事实。
- 优先级（写下一章该依据什么）：作者本轮已确认指令 > 已发布正文 > `canon` 最新条目（`supersedes` 链 → `updated`）
  > 确认过的大纲等计划 > 正文草稿 > 工作台内部/研究/推断。
- 新且不冲突的设定：模板 → draft → 总索引 → 作者确认 → canon；改已确认条目或裁决冲突：先 `CHG-…` 提案。

## 脚本

- `assets/seed/工作台内部/脚本/可读性审读.mjs`：只读 `正文/**/*.md`（排除 README/`_*.md`），在内存中切分句段、统计长句、
  长段、对话占比、重复短语等，写 Markdown/JSON 报告到 `工作台内部/质检/`；**不改正文**。无正文 `status: 'no-input'`，`--strict` 退出 1。
- `assets/seed/工作台内部/脚本/项目自查.mjs`：检查必需文件/目录、manifest、资料库 frontmatter、id 前缀与重复、
  状态值、canon 的确认字段。0 错误退出 0。
- 阈值：`工作台内部/脚本/审读配置.json`。
- `assets/seed/工作台内部/脚本/生成设定集.mjs`：读 `资料库/**/*.md`（跳过 README），把每条设定渲染成
  `设定集.html` 中的卡片（状态徽章、搜索、只看已确认、展开详情）；不写资料库。`--watch` 每次 1.2 秒比较 mtime/size 快照，有变化就重生成。
  初始化 & repair 结束后自动调用它。生成器只用 Node 内置模块，无外部请求。
- `assets/seed/工作台内部/脚本/待确认.mjs`：只读列出 `draft` / `proposed` 的设定条目与还没裁定的 `CHG-…` 提案；
  供 AI 在每次动手前提醒作者，`--json` 可供程序使用。
- `lib/settings-watcher.js`：`startSettingsAutoRefresh(root)` 轮询 `资料库/**` 的 mtime/size 快照（默认 700ms），
  一变化就调用 `regenerateSettingsBook(root)`；DSH 插件在每次组装项目级提示时确保该 root 的 watcher 已启动，
  插件卸载时由 `ctx.effect` 清理。CLI 的 `settings --watch` 则用生成器内置的 1.2s 轮询。

## 测试（`npm test`，零依赖）

- `test/scaffold.test.mjs`：种子完整性、初始化、幂等、非空阻止、冲突阻止、中断续完、repair、子目录、
  约束文本（含不完整警告）、自查、审读 JSON、空稿、超长句/重复提醒、命令参数解析、**设定集生成**、
  **watcher 自动刷新**。
- `test/cli.test.mjs`：CLI help/version/init/json/allow-nonempty/repair/check/audit/prompt/settings/pending。
- 测试均在临时目录中运行，不改仓库与已初始化的个人项目。

## 扩展时注意

- 改种子后，对已初始化项目**不会自动覆盖**；需要重新同步或写迁移。
  初始化过的项目可用 `repair` 只补缺失；更新已有契约文本必须由作者确认。
- 新增强制必需文件时同步更新 `工作台内部/脚本/项目自查.mjs` 的 `REQUIRED_FILES`。
- 路径变更要同时更新 `lib/scaffold.js` 的 `ESSENTIAL_FILES`、`lib/prompt.js`、`bin/`、种子内文档与测试里的路径。
- DSH 插件改代码后，需重新 `plugin_manager set_bundle`（重新组合）才能生效。
- 不把个人小说、AI 试写稿、真实平台凭据提交进仓库。
