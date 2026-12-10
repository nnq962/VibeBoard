import type { FormEventHandler, ReactNode, Ref } from 'react'
import { Button } from '@/components/ui/button'
import { AddIcon } from '@/icons'

export interface CollectionEditorState {
  dirty: boolean
  busy: boolean
}

export function CollectionSection({
  id,
  title,
  count,
  addLabel,
  onAdd,
  adding,
  addRef,
  children,
}: {
  id: string
  title: string
  count: number
  addLabel: string
  onAdd: () => void
  adding: boolean
  addRef?: Ref<HTMLButtonElement>
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id + '-title'} className="grid min-w-0 gap-2.5 border-t pt-4">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 id={id + '-title'} className="text-sm font-semibold">
            {title}
          </h3>
          <span className="rounded-md bg-muted px-1.5 text-xs leading-5 text-muted-foreground tabular-nums">
            {count}
          </span>
        </div>
        <Button
          ref={addRef}
          type="button"
          size="sm"
          variant="outline"
          className="min-h-8"
          disabled={adding}
          onClick={onAdd}
        >
          <AddIcon />
          {addLabel}
        </Button>
      </div>
      {children}
    </section>
  )
}

export function CollectionEditor({
  label,
  onSubmit,
  disabled,
  children,
}: {
  label: string
  onSubmit: FormEventHandler<HTMLFormElement>
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <form aria-label={label} data-collection-editor="" aria-busy={disabled || undefined} onSubmit={onSubmit} noValidate>
      <fieldset disabled={disabled} className="grid min-w-0 gap-3 rounded-lg bg-muted/45 p-3">
        {children}
      </fieldset>
    </form>
  )
}
