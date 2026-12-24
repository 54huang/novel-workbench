import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const BIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'novel-workbench.mjs')

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novel-workbench-cli-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function run(args, options = {}) {
  return execFileSync(process.execPath, [BIN, ...args], { encoding: 'utf8', ...options })
}

function runFail(args, options = {}) {
  try {
    run(args, options)
  } catch (error) {
    return error
  }
  throw new Error('expected command to fail: ' + args.join(' '))
}

test('CLI: --help 与 --version 可用', () => {
  const help = run(['--help'])
  assert.match(help, /novel-workbench init/)
  assert.match(help, /--allow-nonempty/)
  const version = run(['--version']).trim()
  assert.match(version, /^\d+\.\d+\.\d+/)
})

test('CLI init: 从空目录初始化，带书名；重复初始化不改动', (t) => {
  const dir = tempDir(t)
  const output = run(['init', dir, '--title', '测试之书'])
  assert.match(output, /小说工作台已初始化/)
  assert.match(output, /测试之书/)
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, '.novel', 'workbench.json'), 'utf8'))
  assert.equal(manifest.name, '测试之书')
  assert.ok(fs.existsSync(path.join(dir, '工作台内部', '试写', 'README.md')))
  assert.ok(fs.existsSync(path.join(dir, '工作台内部', '适配', '通用提示词.md')))
  assert.ok(fs.existsSync(path.join(dir, '设定集.html')))
  assert.ok(!fs.existsSync(path.join(dir, '中心思想.md')))
  assert.ok(!fs.existsSync(path.join(dir, 'CLAUDE.md')))
  assert.ok(!fs.existsSync(path.join(dir, '.cursor')))
  assert.ok(!fs.existsSync(path.join(dir, '.github')))
  assert.ok(fs.existsSync(path.join(dir, '工作台内部', '适配', 'claude', 'CLAUDE.md')))
  assert.ok(fs.existsSync(path.join(dir, '工作台内部', '适配', 'gemini', 'GEMINI.md')))

  const before = fs.readFileSync(path.join(dir, 'README.md'), 'utf8')
  const again = run(['init', dir, '--title', '别的名字'])
  assert.match(again, /已存在/)
  assert.equal(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), before)
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, '.novel', 'workbench.json'), 'utf8')).name, '测试之书')
})

test('CLI init --json: 返回机器可读结果', (t) => {
  const dir = tempDir(t)
  const result = JSON.parse(run(['init', dir, '--json']))
  assert.equal(result.status, 'initialized')
  assert.equal(result.name, '未命名作品')
  assert.ok(result.created.length > 40)
})

test('CLI init: 非空目录被阻止并以 1 退出；--allow-nonempty 才写入', (t) => {
  const dir = tempDir(t)
  fs.writeFileSync(path.join(dir, '我的笔记.txt'), '保留我', 'utf8')
  const blocked = runFail(['init', dir])
  assert.equal(blocked.status, 1)
  assert.match(blocked.stdout, /未初始化/)
  assert.ok(!fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.equal(fs.readFileSync(path.join(dir, '我的笔记.txt'), 'utf8'), '保留我')

  const ok = run(['init', dir, '--allow-nonempty'])
  assert.match(ok, /小说工作台已初始化/)
  assert.ok(fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.equal(fs.readFileSync(path.join(dir, '我的笔记.txt'), 'utf8'), '保留我')
})

test('CLI repair: 只补缺失文件；无 manifest 时拒绝且不写入', (t) => {
  const dir = tempDir(t)
  fs.writeFileSync(path.join(dir, 'a.txt'), 'x', 'utf8')
  const noManifest = runFail(['repair', dir])
  assert.equal(noManifest.status, 1)
  assert.ok(!fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.ok(!fs.existsSync(path.join(dir, '.novel', 'workbench.json')))

  fs.rmSync(path.join(dir, 'a.txt'))
  run(['init', dir])
  fs.rmSync(path.join(dir, 'AGENTS.md'))
  fs.writeFileSync(path.join(dir, 'README.md'), '我改的 README', 'utf8')
  const repaired = run(['repair', dir])
  assert.match(repaired, /补齐/)
  assert.ok(fs.existsSync(path.join(dir, 'AGENTS.md')))
  assert.equal(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), '我改的 README')
})

test('CLI check / audit / prompt 转发到项目脚本并提供提示词', (t) => {
  const dir = tempDir(t)
  run(['init', dir])
  const check = run(['check', dir])
  assert.match(check, /自查通过/)

  const jsonText = run(['audit', dir, '--json'])
  const report = JSON.parse(jsonText)
  assert.equal(report.status, 'no-input')
  assert.equal(report.files.length, 0)
  const strict = runFail(['audit', dir, '--strict', '--stdout'])
  assert.equal(strict.status, 1)
  assert.match(strict.stdout, /未执行审读/)

  const prompt = run(['prompt', dir])
  assert.match(prompt, /语音/)
  assert.match(prompt, /谐音/)
  assert.match(prompt, /模拟试写稿/)

  const settings = run(['settings', dir])
  assert.match(settings, /已生成 设定集\.html/)
  assert.ok(fs.existsSync(path.join(dir, '设定集.html')))

  const pending = run(['pending', dir])
  assert.match(pending, /还没确认的事/)
  assert.match(pending, /全书基调/)
})
