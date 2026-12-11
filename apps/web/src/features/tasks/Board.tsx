// Drag behavior adapted from the Astryx Kanban template. See apps/web/licenses/kanban-drag.txt.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { DragDropProvider, KeyboardSensor, PointerSensor, useDraggable, useDroppable } from '@dnd-kit/react'
import { Feedback } from '@dnd-kit/dom'
import { ScrollFade } from '@animate-ui/react/primitives/effects/scroll-fade'
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number'
import { ease, transition, toCssTiming, useTempoTransition } from '@animate-ui/react/utils/motion'
import {
  statuses,
  withoutImages,
  type Handoff,
  type Label,
  type Question,
  type Status,
  type Task,
} from '@vibeboard/contracts'
import { isAgent } from '@/components/app/ActorName'
import {
  DueTag,
  LabelChip,
  Owner,
  PriorityTag,
  QuestionTag,
  ReturnedTag,
  StatusMark,
  statusNames,
} from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AddIcon, DragIcon } from '@/icons'
import { isOverdue, timeAgo } from '@/lib/time'
import { StepProgress } from './TaskSteps'
import { useLaneDrop, type LaneDrop } from './use-lane-drop'
import { WorkingEdge } from './WorkingEdge'

interface BoardProps {
  scope: string
  tasks: Task[]
  onOpen: (task: Task, trigger: HTMLElement | null) => void
  onAdd: (status: Status) => void
  /** Move `task` to `status`, right before the task `before` in that lane, or last with null. */
  onMove: (task: Task, status: Status, before: string | null) => void
  moves: ReadonlyMap<string, unknown>
  /** Tasks the owner sent back from review, with the reason. */
  returns: Handoff[]
  /** What Agents asked and wait for the owner to answer. */
  questions: Question[]
  /** Names of the Agents connected through MCP right now. */
  connected: ReadonlySet<string>
  /** Labels of every project, for the chips' colors. */
  labels: Label[]
}

/** At most three label chips, then "+n" for the rest, and the due day. */
function CardLabels({ task, labels }: { task: Task; labels: Label[] }) {
  if (!task.labels.length && !task.dueDate) return null
  const color = (name: string) =>
    labels.find((l) => l.projectId === task.projectId && l.name === name)?.color ?? 'neutral'
  const hidden = task.labels.slice(3)
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {task.labels.length > 0 && (
        <span className="flex min-w-0 flex-wrap items-center gap-1" aria-label={'Nhãn: ' + task.labels.join(', ')}>
          {task.labels.slice(0, 3).map((name) => (
            <LabelChip key={name} name={name} color={color(name)} />
          ))}
          {hidden.length > 0 && (
            <span className="text-[11px] text-muted-foreground" title={hidden.join(', ')}>
              +{hidden.length}
            </span>
          )}
        </span>
      )}
      {task.dueDate && <DueTag dueDate={task.dueDate} overdue={isOverdue(task)} />}
    </div>
  )
}

/** How long a card stays highlighted after an Agent changed it. Matches the task-flash animation in app.css. */
const flashMs = 2400

/**
 * Ids of the cards an Agent just changed or created, to highlight them for a moment.
 * Nothing flashes on the first render, and a card that only came into view through a filter is not a change.
 */
