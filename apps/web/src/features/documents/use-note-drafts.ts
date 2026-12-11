import { useCallback, useRef, useState } from 'react'
import type { NoteDraftHandle } from './DocumentNoteForm'

/** Every route away from a note goes through its own discard guard before changing the document. */
export function useNoteDrafts() {
  const general = useRef<NoteDraftHandle>(null)
  const passage = useRef<NoteDraftHandle>(null)
  const [editing, setEditing] = useState(0)
  const active = useCallback(() => !!(general.current?.active || passage.current?.active), [])
  const onEditing = useCallback((open: boolean) => setEditing((count) => count + (open ? 1 : -1)), [])

  function request(action: () => void, reason?: string) {
    const forms = [passage.current, general.current].filter((form) => form?.active)
    const next = (index: number) => {
      const form = forms[index]
      if (form) form.leave(() => next(index + 1), reason)
      else action()
    }
    next(0)
  }

  return {
    general,
    passage,
    editing,
    onEditing,
    request,
    active,
  }
}

export type NoteDrafts = ReturnType<typeof useNoteDrafts>
