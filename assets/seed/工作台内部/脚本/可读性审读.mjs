#!/usr/bin/env node
// 启发式可读性体检：只量文本表面的形状，不判断文学价值，也绝不修改正文。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(SCRIPT_DIR, '..', '..')
const CONFIG_PATH = path.join(SCRIPT_DIR, '审读配置.json')
const DEFAULT_OUT = path.join('工作台内部', '质检', '最近一次审读.md')

const DEFAULT_CONFIG = {
  version: 1,
  include: ['正文/**/*.md'],
  exclude: ['**/README.md', '**/_*.md'],
  thresholds: {
    sentenceLong: 45,
    sentenceVeryLong: 80,
    longSentenceShareMax: 0.25,
    veryLongSentenceCountMax: 0,
    veryLongSentenceShareMax: 0.05,
    paragraphLong: 220,
    paragraphVeryLong: 400,
    longParagraphShareMax: 0.2,
    veryLongParagraphCountMax: 0,
    exclamationPer1000Max: 12,
    ellipsisPer1000Max: 12,
    repeatedGramLength: 5,
    repeatedGramMinCount: 6,
    repeatedOpeningLength: 4,
    repeatedOpeningMinCount: 4,
    duplicateParagraphMinLength: 30,
  },
}

function loadConfig() {
  let raw = {}
  if (fs.existsSync(CONFIG_PATH)) raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
  return {
    version: raw.version ?? DEFAULT_CONFIG.version,
    include: Array.isArray(raw.include) ? raw.include : DEFAULT_CONFIG.include,
    exclude: Array.isArray(raw.exclude) ? raw.exclude : DEFAULT_CONFIG.exclude,
    thresholds: { ...DEFAULT_CONFIG.thresholds, ...(raw.thresholds ?? {}) },
  }
}

function parseArgs(argv) {
  const opts = { json: false, stdout: false, strict: false, out: null, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json') opts.json = true
    else if (a === '--stdout') opts.stdout = true
    else if (a === '--strict') opts.strict = true
    else if (a === '--help' || a === '-h') opts.help = true
    else if (a === '--out') {
      i += 1
      if (i >= argv.length) throw new Error('--out 后面需要一个路径')
      opts.out = argv[i]
    } else throw new Error(`不认识的参数：${a}`)
  }
  return opts
}

function globToRegExp(glob) {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i += 1
        if (glob[i + 1] === '/') { i += 1; re += '(?:.*/)?' } else re += '.*'
      } else re += '[^/]*'
    } else if (c === '?') re += '[^/]'
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp('^' + re + '$')
}

function listCandidateFiles(config) {
  const includes = config.include.map(globToRegExp)
  const excludes = config.exclude.map(globToRegExp)
  const files = []
  const skippedDirs = new Set(['node_modules', '.git', '.novel', 'dsh-novel-workbench', 'novel-workbench', '工作台内部'])
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (skippedDirs.has(entry.name) || entry.name.startsWith('.')) continue
        walk(path.join(dir, entry.name))
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        const rel = path.relative(ROOT, path.join(dir, entry.name)).split(path.sep).join('/')
        if (includes.some(re => re.test(rel)) && !excludes.some(re => re.test(rel))) files.push(rel)
      }
    }
  }
  walk(ROOT)
  return files.sort()
}

function round(n, digits = 1) {
  const p = 10 ** digits
  return Math.round(n * p) / p
}

function countChars(s) {
  return (s.match(/[\p{L}\p{N}]/gu) ?? []).length
}

function median(sorted) {
  if (sorted.length === 0) return 0
  const m = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  return sorted[Math.max(0, idx)]
}

