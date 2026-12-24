// 工作台脚手架：纯文件层逻辑，不依赖 DSH 运行时，便于单测与独立调用。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const TEMPLATE_VERSION = '1.3.0'
export const MANIFEST_FILE = '.novel/workbench.json'
export const DEFAULT_TITLE = '未命名作品'
export const PLATFORMS = ['番茄', '起点']

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SEED_DIR = path.resolve(HERE, '..', 'assets', 'seed')

function toPosix(p) {
  return p.split(path.sep).join('/')
}

/** 种子文件的相对路径（POSIX 风格、已排序）。 */
export function listSeedFiles() {
  const files = []
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) files.push(toPosix(path.relative(SEED_DIR, full)))
    }
  }
  walk(SEED_DIR)
  return files
}

export function seedDir() {
  return SEED_DIR
}

export function hasManifest(root) {
  try {
    return fs.statSync(path.join(root, MANIFEST_FILE)).isFile()
  } catch {
    return false
  }
}

/** 从 start 向上找包含 .novel/workbench.json 的项目根。 */
export function findWorkbenchRoot(start) {
  if (typeof start !== 'string' || start.trim() === '') return undefined
  let cur = path.resolve(start)
  for (;;) {
    if (hasManifest(cur)) return cur
    const parent = path.dirname(cur)
    if (parent === cur) return undefined
    cur = parent
  }
}

export function readManifest(root) {
  const manifestPath = path.join(root, MANIFEST_FILE)
  const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('workbench.json 不是 JSON 对象')
  }
  return parsed
}

/** 「工作台完整」所需的关键文件——system prompt 只在它们都在时才注入完整契约。 */
export const ESSENTIAL_FILES = [
  'AGENTS.md',
  '工作台内部/契约/README.md',
  '工作台内部/契约/创作宪章.md',
  '工作台内部/契约/协作协议.md',
  '工作台内部/契约/设定契约.md',
  '工作台内部/契约/平台编辑视角.md',
  '工作台内部/契约/文风研究契约.md',
  '工作台内部/契约/发布同步契约.md',
  '工作台内部/契约/质检契约.md',
  '工作台内部/模板/README.md',
  '工作台内部/README.md',
  '工作台内部/新手引导.md',
  '资料库/总索引.md',
  '工作台内部/脚本/可读性审读.mjs',
  '工作台内部/脚本/项目自查.mjs',
  '工作台内部/脚本/生成设定集.mjs',
  '工作台内部/脚本/待确认.mjs',
]

function seedPath(...parts) {
  return path.join(SEED_DIR, ...parts)
}
function targetPath(root, rel) {
  return path.join(root, ...rel.split('/'))
}
function isFileAt(p) {
  try { return fs.statSync(p).isFile() } catch { return false }
}

/** 返回初始化种子中在当前项目里缺失的相对路径。 */
export function missingSeedFiles(root) {
  return listSeedFiles().filter(rel => !isFileAt(targetPath(root, rel)))
}

/** 仅检查「完整契约生效」所需的关键文件是否都在。 */
export function missingEssentialFiles(root) {
  return ESSENTIAL_FILES.filter(rel => !isFileAt(targetPath(root, rel)))
}

/** 现有同名文件的内容是否仍和种子逐字节一致（用于识别中断的初始化）。 */
function isPristineSeedCopy(root, rel) {
  try {
    return fs.readFileSync(targetPath(root, rel)).equals(fs.readFileSync(seedPath(...rel.split('/'))))
  } catch {
    return false
  }
}

function writeMissingSeedFiles(absRoot, rels) {
  const created = []
  for (const rel of rels) {
    const dest = targetPath(absRoot, rel)
    if (fs.existsSync(dest)) continue
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    try {
      fs.copyFileSync(seedPath(...rel.split('/')), dest, fs.constants.COPYFILE_EXCL)
      created.push(rel)
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
    }
  }
  return created
}

function manifestFor(title, now) {
  return {
    schema: 'novel-workbench/v1',
    name: typeof title === 'string' && title.trim() !== '' ? title.trim() : DEFAULT_TITLE,
    language: 'zh-CN',
    platforms: [...PLATFORMS],
    templateVersion: TEMPLATE_VERSION,
    initializedAt: now.toISOString(),
    localMaster: true,
    note: '本文件由 novel-workbench 生成；再次初始化不会覆盖任何已有文件。',
  }
}

