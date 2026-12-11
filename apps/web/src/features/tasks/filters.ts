import {
  assignees,
  nameKey,
  priorities,
  taskMatches,
  type Assignee,
  type Priority,
  type Task,
} from '@vibeboard/contracts'
import { isOverdue, localToday } from '@/lib/time'

export const dueFilters = ['all', 'overdue', 'week', 'none'] as const
export type DueFilter = (typeof dueFilters)[number]
export const dueNames: Record<DueFilter, string> = {
  all: 'Tất cả',
  overdue: 'Quá hạn',
  week: 'Trong 7 ngày tới',
  none: 'Không có hạn',
}

export interface TaskFilters {
  assignee: Assignee | 'all'
  priority: Priority | 'all'
  /** "all", "none" for tasks without a milestone, or a milestone name. */
  milestone: string
  /** Label names; a task passes with at least one of them. */
  labels: string[]
  due: DueFilter
}

export const noFilters: TaskFilters = { assignee: 'all', priority: 'all', milestone: 'all', labels: [], due: 'all' }

export function activeFilterCount(filters: TaskFilters) {
  return (
    Number(filters.priority !== 'all') +
    Number(filters.assignee !== 'all') +
    Number(filters.milestone !== 'all') +
    Number(filters.labels.length > 0) +
    Number(filters.due !== 'all')
  )
}

/** The day `days` after `day`, both YYYY-MM-DD. */
function addDays(day: string, days: number) {
  return new Date(Date.parse(day + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)
}

function dueMatches(task: Task, due: DueFilter, today: string) {
  if (due === 'all') return true
  if (due === 'none') return task.dueDate === null
  if (due === 'overdue') return isOverdue(task, today)
  return task.dueDate !== null && task.dueDate >= today && task.dueDate <= addDays(today, 7)
}

/**
 * Tasks that contain `search` in their id, title, description, milestone or labels (accents ignored) and pass
 * every filter. "In the next 7 days" means due from today through a week from today.
 */
export function filterTasks(tasks: Task[], search: string, filters: TaskFilters, today = localToday()) {
  const labels = new Set(filters.labels.map(nameKey))
  return tasks.filter(
    (task) =>
      taskMatches(task, search) &&
      (filters.priority === 'all' || filters.priority === task.priority) &&
      (filters.assignee === 'all' || filters.assignee === task.assignee) &&
      (filters.milestone === 'all' ||
        (filters.milestone === 'none'
          ? task.milestone === null
          : task.milestone !== null && nameKey(task.milestone) === nameKey(filters.milestone))) &&
      (!labels.size || task.labels.some((name) => labels.has(nameKey(name)))) &&
      dueMatches(task, filters.due, today),
  )
}

/** Search and filters as a URL query, e.g. ?m=1.1&l=ui,bug&due=overdue&q=nút. Defaults are left out. */
export function filtersToQuery(search: string, filters: TaskFilters) {
  const params = new URLSearchParams()
  if (filters.milestone !== 'all') params.set('m', filters.milestone)
  if (filters.labels.length) params.set('l', filters.labels.join(','))
  if (filters.due !== 'all') params.set('due', filters.due)
  if (filters.assignee !== 'all') params.set('a', filters.assignee)
  if (filters.priority !== 'all') params.set('p', filters.priority)
  if (search.trim()) params.set('q', search)
  return params.toString()
}

/** The reverse of filtersToQuery; values it does not know fall back to the default. */
export function filtersFromQuery(query: string): { search: string; filters: TaskFilters } {
  const params = new URLSearchParams(query)
  const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T) =>
    allowed.includes(value as T) ? (value as T) : fallback
  return {
    search: params.get('q') ?? '',
    filters: {
      milestone: params.get('m')?.trim() || 'all',
      labels: (params.get('l') ?? '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
      due: pick(params.get('due'), dueFilters, 'all'),
      assignee: pick(params.get('a'), [...assignees, 'all'] as const, 'all'),
      priority: pick(params.get('p'), [...priorities, 'all'] as const, 'all'),
    },
  }
}
