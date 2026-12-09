import { existsSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentUsage, AgentUsageReport, QuotaWindow, UsageAgent } from '@vibeboard/contracts'
import { claudeSignedOut, executable, readAgyLimits, readCodexLimits } from './cli.ts'
import { antigravityWindows, claudeWindows, codexWindows } from './windows.ts'

function noQuota(id: UsageAgent, detail: string, status: 'unavailable' | 'signed-out' | 'manual' = 'unavailable'): AgentUsage {
  return { id, status, detail, windows: [], observedAt: null }
}

function live(id: UsageAgent, windows: QuotaWindow[], emptyMessage: string): AgentUsage {
  if (!windows.length) return noQuota(id, emptyMessage)
  const now = new Date()
  const current = windows.filter(window => !window.resetsAt || Date.parse(window.resetsAt) > now.getTime())
  if (!current.length) return noQuota(id, 'Đã qua thời điểm đặt lại. Đang chờ nhà cung cấp cập nhật hạn mức mới.')
  return { id, status: 'live', observedAt: now.toISOString(), windows: current, detail: null }
}

async function codex(): Promise<AgentUsage | null> {
  const cli = await executable('codex')
  if (!cli) return null
  return live('codex', codexWindows(await readCodexLimits(cli)), 'Codex chưa cung cấp hạn mức cho tài khoản CLI này.')
}

async function antigravity(): Promise<AgentUsage | null> {
  const cli = await executable('agy')
  if (!cli) {
    const installed = process.platform === 'darwin' && ['/Applications', join(homedir(), 'Applications')].some(dir => existsSync(join(dir, 'Antigravity.app')))
    return installed ? noQuota('antigravity', 'Cần Antigravity CLI 1.5.22 trở lên để đọc hạn mức từ ứng dụng.') : null
  }
  return live('antigravity', antigravityWindows(await readAgyLimits(cli)), 'Antigravity chưa cung cấp số dư cho tài khoản CLI này.')
}

export async function readClaudeSnapshot(path: string, now = Date.now()): Promise<AgentUsage | null> {
  const file = await open(path, 'r').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!file) return null
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > 32 * 1024) throw new Error('Invalid quota snapshot')
    const windows = claudeWindows(JSON.parse(await file.readFile('utf8')))
      .filter(window => !window.resetsAt || Date.parse(window.resetsAt) > now)
    if (!windows.length) return null
    return { id: 'claude', status: now - stat.mtimeMs > 15 * 60_000 ? 'stale' : 'snapshot',
      observedAt: stat.mtime.toISOString(), windows, detail: null }
  } finally { await file.close() }
}

async function claude(): Promise<AgentUsage | null> {
  const oneNotch = join(homedir(), 'Library/Application Support/OneNotch/AI/Claude')
  if (process.platform === 'darwin') {
    const snapshot = await readClaudeSnapshot(join(oneNotch, 'rate-limits.json'))
    if (snapshot) return snapshot
  }
  const cli = await executable('claude')
  if (!cli) return null
  if (await claudeSignedOut(cli)) {
    return noQuota('claude', 'Chạy /login trong Claude Code để kết nối tài khoản.', 'signed-out')
  }
  if (process.platform === 'darwin' && existsSync(oneNotch)) {
    return noQuota('claude', 'Đang chờ OneNotch ghi nhận hạn mức từ phiên Claude Code. Bạn có thể kiểm tra bằng /usage.')
  }
  return noQuota('claude', 'Chạy /usage trong Claude Code để xem hạn mức.', 'manual')
}

async function gemini(): Promise<AgentUsage | null> {
  if (!await executable('gemini')) return null
  return noQuota('gemini', 'Mở Gemini CLI và chạy /stats model để xem hạn mức của tài khoản.', 'manual')
}

const providers = { codex, antigravity, claude, gemini }
const failures: Record<UsageAgent, string> = {
  codex: 'Chưa đọc được hạn mức. Mở Codex CLI và kiểm tra tài khoản bằng /status.',
  antigravity: 'Chưa đọc được hạn mức. Kiểm tra tài khoản bằng agy usage trong Antigravity CLI 1.5.22 trở lên.',
  claude: 'Chưa đọc được hạn mức. Mở Claude Code và kiểm tra bằng /usage.',
  gemini: 'Chưa đọc được trạng thái Gemini CLI.',
}

async function readAgents() {
  const rows = await Promise.all((Object.keys(providers) as UsageAgent[]).map(async id => {
    try { return await providers[id]() } catch { return noQuota(id, failures[id]) }
  }))
  return rows.filter((row): row is AgentUsage => row !== null)
}

export function createUsageReader(read = readAgents, now = Date.now) {
  let cached: AgentUsageReport | undefined
  let pending: Promise<AgentUsageReport> | undefined
  return function usage(refresh = false): Promise<AgentUsageReport> {
    if (pending) return pending
    const time = now()
    const checked = cached ? Date.parse(cached.checkedAt) : 0
    if (cached && time - checked < (refresh ? 5000 : 60_000)) {
      const crossedReset = cached.agents.some(agent => agent.windows.some(window =>
        window.resetsAt && Date.parse(window.resetsAt) > checked && Date.parse(window.resetsAt) <= time))
      if (!crossedReset) return Promise.resolve(cached)
    }
    pending = read().then(agents => {
      cached = { checkedAt: new Date(now()).toISOString(), agents }
      return cached
    }).finally(() => { pending = undefined })
    return pending
  }
}
