import { taskLimits, type Label, type Milestone, type Task, type TaskInput } from '@vibeboard/contracts'
import { DisclosureSection } from '@/components/app/DisclosureSection'
import { LabelPicker } from '@/components/app/LabelPicker'
import { Choice, Input, Textarea } from '@/components/app/form-fields'
import { StatusMark, statusNames } from '@/components/app/presentation'
import { shortDate } from '@/lib/time'

const noMilestone = '__none__'

export function TaskFormSections({
  task,
  values,
  field,
  feedback,
  milestoneChoices,
  projectLabels,
}: {
  task?: Task
  values: TaskInput
  field: <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => void
  feedback: (key: keyof TaskInput) => { name: string; error?: string }
  milestoneChoices: Milestone[]
  projectLabels: Label[]
}) {
  return (
    <>
      <DisclosureSection
        title="Thông tin bổ sung"
        summary={[
          statusNames[values.status],
          values.dueDate && 'Hạn ' + shortDate(values.dueDate),
          values.milestone,
          values.labels.length > 0 && values.labels.length + ' nhãn',
        ]
          .filter(Boolean)
          .join(' · ')}
        defaultOpen={Boolean(task && (task.status !== 'todo' || task.dueDate || task.milestone || task.labels.length))}
        forceOpen={['status', 'dueDate', 'milestone', 'labels'].some((key) =>
          Boolean(feedback(key as keyof TaskInput).error),
        )}
      >
        <div className="field-grid">
          <Choice
            {...feedback('status')}
            label="Trạng thái"
            value={values.status}
            choices={statusNames}
            icon={(status) => <StatusMark status={status} />}
            onChange={(v) => field('status', v)}
          />
          <Input
            {...feedback('dueDate')}
            type="date"
            label="Hạn chót"
            value={values.dueDate ?? ''}
            onChange={(v) => field('dueDate', v || null)}
          />
          {milestoneChoices.length > 0 && (
            <Choice
              {...feedback('milestone')}
              label="Mốc"
              value={values.milestone ?? noMilestone}
              choices={{
                [noMilestone]: 'Không có mốc',
                ...Object.fromEntries(milestoneChoices.map((m) => [m.name, m.closed ? m.name + ' (đã đóng)' : m.name])),
              }}
              onChange={(v) => field('milestone', v === noMilestone ? null : v)}
            />
          )}
        </div>
        {projectLabels.length > 0 && (
          <LabelPicker
            error={feedback('labels').error}
            labels={projectLabels}
            value={values.labels}
            onChange={(v) => field('labels', v)}
          />
        )}
      </DisclosureSection>
      <DisclosureSection
        title="Kết quả và cách kiểm tra"
        summary="Đặt tiêu chí kiểm tra hoặc ghi kết quả bàn giao."
        defaultOpen={Boolean(task?.result || task?.verify)}
        forceOpen={Boolean(feedback('result').error || feedback('verify').error)}
      >
        <Textarea
          {...feedback('result')}
          label="Kết quả thực hiện"
          images
          value={values.result}
          limit={taskLimits.result}
          onChange={(v) => field('result', v)}
          rows={4}
          placeholder="Kết quả đã làm"
        />
        <Textarea
          {...feedback('verify')}
          label="Cách kiểm tra"
          value={values.verify}
          limit={taskLimits.verify}
          onChange={(v) => field('verify', v)}
          rows={3}
          placeholder="Các bước kiểm tra kết quả"
        />
      </DisclosureSection>
    </>
  )
}