/** 把 markdown 正文切成段落（保留起始行号）。只做温和清理，不改字词。 */
function extractParagraphs(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  let start = 0
  if (lines[0]?.trim() === '---') {
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') { start = i + 1; break }
    }
  }
  const paragraphs = []
  let current = []
  let currentLine = 0
  let fenced = false
  let comment = false
  const flush = () => {
    if (current.length > 0) {
      paragraphs.push({ line: currentLine, text: current.join(' ').replace(/\s+/g, ' ').trim() })
    }
    current = []
    currentLine = 0
  }
  for (let i = start; i < lines.length; i++) {
    let line = lines[i]
    const trimmed = line.trim()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) { fenced = !fenced; flush(); continue }
    if (fenced) continue
    if (comment) { if (line.includes('-->')) comment = false; continue }
    if (line.includes('<!--')) {
      const before = line.slice(0, line.indexOf('<!--'))
      if (!line.includes('-->')) comment = true
      line = before
      if (line.trim() === '') { flush(); continue }
    }
    if (trimmed === '') { flush(); continue }
    if (/^\s{0,3}#{1,6}\s/.test(line)) { flush(); continue }
    if (/^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flush(); continue }
    line = line.replace(/^\s{0,3}>\s?/, '').replace(/^\s*[-*+]\s+/, '').replace(/^\s*\d+[.、)]\s+/, '')
    line = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[`*_~]/g, '')
    if (line.trim() === '') continue
    if (current.length === 0) currentLine = i + 1
    current.push(line.trim())
  }
  flush()
  return paragraphs.filter(p => countChars(p.text) > 0)
}

const SENTENCE_END = new Set(['。', '！', '？', '!', '?', '…'])
const CLOSERS = new Set(['”', '’', '」', '』', '）', ')', '】', '"', "'"])

function splitSentences(text) {
  const out = []
  let cur = ''
  for (let i = 0; i < text.length; i++) {
    cur += text[i]
    if (SENTENCE_END.has(text[i])) {
      while (i + 1 < text.length && (SENTENCE_END.has(text[i + 1]) || CLOSERS.has(text[i + 1]))) {
        cur += text[++i]
      }
      if (cur.trim() !== '') out.push(cur.trim())
      cur = ''
    }
  }
  if (cur.trim() !== '') out.push(cur.trim())
  return out
}

function quotedChars(text) {
  let total = 0
  const re = /“([^”]*)”|「([^」]*)」|『([^』]*)』/g
  let m
  while ((m = re.exec(text)) !== null) {
    total += countChars(m[1] ?? m[2] ?? m[3] ?? '')
  }
  return total
}

function analyzeFile(rel, config) {
  const t = config.thresholds
  const text = fs.readFileSync(path.join(ROOT, ...rel.split('/')), 'utf8')
  const paragraphs = extractParagraphs(text)
  const sentenceRecords = []
  for (const p of paragraphs) {
    for (const s of splitSentences(p.text)) {
      const len = countChars(s)
      if (len > 0) sentenceRecords.push({ len, line: p.line, text: s })
    }
  }
  const chars = countChars(paragraphs.map(p => p.text).join(' '))
  const lengths = sentenceRecords.map(s => s.len).sort((a, b) => a - b)
  const paraLengths = paragraphs.map(p => countChars(p.text))
  const sentenceCount = sentenceRecords.length
  const paragraphCount = paragraphs.length
  const sum = (a) => a.reduce((x, y) => x + y, 0)

  const longSentences = sentenceRecords.filter(s => s.len >= t.sentenceLong)
  const veryLongSentences = sentenceRecords.filter(s => s.len >= t.sentenceVeryLong)
  const longParagraphs = paraLengths.filter(n => n >= t.paragraphLong).length
  const veryLongParagraphs = paraLengths.filter(n => n >= t.paragraphVeryLong).length
  const dialogueChars = paragraphs.reduce((n, p) => n + quotedChars(p.text), 0)
  const dialogueParagraphs = paragraphs.filter(p => /[“”「」『』]/.test(p.text)).length
  const exclamations = (paragraphs.map(p => p.text).join(' ').match(/[!！]/g) ?? []).length
  const ellipses = (paragraphs.map(p => p.text).join(' ').match(/…/g) ?? []).length

  const metrics = {
    file: rel,
    chars,
    sentences: sentenceCount,
    paragraphs: paragraphCount,
    avgSentence: sentenceCount ? round(sum(lengths) / sentenceCount) : 0,
    medianSentence: sentenceCount ? round(median(lengths)) : 0,
    p90Sentence: sentenceCount ? round(percentile(lengths, 90)) : 0,
    longSentences: longSentences.length,
    longSentenceShare: sentenceCount ? round(longSentences.length / sentenceCount, 3) : 0,
    veryLongSentences: veryLongSentences.length,
    veryLongSentenceShare: sentenceCount ? round(veryLongSentences.length / sentenceCount, 3) : 0,
    avgParagraph: paragraphCount ? round(sum(paraLengths) / paragraphCount) : 0,
    maxParagraph: paragraphCount ? Math.max(...paraLengths) : 0,
    longParagraphs,
    longParagraphShare: paragraphCount ? round(longParagraphs / paragraphCount, 3) : 0,
    veryLongParagraphs,
    dialogueShare: chars ? round(dialogueChars / chars, 3) : 0,
    dialogueParagraphShare: paragraphCount ? round(dialogueParagraphs / paragraphCount, 3) : 0,
    exclamationPer1000: chars ? round((exclamations / chars) * 1000, 1) : 0,
    ellipsisPer1000: chars ? round((ellipses / chars) * 1000, 1) : 0,
  }

  const issues = []
  const excerptOf = (s) => (s.length > 46 ? s.slice(0, 46) + '…' : s)

  if (sentenceCount > 0) {
    const veryLongHot = metrics.veryLongSentences > t.veryLongSentenceCountMax
      || metrics.veryLongSentenceShare > t.veryLongSentenceShareMax
    if (veryLongHot) {
      issues.push({ level: '需关注', kind: '长句', message: `≥${t.sentenceVeryLong} 字的超长句 ${metrics.veryLongSentences} 个，占 ${Math.round(metrics.veryLongSentenceShare * 100)}%（上限 ${t.veryLongSentenceCountMax} 个 / ${Math.round(t.veryLongSentenceShareMax * 100)}%）` })
      for (const s of [...veryLongSentences].sort((a, b) => b.len - a.len).slice(0, 5)) {
        issues.push({ level: '需关注', kind: '长句', line: s.line, message: `${s.len} 字长句`, excerpt: excerptOf(s.text) })
      }
    }
    if (metrics.longSentenceShare > t.longSentenceShareMax) {
      issues.push({ level: '留意', kind: '长句', message: `≥${t.sentenceLong} 字的句子占 ${Math.round(metrics.longSentenceShare * 100)}%（阈值 ${Math.round(t.longSentenceShareMax * 100)}%）` })
      for (const s of [...longSentences].sort((a, b) => b.len - a.len).slice(0, 5)) {
        issues.push({ level: '留意', kind: '长句', line: s.line, message: `${s.len} 字`, excerpt: excerptOf(s.text) })
      }
    }
  }

  if (metrics.veryLongParagraphs > t.veryLongParagraphCountMax) {
    issues.push({ level: '需关注', kind: '长段', message: `≥${t.paragraphVeryLong} 字的段落 ${metrics.veryLongParagraphs} 个（最长 ${metrics.maxParagraph} 字）` })
    const longOnes = paragraphs
      .map(p => ({ ...p, len: countChars(p.text) }))
      .filter(p => p.len >= t.paragraphVeryLong)
      .sort((a, b) => b.len - a.len)
      .slice(0, 5)
    for (const p of longOnes) {
      issues.push({ level: '需关注', kind: '长段', line: p.line, message: `${p.len} 字段落`, excerpt: excerptOf(p.text) })
    }
  }
  if (metrics.longParagraphShare > t.longParagraphShareMax) {
    issues.push({ level: '留意', kind: '长段', message: `≥${t.paragraphLong} 字的段落占 ${Math.round(metrics.longParagraphShare * 100)}%（阈值 ${Math.round(t.longParagraphShareMax * 100)}%）` })
  }
  if (metrics.exclamationPer1000 > t.exclamationPer1000Max) {
    issues.push({ level: '留意', kind: '标点', message: `感叹号 ${metrics.exclamationPer1000} 个/千字（阈值 ${t.exclamationPer1000Max}）` })
  }
  if (metrics.ellipsisPer1000 > t.ellipsisPer1000Max) {
    issues.push({ level: '留意', kind: '标点', message: `省略号 ${metrics.ellipsisPer1000} 个/千字（阈值 ${t.ellipsisPer1000Max}）` })
  }

  // 重复短语：只看汉字/字母/数字的连续串，仅作候选，不是罪证。
  const stream = (paragraphs.map(p => p.text).join('').match(/[\p{L}\p{N}]/gu) ?? []).join('')
  const gramLen = Math.max(2, t.repeatedGramLength)
  const gramCounts = new Map()
  for (let i = 0; i + gramLen <= stream.length; i++) {
    const g = stream.slice(i, i + gramLen)
    gramCounts.set(g, (gramCounts.get(g) ?? 0) + 1)
  }
  const repeatedGrams = [...gramCounts.entries()]
    .filter(([, c]) => c >= t.repeatedGramMinCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
  if (repeatedGrams.length > 0) {
    issues.push({ level: '留意', kind: '重复短语候选', message: repeatedGrams.map(([g, c]) => `「${g}」×${c}`).join('；') })
  }
  const openLen = Math.max(2, t.repeatedOpeningLength)
  const openCounts = new Map()
  for (const s of sentenceRecords) {
    const opening = s.text.replace(/^[\s“”"'「」『』（(【\[]+/, '').slice(0, openLen)
    if (opening.length === openLen) openCounts.set(opening, (openCounts.get(opening) ?? 0) + 1)
  }
  const repeatedOpenings = [...openCounts.entries()]
    .filter(([, c]) => c >= t.repeatedOpeningMinCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
  if (repeatedOpenings.length > 0) {
    issues.push({ level: '留意', kind: '重复句首候选', message: repeatedOpenings.map(([g, c]) => `「${g}…」×${c}`).join('；') })
  }

  // 完全相同的长段落：更可能是复制粘贴失误。
  const paraNorm = new Map()
  for (const p of paragraphs) {
    const norm = p.text.replace(/[\s\p{P}]/gu, '')
    if (countChars(norm) >= t.duplicateParagraphMinLength) {
      const arr = paraNorm.get(norm) ?? []
      arr.push(p.line)
      paraNorm.set(norm, arr)
    }
  }
  for (const lines of paraNorm.values()) {
    if (lines.length > 1) {
      issues.push({ level: '需关注', kind: '重复段落', line: lines.join('、'), message: '存在完全相同的长段落（可能是复制粘贴）' })
    }
  }

  return { metrics, issues }
}

function audit(config) {
  const files = listCandidateFiles(config)
  const results = files.map(rel => analyzeFile(rel, config))
  const totalChars = results.reduce((n, r) => n + r.metrics.chars, 0)
  const totalSentences = results.reduce((n, r) => n + r.metrics.sentences, 0)
  const totalLong = results.reduce((n, r) => n + r.metrics.longSentences, 0)
  const totalVeryLong = results.reduce((n, r) => n + r.metrics.veryLongSentences, 0)
  const alertCount = results.reduce((n, r) => n + r.issues.filter(i => i.level === '需关注').length, 0)
  const noticeCount = results.reduce((n, r) => n + r.issues.filter(i => i.level === '留意').length, 0)
  return {
    status: files.length === 0 ? 'no-input' : 'audited',
    generatedAt: new Date().toISOString(),
    root: ROOT,
    thresholds: config.thresholds,
    files,
    results,
    totals: {
      files: files.length,
      chars: totalChars,
      sentences: totalSentences,
      avgSentence: totalSentences ? round(results.reduce((n, r) => n + r.metrics.avgSentence * r.metrics.sentences, 0) / totalSentences) : 0,
      longSentenceShare: totalSentences ? round(totalLong / totalSentences, 3) : 0,
      veryLongSentenceShare: totalSentences ? round(totalVeryLong / totalSentences, 3) : 0,
      alerts: alertCount,
      notices: noticeCount,
    },
  }
}

function renderMarkdown(report) {
  const t = report.thresholds
  const L = []
  L.push('# 可读性审读报告', '')
  L.push(`- 生成时间：${report.generatedAt}`)
  L.push(`- 项目根目录：\`${report.root}\``)
  L.push(`- 口径：只读正文；句子长度按去除标点与空白后的字/数字符计。`)
  L.push('')
  L.push('> 这是启发式体检，不是文学评分。指标提示"值得再看一眼"的地方；改不改、怎么改，由作者和编辑判断。')
  L.push('')
  if (report.results.length === 0) {
    L.push('## 未执行审读：没有找到可审读的正文', '')
    L.push('把章节 `.md` 放进 `正文/`（例如 `正文/第01卷/CH-0001-章名.md`）后再跑；`README.md` 会被排除。')
    L.push('')
    L.push('这不是"通过"：没有正文时 `--strict` 会以退出码 1 结束。')
    L.push('')
    return L.join('\n')
  }
  L.push('## 总览', '')
  L.push(`- 文件：${report.totals.files} 篇；${report.totals.chars} 字；${report.totals.sentences} 句`)
  L.push(`- 需关注项：${report.totals.alerts}；留意项：${report.totals.notices}`)
  L.push(`- 全书：平均句长 ${report.totals.avgSentence} 字；≥${t.sentenceLong} 字长句占比 ${Math.round(report.totals.longSentenceShare * 100)}%；≥${t.sentenceVeryLong} 字占比 ${Math.round(report.totals.veryLongSentenceShare * 100)}%`)
  L.push('')
  L.push('## 逐篇指标', '')
  L.push('| 文件 | 字数 | 句数 | 平均句长 | 长句占比 | 超长句占比 | 平均段长 | 最长段 | 长段占比 | 对话占比 | 感叹号/千字 | 省略号/千字 |')
  L.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
  for (const r of report.results) {
    const m = r.metrics
    L.push(`| ${m.file} | ${m.chars} | ${m.sentences} | ${m.avgSentence} | ${Math.round(m.longSentenceShare * 100)}% | ${Math.round(m.veryLongSentenceShare * 100)}% | ${m.avgParagraph} | ${m.maxParagraph} | ${Math.round(m.longParagraphShare * 100)}% | ${Math.round(m.dialogueShare * 100)}% | ${m.exclamationPer1000} | ${m.ellipsisPer1000} |`)
  }
  L.push('')
  L.push('## 提示与证据', '')
  let anyIssue = false
  for (const r of report.results) {
    if (r.issues.length === 0) continue
    anyIssue = true
    L.push('', `### ${r.metrics.file}`, '')
    for (const issue of r.issues) {
      const line = issue.line !== undefined ? `（第 ${issue.line} 行）` : ''
      L.push(`- 【${issue.level}】${issue.kind}${line}：${issue.message}`)
      if (issue.excerpt !== undefined) L.push(`  > ${issue.excerpt}`)
    }
  }
  if (!anyIssue) L.push('未发现达到当前阈值的提示项。这不等于作品质量已被"验证通过"——只说明这些表面指标在阈值内。')
  L.push('')
  L.push('## 阈值（可在 工作台内部/脚本/审读配置.json 调整）', '')
  L.push(`- 长句 ≥ ${t.sentenceLong} 字（占比阈值 ${Math.round(t.longSentenceShareMax * 100)}%）；超长句 ≥ ${t.sentenceVeryLong} 字（个数上限 ${t.veryLongSentenceCountMax}，占比阈值 ${Math.round(t.veryLongSentenceShareMax * 100)}%）`)
  L.push(`- 长段 ≥ ${t.paragraphLong} 字；超长段 ≥ ${t.paragraphVeryLong} 字（长段占比阈值 ${Math.round(t.longParagraphShareMax * 100)}%）`)
  L.push(`- 感叹号 / 省略号每千字阈值：${t.exclamationPer1000Max} / ${t.ellipsisPer1000Max}`)
  L.push(`- 重复短语候选：${t.repeatedGramLength} 字片段出现 ≥ ${t.repeatedGramMinCount} 次；重复句首：${t.repeatedOpeningLength} 字开头出现 ≥ ${t.repeatedOpeningMinCount} 次`)
  L.push('')
  L.push('> 解释与后续动作见 `工作台内部/契约/质检契约.md`：先说结论 → 给证据 → 给具体改法 → 不把分数当判决。')
  L.push('')
  return L.join('\n')
}

