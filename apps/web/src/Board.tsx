// Drag behavior adapted from the Astryx Kanban template. See ../licenses/kanban-drag.txt.
import { useRef, useState, useSyncExternalStore } from 'react'
import { DragDropProvider, KeyboardSensor, PointerSensor, useDraggable, useDroppable } from '@dnd-kit/react'
import { statuses, type Status, type Task } from '@vibeboard/contracts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AddIcon, DragIcon } from './icons'
import { Owner, PriorityTag, StatusTag, statusNames } from './presentation'

interface BoardProps {
  tasks: Task[]
  onOpen: (task: Task) => void
  onAdd: (status: Status) => void
  onMove: (task: Task, status: Status) => void
}
const sensors = [PointerSensor.configure({ activatorElements: source => [source.element] }), KeyboardSensor]

function TaskCard({ task, onOpen }: Pick<BoardProps, 'onOpen'> & { task: Task }) {
  const { ref, handleRef, isDragging } = useDraggable({ id: task.id })
  return (
    <Card size="sm" role="article" ref={ref} data-task={task.id} data-dragging={isDragging}
      className="group/task cursor-pointer gap-3 hover:ring-foreground/25 focus-within:ring-foreground/35 data-[dragging=true]:shadow-lg"
      onClick={() => onOpen(task)}>
      <CardHeader className="gap-2">
        <div className="flex min-h-5 items-center justify-between gap-1">
          <span className="font-mono text-[11px] tracking-wide text-muted-foreground">{task.id}</span>
          {task.priority !== 'normal' && <PriorityTag priority={task.priority} />}
        </div>
        <CardTitle>
          <button type="button" className="task-title text-left leading-snug wrap-anywhere"
            onClick={e => { e.stopPropagation(); onOpen(task) }}>{task.title}</button>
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
          dragging={dragging} onAdd={onAdd} onOpen={task => { if (performance.now() > suppressClick.current) onOpen(task) }} />)}
      </div>
    </DragDropProvider>
  )
}

const compactList = '(max-width: 650px)'
function subscribeListLayout(change: () => void) {
  const media = window.matchMedia(compactList)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
export function TaskList({ tasks, onOpen }: Pick<BoardProps, 'tasks' | 'onOpen'>) {
  const compact = useSyncExternalStore(subscribeListLayout, () => window.matchMedia(compactList).matches, () => false)
  return (
    <Table aria-label="Danh sách công việc">
      <TableHeader><TableRow>
        {!compact && <TableHead scope="col">Mã</TableHead>}
        <TableHead scope="col" className="w-full">Công việc</TableHead>
        <TableHead scope="col">Trạng thái</TableHead>
        {!compact && <><TableHead scope="col">Phụ trách</TableHead><TableHead scope="col">Ưu tiên</TableHead></>}
      </TableRow></TableHeader>
      <TableBody>
        {tasks.map(task => <TableRow key={task.id} className="cursor-pointer" onClick={() => onOpen(task)}>
          {!compact && <TableCell className="pr-5 font-mono text-xs text-muted-foreground">{task.id}</TableCell>}
          <TableCell className="py-3 whitespace-normal">
            <button type="button" className="text-left font-medium wrap-anywhere"
              onClick={e => { e.stopPropagation(); onOpen(task) }}>{task.title}</button>
            {compact && <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-mono">{task.id}</span><span aria-hidden>·</span><Owner assignee={task.assignee} />
            </span>}
          </TableCell>
          <TableCell className="pr-3"><StatusTag status={task.status} />
            {compact && task.priority !== 'normal' && <span className="mt-1 block"><PriorityTag priority={task.priority} /></span>}
          </TableCell>
          {!compact && <><TableCell className="pr-5"><Owner assignee={task.assignee} /></TableCell><TableCell><PriorityTag priority={task.priority} /></TableCell></>}
        </TableRow>)}
      </TableBody>
    </Table>
  )
}
