# novel-workbench

[![tests](https://github.com/54huang/novel-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/54huang/novel-workbench/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A workbench initialization kit for novelists.** It turns scattered notes into a maintainable writing project:
canon library, characters, world, timeline, outlines, templates, readability checks, update ledgers and
AI-collaboration contracts.

> **Authors write. Tools and AI assistants help organize and review.**
> AI may produce a clearly-labelled *simulation draft* at the author's request to rehearse a plot and expose gaps,
> but it is a reference — never the manuscript, never auto-promoted, never auto-published.

[中文 README](README.md) · [Author workflow (zh)](docs/author-workflow.md) · [Architecture (zh)](docs/architecture.md)

## Quick start

### 1. Universal CLI — any AI, Node 20+

```bash
git clone https://github.com/54huang/novel-workbench.git
cd novel-workbench
node bin/novel-workbench.mjs init ../my-novel --title "My Novel"
# optional: npm install -g . && novel-workbench init ../my-novel
```

`init` only accepts an empty directory by default and never overwrites existing files.
A non-empty directory returns `blocked-nonempty`; `--allow-nonempty` is the explicit opt-in and still refuses
conflicting files. `repair` fills only missing starter files.

Then open the project folder in **any** file-capable AI (DSH, Claude Code, Codex, Cursor, Gemini CLI…).
It will read `AGENTS.md` or one of the adapters (`CLAUDE.md`, `GEMINI.md`,
`.cursor/rules/novel-workbench.mdc`, `.github/copilot-instructions.md`).
For plain chat UIs, paste `适配/通用提示词.md` (portable prompt) and the relevant files.
The workbench is plain Markdown + JSON + Node scripts; it is not tied to a vendor.

### 2. Optional DSH plugin

This repository is also a DeepSeek Harness bundle (`dsh.bundle.patch`). Add this directory in DSH
**Plugins** (or use `plugin_manager`'s `install_bundle`).

- `/novel-init [title]` in chat, or the `novel_init` tool from an agent.
- Inside an initialized project, sessions receive a project-level system prompt with the restate-first gate,
  homophone tolerance, canon priority, honesty rules and simulation-draft boundary.
- Safety: `blocked-nonempty`, `blocked-conflict`, `needs-repair`; `/novel-init --repair` only fills missing files.

## What you get

`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/...`, `.github/copilot-instructions.md` adapters;
`契约/` contracts; `资料库/` library (tone, settings, world, characters, timeline, outline);
`模板/` templates; `正文/` manuscript; `试写/` simulation drafts (not manuscript); `变更提案/` change proposals;
`研究/` style research; `发布/` platform ledgers; `质检/` audit reports; `脚本/` zero-dependency scripts;
`适配/` any-AI usage guide; `.novel/workbench.json` manifest.

## Core rules

1. **Restate-first gate** — for every new instruction, restate what you understood and stop; wait for explicit confirmation before acting.
2. **Voice / homophone tolerance (hard rule)** — input is mostly voice transcription. If literal text is nonsensical or
   conflicts with context, interpret by pinyin + context (homophones, near-homophones, tone differences,
   retroflex/palatal or front/back nasal confusions, polyphones), and write “literal → my reading (why)” in the restatement.
   This applies **only to understanding instructions**: names, terms, quotes and manuscript wording keep the author's literal spelling.
3. **Canon has status and priority** — author-confirmed instruction this round > published manuscript >
   latest `canon` entry > plan/outline > draft. `draft`/`proposed`/`retired` are not facts.
   New non-conflicting settings: template → draft → index → author confirms → canon. Changing canon or resolving a conflict needs a `CHG-…` proposal.
4. **Simulation draft ≠ manuscript** — AI may write a *simulation draft* at the author's explicit request.
   Store it in `试写/SIM-…`, label it 【模拟试写稿 · 非正文】, never put it in `正文/` or treat it as canon.
   Deliver a “reading diagnosis” of gaps, and tell the author to use the outline's logic, plot direction and pacing
   for their own writing. Only an explicit author instruction may promote or publish it.
5. **Honesty** — say you don't know; cite sources and dates; never invent canon, quotes or platform rules.
6. **Editorial stance** — agree or disagree with reasons, costs and alternatives; grade `【硬伤】` / `【建议】` / `【口味】`.
7. **Local copy is the master** — no “verified in sync” claim without a real comparison; stop and report on mismatches.

## CLI

```bash
novel-workbench init [dir] [--title NAME] [--allow-nonempty] [--json]
novel-workbench repair [dir]
novel-workbench check [dir]
novel-workbench audit [dir] [--stdout|--json|--strict|--out PATH]
novel-workbench prompt [dir]
```

Exit codes: `0` success/audited; `1` blocked/needs-repair/not audited (empty manuscript is **not** a pass),
or `--strict` found 「需关注」 items; `2` usage/runtime error.

## Honest limits

- No browser MCP configuration, no auto-publishing or automatic platform sync in this release; those are contracts and ledgers only.
- Without real browser tools, a sync status can only be `unknown`.
- This repository contains no personal novel text, no AI simulation drafts and no real writers' data.
- The DSH plugin is host-only (tool, command, system prompt injection); UI rendering is not exercised by CI.

## Development

```bash
npm test
```

No dependencies; Node 20+. 19 tests cover the seed tree, init/idempotency, non-empty guard, conflict refusal,
resume, repair, subdirectory detection, prompt injection text, project check, readability audit, empty-manuscript
behavior, CLI flows.

## License

MIT — see [LICENSE](LICENSE). Contributions welcome: [CONTRIBUTING.md](CONTRIBUTING.md).
