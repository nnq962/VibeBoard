import { useState, type FormEvent } from 'react'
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
import { AddIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Six round swatches to pick a label color, as a radio group. */
function ColorPicker({
  value,
  label,
  onChange,
}: {
  value: ProjectColor
  label: string
  onChange: (color: ProjectColor) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 items-center gap-0.5">
      {projectColors.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={colorNames[color]}
          title={colorNames[color]}
          onClick={() => onChange(color)}
          className={cn(
            'grid size-6 place-items-center rounded-full outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
            value === color && 'bg-muted ring-1 ring-foreground/30',
          )}
        >
          <ProjectSwatch color={color} />
        </button>
      ))}
    </div>
  )
}

function LabelRow({
  label,
  onRename,
  onColor,
  onDelete,
}: {
  label: Label
  onRename: (name: string) => Promise<boolean>
  onColor: (color: ProjectColor) => void
  onDelete: () => Promise<void>
}) {
  // The user's edits show at once; saved values take over whenever they change (or a change is refused).
  const [name, setName] = useState(label.name)
  const [color, setColor] = useState(label.color)
  const saved = `${label.name}|${label.color}`
  const [shownSaved, setShownSaved] = useState(saved)
  if (shownSaved !== saved) {
    setShownSaved(saved)
    setName(label.name)
    setColor(label.color)
  }
  async function rename() {
    const next = name.trim()
    if (next !== label.name && !(await onRename(next))) setName(label.name)
  }
  return (
    <li data-label={label.name} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
      <ColorPicker
        value={color}
        label={'Màu nhãn ' + label.name}
        onChange={(next) => {
          setColor(next)
          onColor(next)
        }}
      />
      <Input
        aria-label={'Tên nhãn ' + label.name}
        value={name}
        maxLength={labelLimits.name}
        className="h-8 min-w-0 flex-1 basis-32"
        onChange={(event) => setName(event.target.value)}
        onBlur={() => void rename()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') setName(label.name)
        }}
      />
      <ConfirmDelete
        label={'Xóa nhãn ' + label.name}
        question={`Xóa nhãn ${label.name}? Nhãn sẽ được gỡ khỏi mọi việc đang gắn.`}
        onConfirm={onDelete}
      />
    </li>
  )
}

/** The project's labels: add, rename, recolor and delete. Every change is saved at once. */
export function LabelManager({
  project,
  labels,
  onChanged,
}: {
  project: Project
  labels: Label[]
  onChanged: () => Promise<void>
}) {
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<{ name: string; color: ProjectColor }>({ name: '', color: 'blue' })

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
      await onChanged()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    }
  }
  async function add(event: FormEvent) {
    event.preventDefault()
    const input = createLabel.safeParse(draft)
    if (!input.success) {
      setError(input.error.issues[0]!.message)
      return
    }
    if (await run(() => api('/projects/' + project.id + '/labels', 'POST', input.data)))
      setDraft({ ...draft, name: '' })
  }

  return (
    <section aria-labelledby="labels-title" className="grid gap-3 border-t pt-4">
      <div>
        <h3 id="labels-title" className="detail-label mb-1">
          Nhãn
        </h3>
        <p className="text-sm text-muted-foreground">Gắn cho việc để lọc theo loại, ví dụ ui hoặc bug.</p>
      </div>
      {error && <ActionError title="Chưa lưu được nhãn" message={error} className="" />}
      {labels.length > 0 && (
        <ul className="flex flex-col gap-2">
          {labels.map((label) => (
            <LabelRow
              key={label.id}
              label={label}
              onRename={(name) => run(() => api('/labels/' + label.id, 'PATCH', { name }))}
              onColor={(color) => void run(() => api('/labels/' + label.id, 'PATCH', { color }))}
              onDelete={async () => {
                await api('/labels/' + label.id, 'DELETE')
                await onChanged()
              }}
            />
          ))}
        </ul>
      )}
      <form onSubmit={add} noValidate className="flex flex-wrap items-center gap-2">
        <ColorPicker value={draft.color} label="Màu nhãn mới" onChange={(color) => setDraft({ ...draft, color })} />
        <Input
          aria-label="Tên nhãn mới"
          placeholder="Tên nhãn"
          value={draft.name}
          maxLength={labelLimits.name}
          className="h-8 min-w-0 flex-1 basis-32"
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
        <Button type="submit" variant="outline" size="sm">
          <AddIcon />
          Thêm nhãn
        </Button>
      </form>
    </section>
  )
}
