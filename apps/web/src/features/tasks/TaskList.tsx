import { useSyncExternalStore } from 'react'
import { priorities, statuses, type Task } from '@vibeboard/contracts'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { HighIcon, LowIcon, SortIcon } from '@/icons'
import { isOverdue } from '@/lib/time'
import { DueTag, Owner, PriorityTag, StatusTag, assigneeNames, priorityNames } from '@/components/app/presentation'

const columns = [
  { value: 'id', label: 'Mã' },
  { value: 'title', label: 'Công việc' },
  { value: 'status', label: 'Trạng thái' },
  { value: 'assignee', label: 'Phụ trách' },
  { value: 'priority', label: 'Ưu tiên' },
  { value: 'dueDate', label: 'Hạn chót' },
] as const
type Column = (typeof columns)[number]['value']
export function isSortColumn(value: string | null): value is Column {
  return columns.some((column) => column.value === value)
}
type Direction = 'ascending' | 'descending'
export type TaskSort = { column: Column; direction: Direction } | null
const sortOptions = [{ value: 'default', label: 'Mặc định' }, ...columns] as const
const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })
const compactList = '(max-width: 650px)'

function subscribeListLayout(change: () => void) {
  const media = window.matchMedia(compactList)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}

function firstDirection(column: Column): Direction {
  return column === 'priority' ? 'descending' : 'ascending'
}

function reverse(direction: Direction): Direction {
  return direction === 'ascending' ? 'descending' : 'ascending'
}

function nextSort(column: Column, sort: TaskSort): TaskSort {
  const first = firstDirection(column)
  if (sort?.column !== column) return { column, direction: first }
  if (sort.direction === first) return { column, direction: reverse(first) }
  return null
}

function directionLabel({ column, direction }: NonNullable<TaskSort>) {
  const ascending = direction === 'ascending'
  if (column === 'priority') return ascending ? 'Thấp trước' : 'Cao trước'
  if (column === 'dueDate') return ascending ? 'Sớm trước' : 'Muộn trước'
  if (column === 'status') return ascending ? 'Cần làm trước' : 'Hoàn tất trước'
  return ascending ? 'Tăng dần' : 'Giảm dần'
}

function compareColumn(a: Task, b: Task, column: Column) {
  switch (column) {
    case 'priority':
      return priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
    case 'status':
      return statuses.indexOf(a.status) - statuses.indexOf(b.status)
    case 'dueDate':
      return (a.dueDate ?? '').localeCompare(b.dueDate ?? '')
    case 'assignee':
      return collator.compare(assigneeNames[a.assignee], assigneeNames[b.assignee])
    default:
      return collator.compare(a[column], b[column])
  }
}

interface TaskListProps {
  tasks: Task[]
  sort: TaskSort
  onSort: (sort: TaskSort) => void
  onOpen: (task: Task, trigger: HTMLElement | null) => void
}

