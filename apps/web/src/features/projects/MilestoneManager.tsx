import { useState, type FormEvent } from 'react'
import { Reorder, useDragControls } from 'motion/react'
import { ReducedMotionConfig, spring, useTempoTransition } from '@animate-ui/react/utils/motion'
import { createMilestone, milestoneLimits, type Milestone, type Project } from '@vibeboard/contracts'
import { ActionError } from '@/components/app/ActionError'
import { ConfirmDelete } from '@/components/app/ConfirmDelete'
import { Choice } from '@/components/app/form-fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AddIcon, DragIcon, HighIcon, LowIcon } from '@/icons'
import { api, messageOf } from '@/lib/api'
import { cn } from '@/lib/utils'

const noMilestone = '__none__'

function MilestoneRow({
  milestone,
  index,
  count,
  active,
  onRename,
  onChange,
  onMove,
  onDropped,
  onDelete,
}: {
  milestone: Milestone
  index: number
  count: number
  active: boolean
  onRename: (name: string) => Promise<boolean>
  onChange: (changes: Partial<Pick<Milestone, 'dueDate' | 'closed'>>) => void
  onMove: (to: number, button: HTMLButtonElement) => void
  onDropped: () => void
  onDelete: () => Promise<void>
}) {
  const controls = useDragControls()
  const move = useTempoTransition(spring.reflow)
  // What the row shows: the user's edits at once, then the saved values whenever they change (or are refused).
  const [name, setName] = useState(milestone.name)
  const [dueDate, setDueDate] = useState(milestone.dueDate ?? '')
  const [closed, setClosed] = useState(milestone.closed)
  const saved = `${milestone.name}|${milestone.dueDate}|${milestone.closed}`
  const [shownSaved, setShownSaved] = useState(saved)
  if (shownSaved !== saved) {
    setShownSaved(saved)
    setName(milestone.name)
    setDueDate(milestone.dueDate ?? '')
    setClosed(milestone.closed)
  }

  async function rename() {
    const next = name.trim()
    if (next === milestone.name) return
    if (!(await onRename(next))) setName(milestone.name)
  }

  return (
    <Reorder.Item
      as="li"
      value={milestone.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDropped}
      transition={move}
      whileDrag={{ boxShadow: '0 8px 24px rgb(0 0 0 / 0.12)', zIndex: 1 }}
      data-milestone={milestone.name}
      className={cn('grid gap-2 rounded-lg border bg-card p-2.5', closed && 'bg-muted/40')}
    >
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
          aria-label={'Kéo để sắp xếp mốc ' + milestone.name}
          onPointerDown={(event) => controls.start(event)}
        >
          <DragIcon />
        </Button>
        <Input
          aria-label={'Tên mốc ' + milestone.name}
          value={name}
          maxLength={milestoneLimits.name}
          className={cn('h-8 min-w-0 flex-1', closed && 'text-muted-foreground')}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => void rename()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') setName(milestone.name)
          }}
        />
        {active && (
          <span className="shrink-0 rounded-md bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-800 dark:bg-sky-950 dark:text-sky-200">
            Đang làm
          </span>
        )}
        <ConfirmDelete
          label={'Xóa mốc ' + milestone.name}
          question={`Xóa mốc ${milestone.name}? Các việc của mốc này sẽ thành không có mốc.`}
          onConfirm={onDelete}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pl-10">
        <Input
          type="date"
          aria-label={'Ngày của mốc ' + milestone.name}
          value={dueDate}
          className="h-8 w-auto"
          onChange={(event) => {
            setDueDate(event.target.value)
            onChange({ dueDate: event.target.value || null })
          }}
        />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 accent-foreground"
            checked={closed}
            onChange={(event) => {
              setClosed(event.target.checked)
              onChange({ closed: event.target.checked })
            }}
          />
          Đã đóng
        </label>
        <span className="ml-auto flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            aria-label={'Chuyển mốc ' + milestone.name + ' lên'}
            onClick={(event) => onMove(index - 1, event.currentTarget)}
          >
            <HighIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === count - 1}
            aria-label={'Chuyển mốc ' + milestone.name + ' xuống'}
            onClick={(event) => onMove(index + 1, event.currentTarget)}
          >
            <LowIcon />
          </Button>
        </span>
      </div>
    </Reorder.Item>
  )
}

