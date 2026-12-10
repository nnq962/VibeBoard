import type { Assignee, Priority, Task } from '@vibeboard/contracts'
import { searchable } from '@/lib/text'

export interface TaskFilters {
  assignee: Assignee | 'all'
  priority: Priority | 'all'
}

export const noFilters: TaskFilters = { assignee: 'all', priority: 'all' }

export function activeFilterCount(filters: TaskFilters) {
  return Number(filters.priority !== 'all') + Number(filters.assignee !== 'all')
}

/** Tasks whose id, title or description contain `search` (accents ignored) and that pass `filters`. */
export function filterTasks(tasks: Task[], search: string, filters: TaskFilters) {
  const term = searchable(search.trim())
  return tasks.filter(
    (task) =>
      (!term || searchable([task.id, task.title, task.description].join(' ')).includes(term)) &&
      (filters.priority === 'all' || filters.priority === task.priority) &&
      (filters.assignee === 'all' || filters.assignee === task.assignee),
  )
}
