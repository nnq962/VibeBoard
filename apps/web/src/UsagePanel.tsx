import { useEffect, useState } from 'react'
import type { AgentUsage, AgentUsageReport, QuotaWindow, UsageAgent } from '@vibeboard/contracts'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { OverlayLayout } from './OverlayLayout'
import { RefreshIcon } from './icons'
import { api, messageOf } from './workspace'

const names: Record<UsageAgent, string> = { codex: 'Codex', antigravity: 'Antigravity', claude: 'Claude Code', gemini: 'Gemini CLI' }
const sources: Record<UsageAgent, string> = { codex: 'Codex CLI', antigravity: 'Antigravity CLI', claude: 'OneNotch', gemini: 'Gemini CLI' }
const states: Record<AgentUsage['status'], string> = {
  live: 'Trực tiếp', snapshot: 'Bản ghi phiên', stale: 'Số liệu cũ', unavailable: 'Chưa có dữ liệu', 'signed-out': 'Chưa đăng nhập', manual: 'Xem trong CLI',
}
const dateTime = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

function Timestamp({ value, timeOnly }: { value: string; timeOnly?: boolean }) {
  const date = new Date(value)
  return <time dateTime={value} title={date.toLocaleString('vi-VN')}>{(timeOnly ? clock : dateTime).format(date)}</time>
}

function WindowBalance({ window, historical }: { window: QuotaWindow; historical: boolean }) {
  const percent = window.unit === 'percent'
  const expired = window.resetsAt !== null && Date.parse(window.resetsAt) <= Date.now()
  const amount = (percent && window.remaining > 0 && window.remaining < 0.1 ? '<0,1' : number.format(window.remaining)) + (percent ? '%' : '')
  return <div className="grid min-w-0 gap-2">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span className="text-sm font-medium wrap-anywhere">{window.label}</span>
      <span className="tabular-nums"><span className="mr-1.5 text-xs text-muted-foreground">{historical || expired ? 'Đã ghi nhận' : 'Còn'}</span>
        <strong className="text-lg font-semibold tracking-tight">{amount}</strong></span>
    </div>
    {percent && <Progress value={window.remaining} aria-label={window.label + ' còn lại'} aria-valuetext={amount}
      className={cn('**:data-[slot=progress-track]:h-1.5',
        historical || expired ? '**:data-[slot=progress-indicator]:bg-muted-foreground'
          : window.remaining <= 10 ? '**:data-[slot=progress-indicator]:bg-rose-600 dark:**:data-[slot=progress-indicator]:bg-rose-400'
          : window.remaining <= 25 ? '**:data-[slot=progress-indicator]:bg-amber-600 dark:**:data-[slot=progress-indicator]:bg-amber-400'
          : '**:data-[slot=progress-indicator]:bg-emerald-600 dark:**:data-[slot=progress-indicator]:bg-emerald-400')} />}
    <p className="text-xs text-muted-foreground">{window.resetsAt
      ? <>{expired ? 'Đã qua mốc đặt lại' : 'Đặt lại'} <Timestamp value={window.resetsAt} /></>
      : 'Chưa có thời điểm đặt lại'}</p>
  </div>
}

function UsageRow({ agent, historical }: { agent: AgentUsage; historical: boolean }) {
  const status = historical && agent.windows.length ? 'stale' : agent.status
  return <section aria-label={names[agent.id]} className="min-w-0 py-5 first:pt-1">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold tracking-tight">{names[agent.id]}</h3>
      <Badge variant="secondary" className={cn('font-normal', status === 'live' && 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
        status === 'stale' && 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300')}>{states[status]}</Badge>
    </div>
    {agent.observedAt && <p className="mt-1 text-xs text-muted-foreground">{sources[agent.id]} · <Timestamp value={agent.observedAt} /></p>}
    {agent.windows.length > 0 && <div className="mt-3.5 grid gap-4 rounded-lg border bg-muted/25 px-3.5 py-3">
      {agent.windows.map((window, index) => <WindowBalance key={window.label + index} window={window} historical={status === 'stale'} />)}
    </div>}
    {agent.detail && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{agent.detail}</p>}
  </section>
}

export function UsagePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [report, setReport] = useState<AgentUsageReport | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    let pending = false
    async function read(manual = false) {
      if (pending) return
      pending = true
      setBusy(true)
      try {
        const data = await api<AgentUsageReport>('/agent-usage' + (manual ? '?refresh=1' : ''), 'GET', undefined, controller.signal)
        if (!controller.signal.aborted) { setReport(data); setError('') }
      } catch (reason) {
        if (!controller.signal.aborted) setError(messageOf(reason))
      } finally {
        pending = false
        if (!controller.signal.aborted) setBusy(false)
      }
    }
    void read(revision > 0)
    const sync = () => { if (!document.hidden) void read() }
    const timer = window.setInterval(sync, 60_000)
    document.addEventListener('visibilitychange', sync)
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', sync) }
  }, [open, revision])

  return <OverlayLayout drawer title="Hạn mức Agent" description="Hạn mức còn lại của các công cụ trên máy này." onClose={onClose}
    footer={<div className="action-row">
      <span role="status" className="mr-auto text-xs text-muted-foreground">{busy ? 'Đang kiểm tra…'
        : report ? <>Đã kiểm tra <Timestamp value={report.checkedAt} timeOnly /></> : 'Chưa cập nhật'}</span>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setRevision(value => value + 1)}>
        <RefreshIcon className={busy ? 'motion-safe:animate-spin' : ''} />Làm mới
      </Button>
    </div>}>
    {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{error}{report && ' Đang hiển thị lần đọc trước.'}</AlertDescription></Alert>}
    {!report && busy && <div aria-hidden className="grid gap-4"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>}
    {report?.agents.length === 0 && <p className="py-4 text-sm text-muted-foreground">Chưa tìm thấy công cụ được hỗ trợ trên máy chạy VibeBoard.</p>}
    <div className="divide-y">{report?.agents.map(agent => <UsageRow key={agent.id} agent={agent} historical={Boolean(error)} />)}</div>
  </OverlayLayout>
}
