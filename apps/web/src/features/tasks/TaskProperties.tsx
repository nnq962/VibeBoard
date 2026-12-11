import type { Label, Task } from '@vibeboard/contracts'
import { ActorName } from '@/components/app/ActorName'
import { DisclosureSection } from '@/components/app/DisclosureSection'
import { DueTag, LabelChip, Owner, PriorityTag, StatusTag } from '@/components/app/presentation'
import { isOverdue } from '@/lib/time'

export function TaskProperties({ task, labels }: { task: Task; labels: Label[] }) {
  const extra = (
    <dl className="task-properties border-0 bg-transparent p-0">
      {task.milestone && (
        <div>
          <dt>Mốc</dt>
          <dd>{task.milestone}</dd>
        </div>
      )}
      {task.labels.length > 0 && (
        <div>
          <dt>Nhãn</dt>
          <dd className="flex min-w-0 flex-wrap gap-1 [&_.truncate]:whitespace-normal [&_.truncate]:wrap-anywhere">
            {task.labels.map((name) => (
              <LabelChip
                key={name}
                name={name}
                color={
                  labels.find((label) => label.projectId === task.projectId && label.name === name)?.color ?? 'neutral'
                }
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
  )
  const hasExtra = Boolean(task.milestone || task.labels.length || task.updatedBy)
  return (
    <section aria-label="Thông tin công việc" className="rounded-xl border bg-muted/30 p-3 sm:p-4">
      <dl className="task-properties grid-cols-2 border-0 bg-transparent p-0">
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
        {task.dueDate && (
          <div>
            <dt>Hạn chót</dt>
            <dd>
              <DueTag dueDate={task.dueDate} overdue={isOverdue(task)} />
            </dd>
          </div>
        )}
      </dl>
      {hasExtra && (
        <>
          <div className="mt-3 sm:hidden">
            <DisclosureSection title="Thông tin thêm">{extra}</DisclosureSection>
          </div>
          <div className="mt-4 hidden border-t pt-4 sm:block">{extra}</div>
        </>
      )}
    </section>
  )
}
