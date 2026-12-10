import { useEffect, useId, useState, type FormEvent } from 'react'
import {
  createTask,
  taskLimits,
  type Label,
  type Milestone,
  type Project,
  type Status,
  type Task,
  type TaskInput,
} from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { EditorActions } from '@/components/app/EditorActions'
import { Choice, Input, Textarea } from '@/components/app/form-fields'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import {
  OwnerMark,
  PriorityMark,
  ProjectSwatch,
  StatusMark,
  assigneeNames,
  priorityNames,
  statusNames,
} from '@/components/app/presentation'
import { fieldMessages, useFormFeedback } from '@/hooks/use-form-feedback'
import { api, ApiError, messageOf } from '@/lib/api'
import { TaskConflict } from './TaskConflict'

const noMilestone = '__none__'

/** A new task starts in the project's active milestone while that milestone is open. */
function defaultMilestone(projectId: string, projects: Project[], milestones: Milestone[]) {
  const active = projects.find((p) => p.id === projectId)?.activeMilestone
  return milestones.some((m) => m.projectId === projectId && m.name === active && !m.closed) ? active! : null
}

function initialValues(status: Status, milestone: string | null, task?: Task): TaskInput {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    result: task?.result ?? '',
    verify: task?.verify ?? '',
    status: task?.status ?? status,
    priority: task?.priority ?? 'normal',
    assignee: task?.assignee ?? 'unassigned',
    milestone: task ? task.milestone : milestone,
    labels: task?.labels ?? [],
    dueDate: task?.dueDate ?? null,
  }
}

