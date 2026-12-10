// Drag behavior adapted from the Astryx Kanban template. See apps/web/licenses/kanban-drag.txt.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { DragDropProvider, KeyboardSensor, PointerSensor, useDraggable, useDroppable } from '@dnd-kit/react'
import { Feedback } from '@dnd-kit/dom'
import { LayoutGroup, motion, type Transition } from 'motion/react'
import { ScrollFade } from '@animate-ui/react/primitives/effects/scroll-fade'
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number'
import { ReducedMotionConfig, spring, toCssTiming, useTempoTransition } from '@animate-ui/react/utils/motion'
import { statuses, type Handoff, type Status, type Task } from '@vibeboard/contracts'
import { isAgent } from '@/components/app/ActorName'
import { Owner, PriorityTag, ReturnedTag, StatusTag, statusNames } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AddIcon, DragIcon } from '@/icons'
import { timeAgo } from '@/lib/time'

interface BoardProps {
  tasks: Task[]
  onOpen: (task: Task, trigger: HTMLElement | null) => void
  onAdd: (status: Status) => void
  onMove: (task: Task, status: Status) => void
  moves: ReadonlyMap<string, unknown>
  /** Tasks the owner sent back from review, with the reason. */
  returns: Handoff[]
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
  flash,
  onOpen,
}: Pick<BoardProps, 'onOpen'> & { task: Task; pending: boolean; returned?: Handoff; flash: boolean }) {
  const { ref, handleRef, isDragging } = useDraggable({ id: task.id, disabled: pending, plugins: feedback })
  return (
    <Card
      size="sm"
      role="article"
      ref={ref}
      data-task={task.id}
      data-dragging={isDragging}
      data-flash={flash || undefined}
      aria-busy={pending || undefined}
      className="task-card group/task cursor-pointer gap-3 hover:ring-foreground/25 focus-within:ring-foreground/35 data-[dragging=true]:shadow-lg"
      onClick={(event) => {
        if (!pending) onOpen(task, event.currentTarget.querySelector('.task-title'))
      }}
    >
      <CardHeader className="gap-2">
        <div className="flex min-h-5 items-center justify-between gap-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="font-mono text-[11px] tracking-wide text-muted-foreground">{task.id}</span>
            {returned && <ReturnedTag reason={returned.note} />}
          </span>
          {task.priority !== 'normal' && <PriorityTag priority={task.priority} />}
        </div>
        <CardTitle>
          <button
            type="button"
            disabled={pending}
            aria-haspopup="dialog"
            className="task-title text-left leading-snug wrap-anywhere"
            onClick={(e) => {
              e.stopPropagation()
              onOpen(task, e.currentTarget)
            }}
          >
            {task.title}
          </button>
        </CardTitle>
      </CardHeader>
      <CardContent className="mt-auto flex items-center gap-2">
        <Owner assignee={task.assignee} actor={task.updatedBy} />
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
          className="cursor-grab touch-none text-muted-foreground active:cursor-grabbing pointer-fine:opacity-0 pointer-fine:group-hover/task:opacity-100 pointer-fine:group-focus-within/task:opacity-100"
          aria-disabled={pending || undefined}
          aria-label={'Di chuyển ' + task.id}
          title="Kéo để chuyển trạng thái"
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
  flashing,
  local,
  move,
  onAdd,
  onOpen,
}: Pick<BoardProps, 'tasks' | 'moves' | 'onAdd' | 'onOpen'> & {
  status: Status
  dragging: boolean
  returns: ReadonlyMap<string, Handoff>
  flashing: ReadonlySet<string>
  /** Cards the user moved: in flight or just landed, so they must not glide. */
  local: ReadonlySet<string>
  move: Transition
}) {
  const { ref, isDropTarget } = useDroppable({ id: status })
  return (
    <section
      ref={ref}
      data-lane={status}
      data-over={dragging && isDropTarget}
      aria-label={statusNames[status]}
      className="min-w-0 snap-start rounded-xl bg-muted/55 p-2.5 data-[over=true]:bg-accent data-[over=true]:ring-1 data-[over=true]:ring-ring"
    >
      <div className="mb-2.5 flex h-7 items-center gap-2 px-1">
        <h2 className="flex">
          <StatusTag
            status={status}
            className="h-6 gap-1.5 rounded-md px-2 text-[13px] font-semibold [&>svg]:size-3.5!"
          />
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
      <div className="grid gap-2.5">
        {tasks.map((task) => (
          // A card moved by someone else glides to its new lane. A card the user dropped is already where it belongs:
          // a shared layoutId would first project it back to its old lane for a frame, so it goes without one.
          <motion.div
            key={task.id}
            layoutId={local.has(task.id) ? undefined : task.id}
            layout="position"
            transition={move}
          >
            <TaskCard
              task={task}
              pending={moves.has(task.id)}
              returned={returns.get(task.id)}
              flash={flashing.has(task.id)}
              onOpen={onOpen}
            />
          </motion.div>
        ))}
        {!tasks.length && (
          <Button
            variant="ghost"
            className="h-12 border border-dashed border-input text-muted-foreground"
            aria-label={'Tạo công việc trong cột ' + statusNames[status]}
            onClick={() => onAdd(status)}
          >
            <AddIcon />
            Thêm công việc
          </Button>
        )}
      </div>
    </section>
  )
}