function writeManifest(absRoot, manifest) {
  const manifestPath = path.join(absRoot, MANIFEST_FILE)
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true })
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' })
  return manifestPath
}

const SETTINGS_BOOK = '设定集.html'
const SETTINGS_GENERATOR = '工作台内部/脚本/生成设定集.mjs'

/** 初始化/修复后顺手生成给作者看的 设定集.html。失败不拦初始化，只回报 warning。 */
export function regenerateSettingsBook(absRoot) {
  const script = targetPath(absRoot, SETTINGS_GENERATOR)
  if (!isFileAt(script)) return { ok: false, error: '找不到 设定集 生成脚本' }
  try {
    execFileSync(process.execPath, [script], {
      cwd: absRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60000,
      windowsHide: true,
    })
    return isFileAt(targetPath(absRoot, SETTINGS_BOOK))
      ? { ok: true, file: SETTINGS_BOOK }
      : { ok: false, error: '生成脚本没有写出 设定集.html' }
  } catch (error) {
    return { ok: false, error: String(error?.stderr || error?.message || error).trim() }
  }
}

/**
 * 一键初始化。默认只接受空目录，从不覆盖任何已有文件：
 * - 空目录 → 写入全部种子与 manifest → initialized
 * - 非空且没有 manifest →
 *     · 同名文件内容不是种子 → blocked-conflict（不动任何文件）
 *     · 只有和种子一致的残留文件（中断的初始化）→ 补齐缺失文件
 *     · 有其它文件 → blocked-nonempty（除非 allowNonEmpty；它也不覆盖冲突）
 * - 有 manifest → 完整则 already-initialized；缺种子文件则 needs-repair
 *     · repair=true 只补缺失的种子文件 → repaired
 */
