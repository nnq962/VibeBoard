import { useRef } from 'react'
import { assigneeNames, priorityNames } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { CloseIcon } from '@/icons'
import { dueNames, type TaskFilters } from './filters'

/** Labels also explain an empty result, including values restored from a saved view. */
export function filterItems(search: string, filters: TaskFilters) {
  const items: { id: string; label: string; next: TaskFilters | null }[] = []
  if (search.trim()) items.push({ id: 'search', label: 'Tìm: ' + search.trim(), next: null })
  if (filters.assignee !== 'all')
    items.push({
      id: 'assignee',
      label: 'Phụ trách: ' + assigneeNames[filters.assignee],
      next: { ...filters, assignee: 'all' },
    })
  if (filters.priority !== 'all')
    items.push({
      id: 'priority',
      label: 'Ưu tiên: ' + priorityNames[filters.priority],
      next: { ...filters, priority: 'all' },
    })
  if (filters.milestone !== 'all')
    items.push({
      id: 'milestone',
      label: filters.milestone === 'none' ? 'Không có mốc' : 'Mốc: ' + filters.milestone,
      next: { ...filters, milestone: 'all' },
    })
  if (filters.due !== 'all')
    items.push({ id: 'due', label: 'Hạn: ' + dueNames[filters.due], next: { ...filters, due: 'all' } })
  for (const name of filters.labels)
    items.push({
      id: 'label:' + name,
      label: 'Nhãn: ' + name,
      next: { ...filters, labels: filters.labels.filter((label) => label !== name) },
    })
  return items
}

export function ActiveFilters({
  search,
  filters,
  onSearch,
  onChange,
  onClear,
}: {
  search: string
  filters: TaskFilters
  onSearch: (value: string) => void
  onChange: (value: TaskFilters) => void
  onClear: () => void
}) {
  const group = useRef<HTMLDivElement>(null)
  const items = filterItems(search, filters)
  function restoreFocus(index = 0) {
    requestAnimationFrame(() => {
      const buttons = group.current?.querySelectorAll<HTMLButtonElement>('button')
      const target =
        buttons?.[Math.min(index, buttons.length - 1)] ??
        document.querySelector<HTMLInputElement>('input[aria-label="Tìm công việc"]')
      target?.focus()
    })
  }
  if (!items.length) return null
  return (
    <div
      ref={group}
      role="group"
      aria-label="Điều kiện đang lọc"
      className="mb-4 flex min-w-0 flex-wrap items-center gap-1.5"
    >
      {items.map((item, index) => (
        <Button
          key={item.id}
          variant="secondary"
          size="xs"
          className="h-auto min-h-7 max-w-full gap-1.5 py-1 whitespace-normal"
          aria-label={'Bỏ lọc ' + item.label}
          onClick={() => {
            if (item.next) onChange(item.next)
            else onSearch('')
            restoreFocus(index)
          }}
        >
          <span className="min-w-0 text-left wrap-anywhere">{item.label}</span>
          <CloseIcon className="size-3 shrink-0" />
        </Button>
      ))}
      <Button
        variant="ghost"
        size="xs"
        className="text-muted-foreground"
        onClick={() => {
          onClear()
          restoreFocus()
        }}
      >
        Xóa tất cả
      </Button>
    </div>
  )
}
