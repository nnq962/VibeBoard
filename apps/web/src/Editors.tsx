import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Choice, Input, Textarea } from './ui/controls'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { fieldMessages, useFormFeedback } from './ui/use-form-feedback'
import { CheckIcon, ErrorIcon, TrashIcon } from './icons'
import {
  createProject,
  createTask,
  defaultProjectColor,
  projectLimits,
  taskLimits,
  type Project,
  type ProjectColor,
  type ProjectInput,
  type Status,
  type Task,
  type TaskInput,
} from '@vibeboard/contracts'
import {
  Owner,
  OwnerMark,
  PriorityTag,
  PriorityMark,
  ProjectSwatch,
  StatusTag,
  StatusMark,
  assigneeNames,
  colorNames,
  priorityNames,
  statusNames,
} from './presentation'
import { api, ApiError, messageOf } from './workspace'
import { OverlayLayout } from './OverlayLayout'
import { ActorName, TaskActivity } from './TaskActivity'

interface DeleteAction {
  label: string
  question: string
  onConfirm: () => void
}

function ActionError({ title, message, className = 'mb-4' }: { title: string; message: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.focus() }, [message])
  return <Alert ref={ref} tabIndex={-1} variant="destructive" className={className}>
    <ErrorIcon /><AlertTitle>{title}</AlertTitle><AlertDescription>{message}</AlertDescription>
  </Alert>
}

function EditorActions({ formId, saveLabel, onClose, busy, disabled, deletion, error, confirming, setConfirming }: {
  formId: string
  saveLabel: string
  onClose: () => void
  busy: boolean
  disabled?: boolean
  deletion?: DeleteAction
  error: string
  confirming: boolean
  setConfirming: (value: boolean) => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return <div className="action-row">
    {deletion && <AlertDialog open={confirming} onOpenChange={(open, details) => {
      if (busy) details.cancel()
      else setConfirming(open)
    }}>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon" className="mr-auto" />}
        aria-label={deletion.label} title={deletion.label} disabled={busy}><TrashIcon /></AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef} inert={!confirming} aria-hidden={!confirming || undefined}
        className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col overflow-y-auto overscroll-contain">
        <AlertDialogHeader className="shrink-0">
          <AlertDialogTitle>{deletion.label}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">{deletion.question}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <ActionError title="Chưa xóa được" message={error} className="min-h-0 overflow-y-auto overscroll-contain" />}
        <AlertDialogFooter className="shrink-0">
          <AlertDialogCancel ref={cancelRef} disabled={busy}>Giữ lại</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} onClick={deletion.onConfirm}>
            {busy ? 'Đang xóa…' : 'Xác nhận xóa'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
    <Button variant="outline" disabled={busy} onClick={onClose}>Hủy</Button>
    <Button type="submit" form={formId} disabled={busy || disabled}>{busy ? 'Đang lưu…' : saveLabel}</Button>
  </div>
}

function taskValues(status: Status, task?: Task): TaskInput {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    result: task?.result ?? '',
    status,
    priority: task?.priority ?? 'normal',
    assignee: task?.assignee ?? 'unassigned',
  }
}