/** The project's labels as toggle buttons; pressed ones are on the task. */
function LabelPicker({
  labels,
  value,
  onChange,
}: {
  labels: Label[]
  value: string[]
  onChange: (names: string[]) => void
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Nhãn</legend>
      <div className="flex flex-wrap gap-1.5">
        {labels.map((label) => {
          const on = value.includes(label.name)
          return (
            <button
              key={label.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((name) => name !== label.name) : [...value, label.name])}
              className={
                'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ' +
                (on
                  ? 'border-foreground/40 bg-muted font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-muted')
              }
            >
              <ProjectSwatch color={label.color} />
              {label.name}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Create a task, or edit `task` as it was when the form opened. */
export function TaskForm({
  task,
  latestTask,
  projects,
  milestones,
  labels,
  initialProject,
  status,
  onReload,
  onSaved,
  onClose,
}: {
  task?: Task
  latestTask?: Task
  projects: Project[]
  milestones: Milestone[]
  labels: Label[]
  initialProject: string
  status: Status
  onReload: () => void
  onSaved: (message: string) => Promise<void>
  onClose: () => void
}) {
  const formId = useId()
  const [projectId, setProjectId] = useState(task?.projectId ?? initialProject)
  const [values, setValues] = useState(() =>
    initialValues(status, defaultMilestone(projectId, projects, milestones), task),
  )
  // Closed milestones are left out, except the one the task is already in.
  const milestoneChoices = milestones.filter(
    (m) => m.projectId === projectId && (!m.closed || m.name === task?.milestone),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const deleted = Boolean(task && !latestTask)
  const changedOutside = Boolean(task && latestTask && task.version !== latestTask.version)
  const input = createTask.safeParse(values)
  const messages = fieldMessages(input.error?.issues ?? [])
  if (!task && !projects.some((project) => project.id === projectId)) {
    messages.projectId = projects.length
      ? 'Chọn một dự án hiện có cho công việc.'
      : 'Tạo dự án trước khi thêm công việc.'
  }
  const projectLabels = labels.filter((l) => l.projectId === projectId)
  const feedback = useFormFeedback(
    {
      ...values,
      milestone: values.milestone ?? '',
      labels: values.labels.join(),
      dueDate: values.dueDate ?? '',
      projectId,
    },
    messages,
  )
  const { formRef } = feedback

  useEffect(() => {
    if (task) formRef.current?.querySelector<HTMLInputElement>('[name="title"]')?.focus()
  }, [task, formRef])

  function field<K extends keyof TaskInput>(key: K, value: TaskInput[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy || changedOutside || confirmDelete || deleted) return
    setError('')
    if (!feedback.validate() || !input.success) return
    setBusy(true)
    try {
      if (task) await api('/tasks/' + task.id, 'PATCH', { ...input.data, expectedVersion: task.version })
      else await api('/projects/' + projectId + '/tasks', 'POST', input.data)
      await onSaved(task ? 'Đã lưu công việc ' + task.id + '.' : 'Đã tạo công việc.')
    } catch (err) {
      const issues =
        err instanceof ApiError && err.status === 404 && !task
          ? [{ field: 'projectId', message: 'Dự án vừa bị xóa. Chọn dự án khác để lưu công việc.' }]
          : err instanceof ApiError
            ? err.issues
            : []
      if (!feedback.report(issues)) setError(messageOf(err))
      setBusy(false)
    }
  }
  async function remove() {
    if (!task || busy) return
    setError('')
    setBusy(true)
    try {
      await api('/tasks/' + task.id, 'DELETE')
      setConfirmDelete(false)
      await onSaved('Đã xóa công việc ' + task.id + '.')
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  const close = () => {
    if (!busy) onClose()
  }
  const projectName = projects.find((p) => p.id === projectId)?.name

  return (
    <OverlayLayout
      drawer
      title={task ? 'Chỉnh sửa công việc' : 'Thêm công việc'}
      description={task ? [task.id, projectName].filter(Boolean).join(' · ') : undefined}
      onClose={close}
      busy={busy}
      footer={
        <EditorActions
          formId={formId}
          saveLabel={task ? 'Lưu thay đổi' : 'Tạo công việc'}
          onClose={close}
          busy={busy}
          error={error}
          disabled={changedOutside || deleted}
          confirming={confirmDelete}
          setConfirming={(next) => {
            setError('')
            setConfirmDelete(next)
          }}
          deletion={
            task
              ? { label: 'Xóa công việc', question: 'Xóa vĩnh viễn công việc ' + task.id + '?', onConfirm: remove }
              : undefined
          }
        />
      }
    >
      {!confirmDelete && error && <ActionError title="Chưa lưu được thay đổi" message={error} />}
      <form
        id={formId}
        ref={formRef}
        noValidate
        onSubmit={save}
        inert={confirmDelete || busy}
        aria-busy={busy}
        className="editor-fields"
      >
        {(deleted || changedOutside) && <TaskConflict deleted={deleted} onReload={onReload} />}
        {!task && (
          <Choice
            {...feedback.field('projectId')}
            label="Dự án"
            required
            value={projectId}
            choices={Object.fromEntries(projects.map((p) => [p.id, p.name]))}
            onChange={(next) => {
              setProjectId(next)
              field('milestone', defaultMilestone(next, projects, milestones))
              field('labels', [])
            }}
          />
        )}
        <Input
          {...feedback.field('title')}
          label="Tiêu đề"
          value={values.title}
          onChange={(v) => field('title', v)}
          autoFocus
          required
          limit={taskLimits.title}
          placeholder="Tên công việc"
        />
        <Textarea
          {...feedback.field('description')}
          label="Mô tả"
          value={values.description}
          limit={taskLimits.description}
          onChange={(v) => field('description', v)}
          rows={4}
          placeholder="Yêu cầu và cách kiểm tra kết quả"
        />
        <Choice
          {...feedback.field('status')}
          label="Trạng thái"
          value={values.status}
          choices={statusNames}
          icon={(status) => <StatusMark status={status} />}
          onChange={(v) => field('status', v)}
        />
        {milestoneChoices.length > 0 && (
          <Choice
            label="Mốc"
            value={values.milestone ?? noMilestone}
            choices={{
              [noMilestone]: 'Không có mốc',
              ...Object.fromEntries(milestoneChoices.map((m) => [m.name, m.closed ? m.name + ' (đã đóng)' : m.name])),
            }}
            onChange={(v) => field('milestone', v === noMilestone ? null : v)}
          />
        )}
        <Input
          {...feedback.field('dueDate')}
          type="date"
          label="Hạn chót"
          value={values.dueDate ?? ''}
          onChange={(v) => field('dueDate', v || null)}
        />
        {projectLabels.length > 0 && (
          <LabelPicker labels={projectLabels} value={values.labels} onChange={(v) => field('labels', v)} />
        )}
        <div className="field-pair">
          <Choice
            {...feedback.field('priority')}
            label="Ưu tiên"
            value={values.priority}
            choices={priorityNames}
            icon={(priority) => <PriorityMark priority={priority} />}
            onChange={(v) => field('priority', v)}
          />
          <Choice
            {...feedback.field('assignee')}
            label="Phụ trách"
            value={values.assignee}
            choices={assigneeNames}
            icon={(assignee) => <OwnerMark assignee={assignee} />}
            onChange={(v) => field('assignee', v)}
          />
        </div>
        <Textarea
          {...feedback.field('result')}
          label="Kết quả thực hiện"
          value={values.result}
          limit={taskLimits.result}
          onChange={(v) => field('result', v)}
          rows={3}
          placeholder="Ghi chú hoặc đường dẫn để duyệt"
        />
        <Textarea
          {...feedback.field('verify')}
          label="Cách kiểm tra"
          value={values.verify}
          limit={taskLimits.verify}
          onChange={(v) => field('verify', v)}
          rows={2}
          placeholder="Các bước để tự kiểm tra, ví dụ: Cài đặt › Xem gói Pro, thử chữ lớn"
        />
      </form>
    </OverlayLayout>
  )
}
