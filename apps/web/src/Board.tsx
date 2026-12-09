// Drag behavior adapted from the Astryx Kanban template. See ../licenses/kanban-drag.txt.
import { useRef, useState } from 'react'
import { DragDropProvider, KeyboardSensor, PointerSensor, useDraggable, useDroppable } from '@dnd-kit/react'
import { statuses, type Status, type Task } from '@vibeboard/contracts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AddIcon, DragIcon } from './icons'
import { Owner, PriorityTag, StatusTag, statusNames } from './presentation'

interface BoardProps {
  tasks: Task[]
  onOpen: (task: Task, trigger: HTMLElement | null) => void
  onAdd: (status: Status) => void
  onMove: (task: Task, status: Status) => void
}
const sensors = [PointerSensor.configure({ activatorElements: source => [source.element] }), KeyboardSensor]

function TaskCard({ task, onOpen }: Pick<BoardProps, 'onOpen'> & { task: Task }) {
  const { ref, handleRef, isDragging } = useDraggable({ id: task.id })
  return (
    <Card size="sm" role="article" ref={ref} data-task={task.id} data-dragging={isDragging}
      className="group/task cursor-pointer gap-3 hover:ring-foreground/25 focus-within:ring-foreground/35 data-[dragging=true]:shadow-lg"
      onClick={event => onOpen(task, event.currentTarget.querySelector('.task-title'))}>
      <CardHeader className="gap-2">
        <div className="flex min-h-5 items-center justify-between gap-1">
          <span className="font-mono text-[11px] tracking-wide text-muted-foreground">{task.id}</span>
          {task.priority !== 'normal' && <PriorityTag priority={task.priority} />}
        </div>
        <CardTitle>
          <button type="button" aria-haspopup="dialog" className="task-title text-left leading-snug wrap-anywhere"
            onClick={e => { e.stopPropagation(); onOpen(task, e.currentTarget) }}>{task.title}</button>
        </CardTitle>
      </CardHeader>
      <CardContent className="mt-auto flex items-center justify-between gap-2">
        <Owner assignee={task.assignee} />
        <Button type="button" ref={handleRef} variant="ghost" size="icon-xs"
          className="cursor-grab touch-none text-muted-foreground active:cursor-grabbing pointer-fine:opacity-0 pointer-fine:group-hover/task:opacity-100 pointer-fine:group-focus-within/task:opacity-100"
          aria-label={'Di chuyển ' + task.id} title="Kéo để chuyển trạng thái" onClick={e => e.stopPropagation()}><DragIcon /></Button>
      </CardContent>
    </Card>
  )
}

function Lane({ status, tasks, dragging, onAdd, onOpen }: Pick<BoardProps, 'tasks' | 'onAdd' | 'onOpen'> & { status: Status; dragging: boolean }) {
  const { ref, isDropTarget } = useDroppable({ id: status })
  return (
    <section ref={ref} data-lane={status} data-over={dragging && isDropTarget} aria-label={statusNames[status]}
      className="min-w-0 snap-start rounded-xl bg-muted/55 p-2.5 data-[over=true]:bg-accent data-[over=true]:ring-1 data-[over=true]:ring-ring">
      <div className="mb-2.5 flex h-7 items-center gap-2 px-1">
        <h2 className="flex"><StatusTag status={status} className="h-6 gap-1.5 rounded-md px-2 text-[13px] font-semibold [&>svg]:size-3.5!" /></h2>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">{tasks.length}</span>
        {tasks.length > 0 && <Button variant="ghost" size="icon-xs" className="ml-auto text-muted-foreground" aria-label={'Thêm vào ' + statusNames[status]} onClick={() => onAdd(status)}><AddIcon /></Button>}
      </div>
      <div className="grid gap-2.5">
        {tasks.map(task => <TaskCard key={task.id} task={task} onOpen={onOpen} />)}
        {!tasks.length && <Button variant="ghost" className="h-12 border border-dashed border-input text-muted-foreground"
          aria-label={'Tạo công việc trong cột ' + statusNames[status]} onClick={() => onAdd(status)}><AddIcon />Thêm công việc</Button>}
      </div>
    </section>
  )
}

export function Board({ tasks, onOpen, onAdd, onMove }: BoardProps) {
  const [dragging, setDragging] = useState(false)
  const suppressClick = useRef(0)
  return (
    <DragDropProvider sensors={sensors} onDragStart={() => setDragging(true)} onDragEnd={({ canceled, operation }) => {
      setDragging(false)
      suppressClick.current = performance.now() + 180
      const task = tasks.find(item => item.id === operation.source?.id)
      const target = statuses.find(status => status === operation.target?.id)
      if (!canceled && task && target && target !== task.status) onMove(task, target)
    }}>
      <div className="board-grid">
        {statuses.map(status => <Lane key={status} status={status} tasks={tasks.filter(task => task.status === status)}
          dragging={dragging} onAdd={onAdd} onOpen={(task, trigger) => { if (performance.now() > suppressClick.current) onOpen(task, trigger) }} />)}
      </div>
    </DragDropProvider>
  )
}
