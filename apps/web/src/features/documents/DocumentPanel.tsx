import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { DocumentDetail, DocumentInfo } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { ConfirmDelete } from '@/components/app/ConfirmDelete'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { CopyRichText, RichText } from '@/components/app/RichText'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { toast } from '@/components/ui/toast'
import { DownloadIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { timeAgo } from '@/lib/time'
import { DocumentChanges } from './DocumentChanges'
import { NotableText, NoteList } from './DocumentNotes'
import { useNoteDrafts } from './use-note-drafts'

function download({ title, body }: DocumentDetail) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([body], { type: 'text/markdown' }))
  // Characters a file name may not have on one system or another.
  link.download = title.replace(/[\\/:*?"<>|]+/g, '-') + '.md'
  link.click()
  URL.revokeObjectURL(link.href)
}

/** A document to read, copy with its formatting or download. */
export function DocumentPanel({
  opened,
  latest,
  onOpenTask,
  onChanged,
  onClose,
}: {
  opened: DocumentInfo
  /** As the board has it now; missing once it was deleted. */
  latest?: DocumentInfo
  onOpenTask: (id: string, trigger: HTMLElement | null) => void
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const [floatingLayer, setFloatingLayer] = useState<HTMLDivElement | null>(null)
  const rendered = useRef<HTMLDivElement>(null)
  const [detail, setDetail] = useState<DocumentDetail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const changed = useEffectEvent(onChanged)
  const drafts = useNoteDrafts()
  const { active: hasDraft, editing } = drafts
  const info = editing && detail ? detail : (latest ?? opened)

  // Which version shows, by id; null for the document as it is. Texts of versions are kept once loaded.
  const [shown, setShown] = useState<number | null>(null)
  const [changes, setChanges] = useState(false)
  const [texts, setTexts] = useState<Record<number, string>>({})
  const [history, setHistory] = useState(false)

  // Loaded again when it changes while open, its notes included.
  useEffect(() => {
    let cancelled = false
    api<DocumentDetail>('/documents/' + opened.id).then(
      async (next) => {
        if (cancelled || hasDraft()) return
        setDetail(next)
        setError('')
        if (!next.unread) return
        await api(`/documents/${opened.id}/read`, 'POST').catch(() => undefined)
        if (!cancelled) await changed()
      },
      (err: unknown) => {
        if (!cancelled) setError(messageOf(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [opened.id, latest?.updatedAt, latest?.openNotes, editing, hasDraft])

  const versions = detail?.versions ?? []
  const at = shown === null ? -1 : versions.findIndex((version) => version.id === shown)
  const version = versions[at]
  // The one before what shows, for what changed since.
  const older = versions[at + 1]
  const body = version ? texts[version.id] : detail?.body
  const olderBody = older && texts[older.id]
  const comparing = changes && older !== undefined
  const missing = [version?.id, comparing ? older.id : undefined].find(
    (id): id is number => id !== undefined && texts[id] === undefined,
  )
  useEffect(() => {
    if (missing === undefined) return
    let cancelled = false
    api<{ body: string }>(`/documents/${opened.id}/versions/${missing}`).then(
      (next) => {
        if (!cancelled) setTexts((current) => ({ ...current, [missing]: next.body }))
      },
      (err: unknown) => {
        if (cancelled) return
        setShown(null)
        setChanges(false)
        toast.add({ type: 'error', title: 'Chưa xem được bản này', description: messageOf(err) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [missing, opened.id])

  function choose(id: number | null) {
    setHistory(false)
    drafts.request(() => setShown(id))
  }
  async function reload() {
    try {
      const next = await api<DocumentDetail>('/documents/' + opened.id)
      if (!hasDraft()) setDetail(next)
    } catch (err) {
      setError(messageOf(err))
    }
    await onChanged()
  }
  async function restore(id: number) {
    setBusy(true)
    try {
      setDetail(await api<DocumentDetail>(`/documents/${opened.id}/restore`, 'POST', { version: id }))
      setShown(null)
      setChanges(false)
      toast.add({ type: 'success', title: 'Đã khôi phục. Bản vừa rồi vẫn nằm trong Lịch sử.' })
      await onChanged()
    } catch (err) {
      toast.add({ type: 'error', title: 'Chưa khôi phục được', description: messageOf(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <OverlayLayout
      drawer
      floatingLayerRef={setFloatingLayer}
      title={info.title}
      onClose={(reason) => drafts.request(onClose, reason)}
      busy={busy}
      footer={
        <div className="action-row">
          <div className="mr-auto">
            <ConfirmDelete
              label="Xóa tài liệu"
              question={`Xóa vĩnh viễn tài liệu "${info.title}"? Không khôi phục lại được.`}
              onConfirm={async () => {
                await api('/documents/' + opened.id, 'DELETE')
                onClose()
                toast.add({ type: 'success', title: 'Đã xóa tài liệu.' })
                await onChanged()
              }}
            />
          </div>
          {detail && (
            <>
              <Button variant="outline" onClick={() => download({ ...detail, body: body ?? detail.body })}>
                <DownloadIcon />
                Tải về
              </Button>
              <CopyRichText
                source={body ?? detail.body}
                rendered={rendered}
                label="Sao chép tài liệu"
                variant="default"
                size="default"
              />
            </>
          )}
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-muted-foreground">
        <ActorName actor={info.actor} />
        <span>
          sửa <time dateTime={info.updatedAt}>{timeAgo(info.updatedAt)}</time>
        </span>
        {info.taskId && (
          <button
            type="button"
            aria-haspopup="dialog"
            className="rounded font-mono underline underline-offset-2 hover:text-foreground"
            onClick={(event) => {
              const trigger = event.currentTarget
              drafts.request(() => onOpenTask(info.taskId!, trigger))
            }}
          >
            {info.taskId}
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {versions.length > 0 && (
            <Popover open={history} onOpenChange={setHistory}>
              <PopoverTrigger render={<Button size="xs" variant="ghost" disabled={busy} />}>
                Lịch sử
                <span className="text-xs text-muted-foreground tabular-nums">{versions.length + 1}</span>
              </PopoverTrigger>
              <PopoverContent
                side="bottom"
                align="end"
                sideOffset={8}
                inert={!history}
                aria-hidden={!history || undefined}
                className="max-h-80 w-72 gap-0 overflow-y-auto overscroll-contain rounded-xl p-1.5 shadow-lg"
              >
                <PopoverTitle className="px-2 pt-1 pb-2">Lịch sử phiên bản</PopoverTitle>
                <ul className="grid gap-0.5">
                  {[{ id: null, actor: info.actor, createdAt: info.updatedAt }, ...versions].map((item, index) => (
                    <li key={item.id}>
                      <Button
                        variant="ghost"
                        className="h-auto w-full justify-between gap-3 px-2 py-2 font-normal aria-current:bg-muted"
                        aria-current={shown === item.id ? 'true' : undefined}
                        onClick={() => choose(item.id)}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="font-medium">Bản {versions.length + 1 - index}</span>
                          <ActorName actor={item.actor} />
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item.id === null && 'Hiện tại · '}
                          <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString('vi')}>
                            {timeAgo(item.createdAt)}
                          </time>
                        </span>
                      </Button>
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          )}
          {older && (
            <Button
              size="xs"
              variant="outline"
              aria-pressed={changes}
              onClick={() => drafts.request(() => setChanges(!changes))}
            >
              {changes ? 'Ẩn thay đổi' : 'Xem thay đổi'}
            </Button>
          )}
        </div>
      </div>
      {error && <ActionError title="Chưa mở được tài liệu" message={error} className="" />}
      {!detail && !error && <p className="text-sm text-muted-foreground">Đang mở tài liệu…</p>}
      {detail && (
        <>
          {version && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-600/40 bg-amber-50 px-3.5 py-2.5 text-sm dark:border-amber-400/40 dark:bg-amber-950/40"
            >
              <span>
                Đang xem bản cũ của {version.actor === 'me' ? 'bạn' : version.actor}, {timeAgo(version.createdAt)}.
              </span>
              <span className="flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" onClick={() => choose(null)}>
                  Về bản hiện tại
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void restore(version.id)}>
                  Khôi phục bản này
                </Button>
              </span>
            </div>
          )}
          {!version && !comparing && <NoteList document={detail} root={rendered} onChanged={reload} drafts={drafts} />}
          {comparing ? (
            body === undefined || olderBody === undefined ? (
              <p className="text-sm text-muted-foreground">Đang so sánh…</p>
            ) : (
              <DocumentChanges before={olderBody} after={body} />
            )
          ) : body === undefined ? (
            <p className="text-sm text-muted-foreground">Đang mở bản này…</p>
          ) : version ? (
            <RichText ref={rendered} text={body} document className="pb-4" />
          ) : (
            <NotableText
              drafts={drafts}
              floatingLayer={floatingLayer}
              document={detail}
              root={rendered}
              onNoted={(next) => {
                setDetail(next)
                void onChanged()
              }}
            >
              <RichText ref={rendered} text={body} document className="pb-4" />
            </NotableText>
          )}
        </>
      )}
    </OverlayLayout>
  )
}
