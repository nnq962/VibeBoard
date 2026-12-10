import { useCallback, useRef, useState, type FormEvent } from 'react'
import { taskLimits, type Task, type TaskChange, type TaskEvent } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { Textarea } from '@/components/app/form-fields'
import { assigneeNames, priorityNames, statusNames } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { usePolling } from '@/hooks/use-polling'
import { AgentIcon, UserIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'

const time = new Intl.DateTimeFormat('vi', { dateStyle: 'short', timeStyle: 'short' })
const actorNames: Record<string, string> = { me: 'Tôi', agent: 'Agent', vibeboard: 'VibeBoard' }

function describe(change: TaskChange) {
  switch (change.field) {
    case 'status':
      return `chuyển từ ${statusNames[change.from as Task['status']]} sang ${statusNames[change.to as Task['status']]}`
    case 'assignee':
      return `giao cho ${assigneeNames[change.to as Task['assignee']]}`
    case 'priority':
      return `đổi ưu tiên sang ${priorityNames[change.to as Task['priority']]}`
    case 'title':
      return 'đổi tiêu đề'
    case 'description':
      return 'sửa mô tả'
    case 'result':
      return 'cập nhật kết quả'
  }
}

function summary(event: TaskEvent) {
  if (event.kind === 'created') return 'đã tạo công việc'
  if (event.kind === 'comment') return 'đã bình luận'
  return 'đã ' + event.changes.map(describe).join(', ')
}

export function ActorName({ actor }: { actor: string }) {
  const Icon = actor === 'me' ? UserIcon : AgentIcon
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
      <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{actorNames[actor] ?? actor}</span>
    </span>
  )
}

/** History of a task plus a box to comment or, while it waits for review, send it back with a reason. */
export function TaskActivity({
  task,
  locked,
  onReturned,
}: {
  task: Task
  locked: boolean
  onReturned: (message: string) => Promise<void>
}) {
  const [events, setEvents] = useState<TaskEvent[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'' | 'comment' | 'return'>('')
  const latest = useRef(0)

  const load = useCallback(async () => {
    const sequence = ++latest.current
    try {
      const data = await api<TaskEvent[]>('/tasks/' + task.id + '/events')
      if (sequence === latest.current) {
        setEvents(data)
        setLoadError('')
      }
    } catch (err) {
      if (sequence === latest.current) setLoadError(messageOf(err))
    }
  }, [task.id])

  // Comments do not change the task version, so the history polls on its own while the drawer is open.
  usePolling(load, { refreshKey: task.version })

  function check() {
    const body = draft.trim()
    const message = !body
      ? 'Nhập nội dung bình luận.'
      : body.length > taskLimits.comment
        ? 'Bình luận tối đa 8.000 ký tự.'
        : ''
    setFieldError(message)
    return message ? null : body
  }

  async function comment(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    const body = check()
    if (!body) return
    setBusy('comment')
    try {
      await api('/tasks/' + task.id + '/comments', 'POST', { body })
      setDraft('')
      toast.add({ type: 'success', title: 'Đã gửi bình luận cho ' + task.id + '.' })
      await load()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy('')
    }
  }

  async function sendBack() {
    if (busy || locked) return
    setError('')
    const body = check()
    if (!body) return
    setBusy('return')
    try {
      await api('/tasks/' + task.id, 'PATCH', { status: 'in_progress', comment: body, expectedVersion: task.version })
      await onReturned('Đã trả ' + task.id + ' về Đang làm kèm góp ý.')
    } catch (err) {
      setError(messageOf(err))
      setBusy('')
    }
  }

  return (
    <section className="activity-section" aria-labelledby={task.id + '-activity'}>
      <h3 id={task.id + '-activity'} className="detail-label">
        Trao đổi và lịch sử
      </h3>
      {loadError && !events && <p className="text-sm text-destructive">{loadError}</p>}
      {!events && !loadError && <p className="text-sm text-muted-foreground">Đang tải lịch sử…</p>}
      {events?.length === 0 && <p className="text-sm text-muted-foreground">Chưa có lịch sử cho công việc này.</p>}
      {!!events?.length && (
        <ol className="activity-list">
          {events.map((event) => (
            <li key={event.id} data-kind={event.kind}>
              <div className="activity-meta">
                <ActorName actor={event.actor} />
                <span className="min-w-0 text-muted-foreground">{summary(event)}</span>
                <time
                  className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums"
                  dateTime={event.createdAt}
                >
                  {time.format(new Date(event.createdAt))}
                </time>
              </div>
              {event.body && <p className="activity-body">{event.body}</p>}
            </li>
          ))}
        </ol>
      )}
      <form className="mt-4 grid gap-3" noValidate onSubmit={comment} aria-busy={!!busy}>
        {error && <ActionError title="Chưa gửi được" message={error} className="" />}
        <Textarea
          label="Bình luận"
          name="comment"
          value={draft}
          onChange={(value) => {
            setDraft(value)
            if (fieldError) setFieldError('')
          }}
          error={fieldError}
          limit={taskLimits.comment}
          trimCount
          rows={3}
          disabled={!!busy}
          placeholder={
            task.status === 'review' ? 'Góp ý cho Agent hoặc lý do cần sửa' : 'Ghi chú cho Agent hoặc người duyệt'
          }
        />
        <div className="action-row">
          {task.status === 'review' && (
            <Button type="button" variant="outline" disabled={!!busy || locked} onClick={() => void sendBack()}>
              {busy === 'return' ? 'Đang trả lại…' : 'Trả lại để sửa'}
            </Button>
          )}
          <Button type="submit" variant={task.status === 'review' ? 'secondary' : 'outline'} disabled={!!busy}>
            {busy === 'comment' ? 'Đang gửi…' : 'Gửi bình luận'}
          </Button>
        </div>
      </form>
    </section>
  )
}