function useAgentChanges(tasks: Task[]) {
  const seen = useRef<Map<string, number> | null>(null)
  const timers = useRef(new Set<number>())
  const [flashing, setFlashing] = useState<ReadonlySet<string>>(new Set())
  const signature = tasks.map((task) => task.id + ':' + task.version).join()

  const compare = useEffectEvent(() => {
    const previous = seen.current
    seen.current = new Map(tasks.map((task) => [task.id, task.version]))
    if (!previous) return
    const changed = tasks
      .filter(
        (task) =>
          isAgent(task.updatedBy) &&
          (previous.has(task.id)
            ? previous.get(task.id) !== task.version
            : Date.now() - Date.parse(task.createdAt) < flashMs * 4),
      )
      .map((task) => task.id)
    if (!changed.length) return
    setFlashing((current) => new Set([...current, ...changed]))
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      setFlashing((current) => new Set([...current].filter((id) => !changed.includes(id))))
    }, flashMs)
    timers.current.add(timer)
  })
  useEffect(() => compare(), [signature])
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((timer) => window.clearTimeout(timer))
  }, [])
  return flashing
}
const sensors = [
  PointerSensor.configure({
    activatorElements: (source) => [source.element],
    // A card can be picked up anywhere, its title included: the title is a button, which dnd-kit would otherwise
    // refuse to drag from. A click without moving (under 5px) still opens the task; on touch a tap opens it and a
    // long press drags. Other controls keep dnd-kit's default and only click.
    preventActivation: (event, source) =>
      event.target instanceof Element && event.target.closest('.task-title')
        ? false
        : (PointerSensor.defaults.preventActivation?.(event, source) ?? false),
  }),
  KeyboardSensor,
]
// Moving to another lane replaces the source DOM node, including its drop-animation target.
const feedback = [Feedback.configure({ dropAnimation: null })]

function TaskCard({
  task,
  pending,
  returned,
  question,
  flash,
  working,
  labels,
  onOpen,
}: Pick<BoardProps, 'onOpen'> & {
  task: Task
  pending: boolean
  returned?: Handoff
  question?: Question
  flash: boolean
  working: boolean
  labels: Label[]
}) {
  const { ref, handleRef, isDragging } = useDraggable({ id: task.id, disabled: pending, plugins: feedback })
  return (
    <Card
      size="sm"
      role="article"
      ref={ref}
      data-task={task.id}
      data-dragging={isDragging}
      data-flash={flash || undefined}
      data-working={working || undefined}
      aria-busy={pending || undefined}
      className={
        'task-card group/task cursor-default gap-3 ' +
        (working
          ? 'relative shadow-none ring-0'
          : 'shadow-xs hover:ring-foreground/25 focus-within:ring-foreground/35 data-[dragging=true]:shadow-lg')
      }
      onClick={(event) => {
        if (!pending) onOpen(task, event.currentTarget.querySelector('.task-title'))
      }}
    >
      {working && <WorkingEdge dragging={isDragging} />}
      <CardHeader className="gap-2">
        {/* Wraps in a narrow lane, where the id, milestone, a status tag and the priority do not fit one line. */}
        <div className="flex min-h-5 flex-wrap items-center justify-between gap-1">
          <span className="flex max-w-full min-w-0 items-center gap-1.5">
            <span className="font-mono text-[11px] tracking-wide text-muted-foreground">{task.id}</span>
            {task.milestone && (
              <span className="truncate text-[11px] text-muted-foreground/80" title={'Mốc ' + task.milestone}>
                · {task.milestone}
              </span>
            )}
            {question ? (
              <QuestionTag question={withoutImages(question.body)} />
            ) : (
              returned && <ReturnedTag reason={withoutImages(returned.note)} />
            )}
          </span>
          {task.priority !== 'normal' && <PriorityTag priority={task.priority} />}
        </div>
        <CardTitle>
          <button
            type="button"
            disabled={pending}
            aria-haspopup="dialog"
            className="task-title text-left leading-snug font-semibold wrap-anywhere"
            onClick={(e) => {
              e.stopPropagation()
              onOpen(task, e.currentTarget)
            }}
          >
            {task.title}
          </button>
        </CardTitle>
        <CardLabels task={task} labels={labels} />
        {task.status !== 'done' && <StepProgress task={task} />}
      </CardHeader>
      <CardContent className="mt-auto flex items-center gap-2">
        <Owner assignee={task.assignee} actor={task.updatedBy} mascot={working ? 'working' : 'idle'} />
        {working && <span className="sr-only">{task.updatedBy} đang làm</span>}
        <time
          dateTime={task.updatedAt}
          title={'Cập nhật ' + new Date(task.updatedAt).toLocaleString('vi')}
          className="ml-auto shrink-0 text-[11px] text-muted-foreground tabular-nums"
        >
          {timeAgo(task.updatedAt)}
        </time>
        <Button
          type="button"
          ref={handleRef}
          data-task-handle={task.id}
          variant="ghost"
          size="icon-xs"
          // A mouse drags the whole card, so with a mouse the handle stays out of sight and out of the layout; it shows
          // when the keyboard reaches it (Space picks the card up, arrows move it, Space drops it) and on touch screens.
          // No size transition, so it appears at full size the moment it takes focus.
          className="cursor-grab touch-none text-muted-foreground transition-[color,background-color,border-color,box-shadow] active:cursor-grabbing pointer-fine:not-focus-visible:sr-only"
          aria-disabled={pending || undefined}
          aria-label={'Di chuyển ' + task.id}
          title="Kéo để sắp xếp hoặc chuyển trạng thái"
          onClick={(e) => e.stopPropagation()}
        >
          <DragIcon />
        </Button>
      </CardContent>
    </Card>
  )
}

