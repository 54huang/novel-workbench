import { findWorkbenchRoot, formatInitResult, initNovelProject } from './lib/scaffold.js'
import { buildWorkbenchPrompt } from './lib/prompt.js'
import { startSettingsAutoRefresh } from './lib/settings-watcher.js'

export const name = 'novel-workbench'
export const inject = ['tools', 'systemPrompt', 'workingDirectory', 'commands']

/**
 * 小说工作台（Host 半侧）：
 * - novel_init 工具：代理可调用的一键初始化
 * - /novel-init 命令：作者在聊天框里直接触发的一键初始化
 * - 动态 system prompt 段落：只在已初始化的项目里注入「复述确认门」等约束
 */
export function apply(ctx) {
  const stopWatchers = new Map()
  const ensureWatcher = (root) => {
    if (root === undefined || stopWatchers.has(root)) return
    const stop = startSettingsAutoRefresh(root, {
      onError: () => {},
    })
    stopWatchers.set(root, stop)
  }
  ctx.effect(() => () => {
    for (const stop of stopWatchers.values()) stop()
    stopWatchers.clear()
  })
  ctx.effect(() => ctx.tools.register(createInitTool(ctx)))
  ctx.effect(() => ctx.commands.register(createInitCommand(ctx)))
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'novel-workbench:contract',
    order: 9500,
    interpolate: false,
    text: (context) => {
      let cwd
      try {
        const session = context?.session ?? context?.agent?.session
        if (session === undefined) return ''
        cwd = ctx.workingDirectory.get(session)
      } catch {
        return ''
      }
      const text = buildWorkbenchPrompt(cwd)
      if (text !== '') ensureWatcher(findWorkbenchRoot(cwd))
      return text
    },
  }))
}

function createInitTool(ctx) {
  return {
    name: 'novel_init',
    description: [
      '一键初始化「复合小说写作工作台」到当前会话的工作目录——它是给小说作者用的写作工作台（整理资料、管理更新、审读），不是自动续写器。',
      '创建完整项目骨架：资料库（类型、基调、设定、世界观、人物、时间线、大纲）、正文、契约、模板、研究、发布台账、质检与可读性审读脚本、设定集.html，并生成 AGENTS.md 等约束文件。',
      '初始化后，本会话和之后在该项目中工作的代理会自动受到小说工作台的复述确认门、语音/谐音容错、正典优先级、诚实、模拟试写稿≠正文与本地母本原则约束。',
      '默认只接受空目录，绝不覆盖任何已有文件。非空目录会返回 blocked-nonempty 且不做修改——不要自行绕过：先向作者复述并取得明确同意后才可重试 allowNonEmpty:true。已有 manifest 但缺少初始化文件时返回 needs-repair，经作者同意后用 repair:true 只补缺失文件。',
      '不需要书名时不要传参数。用户要求初始化小说工作台/小说项目时调用。',
      '如果作者说这是第一次用、请手把手教他：初始化后立即读当前目录的 工作台内部/新手引导.md，严格按它一次只走一步、只问一个问题地带他；不要一次倒出所有规则。',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: '只在作者给出了书名时传入；省略则书名为「未命名作品」。不会改动已有项目的名字。',
        },
        allowNonEmpty: {
          type: 'boolean',
          description: '默认 false。只有作者明确同意在非空目录里建立工作台时才设为 true；不会覆盖任何同名文件（有冲突仍会被阻止）。',
        },
        repair: {
          type: 'boolean',
          description: '默认 false。作者确认后，用于补齐已有工作台缺失的初始化文件；只写缺失项，不覆盖已有文件。',
        },
      },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    timeoutMs: 30000,
    async execute(args, exec) {
      const title = typeof args?.title === 'string' ? args.title : undefined
      if (exec?.agent === undefined) {
        throw new Error('novel_init 需要在有会话上下文的工具调用里执行。')
      }
      const cwd = ctx.workingDirectory.get(exec.agent.session)
      const result = initNovelProject({
        root: cwd,
        title,
        allowNonEmpty: args?.allowNonEmpty === true,
        repair: args?.repair === true,
      })
      return formatInitResult(result)
    },
  }
}

export function parseInitCommandInput(rawInput) {
  let allowNonEmpty = false
  let repair = false
  const titleParts = []
  for (const token of rawInput.trim().split(/\s+/u)) {
    if (token === '') continue
    if (token === '--allow-nonempty' || token === '--force') allowNonEmpty = true
    else if (token === '--repair') repair = true
    else titleParts.push(token)
  }
  return { title: titleParts.length > 0 ? titleParts.join(' ') : undefined, allowNonEmpty, repair }
}

function createInitCommand(ctx) {
  return {
    name: 'novel-init',
    description: '初始化小说工作台（在当前工作目录）；支持 --repair 补齐、--allow-nonempty 明确同意非空目录',
    input: { hint: '[--repair | --allow-nonempty] [书名]（可选）' },
    async handler(invocation) {
      try {
        const cwd = ctx.workingDirectory.get(invocation.agent.session)
        const { title, allowNonEmpty, repair } = parseInitCommandInput(invocation.rawInput)
        const result = initNovelProject({ root: cwd, title, allowNonEmpty, repair })
        const blocked = result.status === 'blocked-nonempty' || result.status === 'blocked-conflict' || result.status === 'needs-repair'
        return { kind: blocked ? 'error' : 'success', text: formatInitResult(result) }
      } catch (error) {
        return { kind: 'error', text: `小说工作台初始化失败：${error?.message ?? String(error)}` }
      }
    },
  }
}
