import { useLayoutEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  createLabel,
  labelLimits,
  projectColors,
  type Label,
  type Project,
  type ProjectColor,
} from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ConfirmDelete } from '@/components/app/ConfirmDelete'
import { ProjectSwatch, colorNames } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, messageOf } from '@/lib/api'
import { CollectionEditor, CollectionSection, type CollectionEditorState } from './CollectionSection'

type LabelDraft = { name: string; color: ProjectColor }

function LabelEditor({
  label,
  projectId,
  onEditorState,
  onChanged,
  onClose,
}: {
  label?: Label
  projectId: string
  onEditorState: (state: CollectionEditorState) => void
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const [initial] = useState<LabelDraft>(() =>
    label ? { name: label.name, color: label.color } : { name: '', color: 'blue' },
  )
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const id = useId()
  const dirty = draft.name !== initial.name || draft.color !== initial.color
  useLayoutEffect(() => onEditorState({ dirty, busy }), [dirty, busy, onEditorState])
  // A poll can remove this label (and its editor) while a draft is open.
  useLayoutEffect(() => () => onEditorState({ dirty: false, busy: false }), [onEditorState])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    const input = createLabel.safeParse(draft)
    if (!input.success) {
      setError(input.error.issues[0]!.message)
      return
    }
    const { name, color } = input.data
    saving.current = true
    setBusy(true)
    setError('')
    try {
      if (label) {
        // A concurrent edit to a field we didn't touch should survive this save.
        const changes = { ...(name !== initial.name && { name }), ...(color !== initial.color && { color }) }
        if (Object.keys(changes).length) await api('/labels/' + label.id, 'PATCH', changes)
      } else await api('/projects/' + projectId + '/labels', 'POST', { name, color })
      await onChanged()
      onClose()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  return (
    <CollectionEditor label={label ? 'Sửa nhãn ' + label.name : 'Tạo nhãn'} onSubmit={save} disabled={busy}>
      <div className="grid min-w-0 gap-1.5">
        <label htmlFor={id} className="text-xs font-medium">
          Tên nhãn
        </label>
        <Input
          id={id}
          autoFocus
          aria-label={'Tên nhãn ' + (label?.name ?? 'mới')}
          maxLength={labelLimits.name}
          value={draft.name}
          className="h-9 bg-background"
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-1 text-xs font-medium">
          Màu <span className="ml-1 font-normal text-muted-foreground">{colorNames[draft.color]}</span>
        </legend>
        <div role="radiogroup" aria-label={'Màu nhãn ' + (label?.name ?? 'mới')} className="flex flex-wrap gap-1">
          {projectColors.map((color) => (
            <label key={color} title={colorNames[color]} className="relative cursor-pointer">
              <input
                type="radio"
                className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                name={id + '-color'}
                aria-label={colorNames[color]}
                value={color}
                checked={draft.color === color}
                onChange={() => setDraft({ ...draft, color })}
              />
              <span className="grid size-9 place-items-center rounded-lg border border-transparent hover:bg-muted peer-checked:border-foreground/50 peer-checked:bg-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring [&>span]:size-4">
                <ProjectSwatch color={color} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <ActionError title="Chưa lưu được nhãn" message={error} className="" />}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {label && (
          <div className="mr-auto">
            <ConfirmDelete
              label={'Xóa nhãn ' + label.name}
              question={`Xóa nhãn ${label.name}? Nhãn sẽ được gỡ khỏi mọi việc đang gắn.`}
              onConfirm={async () => {
                setBusy(true)
                try {
                  await api('/labels/' + label.id, 'DELETE')
                  await onChanged()
                  onClose()
                } finally {
                  setBusy(false)
                }
              }}
            />
          </div>
        )}
        <Button type="button" size="sm" variant="ghost" className="min-h-8" onClick={() => onClose()}>
          Hủy
        </Button>
        <Button type="submit" size="sm" className="min-h-8">
          Lưu nhãn
        </Button>
      </div>
    </CollectionEditor>
  )
}

export function LabelManager({
  project,
  labels,
  onChanged,
  onEditorState,
}: {
  project: Project
  labels: Label[]
  onChanged: () => Promise<void>
  onEditorState: (state: CollectionEditorState) => void
}) {
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const add = useRef<HTMLButtonElement>(null)
  const triggers = useRef(new Map<number, HTMLButtonElement>())
  const previousEditing = useRef(editing)
  if (typeof editing === 'number' && !labels.some((label) => label.id === editing)) setEditing(null)
  useLayoutEffect(() => {
    const previous = previousEditing.current
    previousEditing.current = editing
    if (previous !== null && editing === null)
      ((typeof previous === 'number' && triggers.current.get(previous)) || add.current)?.focus()
  }, [editing])
  function close() {
    setEditing(null)
  }

  const editor = (label?: Label) => (
    <LabelEditor
      key={label?.id ?? 'new'}
      label={label}
      projectId={project.id}
      onClose={close}
      onChanged={onChanged}
      onEditorState={onEditorState}
    />
  )
  return (
    <CollectionSection
      id="labels"
      title="Nhãn"
      count={labels.length}
      addLabel="Thêm nhãn"
      adding={editing !== null}
      onAdd={() => setEditing('new')}
      addRef={add}
    >
      {editing === 'new' && editor()}
      {labels.length > 0 && (
        <ul className="project-collection-list" aria-label="Danh sách nhãn">
          {labels.map((label) => (
            <li key={label.id} data-label={label.name}>
              {editing === label.id ? (
                editor(label)
              ) : (
                <div className="project-collection-row">
                  <span
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-sm font-medium"
                    title={colorNames[label.color]}
                  >
                    <ProjectSwatch color={label.color} />
                    <span className="wrap-anywhere">{label.name}</span>
                    <span className="sr-only">{colorNames[label.color]}</span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="min-h-8 text-muted-foreground"
                    disabled={editing !== null}
                    ref={(node) => {
                      if (node) triggers.current.set(label.id, node)
                      else triggers.current.delete(label.id)
                    }}
                    aria-label={'Sửa nhãn ' + label.name}
                    onClick={() => setEditing(label.id)}
                  >
                    Sửa
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </CollectionSection>
  )
}
