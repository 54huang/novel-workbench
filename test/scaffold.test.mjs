import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import {
  findWorkbenchRoot,
  initNovelProject,
  listSeedFiles,
  readManifest,
} from '../lib/scaffold.js'
import { buildWorkbenchPrompt } from '../lib/prompt.js'
import { parseInitCommandInput } from '../index.js'

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novel-workbench-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('种子文件覆盖所有关键契约、模板与脚本', () => {
  const files = listSeedFiles()
  assert.ok(files.length > 40, `expected a full seed tree, got ${files.length}`)
  for (const required of [
    'AGENTS.md',
    '中心思想.md',
    '契约/创作宪章.md',
    '契约/协作协议.md',
    '契约/设定契约.md',
    '模板/人物卡.md',
    '模板/章节正文.md',
    '资料库/基调/TONE-001-基调.md',
    '脚本/可读性审读.mjs',
    '脚本/项目自查.mjs',
    '发布/番茄/发布台账.md',
    '发布/起点/发布台账.md',
  ]) {
    assert.ok(files.includes(required), `missing seed: ${required}`)
  }
})

test('首次初始化写入完整骨架与 manifest', (t) => {
  const dir = tempDir(t)
  const result = initNovelProject({ root: dir, title: '测试之书', now: new Date('2026-12-24T00:00:00.000Z') })
  assert.equal(result.status, 'initialized')
  assert.equal(result.name, '测试之书')
  assert.equal(result.skipped.length, 0)
  assert.equal(result.created.length, listSeedFiles().length + 1)
  assert.ok(fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.ok(fs.existsSync(path.join(dir, '资料库/人物/README.md')))
  const manifest = readManifest(dir)
  assert.equal(manifest.schema, 'novel-workbench/v1')
  assert.equal(manifest.name, '测试之书')
  assert.deepEqual(manifest.platforms, ['番茄', '起点'])
  assert.equal(manifest.initializedAt, '2026-12-24T00:00:00.000Z')
  const prompt = buildWorkbenchPrompt(dir)
  assert.match(prompt, /复述确认门/)
  assert.match(prompt, /0\.3\.0|小说工作台/)
  assert.match(prompt, /子代理/)
  assert.match(prompt, /谐音/)
  assert.match(prompt, /模拟试写稿/)
})

test('没有书名的默认初始化也可以用', (t) => {
  const dir = tempDir(t)
  const result = initNovelProject({ root: dir })
  assert.equal(result.name, '未命名作品')
  assert.equal(readManifest(dir).name, '未命名作品')
})

test('重复初始化幂等：不覆盖任何文件、不改书名', (t) => {
  const dir = tempDir(t)
  initNovelProject({ root: dir, title: '原来的书名' })
  const readme = path.join(dir, 'README.md')
  fs.writeFileSync(readme, '作者手写的 README', 'utf8')
  const again = initNovelProject({ root: dir, title: '想换的名字' })
  assert.equal(again.status, 'already-initialized')
  assert.deepEqual(again.created, [])
  assert.equal(again.name, '原来的书名')
  assert.equal(fs.readFileSync(readme, 'utf8'), '作者手写的 README')
})

test('非空目录默认被阻止，不写任何文件；作者明确同意的 allowNonEmpty 才写入且保留原文件', (t) => {
  const dir = tempDir(t)
  const notes = path.join(dir, 'notes.txt')
  fs.writeFileSync(notes, '作者自己的笔记', 'utf8')
  const result = initNovelProject({ root: dir })
  assert.equal(result.status, 'blocked-nonempty')
  assert.ok(!fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.ok(!fs.existsSync(path.join(dir, '.novel', 'workbench.json')))
  assert.ok(result.wouldCreate.includes('AGENTS.md'))
  assert.equal(fs.readFileSync(notes, 'utf8'), '作者自己的笔记')

  const adopted = initNovelProject({ root: dir, allowNonEmpty: true })
  assert.equal(adopted.status, 'initialized')
  assert.ok(fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.equal(fs.readFileSync(notes, 'utf8'), '作者自己的笔记')
})

test('同名冲突即使 allowNonEmpty 也被阻止，绝不覆盖已有内容', (t) => {
  const dir = tempDir(t)
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), '我自己的 AGENTS', 'utf8')
  const result = initNovelProject({ root: dir, allowNonEmpty: true })
  assert.equal(result.status, 'blocked-conflict')
  assert.ok(result.conflicts.includes('AGENTS.md'))
  assert.equal(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'), '我自己的 AGENTS')
  assert.ok(!fs.existsSync(path.join(dir, '.novel', 'workbench.json')))
  assert.ok(!fs.existsSync(path.join(dir, '契约')))
})

test('中断的初始化（无 manifest、种子文件完好）只补缺失文件并续完', (t) => {
  const dir = tempDir(t)
  initNovelProject({ root: dir })
  fs.rmSync(path.join(dir, '.novel', 'workbench.json'))
  fs.rmSync(path.join(dir, '模板', '人物卡.md'))
  const result = initNovelProject({ root: dir })
  assert.equal(result.status, 'initialized')
  assert.equal(result.resumed, true)
  assert.ok(result.created.includes('模板/人物卡.md'))
  assert.ok(fs.existsSync(path.join(dir, '模板', '人物卡.md')))
  assert.ok(fs.existsSync(path.join(dir, '.novel', 'workbench.json')))
})

test('manifest 在但缺文件 → needs-repair；repair 只补缺失，不改已有内容', (t) => {
  const dir = tempDir(t)
  initNovelProject({ root: dir })
  fs.rmSync(path.join(dir, 'AGENTS.md'))
  fs.rmSync(path.join(dir, '契约', '协作协议.md'))
  fs.writeFileSync(path.join(dir, '中心思想.md'), '作者已填写', 'utf8')
  const broken = initNovelProject({ root: dir })
  assert.equal(broken.status, 'needs-repair')
  assert.ok(broken.missing.includes('AGENTS.md'))
  assert.ok(!fs.existsSync(path.join(dir, 'AGENTS.md')))
  const prompt = buildWorkbenchPrompt(dir)
  assert.match(prompt, /初始化不完整/)
  assert.match(prompt, /复述确认门/)

  const repaired = initNovelProject({ root: dir, repair: true })
  assert.equal(repaired.status, 'repaired')
  assert.ok(fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.ok(fs.existsSync(path.join(dir, '契约', '协作协议.md')))
  assert.equal(fs.readFileSync(path.join(dir, '中心思想.md'), 'utf8'), '作者已填写')
  assert.equal(initNovelProject({ root: dir }).status, 'already-initialized')
})

test('从子目录、带尾部分隔符也能找到项目根；外部目录找不到', (t) => {
  const dir = tempDir(t)
  assert.equal(findWorkbenchRoot(dir), undefined)
  assert.equal(buildWorkbenchPrompt(dir), '')
  initNovelProject({ root: dir })
  const nested = path.join(dir, '正文', '第01卷', '更深一层')
  fs.mkdirSync(nested, { recursive: true })
  assert.equal(findWorkbenchRoot(nested), dir)
  assert.ok(buildWorkbenchPrompt(nested).includes(JSON.stringify(dir)))
  assert.ok(buildWorkbenchPrompt(path.join(dir, '正文')).includes('复述确认门'))
  const other = tempDir(t)
  assert.equal(buildWorkbenchPrompt(other), '')
})

test('初始化后的自查脚本通过；审读脚本生成 JSON 与报告', (t) => {
  const dir = tempDir(t)
  initNovelProject({ root: dir })
  const chapter = path.join(dir, '正文', '第01卷', 'CH-0001-雪夜.md')
  fs.writeFileSync(chapter, [
    '---',
    'id: CH-0001',
    'type: chapter',
    'title: 第1章 雪夜',
    'status: draft',
    'volume: 1',
    'chapter: 1',
    'updated: 2026-12-24',
    '---',
    '',
    '# 第1章 雪夜',
    '',
    '雪落在旧城的瓦上。林晚推门进来，肩上落着一层白。',
    '',
    '“你来晚了。”柜台后的老人没有抬头。',
    '',
    '林晚把伞靠在门边，走到炉火前。她伸手烤了烤。',
    '',
  ].join('\n'), 'utf8')

  const checkOut = execFileSync(process.execPath, [path.join(dir, '脚本', '项目自查.mjs')], {
    cwd: dir, encoding: 'utf8',
  })
  assert.match(checkOut, /自查通过/)

  const jsonOut = execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs'), '--json'], {
    cwd: dir, encoding: 'utf8',
  })
  const report = JSON.parse(jsonOut)
  assert.equal(report.files.length, 1)
  assert.equal(report.files[0], '正文/第01卷/CH-0001-雪夜.md')
  assert.ok(report.totals.chars > 20)
  assert.ok(report.totals.sentences >= 4)

  const runOut = execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs')], {
    cwd: dir, encoding: 'utf8',
  })
  assert.match(runOut, /已写入/)
  assert.ok(fs.existsSync(path.join(dir, '质检', '最近一次审读.md')))
  const md = fs.readFileSync(path.join(dir, '质检', '最近一次审读.md'), 'utf8')
  assert.match(md, /可读性审读报告/)
  assert.match(md, /逐篇指标/)
})

