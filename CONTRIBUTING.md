# 参与贡献

先谢谢你。这个项目想帮作者把长篇小说写下去，所以它的第一原则是：**不替作者做主，不覆盖作者的东西。**

## 适合的贡献

- 修 bug、补测试。
- 改进模板、契约的表述（让作者更清楚，不强加新流程）。
- 新增或改进通用 AI 适配。
- 提高可读性审读的可解释性（**不要**把它包装成文学评分）。
- 文档、示例、繁体/英文翻译。

## 开发

需要 Node 20 或更新；**零依赖**，不需要 `npm install`。

```bash
git clone https://github.com/54huang/novel-workbench-writers-station.git
cd novel-workbench
npm test
```

也可以直接试 CLI：

```bash
node bin/novel-workbench.mjs init /tmp/novel-demo --title "示例"
```

## 改动哪里

- **初始化后的文件**都在 `assets/seed/`。改它会影响所有新项目；已初始化项目不会自动被覆盖。
- 初始化/安全逻辑在 `lib/scaffold.js`，提示词注入在 `lib/prompt.js`，CLI 在 `bin/`，DSH 插件入口 `index.js`。
- 测试在 `test/`，用临时目录，不要改到真实项目。
- 新加强制文件时，同步更新 `assets/seed/工作台内部/脚本/项目自查.mjs` 的 `REQUIRED_FILES`。

## 不能破坏的约定

1. `init` 绝不覆盖已有文件；非空目录默认先阻止。
2. 缺 manifest 的残留续完只接受「与种子逐字节一致」的文件。
3. 空稿不是审读通过（`--strict` 退出码 1）。
4. 模拟试写稿不被当正文、不自动转正、不自动发布。
5. 没有真实比对证据就不能报「已同步」。
6. 没有外部来源就不编造平台规则。
7. 公开提交里不带个人小说、AI 试写稿、真实作者数据或凭据。

## 提 PR 前

- `npm test` 全部通过。
- 说明改了什么、为什么，以及是否影响已有项目的迁移。
- 工作台内部/契约/规则类改动请附上作者视角的理由：它会让写作更顺，还是只是增加门槛？
- 不要把多个不相关的改动塞进同一个 PR。

有 bug 或想法请开 issue；安全敏感问题不要公开贴细节，先看 [SECURITY.md](SECURITY.md)。

提交即表示你同意你的贡献按本仓库的 [MIT License](LICENSE) 发布。