function Lane({
  status,
  tasks,
  moves,
  dragging,
  returns,
  questions,
  flashing,
  connected,
  labels,
  drop,
  onAdd,
  onOpen,
}: Pick<BoardProps, 'tasks' | 'moves' | 'onAdd' | 'onOpen'> & {
  status: Status
  dragging: boolean
  /** Where in this lane the dragged card would land, or null when it is over another lane. */
  drop: LaneDrop | null
  returns: ReadonlyMap<string, Handoff>
  questions: ReadonlyMap<string, Question>
  flashing: ReadonlySet<string>
  connected: ReadonlySet<string>
  labels: Label[]
}) {
  const { ref, isDropTarget } = useDroppable({ id: status })
  return (
    <section
      ref={ref}
      data-lane={status}
      data-over={dragging && isDropTarget}
      aria-label={statusNames[status]}
      className="min-w-0 snap-start rounded-xl border border-border/70 bg-muted/55 p-2.5 data-[over=true]:bg-accent data-[over=true]:ring-1 data-[over=true]:ring-ring"
    >
      {/* A fixed height: the add button only shows once the lane has cards, and must not make the header taller. */}
      <div className="mb-3 flex h-9 items-center gap-2 border-b border-border/80 px-0.5 pb-2.5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <StatusMark status={status} />
          {statusNames[status]}
        </h2>
        <SlidingNumber
          number={tasks.length}
          initiallyStable
          className="text-xs font-medium text-muted-foreground tabular-nums"
        />
        {tasks.length > 0 && (
          <Button
            variant="ghost"
            size="icon-xs"
            className="ml-auto text-muted-foreground"
            aria-label={'Thêm vào ' + statusNames[status]}
            onClick={() => onAdd(status)}
          >
            <AddIcon />
          </Button>
        )}
      </div>
      <div data-lane-cards className="relative grid gap-2.5">
        {drop && (
          // Where the card will land, between two cards or after the last.
          <div
            aria-hidden
            data-drop-line
            className="pointer-events-none absolute inset-x-1 z-10 h-0.5 -translate-y-1/2 rounded-full bg-primary shadow-[0_0_0_3px] shadow-primary/15"
            style={{ top: drop.y }}
          />
        )}
        {tasks.map((task) => (
          // Board animates this slot when the card lands in a new lane or position (see useCardGlide).
          <div key={task.id} data-card-slot={task.id}>
            <TaskCard
              task={task}
              pending={moves.has(task.id)}
              returned={returns.get(task.id)}
              question={questions.get(task.id)}
              flash={flashing.has(task.id)}
              working={
                task.status === 'in_progress' &&
                task.assignee === 'agent' &&
                connected.has(task.updatedBy) &&
                !questions.has(task.id)
              }
              labels={labels}
              onOpen={onOpen}
            />
          </div>
        ))}
        {!tasks.length && (
          <Button
            variant="ghost"
            className="relative h-12 border-0 text-muted-foreground"
            aria-label={'Tạo công việc trong cột ' + statusNames[status]}
            onClick={() => onAdd(status)}
          >
            <svg
              aria-hidden="true"
              focusable="false"
              className="absolute inset-0 size-full text-input group-focus-visible/button:text-ring"
            >
              <rect
                className="lane-add-outline"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="3 2"
              />
            </svg>
            <AddIcon />
            Thêm công việc
          </Button>
        )}
      </div>
    </section>
  )
}