export function initNovelProject({ root, title, now = new Date(), allowNonEmpty = false, repair = false } = {}) {
  if (typeof root !== 'string' || root.trim() === '') {
    throw new Error('缺少项目路径（root）。')
  }
  const absRoot = path.resolve(root)
  let stat
  try {
    stat = fs.statSync(absRoot)
  } catch {
    stat = undefined
  }
  if (stat !== undefined && !stat.isDirectory()) {
    throw new Error(`目标路径不是目录：${absRoot}`)
  }
  fs.mkdirSync(absRoot, { recursive: true })

  if (hasManifest(absRoot)) {
    let manifest
    try {
      manifest = readManifest(absRoot)
    } catch (error) {
      throw new Error(`.novel/workbench.json 无法读取（${error?.message ?? error}）。请先修复或备份后移除它再重新初始化。`)
    }
    const base = {
      root: absRoot,
      name: typeof manifest?.name === 'string' && manifest.name.trim() !== '' ? manifest.name : DEFAULT_TITLE,
      manifestPath: path.join(absRoot, MANIFEST_FILE),
      initializedAt: manifest?.initializedAt,
    }
    const missing = missingSeedFiles(absRoot)
    if (missing.length === 0) {
      return { ...base, status: 'already-initialized', created: [], skipped: [], missing: [] }
    }
    if (!repair) {
      return { ...base, status: 'needs-repair', created: [], skipped: [], missing }
    }
    const created = writeMissingSeedFiles(absRoot, missing)
    const left = missingSeedFiles(absRoot)
    const warnings = []
    if (left.length === 0) {
      const generated = regenerateSettingsBook(absRoot)
      if (generated.ok) created.push(SETTINGS_BOOK)
      else warnings.push('设定集.html 生成失败：' + generated.error)
    }
    return {
      ...base,
      status: left.length === 0 ? 'repaired' : 'needs-repair',
      created: created.sort(),
      skipped: [],
      missing: left,
      warnings,
    }
  }

  // 没有 manifest：先检查同名冲突（绝不覆盖），再决定是否需要显式同意写入非空目录。
  const seedFiles = listSeedFiles()
  const conflicts = seedFiles.filter(rel => fs.existsSync(targetPath(absRoot, rel)) && !isPristineSeedCopy(absRoot, rel))
  if (conflicts.length > 0) {
    return {
      status: 'blocked-conflict',
      root: absRoot,
      conflicts: conflicts.sort(),
      created: [],
      skipped: [],
    }
  }
  const entries = fs.readdirSync(absRoot)
  const existingSeed = seedFiles.filter(rel => fs.existsSync(targetPath(absRoot, rel)))
  const seedSet = new Set(seedFiles)
  const extras = []
  const walkExtras = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walkExtras(full)
      else {
        const rel = toPosix(path.relative(absRoot, full))
        if (!seedSet.has(rel)) extras.push(rel)
      }
    }
  }
  walkExtras(absRoot)
  extras.sort()
  const nonBookExtras = extras.filter(rel => rel !== SETTINGS_BOOK)
  // 中断的初始化：所有已出现的种子文件都与种子逐字节一致，且没有别的内容。
  // 设定集.html 是我方生成的阅读版，可以顺手重写；别的同名内容不受此例外保护。
  const looksLikeResume = existingSeed.length > 0 && existingSeed.every(rel => isPristineSeedCopy(absRoot, rel)) && nonBookExtras.length === 0
  if (extras.includes(SETTINGS_BOOK) && !looksLikeResume) {
    return {
      status: 'blocked-conflict',
      root: absRoot,
      conflicts: [SETTINGS_BOOK],
      created: [],
      skipped: [],
    }
  }
  if (entries.length > 0 && !looksLikeResume && !allowNonEmpty) {
    return {
      status: 'blocked-nonempty',
      root: absRoot,
      extras: extras.slice(0, 20),
      extrasTotal: extras.length,
      existingTopLevel: entries.slice(0, 20),
      wouldCreate: missingSeedFiles(absRoot),
      created: [],
      skipped: [],
    }
  }

  const created = writeMissingSeedFiles(absRoot, missingSeedFiles(absRoot))
  const manifest = manifestFor(title, now)
  const manifestPath = writeManifest(absRoot, manifest)
  created.push(MANIFEST_FILE)
  const warnings = []
  const generated = regenerateSettingsBook(absRoot)
  if (generated.ok) created.push(SETTINGS_BOOK)
  else warnings.push('设定集.html 生成失败：' + generated.error)

  return {
    status: 'initialized',
    root: absRoot,
    name: manifest.name,
    manifestPath,
    created: created.sort(),
    skipped: existingSeed.sort(),
    missing: [],
    resumed: looksLikeResume,
    initializedAt: manifest.initializedAt,
    warnings,
  }
}

