import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { documentLimits, type DocumentDetail } from '@vibeboard/contracts'
import { Textarea } from '@/components/app/form-fields'
import { Button } from '@/components/ui/button'
import { api, messageOf } from '@/lib/api'
import type { TextQuote } from '@/lib/text-quote'

export function NoteForm({
  documentId,
  about,
  className = '',
  onNoted,
  onCancel,
}: {
  documentId: number
  about: TextQuote
  className?: string
  onNoted: (next: DocumentDetail) => void
  onCancel: () => void
}) {
  const form = useRef<HTMLFormElement>(null)
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const cancel = useEffectEvent(onCancel)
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
    if (busy) return
    if (!body.trim()) return setError('Nhập góp ý.')
    setBusy(true)
    try {
      const { quote, before } = about
      onNoted(await api<DocumentDetail>(`/documents/${documentId}/notes`, 'POST', { quote, before, body }))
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
        disabled={busy}
        placeholder="Muốn sửa thế nào?"
      />
      <div className="action-row">
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu góp ý'}
        </Button>
      </div>
    </form>
  )
}
