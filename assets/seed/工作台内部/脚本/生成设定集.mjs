#!/usr/bin/env node
// 把 资料库/ 里的设定，整理成给作者看的 设定集.html。
// 只读资料库，只写 设定集.html；不会改任何设定或正文。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(SCRIPT_DIR, '..', '..')
const LIBRARY = path.join(ROOT, '资料库')
const MANIFEST = path.join(ROOT, '.novel', 'workbench.json')
const OUTPUT = path.join(ROOT, '设定集.html')
const WATCH = process.argv.includes('--watch')

const CATEGORIES = [
  {
    key: '类型', slug: 'genre', glyph: '类', title: '类型',
    intro: '写给谁看、写什么路数：频道、题材和目标平台。',
    template: '类型卡.md', folder: '资料库/类型',
    empty: '还没有类型卡。把 工作台内部/模板/类型卡.md 抄到 资料库/类型/ 就行。',
  },
  {
    key: '基调', slug: 'tone', glyph: '调', title: '基调',
    intro: '整本书读起来是什么感觉：句子的呼吸、气氛、说话的方式。',
    template: '基调卡.md', folder: '资料库/基调',
    empty: '还没有基调卡。把 工作台内部/模板/基调卡.md 抄到 资料库/基调/ 就行。',
  },
  {
    key: '设定', slug: 'settings', glyph: '设', title: '设定',
    intro: '具体的规则、地点、组织、物品和术语。',
    template: '设定卡.md', folder: '资料库/设定',
    empty: '还没有具体设定。把 工作台内部/模板/设定卡.md 抄到 资料库/设定/ 就行。',
  },
  {
    key: '世界观', slug: 'world', glyph: '界', title: '世界观',
    intro: '这个世界最基本的道理：什么能做、什么不能做、要付什么代价。',
    template: '世界观卡.md', folder: '资料库/世界观',
    empty: '还没有世界观卡。把 工作台内部/模板/世界观卡.md 抄到 资料库/世界观/ 就行。',
  },
  {
    key: '人物', slug: 'people', glyph: '人', title: '人物',
    intro: '书里的人：他们想要什么、怕什么、说话是什么味道。',
    template: '人物卡.md', folder: '资料库/人物',
    empty: '还没有人物。把 工作台内部/模板/人物卡.md 抄到 资料库/人物/，按 CHAR-001-名字.md 起名。',
  },
  {
    key: '时间线', slug: 'timeline', glyph: '时', title: '时间线',
    intro: '事情发生的先后顺序。像看一条河，从上游读到下游。',
    template: '时间线事件.md', folder: '资料库/时间线',
    empty: '还没有时间线。把 工作台内部/模板/时间线事件.md 抄到 资料库/时间线/，再在 时间线.md 总表里加一行。',
  },
  {
    key: '大纲', slug: 'outline', glyph: '纲', title: '大纲',
    intro: '接下来打算怎么走：总纲、卷纲、章纲和长线伏笔。',
    template: '大纲-章.md', folder: '资料库/大纲',
    empty: '还没有大纲。把 工作台内部/模板/大纲-卷.md 或 大纲-章.md 抄到 资料库/大纲/ 就行。',
  },
]

const STATUS = {
  draft: { label: '草稿', hint: '还在讨论，先别当准' },
  proposed: { label: '待定', hint: '等你拍板' },
  canon: { label: '已确认', hint: '作者定下的设定' },
  published: { label: '已发布', hint: '读者已经看到的事实' },
  retired: { label: '已停用', hint: '只留作记录' },
  none: { label: '未标注', hint: '没有写状态' },
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function inlineMarkdown(text) {
  let s = escapeHtml(text)
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>')
  s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label, href) => {
    if (!/^(https?:|mailto:|#|\.{0,2}\/)/i.test(href)) return label
    return `<a href="${href.replaceAll('"', '%22')}" target="_blank" rel="noreferrer">${label}</a>`
  })
  return s
}

function joinTextLines(lines) {
  let out = ''
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (out && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(line)) out += ' '
    out += line
  }
  return out
}

