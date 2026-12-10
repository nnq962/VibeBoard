import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Reorder, useDragControls } from 'motion/react'
import { ReducedMotionConfig, spring, useTempoTransition } from '@animate-ui/react/utils/motion'
import type { Milestone, Project } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ConfirmDelete } from '@/components/app/ConfirmDelete'
import { Button } from '@/components/ui/button'
import { ClockIcon, DragIcon, HighIcon, LowIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { shortDate } from '@/lib/time'
import { CollectionSection, type CollectionEditorState } from './CollectionSection'
import { MilestoneEditor } from './MilestoneEditor'

function MilestoneRow({
  milestone,
  active,
  locked,
  editing,
  onEdit,
  onDropped,
  children,
}: {
  milestone: Milestone
  active: boolean
  locked: boolean
  editing: boolean
  onEdit: (button: HTMLButtonElement) => void
  onDropped: () => void
  children?: ReactNode
}) {
  const controls = useDragControls()
  const transition = useTempoTransition(spring.reflow)
  return (
    <Reorder.Item
      as="li"
      value={milestone.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDropped}
      transition={transition}
      whileDrag={{ boxShadow: '0 8px 24px rgb(0 0 0 / 0.12)', zIndex: 1 }}
      data-milestone={milestone.name}
      className="@container relative bg-card first:rounded-t-[inherit] last:rounded-b-[inherit]"
    >
      <div className="project-collection-row">
        <span
          title="Kéo để sắp xếp"
          aria-hidden
          className="flex shrink-0 cursor-grab touch-none items-center py-2 text-muted-foreground active:cursor-grabbing"
          onPointerDown={(e) => {
            if (!locked) controls.start(e)
          }}
        >
          <DragIcon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-0.5 @min-[24rem]:flex-row @min-[24rem]:items-center @min-[24rem]:justify-between @min-[24rem]:gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="min-w-0 text-sm font-medium wrap-anywhere">{milestone.name}</span>
            {active && (
              <span className="rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-800 dark:text-sky-200">
                Đang làm
              </span>
            )}
            {milestone.closed && (
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">Đã đóng</span>
            )}
          </div>
          {milestone.dueDate && (
            <time
              dateTime={milestone.dueDate}
              aria-label={'Hạn ' + shortDate(milestone.dueDate)}
              className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums @min-[24rem]:w-22"
            >
              <ClockIcon className="size-3.5" />
              {shortDate(milestone.dueDate)}
            </time>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          aria-label={'Sửa mốc ' + milestone.name}
          aria-expanded={editing}
          disabled={locked}
          onClick={(e) => onEdit(e.currentTarget)}
        >
          Sửa
        </Button>
      </div>
      {children}
    </Reorder.Item>
  )
}

export function MilestoneManager({
  project,
  milestones,
  onChanged,
  onEditorState,
}: {
  project: Project
  milestones: Milestone[]
  onChanged: () => Promise<void>
  onEditorState: (state: CollectionEditorState) => void
}) {
  const serverOrder = milestones.map((m) => m.id)
  const [order, setOrder] = useState(serverOrder)
  const [synced, setSynced] = useState(serverOrder.join())
  if (synced !== serverOrder.join()) {
    setSynced(serverOrder.join())
    setOrder(serverOrder)
  }
  const byId = new Map(milestones.map((m) => [m.id, m]))
  const [editor, setEditor] = useState<'new' | number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editState, setEditState] = useState<CollectionEditorState>({ dirty: false, busy: false })
  const [said, setSaid] = useState('')
  const trigger = useRef<HTMLButtonElement | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const adding = editor === 'new'
  // A milestone can be removed by another session while this panel is open.
  const editing = adding || (typeof editor === 'number' && byId.has(editor))
  const dirty = editing && editState.dirty
  const writing = busy || (editing && editState.busy)
  useLayoutEffect(() => onEditorState({ dirty, busy: writing }), [dirty, writing, onEditorState])
  function begin(target: 'new' | number, button: HTMLButtonElement | null) {
    setEditState({ dirty: false, busy: false })
    setEditor(target)
    setError('')
    trigger.current = button
  }
  function finish() {
    setEditor(null)
    setError('')
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : addButton.current)?.focus())
  }
  async function run(action: () => Promise<unknown>) {
    if (busy) return false
    setError('')
    setBusy(true)
    try {
      await action()
      await onChanged()
      return true
    } catch (err) {
      setError(messageOf(err))
      setOrder(serverOrder)
      return false
    } finally {
      setBusy(false)
    }
  }
  async function savePosition(milestone: Milestone, to: number) {
    if (serverOrder.indexOf(milestone.id) === to) return
    const next = order.filter((id) => id !== milestone.id)
    next.splice(to, 0, milestone.id)
    setOrder(next)
    if (await run(() => api('/milestones/' + milestone.id, 'PATCH', { position: to })))
      setSaid(`Đã chuyển mốc ${milestone.name} tới vị trí ${to + 1}.`)
  }
  return (
    <CollectionSection
      id="milestones"
      title="Mốc"
      count={milestones.length}
      addLabel="Thêm mốc"
      adding={editing || busy}
      onAdd={() => begin('new', addButton.current)}
      addRef={addButton}
    >
      {adding && (
        <MilestoneEditor onEditorState={setEditState} projectId={project.id} onChanged={onChanged} onFinish={finish} />
      )}
      {error && <ActionError title="Chưa lưu được mốc" message={error} />}
      {order.length > 0 && (
        <ReducedMotionConfig>
          <Reorder.Group as="ol" axis="y" values={order} onReorder={setOrder} className="project-collection-list">
            {order.map((id, index) => {
              const milestone = byId.get(id)
              if (!milestone) return null
              const active = project.activeMilestone === milestone.name
              return (
                <MilestoneRow
                  key={id}
                  milestone={milestone}
                  active={active}
                  editing={editor === id}
                  locked={editing || busy}
                  onEdit={(button) => begin(id, button)}
                  onDropped={() => void savePosition(milestone, order.indexOf(id))}
                >
                  {editor === id && (
                    <MilestoneEditor
                      milestone={milestone}
                      onEditorState={setEditState}
                      pending={busy}
                      projectId={project.id}
                      onChanged={onChanged}
                      onFinish={finish}
                    >
                      <fieldset disabled={dirty || writing} className="flex min-w-0 grow flex-wrap items-center gap-1">
                        {(!milestone.closed || active) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void run(() =>
                                api('/projects/' + project.id, 'PATCH', {
                                  activeMilestone: active ? null : milestone.name,
                                }),
                              )
                            }
                          >
                            {active ? 'Bỏ chọn mốc đang làm' : 'Đặt làm mốc đang làm'}
                          </Button>
                        )}
                        <div className="ml-auto flex items-center gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={busy || index === 0}
                            aria-label={'Chuyển mốc ' + milestone.name + ' lên'}
                            onClick={() => void savePosition(milestone, index - 1)}
                          >
                            <HighIcon />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={busy || index === order.length - 1}
                            aria-label={'Chuyển mốc ' + milestone.name + ' xuống'}
                            onClick={() => void savePosition(milestone, index + 1)}
                          >
                            <LowIcon />
                          </Button>
                          <ConfirmDelete
                            label={'Xóa mốc ' + milestone.name}
                            question={`Xóa mốc ${milestone.name}? Các việc của mốc này sẽ thành không có mốc.`}
                            onConfirm={async () => {
                              setBusy(true)
                              try {
                                await api('/milestones/' + id, 'DELETE')
                                await onChanged()
                                finish()
                              } finally {
                                setBusy(false)
                              }
                            }}
                          />
                        </div>
                      </fieldset>
                    </MilestoneEditor>
                  )}
                </MilestoneRow>
              )
            })}
          </Reorder.Group>
        </ReducedMotionConfig>
      )}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </CollectionSection>
  )
}
