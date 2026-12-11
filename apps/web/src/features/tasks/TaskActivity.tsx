import { useCallback, useRef, useState, type FormEvent } from 'react'
import { Collapsible } from '@animate-ui/react/primitives/base-ui/collapsible'
import { taskLimits, type Task, type TaskEvent } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { eventSummary } from '@/components/app/event-summary'
import { RichText } from '@/components/app/RichText'
import { Textarea } from '@/components/app/form-fields'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { usePolling } from '@/hooks/use-polling'
import { api, messageOf } from '@/lib/api'
import { reasonError, returnTask } from './review-actions'

const time = new Intl.DateTimeFormat('vi', { dateStyle: 'short', timeStyle: 'short' })
function ActivityList({ events }: { events: TaskEvent[] }) {
  return (
    <ol className="activity-list">
      {events.map((event) => (
        <li key={event.id} data-kind={event.kind}>
          <div className="activity-meta">
            <ActorName actor={event.actor} />
            <span className="min-w-0 text-muted-foreground">{eventSummary(event)}</span>
            <time className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums" dateTime={event.createdAt}>
              {time.format(new Date(event.createdAt))}
            </time>
          </div>
          {event.body && (
            <div className="activity-body">
              <RichText text={event.body} />
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

/** History of a task plus a box to comment or, while it waits for review, send it back with a reason. */
export function TaskActivity({
  task,
  answered,
  locked,
  onReturned,
}: {
  task: Task
  /** Open questions; the history loads again when one is answered. */
  answered: number
  locked: boolean
  onReturned: (message: string) => Promise<void>
}) {
  const [events, setEvents] = useState<TaskEvent[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const recentCount = 4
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
  usePolling(load, { refreshKey: task.version + '/' + answered })

  function check() {
    const message = reasonError(draft, taskLimits.comment)
    setFieldError(message)
    return message ? null : draft.trim()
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
      await returnTask(task, body)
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
      {events && events.length > recentCount && (
        <Collapsible.Root open={showHistory} onOpenChange={setShowHistory}>
          <Collapsible.Trigger render={<Button type="button" size="sm" variant="outline" className="mb-3" />}>
            {showHistory ? 'Thu gọn lịch sử' : `Xem ${events.length - recentCount} hoạt động trước`}
          </Collapsible.Trigger>
          <Collapsible.Panel>
            <div className="pb-3">
              <ActivityList events={events.slice(0, -recentCount)} />
            </div>
          </Collapsible.Panel>
        </Collapsible.Root>
      )}
      {!!events?.length && <ActivityList events={events.slice(-recentCount)} />}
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
          images
          rows={3}
          disabled={!!busy}
          placeholder={task.status === 'review' ? 'Góp ý hoặc nội dung cần sửa' : 'Viết bình luận'}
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
