import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { DocumentDetail, DocumentInfo } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ActorName } from '@/components/app/ActorName'
import { ConfirmDelete } from '@/components/app/ConfirmDelete'
import { OverlayLayout } from '@/components/app/OverlayLayout'
import { CopyRichText, RichText } from '@/components/app/RichText'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { DownloadIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { timeAgo } from '@/lib/time'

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
  const rendered = useRef<HTMLDivElement>(null)
  const [detail, setDetail] = useState<DocumentDetail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const changed = useEffectEvent(onChanged)
  const info = latest ?? opened

  // Loaded again when it changes while open.
  useEffect(() => {
    let cancelled = false
    api<DocumentDetail>('/documents/' + opened.id).then(
      async (next) => {
        if (cancelled) return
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
  }, [opened.id, info.updatedAt])

  async function restore() {
    setBusy(true)
    try {
      setDetail(await api<DocumentDetail>(`/documents/${opened.id}/restore`, 'POST'))
      toast.add({ type: 'success', title: 'Đã đổi về bản trước. Bấm lần nữa để quay lại.' })
      await onChanged()
    } catch (err) {
      toast.add({ type: 'error', title: 'Chưa đổi được', description: messageOf(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <OverlayLayout
      drawer
      title={info.title}
      onClose={onClose}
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
              {detail.hasPrevious && (
                <Button variant="ghost" disabled={busy} onClick={() => void restore()}>
                  Bản trước
                </Button>
              )}
              <Button variant="outline" onClick={() => download(detail)}>
                <DownloadIcon />
                Tải về
              </Button>
              <CopyRichText
                source={detail.body}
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
            onClick={(event) => onOpenTask(info.taskId!, event.currentTarget)}
          >
            {info.taskId}
          </button>
        )}
      </div>
      {error && <ActionError title="Chưa mở được tài liệu" message={error} className="" />}
      {!detail && !error && <p className="text-sm text-muted-foreground">Đang mở tài liệu…</p>}
      {detail && <RichText ref={rendered} text={detail.body} document className="pb-4" />}
    </OverlayLayout>
  )
}
