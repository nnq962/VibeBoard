import { useId, useRef, useState, type FormEvent } from 'react'
import {
  createProject,
  defaultProjectColor,
  projectLimits,
  type ImportSummary,
  type Label,
  type Milestone,
  type Project,
  type ProjectColor,
  type ProjectInput,
} from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { useDiscardGuard } from '@/components/app/DiscardGuard'
import { DisclosureSection } from '@/components/app/DisclosureSection'
import { toast } from '@/components/ui/toast'
import { EditorActions } from '@/components/app/EditorActions'
import { Choice, Input, Textarea } from '@/components/app/form-fields'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { ProjectSwatch, colorNames } from '@/components/app/presentation'
import { fieldMessages, useFormFeedback } from '@/hooks/use-form-feedback'
import { api, ApiError, messageOf } from '@/lib/api'
import { suggestProjectId } from '@/lib/text'
import type { CollectionEditorState } from './CollectionSection'
import { LabelManager } from './LabelManager'
import { MilestoneManager } from './MilestoneManager'
import { ProjectTransfer } from './ProjectTransfer'

/**
 * Create a project, or edit and delete `project` along with its milestones. `onSaved` receives the project id, or
 * nothing after a delete; `onChanged` reloads the board after a milestone change, which saves on its own.
 */
