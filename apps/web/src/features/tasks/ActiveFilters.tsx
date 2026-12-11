import { forwardRef, useRef } from 'react'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { blur, transition, useTempoTransition } from '@animate-ui/react/utils/motion'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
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
      const buttons = group.current?.inert ? undefined : group.current?.querySelectorAll<HTMLButtonElement>('button')
      const target =
        buttons?.[Math.min(index, buttons.length - 1)] ??
        document.querySelector<HTMLInputElement>('input[aria-label="Tìm công việc"]')
      target?.focus()
    })
  }
  return (
    <AutoHeight
      initial={false}
      transition={transition.disclosure}
      className="-mx-1"
      style={{ overflow: 'clip', overflowClipMargin: 4 }}
    >
      <div className="relative">
        <AnimatePresence initial={false} mode="popLayout">
          {items.length > 0 && (
            <FilterRow
              key="filters"
              ref={group}
              items={items}
              onRemove={(item, index) => {
                if (item.next) onChange(item.next)
                else onSearch('')
                restoreFocus(index)
              }}
              onClear={() => {
                onClear()
                restoreFocus()
              }}
            />
          )}
        </AnimatePresence>
      </div>
    </AutoHeight>
  )
}

type FilterItem = ReturnType<typeof filterItems>[number]

/** Leave the row visible while the slot closes, without leaving its buttons focusable. */
const FilterRow = forwardRef<
  HTMLDivElement,
  { items: FilterItem[]; onRemove: (item: FilterItem, index: number) => void; onClear: () => void }
>(function FilterRow({ items, onRemove, onClear }, ref) {
  const present = useIsPresent()
  const unfold = useTempoTransition(transition.disclosure)
  return (
    <motion.div
      ref={ref}
      role="group"
      aria-label="Điều kiện đang lọc"
      aria-hidden={!present || undefined}
      inert={!present}
      initial={{ opacity: 0, filter: blur.disclosure }}
      animate={{ opacity: 1, filter: 'blur(0px)' }}
      exit={{ opacity: 0, filter: blur.disclosure, transition: unfold }}
      transition={unfold}
      className="flex min-w-0 flex-wrap items-center gap-1.5 px-1 pt-1 pb-4"
    >
      {items.map((item, index) => (
        <Button
          key={item.id}
          variant="secondary"
          size="xs"
          className="h-auto min-h-7 max-w-full gap-1.5 py-1 whitespace-normal"
          aria-label={'Bỏ lọc ' + item.label}
          onClick={() => onRemove(item, index)}
        >
          <span className="min-w-0 text-left wrap-anywhere">{item.label}</span>
          <CloseIcon className="size-3 shrink-0" />
        </Button>
      ))}
      <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={onClear}>
        Xóa tất cả
      </Button>
    </motion.div>
  )
})
