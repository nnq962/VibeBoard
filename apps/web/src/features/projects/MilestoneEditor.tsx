import { useLayoutEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { createMilestone, milestoneLimits, type Milestone } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, messageOf } from '@/lib/api'
import { CollectionEditor, type CollectionEditorState } from './CollectionSection'

export function MilestoneEditor({
  milestone,
  projectId,
  onChanged,
  onFinish,
  onEditorState,
  pending = false,
  children,
}: {
  milestone?: Milestone
  projectId: string
  onChanged: () => Promise<void>
  onFinish: () => void
  onEditorState: (state: CollectionEditorState) => void
  pending?: boolean
  children?: ReactNode
}) {
  const fieldId = useId()
  const [opened] = useState(() => ({
    name: milestone?.name ?? '',
    dueDate: milestone?.dueDate ?? '',
    closed: milestone?.closed ?? false,
  }))
  const [draft, setDraft] = useState(opened)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = draft.name !== opened.name || draft.dueDate !== opened.dueDate || draft.closed !== opened.closed
  useLayoutEffect(() => onEditorState({ dirty, busy }), [dirty, busy, onEditorState])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy || pending) return
    const input = createMilestone.safeParse({ ...draft, dueDate: draft.dueDate || null })
    if (!input.success) {
      setError(input.error.issues[0]!.message)
      return
    }
    setBusy(true)
    setError('')
    try {
      if (milestone) {
        // Only write fields edited here: a background refresh can carry someone else's date or status.
        const changes = {
          ...(opened.name !== input.data.name && { name: input.data.name }),
          ...(opened.dueDate !== draft.dueDate && { dueDate: input.data.dueDate }),
          ...(opened.closed !== draft.closed && { closed: input.data.closed }),
        }
        if (Object.keys(changes).length) await api('/milestones/' + milestone.id, 'PATCH', changes)
      } else await api('/projects/' + projectId + '/milestones', 'POST', input.data)
      await onChanged()
      onFinish()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  return (
    <CollectionEditor
      label={milestone ? 'Sửa mốc ' + milestone.name : 'Thêm mốc'}
      onSubmit={save}
      disabled={busy || pending}
    >
      <div className="@container">
        <div className="grid gap-2.5 @min-[22rem]:grid-cols-[minmax(0,1fr)_9rem]">
          <label htmlFor={fieldId + '-name'} className="grid min-w-0 gap-1 text-xs font-medium">
            Tên mốc
            <Input
              id={fieldId + '-name'}
              autoFocus
              aria-label={milestone ? 'Tên mốc ' + milestone.name : 'Tên mốc mới'}
              value={draft.name}
              maxLength={milestoneLimits.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <label htmlFor={fieldId + '-date'} className="grid min-w-0 gap-1 text-xs font-medium">
            Hạn chót
            <Input
              id={fieldId + '-date'}
              type="date"
              aria-label={milestone ? 'Ngày của mốc ' + milestone.name : 'Ngày của mốc mới'}
              value={draft.dueDate}
              onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
            />
          </label>
        </div>
      </div>
      {milestone && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <label className="flex min-h-8 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-foreground"
              checked={draft.closed}
              onChange={(e) => setDraft({ ...draft, closed: e.target.checked })}
            />{' '}
            Đã đóng
          </label>
          {children}
        </div>
      )}
      {error && <ActionError title="Chưa lưu được mốc" message={error} />}
      <div className="flex items-center justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onFinish}>
          Hủy
        </Button>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu mốc'}
        </Button>
      </div>
    </CollectionEditor>
  )
}
