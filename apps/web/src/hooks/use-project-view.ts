import { useEffect, useState } from 'react'
import { filtersFromQuery, filtersToQuery, noFilters, type TaskFilters } from '@/features/tasks/filters'
import { isSortColumn, type TaskSort } from '@/features/tasks/TaskList'

function storageKey(scope: string) {
  return 'vibeboard:project-view:' + scope
}

const unsaved = new Map<string, string>()

function readView(scope: string | null, initialQuery: string) {
  let stored = ''
  try {
    if (scope) stored = unsaved.get(scope) ?? localStorage.getItem(storageKey(scope)) ?? ''
  } catch {
    // The in-memory copy still works when browser storage is unavailable.
  }
  const params = new URLSearchParams(stored)
  const column = params.get('column')
  const direction = params.get('direction')
  const sort: TaskSort =
    isSortColumn(column) && (direction === 'ascending' || direction === 'descending') ? { column, direction } : null
  const tab = params.get('view')
  return {
    scope,
    ...filtersFromQuery(initialQuery || stored),
    view: tab === 'documents' || tab === 'list' ? tab : 'board',
    documentSearch: params.get('documentSearch') ?? '',
    sort,
  }
}

/** Each project remembers its workspace. Only task search and filters are shared through the URL. */
export function useProjectView(scope: string | null) {
  const [state, setState] = useState(() => readView(scope, location.search))
  if (state.scope !== scope) {
    // On first load the default project is known only after the workspace arrives.
    setState(readView(scope, state.scope === null ? location.search : ''))
  }

  useEffect(() => {
    if (!state.scope) return
    const query = filtersToQuery(state.search, state.filters)
    const prefs = new URLSearchParams(query)
    if (state.view !== 'board') prefs.set('view', state.view)
    if (state.documentSearch) prefs.set('documentSearch', state.documentSearch)
    if (state.sort) {
      prefs.set('column', state.sort.column)
      prefs.set('direction', state.sort.direction)
    }
    const value = prefs.toString()
    try {
      if (value) localStorage.setItem(storageKey(state.scope), value)
      else localStorage.removeItem(storageKey(state.scope))
      unsaved.delete(state.scope)
    } catch {
      unsaved.set(state.scope, value)
    }
    const url = location.pathname + (query ? '?' + query : '') + location.hash
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url)
  }, [state])

  function update(changes: Partial<Omit<typeof state, 'scope'>>) {
    setState((current) => ({ ...current, ...changes }))
  }
  return {
    ...state,
    setSearch: (search: string) => update({ search }),
    setFilters: (filters: TaskFilters) => update({ filters }),
    resetSearch: () => update({ search: '', filters: noFilters }),
    setView: (view: string) => update({ view }),
    setSort: (sort: TaskSort) => update({ sort }),
    setDocumentSearch: (documentSearch: string) => update({ documentSearch }),
  }
}