test('没有正文属于未审读，不是通过：--strict 失败，JSON 标记 no-input', (t) => {
  const dir = tempDir(t)
  initNovelProject({ root: dir })
  const out = execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs'), '--stdout'], {
    cwd: dir, encoding: 'utf8',
  })
  assert.match(out, /未执行审读/)
  const json = JSON.parse(execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs'), '--json'], { cwd: dir, encoding: 'utf8' }))
  assert.equal(json.status, 'no-input')
  assert.equal(json.files.length, 0)
  const runOut = execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs')], { cwd: dir, encoding: 'utf8' })
  assert.match(runOut, /未执行审读/)
  assert.doesNotMatch(runOut, /已写入.*0 篇/)
  assert.throws(
    () => execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs'), '--strict'], { cwd: dir, encoding: 'utf8' }),
    (error) => error.status === 1,
  )
})

test('审读脚本能标出超长句、超长段与重复段落；--strict 以 1 退出', (t) => {
  const dir = tempDir(t)
  initNovelProject({ root: dir })
  const longSentence = '雪落在旧城的瓦上，'.repeat(12) + '林晚推门进来。'
  const longParagraph = ('他站在门外，看雪一层层压住街灯，风从巷口钻进来。' + '他没有说话。').repeat(9)
  fs.writeFileSync(path.join(dir, '正文', '第01卷', 'CH-0001-测试.md'), [
    '---', 'id: CH-0001', 'type: chapter', 'title: 第1章 测试', 'status: draft', 'volume: 1', 'chapter: 1', 'updated: 2026-12-24', '---',
    '', longSentence, '', longParagraph, '', longParagraph, '',
  ].join('\n'), 'utf8')
  const jsonOut = execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs'), '--json'], { cwd: dir, encoding: 'utf8' })
  const report = JSON.parse(jsonOut)
  const issues = report.results[0].issues
  assert.ok(issues.some(i => i.level === '需关注' && i.kind === '长句'))
  assert.ok(issues.some(i => i.level === '需关注' && i.kind === '重复段落'))
  assert.ok(issues.some(i => i.kind === '重复短语候选'))
  assert.ok(report.totals.alerts >= 2)
  assert.throws(() => execFileSync(process.execPath, [path.join(dir, '脚本', '可读性审读.mjs'), '--strict', '--stdout'], { cwd: dir, encoding: 'utf8' }), e => e.status === 1)
})

test('命令输入解析：书名、--repair 与 --allow-nonempty', () => {
  assert.deepEqual(parseInitCommandInput(''), { title: undefined, allowNonEmpty: false, repair: false })
  assert.deepEqual(parseInitCommandInput('  --repair  '), { title: undefined, allowNonEmpty: false, repair: true })
  assert.deepEqual(parseInitCommandInput(' --allow-nonempty 我的 书名 '), { title: '我的 书名', allowNonEmpty: true, repair: false })
  assert.equal(parseInitCommandInput('--force').allowNonEmpty, true)
})