function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (e) {
    console.error(e.message)
    process.exit(2)
  }
  if (opts.help) {
    console.log('用法：node 工作台内部/脚本/可读性审读.mjs [--stdout | --json] [--out <path>] [--strict]')
    return
  }
  let report
  try {
    report = audit(loadConfig())
  } catch (e) {
    console.error('审读失败：' + (e?.stack ?? e))
    process.exit(2)
  }
  if (opts.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n')
  } else {
    const md = renderMarkdown(report)
    if (opts.stdout) {
      process.stdout.write(md)
    } else {
      const outPath = path.resolve(ROOT, opts.out ?? DEFAULT_OUT)
      fs.mkdirSync(path.dirname(outPath), { recursive: true })
      fs.writeFileSync(outPath, md, 'utf8')
      if (report.results.length === 0) {
        console.log(`未执行审读：没有可审读的正文。已将说明写入 ${path.relative(ROOT, outPath)}。`)
      } else {
        console.log(`已写入 ${path.relative(ROOT, outPath)}：${report.results.length} 篇；需关注 ${report.totals.alerts} 项，留意 ${report.totals.notices} 项。`)
      }
    }
  }
  if (opts.strict && (report.results.length === 0 || report.totals.alerts > 0)) process.exitCode = 1
}

main()
