import { useId, useRef, useState, type ChangeEvent } from 'react'
import { projectExport, type ImportSummary, type Project, type ProjectImport } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { Button, buttonVariants } from '@/components/ui/button'
import { DownloadIcon, UploadIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { cn } from '@/lib/utils'

interface Picked {
  fileName: string
  data: ProjectImport
}

/** Reads a chosen file as an export; the message says what is wrong with it otherwise. */
async function readExport(file: File): Promise<Picked> {
  let json: unknown
  try {
    json = JSON.parse(await file.text())
  } catch {
    throw new Error(`${file.name} không phải tệp JSON.`)
  }
  const parsed = projectExport.safeParse(json)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!
    const where = issue.path.length ? ` (${issue.path.join('.')})` : ''
    throw new Error(`${file.name} chưa đúng dạng bản xuất VibeBoard: ${issue.message}${where}`)
  }
  return { fileName: file.name, data: parsed.data }
}

/** Export the project to a JSON file, or import one into it while it has no tasks, after a preview of what comes in. */
export function ProjectTransfer({
  project,
  hasTasks,
  editing = false,
  onImported,
}: {
  project: Project
  hasTasks: boolean
  editing?: boolean
  onImported: (summary: ImportSummary) => Promise<void>
}) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setPicked(null)
    try {
      setPicked(await readExport(file))
    } catch (err) {
      setError(messageOf(err))
    }
  }
  async function importPicked() {
    if (!picked || busy || hasTasks || editing) return
    setBusy(true)
    setError('')
    try {
      const summary = await api<ImportSummary>(`/projects/${project.id}/import`, 'POST', picked.data)
      setPicked(null)
      await onImported(summary)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const counts = picked && {
    tasks: picked.data.tasks.length,
    milestones: new Set([
      ...picked.data.milestones.map((m) => m.name),
      ...picked.data.tasks.flatMap((t) => (t.milestone ? [t.milestone] : [])),
    ]).size,
    labels: new Set([...picked.data.labels.map((l) => l.name), ...picked.data.tasks.flatMap((t) => t.labels)]).size,
  }

  return (
    <section aria-labelledby="transfer-title" className="grid gap-3 border-t pt-4">
      <div>
        <h3 id="transfer-title" className="detail-label mb-1">
          Nhập và xuất
        </h3>
        <p className="text-sm text-muted-foreground">
          Tệp JSON lưu công việc, lịch sử, mốc và nhãn. Chỉ nhập khi dự án chưa có công việc.
        </p>
      </div>
      {error && <ActionError title="Chưa nhập được" message={error} className="" />}
      <div className="flex flex-wrap gap-2">
        <a
          href={`/api/projects/${project.id}/export`}
          download
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
        >
          <DownloadIcon />
          Xuất JSON
        </a>
        <input
          ref={input}
          id={inputId}
          type="file"
          accept="application/json,.json"
          disabled={hasTasks || editing || busy}
          className="sr-only"
          tabIndex={-1}
          aria-label="Tệp JSON để nhập"
          onChange={(event) => void pick(event)}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={hasTasks || editing || busy}
          title={hasTasks ? 'Dự án đã có công việc' : editing ? 'Lưu hoặc hủy chỉnh sửa trước khi nhập' : undefined}
          onClick={() => input.current?.click()}
        >
          <UploadIcon />
          Nhập JSON
        </Button>
      </div>
      {picked && counts && (
        <div role="status" className="grid gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <p>
            <span className="font-medium wrap-anywhere">{picked.fileName}</span>
            {picked.data.project.name && (
              <span className="text-muted-foreground"> · dự án {picked.data.project.name}</span>
            )}
          </p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {(
              [
                ['công việc', counts.tasks],
                ['mốc', counts.milestones],
                ['nhãn', counts.labels],
              ] as const
            ).map(([name, count]) => (
              <div key={name} className="rounded-md bg-background px-2 py-1.5">
                <dd className="text-base font-semibold tabular-nums">{count}</dd>
                <dt className="text-xs text-muted-foreground">{name}</dt>
              </div>
            ))}
          </dl>
          <p className="text-muted-foreground">
            Công việc nhận mã mới {project.id}-1, {project.id}-2… theo thứ tự trong tệp, giữ nguyên thời gian và lịch
            sử. Mốc và nhãn chưa có sẽ được tạo.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setPicked(null)}>
              Hủy
            </Button>
            <Button size="sm" disabled={busy || editing || hasTasks} onClick={() => void importPicked()}>
              Nhập {counts.tasks} công việc
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
