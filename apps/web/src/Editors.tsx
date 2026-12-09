import { useState, type FormEvent } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { HStack, VStack } from '@astryxdesign/core/Layout'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Check, FolderPlus, Save, Trash2 } from 'lucide-react'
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
import { Choice, assigneeNames, colorNames, priorityNames, statusNames } from './presentation'
import { api, messageOf } from './workspace'

function DeleteConfirmation({
  name,
  project,
  busy,
  onDelete,
  onCancel,
}: {
  name: string
  project?: boolean
  busy: boolean
  onDelete: () => void
  onCancel: () => void
}) {
  return (
    <VStack gap={3} className="delete-confirm" role="alert">
      <Text weight="semibold">
        {project ? 'Xóa dự án và toàn bộ công việc bên trong?' : 'Xóa công việc này?'}
      </Text>
      <Text color="secondary">Thao tác này sẽ xóa vĩnh viễn “{name}”.</Text>
      <HStack gap={2}>
        <Button label="Giữ lại" onClick={onCancel} isDisabled={busy} />
        <Button label="Xác nhận xóa" variant="destructive" onClick={onDelete} isLoading={busy} />
      </HStack>
    </VStack>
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
  onSaved: () => Promise<void>
  onClose: () => void
}) {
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
    if (busy) return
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
      await onSaved()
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
    <Drawer
      label={task ? 'Chi tiết công việc' : 'Thêm công việc'}
      isOpen
      onOpenChange={close}
      purpose="form"
      width={480}
      padding={0}
      experimental={{ isFullWidthOnMobile: true }}
    >
      <DrawerHeader
        title={task ? task.id : 'Thêm công việc'}
        subtitle={task ? projects.find((p) => p.id === projectId)?.name : undefined}
        onOpenChange={close}
        hasDivider
      />
      <form onSubmit={save} className="editor-form">
        <VStack gap={4}>
          {!task && (
            <Choice
              label="Dự án"
              value={projectId}
              choices={Object.fromEntries(projects.map((p) => [p.id, p.name]))}
              onChange={setProjectId}
            />
          )}
          <TextInput
            label="Tiêu đề"
            value={values.title}
            onChange={(value) => field('title', value)}
            placeholder="Bạn muốn hoàn thành việc gì?"
            hasAutoFocus={!task}
            isRequired
            width="100%"
          />
          <TextArea
            label="Mô tả"
            value={values.description}
            onChange={(value) => field('description', value)}
            placeholder="Yêu cầu, ngữ cảnh hoặc các bước cần kiểm tra…"
            rows={5}
            width="100%"
          />
          <Choice
            label="Trạng thái"
            value={values.status}
            choices={statusNames}
            onChange={(value) => field('status', value)}
          />
          <HStack gap={3} className="form-pair">
            <Choice
              label="Ưu tiên"
              value={values.priority}
              choices={priorityNames}
              onChange={(value) => field('priority', value)}
            />
            <Choice
              label="Phụ trách"
              value={values.assignee}
              choices={assigneeNames}
              onChange={(value) => field('assignee', value)}
            />
          </HStack>
          <TextArea
            label="Kết quả thực hiện"
            value={values.result}
            onChange={(value) => field('result', value)}
            placeholder="Ghi chú hoặc đường dẫn để duyệt, nếu có"
            rows={3}
            width="100%"
          />
          {changedOutside && latestTask && (
            <VStack gap={2} className="conflict" role="status">
              <Text>
                Công việc vừa được cập nhật ở nơi khác. Nạp bản mới sẽ thay thế nội dung đang nhập.
              </Text>
              <Button
                label="Nạp bản mới nhất"
                onClick={() => {
                  setBaseline(latestTask)
                  setValues(taskValues(latestTask.status, latestTask))
                  setError('')
                }}
              />
            </VStack>
          )}
          {error && (
            <Text role="alert" className="form-error">
              {error}
            </Text>
          )}
          {confirmDelete ? (
            <DeleteConfirmation
              name={task!.title}
              busy={busy}
              onDelete={remove}
              onCancel={() => setConfirmDelete(false)}
            />
          ) : (
            <HStack hAlign="between" vAlign="center" className="editor-actions" gap={2}>
              {task && (
                <Button
                  label="Xóa công việc"
                  variant="ghost"
                  isIconOnly
                  icon={<Trash2 size={17} />}
                  onClick={() => setConfirmDelete(true)}
                />
              )}
              <HStack gap={2} className="push-end">
                <Button label="Hủy" onClick={close} />
                <Button
                  label={task ? 'Lưu thay đổi' : 'Tạo công việc'}
                  variant="primary"
                  type="submit"
                  isLoading={busy}
                  isDisabled={changedOutside}
                  icon={<Check size={16} />}
                />
              </HStack>
            </HStack>
          )}
        </VStack>
      </form>
    </Drawer>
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
  const [values, setValues] = useState<ProjectInput>(
    project ?? { id: '', name: '', description: '', repoPath: '', color: 'violet' },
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
    if (busy) return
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
    <Dialog
      isOpen
      onOpenChange={close}
      purpose="form"
      width={480}
      padding={0}
      aria-label={project ? 'Cài đặt dự án' : 'Tạo dự án'}
    >
      <DialogHeader title={project ? 'Cài đặt dự án' : 'Tạo dự án'} onOpenChange={close} hasDivider />
      <form onSubmit={save} className="editor-form">
        <VStack gap={4}>
          <TextInput
            label="Tên dự án"
            value={values.name}
            onChange={(name) =>
              setValues((p) => ({ ...p, name, id: customId ? p.id : suggestId(name) }))
            }
            placeholder="Ví dụ: Website cá nhân"
            hasAutoFocus
            isRequired
          />
          <HStack gap={3} className="form-pair">
            <TextInput
              label="Mã dự án"
              value={values.id}
              isReadOnly={Boolean(project)}
              onChange={(id) => {
                setCustomId(true)
                field('id', id.toUpperCase())
              }}
              placeholder="WEB"
              width="100%"
            />
            <Choice
              label="Màu dự án"
              value={values.color}
              choices={colorNames}
              onChange={(color: ProjectColor) => field('color', color)}
            />
          </HStack>
          <TextArea
            label="Mô tả"
            value={values.description}
            onChange={(s) => field('description', s)}
            rows={2}
            placeholder="Dự án này nhằm mục đích gì?"
          />
          <TextInput
            label="Thư mục repo"
            value={values.repoPath}
            onChange={(s) => field('repoPath', s)}
            placeholder="/duong-dan/den/repo"
            description="Tùy chọn. Agent đọc đường dẫn này để xác định nơi làm việc."
          />
          {error && (
            <Text role="alert" className="form-error">
              {error}
            </Text>
          )}
          {confirmDelete ? (
            <DeleteConfirmation
              project
              name={values.name}
              busy={busy}
              onDelete={remove}
              onCancel={() => setConfirmDelete(false)}
            />
          ) : (
            <HStack hAlign="between" gap={2} className="editor-actions">
              {project && (
                <Button
                  label="Xóa dự án"
                  variant="ghost"
                  isIconOnly
                  icon={<Trash2 size={16} />}
                  onClick={() => setConfirmDelete(true)}
                />
              )}
              <HStack gap={2} className="push-end">
                <Button label="Hủy" onClick={close} />
                <Button
                  label={project ? 'Lưu thay đổi' : 'Tạo dự án'}
                  variant="primary"
                  type="submit"
                  isLoading={busy}
                  icon={project ? <Save size={16} /> : <FolderPlus size={16} />}
                />
              </HStack>
            </HStack>
          )}
        </VStack>
      </form>
    </Dialog>
  )
}
