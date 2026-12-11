import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { LogLine, LogSource, SystemReport } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { MotionIcon } from '@/components/app/MotionIcon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toast'
import { usePolling } from '@/hooks/use-polling'
import { api, ApiError, messageOf } from '@/lib/api'
import { timeAgo } from '@/lib/time'
import { cn } from '@/lib/utils'
import { UsageChart } from './UsageChart'

const number = new Intl.NumberFormat('vi', { maximumFractionDigits: 1 })
const megabytes = (bytes: number) => number.format(bytes / 1024 / 1024) + ' MB'
const percent = (value: number) => number.format(value) + '%'
const stamp = new Intl.DateTimeFormat('vi', { dateStyle: 'short', timeStyle: 'medium' })

/** "3 ngày 4 giờ", "2 giờ 5 phút", "40 giây": the two largest units. */
function duration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const parts = [
    [Math.floor(seconds / 86400), 'ngày'],
    [Math.floor(seconds / 3600) % 24, 'giờ'],
    [Math.floor(seconds / 60) % 60, 'phút'],
    [seconds % 60, 'giây'],
  ] as const
  const first = parts.findIndex(([count]) => count > 0)
  if (first < 0) return '0 giây'
  return parts
    .slice(first, first + 2)
    .filter(([count]) => count > 0)
    .map(([count, unit]) => count + ' ' + unit)
    .join(' ')
}