/** 给工具/命令输出的人类可读摘要。 */
export function formatInitResult(result) {
  const lines = []
  if (result.status === 'blocked-nonempty') {
    lines.push('未初始化：当前目录不是空目录，为避免误写，本次没有改动任何文件。')
    lines.push(`根目录：${result.root}`)
    if (result.extrasTotal > 0) {
      lines.push(`目录里已有文件（前 ${result.extras.length} 个）：${result.extras.join('、')}${result.extrasTotal > result.extras.length ? ' …' : ''}`)
    } else {
      lines.push(`目录里已有：${(result.existingTopLevel ?? []).join('、')}`)
    }
    lines.push(`若初始化将新增 ${result.wouldCreate.length} 个文件。`)
    lines.push('')
    lines.push('可以：')
    lines.push('  a) 先移走或备份已有文件，再重新初始化：CLI 用 `novel-workbench init <目录>`，DSH 用 `/novel-init`；或')
    lines.push('  b) 若你确认就要在这个目录里建立工作台，请明确同意后重试：CLI 用 `novel-workbench init <目录> --allow-nonempty [--title 书名]`，DSH 用 `/novel-init --allow-nonempty [书名]`（工具参数 allowNonEmpty: true）。它只补缺失文件，不会覆盖任何同名文件；遇到同名冲突仍会阻止。')
    return lines.join('\n')
  }
  if (result.status === 'blocked-conflict') {
    lines.push('未初始化：目录里已有与工作台模板同名的文件，本次没有改动任何文件。')
    lines.push(`根目录：${result.root}`)
    lines.push('冲突文件：')
    for (const rel of result.conflicts.slice(0, 30)) lines.push(`  - ${rel}`)
    if (result.conflicts.length > 30) lines.push(`  … 另有 ${result.conflicts.length - 30} 个`)
    lines.push('')
    lines.push('初始化从不会覆盖已有文件。请先备份或重命名这些文件，再重新初始化：CLI 用 `novel-workbench init <目录>`，DSH 用 `/novel-init`。')
    return lines.join('\n')
  }
  if (result.status === 'needs-repair') {
    lines.push('小说工作台不完整：有 .novel/workbench.json，但缺少初始化文件，本次没有改动任何文件。')
    lines.push(`根目录：${result.root}`)
    lines.push(`缺失文件（${result.missing.length}）：`)
    for (const rel of result.missing.slice(0, 30)) lines.push(`  - ${rel}`)
    if (result.missing.length > 30) lines.push(`  … 另有 ${result.missing.length - 30} 个`)
    lines.push('')
    lines.push('请作者确认后补齐：CLI 用 `novel-workbench repair <目录>`，DSH 用 `/novel-init --repair`（只补缺失文件，不覆盖已有文件）。')
    return lines.join('\n')
  }
  if (result.status === 'repaired') {
    lines.push('小说工作台已补齐缺失文件（未覆盖任何已有文件）。')
    lines.push(`根目录：${result.root}`)
    lines.push(`书名：${result.name}`)
    lines.push(`补回文件：${result.created.length} 个。`)
    if (result.warnings?.length) {
      lines.push('注意：')
      for (const warning of result.warnings) lines.push(`  - ${warning}`)
    }
    lines.push('')
    lines.push('接下来：先读 工作台内部/契约/README.md，再按契约工作。')
    return lines.join('\n')
  }
  if (result.status === 'already-initialized') {
    lines.push('小说工作台已存在，本次没有改动任何文件。')
    lines.push(`根目录：${result.root}`)
    lines.push(`书名：${result.name}`)
    lines.push(`清单：${result.manifestPath}`)
    lines.push('')
    lines.push('继续之前先读 工作台内部/契约/README.md；再打开 设定集.html 看看现有设定。')
    return lines.join('\n')
  }
  lines.push(result.resumed ? '检测到上次未完成的初始化：已补齐缺失文件（一键）。' : '小说工作台已初始化（一键）：')
  lines.push(`根目录：${result.root}`)
  lines.push(`书名：${result.name}`)
  lines.push(`新建文件：${result.created.length} 个；沿用已有的同内容种子文件：${result.skipped.length} 个。`)
  if (result.skipped.length > 0) {
    lines.push('沿用（未覆盖）的文件：')
    for (const rel of result.skipped.slice(0, 20)) lines.push(`  - ${rel}`)
  if (result.skipped.length > 20) lines.push(`  … 另有 ${result.skipped.length - 20} 个`)
  }
  if (result.warnings?.length) {
    lines.push('注意：')
    for (const warning of result.warnings) lines.push(`  - ${warning}`)
  }
  lines.push('')
  lines.push('接下来：')
  lines.push('1. 先看 README.md 的「3 分钟上手」，再打开 设定集.html 看看这个故事的设定。')
  lines.push('2. 想让 AI 帮忙：直接对它说「先读 AGENTS.md」；它会按 工作台内部/契约/ 的规则来。')
  lines.push('3. 不冲突的新设定：抄 工作台内部/模板/ → 写入 资料库/ → 状态先写草稿 → 登记 总索引 → 你确认后才算正式设定。要改已确认的设定或解决冲突：先写 工作台内部/变更提案/CHG-…。')
  lines.push('4. 改完资料库后运行 `node 工作台内部/脚本/生成设定集.mjs`（或 `novel-workbench settings`）刷新 设定集.html；加 `--watch` 可以自动跟着改。')
  lines.push('5. 运行 `node 工作台内部/脚本/项目自查.mjs` 检查结构；写好第一章后再运行 `node 工作台内部/脚本/可读性审读.mjs`。')
  lines.push('6. 在聊天里继续时：先复述，等作者确认后再动手。')
  lines.push('')
  lines.push(`平台：${PLATFORMS.join('、')}。本地是母本；发布端需要另行核实，绝不自动同步。`)
  return lines.join('\n')
}