/**
 * The project's milestones in order: add, rename, reorder by dragging the handle (or the arrow buttons), set a date,
 * close, delete, and pick the one the project is working on. Every change is saved at once.
 */
export function MilestoneManager({
  project,
  milestones,
  onChanged,
}: {
  project: Project
  milestones: Milestone[]
  onChanged: () => Promise<void>
}) {
  // Ids in the order shown: the server's, or the one being dragged until it is dropped and saved.
  const serverOrder = milestones.map((m) => m.id)
  const [order, setOrder] = useState(serverOrder)
  const [syncedOrder, setSyncedOrder] = useState(serverOrder.join())
  if (syncedOrder !== serverOrder.join()) {
    setSyncedOrder(serverOrder.join())
    setOrder(serverOrder)
  }
  const byId = new Map(milestones.map((m) => [m.id, m]))
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const [draft, setDraft] = useState({ name: '', dueDate: '' })

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
      await onChanged()
      return true
    } catch (err) {
      setError(messageOf(err))
      setOrder(serverOrder)
      return false
    }
  }
  function savePosition(id: number, position: number) {
    if (serverOrder.indexOf(id) === position) return
    void run(() => api('/milestones/' + id, 'PATCH', { position }))
  }
  async function add(event: FormEvent) {
    event.preventDefault()
    const input = createMilestone.safeParse({ name: draft.name, dueDate: draft.dueDate || null })
    if (!input.success) {
      setError(input.error.issues[0]!.message)
      return
    }
    if (await run(() => api('/projects/' + project.id + '/milestones', 'POST', input.data)))
      setDraft({ name: '', dueDate: '' })
  }

  const open = milestones.filter((m) => !m.closed || m.name === project.activeMilestone)
  return (
    <section aria-labelledby="milestones-title" className="grid gap-3 border-t pt-4">
      <div>
        <h3 id="milestones-title" className="detail-label mb-1">
          Mốc
        </h3>
        <p className="text-sm text-muted-foreground">Chia việc theo đợt, ví dụ theo phiên bản phát hành.</p>
      </div>
      {error && <ActionError title="Chưa lưu được mốc" message={error} className="" />}
      {milestones.length > 0 && (
        <Choice
          label="Mốc đang làm"
          value={project.activeMilestone ?? noMilestone}
          choices={{
            [noMilestone]: 'Không chọn',
            ...Object.fromEntries(open.map((m) => [m.name, m.name])),
          }}
          onChange={(name) =>
            void run(() =>
              api('/projects/' + project.id, 'PATCH', { activeMilestone: name === noMilestone ? null : name }),
            )
          }
        />
      )}
      <ReducedMotionConfig>
        <Reorder.Group as="ol" axis="y" values={order} onReorder={setOrder} className="flex flex-col gap-2">
          {order.map((id, index) => {
            const milestone = byId.get(id)
            if (!milestone) return null
            return (
              <MilestoneRow
                key={milestone.id}
                milestone={milestone}
                index={index}
                count={order.length}
                active={milestone.name === project.activeMilestone}
                onRename={(name) => run(() => api('/milestones/' + milestone.id, 'PATCH', { name }))}
                onChange={(changes) => void run(() => api('/milestones/' + milestone.id, 'PATCH', changes))}
                onDropped={() => savePosition(id, order.indexOf(id))}
                onMove={(to, button) => {
                  const next = [...order]
                  next.splice(index, 1)
                  next.splice(to, 0, id)
                  setOrder(next)
                  setSaid(`Đã chuyển mốc ${milestone.name} tới vị trí ${to + 1}.`)
                  savePosition(id, to)
                  requestAnimationFrame(() => button.focus())
                }}
                onDelete={async () => {
                  await api('/milestones/' + milestone.id, 'DELETE')
                  await onChanged()
                }}
              />
            )
          })}
        </Reorder.Group>
      </ReducedMotionConfig>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      <form onSubmit={add} noValidate className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Tên mốc mới"
          placeholder="Tên mốc, ví dụ 1.1"
          value={draft.name}
          maxLength={milestoneLimits.name}
          className="h-8 min-w-0 flex-1 basis-40"
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
        <Input
          type="date"
          aria-label="Ngày của mốc mới"
          value={draft.dueDate}
          className="h-8 w-auto"
          onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
        />
        <Button type="submit" variant="outline" size="sm">
          <AddIcon />
          Thêm mốc
        </Button>
      </form>
    </section>
  )
}
