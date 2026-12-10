import { useEffect, useState } from 'react'
import { filtersFromQuery, filtersToQuery, noFilters, type TaskFilters } from '@/features/tasks/filters'

/**
 * The board's search and filters, kept in the URL query (?m=1.1&l=ui,bug&due=overdue&q=…) so a filtered view can be
 * reopened or shared. The page's #scope is left alone; changes replace the history entry rather than adding one.
 */
export function useUrlFilters() {
  const [state, setState] = useState(() => filtersFromQuery(location.search))

  useEffect(() => {
    const query = filtersToQuery(state.search, state.filters)
    const url = location.pathname + (query ? '?' + query : '') + location.hash
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url)
  }, [state])

  return {
    search: state.search,
    filters: state.filters,
    setSearch: (search: string) => setState((current) => ({ ...current, search })),
    setFilters: (filters: TaskFilters) => setState((current) => ({ ...current, filters })),
    reset: () => setState({ search: '', filters: noFilters }),
  }
}
