#!/usr/bin/env node
// 结构自查：检查工作台关键文件、manifest、资料库 frontmatter / id / 状态。只读，不修改任何文件。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const errors = []
const warnings = []

const REQUIRED_FILES = [
  'AGENTS.md',
  'README.md',
  '工作台内部/契约/README.md',
  '工作台内部/契约/创作宪章.md',
  '工作台内部/契约/协作协议.md',
  '工作台内部/契约/设定契约.md',
  '工作台内部/契约/平台编辑视角.md',
  '工作台内部/契约/文风研究契约.md',
  '工作台内部/契约/发布同步契约.md',
  '工作台内部/契约/质检契约.md',
  '工作台内部/模板/README.md',
  '工作台内部/模板/基调卡.md',
  '工作台内部/模板/类型卡.md',
  '工作台内部/模板/世界观卡.md',
  '工作台内部/模板/设定卡.md',
  '工作台内部/模板/人物卡.md',
  '工作台内部/模板/时间线事件.md',
  '工作台内部/模板/大纲-卷.md',
  '工作台内部/模板/大纲-章.md',
  '工作台内部/模板/章节正文.md',
  '工作台内部/模板/变更提案.md',
  '工作台内部/模板/文风研究.md',
  '工作台内部/模板/模拟试写稿.md',
  '工作台内部/试写/README.md',
  '工作台内部/适配/README.md',
  '工作台内部/适配/通用提示词.md',
  '工作台内部/适配/claude/CLAUDE.md',
  '工作台内部/适配/gemini/GEMINI.md',
  '工作台内部/适配/cursor/novel-workbench.mdc',
  '工作台内部/适配/copilot/copilot-instructions.md',
  '工作台内部/README.md',
  '工作台内部/新手引导.md',
  '资料库/README.md',
  '资料库/总索引.md',
  '资料库/类型/README.md',
  '资料库/类型/TYPE-001-类型.md',
  '资料库/基调/TONE-001-基调.md',
  '资料库/大纲/OUT-001-总纲.md',
  '资料库/时间线/时间线.md',
  '正文/README.md',
  '正文/第01卷/README.md',
  '工作台内部/研究/README.md',
  '工作台内部/研究/参考/来源登记.md',
  '工作台内部/研究/文风/README.md',
  '工作台内部/发布/README.md',
  '工作台内部/发布/番茄/发布台账.md',
  '工作台内部/发布/起点/发布台账.md',
  '工作台内部/发布/差异报告/README.md',
  '工作台内部/质检/README.md',
  '工作台内部/脚本/README.md',
  '工作台内部/脚本/审读配置.json',
  '工作台内部/脚本/可读性审读.mjs',
  '工作台内部/脚本/项目自查.mjs',
  '工作台内部/脚本/生成设定集.mjs',
  '工作台内部/脚本/待确认.mjs',
  '.novel/workbench.json',
]

const REQUIRED_DIRS = [
  '资料库/类型', '资料库/基调', '资料库/设定', '资料库/世界观', '资料库/人物',
  '资料库/时间线', '资料库/大纲', '正文', '工作台内部', '工作台内部/模板', '工作台内部/契约',
  '工作台内部/研究', '工作台内部/发布', '工作台内部/质检', '工作台内部/脚本',
  '工作台内部/变更提案', '工作台内部/试写', '工作台内部/适配',
  '工作台内部/发布/番茄', '工作台内部/发布/起点', '工作台内部/发布/差异报告',
]

const ID_PREFIX_BY_DIR = {
  类型: 'TYPE-', 基调: 'TONE-', 设定: 'SET-', 世界观: 'WORLD-', 人物: 'CHAR-', 时间线: 'TIME-', 大纲: 'OUT-',
}
const ALLOWED_STATUS = new Set(['draft', 'proposed', 'canon', 'published', 'retired'])
const ALLOWED_TYPES = new Set(['genre', 'tone', 'world', 'setting', 'character', 'timeline-event', 'outline-master', 'outline-volume', 'outline-chapter'])
const NO_FRONTMATTER_OK = new Set(['资料库/总索引.md', '资料库/时间线/时间线.md'])

function posix(p) { return p.split(path.sep).join('/') }

function parseFrontmatter(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return null
  let end = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') { end = i; break }
  }
  if (end < 0) return { __error: 'frontmatter 没有闭合的 ---' }
  const data = {}
  for (let i = 1; i < end; i++) {
    const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i])
    if (m === null) continue
    let v = m[2].trim()
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1)
    data[m[1]] = v
  }
  return data
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walkFiles(full, out)
    else if (e.isFile()) out.push(full)
  }
  return out
}

