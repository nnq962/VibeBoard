import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from 'react'
import { documentLimits, type DocumentDetail } from '@vibeboard/contracts'
import { Textarea } from '@/components/app/form-fields'
import { Button } from '@/components/ui/button'
import { useDiscardGuard } from '@/components/app/DiscardGuard'
import { api, messageOf } from '@/lib/api'
import type { TextQuote } from '@/lib/text-quote'
import { useIsPresent } from 'motion/react'

export interface NoteDraftHandle {
  active: boolean
  leave: (action: () => void, reason?: string) => void
}

export function NoteForm({
  ref,
  documentId,
  about,
  className = '',
  onNoted,
  onCancel,
  onEditing,
}: {
  ref: Ref<NoteDraftHandle>
  documentId: number
  about: TextQuote
  className?: string
  onNoted: (next: DocumentDetail) => void
  onCancel: () => void
  onEditing: (open: boolean) => void
}) {
  const form = useRef<HTMLFormElement>(null)
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submitted = useRef(false)
  const present = useIsPresent()
  const guard = useDiscardGuard(body !== '', onCancel, form, busy)
  const cancel = useEffectEvent(() => guard.requestClose('escape-key'))
  useImperativeHandle(ref, () => ({
    get active() {
      return present && !submitted.current
    },
    leave: (action, reason) =>
      guard.requestClose(reason, () => {
        onCancel()
        action()
      }),
  }))
  useEffect(() => {
    onEditing(true)
    return () => onEditing(false)
  }, [onEditing])
  useEffect(() => {
    const element = form.current
    element?.querySelector('textarea')?.focus({ preventScroll: true })
    // Escape leaves the note, not the document it is on, which listens further up.
    const leave = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      cancel()
    }
    element?.addEventListener('keydown', leave)
    return () => element?.removeEventListener('keydown', leave)
  }, [])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy || guard.deciding) return
    if (!body.trim()) return setError('Nhập góp ý.')
    setBusy(true)
    try {
      const { quote, before } = about
      const next = await api<DocumentDetail>(`/documents/${documentId}/notes`, 'POST', { quote, before, body })
      submitted.current = true
      onNoted(next)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  return (
    <form ref={form} noValidate className={'grid gap-2.5 ' + className} onSubmit={send}>
      {about.quote && (
        <blockquote className="line-clamp-2 border-l-2 border-amber-500 pl-2 text-xs text-muted-foreground wrap-anywhere">
          {about.quote}
        </blockquote>
      )}
      <Textarea
        label={about.quote ? 'Góp ý' : 'Góp ý cả tài liệu'}
        name="note"
        value={body}
        onChange={(value) => {
          setBody(value)
          setError('')
        }}
        error={error}
        limit={documentLimits.note}
        rows={2}
        disabled={busy || guard.deciding}
        data-initial-focus
        placeholder="Muốn sửa thế nào?"
      />
      <div className="action-row">
        {guard.cancelButton}
        <Button type="submit" size="sm" disabled={busy || guard.deciding}>
          {busy ? 'Đang lưu…' : 'Lưu góp ý'}
        </Button>
      </div>
    </form>
  )
}