export function Board({ tasks, moves, returns, onOpen, onAdd, onMove }: BoardProps) {
  const [dragging, setDragging] = useState(false)
  const flashing = useAgentChanges(tasks)
  const move = useTempoTransition(spring.reflow)
  const returnedTasks = new Map(returns.map((note) => [note.taskId, note]))
  // Ids the user dropped stay out of shared layout until the move is confirmed and the next poll is in.
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set())
  const local = new Set([...moves.keys(), ...dropped])
  function settle(id: string) {
    setDropped((current) => new Set(current).add(id))
    window.setTimeout(() => {
      setDropped((current) => {
        const next = new Set(current)
        next.delete(id)
        return next
      })
    }, 1500)
  }
  const suppressClick = useRef(0)
  const board = useRef<HTMLDivElement>(null)
  const keyboardTask = useRef<string | null>(null)
  // Where a dropped card was on screen when the pointer let go, so it can settle into its slot from there.
  const landing = useRef<{ id: string; lane: Status; rect: DOMRect } | null>(null)
  const settleTiming = toCssTiming(move)
  useLayoutEffect(() => {
    const land = landing.current
    const card = land && board.current?.querySelector<HTMLElement>('[data-task="' + CSS.escape(land.id) + '"]')
    // Wait for the render that puts the card in its new lane; a rejected move clears the landing with the rollback.
    if (!land || !card || card.closest('[data-lane]')?.getAttribute('data-lane') !== land.lane) {
      if (land && !moves.has(land.id)) landing.current = null
      return
    }
    landing.current = null
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // dnd-kit still holds the card at the drop point during this render, so its slot is read from the wrapper.
    const now = (card.parentElement ?? card).getBoundingClientRect()
    const dx = land.rect.left - now.left
    const dy = land.rect.top - now.top
    if (Math.hypot(dx, dy) < 2) return
    // FLIP: the card is already in its lane; it is drawn at the drop point and slides home, never back to the old lane.
    card.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
      duration: settleTiming.duration,
      easing: settleTiming.easing,
    })
  }, [moves, tasks, settleTiming.duration, settleTiming.easing])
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
      onDragStart={() => setDragging(true)}
      onDragEnd={({ canceled, operation }) => {
        setDragging(false)
        suppressClick.current = performance.now() + 180
        const task = tasks.find((item) => item.id === operation.source?.id)
        const target = statuses.find((status) => status === operation.target?.id)
        keyboardTask.current = task && operation.activatorEvent instanceof KeyboardEvent ? task.id : null
        if (!canceled && task && target && target !== task.status) {
          const card = board.current?.querySelector<HTMLElement>('[data-task="' + CSS.escape(task.id) + '"]')
          if (card) landing.current = { id: task.id, lane: target, rect: card.getBoundingClientRect() }
          settle(task.id)
          onMove(task, target)
        }
      }}
    >
      <ReducedMotionConfig>
        <LayoutGroup>
          {/* The edges fade where more lanes are hidden off to the side. */}
          <ScrollFade ref={board} orientation="horizontal" size={40} shrink={0} blur={0} className="board-grid">
            {statuses.map((status) => (
              <Lane
                key={status}
                status={status}
                tasks={tasks.filter((task) => task.status === status)}
                moves={moves}
                dragging={dragging}
                returns={returnedTasks}
                flashing={flashing}
                local={local}
                move={move}
                onAdd={onAdd}
                onOpen={(task, trigger) => {
                  if (performance.now() > suppressClick.current) onOpen(task, trigger)
                }}
              />
            ))}
          </ScrollFade>
        </LayoutGroup>
      </ReducedMotionConfig>
    </DragDropProvider>
  )
}
