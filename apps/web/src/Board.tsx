// Adapted from the Astryx kanban-board template, © Meta Platforms, Inc. and affiliates.
import { useRef, useState } from 'react'
import { DragDropProvider, useDraggable, useDroppable } from '@dnd-kit/react'
import { Card } from '@astryxdesign/core/Card'
import { HStack, Layout, LayoutContent, LayoutHeader, VStack } from '@astryxdesign/core/Layout'
import { Heading, Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { Badge } from '@astryxdesign/core/Badge'
import { GripVertical, Plus } from 'lucide-react'
import { statuses, type Status, type Task } from '@vibeboard/contracts'
import { Owner, PriorityTag, StatusMark, statusInfo } from './presentation'

interface BoardProps {
  tasks: Task[]
  onOpen: (task: Task) => void
  onAdd: (status: Status) => void
  onMove: (task: Task, status: Status) => void
}

function BoardCard({ task, onOpen }: Pick<BoardProps, 'onOpen'> & { task: Task }) {
  const { ref, isDragging } = useDraggable({ id: task.id })
  return (
    <Card
      ref={ref}
      padding={3}
      className="task-card"
      data-task={task.id}
      data-dragging={String(isDragging)}
      onClick={() => onOpen(task)}
    >
      <VStack gap={2}>
        <HStack hAlign="between" vAlign="center" className="task-id-row">
          <Text className="task-id">{task.id}</Text>
          <GripVertical size={15} className="grip" aria-hidden />
        </HStack>
        <VStack gap={1.5}>
          <button
            type="button"
            className="card-title"
            onClick={(e) => {
              e.stopPropagation()
              onOpen(task)
            }}
          >
            {task.title}
          </button>
          {task.description && (
            <Text color="secondary" maxLines={2} className="card-description">
              {task.description}
            </Text>
          )}
        </VStack>
        <HStack hAlign="between" vAlign="center" className="card-meta">
          <PriorityTag priority={task.priority} />
          <Owner assignee={task.assignee} />
        </HStack>
      </VStack>
    </Card>
  )
}

function BoardColumn({
  status,
  tasks,
  onAdd,
  onOpen,
  dragging,
}: Omit<BoardProps, 'onMove'> & { status: Status; dragging: boolean }) {
  const { ref, isDropTarget } = useDroppable({ id: status })
  const label = statusInfo[status].label
  return (
    <Card
      ref={ref}
      role="region"
      aria-label={label}
      data-lane={status}
      data-over={String(dragging && isDropTarget)}
      className={'board-column lane-' + status}
      variant="muted"
      padding={0}
    >
      <Layout
        height="auto"
        header={
          <LayoutHeader padding={3} className="lane-header">
            <HStack hAlign="between" vAlign="center">
              <HStack gap={2} vAlign="center">
                <StatusMark status={status} />
                <Heading level={3} className="lane-title">
                  {label}
                </Heading>
                <Badge label={String(tasks.length)} className="lane-count" />
              </HStack>
              <Button
                size="sm"
                isIconOnly
                variant="ghost"
                label={'Thêm vào ' + label}
                icon={<Plus size={15} />}
                onClick={() => onAdd(status)}
              />
            </HStack>
          </LayoutHeader>
        }
        content={
          <LayoutContent padding={2} isScrollable={false} className="lane-content">
            <VStack gap={2}>
              {tasks.map((task) => (
                <BoardCard key={task.id} task={task} onOpen={onOpen} />
              ))}
              {!tasks.length && (
                <Text className="empty-lane" color="secondary">
                  Chưa có công việc
                </Text>
              )}
            </VStack>
          </LayoutContent>
        }
      />
    </Card>
  )
}

export function Board({ tasks, onOpen, onAdd, onMove }: BoardProps) {
  const [dragging, setDragging] = useState(false)
  const ignoreClickUntil = useRef(0)
  return (
    <DragDropProvider
      onDragStart={() => setDragging(true)}
      onDragEnd={({ canceled, operation }) => {
        setDragging(false)
        ignoreClickUntil.current = performance.now() + 180
        const task = tasks.find((t) => t.id === operation.source?.id)
        const next = statuses.find((s) => s === operation.target?.id)
        if (!canceled && task && next && task.status !== next) onMove(task, next)
      }}
    >
      <HStack className="board-grid" gap={4} aria-label="Bảng Kanban">
        {statuses.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            tasks={tasks.filter((t) => t.status === status)}
            dragging={dragging}
            onAdd={onAdd}
            onOpen={(task) => {
              if (performance.now() > ignoreClickUntil.current) onOpen(task)
            }}
          />
        ))}
      </HStack>
    </DragDropProvider>
  )
}

export function TaskList({ tasks, onOpen }: Pick<BoardProps, 'tasks' | 'onOpen'>) {
  return (
    <section className="list-view" aria-label="Danh sách công việc">
      {!tasks.length ? (
        <Text className="empty-list">Không có công việc phù hợp.</Text>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Công việc</th>
              <th>Trạng thái</th>
              <th>Ưu tiên</th>
              <th>Phụ trách</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id} onClick={() => onOpen(task)}>
                <td>
                  <VStack gap={1}>
                    <Text className="task-id">{task.id}</Text>
                    <button
                      className="card-title"
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpen(task)
                      }}
                    >
                      {task.title}
                    </button>
                  </VStack>
                </td>
                <td>
                  <HStack gap={2} vAlign="center">
                    <StatusMark status={task.status} />
                    {statusInfo[task.status].label}
                  </HStack>
                </td>
                <td>
                  <PriorityTag priority={task.priority} />
                </td>
                <td>
                  <Owner assignee={task.assignee} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
