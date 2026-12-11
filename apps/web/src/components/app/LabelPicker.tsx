import { useId } from 'react'
import { FieldError } from '@/components/ui/field'
import { nameKey, type Label } from '@vibeboard/contracts'
import { ProjectSwatch } from './presentation'

/** Toggle buttons for picking any number of labels, by name (case ignored). */
export function LabelPicker({
  labels,
  value,
  onChange,
  legend = 'Nhãn',
  error,
}: {
  labels: Label[]
  value: string[]
  onChange: (names: string[]) => void
  legend?: string
  error?: string
}) {
  const messageId = useId()
  const picked = new Set(value.map(nameKey))
  return (
    <fieldset
      className="grid min-w-0 gap-1.5"
      tabIndex={error ? -1 : undefined}
      aria-invalid={!!error || undefined}
      aria-describedby={error ? messageId : undefined}
    >
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {labels.map((label) => {
          const on = picked.has(nameKey(label.name))
          return (
            <button
              key={label.id}
              type="button"
              aria-pressed={on}
              onClick={() =>
                onChange(on ? value.filter((name) => nameKey(name) !== nameKey(label.name)) : [...value, label.name])
              }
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
      {error && <FieldError id={messageId}>{error}</FieldError>}
    </fieldset>
  )
}
