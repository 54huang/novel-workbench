#!/usr/bin/env node
// novel-workbench：不依赖 DSH 的一键初始化 / 修复 / 自查 / 审读入口。
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { formatInitResult, hasManifest, initNovelProject } from '../lib/scaffold.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PACKAGE_ROOT = path.resolve(HERE, '..')
const PKG = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'))

const HELP = `小说工作台（novel-workbench）— 给小说作者的工作台初始化工具

用法：
  novel-workbench init [目录] [--title 书名] [--allow-nonempty] [--json]
      初始化一个小说工作台。默认只接受空目录，绝不覆盖已有文件。
      [目录] 省略时用当前目录；--title 是书名（默认「未命名作品」）。
      --allow-nonempty 需要作者明确同意，且只跳过「空目录」门槛（仍不覆盖同名冲突）。

  novel-workbench repair [目录]
      已有 .novel/workbench.json 但缺少初始化文件时，只补齐缺失的种子文件。
      不覆盖已有内容（包括你改过的设定文件）。

  novel-workbench check [目录]
      运行项目里的 工作台内部/脚本/项目自查.mjs，检查结构、manifest、条目 id 与状态。

  novel-workbench audit [目录] [--stdout | --json | --strict | --out 路径]
      运行项目里的 工作台内部/脚本/可读性审读.mjs。没有正文时属于「未审读」，--strict 退出码为 1。

  novel-workbench prompt [目录]
      打印一份可粘贴进任意聊天 AI 的「通用提示词」。

  novel-workbench settings [目录] [--watch]
      根据 资料库/ 重新生成 设定集.html。加 --watch 会盯着资料库，一有改动就自动刷新。

  novel-workbench pending [目录] [--json]
      看看还有哪些设定是草稿、哪些变更提案还没你拍板。

  novel-workbench --help | --version

退出码：0 成功 / 已审读；1 被安全闸阻止 / 需要处理 / 未审读 / --strict 有「需关注」项；2 用法或运行错误。
`;

function out(text = '') {
  process.stdout.write(text.endsWith('\n') ? text : text + '\n')
}

function err(text) {
  process.stderr.write(text.endsWith('\n') ? text : text + '\n')
}

function resolveProjectDir(value) {
  if (value === undefined) return process.cwd()
  return path.resolve(process.cwd(), value)
}

/** 解析 init/repair 的简单参数：位置目录、--title、--allow-nonempty、--json。 */
function parseInitArgs(argv) {
  const options = { dir: undefined, title: undefined, allowNonEmpty: false, json: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--help' || a === '-h') options.help = true
    else if (a === '--allow-nonempty' || a === '--force') options.allowNonEmpty = true
    else if (a === '--json') options.json = true
    else if (a === '--title') {
      i += 1
      if (i >= argv.length) throw new Error('--title 后面需要一个书名')
      options.title = argv[i]
    } else if (a.startsWith('--title=')) options.title = a.slice('--title='.length)
    else if (a.startsWith('-')) throw new Error(`不认识的参数：${a}`)
    else if (options.dir === undefined) options.dir = a
    else throw new Error(`多余的参数：${a}`)
  }
  return options
}

function printInitResult(result, json) {
  if (json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  } else {
    out(formatInitResult(result))
  }
  const failed = result.status === 'blocked-nonempty'
    || result.status === 'blocked-conflict'
    || result.status === 'needs-repair'
  if (failed) process.exitCode = 1
}

function commandInit(argv, { repair = false } = {}) {
  let options
  try {
    options = parseInitArgs(argv)
  } catch (error) {
    err(error.message)
    process.exitCode = 2
    return
  }
  if (options.help) {
    out(HELP)
    return
  }
  const root = resolveProjectDir(options.dir)
  if (repair && !hasManifest(root)) {
    err('没有 .novel/workbench.json，无法 repair。新建项目请用 `novel-workbench init [目录]`。')
    process.exitCode = 1
    return
  }
  try {
    const result = initNovelProject({
      root,
      title: options.title,
      allowNonEmpty: options.allowNonEmpty,
      repair,
    })
    printInitResult(result, options.json)
  } catch (error) {
    err(`小说工作台${repair ? '修复' : '初始化'}失败：${error?.message ?? error}`)
    process.exitCode = 2
  }
}

function splitDirAndRest(argv) {
  if (argv.length > 0 && !argv[0].startsWith('-')) {
    return { root: resolveProjectDir(argv[0]), rest: argv.slice(1) }
  }
  return { root: resolveProjectDir(undefined), rest: argv }
}

function runProjectScript(root, scriptRel, scriptArgs) {
  const script = path.join(root, ...scriptRel.split('/'))
  if (!fs.existsSync(script)) {
    err(`找不到 ${script}。请确认这是已初始化的「小说工作台」项目目录。`)
    process.exitCode = 1
    return
  }
  const result = spawnSync(process.execPath, [script, ...scriptArgs], {
    cwd: root,
    stdio: 'inherit',
  })
  if (result.error) {
    err(result.error.message)
    process.exitCode = 2
    return
  }
  if (typeof result.status === 'number') process.exitCode = result.status
}

const argv = process.argv.slice(2)
if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h' || argv[0] === 'help') {
  out(HELP)
} else if (argv[0] === '--version' || argv[0] === '-v' || argv[0] === 'version') {
  out(PKG.version)
} else {
  const [command, ...rest] = argv
  if (command === 'init') commandInit(rest)
  else if (command === 'repair') commandInit(rest, { repair: true })
  else if (command === 'check') {
    const { root, rest: extra } = splitDirAndRest(rest)
    if (extra.length > 0) { err('check 不接受额外参数。'); process.exitCode = 2 }
    else runProjectScript(root, '工作台内部/脚本/项目自查.mjs', [])
  } else if (command === 'audit') {
    const { root, rest: extra } = splitDirAndRest(rest)
    runProjectScript(root, '工作台内部/脚本/可读性审读.mjs', extra)
  } else if (command === 'prompt') {
    const { root, rest: extra } = splitDirAndRest(rest)
    if (extra.length > 0) { err('prompt 不接受额外参数。'); process.exitCode = 2 }
    else {
      const promptFile = path.join(root, '工作台内部', '适配', '通用提示词.md')
      if (fs.existsSync(promptFile)) out(fs.readFileSync(promptFile, 'utf8'))
      else { err(`找不到 ${promptFile}。请先在这个目录初始化工作台。`); process.exitCode = 1 }
    }
  } else if (command === 'settings') {
    const { root, rest: extra } = splitDirAndRest(rest)
    runProjectScript(root, '工作台内部/脚本/生成设定集.mjs', extra)
  } else if (command === 'pending') {
    const { root, rest: extra } = splitDirAndRest(rest)
    runProjectScript(root, '工作台内部/脚本/待确认.mjs', extra)
  } else {
    err(`不认识的命令：${command}\n\n${HELP}`)
    process.exitCode = 2
  }
}