function CompactSort({ sort, onSort }: Pick<TaskListProps, 'sort' | 'onSort'>) {
  const DirectionIcon = sort?.direction === 'ascending' ? HighIcon : LowIcon
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <Select<Column | 'default'>
        items={sortOptions}
        value={sort?.column ?? 'default'}
        onValueChange={(column) => {
          if (column === null) return
          onSort(column === 'default' ? null : { column, direction: firstDirection(column) })
        }}
      >
        <SelectTrigger aria-label="Sắp xếp theo" className="max-w-full">
          <SortIcon />
          <SelectValue>
            {(value) => (value === 'default' ? 'Sắp xếp' : columns.find((item) => item.value === value)?.label)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectGroup>
            <SelectLabel>Sắp xếp theo</SelectLabel>
            {sortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {sort && (
        <Button
          variant="ghost"
          title="Đảo chiều sắp xếp"
          onClick={() => onSort({ ...sort, direction: reverse(sort.direction) })}
        >
          <DirectionIcon />
          {directionLabel(sort)}
        </Button>
      )}
    </div>
  )
}

export function TaskList({ tasks, sort, onSort, onOpen }: TaskListProps) {
  const compact = useSyncExternalStore(
    subscribeListLayout,
    () => window.matchMedia(compactList).matches,
    () => false,
  )
  const visibleColumns = compact ? columns.filter(({ value }) => value === 'title' || value === 'status') : columns
  const orderedTasks = sort
    ? tasks.toSorted((a, b) => {
        // Undated work stays last in either direction, preserving its original order.
        if (sort.column === 'dueDate' && (!a.dueDate || !b.dueDate)) return Number(!a.dueDate) - Number(!b.dueDate)
        return compareColumn(a, b, sort.column) * (sort.direction === 'ascending' ? 1 : -1)
      })
    : tasks
  const sortLabel = columns.find(({ value }) => value === sort?.column)?.label
  return (
    <>
      {compact && <CompactSort sort={sort} onSort={onSort} />}
      <p role="status" className="sr-only">
        {sort ? `${sortLabel}, ${directionLabel(sort).toLocaleLowerCase('vi')}.` : 'Thứ tự mặc định.'}
      </p>
      <Table aria-label="Danh sách công việc">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {visibleColumns.map(({ value, label }) => {
              const direction = sort?.column === value ? sort.direction : undefined
              const Icon = direction === 'ascending' ? HighIcon : direction === 'descending' ? LowIcon : SortIcon
              const next = nextSort(value, sort)
              return (
                <TableHead
                  key={value}
                  scope="col"
                  aria-sort={direction}
                  className={value === 'title' ? 'w-full px-1' : 'px-1'}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={
                      'h-8 w-full justify-start gap-1 px-1 ' + (direction ? 'text-foreground' : 'text-muted-foreground')
                    }
                    title={next ? label + ' · ' + directionLabel(next) : 'Khôi phục thứ tự mặc định'}
                    onClick={() => onSort(next)}
                  >
                    {label}
                    <Icon className="size-3.5" />
                  </Button>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {orderedTasks.map((task) => (
            <TableRow
              key={task.id}
              className="cursor-pointer"
              onClick={(event) => onOpen(task, event.currentTarget.querySelector('button'))}
            >
              {!compact && <TableCell className="pr-5 font-mono text-xs text-muted-foreground">{task.id}</TableCell>}
              <TableCell className="py-3 whitespace-normal">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="text-left font-medium wrap-anywhere"
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpen(task, e.currentTarget)
                  }}
                >
                  {task.title}
                </button>
                {compact && (
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="font-mono">{task.id}</span>
                    <span aria-hidden>·</span>
                    <Owner assignee={task.assignee} />
                    {task.dueDate && <DueTag dueDate={task.dueDate} overdue={isOverdue(task)} />}
                  </span>
                )}
              </TableCell>
              <TableCell className="pr-3">
                <StatusTag status={task.status} />
                {compact && task.priority !== 'normal' && (
                  <span className="mt-1 block">
                    <PriorityTag priority={task.priority} />
                  </span>
                )}
              </TableCell>
              {!compact && (
                <>
                  <TableCell className="pr-5">
                    <Owner assignee={task.assignee} actor={task.updatedBy} />
                  </TableCell>
                  <TableCell>
                    {/* Normal is the default, so only the exceptions get a tag; screen readers still hear it. */}
                    {task.priority === 'normal' ? (
                      <span className="sr-only">{priorityNames.normal}</span>
                    ) : (
                      <PriorityTag priority={task.priority} />
                    )}
                  </TableCell>
                  <TableCell>
                    {task.dueDate ? (
                      <DueTag dueDate={task.dueDate} overdue={isOverdue(task)} />
                    ) : (
                      <span aria-label="Không có hạn" className="text-muted-foreground">
                        —
                      </span>
                    )}
                  </TableCell>
                </>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  )
}
