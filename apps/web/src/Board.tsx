// Drag behavior adapted from the Astryx Kanban template. License in ../ASTRYX-LICENSE.
'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import {
  DragDropProvider,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
} from '@dnd-kit/react'
import { statuses, type Status, type Task } from '@vibeboard/contracts'
import { Counter } from '@/components/base/badges/counter'
import { Button } from '@/components/base/buttons/button'
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from '@/components/base/table/table'
import { cx } from '@/utils/cx'
import { AddIcon, DragIcon } from './icons'
import {
  Owner,
  PriorityTag,
  StatusTag,
  assigneeNames,
  priorityNames,
  statusNames,
  statusStyle,
} from './presentation'

interface BoardProps {
  tasks: Task[]
  onOpen: (task: Task) => void
  onAdd: (status: Status) => void
  onMove: (task: Task, status: Status) => void
}
const sensors = [
  PointerSensor.configure({ activatorElements: (source) => [source.element] }),
  KeyboardSensor,
]

function TaskCard({ task, onOpen }: { task: Task; onOpen: (task: Task) => void }) {
  const { ref, handleRef, isDragging } = useDraggable({ id: task.id })
  return (
    <article
      ref={ref}
      data-task={task.id}
      data-dragging={isDragging}
      className="task-card group/card"
      onClick={() => onOpen(task)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="task-id">{task.id}</span>
        <PriorityTag priority={task.priority} />
      </div>
      <button
        type="button"
        className="task-title"
        onClick={(e) => {
          e.stopPropagation()
          onOpen(task)
        }}
      >
        {task.title}
      </button>
      {task.description.trim() && <p className="task-excerpt">{task.description}</p>}
      <div className="task-footer">
        <Owner assignee={task.assignee} />
        <Button
          ref={handleRef}
          size="xs"
          variant="ghost"
          iconOnly
          leadingIcon={DragIcon}
          className="drag-handle"
          aria-label={'Di chuyển ' + task.id}
          title="Kéo để chuyển trạng thái"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </article>
  )
}

function Lane({
  status,
  tasks,
  onAdd,
  onOpen,
  dragging,
}: { status: Status; tasks: Task[]; dragging: boolean } & Pick<BoardProps, 'onAdd' | 'onOpen'>) {
  const { ref, isDropTarget } = useDroppable({ id: status })
  const { icon: Icon, ink } = statusStyle[status]
  return (
    <section
      ref={ref}
      className="board-lane"
      data-lane={status}
      data-over={dragging && isDropTarget}
      aria-label={statusNames[status]}
    >
      <div className="lane-heading">
        <Icon className={cx('size-5 shrink-0', ink)} aria-hidden />
        <h2 className="text-body-semibold text-text-primary">{statusNames[status]}</h2>
        <Counter className="ms-0.5">{tasks.length}</Counter>
        <Button
          variant="ghost"
          size="xs"
          iconOnly
          className="ms-auto"
          leadingIcon={AddIcon}
          aria-label={'Thêm vào ' + statusNames[status]}
          onClick={() => onAdd(status)}
        />
      </div>
      <div className="flex flex-col gap-3">
        {tasks.map((task) => (
          <TaskCard key={task.id} task={task} onOpen={onOpen} />
        ))}
      </div>
      {tasks.length === 0 && (
        <button
          type="button"
          className="empty-lane"
          aria-label={'Tạo công việc trong cột ' + statusNames[status]}
          onClick={() => onAdd(status)}
        >
          <AddIcon className="size-4" aria-hidden />
          Thêm công việc
        </button>
      )}
    </section>
  )
}

export function Board({ tasks, onOpen, onAdd, onMove }: BoardProps) {
  const [dragging, setDragging] = useState(false)
  const suppressClick = useRef(0)
  return (
    <DragDropProvider
      sensors={sensors}
      onDragStart={() => setDragging(true)}
      onDragEnd={({ canceled, operation }) => {
        setDragging(false)
        suppressClick.current = performance.now() + 180
        const task = tasks.find((item) => item.id === operation.source?.id)
        const target = statuses.find((status) => status === operation.target?.id)
        if (!canceled && task && target && target !== task.status) onMove(task, target)
      }}
    >
      <div className="board-grid">
        {statuses.map((status) => (
          <Lane
            key={status}
            status={status}
            tasks={tasks.filter((t) => t.status === status)}
            dragging={dragging}
            onAdd={onAdd}
            onOpen={(task) => {
              if (performance.now() > suppressClick.current) onOpen(task)
            }}
          />
        ))}
      </div>
    </DragDropProvider>
  )
}

const compactList = '(max-width: 640px)'

function subscribeListLayout(onChange: () => void) {
  const media = window.matchMedia(compactList)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

export function TaskList({
  tasks,
  onOpen,
  review = false,
}: Pick<BoardProps, 'tasks' | 'onOpen'> & { review?: boolean }) {
  const compact = useSyncExternalStore(
    subscribeListLayout,
    () => window.matchMedia(compactList).matches,
    () => false,
  )
  if (!tasks.length)
    return (
      <div className="empty-panel">
        <h2 className="text-headline-medium">
          {review ? 'Đã duyệt hết công việc' : 'Chưa có công việc'}
        </h2>
        {review && (
          <p className="text-body-regular text-text-secondary">
            Công việc Agent chuyển sang Chờ duyệt sẽ xuất hiện ở đây.
          </p>
        )}
      </div>
    )
  return (
    <Table
      aria-label="Danh sách công việc"
      size="sm"
      className="task-table"
      onRowAction={(id) => {
        const task = tasks.find((item) => item.id === id)
        if (task) onOpen(task)
      }}
    >
      <TableHeader>
        {!compact && (
          <TableColumn id="id" className="code-column">
            Mã
          </TableColumn>
        )}
        <TableColumn id="task" className="name-column" isRowHeader>
          Công việc
        </TableColumn>
        <TableColumn id="status" className="status-column">
          Trạng thái
        </TableColumn>
        {!compact && <TableColumn id="assignee">Phụ trách</TableColumn>}
        {!compact && <TableColumn id="priority">Ưu tiên</TableColumn>}
      </TableHeader>
      <TableBody items={tasks} dependencies={[compact]}>
        {(task) => (
          <TableRow id={task.id} textValue={task.title}>
            {!compact && (
              <TableCell className="code-column">
                <span className="task-id">{task.id}</span>
              </TableCell>
            )}
            <TableCell>
              <button
                type="button"
                className="list-title"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpen(task)
                }}
              >
                {task.title}
              </button>
              {compact && (
                <div className="compact-task-meta">
                  {task.id}
                  <span aria-hidden>·</span>
                  <span>
                    <span className="sr-only">Phụ trách </span>
                    {assigneeNames[task.assignee]}
                  </span>
                </div>
              )}
            </TableCell>
            <TableCell>
              <StatusTag status={task.status} />
              {compact && (
                <span className={task.priority === 'normal' ? 'sr-only' : 'compact-task-meta'}>
                  Ưu tiên {priorityNames[task.priority].toLocaleLowerCase('vi')}
                </span>
              )}
            </TableCell>
            {!compact && (
              <TableCell>
                <Owner assignee={task.assignee} />
              </TableCell>
            )}
            {!compact && (
              <TableCell>
                <PriorityTag priority={task.priority} />
              </TableCell>
            )}
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}
