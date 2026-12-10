import { useCallback, useEffect, useState } from 'react'
import { retentionChoices, type Finished, type Project, type StorageReport } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ConfirmDelete } from '@/components/app/ConfirmDelete'
import { Choice } from '@/components/app/form-fields'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { ProjectMark } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { api, messageOf } from '@/lib/api'

const quantity = new Intl.NumberFormat('vi', { maximumFractionDigits: 1 })

/** "820 B", "12,4 KB", "3,1 MB"… */
function size(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return quantity.format(value) + ' ' + units[unit]
}

const allProjects = '__all__'
const ages = {
  '0': 'Mọi công việc đã xong',
  '7': 'Xong hơn 7 ngày',
  '30': 'Xong hơn 30 ngày',
  '90': 'Xong hơn 90 ngày',
}
type Age = keyof typeof ages
const never = 'never'
const retentions: Record<string, string> = {
  [never]: 'Giữ mãi',
  ...Object.fromEntries(retentionChoices.map((days) => [days, `Sau ${days} ngày`])),
}

function finishedPath(days: number | string, projectId?: string) {
  return '/storage/finished?' + new URLSearchParams({ days: String(days), ...(projectId ? { projectId } : {}) })
}

/** How much disk space the board uses and by what, with finished tasks to delete now or after a while. */
export function StoragePanel({
  projects,
  onChanged,
  onClose,
}: {
  projects: Project[]
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const [report, setReport] = useState<StorageReport | null>(null)
  const [error, setError] = useState('')
  const [scope, setScope] = useState(allProjects)
  const [age, setAge] = useState<Age>('30')
  // Counts are kept with the choice they were made for, so a late answer never shows under another one.
  const [found, setFound] = useState<(Finished & { path: string }) | null>(null)
  const [pending, setPending] = useState<{ days: number; tasks: number } | null>(null)
  const [busy, setBusy] = useState(false)

  const path = finishedPath(age, scope === allProjects ? undefined : scope)
  const ready = found?.path === path ? found : null
  const load = useCallback(
    () =>
      Promise.all([api<StorageReport>('/storage'), api<Finished>(path)]).then(
        ([nextReport, nextFound]) => {
          setReport(nextReport)
          setFound({ ...nextFound, path })
          setError('')
        },
        (err: unknown) => setError(messageOf(err)),
      ),
    [path],
  )
  useEffect(() => {
    void load()
  }, [load])

  async function clean() {
    const deleted = await api<Finished>(path, 'DELETE')
    toast.add({ type: 'success', title: `Đã xóa ${deleted.tasks} công việc đã xong.` })
    await Promise.all([load(), onChanged()])
  }
  async function keepFor(days: number | null) {
    setBusy(true)
    setError('')
    try {
      setReport(await api<StorageReport>('/storage', 'PATCH', { retentionDays: days }))
      setPending(null)
      toast.add({
        type: 'success',
        title: days ? `Công việc đã xong sẽ tự xóa sau ${days} ngày.` : 'Công việc đã xong được giữ mãi.',
      })
      await Promise.all([load(), onChanged()])
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }
  async function choose(value: string) {
    setPending(null)
    if (value === never) return keepFor(null)
    try {
      const days = Number(value)
      setPending({ days, tasks: (await api<Finished>(finishedPath(days))).tasks })
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const largest = Math.max(1, ...(report?.projects ?? []).map((item) => item.bytes))
  const where = scope === allProjects ? 'mọi dự án' : 'dự án ' + (projects.find((p) => p.id === scope)?.name ?? scope)
  return (
    <OverlayLayout
      drawer
      title="Dung lượng"
      description="VibeBoard đang dùng bao nhiêu ổ cứng, và dọn bớt công việc đã xong."
      busy={busy}
      onClose={onClose}
      footer={
        <div className="action-row">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Đóng
          </Button>
        </div>
      }
    >
      {error && <ActionError title="Chưa đọc hoặc lưu được" message={error} />}
      {!report && !error && <p className="text-sm text-muted-foreground">Đang tính dung lượng…</p>}
      {report && (
        <div className="grid gap-5">
          <section>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">
              {size(report.database + report.backups)}
            </p>
            <dl className="mt-3 grid gap-2 text-center sm:grid-cols-3">
              {[
                ['Dữ liệu', size(report.database), 'gồm cả ảnh'],
                ['Ảnh', size(report.images.bytes), `${report.images.count} ảnh`],
                ['Bản sao lưu', size(report.backups), 'data/backups'],
              ].map(([name, value, note]) => (
                <div key={name} className="grid rounded-lg bg-muted/60 px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{name}</dt>
                  <dd className="font-semibold tabular-nums">{value}</dd>
                  <dd className="text-xs text-muted-foreground">{note}</dd>
                </div>
              ))}
            </dl>
          </section>

          {report.projects.length > 0 && (
            <section className="border-t pt-4">
              <h3 className="detail-label">Theo dự án</h3>
              <ul className="grid gap-3">
                {report.projects.map((item) => {
                  const project = projects.find((p) => p.id === item.id)
                  return (
                    <li key={item.id} className="grid gap-1.5 text-sm">
                      <div className="flex items-center gap-2">
                        {project && <ProjectMark color={project.color} className="size-5 [&_svg]:size-3.5!" />}
                        <span className="min-w-0 truncate">{project?.name ?? item.id}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {item.done}/{item.tasks} đã xong
                        </span>
                        <span className="ml-auto shrink-0 tabular-nums">{size(item.bytes)}</span>
                      </div>
                      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary/60"
                          style={{ width: (item.bytes / largest) * 100 + '%' }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <section className="grid gap-3 border-t pt-4">
            <div>
              <h3 className="detail-label mb-1">Dọn công việc đã xong</h3>
              <p className="text-sm text-muted-foreground">
                Xóa hẳn kèm lịch sử và ảnh. Muốn giữ lại, hãy xuất dự án ra tệp JSON trước.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Choice
                label="Trong"
                value={scope}
                choices={{
                  [allProjects]: 'Tất cả dự án',
                  ...Object.fromEntries(projects.map((p) => [p.id, p.name])),
                }}
                onChange={setScope}
              />
              <Choice label="Công việc" value={age} choices={ages} onChange={setAge} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-sm text-muted-foreground">
                {!ready
                  ? 'Đang đếm…'
                  : ready.tasks
                    ? `${ready.tasks} công việc, khoảng ${size(ready.bytes)}`
                    : 'Không có công việc nào để dọn.'}
              </p>
              <ConfirmDelete
                label={`Xóa ${ready?.tasks ?? 0} công việc đã xong`}
                question={`Xóa vĩnh viễn ${ready?.tasks ?? 0} công việc đã xong trong ${where}, kèm lịch sử và ảnh? Không khôi phục lại được.`}
                trigger={{ text: 'Xóa công việc đã xong', disabled: busy || !ready?.tasks }}
                onConfirm={clean}
              />
            </div>
          </section>

          <section className="grid gap-3 border-t pt-4">
            <div>
              <h3 className="detail-label mb-1">Tự động xóa</h3>
              <p className="text-sm text-muted-foreground">
                Công việc đã xong, không ai sửa hay bình luận trong thời gian này, sẽ tự xóa hẳn ở mọi dự án.
              </p>
            </div>
            <div className="sm:max-w-1/2">
              <Choice
                label="Xóa công việc đã xong"
                value={String(pending?.days ?? report.retentionDays ?? never)}
                choices={retentions}
                onChange={(value) => void choose(value)}
              />
            </div>
            {pending && (
              <div role="alert" className="grid gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
                <p>
                  {pending.tasks
                    ? `Bật lên sẽ xóa ngay ${pending.tasks} công việc đã xong hơn ${pending.days} ngày, không khôi phục lại được.`
                    : `Chưa có công việc nào xong hơn ${pending.days} ngày, nên hiện chưa xóa gì.`}
                </p>
                <div className="action-row">
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPending(null)}>
                    Hủy
                  </Button>
                  <Button
                    variant={pending.tasks ? 'destructive' : 'default'}
                    size="sm"
                    disabled={busy}
                    onClick={() => void keepFor(pending.days)}
                  >
                    Bật tự động xóa
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </OverlayLayout>
  )
}
