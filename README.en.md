# novel-workbench — a writing workstation for web-fiction authors
[![tests](https://github.com/54huang/novel-workbench-writers-station/actions/workflows/ci.yml/badge.svg)](https://github.com/54huang/novel-workbench-writers-station/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A writing workbench for novelists.** It helps you keep characters, lore, timelines and the next step of your story
in order. It is not an AI that writes novels for you — you stay the author; the tools and your AI assistant help
you organise, review and remember.
Primarily made for Chinese web-fiction authors (Fanqie / Qidian); other long-form writers are welcome too.

[中文 README](README.md) · [Author workflow (zh)](docs/author-workflow.md) · [Why & recommendation (zh)](docs/recommendation.md)

## Fastest start: paste this to your AI

> Fetch https://github.com/54huang/novel-workbench-writers-station locally and set it up for me (install it as a DSH plugin if I use DSH).
> This is my first time — please teach me step by step: initialize my novel workbench, tell me what to look at first,
> what to fill in first, and where to see my setting book.

Any file-capable AI can take it from there (DSH can install this repo as a plugin; other tools just follow the README).
It reads the newcomer guide (`工作台内部/新手引导.md`) and asks **one small question at a time**:
one-sentence story → first character → (optional) one world rule. Then:
**open `设定集.html` to see what you have; just ask the AI where anything is.**

![Preview of the generated setting book — cards for characters, genre, world](docs/preview.png)

## What is it?

One command creates a small, durable writing studio around your novel:

```
my-novel/
  README.md         the guide for you
  设定集.html        a searchable, visual "setting book" you can open in a browser
  资料库/            the home of all your settings (characters, world, rules, timeline, outline…)
  正文/              your manuscript
  工作台内部/        templates, rules, tools and AI helpers — hidden in the back
  AGENTS.md         instructions for AI assistants (you can ignore it)
```

**It is not** an "AI writes a whole novel" tool, a word processor, or a publishing platform.
It never publishes for you, never scrapes platforms, and never edits your manuscript on its own.

## Why is it worth a try?

- **Safe one-command setup.** Everything is created at once; a non-empty folder is never overwritten or scanned silently.
- **No more setting chaos.** Characters, world, rules, tone, timeline and outline each have their home, with simple forms and IDs.
- **A setting book you can actually read.** `设定集.html` turns your library into nice cards.
  Add a new character file under `资料库/人物/` and it appears there. Search, filter “confirmed only”, see draft/canon badges.
- **Built for web fiction.** A type card captures channel (male/female lead), genre and target platform;
  the setting book and AI advice use it. Primarily for Fanqie / Qidian web-fiction authors.
- **Voice-friendly.** Input is mostly dictated. If "人物" comes out as "任务" or a character's name is written with the wrong
  homophone, the AI reasons from pinyin + context, says “literal → what I think you meant”, and waits for your confirmation.
  It never silently changes your names or setting terms.
- **An AI with manners.** It restates first and waits for your go-ahead. It admits uncertainty instead of inventing canon.
  It can disagree like a real editor — conclusion, evidence, cost, alternative — and you still make the call.
- **Rehearse the plot before you write it.** At your request, AI can turn an outline plus your spoken notes into a
  **simulation draft**, exposing gaps. It is always marked as not-manuscript, never lands in `正文/`, is never auto-promoted or auto-published.
- **A paper trail for updates and publishing.** Publication ledgers, local-master rule, discrepancy reports.
- **No vendor lock-in.** Plain text; works with any file-capable AI or a plain chat AI — no need to switch tools.
- **Zero dependencies, local-first.** No installs, no network calls, no auto-publishing. All files stay yours.

## Get started (3 minutes)

Needs Node 20+.

```bash
git clone https://github.com/54huang/novel-workbench-writers-station.git
cd novel-workbench
node bin/novel-workbench.mjs init ../my-novel --title "My Novel"
```

Then:

1. Open `my-novel/设定集.html` in a browser. It may be empty at first — every story starts somewhere.
2. Give the `my-novel/` folder to any file-capable AI and say: *“Read AGENTS.md first — this is my novel’s workbench.”*
3. Add your first character: copy `工作台内部/模板/人物卡.md` to `资料库/人物/CHAR-001-Name.md`, or ask the AI to do
   it with you. Confirm the result; then refresh the setting book:
   `node 工作台内部/脚本/生成设定集.mjs` (add `--watch` to keep refreshing automatically).

## What every part does

You only need `README.md`, `设定集.html`, `资料库/` and `正文/`.

<details>
<summary>What is hidden inside 工作台内部/ (usually you never open this)</summary>

| Where | What it does for you |
|---|---|
| `工作台内部/模板/` | Character card, world card, setting card, tone, timeline, volume/chapter outline, chapter, change proposal, style study, simulation draft. Copy before adding anything. |
| `工作台内部/契约/` | Shared rules: restate-first gate, voice/homophone tolerance, canon priority, editing manners. |
| `工作台内部/脚本/` | Small tools: build the setting book, check the structure, readability audit. |
| `工作台内部/试写/` | AI simulation drafts. Reference only — **not manuscript**, not canon. |
| `工作台内部/变更提案/` | A proposal to change confirmed canon; the author decides. |
| `工作台内部/研究/` | Style research notes — never canon. |
| `工作台内部/发布/` | Fanqie/Qidian publication ledgers and discrepancy reports. |
| `工作台内部/质检/` | Readability reports. |
| `工作台内部/适配/` | Optional notes and prompt for specific AI tools (hidden on purpose — ignore if you don’t know those names). |

</details>

## Rules it lives by

1. Restate first; wait for the author’s explicit confirmation before acting.
2. Understand voice input by sound and context; keep names, terms and quotes exactly as the author wrote them.
3. Settings begin as drafts; confirmed ones are canon. Changing canon needs a proposal.
4. A simulation draft is never the manuscript; only an explicit author instruction may promote or publish it.
5. Say “I don’t know” rather than invent canon, quotes or platform rules.
6. The local files are the master; no verified comparison, no “in sync” claim.

The full contracts live in `工作台内部/契约/`.

## Honest limits

- No promise of signings, readership or sales. It helps you keep the world and updates straight.
- Browser MCP, scraping platform pages and automatic syncing are **not implemented** — only contracts and ledgers exist.
- With no manuscript text, the readability audit reports “not audited”. An empty draft is not a pass.
- The public repository contains no one’s novel, simulation drafts or account data.

## For technical readers

Node 20+, no dependencies. `npm test` (21 tests).
CLI: `novel-workbench init / repair / check / audit / settings / prompt`.
Optional DSH plugin: `/novel-init`, the `novel_init` tool and automatic project-level instructions.
More: [author workflow](docs/author-workflow.md) · [recommendation](docs/recommendation.md) · [architecture](docs/architecture.md) · MIT license.
