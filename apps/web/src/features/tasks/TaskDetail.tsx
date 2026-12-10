import { useState } from 'react'
import type { Label, Task } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { DueTag, LabelChip, Owner, PriorityTag, StatusTag } from '@/components/app/presentation'
import { isOverdue } from '@/lib/time'
import { Button } from '@/components/ui/button'
import { CheckIcon } from '@/icons'
import { messageOf } from '@/lib/api'
import { approveTask } from './review-actions'
import { TaskActivity } from './TaskActivity'
import { TaskConflict } from './TaskConflict'

/** Read-only drawer for a task: properties, description, result, history and, while in review, approval. */
export function TaskDetail({
  task,
  latestTask,
  projectName,
  labels,
  onEdit,
  onReload,
  onSaved,
  onClose,
}: {
  task: Task
  latestTask?: Task
  projectName?: string
  labels: Label[]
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
          <div>
            <dt>Mốc</dt>
            <dd className="text-sm">{task.milestone ?? <span className="text-muted-foreground">Không có mốc</span>}</dd>
          </div>
          <div>
            <dt>Hạn chót</dt>
            <dd>
              {task.dueDate ? (
                <DueTag dueDate={task.dueDate} overdue={isOverdue(task)} />
              ) : (
                <span className="text-sm text-muted-foreground">Không có hạn</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Nhãn</dt>
            <dd className="flex flex-wrap gap-1">
              {task.labels.length ? (
                task.labels.map((name) => (
                  <LabelChip
                    key={name}
                    name={name}
                    color={labels.find((l) => l.projectId === task.projectId && l.name === name)?.color ?? 'neutral'}
                  />
                ))
              ) : (
                <span className="text-sm text-muted-foreground">Không có nhãn</span>
              )}
            </dd>
          </div>
          {task.updatedBy && (
            <div>
              <dt>Cập nhật bởi</dt>
              <dd className="min-w-0 text-xs">
                <ActorName actor={task.updatedBy} />
              </dd>
            </div>
          )}
        </dl>
        <section>
          <h3 className="detail-label">Mô tả</h3>
          <p className="detail-copy">{task.description.trim() || 'Chưa có mô tả.'}</p>
        </section>
        <section className="result-section">
          <h3 className="detail-label">Kết quả thực hiện</h3>
          <p className="detail-copy">{task.result.trim() || 'Chưa có kết quả được ghi lại.'}</p>
          {task.verify.trim() && (
            <>
              <h3 className="detail-label mt-4">Cách kiểm tra</h3>
              <p className="detail-copy">{task.verify}</p>
            </>
          )}
        </section>
        <TaskActivity task={task} locked={locked} onReturned={onSaved} />
      </div>
    </OverlayLayout>
  )
}