export function ProjectForm({
  project,
  projects,
  milestones,
  labels,
  onClose,
  onSaved,
  onChanged,
  onImported,
  hasTasks = false,
}: {
  /** Whether the project has tasks, which rules out importing into it. */
  hasTasks?: boolean
  onImported: (summary: ImportSummary) => Promise<void>
  project?: Project
  projects: Project[]
  milestones: Milestone[]
  labels: Label[]
  onClose: () => void
  onSaved: (id?: string) => Promise<void>
  onChanged: () => Promise<void>
}) {
  const formId = useId()
  const collectionFocus = useRef<HTMLElement>(null)
  const [milestoneState, setMilestoneState] = useState<CollectionEditorState>({ dirty: false, busy: false })
  const [labelState, setLabelState] = useState<CollectionEditorState>({ dirty: false, busy: false })
  const collectionDirty = milestoneState.dirty || labelState.dirty
  const collectionBusy = milestoneState.busy || labelState.busy
  const [values, setValues] = useState<ProjectInput>(
    project ?? { id: '', name: '', description: '', repoPath: '', color: defaultProjectColor },
  )
  const [customId, setCustomId] = useState(Boolean(project))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { id, name, description, repoPath, color } = values
  const draft = { id, name, description, repoPath, color }
  // Project fields and each collection editor save independently.
  const [opened] = useState(() => JSON.stringify(draft))
  const generalDirty = JSON.stringify(draft) !== opened
  const input = createProject.safeParse(draft)
  const messages = fieldMessages(input.error?.issues ?? [])
  if (!project && !messages.id && projects.some((p) => p.id === id.trim().toUpperCase())) {
    messages.id = 'Mã dự án đã được sử dụng. Chọn một mã khác.'
  }
  const feedback = useFormFeedback(draft, messages)

  function field<K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) {
    setValues((p) => ({ ...p, [key]: value }))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy || collectionDirty || collectionBusy || guard.deciding || confirmDelete) return
    setError('')
    if (!feedback.validate() || !input.success) return
    setBusy(true)
    try {
      if (project) await api('/projects/' + id, 'PATCH', { name, description, repoPath, color })
      else await api('/projects', 'POST', input.data)
      await onSaved(input.data.id)
    } catch (err) {
      const issues =
        !project && err instanceof ApiError && err.status === 409
          ? [{ field: 'id', message: 'Mã dự án đã được sử dụng. Chọn một mã khác.' }]
          : err instanceof ApiError
            ? err.issues
            : []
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
  const guard = useDiscardGuard(
    generalDirty || collectionDirty,
    onClose,
    feedback.formRef,
    busy || collectionBusy,
    collectionFocus,
  )
  const close = (reason?: string) => {
    if (!busy && !collectionBusy) guard.requestClose(reason)
  }
  return (
    <OverlayLayout
      drawer={Boolean(project)}
      title={project ? 'Cài đặt dự án' : 'Tạo dự án'}
      description={project?.isDemo ? 'Dự án mẫu' : undefined}
      onClose={close}
      busy={busy || collectionBusy}
      footer={
        <div className="grid w-full gap-2">
          {project && generalDirty && (
            <p role="status" className="text-xs leading-relaxed text-muted-foreground">
              Thông tin chung chưa lưu. Mốc và nhãn đã lưu vẫn được giữ khi hủy.
            </p>
          )}
          <EditorActions
            formId={formId}
            saveLabel={project ? 'Lưu thông tin' : 'Tạo dự án'}
            busy={busy || collectionBusy}
            disabled={collectionDirty || collectionBusy}
            error={error}
            cancelButton={guard.cancelButton}
            deciding={guard.deciding}
            confirming={confirmDelete}
            setConfirming={(next) => {
              setError('')
              setConfirmDelete(next)
            }}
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
        </div>
      }
    >
      {!confirmDelete && error && <ActionError title="Chưa lưu được thay đổi" message={error} />}
      {project && (
        <div className="mb-4">
          <h3 className="text-base font-semibold">Thông tin chung</h3>
          <p className="mt-1 text-xs text-muted-foreground">Bấm Lưu thông tin để lưu thay đổi trong phần này.</p>
        </div>
      )}
      <form
        id={formId}
        ref={feedback.formRef}
        noValidate
        onSubmit={save}
        inert={confirmDelete || guard.deciding || busy}
        aria-busy={busy}
        className="editor-fields"
      >
        <Input
          {...feedback.field('name')}
          label="Tên dự án"
          value={values.name}
          onChange={(name) => setValues((p) => ({ ...p, name, id: customId ? p.id : suggestProjectId(name) }))}
          autoFocus
          required
          limit={projectLimits.name}
          placeholder="Tên dự án"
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
            placeholder="Mã dự án"
            limit={projectLimits.id}
          />
          <Choice
            {...feedback.field('color')}
            label="Màu dự án"
            value={values.color}
            choices={colorNames}
            icon={(color) => <ProjectSwatch color={color} />}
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
          placeholder="Mô tả dự án"
        />
        <Input
          {...feedback.field('repoPath')}
          label="Thư mục repo"
          dir="ltr"
          limit={projectLimits.repoPath}
          value={values.repoPath}
          onChange={(v) => field('repoPath', v)}
          hint="Agent dùng đường dẫn này để tìm đúng dự án."
          placeholder="Đường dẫn thư mục repo"
        />
      </form>
      {project && (
        <div
          className="mt-6 grid gap-6"
          inert={guard.deciding || confirmDelete || busy}
          onFocusCapture={(event) => {
            if (event.target.closest('[data-collection-editor]')) collectionFocus.current = event.target
          }}
        >
          <DisclosureSection
            title="Mốc và nhãn"
            summary={`${milestones.filter((m) => m.projectId === project.id).length} mốc · ${labels.filter((l) => l.projectId === project.id).length} nhãn`}
            forceOpen={collectionDirty || collectionBusy}
          >
            <p className="text-xs leading-relaxed text-muted-foreground">
              Lưu riêng trong từng mục. Các thay đổi đã lưu vẫn được giữ khi đóng cài đặt.
            </p>
            <MilestoneManager
              onEditorState={setMilestoneState}
              project={project}
              milestones={milestones.filter((m) => m.projectId === project.id)}
              onChanged={async () => {
                await onChanged()
                toast.add({ type: 'success', title: 'Đã lưu thay đổi ở Mốc.' })
              }}
            />
            <LabelManager
              onEditorState={setLabelState}
              project={project}
              labels={labels.filter((l) => l.projectId === project.id)}
              onChanged={async () => {
                await onChanged()
                toast.add({ type: 'success', title: 'Đã lưu thay đổi ở Nhãn.' })
              }}
            />
          </DisclosureSection>
          <DisclosureSection title="Nhập và xuất" summary="Sao lưu hoặc chuyển dữ liệu dự án.">
            <ProjectTransfer
              project={project}
              hasTasks={hasTasks}
              editing={generalDirty || collectionDirty || collectionBusy}
              onImported={onImported}
            />
          </DisclosureSection>
        </div>
      )}
    </OverlayLayout>
  )
}
