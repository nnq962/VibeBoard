import { CopyRichText, RichText } from '@/components/app/RichText'
import { useRef, useState, type FormEvent } from 'react'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { taskLimits, type DocumentInfo, type Label, type Question, type Task } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { QuestionTag } from '@/components/app/presentation'
import { useDiscardGuard } from '@/components/app/DiscardGuard'
import { Textarea } from '@/components/app/form-fields'
import { Button } from '@/components/ui/button'
import { DocumentLinks, type OpenDocument } from '@/features/documents/DocumentLinks'
import { QuestionReply } from '@/features/questions/QuestionReply'
import { CheckIcon } from '@/icons'
import { messageOf } from '@/lib/api'
import { approveTask, reasonError, returnTask } from './review-actions'
import { TaskProperties } from './TaskProperties'
import { TaskActivity } from './TaskActivity'
import { TaskSteps } from './TaskSteps'
import { TaskConflict } from './TaskConflict'

/** A heading with a copy button and the text as Markdown, or `empty` in muted text when there is none. */
function TextSection({ title, text, empty }: { title: string; text: string; empty?: string }) {
  const rendered = useRef<HTMLDivElement>(null)
  const filled = text.trim()
  return (
    <section>
      <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
        <h3 className="detail-label mb-0">{title}</h3>
        {filled && <CopyRichText source={text} rendered={rendered} label={'Sao chép ' + title.toLowerCase()} />}
      </div>
      {filled ? <RichText ref={rendered} text={text} /> : <p className="text-sm text-muted-foreground">{empty}</p>}
    </section>
  )
}

/** Read-only drawer for a task: properties, description, result, history and, while in review, approval. */
export function TaskDetail({
  task,
  latestTask,
  projectName,
  labels,
  questions,
  documents,
  onOpenDocument,
  onAnswered,
  onEdit,
  onReload,
  onSaved,
  onClose,
}: {
  task: Task
  latestTask?: Task
  projectName?: string
  labels: Label[]
  questions: Question[]
  documents: DocumentInfo[]
  onOpenDocument: OpenDocument
  onAnswered: (message: string) => Promise<void>
  onEdit: () => void
  onReload: () => void
  onSaved: (message: string) => Promise<void>
  onClose: () => void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [returning, setReturning] = useState(false)
  const [heightMoves, setHeightMoves] = useState(false)
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState('')
  const reasonForm = useRef<HTMLFormElement>(null)
  const returnButton = useRef<HTMLButtonElement>(null)
  const guard = useDiscardGuard(
    returning && reason !== '',
    () => {
      setReturning(false)
      setReason('')
      setFieldError('')
      requestAnimationFrame(() => returnButton.current?.focus())
    },
    reasonForm,
    busy,
  )
  const leave = (action: () => void, why?: string) => guard.requestClose(why, action)
  const deleted = !latestTask
  const changedOutside = Boolean(latestTask && latestTask.version !== task.version)
  const locked = busy || deleted || changedOutside

  async function approve() {
    if (locked || returning || guard.deciding) return
    setBusy(true)
    setError('')
    try {
      await approveTask(task)
      await onSaved('Đã duyệt ' + task.id + ' và chuyển sang Hoàn tất.')
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  async function sendBack(event: FormEvent) {
    event.preventDefault()
    if (locked || guard.deciding) return
    const issue = reasonError(reason, taskLimits.comment, 'Nhập lý do trả lại.')
    setFieldError(issue)
    if (issue) {
      reasonForm.current?.querySelector('textarea')?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      await returnTask(task, reason.trim())
      await onSaved('Đã trả ' + task.id + ' về Đang làm kèm góp ý.')
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <OverlayLayout
      drawer
      label="Chi tiết công việc"
      title={task.title}
      description={[task.id, projectName].filter(Boolean).join(' · ')}
      busy={busy}
      onClose={(why) => leave(onClose, why)}
      footer={
        <AutoHeight
          deps={[returning, fieldError, error]}
          transition={heightMoves ? undefined : { duration: 0 }}
          className="-m-1 w-full p-1"
        >
          {returning ? (
            <form ref={reasonForm} onSubmit={sendBack} noValidate className="grid gap-3" aria-busy={busy}>
              {error && <ActionError title="Chưa trả lại được công việc" message={error} className="" />}
              <Textarea
                label="Lý do trả lại"
                name="reason"
                value={reason}
                onChange={(value) => {
                  setReason(value)
                  setFieldError('')
                }}
                placeholder="Nội dung cần sửa"
                error={fieldError}
                limit={taskLimits.comment}
                trimCount
                images
                rows={3}
                autoFocus
                data-initial-focus
                disabled={busy || guard.deciding}
              />
              <div className="action-row">
                {guard.cancelButton}
                <Button type="submit" disabled={locked || guard.deciding}>
                  {busy ? 'Đang trả lại…' : 'Gửi và trả lại'}
                </Button>
              </div>
            </form>
          ) : (
            <div className="action-row flex-nowrap">
              <Button
                variant={task.status === 'review' ? 'ghost' : 'default'}
                disabled={locked}
                onClick={() => leave(onEdit)}
                className="mr-auto"
              >
                Chỉnh sửa
              </Button>
              {task.status === 'review' && (
                <>
                  <Button
                    ref={returnButton}
                    variant="outline"
                    disabled={locked}
                    onClick={() => {
                      setHeightMoves(true)
                      setReturning(true)
                      setError('')
                    }}
                  >
                    Trả lại
                  </Button>
                  <Button aria-label="Duyệt hoàn tất" disabled={locked} onClick={() => void approve()}>
                    <CheckIcon />
                    Duyệt
                  </Button>
                </>
              )}
            </div>
          )}
        </AutoHeight>
      }
    >
      {error && !returning && <ActionError title="Chưa xử lý được công việc" message={error} />}
      <div className="task-detail">
        {(deleted || changedOutside) && <TaskConflict deleted={deleted} onReload={() => leave(onReload)} />}
        {questions.map((question) => (
          <section
            key={question.id}
            aria-label={'Câu hỏi của ' + question.actor}
            className="grid min-w-0 gap-3 rounded-xl border border-amber-600/40 p-4 dark:border-amber-400/40"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <QuestionTag />
              <ActorName actor={question.actor} />
            </div>
            <RichText text={question.body} />
            <QuestionReply question={question} onAnswered={onAnswered} />
          </section>
        ))}
        <TaskProperties task={task} labels={labels} />
        {/* Agents tick steps off without a new version, so the latest are shown rather than those at opening. */}
        <TaskSteps task={latestTask ?? task} />
        {task.description.trim() && <TextSection title="Mô tả" text={task.description} />}
        {(task.result.trim() || task.verify.trim() || task.status === 'review') && (
          <div className="result-section grid gap-4">
            <TextSection title="Kết quả thực hiện" text={task.result} empty="Chưa có kết quả bàn giao." />
            {task.verify.trim() && <TextSection title="Cách kiểm tra" text={task.verify} />}
          </div>
        )}
        {documents.length > 0 && (
          <section>
            <h3 className="detail-label">Tài liệu</h3>
            <DocumentLinks documents={documents} onOpen={(...args) => leave(() => onOpenDocument(...args))} />
          </section>
        )}
        <TaskActivity task={task} answered={questions.length} />
      </div>
    </OverlayLayout>
  )
}