export function Board({
  scope,
  tasks: unordered,
  moves,
  returns,
  questions,
  connected,
  labels,
  onOpen,
  onAdd,
  onMove,
}: BoardProps) {
  // Each lane shows its cards by rank, lowest first.
  const tasks = unordered.toSorted((a, b) => a.rank - b.rank)
  const [dragging, setDragging] = useState(false)
  const laneDrop = useLaneDrop()
  const flashing = useAgentChanges(tasks)
  const previousScope = useRef(scope)
  const scopeTiming = toCssTiming(useTempoTransition({ duration: 0.42, ease: [...ease.enter] }))
  const move = useTempoTransition(transition.reveal)
  const returnedTasks = new Map(returns.map((note) => [note.taskId, note]))
  const openQuestions = new Map(questions.map((question) => [question.taskId, question]))
  const suppressClick = useRef(0)
  const board = useRef<HTMLDivElement>(null)
  const keyboardTask = useRef<string | null>(null)
  // Where the dragged card was painted on the latest frame, read once per frame while a drag is on.
  const drawn = useRef<DOMRect | null>(null)
  const tracking = useRef(0)
  // dnd-kit leaves a placeholder with the same id in the old lane; the dragged card is the one it marks.
  const draggedCard = (id: string) =>
    document.querySelector<HTMLElement>('[data-task="' + CSS.escape(id) + '"][data-dnd-dragging]')
  function trackDrawn(id: string) {
    drawn.current = null
    const frame = () => {
      // Read after the frame is painted, so the value is the position the user actually saw, not the one before it.
      tracking.current = window.setTimeout(() => {
        const card = draggedCard(id)
        if (card) drawn.current = card.getBoundingClientRect()
        tracking.current = requestAnimationFrame(frame)
      })
    }
    tracking.current = requestAnimationFrame(frame)
  }
  function stopTracking() {
    cancelAnimationFrame(tracking.current)
    window.clearTimeout(tracking.current)
  }
  useEffect(() => stopTracking, [])
  // Where the user let go of a card, for the next commit to slide it home from there.
  const landing = useRef<{ id: string; lane: Status; rect: DOMRect } | null>(null)
  // Where each card's slot was after the last commit, relative to the board's scrolled content.
  const placed = useRef(new Map<string, { lane: string; index: number; x: number; y: number }>())
  const glide = toCssTiming(move)

  // FLIP after every commit, read from the DOM rather than from render state so no update order can fool it:
  // a dropped card slides from where it was let go; a card that changed lane or position for any other reason (an
  // Agent, a rejected move, a new task above it) slides from where it was. Nothing ever starts from a lane it left.
  useLayoutEffect(() => {
    const root = board.current
    if (!root) return
    const origin = root.getBoundingClientRect()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const scopeChanged = previousScope.current !== scope
    previousScope.current = scope
    const land = landing.current
    const next = new Map<string, { lane: string; index: number; x: number; y: number }>()
    for (const slot of root.querySelectorAll<HTMLElement>('[data-card-slot]')) {
      const id = slot.dataset.cardSlot!
      // A card still gliding from an earlier change is measured where it is painted, then its glide is stopped, so a
      // new glide picks up from there instead of snapping back to where the old one started.
      const lane = slot.closest('[data-lane]')?.getAttribute('data-lane') ?? ''
      const index = Array.prototype.indexOf.call(slot.parentElement?.children ?? [], slot)
      const before = placed.current.get(id)
      const running = slot.getAnimations()
      if (!scopeChanged && !reduce && !land && before?.lane === lane && before.index === index && running.length) {
        next.set(id, before)
        continue
      }
      const painted = running.length ? slot.getBoundingClientRect() : null
      for (const animation of running) animation.cancel()
      const rect = slot.getBoundingClientRect()
      next.set(id, {
        lane,
        index,
        x: rect.left - origin.left + root.scrollLeft,
        y: rect.top - origin.top + root.scrollTop,
      })
      if (scopeChanged) {
        // Navigation reveals the destination list locally, even when two projects interleave thousands of pixels apart.
        if (!reduce) {
          slot.animate(
            [
              { transform: 'translateY(24px)', opacity: 0.65 },
              { transform: 'none', opacity: 1 },
            ],
            scopeTiming,
          )
        }
        continue
      }
      let from: { x: number; y: number } | undefined
      if (land?.id === id) {
        if (lane !== land.lane) continue // not in its new lane yet; a rollback clears the landing below
        landing.current = null
        from = { x: land.rect.left, y: land.rect.top }
      } else {
        if (painted) from = { x: painted.left, y: painted.top }
        else if (!dragging && before && (before.lane !== lane || before.index !== index))
          from = {
            x: before.x + origin.left - root.scrollLeft,
            y: before.y + origin.top - root.scrollTop,
          }
      }
      if (!from || reduce) continue
      const dx = from.x - rect.left
      const dy = from.y - rect.top
      if (Math.hypot(dx, dy) < 2) continue
      slot.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
        duration: glide.duration,
        easing: glide.easing,
      })
    }
    if (land && !moves.has(land.id) && next.get(land.id)?.lane !== land.lane) landing.current = null
    placed.current = next
  })
  useLayoutEffect(() => {
    const id = keyboardTask.current
    if (dragging || !id) return
    // Reparenting a focused card can put focus on the document, including on rollback.
    if (document.activeElement === document.body) {
      board.current?.querySelector<HTMLButtonElement>('[data-task-handle="' + CSS.escape(id) + '"]')?.focus()
    }
    if (!moves.has(id)) keyboardTask.current = null
  }, [dragging, moves, tasks])
  return (
    <DragDropProvider
      sensors={sensors}
      onDragStart={({ operation }) => {
        setDragging(true)
        trackDrawn(String(operation.source?.id ?? ''))
      }}
      onDragMove={({ operation, to }) => {
        const lane = statuses.find((status) => status === operation.target?.id)
        laneDrop.track(board.current, lane, String(operation.source?.id ?? ''), (to ?? operation.position.current).y)
      }}
      onDragOver={({ operation }) => {
        const lane = statuses.find((status) => status === operation.target?.id)
        laneDrop.track(board.current, lane, String(operation.source?.id ?? ''), operation.position.current.y)
      }}
      onDragEnd={({ canceled, operation }) => {
        stopTracking()
        setDragging(false)
        const place = laneDrop.take()
        suppressClick.current = performance.now() + 180
        const task = tasks.find((item) => item.id === operation.source?.id)
        const target = statuses.find((status) => status === operation.target?.id)
        keyboardTask.current = task && operation.activatorEvent instanceof KeyboardEvent ? task.id : null
        const before = place && place.lane === target ? place.before : null
        // Dropped where it already is: right before the card that follows it now, or last when nothing follows.
        const lane = task ? tasks.filter((item) => item.status === task.status) : []
        const next = task ? (lane[lane.findIndex((item) => item.id === task.id) + 1]?.id ?? null) : null
        const stays = task && target === task.status && before === next
        if (!canceled && task && target && !stays) {
          // Start the settle from where the card is drawn: live if dnd-kit still holds it at the drop point, otherwise
          // the last painted frame. On a busy main thread dnd-kit may already have put it back in its old slot, and
          // reading it there would slide the card in from the lane it left.
          const rect = draggedCard(task.id)?.getBoundingClientRect() ?? drawn.current
          if (rect) landing.current = { id: task.id, lane: target, rect }
          onMove(task, target, before)
        }
      }}
    >
      {/* The edges fade where more lanes are hidden off to the side. */}
      <ScrollFade ref={board} orientation="horizontal" size={40} shrink={0} blur={0} className="board-grid">
        {statuses.map((status) => (
          <Lane
            key={status}
            status={status}
            tasks={tasks.filter((task) => task.status === status)}
            moves={moves}
            dragging={dragging}
            drop={laneDrop.drop?.lane === status ? laneDrop.drop : null}
            returns={returnedTasks}
            questions={openQuestions}
            connected={connected}
            labels={labels}
            flashing={flashing}
            onAdd={onAdd}
            onOpen={(task, trigger) => {
              if (performance.now() > suppressClick.current) onOpen(task, trigger)
            }}
          />
        ))}
      </ScrollFade>
    </DragDropProvider>
  )
}
