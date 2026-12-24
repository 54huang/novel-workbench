// 让 设定集.html 自动跟着 资料库/ 走。
// 用轻量轮询而不是 fs.watch：跨平台行为稳定，资料库一般只有几十个 Markdown 文件。
import fs from 'node:fs'
import path from 'node:path'
import { regenerateSettingsBook } from './scaffold.js'

function snapshotLibrary(root) {
  const dir = path.join(root, '资料库')
  const rows = []
  const walk = (current) => {
    if (!fs.existsSync(current)) return
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) {
        try {
          const stat = fs.statSync(full)
          rows.push(`${path.relative(dir, full)}:${stat.mtimeMs}:${stat.size}`)
        } catch { /* 文件可能刚被改完又换名，下一次再拍 */ }
      }
    }
  }
  walk(dir)
  return rows.sort().join('\n')
}

/**
 * 盯着 root/资料库，一有变化就重新生成 root/设定集.html。
 * 返回一个 stop()，调用即可停止（插件卸载 / 测试结束）。
 */
export function startSettingsAutoRefresh(root, options = {}) {
  const intervalMs = Math.max(50, options.intervalMs ?? 700)
  let stopped = false
  let last = snapshotLibrary(root)
  const timer = setInterval(() => {
    if (stopped) return
    let next
    try {
      next = snapshotLibrary(root)
    } catch {
      return
    }
    if (next === last) return
    last = next
    try {
      const result = regenerateSettingsBook(root)
      if (!result.ok && options.onError) options.onError(result.error)
    } catch (error) {
      if (options.onError) options.onError(error?.message ?? String(error))
    }
  }, intervalMs)
  if (typeof timer.unref === 'function') timer.unref()
  return function stop() {
    stopped = true
    clearInterval(timer)
  }
}
