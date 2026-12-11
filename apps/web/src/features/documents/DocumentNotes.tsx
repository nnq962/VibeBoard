import { useEffect, useEffectEvent, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { documentLimits, type DocumentDetail, type DocumentNote } from '@vibeboard/contracts'
import { Collapsible } from '@animate-ui/react/primitives/base-ui/collapsible'
import { Textarea } from '@/components/app/form-fields'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { CloseIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { findQuote, quoteOf, type TextQuote } from '@/lib/text-quote'

const highlights = () => (typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : undefined)

/** Marks passages in `root`, painted over the page without touching it, and again whenever the page is redrawn. */
function usePassages(name: string, quotes: TextQuote[], root: RefObject<HTMLElement | null>, text: string) {
  const key = JSON.stringify(quotes)
  useEffect(() => {
    const element = root.current
    const registry = highlights()
    if (!element || !registry) return
    const wanted = JSON.parse(key) as TextQuote[]
    const mark = () => {
      const ranges = wanted.flatMap((quote) => findQuote(quote, element) ?? [])
      registry.set(name, new Highlight(...ranges))
    }
    mark()
    const observer = new MutationObserver(mark)
    observer.observe(element, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      registry.delete(name)
    }
  }, [name, key, root, text])
}

interface Picked extends TextQuote {
  /** Under the end of the selection, from the top left of the page. */
  left: number
  buttonTop: number
}

/**
 * Lets the owner select a passage of the document in `children` and say what to change about it. `root` is the element
 * the text is drawn in.
 */
export function NotableText({
  document: doc,
  root,
  floatingLayer,
  onNoted,
  children,
}: {
  document: DocumentDetail
  root: RefObject<HTMLDivElement | null>
  floatingLayer: HTMLDivElement | null
  onNoted: (next: DocumentDetail) => void
  children: ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [writing, setWriting] = useState<'top' | 'bottom' | null>(null)
  const open = doc.notes.filter((note) => !note.resolved && note.quote)
  usePassages('document-notes', open, root, doc.body)
  usePassages('document-note-draft', writing && picked ? [picked] : [], root, doc.body)

  useEffect(() => {
    if (writing) return
    function track() {
      const selection = window.getSelection()
      const selected = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null
      const text = root.current
      const box = frame.current?.getBoundingClientRect()
      if (!selected || !text?.contains(selected.startContainer) || !box) return setPicked(null)
      // A triple-click on the final paragraph can end beyond the document, after its paragraph break.
      // Clip our copy so both the quote and the button position come only from document content.
      const range = selected.cloneRange()
      if (!text.contains(range.endContainer)) range.setEnd(text, text.childNodes.length)
      const quote = quoteOf(range, text)
      const rects = [...range.getClientRects()]
      const last = rects.at(-1)
      if (!quote || !last) return setPicked(null)
      const viewport = frame.current?.closest('[data-overlay-scroll]')?.getBoundingClientRect()
      const below = last.bottom + 6
      // The small action is 1.75rem high. Keep the whole button above the sheet footer.
      const buttonHeight = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.75
      const buttonY =
        viewport && below + buttonHeight > viewport.bottom
          ? Math.max(viewport.top + 2, rects[0]!.top - 6 - buttonHeight)
          : below
      setPicked({
        buttonTop: buttonY - box.top,
        quote: quote.quote.slice(0, documentLimits.quote),
        before: quote.before,
        left: Math.max(0, Math.min(last.right - box.left - 40, box.width - 96)),
      })
    }
    document.addEventListener('selectionchange', track)
    return () => document.removeEventListener('selectionchange', track)
  }, [writing, root])

  return (
    <div ref={frame} className="relative">
      {children}
      {picked && !writing && (
        <Button
          type="button"
          size="sm"
          className="absolute z-10 shadow-md"
          style={{ top: picked.buttonTop, left: picked.left }}
          // Keeps the selection while it is pressed.
          onPointerDown={(event) => event.preventDefault()}
          onClick={(event) => {
            if (!floatingLayer) return
            const bounds = floatingLayer.getBoundingClientRect()
            setWriting(
              event.currentTarget.getBoundingClientRect().top > bounds.top + bounds.height / 2 ? 'top' : 'bottom',
            )
          }}
        >
          Góp ý
        </Button>
      )}
      {picked &&
        writing &&
        floatingLayer &&
        createPortal(
          <NoteForm
            documentId={doc.id}
            about={picked}
            className={
              'pointer-events-auto absolute inset-x-3 mx-auto max-h-[calc(100%-1rem)] max-w-md overflow-y-auto overscroll-contain rounded-xl border bg-popover p-3 shadow-lg sm:inset-x-5 ' +
              (writing === 'top' ? 'top-2' : 'bottom-2')
            }
            onCancel={() => {
              setWriting(null)
              setPicked(null)
            }}
            onNoted={(next) => {
              setWriting(null)
              setPicked(null)
              onNoted(next)
            }}
          />,
          floatingLayer,
        )}
    </div>
  )
}

function NoteForm({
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

function NoteItem({
  note,
  root,
  onChange,
}: {
  note: DocumentNote
  root: RefObject<HTMLDivElement | null>
  onChange: (action: () => Promise<unknown>) => Promise<void>
}) {
  return (
    <li className="flex min-w-0 items-start gap-2 py-2.5">
      <div className="min-w-0 flex-1">
        {note.quote && (
          <button
            type="button"
            className="mb-1 line-clamp-2 border-l-2 border-amber-500 pl-2 text-left text-xs text-muted-foreground wrap-anywhere hover:text-foreground"
            title="Đến đoạn này"
            onClick={() => {
              const range = root.current && findQuote(note, root.current)
              if (!range) return toast.add({ type: 'info', title: 'Đoạn này đã đổi hoặc không còn trong tài liệu.' })
              range.startContainer.parentElement?.scrollIntoView({
                block: 'center',
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
              })
            }}
          >
            {note.quote}
          </button>
        )}
        <p className="text-sm whitespace-pre-wrap wrap-anywhere">{note.body}</p>
      </div>
      {note.resolved && (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => void onChange(() => api('/document-notes/' + note.id, 'PATCH', { resolved: false }))}
        >
          Mở lại
        </Button>
      )}
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        className="text-muted-foreground"
        aria-label="Xóa góp ý"
        title="Xóa góp ý"
        onClick={() => void onChange(() => api('/document-notes/' + note.id, 'DELETE'))}
      >
        <CloseIcon />
      </Button>
    </li>
  )
}

/** What the owner wants changed: the notes still open, and behind a fold those an Agent has taken care of. */
export function NoteList({
  document: doc,
  root,
  onChanged,
}: {
  document: DocumentDetail
  root: RefObject<HTMLDivElement | null>
  /** Loads the document again. */
  onChanged: () => Promise<void>
}) {
  const [adding, setAdding] = useState(false)
  const open = doc.notes.filter((note) => !note.resolved)
  const done = doc.notes.filter((note) => note.resolved)

  async function change(action: () => Promise<unknown>) {
    try {
      await action()
    } catch (err) {
      toast.add({ type: 'error', title: 'Chưa thực hiện được', description: messageOf(err) })
    }
    await onChanged()
  }
  async function copyRequest() {
    const request = `Sửa tài liệu ${doc.id} "${doc.title}" trên VibeBoard (dự án ${doc.projectId}) theo góp ý của tôi.`
    try {
      await navigator.clipboard.writeText(request)
      toast.add({ type: 'success', title: 'Đã sao chép. Dán vào phiên Agent.' })
    } catch {
      toast.add({ type: 'error', title: 'Trình duyệt chặn sao chép.', description: request })
    }
  }

  if (!doc.notes.length && !adding)
    return (
      <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b pb-3">
        <Button type="button" size="xs" variant="outline" onClick={() => setAdding(true)}>
          Góp ý cả tài liệu
        </Button>
        <span className="text-xs text-muted-foreground">Bôi đen một đoạn để góp ý riêng.</span>
      </div>
    )
  return (
    <section aria-label="Góp ý" className="mb-5 grid gap-3 border-y py-3">
      {(open.length > 0 || !adding) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">{open.length ? `${open.length} góp ý chờ Agent sửa` : 'Góp ý'}</h3>
          <div className="flex flex-wrap gap-1.5">
            {!adding && (
              <Button type="button" size="xs" variant="ghost" onClick={() => setAdding(true)}>
                Góp ý cả tài liệu
              </Button>
            )}
            {open.length > 0 && (
              <Button type="button" size="xs" variant="outline" onClick={() => void copyRequest()}>
                Sao chép câu nhờ Agent
              </Button>
            )}
          </div>
        </div>
      )}
      {adding && (
        <NoteForm
          documentId={doc.id}
          about={{ quote: '', before: '' }}
          onCancel={() => setAdding(false)}
          onNoted={() => {
            setAdding(false)
            void onChanged()
          }}
        />
      )}
      {open.length > 0 && (
        <ul aria-label="Góp ý chờ sửa" className="divide-y">
          {open.map((note) => (
            <NoteItem key={note.id} note={note} root={root} onChange={change} />
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <Collapsible.Root>
          <Collapsible.Trigger
            render={<Button type="button" size="xs" variant="ghost" className="-ml-2 text-muted-foreground" />}
          >
            Đã xử lý ({done.length})
          </Collapsible.Trigger>
          <Collapsible.Panel>
            <ul aria-label="Góp ý đã xử lý" className="divide-y">
              {done.map((note) => (
                <NoteItem key={note.id} note={note} root={root} onChange={change} />
              ))}
            </ul>
          </Collapsible.Panel>
        </Collapsible.Root>
      )}
    </section>
  )
}