function isBlockStart(line) {
  return /^\s{0,3}(?:#{1,6}\s|>|\||```|~~~|(?:[-*+]\s)|(?:\d+[.)]\s)|(?:[-*_]\s*){3,}$)/.test(line)
}

function splitRow(line) {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map(cell => cell.trim())
}

/** 一份给作者看的、够用的 Markdown 小渲染器。 */
function markdownToHtml(markdown) {
  const lines = markdown.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)
  const out = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim() === '') { i++; continue }

    if (/^\s*(```|~~~)/.test(line)) {
      i++
      const code = []
      while (i < lines.length && !/^\s*(```|~~~)/.test(lines[i])) code.push(lines[i++])
      if (i < lines.length) i++
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
      continue
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
    if (heading) {
      const level = Math.min(6, heading[1].length + 2)
      out.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`)
      i++
      continue
    }

    if (/^\s{0,3}>\s?/.test(line)) {
      const quoted = []
      while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) quoted.push(lines[i++].replace(/^\s{0,3}>\s?/, ''))
      out.push(`<blockquote>${markdownToHtml(quoted.join('\n'))}</blockquote>`)
      continue
    }

    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const header = splitRow(line)
      i += 2
      const rows = []
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(splitRow(lines[i++]))
      out.push('<div class="table-wrap"><table><thead><tr>'
        + header.map(c => `<th>${inlineMarkdown(c)}</th>`).join('')
        + '</tr></thead><tbody>'
        + rows.map(r => '<tr>' + r.map(c => `<td>${inlineMarkdown(c)}</td>`).join('') + '</tr>').join('')
        + '</tbody></table></div>')
      continue
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*+]\s+/, ''))
      out.push('<ul>' + items.map(x => `<li>${inlineMarkdown(x)}</li>`).join('') + '</ul>')
      continue
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ''))
      out.push('<ol>' + items.map(x => `<li>${inlineMarkdown(x)}</li>`).join('') + '</ol>')
      continue
    }

    if (/^\s{0,3}(?:[-*_]\s*){3,}$/.test(line)) { out.push('<hr>'); i++; continue }

    const para = [line]
    i++
    while (i < lines.length && lines[i].trim() !== '' && !isBlockStart(lines[i])) para.push(lines[i++])
    out.push(`<p>${inlineMarkdown(joinTextLines(para))}</p>`)
  }
  return out.join('\n')
}

function parseFrontmatter(text) {
  const source = text.replace(/^\uFEFF/, '')
  if (!source.startsWith('---')) return { data: {}, body: source }
  const lines = source.split(/\r?\n/)
  let end = -1
  for (let i = 1; i < lines.length; i++) if (lines[i].trim() === '---') { end = i; break }
  if (end < 0) return { data: {}, body: source }
  const data = {}
  for (let i = 1; i < end; i++) {
    const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i])
    if (!m) continue
    let value = m[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    data[m[1]] = value
  }
  return { data, body: lines.slice(end + 1).join('\n') }
}

function parseTags(raw) {
  if (!raw) return []
  return raw.replace(/^\[/, '').replace(/\]$/, '').split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
}

function listMarkdownFiles(dir) {
  if (!fs.existsSync(dir)) return []
  const files = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) files.push(...listMarkdownFiles(full))
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) files.push(full)
  }
  return files.sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
}

function extractLead(body) {
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || /^#{1,6}\s/.test(line) || /^[>|`]/.test(line) || /^[-*+]\s/.test(line)) continue
    const plain = line.replace(/[*_`]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim()
    if (!plain || /^待(?:填|作者填写|定)/.test(plain)) continue
    return plain.length > 110 ? plain.slice(0, 110) + '…' : plain
  }
  return ''
}

function readWorkbenchName() {
  try {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
    if (typeof manifest.name === 'string' && manifest.name.trim() !== '') return manifest.name.trim()
  } catch { /* 还没初始化完：用默认书名 */ }
  return '未命名作品'
}

function collectEntries() {
  const categories = []
  for (const category of CATEGORIES) {
    const dir = path.join(LIBRARY, category.key)
    const entries = []
    for (const file of listMarkdownFiles(dir)) {
      if (path.basename(file) === 'README.md') continue
      const rel = path.relative(ROOT, file).split(path.sep).join('/')
      const raw = fs.readFileSync(file, 'utf8')
      const { data, body } = parseFrontmatter(raw)
      const firstHeading = /^\s*#\s+(.+?)\s*#*\s*$/m.exec(body)
      const nameFromFile = path.basename(file, '.md').replace(/^[A-Z]+-\d+-?/, '')
      const title = (data.title || (firstHeading && firstHeading[1]) || nameFromFile || '未命名').trim()
      const cleanBody = body.replace(/^\s*#\s+[^\n]*(\r?\n|$)/m, '').trim()
      const status = Object.hasOwn(STATUS, data.status) ? data.status : (data.status ? 'none' : 'none')
      entries.push({
        category: category.key,
        file: rel,
        id: data.id || '—',
        title,
        status,
        statusLabel: data.status ? (STATUS[data.status]?.label ?? data.status) : (/时间线\.md$/i.test(file) ? '总表' : '未标注'),
        updated: data.updated && !/^待/.test(data.updated) ? data.updated : '',
        tags: parseTags(data.tags),
        lead: extractLead(cleanBody),
        bodyHtml: markdownToHtml(cleanBody),
      })
    }
    categories.push({ ...category, entries })
  }
  return categories
}

function renderEntry(entry, category) {
  const st = STATUS[entry.status] ?? { label: entry.statusLabel, hint: '' }
  const badgeLabel = entry.statusLabel || st.label
  const tags = entry.tags.length
    ? `<ul class="tags" aria-label="标签">${entry.tags.map(t => `<li>#${escapeHtml(t)}</li>`).join('')}</ul>`
    : ''
  const updated = entry.updated ? `<span class="updated">更新于 ${escapeHtml(entry.updated)}</span>` : ''
  const lead = entry.lead ? `<p class="entry-lead">${escapeHtml(entry.lead)}</p>` : ''
  const openAttr = entry.bodyHtml.length < 800 ? ' open' : ''
  return `<article class="entry" data-entry data-status="${escapeHtml(entry.status)}" data-cat="${category.slug}">
  <div class="entry-top">
    <div class="entry-title">
      <span class="entry-id">${escapeHtml(entry.id)}</span>
      <h3>${escapeHtml(entry.title)}</h3>
    </div>
    <span class="badge" data-status="${escapeHtml(entry.status)}" title="${escapeHtml(st.hint)}">${escapeHtml(badgeLabel)}</span>
  </div>
  ${lead}
  ${tags}
  <details class="entry-details"${openAttr}>
    <summary><span class="when-closed">展开看这一条</span><span class="when-open">收起</span></summary>
    <div class="prose">
      ${entry.bodyHtml || '<p class="blank">这一条还没有写内容。</p>'}
    </div>
    <p class="source-line">想改它：打开 <code>${escapeHtml(entry.file)}</code></p>
  </details>
  ${updated}
</article>`
}

function renderCategory(category, index) {
  const count = category.entries.length
  const cards = category.entries.map(e => renderEntry(e, category)).join('\n')
  return `<section class="category" id="cat-${category.slug}" data-section data-cat="${category.slug}">
  <header class="section-head">
    <span class="glyph" aria-hidden="true">${category.glyph}</span>
    <div>
      <p class="kicker">0${index + 1} · ${count} 张卡片</p>
      <h2>${category.title}</h2>
      <p class="section-intro">${category.intro}</p>
    </div>
  </header>
  ${count === 0
    ? `<div class="empty-box"><p>${category.empty}</p></div>`
    : `<div class="cards">${cards}</div>`}
</section>`
}

const STYLE = `
:root{
  --bg:#f3eee3;--paper:#fffdf7;--paper-2:#fbf6ea;--ink:#27241e;--muted:#756c5d;--line:#d9cdb8;
  --forest:#285447;--forest-deep:#193c33;--gold:#a77635;--soft:#e6efe8;
  --shadow:0 1px 2px rgba(43,34,18,.05),0 12px 36px rgba(43,34,18,.08);
  --serif:"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif;
  --sans:"Microsoft YaHei","PingFang SC","Noto Sans SC","Source Han Sans SC",system-ui,sans-serif;
  --mono:"Cascadia Mono","Consolas","SFMono-Regular",monospace;
}
@media (prefers-color-scheme:dark){
  :root{--bg:#171a18;--paper:#202521;--paper-2:#1b201c;--ink:#efe8da;--muted:#a89e8d;--line:#3c443c;
    --forest:#8bbfae;--forest-deep:#0f2b23;--gold:#d7ad6e;--soft:#273830;
    --shadow:0 1px 2px rgba(0,0,0,.3),0 12px 36px rgba(0,0,0,.25);}
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);line-height:1.75;font-size:16px;
  background-image:radial-gradient(circle at 12% 4%,rgba(167,118,53,.09),transparent 30rem),
    radial-gradient(circle at 90% 20%,rgba(40,84,71,.08),transparent 28rem);}
a{color:inherit}
code{font-family:var(--mono);font-size:.88em;background:var(--paper-2);border:1px solid var(--line);padding:.1em .35em;border-radius:.35em}
[hidden]{display:none!important}
.wrap{width:min(1220px,calc(100% - 48px));margin:0 auto}
.skip{position:absolute;left:-9999px;top:0;background:var(--paper);padding:.6em 1em;z-index:20}
.skip:focus{left:1em;top:1em}

.hero{background:linear-gradient(140deg,var(--forest-deep),#245a4b 60%,#2e6152);color:#f5efe0;
  border-radius:0 0 34px 34px;padding:54px 0 46px;position:relative;overflow:hidden}
.hero::before{content:"";position:absolute;inset:0;opacity:.16;
  background-image:repeating-linear-gradient(115deg,transparent 0 46px,rgba(255,255,255,.22) 46px 47px);pointer-events:none}
.hero-inner{position:relative}
.eyebrow,.kicker{font-size:.76rem;letter-spacing:.22em;text-transform:uppercase;margin:0 0 .3rem;color:var(--muted)}
.hero .eyebrow{color:#d7c8a5}
.hero h1{font-family:var(--serif);font-weight:700;font-size:clamp(2rem,5vw,3.5rem);line-height:1.2;margin:.25em 0 .35em;letter-spacing:.02em}
.hero h1 .hero-sub{display:inline-block;font-size:.45em;font-weight:400;opacity:.62;margin-left:.3em;letter-spacing:.08em}
.hero-line{font-family:var(--serif);font-size:clamp(1rem,2.2vw,1.25rem);margin:0;max-width:38em;color:#ece3ce}
.hero-stats{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
.stat{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:.32em 1.05em;font-size:.9rem;backdrop-filter:blur(3px)}
.stat b{font-family:var(--serif);font-size:1.25em;margin-right:.2em;color:#f8e9c8}
.stamp{margin:18px 0 0;font-size:.78rem;color:#c8d6cf}

.layout{display:grid;grid-template-columns:220px minmax(0,1fr);gap:38px;align-items:start;padding:34px 0 60px}
.sidebar{position:sticky;top:20px;display:flex;flex-direction:column;gap:20px}
.catnav{display:flex;flex-direction:column;gap:2px;border-left:2px solid var(--line);padding-left:14px}
.catnav a{display:flex;justify-content:space-between;align-items:center;text-decoration:none;padding:.35em .4em;border-radius:.45em;font-family:var(--serif);font-size:1.02rem}
.catnav a:hover,.catnav a:focus-visible{background:var(--soft);color:var(--forest)}
.catnav .num{font-family:var(--sans);font-size:.72rem;color:var(--muted)}
.aside-note{border:1px solid var(--line);border-radius:14px;padding:14px 15px;background:var(--paper-2);font-size:.8rem;color:var(--muted)}
.aside-note p{margin:.35em 0}
.legend{list-style:none;margin:.5em 0 0;padding:0;display:flex;flex-direction:column;gap:.35em}
.legend li{display:flex;align-items:center;gap:.45em}

.toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin:0 0 28px;padding-bottom:18px;border-bottom:1px solid var(--line)}
.reminder{margin:0 0 20px;padding:12px 16px;border:1px solid #e0c48a;border-radius:12px;background:#fbefd5;color:#6f4c12;font-size:.9rem}
@media (prefers-color-scheme:dark){.reminder{background:#3a2f1a;border-color:#66512b;color:#f1dca9}}
.toolbar input[type=search]{flex:1 1 260px;min-width:0;font:inherit;font-size:1rem;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:999px;padding:.55em 1.15em;outline:none}
.toolbar input[type=search]:focus{border-color:var(--forest);box-shadow:0 0 0 3px rgba(40,84,71,.14)}
.toolbar label{font-size:.86rem;color:var(--muted);display:inline-flex;align-items:center;gap:.35em;white-space:nowrap}
.toolbar input[type=checkbox]{accent-color:var(--forest)}
.toolbar button{font:inherit;font-size:.82rem;color:var(--forest);background:transparent;border:1px solid var(--line);border-radius:999px;padding:.35em .85em;cursor:pointer}
.toolbar button:hover{background:var(--soft)}
.search-status{margin-left:auto;font-size:.8rem;color:var(--muted);white-space:nowrap}

.category{margin:0 0 46px;scroll-margin-top:24px}
.section-head{display:flex;gap:16px;align-items:flex-start;margin-bottom:18px}
.glyph{flex:0 0 auto;width:52px;height:52px;display:grid;place-items:center;border-radius:16px;background:var(--soft);color:var(--forest);
  font-family:var(--serif);font-size:1.7rem;line-height:1;border:1px solid var(--line)}
[data-cat="tone"] .glyph{background:#f3e9d5;color:#8c6a2e}
[data-cat="genre"] .glyph{background:#f1e3d9;color:#8f4b36}
[data-cat="settings"] .glyph{background:#e5e9f1;color:#4a5f86}
[data-cat="world"] .glyph{background:#e8efe0;color:#456c3e}
[data-cat="people"] .glyph{background:#f5e5da;color:#96532c}
[data-cat="timeline"] .glyph{background:#e9e1f0;color:#695186}
[data-cat="outline"] .glyph{background:#f4e6e6;color:#8c4f4f}
.section-head h2{font-family:var(--serif);font-size:1.9rem;line-height:1.2;margin:.05em 0 .2em;letter-spacing:.04em}
.section-intro{margin:0;color:var(--muted);font-size:.93rem;max-width:52em}
.section-head .kicker{font-size:.68rem;margin-bottom:.55em}

.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(310px,100%),1fr));gap:18px;align-items:start}
.entry{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:20px 20px 16px;box-shadow:var(--shadow);position:relative;overflow:hidden}
.entry::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--line);opacity:.75}
[data-cat="people"] .entry::before{background:#bd7b52}
[data-cat="genre"] .entry::before{background:#b56c52}
[data-cat="world"] .entry::before{background:#6e9567}
[data-cat="settings"] .entry::before{background:#6d82a9}
[data-cat="tone"] .entry::before{background:#bb964d}
[data-cat="timeline"] .entry::before{background:#9377af}
[data-cat="outline"] .entry::before{background:#b37373}
.entry-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:.3em}
.entry-id{display:block;font-family:var(--mono);font-size:.7rem;letter-spacing:.08em;color:var(--muted);margin-bottom:.25em}
.entry h3{font-family:var(--serif);font-size:1.32rem;line-height:1.4;margin:0}
.entry-lead{margin:.45em 0 0;font-size:.88rem;color:var(--muted);border-left:2px solid var(--line);padding-left:.65em}
.tags{list-style:none;display:flex;flex-wrap:wrap;gap:.35em;padding:0;margin:.8em 0 0}
.tags li{font-size:.72rem;border-radius:999px;border:1px solid var(--line);padding:.08em .6em;color:var(--muted);background:var(--paper-2)}
.badge{flex:0 0 auto;display:inline-block;font-size:.72rem;font-weight:600;letter-spacing:.03em;border-radius:999px;padding:.15em .75em;border:1px solid transparent;cursor:help;white-space:nowrap}
.badge[data-status="draft"]{background:#f1ebdf;color:#7b6b54;border-color:#dfd3c0}
.badge[data-status="proposed"]{background:#f7edcf;color:#866019;border-color:#e7d298}
.badge[data-status="canon"]{background:#dcebe0;color:#215b3b;border-color:#b7d2be}
.badge[data-status="published"]{background:#dbe7f4;color:#274e7c;border-color:#b5cce4}
.badge[data-status="retired"]{background:#e8e1e6;color:#6d5965;border-color:#cfc2c8}
.badge[data-status="none"]{background:var(--paper-2);color:var(--muted);border-color:var(--line)}
.entry-details{margin-top:.75em;border-top:1px dashed var(--line);padding-top:.5em}
.entry-details summary{cursor:pointer;list-style:none;font-size:.82rem;color:var(--forest);user-select:none;width:max-content;border-bottom:1px dotted currentColor}
.entry-details summary::-webkit-details-marker{display:none}
.entry-details .when-open{display:none}
.entry-details[open] .when-open{display:inline}
.entry-details[open] .when-closed{display:none}
.prose{margin-top:.6em;font-size:.95rem;overflow-wrap:anywhere}
.prose h4,.prose h5,.prose h6{font-family:var(--serif);margin:1em 0 .35em;line-height:1.45}
.prose h4{font-size:1.06rem}.prose h5{font-size:.98rem}.prose h6{font-size:.92rem;color:var(--muted)}
.prose p{margin:.45em 0}
.prose ul,.prose ol{margin:.4em 0;padding-left:1.35em}
.prose li{margin:.18em 0}
.prose blockquote{margin:.6em 0;padding:.15em .9em;border-left:3px solid var(--gold);background:var(--paper-2);border-radius:0 8px 8px 0;color:var(--muted);font-size:.9em}
.prose blockquote p{margin:.4em 0}
.prose table{border-collapse:collapse;width:100%;font-size:.84rem;min-width:420px}
.prose th,.prose td{border-bottom:1px solid var(--line);padding:.35em .55em;text-align:left;vertical-align:top}
.prose th{background:var(--paper-2);font-weight:600}
.table-wrap{overflow-x:auto;margin:.6em 0;border:1px solid var(--line);border-radius:10px}
.prose code{white-space:pre-wrap}
.prose pre{overflow-x:auto;padding:.7em;background:var(--paper-2);border:1px solid var(--line);border-radius:8px}
.prose hr{border:0;border-top:1px solid var(--line);margin:1em 0}
.blank{color:var(--muted);font-style:italic}
.source-line{margin:.9em 0 0;font-size:.72rem;color:var(--muted)}
.updated{display:block;margin-top:.65em;font-size:.7rem;color:var(--muted);text-align:right}

.empty-box{border:1px dashed var(--line);border-radius:16px;padding:22px 24px;background:var(--paper-2);color:var(--muted);font-size:.9rem}
.empty-box p{margin:0}

.guide{border-top:2px solid var(--line);padding-top:26px;margin-top:50px}
.guide h2{font-family:var(--serif);font-size:1.6rem;margin:.1em 0 .4em}
.guide-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}
.guide-card{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:16px 18px}
.guide-card h3{font-family:var(--serif);font-size:1.05rem;margin:.1em 0 .3em}
.guide-card p{font-size:.86rem;color:var(--muted);margin:.3em 0}
.foot{margin:44px 0 0;padding-top:18px;border-top:1px solid var(--line);font-size:.78rem;color:var(--muted)}

@media (max-width:880px){
  .wrap{width:min(100% - 30px,1220px)}
  .layout{grid-template-columns:1fr;gap:24px;padding-top:24px}
  .sidebar{position:static;order:0}
  .catnav{flex-direction:row;flex-wrap:wrap;border-left:0;padding-left:0;gap:4px}
  .catnav a{gap:.45em;padding:.3em .65em;border:1px solid var(--line);border-radius:999px}
  .aside-note{display:none}
  .hero{padding:36px 0 32px;border-radius:0 0 24px 24px}
  .section-head h2{font-size:1.6rem}
  .search-status{margin-left:0}
  .toolbar input[type=search]{flex-basis:100%}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media print{.toolbar,.skip{display:none}.layout{display:block}.hero{border-radius:0;background:#1c473b!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.entry{break-inside:avoid;box-shadow:none}.entry-details{display:block}.sidebar{display:none}}
`

const SCRIPT = `
(() => {
  const cards = Array.from(document.querySelectorAll('[data-entry]'));
  const sections = Array.from(document.querySelectorAll('[data-section]'));
  const search = document.getElementById('search');
  const onlyConfirmed = document.getElementById('only-confirmed');
  const statusLine = document.getElementById('search-status');
  const expand = document.getElementById('expand-all');
  const collapse = document.getElementById('collapse-all');
  const CONFIRMED = new Set(['canon', 'published']);

  function apply() {
    const query = search.value.trim().toLowerCase();
    const only = onlyConfirmed.checked;
    let shown = 0;
    for (const card of cards) {
      const haystack = card.textContent.toLowerCase();
      const matchText = !query || haystack.includes(query);
      const matchStatus = !only || CONFIRMED.has(card.dataset.status || '');
      const ok = matchText && matchStatus;
      card.hidden = !ok;
      if (ok) shown += 1;
      if (query && ok) {
        const details = card.querySelector('details');
        if (details) details.open = true;
      }
    }
    for (const section of sections) {
      const any = section.querySelector('[data-entry]:not([hidden])');
      section.hidden = (query !== '' || only) && !any;
    }
    statusLine.textContent = (query !== '' || only) ? (shown === 0 ? '没有找到相关的设定' : '找到 ' + shown + ' 条') : '';
  }
  search.addEventListener('input', apply);
  onlyConfirmed.addEventListener('change', apply);
  expand.addEventListener('click', () => cards.forEach(card => { const d = card.querySelector('details'); if (d) d.open = true; }));
  collapse.addEventListener('click', () => cards.forEach(card => { const d = card.querySelector('details'); if (d) d.open = false; }));
  apply();
})();
`

function generate() {
  const name = readWorkbenchName()
  const categories = collectEntries()
  const entries = categories.flatMap(c => c.entries)
  const confirmed = entries.filter(e => e.status === 'canon' || e.status === 'published').length
  const draftCount = entries.filter(e => e.status === 'draft' || e.status === 'proposed').length
  const reminder = draftCount > 0
    ? `<div class="reminder">还有 <strong>${draftCount}</strong> 条设定是草稿，还没经你确认。确认之前，先别把它们当成准。<br>可以跟你的 AI 说「还有什么要我确认的？」——它会一条条念给你听。</div>`
    : ''
  const generatedAt = (() => {
    const d = new Date()
    const p = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
  })()

  const nav = categories.map(c =>
    `<a href="#cat-${c.slug}"><span>${c.title}</span><span class="num">${c.entries.length}</span></a>`).join('\n')
  const sections = categories.map(renderCategory).join('\n')
  const totalText = entries.length === 0
    ? '这本设定集还是空的——从往 <code>资料库/</code> 加第一张卡开始吧'
    : `目前有 ${entries.length} 条设定`
  const confirmText = confirmed > 0
    ? `其中 ${confirmed} 条已经作者确认`
    : (entries.length > 0 ? '还没有作者确认过的设定——现在的卡片都是草稿' : '')

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>《${escapeHtml(name)}》· 设定集</title>
<style>${STYLE}</style>
</head>
<body>
<a class="skip" href="#main">跳到设定内容</a>
<header class="hero">
  <div class="wrap hero-inner">
    <p class="eyebrow">小说工作台 · 设定集</p>
    <h1>《${escapeHtml(name)}》<span class="hero-sub">的设定集</span></h1>
    <p class="hero-line">人物、世界、规矩和故事的下一步，都在这一页。<br>它只是个方便阅读的版本——真正要改的地方是 <code>资料库/</code>。</p>
    <div class="hero-stats">
      <span class="stat"><b>${entries.length}</b>条设定</span>
      <span class="stat"><b>${confirmed}</b>条已确认</span>
      <span class="stat"><b>${draftCount}</b>条草稿</span>
    </div>
    <p class="stamp">生成于 ${generatedAt} · ${escapeHtml(confirmText || totalText)}</p>
  </div>
</header>
<div class="wrap layout">
  <aside class="sidebar">
    <nav class="catnav" aria-label="设定分类">
      ${nav}
    </nav>
    <div class="aside-note">
      <p class="kicker">卡片上的小圆标</p>
      <ul class="legend">
        <li><span class="badge" data-status="canon">已确认</span> 作者拍板的设定</li>
        <li><span class="badge" data-status="draft">草稿</span> 还在讨论，先别当准</li>
        <li><span class="badge" data-status="proposed">待定</span> 等你拍板</li>
        <li><span class="badge" data-status="published">已发布</span> 读者已经看到</li>
      </ul>
    </div>
    <div class="aside-note">
      <p class="kicker">怎么刷新</p>
      <p>在 DSH 里，插件会盯着 <code>资料库/</code>，一改就自动刷新这一页。其它工具：改完资料库，运行 <code>node 工作台内部/脚本/生成设定集.mjs</code>，或加 <code>--watch</code>。</p>
    </div>
  </aside>
  <main id="main">
    ${reminder}
    <div class="toolbar">
      <label class="sr-only" for="search" style="position:absolute;left:-9999px">搜设定</label>
      <input id="search" type="search" placeholder="搜人物、地点、设定…" autocomplete="off">
      <label><input id="only-confirmed" type="checkbox"> 只看已确认</label>
      <button id="expand-all" type="button">全部展开</button>
      <button id="collapse-all" type="button">全部收起</button>
      <span id="search-status" class="search-status" role="status" aria-live="polite"></span>
    </div>
    ${sections}
    <section class="guide" aria-labelledby="how-title">
      <p class="kicker">加新内容</p>
      <h2 id="how-title">怎么把新人物、新设定放进来？</h2>
      <div class="guide-grid">
        <div class="guide-card"><h3>1 · 抄一张模板</h3><p>去 <code>工作台内部/模板/</code>，找人物卡或设定卡。</p></div>
        <div class="guide-card"><h3>2 · 放进资料库</h3><p>复制到 <code>资料库/</code> 对应的文件夹，按 <code>CHAR-001-名字.md</code> 这样起名。</p></div>
        <div class="guide-card"><h3>3 · 刷新设定集</h3><p>运行 <code>node 工作台内部/脚本/生成设定集.mjs</code>，再刷新这个页面，新卡片就出现了。</p></div>
      </div>
    </section>
    <p class="foot">这份设定集由 小说工作台 从 <code>资料库/</code> 自动排版生成 · 只读 · 改设定请改资料库 · 生成时间 ${generatedAt}</p>
  </main>
</div>
<script>${SCRIPT}</script>
</body>
</html>
`
  fs.writeFileSync(OUTPUT, html, 'utf8')
  return { entries: entries.length, confirmed, file: path.basename(OUTPUT) }
}

function snapshot() {
  const rows = []
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.isFile() && (e.name.endsWith('.md') || e.name.endsWith('.json'))) {
        const s = fs.statSync(p)
        rows.push([path.relative(ROOT, p), s.mtimeMs, s.size])
      }
    }
  }
  walk(LIBRARY)
  try { const s = fs.statSync(MANIFEST); rows.push([MANIFEST, s.mtimeMs, s.size]) } catch {}
  return JSON.stringify(rows.sort((a, b) => String(a[0]).localeCompare(String(b[0]))))
}

if (WATCH) {
  console.log('正在盯着 资料库/ —— 一有改动就刷新 设定集.html。按 Ctrl+C 停止。')
  console.log('第一次：', JSON.stringify(generate()))
  let previous = snapshot()
  const timer = setInterval(() => {
    const current = snapshot()
    if (current !== previous) {
      previous = current
      try {
        console.log('资料库变了，已刷新 设定集.html', JSON.stringify(generate()))
      } catch (e) {
        console.error('生成设定集失败：', e?.message ?? e)
      }
    }
  }, 1200)
  const stop = () => { clearInterval(timer); process.exit(0) }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
} else {
  try {
    const result = generate()
    console.log(`已生成 ${result.file}：${result.entries} 条设定，其中 ${result.confirmed} 条已确认。`)
  } catch (e) {
    console.error('生成设定集失败：' + (e?.stack ?? e))
    process.exitCode = 1
  }
}