export function TaskEditor({
  task,
  latestTask,
  projects,
  initialProject,
  status,
  onSaved,
  onClose,
}: {
  task?: Task
  latestTask?: Task
  projects: Project[]
  initialProject: string
  status: Status
  onSaved: (message: string) => Promise<void>
  onClose: () => void
}) {
  const formId = useId()
  const [editing, setEditing] = useState(!task)
  const [baseline, setBaseline] = useState(task)
  const [values, setValues] = useState(() => taskValues(status, task))
  const [projectId, setProjectId] = useState(task?.projectId ?? initialProject)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const changedOutside = Boolean(baseline && latestTask && baseline.version !== latestTask.version)
  const input = createTask.safeParse(values)
  const messages = fieldMessages(input.error?.issues ?? [])
  if (!task && !projects.some(project => project.id === projectId)) {
    messages.projectId = projects.length ? 'Chọn một dự án hiện có cho công việc.' : 'Tạo dự án trước khi thêm công việc.'
  }
  const feedback = useFormFeedback({ ...values, projectId }, messages)
  const { formRef } = feedback

  useEffect(() => {
    if (task && editing) formRef.current?.querySelector<HTMLInputElement>('[name="title"]')?.focus()
  }, [editing, task, formRef])

  function field<K extends keyof TaskInput>(key: K, value: TaskInput[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy || changedOutside || confirmDelete || (baseline && !latestTask)) return
    setError('')
    if (!feedback.validate() || !input.success) return
    setBusy(true)
    try {
      if (baseline)
        await api('/tasks/' + baseline.id, 'PATCH', { ...input.data, expectedVersion: baseline.version })
      else await api('/projects/' + projectId + '/tasks', 'POST', input.data)
      await onSaved(baseline ? 'Đã lưu công việc ' + baseline.id + '.' : 'Đã tạo công việc.')
    } catch (err) {
      const issues = err instanceof ApiError && err.status === 404 && !baseline
        ? [{ field: 'projectId', message: 'Dự án vừa bị xóa. Chọn dự án khác để lưu công việc.' }]
        : err instanceof ApiError ? err.issues : []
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
  const unavailable = Boolean(baseline && !latestTask)
  function reloadTask() {
    if (!latestTask) return
    setBaseline(latestTask)
    setValues(taskValues(latestTask.status, latestTask))
    feedback.reset()
    setError('')
  }
  async function approve() {
    if (!baseline || busy || changedOutside || unavailable) return
    setBusy(true)
    setError('')
    try {
      await api('/tasks/' + baseline.id, 'PATCH', { status: 'done', expectedVersion: baseline.version })
      await onSaved('Đã duyệt ' + baseline.id + ' và chuyển sang Hoàn tất.')
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  const conflict = (unavailable || changedOutside) && <Alert role="status">
    <ErrorIcon />
    <AlertTitle>{unavailable ? 'Công việc này đã được xóa.' : 'Công việc vừa được cập nhật.'}</AlertTitle>
    {changedOutside && !unavailable && <AlertDescription className="grid justify-items-start gap-2">
      <p>Nạp lại để xem phiên bản mới nhất.</p>
      <Button size="sm" variant="outline" onClick={reloadTask}>Nạp bản mới nhất</Button>
    </AlertDescription>}
  </Alert>
  if (!editing && baseline)
    return (
      <OverlayLayout
        drawer
        label="Chi tiết công việc"
        title={baseline.title}
        description={[baseline.id, projectName].filter(Boolean).join(' · ')}
        busy={busy}
        onClose={close}
        footer={
          <div className="action-row">
            <Button
              variant={baseline.status === 'review' ? 'outline' : 'default'}
              disabled={busy || unavailable || changedOutside}
              onClick={() => { setError(''); setEditing(true) }}
            >
              Chỉnh sửa
            </Button>
            {baseline.status === 'review' && (
              <Button
                disabled={busy || unavailable || changedOutside}
                onClick={() => void approve()}
              >
                <CheckIcon />Duyệt hoàn tất
              </Button>
            )}
          </div>
        }
      >
        {error && <ActionError title="Chưa duyệt được công việc" message={error} />}
        <div className="task-detail">
          {conflict}
          <dl className="task-properties">
            <div>
              <dt>Trạng thái</dt>
              <dd>
                <StatusTag status={baseline.status} />
              </dd>
            </div>
            <div>
              <dt>Phụ trách</dt>
              <dd>
                <Owner assignee={baseline.assignee} />
              </dd>
            </div>
            <div>
              <dt>Ưu tiên</dt>
              <dd>
                <PriorityTag priority={baseline.priority} />
              </dd>
            </div>
            {baseline.updatedBy && <div>
              <dt>Cập nhật bởi</dt>
              <dd className="min-w-0 text-xs">
                <ActorName actor={baseline.updatedBy} />
              </dd>
            </div>}
          </dl>
          <section>
            <h3 className="detail-label">Mô tả</h3>
            <p className="detail-copy">{baseline.description.trim() || 'Chưa có mô tả.'}</p>
          </section>
          <section className="result-section">
            <h3 className="detail-label">Kết quả thực hiện</h3>
            <p className="detail-copy">{baseline.result.trim() || 'Chưa có kết quả được ghi lại.'}</p>
          </section>
          <TaskActivity task={baseline} locked={busy || unavailable || changedOutside} onReturned={onSaved} />
        </div>
      </OverlayLayout>
    )
  return (
    <OverlayLayout
      drawer
      title={baseline ? 'Chỉnh sửa công việc' : 'Thêm công việc'}
      description={baseline ? [baseline.id, projectName].filter(Boolean).join(' · ') : undefined}
      onClose={close}
      busy={busy}
      footer={
        <EditorActions
          formId={formId}
          saveLabel={baseline ? 'Lưu thay đổi' : 'Tạo công việc'}
          onClose={close}
          busy={busy}
          error={error}
          disabled={changedOutside || unavailable}
          confirming={confirmDelete}
          setConfirming={next => { setError(''); setConfirmDelete(next) }}
          deletion={
            task
              ? {
                  label: 'Xóa công việc',
                  question: 'Xóa vĩnh viễn công việc ' + task.id + '?',
                  onConfirm: remove,
                }
              : undefined
          }
        />
      }
    >
      {!confirmDelete && error && <ActionError title="Chưa lưu được thay đổi" message={error} />}
      <form id={formId} ref={feedback.formRef} noValidate onSubmit={save} inert={confirmDelete || busy} aria-busy={busy} className="editor-fields">
        {conflict}
        {!task && (
          <Choice
            {...feedback.field('projectId')}
            label="Dự án"
            required
            value={projectId}
            choices={Object.fromEntries(projects.map((p) => [p.id, p.name]))}
            onChange={setProjectId}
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
          icon={status => <StatusMark status={status} />}
          onChange={(v) => field('status', v)}
        />
        <div className="field-pair">
          <Choice
            {...feedback.field('priority')}
            label="Ưu tiên"
            value={values.priority}
            choices={priorityNames}
            icon={priority => <PriorityMark priority={priority} />}
            onChange={(v) => field('priority', v)}
          />
          <Choice
            {...feedback.field('assignee')}
            label="Phụ trách"
            value={values.assignee}
            choices={assigneeNames}
            icon={assignee => <OwnerMark assignee={assignee} />}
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
      </form>
    </OverlayLayout>
  )
}

function suggestId(name: string) {
  const words =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toUpperCase()
      .match(/[A-Z0-9]+/g) ?? []
  const code = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '')
  return code.replace(/^[^A-Z]+/, '').slice(0, words.length > 1 ? projectLimits.id : 3)
}

export function ProjectEditor({
  project,
  projects,
  onClose,
  onSaved,
}: {
  project?: Project
  projects: Project[]
  onClose: () => void
  onSaved: (id?: string) => Promise<void>
}) {
  const formId = useId()
  const [values, setValues] = useState<ProjectInput>(
    project ?? { id: '', name: '', description: '', repoPath: '', color: defaultProjectColor },
  )
  const [customId, setCustomId] = useState(Boolean(project))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { id, name, description, repoPath, color } = values
  const draft = { id, name, description, repoPath, color }
  const input = createProject.safeParse(draft)
  const messages = fieldMessages(input.error?.issues ?? [])
  if (!project && !messages.id && projects.some(p => p.id === id.trim().toUpperCase())) {
    messages.id = 'Mã dự án đã được sử dụng. Chọn một mã khác.'
  }
  const feedback = useFormFeedback(draft, messages)

  function field<K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) {
    setValues((p) => ({ ...p, [key]: value }))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy || confirmDelete) return
    setError('')
    if (!feedback.validate() || !input.success) return
    setBusy(true)
    try {
      if (project) await api('/projects/' + id, 'PATCH', { name, description, repoPath, color })
      else await api('/projects', 'POST', input.data)
      await onSaved(input.data.id)
    } catch (err) {
      const issues = !project && err instanceof ApiError && err.status === 409
        ? [{ field: 'id', message: 'Mã dự án đã được sử dụng. Chọn một mã khác.' }]
        : err instanceof ApiError ? err.issues : []
      if (!feedback.report(issues)) setError(messageOf(err))
      setBusy(false)
    }
  }
  async function remove() {
    if (!project || busy) return
    setError('')
    setBusy(true)
    try {
      await api('/projects/' + project.id, 'DELETE')
      setConfirmDelete(false)
      await onSaved()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  const close = () => {
    if (!busy) onClose()
  }
  return (
    <OverlayLayout
      title={project ? 'Cài đặt dự án' : 'Tạo dự án'}
      description={project?.isDemo ? 'Dự án mẫu' : undefined}
      onClose={close}
      busy={busy}
      footer={
        <EditorActions
          formId={formId}
          saveLabel={project ? 'Lưu thay đổi' : 'Tạo dự án'}
          busy={busy}
          error={error}
          onClose={close}
          confirming={confirmDelete}
          setConfirming={next => { setError(''); setConfirmDelete(next) }}
          deletion={
            project
              ? {
                  label: 'Xóa dự án',
                  question: 'Xóa dự án ' + project.id + ' và toàn bộ công việc?',
                  onConfirm: remove,
                }
              : undefined
          }
        />
      }
    >
      {!confirmDelete && error && <ActionError title="Chưa lưu được thay đổi" message={error} />}
      <form id={formId} ref={feedback.formRef} noValidate onSubmit={save} inert={confirmDelete || busy} aria-busy={busy} className="editor-fields">
        <Input
          {...feedback.field('name')}
          label="Tên dự án"
          value={values.name}
          onChange={(name) => setValues((p) => ({ ...p, name, id: customId ? p.id : suggestId(name) }))}
          autoFocus
          required
          limit={projectLimits.name}
          placeholder="Ví dụ: Website cá nhân"
        />
        <div className="field-pair">
          <Input
            {...feedback.field('id')}
            label="Mã dự án"
            dir="ltr"
            value={values.id}
            readOnly={Boolean(project)}
            required={!project}
            hint={project ? 'Mã cố định sau khi tạo dự án.' : '1–8 ký tự, bắt đầu bằng A–Z.'}
            onChange={(id) => {
              setCustomId(true)
              field('id', id.toUpperCase())
            }}
            placeholder="WEB"
            limit={projectLimits.id}
          />
          <Choice
            {...feedback.field('color')}
            label="Màu dự án"
            value={values.color}
            choices={colorNames}
            icon={color => <ProjectSwatch color={color} />}
            onChange={(color: ProjectColor) => field('color', color)}
          />
        </div>
        <Textarea
          {...feedback.field('description')}
          label="Mô tả"
          value={values.description}
          onChange={(v) => field('description', v)}
          rows={3}
          limit={projectLimits.description}
          trimCount
          placeholder="Mục tiêu của dự án"
        />
        <Input
          {...feedback.field('repoPath')}
          label="Thư mục repo"
          dir="ltr"
          limit={projectLimits.repoPath}
          value={values.repoPath}
          onChange={(v) => field('repoPath', v)}
          hint="Đường dẫn để Agent mở đúng thư mục trên máy."
          placeholder="/duong-dan/den/repo"
        />
      </form>
    </OverlayLayout>
  )
}