function main() {
  // 1) 必查文件与目录
  for (const rel of REQUIRED_FILES) {
    let ok = false
    try { ok = fs.statSync(path.join(ROOT, rel)).isFile() } catch {}
    if (!ok) errors.push(`缺少必需文件：${rel}`)
    else if (rel !== '.novel/workbench.json' && fs.statSync(path.join(ROOT, rel)).size === 0) {
      warnings.push(`文件为空：${rel}`)
    }
  }
  for (const rel of REQUIRED_DIRS) {
    let ok = false
    try { ok = fs.statSync(path.join(ROOT, rel)).isDirectory() } catch {}
    if (!ok) errors.push(`缺少必需目录：${rel}`)
  }

  // 2) manifest
  let manifest
  const manifestPath = path.join(ROOT, '.novel', 'workbench.json')
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      if (manifest.schema !== 'novel-workbench/v1') errors.push('workbench.json：schema 不是 novel-workbench/v1')
      if (typeof manifest.name !== 'string' || manifest.name.trim() === '') errors.push('workbench.json：name 缺失')
      if (!Array.isArray(manifest.platforms)) errors.push('workbench.json：platforms 不是数组')
      else for (const p of ['番茄', '起点']) if (!manifest.platforms.includes(p)) warnings.push(`workbench.json：platforms 里没有「${p}」`)
      if (typeof manifest.templateVersion !== 'string') warnings.push('workbench.json：缺少 templateVersion')
      if (typeof manifest.initializedAt !== 'string' || Number.isNaN(Date.parse(manifest.initializedAt))) {
        warnings.push('workbench.json：initializedAt 不是有效日期')
      }
    } catch (e) {
      errors.push('workbench.json 不是合法 JSON：' + e.message)
    }
  }

  // 3) 项目配置
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, '工作台内部', '脚本', '审读配置.json'), 'utf8'))
    if (!Array.isArray(cfg.include) || cfg.include.length === 0) errors.push('审读配置.json：include 不是非空数组')
    if (cfg.thresholds === null || typeof cfg.thresholds !== 'object') errors.push('审读配置.json：缺少 thresholds 对象')
  } catch (e) {
    errors.push('审读配置.json 无法解析：' + e.message)
  }

  // 4) 资料库条目
  const libRoot = path.join(ROOT, '资料库')
  const allLibFiles = walkFiles(libRoot).map(f => posix(path.relative(ROOT, f)))
  const entries = []
  const ids = new Map()
  const statusCounts = {}
  const indexText = fs.existsSync(path.join(libRoot, '总索引.md'))
    ? fs.readFileSync(path.join(libRoot, '总索引.md'), 'utf8') : ''
  for (const rel of allLibFiles) {
    const base = path.basename(rel)
    if (!rel.endsWith('.md')) continue
    if (base === 'README.md' || NO_FRONTMATTER_OK.has(rel)) continue
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8')
    const fm = parseFrontmatter(text)
    if (fm === null) { errors.push(`条目缺少 frontmatter：${rel}`); continue }
    if (fm.__error !== undefined) { errors.push(`${rel}：${fm.__error}`); continue }
    for (const key of ['id', 'type', 'status', 'updated']) {
      if (!fm[key] || fm[key] === '') errors.push(`${rel}：frontmatter 缺少 ${key}`)
    }
    if (fm.status && !ALLOWED_STATUS.has(fm.status)) errors.push(`${rel}：status「${fm.status}」不在允许值内`)
    if (fm.type && !ALLOWED_TYPES.has(fm.type)) warnings.push(`${rel}：type「${fm.type}」不是已知类型`)
    const folder = rel.split('/')[1]
    const expected = ID_PREFIX_BY_DIR[folder]
    if (expected && fm.id && !fm.id.startsWith(expected)) errors.push(`${rel}：id「${fm.id}」应以 ${expected} 开头`)
    if (fm.id) {
      if (ids.has(fm.id)) errors.push(`id 重复：${fm.id}（${ids.get(fm.id)} 与 ${rel}）`)
      else ids.set(fm.id, rel)
      if (indexText !== '' && !indexText.includes(fm.id)) warnings.push(`${rel}：总索引.md 里没有找到 ${fm.id}`)
    }
    if (fm.status === 'canon' || fm.status === 'published') {
      if (!fm.confirmed_by) errors.push(`${rel}：status=${fm.status} 但缺少 confirmed_by`)
      if (!fm.confirmed_at) errors.push(`${rel}：status=${fm.status} 但缺少 confirmed_at`)
    }
    if (fm.status) statusCounts[fm.status] = (statusCounts[fm.status] ?? 0) + 1
    entries.push(rel)
  }
  if (!statusCounts.canon && entries.length > 0) {
    warnings.push('资料库目前没有任何 status=canon 的条目；所有设定都还是草案。')
  }

  // 5) 输出
  console.log('小说工作台 · 项目自查')
  console.log(`根目录：${ROOT}`)
  if (manifest) console.log(`书名：${manifest.name ?? '（未知）'} · 平台：${(manifest.platforms ?? []).join('、')}`)
  console.log(`必需文件：${REQUIRED_FILES.length} 项；资料库条目：${entries.length} 个`)
  console.log(`条目状态：${Object.entries(statusCounts).map(([k, v]) => `${k}=${v}`).join('，') || '无'}`)
  if (warnings.length > 0) {
    console.log(`\n提醒（${warnings.length}）：`)
    for (const w of warnings) console.log('  - ' + w)
  }
  if (errors.length > 0) {
    console.log(`\n错误（${errors.length}）：`)
    for (const e of errors) console.log('  - ' + e)
    console.log('\n自查未通过。')
    process.exitCode = 1
  } else {
    console.log('\n自查通过：没有发现结构错误。')
  }
}

main()
