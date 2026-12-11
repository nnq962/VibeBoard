import { useEffect, useRef, useState } from 'react'
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number'
import { Choice } from '@/components/app/form-fields'
import { OwnerMark, PriorityDot, assigneeNames, priorityNames } from '@/components/app/presentation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Kbd } from '@/components/ui/kbd'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { CloseIcon, FilterIcon, SearchIcon } from '@/icons'
import { nameKey, type Label, type Milestone } from '@vibeboard/contracts'
import { LabelPicker } from '@/components/app/LabelPicker'
import { activeFilterCount, noFilters, type DueFilter, type TaskFilters } from './filters'

const dueNames: Record<DueFilter, string> = {
  all: 'Tất cả',
  overdue: 'Quá hạn',
  week: 'Trong 7 ngày tới',
  none: 'Không có hạn',
}

/** One entry per name, case ignored: the "all projects" view lists names shared by several projects once. */
function uniqueByName<T extends { name: string }>(items: T[]) {
  const seen = new Set<string>()
  return items.filter((item) => !seen.has(nameKey(item.name)) && seen.add(nameKey(item.name)))
}

function FilterMenu({
  filters,
  onChange,
  milestones,
  labels,
}: {
  filters: TaskFilters
  onChange: (next: TaskFilters) => void
  milestones: Milestone[]
  labels: Label[]
}) {
  const milestoneNames = uniqueByName(milestones).map((m) => m.name)
  // A milestone from the URL that this view does not have still shows, so it can be seen and cleared.
  if (filters.milestone !== 'all' && filters.milestone !== 'none' && !milestoneNames.includes(filters.milestone))
    milestoneNames.push(filters.milestone)
  const milestoneChoices: Record<string, string> = {
    all: 'Tất cả',
    none: 'Không có mốc',
    ...Object.fromEntries(milestoneNames.map((name) => ['=' + name, name])),
  }
  const milestoneValue =
    filters.milestone === 'all' || filters.milestone === 'none' ? filters.milestone : '=' + filters.milestone
  const [open, setOpen] = useState(false)
  const count = activeFilterCount(filters)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" />}>
        <FilterIcon />
        Bộ lọc
        {count > 0 && (
          <Badge variant="secondary">
            <SlidingNumber number={count} initiallyStable />
          </Badge>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        inert={!open}
        aria-hidden={!open || undefined}
        className="max-w-[calc(100vw-2rem)] gap-4 p-4"
      >
        <PopoverTitle>Bộ lọc công việc</PopoverTitle>
        <Choice
          label="Phụ trách"
          value={filters.assignee}
          choices={{ all: 'Tất cả', ...assigneeNames }}
          icon={(assignee) => assignee !== 'all' && <OwnerMark assignee={assignee} />}
          onChange={(assignee) => onChange({ ...filters, assignee })}
        />
        <Choice
          label="Ưu tiên"
          value={filters.priority}
          choices={{ all: 'Tất cả', ...priorityNames }}
          icon={(priority) => priority !== 'all' && <PriorityDot priority={priority} />}
          onChange={(priority) => onChange({ ...filters, priority })}
        />
        <Choice
          label="Mốc"
          value={milestoneValue}
          choices={milestoneChoices}
          onChange={(value) => onChange({ ...filters, milestone: value.startsWith('=') ? value.slice(1) : value })}
        />
        <Choice
          label="Hạn chót"
          value={filters.due}
          choices={dueNames}
          onChange={(due) => onChange({ ...filters, due })}
        />
        {labels.length > 0 && (
          <LabelPicker
            labels={uniqueByName(labels)}
            value={filters.labels}
            onChange={(names) => onChange({ ...filters, labels: names })}
          />
        )}
        <div className="flex justify-between gap-2">
          <Button size="sm" variant="ghost" disabled={!count} onClick={() => onChange(noFilters)}>
            Xóa bộ lọc
          </Button>
          <Button size="sm" onClick={() => setOpen(false)}>
            Xong
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Search box and filter menu. Pressing `/` focuses the search unless `shortcut` is off, e.g. while a panel is open. */
export function TaskToolbar({
  search,
  onSearchChange,
  filters,
  onFiltersChange,
  shortcut,
  milestones,
  labels,
}: {
  milestones: Milestone[]
  labels: Label[]
  search: string
  onSearchChange: (value: string) => void
  filters: TaskFilters
  onFiltersChange: (next: TaskFilters) => void
  shortcut: boolean
}) {
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!shortcut) return
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.altKey || event.metaKey || event.ctrlKey) return
      const typing = 'input, textarea, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="menu"]'
      if (event.target instanceof HTMLElement && event.target.closest(typing)) return
      if (searchRef.current) {
        event.preventDefault()
        searchRef.current.focus()
      }
    }
    document.addEventListener('keydown', focusSearch)
    return () => document.removeEventListener('keydown', focusSearch)
  }, [shortcut])

  return (
    <div className="task-tools flex items-center gap-2">
      <InputGroup className="w-48 max-w-full">
        <InputGroupInput
          ref={searchRef}
          type="search"
          className="[&::-webkit-search-cancel-button]:hidden"
          aria-label="Tìm công việc"
          placeholder="Tìm công việc…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupAddon align="inline-end">
          {search ? (
            <InputGroupButton
              size="icon-xs"
              aria-label="Xóa tìm kiếm"
              onClick={() => {
                onSearchChange('')
                searchRef.current?.focus()
              }}
            >
              <CloseIcon />
            </InputGroupButton>
          ) : (
            <Kbd aria-hidden>/</Kbd>
          )}
        </InputGroupAddon>
      </InputGroup>
      <FilterMenu filters={filters} onChange={onFiltersChange} milestones={milestones} labels={labels} />
    </div>
  )
}
