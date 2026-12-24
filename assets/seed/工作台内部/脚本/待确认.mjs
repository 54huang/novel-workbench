#!/usr/bin/env node
// 检查：资料库里还有哪些设定是草稿/待定，以及还有哪些变更提案没被作者拍板。
// 只读，不改任何文件。给 AI 在每次动手前跑一下，也方便作者问「还有啥要确认」。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const LIBRARY = path.join(ROOT, '资料库')
const PROPOSALS = path.join(ROOT, '工作台内部', '变更提案')
const LABEL = { draft: '草稿', proposed: '待定', canon: '已确认', published: '已发布', retired: '已停用' }
const ARGS = new Set(process.argv.slice(2))
const JSON_OUT = ARGS.has('--json')

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full, out)
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md') && e.name !== 'README.md') out.push(full)
  }
  return out
}

function frontmatter(text) {
  const source = text.replace(/^\uFEFF/, '')
  if (!source.startsWith('---')) return {}
  const lines = source.split(/\r?\n/)
  const data = {}
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') break
    const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i])
    if (m) data[m[1]] = m[2].trim().replace(/^(['"]).*\1$/, '')
  }
  return data
}

function displayTitle(rel, data) {
  return data.title || data.id || path.basename(rel, '.md')
}

const pendingEntries = []
for (const file of walk(LIBRARY)) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  if (rel === '资料库/总索引.md') continue
  const data = frontmatter(fs.readFileSync(file, 'utf8'))
  const status = data.status
  if (status === 'draft' || status === 'proposed') {
    pendingEntries.push({
      kind: 'setting',
      id: data.id || '',
      title: data.title || path.basename(rel, '.md'),
      status,
      file: rel,
    })
  }
}

const pendingProposals = []
for (const file of walk(PROPOSALS)) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  const data = frontmatter(fs.readFileSync(file, 'utf8'))
  if (data.status === 'proposed') {
    pendingProposals.push({
      kind: 'proposal',
      id: data.id || '',
      title: data.title || path.basename(rel, '.md'),
      status: 'proposed',
      file: rel,
    })
  }
}

if (JSON_OUT) {
  process.stdout.write(JSON.stringify({ settings: pendingEntries, proposals: pendingProposals }, null, 2) + '\n')
  process.exit(0)
}

console.log('还没确认的事')
console.log('================')
if (pendingEntries.length === 0 && pendingProposals.length === 0) {
  console.log('目前没有待确认的草稿或提案。')
} else {
  console.log('给 AI：每次开始做事之前，先用一句人话提醒作者——下面这些还不是正式设定。')
  console.log('       只要还没确认（或作者没说“先放着”），下次动手前还要再提；不要拿沉默当同意。')
  console.log('')
  if (pendingEntries.length > 0) {
    console.log(`还在草稿/待定的设定：${pendingEntries.length} 条`)
    for (const e of pendingEntries) console.log(`  · ${displayTitle(e.file, e)}（${LABEL[e.status]}）  ${e.file}`)
  }
  if (pendingProposals.length > 0) {
    console.log('')
    console.log(`等作者拍板的变更提案：${pendingProposals.length} 份`)
    for (const p of pendingProposals) console.log(`  · ${p.title}  ${p.file}`)
  }
  console.log('')
  console.log('问作者：这些要现在确认，还是先放着？（作者说“先放着”也要记住，以后相关时再提醒。）')
}

