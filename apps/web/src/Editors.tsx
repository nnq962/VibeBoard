import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { Textarea } from '@/components/base/textarea/textarea'
import { CheckIcon, ProjectIcon, TrashIcon } from './icons'
import {
  createProject,
  createTask,
  type Project,
  type ProjectColor,
  type ProjectInput,
  type Status,
  type Task,
  type TaskInput,
} from '@vibeboard/contracts'
import {
  Choice,
  Owner,
  PriorityTag,
  StatusTag,
  assigneeNames,
  colorNames,
  priorityNames,
  statusNames,
} from './presentation'
import { api, messageOf } from './workspace'
import { OverlayLayout } from './OverlayLayout'

interface DeleteAction {
  label: string
  question: string
  onConfirm: () => void
}

function EditorActions({
  formId,
  saveLabel,
  onClose,
  busy,
  error,
  disabled,
  deletion,
  confirming,
  setConfirming,
}: {
  formId: string
  saveLabel: string
  onClose: () => void
  busy: boolean
  error: string
  disabled?: boolean
  deletion?: DeleteAction
  confirming: boolean
  setConfirming: (value: boolean) => void
}) {
  const deleteButton = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)
  useEffect(() => {
    if (confirming) keepButton.current?.focus()
    else if (wasConfirming.current) deleteButton.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  return (
    <div className="flex w-full flex-col gap-2">
      {error && (
        <p role="alert" className="text-body-medium text-text-error-primary">
          {error}
        </p>
      )}
      {confirming && deletion ? (
        <>
          <p role="alert" className="text-body-medium text-text-primary">
            {deletion.question}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              ref={keepButton}
              variant="secondary"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Giữ lại
            </Button>
            <Button variant="danger" disabled={busy} onClick={deletion.onConfirm}>
              Xác nhận xóa
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {deletion && (
            <Button
              className="me-auto"
              variant="ghost"
              ref={deleteButton}
              aria-label={deletion.label}
              title={deletion.label}
              iconOnly
              leadingIcon={TrashIcon}
              disabled={busy}
              onClick={() => setConfirming(true)}
            />
          )}
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form={formId} disabled={busy || disabled}>
            {busy ? 'Đang lưu…' : saveLabel}
          </Button>
        </div>
      )}
    </div>
  )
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

  function field<K extends keyof TaskInput>(key: K, value: TaskInput[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy || changedOutside || confirmDelete || (baseline && !latestTask)) return
    const input = createTask.safeParse(values)
    if (!input.success) {
      setError(input.error.issues[0].message)
      return
    }
    setBusy(true)
    setError('')
    try {
      if (baseline)
        await api('/tasks/' + baseline.id, 'PATCH', { ...input.data, expectedVersion: baseline.version })
      else await api('/projects/' + projectId + '/tasks', 'POST', input.data)
      await onSaved(baseline ? 'Đã lưu công việc ' + baseline.id + '.' : 'Đã tạo công việc.')
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  async function remove() {
    if (!task || busy) return
    setBusy(true)
    try {
      await api('/tasks/' + task.id, 'DELETE')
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
  const conflict = unavailable ? (
    <p role="status" className="form-conflict">
      Công việc này đã được xóa.
    </p>
  ) : changedOutside ? (
    <div role="status" className="form-conflict">
      <p>Công việc vừa được cập nhật. Nạp lại để xem phiên bản mới nhất.</p>
      <Button size="small" variant="secondary" onClick={reloadTask}>
        Nạp bản mới nhất
      </Button>
    </div>
  ) : null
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
          <div className="flex w-full flex-col gap-2">
            {error && (
              <p role="alert" className="text-body-medium text-text-error-primary">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant={baseline.status === 'review' ? 'secondary' : 'primary'}
                disabled={busy || unavailable || changedOutside}
                onClick={() => setEditing(true)}
              >
                Chỉnh sửa
              </Button>
              {baseline.status === 'review' && (
                <Button
                  leadingIcon={CheckIcon}
                  disabled={busy || unavailable || changedOutside}
                  onClick={() => void approve()}
                >
                  Duyệt hoàn tất
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-7">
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
          </dl>
          <section>
            <h3 className="detail-label">Mô tả</h3>
            <p className="detail-copy">{baseline.description.trim() || 'Chưa có mô tả.'}</p>
          </section>
          <section className="result-section">
            <h3 className="detail-label">Kết quả thực hiện</h3>
            <p className="detail-copy">{baseline.result.trim() || 'Chưa có kết quả được ghi lại.'}</p>
          </section>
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
          setConfirming={setConfirmDelete}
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
      <form id={formId} onSubmit={save} inert={confirmDelete} className="editor-fields">
        {conflict}
        {!task && (
          <Choice
            label="Dự án"
            value={projectId}
            choices={Object.fromEntries(projects.map((p) => [p.id, p.name]))}
            onChange={setProjectId}
          />
        )}
        <Input
          label="Tiêu đề"
          value={values.title}
          onChange={(v) => field('title', v)}
          autoFocus
          isRequired
          maxLength={160}
          placeholder="Tên công việc"
        />
        <Textarea
          label="Mô tả"
          value={values.description}
          onChange={(v) => field('description', v)}
          rows={4}
          placeholder="Yêu cầu và cách kiểm tra kết quả"
        />
        <Choice
          label="Trạng thái"
          value={values.status}
          choices={statusNames}
          onChange={(v) => field('status', v)}
        />
        <div className="field-pair">
          <Choice
            label="Ưu tiên"
            value={values.priority}
            choices={priorityNames}
            onChange={(v) => field('priority', v)}
          />
          <Choice
            label="Phụ trách"
            value={values.assignee}
            choices={assigneeNames}
            onChange={(v) => field('assignee', v)}
          />
        </div>
        <Textarea
          label="Kết quả thực hiện"
          value={values.result}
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
  return code.replace(/^[^A-Z]+/, '').slice(0, words.length > 1 ? 8 : 3)
}

export function ProjectEditor({
  project,
  onClose,
  onSaved,
}: {
  project?: Project
  onClose: () => void
  onSaved: (id?: string) => Promise<void>
}) {
  const formId = useId()
  const [values, setValues] = useState<ProjectInput>(
    project ?? { id: '', name: '', description: '', repoPath: '', color: 'blue' },
  )
  const [customId, setCustomId] = useState(Boolean(project))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  function field<K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) {
    setValues((p) => ({ ...p, [key]: value }))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy || confirmDelete) return
    const { id, name, description, repoPath, color } = values
    const input = createProject.safeParse({ id, name, description, repoPath, color })
    if (!input.success) {
      setError(input.error.issues[0].message)
      return
    }
    setBusy(true)
    setError('')
    try {
      if (project) await api('/projects/' + id, 'PATCH', { name, description, repoPath, color })
      else await api('/projects', 'POST', input.data)
      await onSaved(id)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  async function remove() {
    if (!project || busy) return
    setBusy(true)
    try {
      await api('/projects/' + project.id, 'DELETE')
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
      icon={ProjectIcon}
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
          setConfirming={setConfirmDelete}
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
      <form id={formId} onSubmit={save} inert={confirmDelete} className="editor-fields">
        <Input
          label="Tên dự án"
          value={values.name}
          onChange={(name) => setValues((p) => ({ ...p, name, id: customId ? p.id : suggestId(name) }))}
          autoFocus
          isRequired
          maxLength={80}
          placeholder="Ví dụ: Website cá nhân"
        />
        <div className="field-pair">
          <Input
            label="Mã dự án"
            inputDir="ltr"
            value={values.id}
            isReadOnly={Boolean(project)}
            onChange={(id) => {
              setCustomId(true)
              field('id', id.toUpperCase())
            }}
            placeholder="WEB"
            maxLength={8}
          />
          <Choice
            label="Màu dự án"
            value={values.color}
            choices={colorNames}
            onChange={(color: ProjectColor) => field('color', color)}
          />
        </div>
        <Textarea
          label="Mô tả"
          value={values.description}
          onChange={(v) => field('description', v)}
          rows={3}
          maxLength={500}
          placeholder="Mục tiêu của dự án"
        />
        <Input
          label="Thư mục repo"
          inputDir="ltr"
          value={values.repoPath}
          onChange={(v) => field('repoPath', v)}
          hint="Đường dẫn để Agent mở đúng thư mục trên máy."
          placeholder="/duong-dan/den/repo"
        />
      </form>
    </OverlayLayout>
  )
}