const updateTones = {
  building: { text: 'Đang cập nhật', className: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200' },
  failed: { text: 'Cập nhật lỗi', className: 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200' },
  behind: { text: 'Có bản mới', className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
  current: {
    text: 'Mới nhất',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  },
}

function updateState({ update }: SystemReport): keyof typeof updateTones {
  const last = update.last
  if (last?.state === 'building') return 'building'
  // A failure stops mattering once another commit came along.
  if (last?.state === 'failed' && last.commit === update.latest?.commit) return 'failed'
  return update.behind ? 'behind' : 'current'
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{name}</dt>
      <dd className="mt-0.5 text-sm font-medium wrap-anywhere tabular-nums">{children}</dd>
    </div>
  )
}

const logNames: Record<LogSource, string> = { board: 'Hoạt động', update: 'Cập nhật' }

function LogView({ source }: { source: LogSource }) {
  const [lines, setLines] = useState<LogLine[] | null>(null)
  const [error, setError] = useState('')
  const [onlyErrors, setOnlyErrors] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Follows new lines while the reader is at the end, and stays put once they scroll up to read.
  const atEnd = useRef(true)

  const load = useCallback(
    () =>
      api<LogLine[]>('/system/logs?source=' + source).then(
        (data) => {
          setLines(data)
          setError('')
        },
        (err: unknown) => setError(messageOf(err)),
      ),
    [source],
  )
  usePolling(load, { interval: 5000 })
  useEffect(() => {
    if (box.current && atEnd.current) box.current.scrollTop = box.current.scrollHeight
  }, [lines, onlyErrors])

  const shown = (lines ?? []).filter((line) => !onlyErrors || line.level !== 'info')
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-end">
        <Button size="xs" variant="ghost" aria-pressed={onlyErrors} onClick={() => setOnlyErrors(!onlyErrors)}>
          <span
            aria-hidden
            className={cn('size-2 rounded-full', onlyErrors ? 'bg-rose-500' : 'border border-current')}
          />
          Chỉ lỗi và cảnh báo
        </Button>
      </div>
      <div className="h-80 overflow-hidden rounded-xl border bg-muted/40 p-1 focus-within:ring-2 focus-within:ring-ring/50">
        <div
          ref={box}
          // Focusable so a keyboard can scroll it.
          role="region"
          aria-label={'Logs ' + logNames[source].toLowerCase()}
          tabIndex={0}
          className="h-full scrollbar-thin overflow-auto overscroll-contain rounded-lg p-2 outline-none font-mono text-xs leading-5"
          onScroll={(event) => {
            const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
            atEnd.current = scrollHeight - scrollTop - clientHeight < 24
          }}
        >
          <div role="log">
            {error && !lines ? (
              <p className="text-destructive">{error}</p>
            ) : !lines ? (
              <p className="text-muted-foreground">Đang tải logs…</p>
            ) : !shown.length ? (
              <p className="text-muted-foreground">{onlyErrors ? 'Không có lỗi nào.' : 'Chưa có gì.'}</p>
            ) : (
              shown.map((line, index) => (
                <div key={index} className="grid gap-x-3 sm:grid-cols-[10.5rem_minmax(0,1fr)]">
                  <span className="text-muted-foreground">{line.at ? stamp.format(new Date(line.at)) : ''}</span>
                  <span
                    className={cn(
                      'whitespace-pre-wrap wrap-anywhere',
                      line.level === 'error' && 'text-destructive',
                      line.level === 'warn' && 'text-amber-800 dark:text-amber-300',
                    )}
                  >
                    {line.level !== 'info' && (
                      <span className="sr-only">{line.level === 'error' ? 'Lỗi: ' : 'Cảnh báo: '}</span>
                    )}
                    {line.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** How the board itself runs: its health, updates of its code, and its logs. */
export function SystemPanel({ onClose }: { onClose: () => void }) {
  const [report, setReport] = useState<SystemReport | null>(null)
  const [readAt, setReadAt] = useState(0)
  const [error, setError] = useState('')
  const [old, setOld] = useState(false)
  const [busy, setBusy] = useState(false)
  // While the board restarts it does not answer for a moment, which is no error then.
  const restarting = useRef<string | null>(null)

  const load = useCallback(async () => {
    try {
      const next = await api<SystemReport>('/system')
      if (restarting.current && restarting.current !== next.startedAt) {
        restarting.current = null
        toast.add({ type: 'success', title: 'VibeBoard đã khởi động lại.' })
      }
      setReport(next)
      setReadAt(Date.now())
      setError('')
      setOld(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setOld(true)
      else if (!restarting.current) setError(messageOf(err))
    }
  }, [])
  usePolling(load, { interval: 5000 })

  async function act(action: () => Promise<unknown>, message: string) {
    if (busy) return
    setBusy(true)
    try {
      await action()
      toast.add({ type: 'info', title: message })
      await load()
    } catch (err) {
      toast.add({ type: 'error', title: 'Chưa thực hiện được', description: messageOf(err) })
    } finally {
      setBusy(false)
    }
  }

  const state = report && updateState(report)
  const { update } = report ?? {}
  return (
    <OverlayLayout
      drawer
      title="Hệ thống"
      description={
        !report
          ? 'VibeBoard đang chạy thế nào.'
          : error
            ? 'Mất kết nối với bảng.'
            : `Đang chạy ${duration(readAt - Date.parse(report.startedAt))}, ${report.service ? 'tự chạy khi mở máy' : 'chạy tay'}.`
      }
      onClose={onClose}
      footer={
        <div className="action-row">
          {report?.service && (
            <Button
              variant="outline"
              className="mr-auto"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  restarting.current = report.startedAt
                  try {
                    await api('/system/restart', 'POST')
                  } catch (err) {
                    restarting.current = null
                    throw err
                  }
                }, 'Đang khởi động lại…')
              }
            >
              Khởi động lại
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </div>
      }
    >
      <div className="grid gap-5">
        {error && <ActionError title="Chưa đọc được trạng thái" message={error} className="" />}
        {old && (
          <p className="text-sm text-muted-foreground">
            Máy chủ đang chạy bản cũ, chưa có phần này. Khởi động lại bảng để xem.
          </p>
        )}
        {!report && !error && !old && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <MotionIcon name="loading" mode="loop" className="size-4" />
            Đang đọc trạng thái…
          </p>
        )}

        {report && update && state && (
          <>
            <section aria-label="Tài nguyên" className="grid gap-4 sm:grid-cols-2">
              <UsageChart
                title="Bộ nhớ (RAM)"
                points={report.samples.map(({ at, memory }) => ({ at, value: memory / 1024 / 1024 }))}
                format={(value) => number.format(value) + ' MB'}
                least={100}
              />
              <UsageChart
                title="CPU"
                points={report.samples.map(({ at, cpu }) => ({ at, value: cpu }))}
                format={percent}
                least={10}
              />
            </section>

            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Fact name="Phiên bản">v{report.version}</Fact>
              <Fact name="Khởi động lúc">{stamp.format(new Date(report.startedAt))}</Fact>
              <Fact name="RAM cao nhất gần đây">{megabytes(Math.max(...report.samples.map((s) => s.memory)))}</Fact>
              <Fact name="Yêu cầu đã xử lý">
                {number.format(report.requests.total)}
                {report.requests.errors > 0 && (
                  <span className="text-destructive"> · {number.format(report.requests.errors)} lỗi</span>
                )}
              </Fact>
              <Fact name="Node · tiến trình">
                {report.node} · {report.pid}
              </Fact>
            </dl>

            <section aria-labelledby="system-update" className="grid gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 id="system-update" className="detail-label mb-0 flex items-center gap-2.5">
                  Cập nhật
                  <Badge variant="secondary" className={updateTones[state].className}>
                    {updateTones[state].text}
                  </Badge>
                </h3>
                {report.service && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-pressed={update.auto}
                      disabled={busy}
                      onClick={() =>
                        void act(
                          () => api('/system', 'PATCH', { autoUpdate: !update.auto }),
                          update.auto ? 'Đã tắt tự cập nhật.' : 'Đã bật tự cập nhật.',
                        )
                      }
                    >
                      <span
                        aria-hidden
                        className={cn('size-2 rounded-full', update.auto ? 'bg-emerald-500' : 'border border-current')}
                      />
                      Tự cập nhật
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy || state === 'building' || state === 'current'}
                      onClick={() => void act(() => api('/system/update', 'POST'), 'Đang cập nhật…')}
                    >
                      {state === 'building' ? 'Đang cập nhật…' : state === 'failed' ? 'Thử lại' : 'Cập nhật ngay'}
                    </Button>
                  </div>
                )}
              </div>
              {update.latest && (
                <p className="text-sm text-muted-foreground">
                  {state === 'current' ? 'Đang chạy' : 'Bản mới'}: v{update.latest.version} ·{' '}
                  <span className="font-mono text-xs">{update.latest.commit.slice(0, 7)}</span> {update.latest.subject}
                </p>
              )}
              {state === 'current' && update.last?.state === 'done' && update.last.finishedAt && (
                <p className="text-sm text-muted-foreground">Cập nhật {timeAgo(update.last.finishedAt)}.</p>
              )}
              {state === 'failed' && (
                <>
                  <p className="text-sm">Bản mới bị lỗi nên bảng vẫn chạy bản cũ.</p>
                  <pre className="max-h-48 scrollbar-thin overflow-auto rounded-lg bg-muted/60 p-3 font-mono text-xs whitespace-pre-wrap wrap-anywhere">
                    {update.last!.error}
                  </pre>
                </>
              )}
              {!report.service && (
                <p className="text-sm text-muted-foreground">
                  Bảng đang chạy tay. Để tự chạy khi mở máy và tự cập nhật, chạy{' '}
                  <code className="docs-inline-code">pnpm board install</code> trong thư mục VibeBoard.
                </p>
              )}
            </section>

            <section aria-labelledby="system-log" className="border-t pt-4">
              <Tabs defaultValue="board" className="gap-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 id="system-log" className="detail-label mb-0">
                    Logs
                  </h3>
                  <TabsList aria-label="Loại logs">
                    <TabsTrigger value="board">{logNames.board}</TabsTrigger>
                    <TabsTrigger value="update">{logNames.update}</TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="board">
                  <LogView source="board" />
                </TabsContent>
                <TabsContent value="update">
                  <LogView source="update" />
                </TabsContent>
              </Tabs>
            </section>
          </>
        )}
      </div>
    </OverlayLayout>
  )
}
