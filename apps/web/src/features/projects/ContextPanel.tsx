import { useId, useRef, useState, type FormEvent } from 'react'
import { projectLimits, type ContextNote, type Project } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { useDiscardGuard } from '@/components/app/DiscardGuard'
import { EditorActions } from '@/components/app/EditorActions'
import { Textarea } from '@/components/app/form-fields'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { CopyRichText, RichText } from '@/components/app/RichText'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { api, messageOf } from '@/lib/api'
import { timeAgo } from '@/lib/time'

const template = `## Mục tiêu

## Yêu cầu

## Đã chốt
`

/** One thing an Agent suggests, to keep or drop. */
function Suggestion({ note, onSettled }: { note: ContextNote; onSettled: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  async function settle(action: () => Promise<unknown>, message: string) {
    setBusy(true)
    try {
      await action()
      toast.add({ type: 'success', title: message })
    } catch (err) {
      toast.add({ type: 'error', title: 'Chưa xử lý được đề xuất', description: messageOf(err) })
      setBusy(false)
    }
    await onSettled()
  }
  return (
    <li className="grid gap-2.5 rounded-xl border bg-card p-3.5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <ActorName actor={note.actor} />
        <time dateTime={note.createdAt}>{timeAgo(note.createdAt)}</time>
      </div>
      <RichText text={note.body} />
      <div className="action-row">
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => void settle(() => api('/context-notes/' + note.id, 'DELETE'), 'Đã bỏ đề xuất.')}
        >
          Bỏ
        </Button>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void settle(() => api(`/context-notes/${note.id}/take`, 'POST'), 'Đã lưu vào bối cảnh.')}
        >
          Lưu vào bối cảnh
        </Button>
      </div>
    </li>
  )
}

/** What every Agent should know about a project: the owner's text, and what Agents suggest adding to it. */
export function ContextPanel({
  project,
  notes,
  onChanged,
  onClose,
}: {
  project: Project
  notes: ContextNote[]
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const formId = useId()
  const form = useRef<HTMLFormElement>(null)
  const rendered = useRef<HTMLDivElement>(null)
  // The text as it was when editing began, and as it is now.
  const [editing, setEditing] = useState<{ from: string; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const context = project.context ?? ''
  const dirty = editing !== null && editing.text !== editing.from
  const tooLong = editing !== null && editing.text.length > projectLimits.context
  const guard = useDiscardGuard(dirty, () => setEditing(null), form, busy)

  function edit() {
    setError('')
    const text = context || template
    setEditing({ from: text, text })
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!editing || busy || tooLong || guard.deciding) return
    setBusy(true)
    setError('')
    try {
      await api('/projects/' + project.id, 'PATCH', { context: editing.text.trim() })
      await onChanged()
      setEditing(null)
      toast.add({ type: 'success', title: 'Đã lưu bối cảnh dự án.' })
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }
  async function askAgent() {
    const request =
      `Viết giúp tôi bản nháp bối cảnh cho dự án ${project.id} (${project.name}) trên VibeBoard. Đọc các task và thư mục của dự án, ` +
      'rồi dùng tool suggest_context gửi một bản nháp Markdown ngắn gọn với ba mục "## Mục tiêu", "## Yêu cầu", "## Đã chốt". ' +
      'Chỉ ghi điều mọi phiên cần biết mà repo chưa ghi; không chắc thì bỏ qua.'
    try {
      await navigator.clipboard.writeText(request)
      toast.add({ type: 'success', title: 'Đã sao chép yêu cầu. Dán vào phiên Agent.' })
    } catch {
      toast.add({ type: 'error', title: 'Trình duyệt chặn sao chép.', description: request })
    }
  }

  return (
    <OverlayLayout
      drawer
      title="Bối cảnh dự án"
      description={`${project.name} · Agent đọc phần này mỗi khi nhận việc.`}
      busy={busy}
      onClose={(reason) => {
        if (busy) return
        if (dirty) guard.requestClose(reason)
        else onClose()
      }}
      footer={
        editing ? (
          <EditorActions
            formId={formId}
            saveLabel="Lưu bối cảnh"
            cancelButton={guard.cancelButton}
            deciding={guard.deciding}
            busy={busy}
            disabled={tooLong}
            error=""
            confirming={false}
            setConfirming={() => undefined}
          />
        ) : (
          <div className="action-row">
            <Button onClick={edit}>{context ? 'Chỉnh sửa' : 'Viết bối cảnh'}</Button>
          </div>
        )
      }
    >
      <div className="grid gap-5">
        {error && <ActionError title="Chưa lưu được bối cảnh" message={error} className="" />}
        {editing ? (
          <form id={formId} ref={form} noValidate onSubmit={save} inert={guard.deciding || busy} aria-busy={busy}>
            <Textarea
              label="Nội dung"
              name="context"
              hint="Viết ngắn: mục tiêu, yêu cầu, điều đã chốt. Chuyện về code nên để trong repo. Hỗ trợ Markdown."
              value={editing.text}
              onChange={(text) => setEditing({ ...editing, text })}
              error={tooLong ? 'Bối cảnh tối đa 6.000 ký tự.' : undefined}
              limit={projectLimits.context}
              tall
              autoFocus
            />
          </form>
        ) : (
          <>
            {notes.length > 0 && (
              <section aria-label="Đề xuất từ Agent">
                <h3 className="detail-label">Agent đề xuất thêm ({notes.length})</h3>
                <ul className="grid gap-2.5">
                  {notes.map((note) => (
                    <Suggestion key={note.id} note={note} onSettled={onChanged} />
                  ))}
                </ul>
              </section>
            )}
            {context ? (
              <section className={notes.length ? 'border-t pt-4' : undefined} aria-label="Nội dung bối cảnh">
                <div className="mb-2 flex justify-end">
                  <CopyRichText source={context} rendered={rendered} label="Sao chép bối cảnh" />
                </div>
                <RichText ref={rendered} text={context} />
              </section>
            ) : (
              <section className="grid justify-items-start gap-3 text-sm text-muted-foreground">
                <p>
                  Chưa có bối cảnh. Ghi ở đây những gì bạn hay phải dặn lại: dự án làm gì, cần gì, đã chốt những gì.
                  Claude, Codex và Agent khác đều đọc chung.
                </p>
                <Button variant="outline" size="sm" onClick={() => void askAgent()}>
                  Nhờ Agent viết nháp
                </Button>
              </section>
            )}
          </>
        )}
      </div>
    </OverlayLayout>
  )
}
