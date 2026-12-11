import { CopyRichText, RichText } from '@/components/app/RichText'
import { useRef, useState } from 'react'
import type { DocumentInfo, Label, Question, Task } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { DueTag, LabelChip, Owner, PriorityTag, QuestionTag, StatusTag } from '@/components/app/presentation'
import { isOverdue } from '@/lib/time'
import { Button } from '@/components/ui/button'
import { DocumentLinks, type OpenDocument } from '@/features/documents/DocumentLinks'
import { QuestionReply } from '@/features/questions/QuestionReply'
import { CheckIcon } from '@/icons'
import { messageOf } from '@/lib/api'
import { approveTask } from './review-actions'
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
  const deleted = !latestTask
  const changedOutside = Boolean(latestTask && latestTask.version !== task.version)
  const locked = busy || deleted || changedOutside

  async function approve() {
    if (locked) return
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

  return (
    <OverlayLayout
      drawer
      label="Chi tiết công việc"
      title={task.title}
      description={[task.id, projectName].filter(Boolean).join(' · ')}
      busy={busy}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <div className="action-row">
          <Button variant={task.status === 'review' ? 'outline' : 'default'} disabled={locked} onClick={onEdit}>
            Chỉnh sửa
          </Button>
          {task.status === 'review' && (
            <Button disabled={locked} onClick={() => void approve()}>
              <CheckIcon />
              Duyệt hoàn tất
            </Button>
          )}
        </div>
      }
    >
      {error && <ActionError title="Chưa duyệt được công việc" message={error} />}
      <div className="task-detail">
        {(deleted || changedOutside) && <TaskConflict deleted={deleted} onReload={onReload} />}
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
        <dl className="task-properties">
          <div>
            <dt>Trạng thái</dt>
            <dd>
              <StatusTag status={task.status} />
            </dd>
          </div>
          <div>
            <dt>Phụ trách</dt>
            <dd>
              <Owner assignee={task.assignee} />
            </dd>
          </div>
          <div>
            <dt>Ưu tiên</dt>
            <dd>
              <PriorityTag priority={task.priority} />
            </dd>
          </div>
          {task.milestone && (
            <div>
              <dt>Mốc</dt>
              <dd>{task.milestone}</dd>
            </div>
          )}
          {task.dueDate && (
            <div>
              <dt>Hạn chót</dt>
              <dd>
                <DueTag dueDate={task.dueDate} overdue={isOverdue(task)} />
              </dd>
            </div>
          )}
          {task.labels.length > 0 && (
            <div>
              <dt>Nhãn</dt>
              <dd className="flex min-w-0 flex-wrap gap-1">
                {task.labels.map((name) => (
                  <LabelChip
                    key={name}
                    name={name}
                    color={labels.find((l) => l.projectId === task.projectId && l.name === name)?.color ?? 'neutral'}
                  />
                ))}
              </dd>
            </div>
          )}
          {task.updatedBy && (
            <div>
              <dt>Cập nhật bởi</dt>
              <dd className="min-w-0 text-xs">
                <ActorName actor={task.updatedBy} />
              </dd>
            </div>
          )}
        </dl>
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
            <DocumentLinks documents={documents} onOpen={onOpenDocument} />
          </section>
        )}
        <TaskActivity task={task} answered={questions.length} locked={locked} onReturned={onSaved} />
      </div>
    </OverlayLayout>
  )
}
